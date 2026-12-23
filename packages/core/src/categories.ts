export type CategoryKind = 'FIXED' | 'FLEXIBLE' | 'INCOME' | 'INVESTED'

export const CATEGORIES = [
  { key: 'housing', name: 'Housing', kind: 'FIXED' },
  { key: 'health-insurance', name: 'Health insurance', kind: 'FIXED' },
  { key: 'other-insurance', name: 'Other insurance', kind: 'FIXED' },
  { key: 'phone-internet', name: 'Phone and internet', kind: 'FIXED' },
  { key: 'energy', name: 'Energy', kind: 'FIXED' },
  { key: 'subscriptions', name: 'Subscriptions', kind: 'FIXED' },
  { key: 'taxes', name: 'Taxes', kind: 'FIXED' },
  { key: 'transport-pass', name: 'Public transport pass', kind: 'FIXED' },
  { key: 'groceries', name: 'Groceries', kind: 'FLEXIBLE' },
  { key: 'restaurants', name: 'Restaurants and takeaway', kind: 'FLEXIBLE' },
  { key: 'shopping', name: 'Shopping', kind: 'FLEXIBLE' },
  { key: 'leisure', name: 'Leisure', kind: 'FLEXIBLE' },
  { key: 'travel', name: 'Travel', kind: 'FLEXIBLE' },
  { key: 'transport', name: 'Transport', kind: 'FLEXIBLE' },
  { key: 'health', name: 'Health', kind: 'FLEXIBLE' },
  { key: 'gifts', name: 'Gifts', kind: 'FLEXIBLE' },
  { key: 'household', name: 'Household', kind: 'FLEXIBLE' },
  { key: 'other', name: 'Other', kind: 'FLEXIBLE' },
  { key: 'income', name: 'Income', kind: 'INCOME' },
  /** Still yours, only in another form. Neither spending nor income. */
  { key: 'invested', name: 'Invested', kind: 'INVESTED' },
] as const satisfies readonly { key: string; name: string; kind: CategoryKind }[]

export type CategoryKey = (typeof CATEGORIES)[number]['key']

/** Where spending tends to move when a category shrinks. Only a first proposal, the person can change it. */
export const LIKELY_SHIFTS: Partial<Record<CategoryKey, CategoryKey[]>> = {
  restaurants: ['groceries'],
  groceries: ['restaurants'],
  shopping: ['household', 'gifts'],
  leisure: ['restaurants', 'shopping'],
  travel: ['leisure'],
  transport: ['travel'],
  subscriptions: ['leisure'],
  household: ['shopping'],
}

/** Subcategories many households want. Only offered: none exists until somebody clicks it. */
export const PART_IDEAS: Partial<Record<CategoryKey, readonly string[]>> = {
  restaurants: ['Restaurant', 'Takeaway', 'Lunch at work'],
  shopping: ['Clothes', 'Electronics', 'Books'],
  leisure: ['Sport', 'Culture', 'Going out'],
  travel: ['Hotel', 'Flights', 'Eating out'],
  transport: ['Fuel', 'Parking', 'Train'],
  health: ['Doctor', 'Pharmacy', 'Dentist'],
  household: ['Furniture', 'Repairs', 'Garden'],
  housing: ['Rent', 'Extra costs', 'Repairs'],
  'other-insurance': ['Car', 'Home contents', 'Liability'],
  subscriptions: ['Streaming', 'Apps', 'Newspapers'],
  invested: ['ETF', 'Shares', 'Pillar 3a'],
  income: ['Salary', 'Child allowance', 'Dividends'],
}
