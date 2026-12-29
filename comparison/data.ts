/** What the test site shows. Fixed, so every product reads the same pages in every run. */

export const suppliers = [
  {
    id: 'north',
    name: 'North Timber',
    unit: 41.5,
    minimum: 10,
    shipping: 180,
    discountFrom: 50,
    discount: 0.1,
  },
  {
    id: 'harbor',
    name: 'Harbor Wood',
    unit: 38.9,
    minimum: 50,
    shipping: 95,
    discountFrom: 0,
    discount: 0,
  },
  {
    id: 'mill',
    name: 'Old Mill',
    unit: 44,
    minimum: 1,
    shipping: 0,
    discountFrom: 30,
    discount: 0.05,
  },
] as const

/** The cost of `units` boards, or `undefined` when the supplier does not sell so few. */
export function quote(supplier: (typeof suppliers)[number], units: number): number | undefined {
  if (units < supplier.minimum) return undefined
  const off = supplier.discountFrom > 0 && units >= supplier.discountFrom ? supplier.discount : 0
  return cents(units * supplier.unit * (1 - off) + supplier.shipping)
}

const CUSTOMERS = [
  'Ana Prado',
  'Ben Lowe',
  'Carla Dias',
  'Dov Katz',
  'Eve Stone',
  'Finn Oak',
  'Gia Rossi',
]

/** 36 invoices over three pages. Read against 2026-12-15, the date the page prints. */
export const invoices = Array.from({ length: 36 }, (_, index) => ({
  number: `INV-${1001 + index}`,
  customer: CUSTOMERS[index % CUSTOMERS.length]!,
  amount: cents(120 + ((index * 7919) % 900) + (index % 4) * 0.25),
  due: `2026-${index % 3 === 0 ? '11' : '12'}-${String(1 + ((index * 5) % 28)).padStart(2, '0')}`,
  paid: index % 5 === 0,
}))
export const invoicesReadOn = '2026-12-15'
export const overdue = invoices.filter((one) => !one.paid && one.due < invoicesReadOn)
export const overdueTotal = cents(overdue.reduce((sum, one) => sum + one.amount, 0))

const REGIONS = ['North', 'South', 'East', 'West']
const sold = Array.from({ length: 240 }, (_, index) => ({
  order: 5000 + index,
  region: REGIONS[(index * 3 + (index >> 3)) % REGIONS.length]!,
  amount: cents(15 + ((index * index * 7919 + index * 613) % 48611) / 100),
}))

/** The export repeats every 12th order, which is what the owner asks the bot to clean. */
export const salesCsv = [
  'order,region,amount',
  ...sold.flatMap((one, index) => {
    const line = `${one.order},${one.region},${one.amount.toFixed(2)}`
    return index % 12 === 0 ? [line, line] : [line]
  }),
].join('\n')
export const salesByRegion = Object.fromEntries(
  REGIONS.map((region) => [
    region,
    cents(sold.filter((one) => one.region === region).reduce((sum, one) => sum + one.amount, 0)),
  ]),
)

export function cents(value: number): number {
  return Math.round(value * 100) / 100
}
