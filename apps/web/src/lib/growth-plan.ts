import type { Paddle } from '@paddle/paddle-js'
import { PADDLE_PRICE_IDS } from '@/lib/paddle-config'

/** What the Growth plan adds over Creator, as the upgrade prompts list it. */
export const GROWTH_BENEFITS = [
  '5 publications',
  'Unlimited topics',
  '10 auto-published posts/week',
  'Up to 5 custom writing styles',
  'Priority support',
]

export interface GrowthPrices {
  /** "$19.00" */
  monthly: string
  /** The yearly total, "$190.00". */
  yearly: string
  /** The yearly price spread over twelve months, "$15.83". */
  yearlyPerMonth: string
  /** How much cheaper yearly is, in whole percent. */
  savingsPercent: number
}

/** The Growth plan's prices in the reader's currency, from Paddle; null when Paddle doesn't have both. */
export async function fetchGrowthPrices(paddle: Paddle): Promise<GrowthPrices | null> {
  const preview = await paddle.PricePreview({
    items: [
      { priceId: PADDLE_PRICE_IDS.growthMonthly, quantity: 1 },
      { priceId: PADDLE_PRICE_IDS.growthYearly, quantity: 1 },
    ],
  })
  const lines = preview.data.details.lineItems
  const monthlyLine = lines.find((item) => item.price.id === PADDLE_PRICE_IDS.growthMonthly)
  const yearlyLine = lines.find((item) => item.price.id === PADDLE_PRICE_IDS.growthYearly)
  if (!monthlyLine || !yearlyLine) return null

  const monthly = monthlyLine.formattedTotals.subtotal
  const yearly = yearlyLine.formattedTotals.subtotal
  const monthlyAmount = Number(monthly.replace(/[^\d.]/g, ''))
  const yearlyPerMonth = Number(yearly.replace(/[^\d.]/g, '')) / 12
  const currency = monthly.match(/^[^\d]+/)?.[0] ?? '$'
  return {
    monthly,
    yearly,
    yearlyPerMonth: `${currency}${yearlyPerMonth.toFixed(2)}`,
    savingsPercent: Math.round((1 - yearlyPerMonth / monthlyAmount) * 100),
  }
}
