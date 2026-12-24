/** Those that new rows can go to: not hidden, nor a part of one that is. Import asks the same in SQL (`OFFERED`). */
export function offeredCategories<C extends { id: string; parentId: string | null; hidden: boolean }>(categories: readonly C[]): C[] {
  const hidden = new Set(categories.filter((c) => c.hidden).map((c) => c.id))
  return categories.filter((c) => !c.hidden && !hidden.has(c.parentId ?? ''))
}

export type CategoryKind = 'FIXED' | 'FLEXIBLE' | 'INCOME' | 'INVESTED'

/**
 * In the order they are shown. The keys are in every database and never change. The English names are stored there too:
 * one that changes only here makes every household look as if it had renamed it. That, and a new category, needs a migration.
 */
export const CATEGORY_TREE = [
  { key: 'housing', name: 'Housing', kind: 'FIXED', parts: [
    { key: 'rent', name: 'Rent' }, { key: 'mortgage', name: 'Mortgage interest' }, { key: 'extra-costs', name: 'Extra costs' }, { key: 'repairs', name: 'Repairs' }, { key: 'cleaning-help', name: 'Cleaning help' }, { key: 'storage', name: 'Storage' }, { key: 'moving', name: 'Moving' },
  ] },
  { key: 'health-insurance', name: 'Health insurance', kind: 'FIXED', parts: [
    { key: 'basic', name: 'Basic insurance' }, { key: 'supplementary', name: 'Supplementary insurance' },
  ] },
  { key: 'other-insurance', name: 'Other insurance', kind: 'FIXED', parts: [
    { key: 'car', name: 'Car' }, { key: 'home-contents', name: 'Home contents' }, { key: 'liability', name: 'Liability' }, { key: 'legal', name: 'Legal protection' }, { key: 'travel', name: 'Travel insurance' }, { key: 'life', name: 'Life insurance' }, { key: 'building', name: 'Building' }, { key: 'pet', name: 'Pet insurance' },
  ] },
  { key: 'phone-internet', name: 'Phone and internet', kind: 'FIXED', parts: [
    { key: 'mobile', name: 'Mobile phone' }, { key: 'internet', name: 'Internet' }, { key: 'tv', name: 'TV' },
  ] },
  { key: 'energy', name: 'Energy', kind: 'FIXED', parts: [
    { key: 'electricity', name: 'Electricity' }, { key: 'heating', name: 'Heating' }, { key: 'gas', name: 'Gas' }, { key: 'water-waste', name: 'Water and waste' },
  ] },
  { key: 'subscriptions', name: 'Subscriptions', kind: 'FIXED', parts: [
    { key: 'streaming', name: 'Streaming' }, { key: 'music', name: 'Music' }, { key: 'apps', name: 'Apps' }, { key: 'software', name: 'Software' }, { key: 'cloud', name: 'Cloud storage' }, { key: 'ai', name: 'AI tools' }, { key: 'newspapers', name: 'Newspapers' }, { key: 'games', name: 'Games' }, { key: 'memberships', name: 'Memberships' }, { key: 'delivery', name: 'Delivery and shopping plans' },
  ] },
  { key: 'taxes', name: 'Taxes', kind: 'FIXED', parts: [
    { key: 'federal', name: 'Federal tax' }, { key: 'cantonal', name: 'Cantonal and municipal tax' }, { key: 'radio-tv', name: 'Radio and TV fee' }, { key: 'road', name: 'Road tax' }, { key: 'offices', name: 'Public office fees' },
  ] },
  { key: 'transport-pass', name: 'Public transport pass', kind: 'FIXED', parts: [
    { key: 'ga', name: 'GA travelcard' }, { key: 'half-fare', name: 'Half-fare travelcard' }, { key: 'regional', name: 'Regional pass' },
  ] },
  { key: 'loans', name: 'Loans and leasing', kind: 'FIXED', parts: [
    { key: 'leasing', name: 'Leasing' }, { key: 'personal', name: 'Personal loan' }, { key: 'instalments', name: 'Instalments' }, { key: 'student', name: 'Student loan' },
  ] },
  { key: 'childcare', name: 'Childcare', kind: 'FIXED', parts: [
    { key: 'nursery', name: 'Nursery' }, { key: 'after-school', name: 'After-school care' }, { key: 'babysitter', name: 'Babysitter' },
  ] },
  { key: 'groceries', name: 'Groceries', kind: 'FLEXIBLE', parts: [
    { key: 'supermarket', name: 'Supermarket' }, { key: 'online', name: 'Online supermarket' }, { key: 'bakery', name: 'Bakery' }, { key: 'butcher', name: 'Butcher' }, { key: 'market', name: 'Market and farm shop' }, { key: 'organic', name: 'Organic shop' }, { key: 'specialities', name: 'Specialities' }, { key: 'drinks', name: 'Wine and drinks' }, { key: 'kiosk', name: 'Kiosk and convenience shop' }, { key: 'tobacco', name: 'Tobacco and vaping' },
  ] },
  { key: 'restaurants', name: 'Restaurants and takeaway', kind: 'FLEXIBLE', parts: [
    { key: 'restaurant', name: 'Restaurant' }, { key: 'fast-food', name: 'Fast food' }, { key: 'takeaway', name: 'Takeaway' }, { key: 'delivery', name: 'Delivery' }, { key: 'coffee', name: 'Coffee' }, { key: 'lunch', name: 'Lunch at work' }, { key: 'bar', name: 'Bar' }, { key: 'sweets', name: 'Ice cream and sweets' },
  ] },
  { key: 'shopping', name: 'Shopping', kind: 'FLEXIBLE', parts: [
    { key: 'clothes', name: 'Clothes' }, { key: 'shoes', name: 'Shoes' }, { key: 'electronics', name: 'Electronics' }, { key: 'books', name: 'Books' }, { key: 'online', name: 'Online shopping' }, { key: 'department-store', name: 'Department store' }, { key: 'jewellery', name: 'Jewellery and watches' }, { key: 'sports-gear', name: 'Sports equipment' }, { key: 'second-hand', name: 'Second-hand' }, { key: 'stationery', name: 'Stationery' },
  ] },
  { key: 'personal-care', name: 'Personal care', kind: 'FLEXIBLE', parts: [
    { key: 'hairdresser', name: 'Hairdresser' }, { key: 'cosmetics', name: 'Cosmetics' }, { key: 'beauty', name: 'Beauty treatments' }, { key: 'wellness', name: 'Massage and wellness' },
  ] },
  { key: 'leisure', name: 'Leisure', kind: 'FLEXIBLE', parts: [
    { key: 'sport', name: 'Sport' }, { key: 'gym', name: 'Gym' }, { key: 'cinema', name: 'Cinema' }, { key: 'concerts', name: 'Concerts and events' }, { key: 'culture', name: 'Culture' }, { key: 'museums', name: 'Museums and zoos' }, { key: 'going-out', name: 'Going out' }, { key: 'games', name: 'Games' }, { key: 'hobbies', name: 'Hobbies' }, { key: 'skiing', name: 'Skiing and mountain railways' }, { key: 'swimming', name: 'Swimming pool' }, { key: 'clubs', name: 'Clubs' }, { key: 'lottery', name: 'Lottery and betting' },
  ] },
  { key: 'travel', name: 'Travel', kind: 'FLEXIBLE', parts: [
    { key: 'hotel', name: 'Hotel' }, { key: 'holiday-home', name: 'Holiday home' }, { key: 'flights', name: 'Flights' }, { key: 'package', name: 'Package holiday' }, { key: 'rental-car', name: 'Rental car' }, { key: 'train-coach', name: 'Long-distance train and coach' }, { key: 'ferry-cruise', name: 'Ferry and cruise' }, { key: 'camping', name: 'Camping' }, { key: 'eating-out', name: 'Eating out' }, { key: 'activities', name: 'Activities' },
  ] },
  { key: 'transport', name: 'Transport', kind: 'FLEXIBLE', parts: [
    { key: 'train', name: 'Train' }, { key: 'bus-tram', name: 'Bus and tram' }, { key: 'taxi', name: 'Taxi and rides' }, { key: 'car-sharing', name: 'Car sharing' }, { key: 'bike-scooter', name: 'Bike and scooter' },
  ] },
  { key: 'car', name: 'Car and motorbike', kind: 'FLEXIBLE', parts: [
    { key: 'fuel', name: 'Fuel' }, { key: 'charging', name: 'Charging' }, { key: 'parking', name: 'Parking' }, { key: 'service', name: 'Service and repairs' }, { key: 'tyres', name: 'Tyres and parts' }, { key: 'wash', name: 'Car wash' }, { key: 'tolls', name: 'Tolls and vignette' }, { key: 'inspection', name: 'Inspection and number plate' }, { key: 'fines', name: 'Fines' },
  ] },
  { key: 'health', name: 'Health', kind: 'FLEXIBLE', parts: [
    { key: 'doctor', name: 'Doctor' }, { key: 'dentist', name: 'Dentist' }, { key: 'pharmacy', name: 'Pharmacy' }, { key: 'drugstore', name: 'Drugstore' }, { key: 'hospital', name: 'Hospital' }, { key: 'therapy', name: 'Therapy' }, { key: 'optician', name: 'Optician' }, { key: 'laboratory', name: 'Laboratory' },
  ] },
  { key: 'children', name: 'Children', kind: 'FLEXIBLE', parts: [
    { key: 'clothes', name: "Children's clothes" }, { key: 'toys', name: 'Toys' }, { key: 'baby', name: 'Baby supplies' }, { key: 'school', name: 'School' }, { key: 'activities', name: "Children's activities" }, { key: 'pocket-money', name: 'Pocket money' },
  ] },
  { key: 'pets', name: 'Pets', kind: 'FLEXIBLE', parts: [
    { key: 'food', name: 'Pet food and supplies' }, { key: 'vet', name: 'Vet' }, { key: 'care', name: 'Pet care' },
  ] },
  { key: 'education', name: 'Education', kind: 'FLEXIBLE', parts: [
    { key: 'courses', name: 'Courses' }, { key: 'languages', name: 'Language course' }, { key: 'university', name: 'University' }, { key: 'exams', name: 'Exams' },
  ] },
  { key: 'household', name: 'Household', kind: 'FLEXIBLE', parts: [
    { key: 'furniture', name: 'Furniture' }, { key: 'decoration', name: 'Decoration' }, { key: 'kitchen', name: 'Kitchen' }, { key: 'appliances', name: 'Household appliances' }, { key: 'diy', name: 'DIY store' }, { key: 'garden', name: 'Garden' }, { key: 'cleaning', name: 'Cleaning supplies' }, { key: 'laundry', name: 'Laundry' }, { key: 'repairs', name: 'Repairs' },
  ] },
  { key: 'gifts', name: 'Gifts', kind: 'FLEXIBLE', parts: [
    { key: 'presents', name: 'Presents' }, { key: 'flowers', name: 'Flowers' }, { key: 'donations', name: 'Donations' }, { key: 'gift-cards', name: 'Gift cards' },
  ] },
  { key: 'fees', name: 'Bank and fees', kind: 'FLEXIBLE', parts: [
    { key: 'account', name: 'Account fees' }, { key: 'card', name: 'Card fees' }, { key: 'exchange', name: 'Foreign exchange' }, { key: 'interest', name: 'Interest paid' }, { key: 'reminders', name: 'Reminder fees' },
  ] },
  { key: 'cash', name: 'Cash', kind: 'FLEXIBLE', parts: [
    { key: 'withdrawal', name: 'Cash withdrawal' }, { key: 'abroad', name: 'Cash abroad' },
  ] },
  { key: 'other', name: 'Other', kind: 'FLEXIBLE', parts: [
    { key: 'postage', name: 'Postage' }, { key: 'printing', name: 'Photos and printing' }, { key: 'legal', name: 'Lawyer and notary' }, { key: 'official', name: 'ID and documents' },
  ] },
  { key: 'income', name: 'Income', kind: 'INCOME', parts: [
    { key: 'salary', name: 'Salary' }, { key: 'bonus', name: 'Bonus' }, { key: 'child-allowance', name: 'Child allowance' }, { key: 'dividends', name: 'Dividends' }, { key: 'interest', name: 'Interest' }, { key: 'tax-refund', name: 'Tax refund' }, { key: 'insurance-refund', name: 'Insurance refund' }, { key: 'pension', name: 'Pension' }, { key: 'benefits', name: 'Benefits' }, { key: 'side-job', name: 'Side job' }, { key: 'sales', name: 'Sold items' }, { key: 'rent', name: 'Rent received' }, { key: 'family', name: 'Money from family' },
  ] },
  { key: 'invested', name: 'Invested', kind: 'INVESTED', parts: [
    { key: 'etf', name: 'ETF' }, { key: 'shares', name: 'Shares' }, { key: 'pillar-3a', name: 'Pillar 3a' }, { key: 'funds', name: 'Funds' }, { key: 'crypto', name: 'Crypto' }, { key: 'metals', name: 'Gold and silver' },
  ] },
] as const satisfies readonly { key: string; name: string; kind: CategoryKind; parts: readonly { key: string; name: string }[] }[]

