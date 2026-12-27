/** The contract between api and web. Data and reasons only; the web app owns every word. */
import type { TrendChange } from './trends.js'
import type { CategoryInfo } from './ledger.js'
import type { CategoryChange, MonthTotals } from './overview.js'
import type { ContractState } from './contracts.js'
import type { CsvMapping } from './csv.js'
import type { TightLimit } from './limits.js'
import type { Language } from './language.js'
import type { ExperimentResult } from './savings.js'
import type { Interval, Series } from './recurring.js'
import type { ParseProblem } from './parsed.js'
import type { Reserve } from './reserve.js'
import type { ScenarioChange, SimulationBase } from './simulate.js'
import type { SplitSource } from './categorise.js'
import type { Suggestion } from './suggestions.js'
import type { Verdict } from './ratings.js'
import type { YearChange } from './year.js'

export type Visibility = 'SHARED' | 'TOTAL_ONLY' | 'HIDDEN'

export interface MeDto {
  id: string
  name: string
  language: Language
  partnerName: string
  /** False until the partner has chosen a password. */
  partnerJoined: boolean
  /** The end of a code for the partner that nobody has used yet. */
  inviteUntil: string | null
  /** Where the setup goes on, null when it is finished. */
  setup: SetupStep | null
  /** After this long without activity the session ends. Null for those who asked to stay logged in. */
  idleMinutes: number | null
  secondStep: boolean
  /** The recovery codes stop working soon, or have stopped: the server has a new secret. */
  oldCodes: boolean
  server: boolean
  /** The last good backup of a server, null on the own computer. */
  backup: { at: string | null; late: boolean } | null
  today: string
  lastCompleteMonth: string
}

export interface LoginOptionsDto {
  demo: { name: string; email: string }[]
  /** Nobody lives here yet. */
  fresh: boolean
  /** Somebody has been named but has not joined yet. */
  invited: boolean
  /** Reachable from the internet: more is asked for. */
  server: boolean
  /** Can send mail, so a forgotten password can be replaced. */
  mail: boolean
  passwordMinimum: number
  /** The demo on the internet, where every visitor gets a household of their own. */
  openDemo: boolean
}

/** What a login still needs after the password: a code, or a second step that does not exist yet. */
export type LoginNext = 'code' | 'second-step'
export interface SessionStateDto {
  signedIn: boolean
  next: LoginNext | null
}

export const LOGIN_EVENTS = ['login', 'wrong-password', 'wrong-code', 'password-only', 'password-outdated', 'recovery-code', 'password-changed', 'reset-asked', 'password-reset', 'second-step-on', 'second-step-off', 'new-codes', 'session-moved', 'session-ended', 'logged-out', 'invited', 'invite-withdrawn', 'partner-joined'] as const
export type LoginEventKind = (typeof LOGIN_EVENTS)[number]

/** Everything about the own login on one page. */
export interface SafetyDto {
  secondStep: boolean
  /** Recovery codes that were not used yet. */
  codesLeft: number
  sessions: { id: string; device: string; address: string; since: string; activeAt: string; stay: boolean; here: boolean; seenAt: string; seenAddress: string; seenDevice: string }[]
  events: { id: string; at: string; kind: LoginEventKind; device: string; address: string }[]
}

/** The key for an authenticator app, to type or as the address in the picture. */
export interface NewSecondStepDto {
  key: string
  address: string
}

export const SETUP_STEPS = ['accounts', 'settings', 'import', 'salary', 'ready'] as const
export type SetupStep = (typeof SETUP_STEPS)[number]
export const PASSWORD_MINIMUM = 10
/** On a server, strangers can try too. */
export const PASSWORD_MINIMUM_SERVER = 12

export interface InviteDto {
  code: string
  days: number
}

export interface AccountDto {
  id: string
  name: string
  kind: 'BANK' | 'CARD' | 'SAVINGS'
  iban: string | null
  currency: string
  owner: 'me' | 'both'
  lastDate: string | null
}

export interface SplitDto {
  amount: number
  categoryId: string | null
  source: SplitSource
}

