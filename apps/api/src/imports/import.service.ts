import { createHash, randomUUID } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import {
  cardPayment, cleanMerchant, type CsvMapping, guessDelimiter,
  type ImportCounts, type ImportFileDto, type ImportPlanItem, type ImportResultDto, oldMerchantKeys, ParseError, parseCamt053, parseCsv, type ParsedRow, placeOf,
  readCsv, splitKnown, type BatchDto,
} from '@rappen/core'
import { AppError, notFound } from '../common/errors.js'
import { PrismaService, type Tx } from '../common/prisma.service.js'
import { isOpenDemo } from '../common/settings.js'
import { accountsOf, rulesFor, type Viewer } from '../common/viewer.js'
import type { Prisma } from '../generated/prisma/client.js'
import { OFFERED } from '../household/categories.service.js'
import { LedgerReader } from '../ledger/ledger.reader.js'
import { Relinker } from '../ledger/relink.js'
import { asRule, ruleSelect } from '../ledger/same-rules.js'

/** Decades of bookings. Everybody waits while a file is read. */
const MAX_ROWS = 30_000
/** For one household of the open demo, which begins with far fewer. */
const MAX_DEMO_ROWS = 5_000
/** From so many new rows on, the database should know at once. */
const MANY_ROWS = 100
export const MAX_FILE_BYTES = 10 * 1024 * 1024

export interface UploadedFile {
  name: string
  content: Buffer
}

interface SavedMapping {
  mapping: CsvMapping
  /** Column names, to recognise the same layout next month. */
  header: string[]
}

const accountSelect = { id: true, name: true, kind: true, iban: true, currency: true, ownerId: true, csvMapping: true } satisfies Prisma.AccountSelect
type AccountRecord = Prisma.AccountGetPayload<{ select: typeof accountSelect }>

const NOTHING: ImportCounts = { rows: 0, fresh: 0, known: 0, transfers: 0, sorted: 0, review: 0, skipped: 0 }
const add = (a: ImportCounts, b: ImportCounts): ImportCounts => ({
  rows: a.rows + b.rows,
  fresh: a.fresh + b.fresh,
  known: a.known + b.known,
  transfers: a.transfers + b.transfers,
  sorted: a.sorted + b.sorted,
  review: a.review + b.review,
  skipped: a.skipped + b.skipped,
})

/** Carries the preview out of a transaction that must not be kept. */
class PreviewOnly extends Error {
  constructor(readonly result: ImportResultDto) {
    super('preview')
  }
}

