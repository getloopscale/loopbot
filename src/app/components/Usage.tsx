import { CostMeter } from 'loopzero-ui'

import type { UsageView } from '../../shared/bots'

const count = new Intl.NumberFormat('en')

/** What the bot cost. A plan has no price for each message, so those turns show their tokens only. */
export function Usage({ usage }: { usage: UsageView }) {
  const { days, turns, tokens, costUsd, unpriced } = usage
  const period = `Last ${days} days`
  return (
    <section aria-label="Cost" className="grid gap-3 border-border border-t pt-6">
      <h3 className="font-medium">Cost</h3>
      {turns > unpriced ? <CostMeter title={period} cost={costUsd} /> : null}
      <p className="text-muted-foreground text-sm">
        {turns === 0
          ? 'Nothing yet.'
          : `${period}: ${count.format(turns)} turns, ${count.format(tokens)} tokens.`}
        {unpriced === 0
          ? ''
          : ` ${count.format(unpriced)} of them ran on a plan or a model without a price.`}
      </p>
    </section>
  )
}