export interface RowDto {
  id: string
  date: string
  amount: number
  currency: string
  merchantId: string | null
  merchantName: string
  text: string
  /** Null for rows of the partner. */
  accountName: string | null
  /** Whose account it is on. */
  owner: 'me' | 'partner' | 'both'
  type: 'normal' | 'transfer' | 'card-bill' | 'missing-card'
  /** Somebody said what kind it is. */
  byHand: boolean
  /** Only its owner can say that a payment pays a card: the partner no longer sees it then. */
  canPayCard: boolean
  visibility: Visibility
  /** Only the account's owner can make a row private. Joint accounts are always shared. */
  canHide: boolean
  /** Who it was for, between the two, seen from the owner of its account. Null when nobody chose, and on the joint account. */
  paidFor: 'both' | 'owner' | 'partner' | null
  splits: SplitDto[]
  /** Ids of its tags, by name. */
  tags: string[]
}

export interface TagDto {
  id: string
  name: string
  /** Rows the viewer can see. */
  count: number
  /** Positive Rappen, refunds taken off. */
  total: number
  firstDate: string | null
  lastDate: string | null
}

/** Spending of a period that does not have the tag yet. */
export interface TagCandidatesDto {
  rows: RowDto[]
  /** Ticked at first: rows without a fixed cost. */
  suggested: string[]
  /** True when the period has more than 500. */
  more: boolean
}

export interface MonthsDto {
  months: { month: string; closed: boolean }[]
  latest: string | null
  /** Those with a finished month, oldest first. Only they have a year in review. */
  years: string[]
}

export type NextAction =
  | { type: 'import'; month: string }
  | { type: 'review'; count: number }
  | { type: 'check-in'; month: string; started: boolean; partnerDone: boolean }
  | { type: 'waiting'; month: string }
  | { type: 'contract'; name: string; cancelBy: string }
  /** `rise` when the idea comes from a single month, which says nothing about a year. */
  | { type: 'suggestion'; yearly: number; rise: { category: string; above: number; month: string } | null }
  | { type: 'none' }

export interface OverviewDto {
  month: string
  closed: boolean
  inProgress: boolean
  totals: MonthTotals
  /** What the months before kept. Null with too few of them. */
  usual: number | null
  history: MonthTotals[]
  changes: CategoryChange[]
  breakdown: { categoryId: string; amount: number; usual: number | null }[]
  /** Limits that are nearly reached or passed. Empty when there is room. */
  limits: TightLimit[]
  action: NextAction
  /** Charges of this month that look like they came twice. */
  doubles: DoubleChargeDto[]
  /** What the two of you picked for this month in the check-in before it. */
  goal: string | null
  /** `partner` stays null until the month is closed. */
  private: { mine: number; partner: number | null }
}

export interface YearDto {
  year: string
  /** All twelve months are finished and have data. */
  complete: boolean
  /** It is this year now. */
  running: boolean
  /** Only finished ones with data, as Month shows them. */
  months: MonthTotals[]
  totals: { income: number; spending: number; kept: number; invested: number }
  /** Against the year before. Null when the two have fewer than 3 months in common. */
  changes: { months: number; changes: YearChange[]; unsorted: number } | null
  worth: { merchantName: string; verdict: Verdict; spent: number }[]
  /** Net of experiments whose last measured month is in this year. */
  proven: number
  /** One of those experiments has no verdict until rows are sorted again. */
  sortFirst: boolean
  tags: { id: string; name: string; total: number }[]
  years: string[]
}

export interface CategoryTrendDto {
  categoryId: string
  /** One for each month, positive. Refunds lower it. */
  amounts: number[]
  /** The last three months against those before. Null when it is too early to say. */
  change: TrendChange | null
}

/** Finished months in a row, oldest first. The same for both people. */
export interface TrendsDto {
  months: MonthTotals[]
  /** Months in between without any row: a file is missing. */
  missing: string[]
  categories: CategoryTrendDto[]
  /** How many finished months there are in all, for the choice of the period. */
  available: number
}

export interface TrendDto extends CategoryTrendDto {
  months: string[]
  missing: string[]
  /** The same months a year earlier. Null where there is no data. */
  before: (number | null)[]
  /** The middle of all shown months. */
  usual: number
  /** Subcategories, the largest first. The own id stands for the rest. Empty when there are none. */
  parts: { categoryId: string; amounts: number[] }[]
  /** `count` is the number of purchases, without refunds. */
  shops: { merchantId: string | null; name: string; amounts: number[]; count: number }[]
}

export interface DoubleChargeDto {
  /** The second charge, which carries the answer. */
  id: string
  firstId: string
  merchantName: string
  /** Positive. */
  amount: number
  firstDate: string
  date: string
  /** Somebody asked for the money back. */
  claimed: boolean
}

