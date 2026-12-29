import { it } from 'node:test'
import assert from 'node:assert/strict'

import { describeReading } from '../src/i18n/observation'
import { sessionReading, type Reading } from '../src/utils/observation'
import type { OkxKline } from '../src/types/okx'

it('session highlights use raw thresholds and distinguish missing basis from zero', () => {
  const bar = (amount: number, high: number): OkxKline => [
    '0',
    '100',
    String(high),
    '100',
    '100',
    '1',
    '1',
    String(amount),
    '1',
  ]
  const prior = Array.from({ length: 22 }, () => bar(100, 101))
  const bases = prior.map((_, i) => i)
  const hit = sessionReading([bar(300, 102.96), ...prior], undefined, bases)
  assert.ok(hit)
  const result = describeReading(hit, true, 'regular')
  assert.deepEqual(
    result.metrics.map((m) => [m.value, m.hit]),
    [
      ['3.0×', true],
      ['2.96×', false],
      ['—', false],
    ],
  )
  assert.match(result.reason, /常规时段.*成交额触发.*22 根/)
  assert.equal(
    sessionReading([bar(299, 102.96), ...prior], undefined, bases),
    null,
  )
  const basis = sessionReading([bar(100, 101), ...prior], -100, bases)
  assert.ok(basis)
  const english = describeReading(basis, false, 'off')
  assert.match(english.reason, /Off hours.*Triggered by Basis/)
  assert.deepEqual(
    english.metrics.map((m) => m.hit),
    [false, false, true],
  )
})

it('observation explanations retain direction, time windows and adaptive thresholds', () => {
  const label = (r: Pick<Reading, 'kind' | 'evidence' | 'flowSide'>) =>
    describeReading({ window: 30, side: 0, detail: '', ...r }, true, 'regular')
  const unwind = label({
    kind: 'exit',
    evidence: {
      type: 'position',
      oi: -2,
      move: 0.2,
      range: 0.4,
      volumeRatio: 0.57,
      oiLimit: 1.42,
      priceLimit: 0.85,
    },
  })
  assert.match(unwind.reason, /30m.*1.42%.*0.85%.*80%/)
  assert.deepEqual(
    unwind.metrics.map((x) => x.hit),
    [true, true, true, false],
  )
  const cascade = label({
    kind: 'accelerating',
    flowSide: 'long',
    evidence: { type: 'pace', before: 0.04, recent: 0.152, minimum: 0.12 },
  })
  assert.equal(cascade.label, '多头强平加速')
  assert.equal(cascade.metrics[0].value, '0.192%')
  assert.match(cascade.reason, /0.120%.*1.5 倍/)
})
