import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  offeredCategories, type AccountDto, type BatchDto, type BillsDto, type CategoryDto, type CheckInDto, type ForecastDto, type GoalDto, type LoginOptionsDto, type MeDto, type MonthsDto, type OverviewDto, type ReviewDto, type RowsDto, type RuleDto, type SafetyDto,
  type SavingsDto, type SharedCostsDto, type SimulatorDto, type SortAgainDto, type TagDto, type TrendDto, type TrendsDto, type YearDto,
} from '@rappen/core'
import { useMemo } from 'react'
import { t } from '../strings.ts'
import { api } from './api.ts'
import { follow } from './language.ts'

/** The account knows the language, also on a browser that was used in another one before. */
async function loadMe() {
  const me = await api.get<MeDto>('/auth/me')
  await follow(me.language)
  return me
}
export const meQuery = queryOptions({ queryKey: ['me'], queryFn: loadMe, staleTime: 60_000 })
export const loginOptionsQuery = queryOptions({ queryKey: ['login-options'], queryFn: () => api.get<LoginOptionsDto>('/auth/options') })
export const safetyQuery = queryOptions({ queryKey: ['safety'], queryFn: () => api.get<SafetyDto>('/auth/safety') })
export const categoriesQuery = queryOptions({ queryKey: ['categories'], queryFn: () => api.get<CategoryDto[]>('/categories'), staleTime: 60_000 })
export const monthsQuery = queryOptions({ queryKey: ['ledger', 'months'], queryFn: () => api.get<MonthsDto>('/months') })
export const accountsQuery = queryOptions({ queryKey: ['ledger', 'accounts'], queryFn: () => api.get<AccountDto[]>('/accounts') })
export const importsQuery = queryOptions({ queryKey: ['ledger', 'imports'], queryFn: () => api.get<BatchDto[]>('/imports') })
export const rulesQuery = queryOptions({ queryKey: ['ledger', 'rules'], queryFn: () => api.get<RuleDto[]>('/rules') })
export const reviewQuery = queryOptions({ queryKey: ['ledger', 'review'], queryFn: () => api.get<ReviewDto>('/review') })
/** Asked when a page with it opens, not after every answer in Review. */
export const sortAgainQuery = queryOptions({ queryKey: ['ledger', 'sort-again'], queryFn: () => api.get<SortAgainDto>('/transactions/sort-again'), staleTime: 0, refetchOnMount: 'always', refetchOnWindowFocus: false })
export const billsQuery = queryOptions({ queryKey: ['ledger', 'bills'], queryFn: () => api.get<BillsDto>('/bills') })
export const savingsQuery = queryOptions({ queryKey: ['ledger', 'savings'], queryFn: () => api.get<SavingsDto>('/savings') })
export const simulatorQuery = queryOptions({ queryKey: ['ledger', 'simulator'], queryFn: () => api.get<SimulatorDto>('/simulator') })
export const forecastQuery = queryOptions({ queryKey: ['ledger', 'forecast'], queryFn: () => api.get<ForecastDto>('/forecast') })
export const goalsQuery = queryOptions({ queryKey: ['ledger', 'goals'], queryFn: () => api.get<GoalDto[]>('/goals') })
export const tagsQuery = queryOptions({ queryKey: ['ledger', 'tags'], queryFn: () => api.get<TagDto[]>('/tags') })
export const sharedCostsQuery = queryOptions({ queryKey: ['ledger', 'shared-costs'], queryFn: () => api.get<SharedCostsDto>('/shared-costs') })
export const overviewQuery = (month: string) =>
  queryOptions({ queryKey: ['ledger', 'overview', month], queryFn: () => api.get<OverviewDto>(`/overview/${month}`) })
export const yearQuery = (year: string) => queryOptions({ queryKey: ['ledger', 'year', year], queryFn: () => api.get<YearDto>(`/years/${year}`) })
export const trendsQuery = (months: number) => queryOptions({ queryKey: ['ledger', 'trends', months], queryFn: () => api.get<TrendsDto>(`/trends?months=${months}`) })
export const trendQuery = (id: string, months: number) => queryOptions({ queryKey: ['ledger', 'trend', id, months], queryFn: () => api.get<TrendDto>(`/trends/${id}?months=${months}`) })
export const checkInQuery = (month: string) =>
  queryOptions({ queryKey: ['ledger', 'check-in', month], queryFn: () => api.get<CheckInDto>(`/check-ins/${month}`) })

export interface RowSearch {
  month?: string | undefined
  category?: string | undefined
  merchant?: string | undefined
  q?: string | undefined
  page?: number | undefined
  type?: 'spending' | 'income' | undefined
  from?: string | undefined
  to?: string | undefined
  /** In Rappen, for either direction. */
  min?: number | undefined
  max?: number | undefined
  /** An account, or 'partner' for everything the partner shares. */
  account?: string | undefined
  sort?: 'amount' | undefined
  tag?: string | undefined
}
const rowParams = (search: RowSearch) => {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(search)) if (value) params.set(key, String(value))
  return params
}
export const exportUrl = ({ page: _, ...search }: RowSearch) => `/api/transactions/export?${rowParams(search)}`
export const rowsQuery = (search: RowSearch) => {
  const params = rowParams(search)
  return queryOptions({
    queryKey: ['ledger', 'rows', params.toString()],
    queryFn: () => api.get<RowsDto>(`/transactions?${params}`),
  })
}

/** Anything that changes rows can change every number, so everything below "ledger" is asked for again. */
export function useRefreshLedger() {
  const client = useQueryClient()
  return () => client.invalidateQueries({ queryKey: ['ledger'] })
}

export function useCategories() {
  const { data } = useQuery(categoriesQuery)
  return useMemo(() => {
    const all = data ?? []
    const byId = new Map(all.map((c) => [c.id, c]))
    const offered = new Set(offeredCategories(all).map((c) => c.id))
    const mains = all.filter((c) => !c.parentId)
    const partsOf = (id: string) => all.filter((c) => c.parentId === id)
    return {
      /** Every category, each followed by its subcategories. */
      list: mains.flatMap((c) => [c, ...partsOf(c.id)]),
      mains,
      partsOf,
      byId,
      isOffered: (c: CategoryDto) => offered.has(c.id),
      name: (id: string | null) => {
        const category = byId.get(id ?? '')
        if (!category) return t.rows.unsorted
        const parent = byId.get(category.parentId ?? '')
        return parent ? `${parent.name}: ${category.name}` : category.name
      },
    }
  }, [data])
}