export interface RowsDto {
  rows: RowDto[]
  more: boolean
  /** Of all rows that match, not only the ones on this page. Transfers do not count into the total. */
  count: number
  total: number
  /**
   * What the rows are made of, the largest first. Of all spending: the main categories, null is not sorted yet.
   * Of a category with subcategories: its parts, its own id stands for the rest.
   */
  parts: { categoryId: string | null; total: number }[]
}

export interface ReviewGroupDto {
  key: string
  merchantId: string | null
  merchantName: string
  rows: RowDto[]
  total: number
  /** Most likely first. The first one is the proposal when `confident` is true. */
  likely: string[]
  confident: boolean
  /** Rows of this shop that already have another category from a rule or the shop list. */
  pastRows: number
}

export interface TransferQuestionDto {
  row: RowDto
  candidates: RowDto[]
}

export interface ReviewDto {
  groups: ReviewGroupDto[]
  transfers: TransferQuestionDto[]
}

/** What takes a change back: rows as they were, with the rule that was made of them, or a list of moves. */
export type UndoDto = UndoRowsDto | UndoMovesDto
export interface UndoRowsDto {
  kind: 'rows'
  ruleId: string | null
  /** Visibility is null when it was not what changed. The rule of a part is what sorted it, so that changing the rule still moves it. */
  rows: { id: string; visibility: Visibility | null; splits: (SplitDto & { ruleId?: string | null | undefined })[]; /** What was there after the change. A row that is different by now stays as it is. */ after: string }[]
}
export interface UndoMovesDto {
  kind: 'moves'
  /** Whole rows that went from one category to another, many at once. Only those go back that are still where they went. */
  moves: { from: string | null; source: 'SHOP' | 'NONE'; to: string; ids: string[] }[]
}
/** Rows from before that the catalogue knows a better place for now, and where they would go, the largest first. */
export interface SortAgainDto {
  rows: number
  /** How many of them have no category yet. */
  unsorted: number
  moves: { categoryId: string; rows: number }[]
  /** Whether it changes who owes whom: some would enter or leave what the two share. */
  changesBetween: boolean
  /** Main categories with a running experiment or a limit that some of them would leave. */
  leaves: string[]
}
export interface ChangedDto {
  changed: number
  undo: UndoDto
}

export interface RuleDto {
  id: string
  merchantId: string
  merchantName: string
  categoryId: string
  minAmount: number | null
  maxAmount: number | null
  mine: boolean
  /** How many of the rows the person can see it has sorted. */
  rows: number
}

export interface ImportPlanItem {
  accountId: string | null
  mapping: CsvMapping | null
}

export interface ImportCounts {
  rows: number
  fresh: number
  known: number
  transfers: number
  sorted: number
  review: number
  skipped: number
}

export type ImportFileDto = {
  fileName: string
  format: 'camt.053' | 'csv' | null
  iban: string | null
  accountId: string | null
} & (
  | { status: 'ready'; counts: ImportCounts; firstDate: string | null; lastDate: string | null; seenBefore: boolean; batchId: string | null; /** Rows in another currency, left out. */ foreign: number }
  | { status: 'needs-account' }
  | { status: 'needs-mapping' }
  | { status: 'problem'; problem: ParseProblem | 'too-large' | 'unknown-format' | 'iban-mismatch' }
)

export interface ImportResultDto {
  files: ImportFileDto[]
  total: ImportCounts
  committed: boolean
}

export interface BatchDto {
  id: string
  fileName: string
  accountName: string
  createdAt: string
  counts: Omit<ImportCounts, 'skipped'>
  firstDate: string | null
  lastDate: string | null
  undone: boolean
}

export type WorthAnswer = 0 | 1 | 2
export interface SeriesDto extends Omit<Series, 'payments'> {
  key: string
  confirmed: boolean
  /** Subscriptions only. The partner's answer stays null until both have answered. */
  worth: { mine: WorthAnswer | null; partner: WorthAnswer | null; partnerAnswered: boolean } | null
}

export interface ContractDto {
  id: string
  name: string
  endDate: string
  noticeValue: number
  noticeUnit: 'days' | 'months'
  cancelledOn: string | null
  seriesKey: string | null
  yearlyCost: number | null
  state: ContractState
}

export interface BillsDto {
  series: SeriesDto[]
  reserve: Reserve
  timeline: { month: string; bills: { name: string; date: string; amount: number; interval: Interval }[]; total: number }[]
  contracts: ContractDto[]
}

export interface ExperimentDto {
  id: string
  title: string
  categoryId: string
  startMonth: string
  stopped: boolean
  watchedCategoryIds: string[]
  excludedMonths: string[]
  result: ExperimentResult
}