type Main = (typeof CATEGORY_TREE)[number]
export type MainKey = Main['key']
export type CategoryKey = MainKey | { [M in Main as M['key']]: `${M['key']}.${M['parts'][number]['key']}` }[MainKey]

/** The main categories alone. */
export const CATEGORIES: readonly { key: MainKey; name: string; kind: CategoryKind }[] = CATEGORY_TREE.map(({ key, name, kind }) => ({ key, name, kind }))

interface Standard {
  key: CategoryKey
  parentKey: MainKey | null
  name: string
  kind: CategoryKind
  position: number
}
/** For a new household: mains first, then parts with their parent's key and kind. */
export const standardCategories: readonly Standard[] = [
  ...CATEGORIES.map((main) => ({ ...main, parentKey: null })),
  ...CATEGORY_TREE.flatMap((main) => main.parts.map((part) => ({ key: `${main.key}.${part.key}` as CategoryKey, parentKey: main.key, name: part.name, kind: main.kind }))),
].map((category, position) => ({ ...category, position }))

export const mainOf = (key: CategoryKey): MainKey => key.split('.')[0] as MainKey

/** Where spending tends to move when a category shrinks. Only a first proposal, the person can change it. */
export const LIKELY_SHIFTS: Partial<Record<MainKey, MainKey[]>> = {
  restaurants: ['groceries'],
  groceries: ['restaurants'],
  shopping: ['household', 'gifts'],
  leisure: ['restaurants', 'shopping'],
  travel: ['leisure'],
  transport: ['travel'],
  subscriptions: ['leisure'],
  household: ['shopping'],
}
