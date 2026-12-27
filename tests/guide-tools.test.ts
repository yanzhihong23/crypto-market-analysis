import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { disciplineEn } from '../src/i18n/discipline/en'
import { indicatorsEn } from '../src/i18n/indicators/en'
import { theoriesEn } from '../src/i18n/theories/en'
import { GUIDE_ANCHORS } from '../src/utils/guideAnchors'
import { calculatePositionSize } from '../src/utils/positionSizer'

describe('positionSizer calculations', () => {
  it('computes long size, leverage, R targets, and custom planned R', () => {
    const res = calculatePositionSize({
      equity: 10_000,
      riskPercent: 1,
      entry: 100,
      stop: 95,
      target: 112.5,
    })
    assert.ok(res)
    assert.equal(res.side, 'long')
    assert.equal(res.riskAmount, 100)
    assert.equal(res.stopDistance, 5)
    assert.equal(res.stopDistancePercent, 5)
    assert.equal(res.size, 20)
    assert.equal(res.notional, 2000)
    assert.equal(res.leverage, 0.2)
    assert.deepEqual(
      res.rTargets.map((r) => [r.multiple, r.price, r.profit]),
      [
        [1.5, 107.5, 150],
        [2, 110, 200],
        [3, 115, 300],
      ],
    )
    assert.equal(res.plannedR, 2.5)
    assert.equal(res.plannedProfit, 250)
  })

  it('computes short side automatically and omits non-positive short R targets', () => {
    const res = calculatePositionSize({
      equity: 5_000,
      riskPercent: 2,
      entry: 100,
      stop: 140,
      target: 60,
    })
    assert.ok(res)
    assert.equal(res.side, 'short')
    assert.equal(res.riskAmount, 100)
    assert.equal(res.size, 2.5)
    // 1.5R = 40, 2R = 20, 3R = -20 (omitted because <= 0)
    assert.deepEqual(
      res.rTargets.map((r) => [r.multiple, r.price]),
      [
        [1.5, 40],
        [2, 20],
      ],
    )
    assert.equal(res.plannedR, 1)
    assert.equal(res.plannedProfit, 100)
  })

  it('returns null when required inputs are missing or entry equals stop', () => {
    assert.equal(
      calculatePositionSize({
        equity: 10_000,
        riskPercent: 1,
        entry: 100,
        stop: 100,
      }),
      null,
    )
    assert.equal(
      calculatePositionSize({
        equity: 0,
        riskPercent: 1,
        entry: 100,
        stop: 95,
      }),
      null,
    )
  })
})

describe('guide anchors integrity', () => {
  it('ensures every Command Palette guide anchor resolves to a real section ID', () => {
    const disciplineIds = new Set([
      ...disciplineEn.sections.map((s) => s.id),
      'sizer',
    ])
    const indicatorIds = new Set([
      indicatorsEn.path.id,
      indicatorsEn.overview.id,
      indicatorsEn.compare.id,
      indicatorsEn.divergence.id,
      indicatorsEn.misreads.id,
      indicatorsEn.combine.id,
      ...indicatorsEn.categories.map((c) => c.id),
      ...indicatorsEn.categories.flatMap((c) => c.indicators.map((i) => i.id)),
    ])
    const theoryIds = new Set([
      theoriesEn.path.id,
      theoriesEn.overview.id,
      theoriesEn.compare.id,
      theoriesEn.combine.id,
      ...theoriesEn.theories.map((t) => t.id),
    ])

    for (const anchor of GUIDE_ANCHORS) {
      if (anchor.path === '/discipline') {
        assert.ok(
          disciplineIds.has(anchor.hash),
          `Missing discipline anchor #${anchor.hash}`,
        )
      } else if (anchor.path === '/indicators') {
        assert.ok(
          indicatorIds.has(anchor.hash),
          `Missing indicators anchor #${anchor.hash}`,
        )
      } else if (anchor.path === '/theories') {
        assert.ok(
          theoryIds.has(anchor.hash),
          `Missing theories anchor #${anchor.hash}`,
        )
      } else {
        assert.fail(`Unexpected guide anchor path: ${anchor.path}`)
      }
    }
  })
})