export interface SavingsDto {
  /** Net of everything proven. */
  measured: number
  experiments: ExperimentDto[]
  suggestions: Suggestion[]
  nextStartMonth: string
}

export const CHECK_IN_STEPS = ['import', 'review', 'rate', 'results', 'goal', 'done'] as const
export type CheckInStep = (typeof CHECK_IN_STEPS)[number]

export interface CheckInDto {
  month: string
  step: CheckInStep
  accounts: { name: string; lastDate: string | null; complete: boolean }[]
  reviewCount: number
  purchases: { row: RowDto; score: WorthAnswer | null }[]
  iAmDone: boolean
  partner: 'not-started' | 'started' | 'rated'
  /** Null until both have finished rating. */
  results: {
    purchases: { row: RowDto; mine: WorthAnswer | null; partner: WorthAnswer | null }[]
    verdicts: { name: string; verdict: Verdict }[]
    kept: number
    difference: number | null
    measured: number
  } | null
  goal: { text: string; mine: boolean } | null
  /** The goal of the check-in before this one. */
  lastGoal: string | null
  suggestions: Suggestion[]
}

export interface ScenarioDto {
  id: string
  name: string
  startBalance: number
  changes: ScenarioChange[]
}

export interface SimulatorDto {
  base: SimulationBase
  incomeSources: { id: string; name: string; typical: number }[]
  bills: { id: string; name: string; categoryId: string; perPayment: number; interval: Interval }[]
  categories: { id: string; typical: number }[]
  scenarios: ScenarioDto[]
}

/** What two people enter to look ahead. Null means nothing is entered. */
export interface PlanInput {
  people: { id: string; salary: number | null; payments: 12 | 13 }[]
  otherIncome: number | null
  spending: number | null
  balance: number | null
}

export interface ForecastDto extends PlanInput {
  from: string
  /** `sources` are regular payments the imports show, as a proposal. */
  people: (PlanInput['people'][number] & { name: string; sources: { name: string; amount: number }[] })[]
  balanceDate: string | null
  /** Null when the imports do not say: no complete month, or no income in them. */
  usual: { income: number | null; spending: number | null; months: number }
  bills: { month: string; name: string; amount: number }[]
}

export interface GoalInput {
  name: string
  amount: number
  /** Already put aside. */
  saved: number
  /** By the end of this month. */
  month: string
}

export interface GoalDto extends GoalInput {
  id: string
}

/** What an undo needs besides the goal itself, so that it comes back to its place in the list. */
export interface GoalGoneDto {
  createdAt: string
}

export interface SharedCostsDto {
  /** The way chosen last. Null while they do not share. */
  rule: { way: 'half' | 'salary'; from: string; myPercent: number } | null
  /** The first day that counts. */
  since: string | null
  /** What the salaries under Ahead would give. Null when one is missing. */
  salaryPercent: number | null
  /** Positive: the partner owes me. */
  balance: number
  /** What the balance is made of, before anything was paid back: what was for both, and what was only for the other one. */
  owed: { shared: number; only: number }
  /** What was shared, by who paid it. `joint` is from the joint account. Oldest first. */
  months: { month: string; me: number; partner: number; joint: number }[]
  /** Newest first. `byMe`: I paid the partner. */
  settled: { id: string; date: string; amount: number; byMe: boolean }[]
  /** Main categories each pays for themselves. */
  eachOwn: string[]
}

export interface CategoryDto extends CategoryInfo {
  /** Set on a subcategory. There is only one level. */
  parentId: string | null
  /** Not offered any more. Rows that are in it stay and count. */
  hidden: boolean
  /** Rappen a month, only on flexible main categories. */
  limit: number | null
}
export type CategoriesDto = CategoryDto[]

/** Everything that can go wrong in a way a person can act on. */
export type ErrorCode =
  | 'login-failed' | 'too-many-attempts' | 'signed-out' | 'not-found' | 'invalid' | 'file-too-large' | 'splits-do-not-balance'
  | 'transfer-is-shared' | 'import-not-ready' | 'already-running' | 'baseline-too-short' | 'not-ready' | 'code-wrong' | 'setup-code-wrong' | 'phone-code-wrong' | 'password-wrong' | 'proof-needed' | 'password-weak' | 'password-outdated' | 'link-wrong' | 'email-taken' | 'name-taken' | 'balance-changed' | 'too-late-to-undo' | 'unexpected'
