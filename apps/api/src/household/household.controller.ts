import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, UseGuards } from '@nestjs/common'
import { type CategoriesDto, type CategoryDto, type MonthsDto } from '@rappen/core'
import { z } from 'zod'
import { Exists } from '../common/exists.guard.js'
import { CurrentViewer, type Viewer } from '../common/viewer.js'
import { ZodPipe } from '../common/zod.pipe.js'
import { LedgerReader } from '../ledger/ledger.reader.js'
import { LedgerWriter } from '../ledger/ledger.writer.js'
import { CategoriesService } from './categories.service.js'
import { AccountsService } from './accounts.service.js'
import { HouseholdService, monthsWithData, yearsWithData } from './household.service.js'

const NewAccount = z.object({
  name: z.string().trim().min(1).max(60),
  kind: z.enum(['BANK', 'CARD', 'SAVINGS']),
  owner: z.enum(['me', 'both']),
  iban: z.string().max(34).nullable(),
})

const CategoryName = z.string().trim().min(1).max(40)
const NewCategory = z.union([
  z.object({ name: CategoryName, parentId: z.uuid() }),
  z.object({ name: CategoryName, parentId: z.null(), kind: z.enum(['FIXED', 'FLEXIBLE']) }),
])
const ChangedRule = z.object({ categoryId: z.uuid() })
const ChangedCategory = z.object({ name: CategoryName })
const Hidden = z.object({ hidden: z.boolean() })
const Limits = z.array(z.object({ id: z.uuid(), amount: z.number().int().min(1).max(2_000_000_000).nullable() })).min(1).max(200)

@Controller()
export class HouseholdController {
  constructor(
    private readonly household: HouseholdService,
    private readonly accounts: AccountsService,
    private readonly ownCategories: CategoriesService,
    private readonly reader: LedgerReader,
    private readonly writer: LedgerWriter,
  ) {}

  @Get('categories')
  categories(@CurrentViewer() viewer: Viewer): Promise<CategoriesDto> {
    return this.ownCategories.list(viewer)
  }

  @Post('categories')
  createCategory(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(NewCategory)) body: z.infer<typeof NewCategory>): Promise<CategoryDto> {
    return this.ownCategories.create(viewer, body)
  }

  /** Before the ones with an id, or "limits" would be taken for one. */
  @HttpCode(204)
  @Put('categories/limits')
  setLimits(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(Limits)) body: z.infer<typeof Limits>) {
    return this.ownCategories.setLimits(viewer, body)
  }

  @UseGuards(Exists('category'))
  @HttpCode(204)
  @Put('categories/:id')
  renameCategory(@CurrentViewer() viewer: Viewer, @Param('id') id: string, @Body(new ZodPipe(ChangedCategory)) body: z.infer<typeof ChangedCategory>) {
    return this.ownCategories.rename(viewer, id, body.name)
  }

  @UseGuards(Exists('category'))
  @HttpCode(204)
  @Put('categories/:id/hidden')
  hideCategory(@Param('id') id: string, @Body(new ZodPipe(Hidden)) { hidden }: z.infer<typeof Hidden>) {
    return this.ownCategories.setHidden(id, hidden)
  }

  @Get('months')
  async months(@CurrentViewer() viewer: Viewer): Promise<MonthsDto> {
    const [view, closed] = await Promise.all([this.household.view(viewer), this.reader.closedMonths(viewer)])
    const months = monthsWithData(view)
    return {
      months: months.map((month) => ({ month, closed: closed.has(month) })),
      latest: months.includes(view.lastCompleteMonth) ? view.lastCompleteMonth : (months.at(-1) ?? null),
      years: yearsWithData(view),
    }
  }

  @Get('accounts')
  listAccounts(@CurrentViewer() viewer: Viewer) {
    return this.accounts.list(viewer)
  }

  @Post('accounts')
  createAccount(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(NewAccount)) body: z.infer<typeof NewAccount>) {
    return this.accounts.create(viewer, body)
  }

  @UseGuards(Exists('account'))
  @HttpCode(204)
  @Delete('accounts/:id')
  removeAccount(@Param('id') id: string) {
    return this.accounts.remove(id)
  }

  @Get('rules')
  rules(@CurrentViewer() viewer: Viewer) {
    return this.accounts.rules(viewer)
  }

  @UseGuards(Exists('rule'))
  @HttpCode(204)
  @Delete('rules/:id')
  deleteRule(@CurrentViewer() viewer: Viewer, @Param('id') id: string) {
    return this.accounts.deleteRule(viewer, id)
  }

  @UseGuards(Exists('rule'))
  @Put('rules/:id')
  async changeRule(@CurrentViewer() viewer: Viewer, @Param('id') id: string, @Body(new ZodPipe(ChangedRule)) { categoryId }: z.infer<typeof ChangedRule>) {
    return { changed: await this.writer.changeRule(viewer, id, categoryId) }
  }
}
