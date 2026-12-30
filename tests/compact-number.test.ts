import { it } from 'node:test'
import assert from 'node:assert/strict'

import { compactNumberFormatter } from '../src/utils'

it('uses uppercase trading units and promotes rounded amounts at unit boundaries', () => {
  for (const [amount, label] of [
    [0, '0'],
    [999, '999'],
    [1_000, '1K'],
    [999_500, '1M'],
    [7_600_000, '7.6M'],
    [358_000_000, '358M'],
    [999_500_000, '1B'],
    [2_100_000_000, '2.1B'],
    [1_000_000_000_000, '1T'],
  ] as const) {
    assert.equal(compactNumberFormatter(amount), label)
  }
})