/** Without NUL characters, which some exports contain and no database takes. */
const decode = (content: Buffer, encoding: string) => new TextDecoder(encoding).decode(content).replaceAll('\0', '')
const isXml = (content: Buffer) => /^\s*(\uFEFF)?\s*<(\?xml|[A-Za-z!])/.test(decode(content.subarray(0, 300), 'utf-8'))
const xmlEncoding = (content: Buffer) => {
  const declared = /^[^>]{0,100}\bencoding=["']([\w-]{1,40})["']/.exec(content.toString('latin1', 0, 200))?.[1]?.toLowerCase()
  return declared && /^(iso-8859-1|iso-8859-15|windows-1252|us-ascii)$/.test(declared) ? declared : guessEncoding(content)
}
const guessEncoding = (content: Buffer) => (decode(content, 'utf-8').includes('\uFFFD') ? 'windows-1252' : 'utf-8')

/** Full card numbers have no business in a database. Keep the last four digits. */
const maskCards = (text: string) => text.replace(/\b(?:\d{4}[ -]?){3}(\d{4})\b/g, 'XXXX XXXX XXXX $1')

@Injectable()
export class ImportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly relinker: Relinker,
    private readonly reader: LedgerReader,
  ) {}

  /**
   * Preview and import are the same code. The preview runs the real import and rolls it back,
   * so what it promises is what happens. Files live in memory only and are never written to disk.
   */
  async run(viewer: Viewer, files: UploadedFile[], plan: ImportPlanItem[], commit: boolean): Promise<ImportResultDto> {
    try {
      const done = await this.prisma.exclusively(viewer.householdId, async (tx) => {
        const accounts = await tx.account.findMany({
          where: accountsOf(viewer),
          select: accountSelect,
        })
        for (const item of plan) {
          if (item.accountId && !accounts.some((a) => a.id === item.accountId)) throw new AppError('not-found')
        }
        const results: ImportFileDto[] = []
        const fresh: { ids: string[]; at: number }[] = []
        for (const [index, file] of files.entries()) {
          for (const outcome of await this.importFile(tx, viewer, accounts, file, plan[index] ?? { accountId: null, mapping: null })) {
            if (outcome.ids) fresh.push({ ids: outcome.ids, at: results.length })
            results.push(outcome.file)
          }
        }
        if (commit && results.some((r) => r.status !== 'ready')) throw new AppError('import-not-ready')
        await this.relinker.relink(tx, viewer.householdId)
        for (const { ids, at } of fresh) await this.countOutcome(tx, results[at]!, ids)

        const total = results.reduce((sum, r) => (r.status === 'ready' ? add(sum, r.counts) : sum), NOTHING)
        const result = { files: results, total, committed: commit }
        if (!commit) throw new PreviewOnly({ ...result, files: results.map((r) => (r.status === 'ready' ? { ...r, batchId: null } : r)) })
        return result
      })
      // PostgreSQL plans by what it last counted, and looks again only after a minute or so. Until then it may take the
      // tables for empty and compare every row with every other. Without it everything is still right, only slower.
      if (done.total.fresh >= MANY_ROWS) await this.prisma.$executeRaw`analyze (skip_locked) "Transaction", "Split"`.catch(() => undefined)
      return done
    } catch (error) {
      if (error instanceof PreviewOnly) return error.result
      throw error
    }
  }

  private async importFile(
    tx: Tx,
    viewer: Viewer,
    accounts: AccountRecord[],
    file: UploadedFile,
    plan: ImportPlanItem,
  ): Promise<{ file: ImportFileDto; ids?: string[] }[]> {
    const base = { fileName: file.name, format: null, iban: null, accountId: plan.accountId }
    if (file.content.length > MAX_FILE_BYTES) return [{ file: { ...base, status: 'problem', problem: 'too-large' } }]
    const chosen = accounts.find((a) => a.id === plan.accountId)

    if (isXml(file.content)) {
      const known = { ...base, format: 'camt.053' as const }
      try {
        const outcomes = []
        const batches: string[] = []
        for (const statement of parseCamt053(decode(file.content, xmlEncoding(file.content)))) {
          const byIban = accounts.find((a) => a.iban !== null && a.iban === statement.iban)
          if (!byIban && !chosen) {
            outcomes.push({ file: { ...known, iban: statement.iban, status: 'needs-account' as const } })
            continue
          }
          if (!byIban && chosen?.iban && statement.iban) {
            outcomes.push({ file: { ...known, iban: statement.iban, status: 'problem' as const, problem: 'iban-mismatch' as const } })
            continue
          }
          const account = byIban ?? chosen!
          if (statement.iban && !account.iban) {
            // The partner may have the same account as a private one. Then the question simply comes back next month.
            const taken = await tx.account.count({ where: { householdId: viewer.householdId, iban: statement.iban } })
            if (!taken) await tx.account.update({ where: { id: account.id }, data: { iban: (account.iban = statement.iban), ibanFromFile: true } })
          }
          outcomes.push(await this.store(tx, viewer, account, file, 'camt.053', statement.rows, statement.skipped, statement.iban, batches))
        }
        return outcomes
      } catch (error) {
        if (error instanceof ParseError) return [{ file: { ...known, status: 'problem', problem: error.problem } }]
        throw error
      }
    }

    const encoding = plan.mapping?.encoding ?? guessEncoding(file.content)
    const text = decode(file.content, encoding)
    const cells = readCsv(text, plan.mapping?.delimiter ?? guessDelimiter(text))
    if (cells.length < 2 || !cells.some((r) => r.length >= 3)) return [{ file: { ...base, status: 'problem', problem: 'unknown-format' } }]
    const known = { ...base, format: 'csv' as const }

    // Same column names as last time: account and columns are already settled.
    const remembered = accounts.flatMap((a) => {
      const saved = a.csvMapping as unknown as SavedMapping | null
      const header = saved && (readCsv(decode(file.content, saved.mapping.encoding), saved.mapping.delimiter)[saved.mapping.headerRow] ?? [])
      return saved && header && header.join('|') === saved.header.join('|') ? [{ account: a, mapping: saved.mapping }] : []
    })
    const account = chosen ?? (remembered.length === 1 ? remembered[0]!.account : undefined)
    if (!account) return [{ file: { ...known, status: 'needs-account' } }]
    const mapping = plan.mapping ?? remembered.find((r) => r.account.id === account.id)?.mapping
    if (!mapping) return [{ file: { ...known, accountId: account.id, status: 'needs-mapping' } }]

    const parsed = parseCsv(text, mapping, account.currency)
    if (parsed.rows.length > MAX_ROWS) return [{ file: { ...known, accountId: account.id, status: 'problem', problem: 'too-large' } }]
    if (parsed.rows.length === 0) return [{ file: { ...known, accountId: account.id, status: 'problem', problem: 'no-rows' } }]
    const saved: SavedMapping = { mapping, header: readCsv(text, mapping.delimiter)[mapping.headerRow] ?? [] }
    await tx.account.update({ where: { id: account.id }, data: { csvMapping: saved as unknown as Prisma.InputJsonValue } })
    account.csvMapping = saved as unknown as Prisma.JsonValue
    return [await this.store(tx, viewer, account, file, 'csv', parsed.rows, parsed.skipped, null)]
  }

  private async store(
    tx: Tx,
    viewer: Viewer,
    account: AccountRecord,
    file: UploadedFile,
    format: 'camt.053' | 'csv',
    allRows: ParsedRow[],
    skipped: number,
    iban: string | null,
    /** Of the same file: it can hold several statements for one account. */
    ownBatches: string[] = [],
  ): Promise<{ file: ImportFileDto; ids: string[] }> {
    // There is no exchange rate here, and adding euros to francs would make every sum wrong.
    const parsed = allRows.filter((r) => r.currency === account.currency)
    const dates = parsed.map((r) => r.date).sort()
    const [firstDate, lastDate] = [dates[0] ?? null, dates.at(-1) ?? null]
    const fileHash = createHash('sha256').update(file.content).digest('hex')
    const seenBefore = (await tx.importBatch.count({ where: { accountId: account.id, fileHash, undoneAt: null, id: { notIn: ownBatches } } })) > 0
    const known = firstDate
      ? await tx.transaction.findMany({
          where: { accountId: account.id, date: { gte: firstDate, lte: lastDate! } },
          select: { bankRef: true, dedupeKey: true, date: true, amount: true, importBatch: { select: { format: true } } },
        })
      : []
    const { fresh, already } = splitKnown(account.id, parsed, known.map(({ importBatch, ...row }) => ({ ...row, sameFormat: importBatch?.format === format })))
    if (isOpenDemo() && (await tx.transaction.count({ where: { householdId: viewer.householdId } })) + fresh.length > MAX_DEMO_ROWS) throw new AppError('file-too-large')
    const { id: batchId } = await tx.importBatch.create({
      data: {
        householdId: viewer.householdId, accountId: account.id, userId: viewer.userId, fileName: file.name.slice(0, 200), fileHash, format,
        rowCount: parsed.length, newCount: fresh.length, knownCount: already.length, transferCount: 0, sortedCount: 0, reviewCount: 0,
        firstDate, lastDate,
      },
      select: { id: true },
    })
    ownBatches.push(batchId)
    const ids = await this.insert(tx, viewer, account, batchId, fresh)
    return {
      ids,
      file: {
        fileName: file.name, format, iban, accountId: account.id, status: 'ready', firstDate, lastDate, seenBefore, batchId, foreign: allRows.length - parsed.length,
        counts: { ...NOTHING, rows: parsed.length, fresh: fresh.length, known: already.length, skipped },
      },
    }
  }

  private async insert(tx: Tx, viewer: Viewer, account: AccountRecord, importBatchId: string, rows: (ParsedRow & { dedupeKey: string })[]) {
    const { householdId } = viewer
    const cleaned = rows.map((row) => {
      const shop = cleanMerchant(row.text, row.amount)
      return { row, id: randomUUID(), shop, oldKeys: oldMerchantKeys(row.text, shop) }
    })
    const found = await tx.merchant.findMany({
      where: { householdId, OR: [{ key: { in: cleaned.map((c) => c.shop.key) } }, { beforeCatalogue: true, key: { in: cleaned.flatMap((c) => c.oldKeys) } }] },
      select: { id: true, key: true, beforeCatalogue: true },
    })
    const mayKnow = found.some((m) => m.beforeCatalogue) ? await this.reader.knownMerchantIds(tx, viewer, found.map((m) => m.id), !account.ownerId) : new Set<string>()
    const newKeys = new Set(cleaned.map((c) => c.shop.key))
    const known = found.filter((m) => mayKnow.has(m.id) || newKeys.has(m.key))
    const knownKeys = new Set(known.map((m) => m.key))
    const fromBefore = new Set(known.filter((m) => m.beforeCatalogue && mayKnow.has(m.id)).map((m) => m.key))
    // A shop that already goes by its new name keeps it, also when the partner shows a row with the old one later.
    const renamed = new Set(known.filter((m) => !m.beforeCatalogue && mayKnow.has(m.id)).map((m) => m.key))
    const keyOf = ({ shop, oldKeys }: (typeof cleaned)[number]) => (renamed.has(shop.key) ? undefined : oldKeys.find((key) => fromBefore.has(key))) ?? shop.key
    const names = new Map(cleaned.filter((c) => !knownKeys.has(keyOf(c))).map(({ shop }) => [shop.key, shop.name]))
    await tx.merchant.createMany({ data: [...names].map(([key, name]) => ({ householdId, key, name })), skipDuplicates: true })
    const created = await tx.merchant.findMany({ where: { householdId, key: { in: [...names.keys()] } }, select: { id: true, key: true } })
    const merchants = [...known, ...created]
    const merchantIds = new Map(merchants.map((m) => [m.key, m.id]))
    const categories = await tx.category.findMany({ where: { householdId, ...OFFERED }, select: { id: true, key: true } })
    const categoryIds = new Map(categories.map((c) => [c.key, c.id]))
    const rules = (
      await tx.rule.findMany({
        // On the joint account a private rule would show the partner what it does.
        where: { ...rulesFor(viewer), ...(account.ownerId ? {} : { isPrivate: false }), merchantId: { in: merchants.map((m) => m.id) }, category: OFFERED },
        select: ruleSelect,
      })
    ).map(asRule)

    const transactions: Prisma.TransactionCreateManyInput[] = []
    const splits: Prisma.SplitCreateManyInput[] = []
    const onCard = account.kind === 'CARD'
    for (const one of cleaned) {
      const { row, id, shop } = one
      const merchantId = merchantIds.get(keyOf(one))!
      // Paying the card is never income, even when the paying account is not here.
      const payment = cardPayment({ text: row.text, amount: row.amount, onCard })
      transactions.push({
        id, householdId, accountId: account.id, importBatchId, merchantId, date: row.date, amount: row.amount, currency: row.currency,
        rawText: maskCards(row.text), bankRef: row.bankRef, dedupeKey: row.dedupeKey, isCardBill: payment === 'bill', kind: payment === 'received' ? 'TRANSFER' : 'NORMAL',
      })
      const choice = placeOf({ text: row.text, amount: row.amount, onCard, merchantId, shopCategory: shop.category }, rules, categoryIds)
      splits.push({ transactionId: id, amount: row.amount, ...choice })
    }
    await tx.transaction.createMany({ data: transactions })
    await tx.split.createMany({ data: splits })
    return cleaned.map((c) => c.id)
  }

  private async countOutcome(tx: Tx, file: ImportFileDto, ids: string[]) {
    if (file.status !== 'ready') return
    const rows = await tx.transaction.findMany({
      where: { id: { in: ids } },
      select: { kind: true, isCardBill: true, splits: { select: { categoryId: true } } },
    })
    const transfers = rows.filter((r) => r.kind !== 'NORMAL').length
    const review = rows.filter((r) => r.kind === 'NORMAL' && !r.isCardBill && r.splits.some((s) => s.categoryId === null)).length
    file.counts = { ...file.counts, transfers, review, sorted: rows.length - transfers - review }
    await tx.importBatch.update({
      where: { id: file.batchId! },
      data: { transferCount: transfers, reviewCount: review, sortedCount: file.counts.sorted },
    })
  }

  async batches(viewer: Viewer): Promise<BatchDto[]> {
    const batches = await this.prisma.importBatch.findMany({
      where: { householdId: viewer.householdId, userId: viewer.userId },
      select: {
        id: true, fileName: true, account: { select: { name: true } }, createdAt: true, rowCount: true, newCount: true, knownCount: true,
        transferCount: true, sortedCount: true, reviewCount: true, firstDate: true, lastDate: true, undoneAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    })
    return batches.map((b) => ({
      id: b.id,
      fileName: b.fileName,
      accountName: b.account.name,
      createdAt: b.createdAt.toISOString(),
      counts: { rows: b.rowCount, fresh: b.newCount, known: b.knownCount, transfers: b.transferCount, sorted: b.sortedCount, review: b.reviewCount },
      firstDate: b.firstDate,
      lastDate: b.lastDate,
      undone: b.undoneAt !== null,
    }))
  }

  /** Takes back everything one import added, and lets the rest of the ledger settle again. */
  async undo(viewer: Viewer, batchId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      if (!(await tx.importBatch.count({ where: { id: batchId, undoneAt: null } }))) throw notFound()
      const gone = await tx.transaction.findMany({ where: { importBatchId: batchId }, select: { id: true } })
      await tx.transaction.updateMany({
        where: { transferPeerId: { in: gone.map((g) => g.id) } },
        data: { kind: 'NORMAL', kindIsManual: false, transferPeerId: null },
      })
      await tx.transaction.deleteMany({ where: { importBatchId: batchId } })
      await tx.importBatch.update({ where: { id: batchId }, data: { undoneAt: new Date() } })
      // The file may have been put into the wrong account. Then its IBAN must not send the next one there too.
      await tx.account.updateMany({
        where: { ibanFromFile: true, batches: { some: { id: batchId }, none: { format: 'camt.053', undoneAt: null } } },
        data: { iban: null, ibanFromFile: false },
      })
      await this.relinker.relink(tx, viewer.householdId)
    })
  }
}
