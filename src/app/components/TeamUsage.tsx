import { BotFace, CostMeter, Table } from 'loopzero-ui'

import type { BotRow, TeamUsageView } from '../../shared/bots'
import { useServer } from '../hooks/use-server'
import { Problem } from './Problem'
import { FORMER } from './Room'
import { ScreenHeader } from './ScreenHeader'
import { ScrollRegion } from './ScrollRegion'

const count = new Intl.NumberFormat('en')
const money = new Intl.NumberFormat('en', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 4,
})

/** What the team used in the last days, and which bot used it. */
export function TeamUsage({
  team,
  limit,
  onBack,
}: {
  team: readonly BotRow[]
  /** The most the owner lets the team cost. 0: no limit. */
  limit: number
  onBack: () => void
}) {
  const { data: usage, error } = useServer<TeamUsageView>('/usage')
  return (
    <>
      <ScreenHeader onBack={onBack}>
        <h2 className="flex-1 font-medium">Usage</h2>
      </ScreenHeader>
      <ScrollRegion label="Usage">
        <Problem>{error}</Problem>
        {usage === undefined ? null : (
          <>
            <section aria-label="Team" className="grid gap-3">
              <CostMeter
                title={`Last ${usage.days} days`}
                cost={usage.costUsd}
                {...(limit === 0 ? {} : { budget: limit })}
              />
              <p className="text-muted-foreground text-sm">
                {count.format(usage.turns)} {usage.turns === 1 ? 'turn' : 'turns'},{' '}
                {count.format(usage.tokens)} tokens.
                {usage.unpriced === 0
                  ? ''
                  : ' The cost leaves out what ran on a plan or on a model without a price.'}
              </p>
            </section>
            <Table.Container aria-label="By bot">
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.HeaderCell>Bot</Table.HeaderCell>
                    <Table.HeaderCell align="right">Turns</Table.HeaderCell>
                    <Table.HeaderCell align="right">Tokens</Table.HeaderCell>
                    <Table.HeaderCell align="right">Cost</Table.HeaderCell>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {usage.bots.map((one) => {
                    const bot = team.find(({ handle }) => handle === one.handle)
                    return (
                      <Table.Row key={one.handle}>
                        <Table.Cell>
                          <span className="flex items-center gap-2">
                            <BotFace
                              look={bot?.profile.face ?? FORMER.face}
                              seed={one.handle}
                              size={28}
                              still
                            />
                            {bot?.profile.name}
                          </span>
                        </Table.Cell>
                        <Table.Cell align="right" numeric>
                          {count.format(one.turns)}
                        </Table.Cell>
                        <Table.Cell align="right" numeric>
                          {count.format(one.tokens)}
                        </Table.Cell>
                        <Table.Cell align="right" numeric>
                          {one.turns > 0 && one.turns === one.unpriced
                            ? 'On a plan'
                            : money.format(one.costUsd)}
                        </Table.Cell>
                      </Table.Row>
                    )
                  })}
                </Table.Body>
              </Table>
            </Table.Container>
          </>
        )}
      </ScrollRegion>
    </>
  )
}
