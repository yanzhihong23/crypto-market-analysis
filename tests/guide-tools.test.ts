import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { disciplineEn } from '../src/i18n/discipline/en'
import { disciplineZh } from '../src/i18n/discipline/zh'
import { indicatorsEn } from '../src/i18n/indicators/en'
import { indicatorsZh } from '../src/i18n/indicators/zh'
import { theoriesEn } from '../src/i18n/theories/en'
import { theoriesZh } from '../src/i18n/theories/zh'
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
  it('keeps navigation unique, localized and reachable', () => {
    for (const [ind, th, disc] of [
      [indicatorsZh, theoriesZh, disciplineZh],
      [indicatorsEn, theoriesEn, disciplineEn],
    ] as const) {
      const ids = ind.categories.flatMap((c) => [
        c.id,
        ...c.indicators.map((i) => i.id),
      ])
      assert.equal(new Set(ids).size, ids.length)
      assert.deepEqual(
        ids,
        indicatorsEn.categories.flatMap((c) => [
          c.id,
          ...c.indicators.map((i) => i.id),
        ]),
      )
      const schools = th.theories.map((t) => t.id)
      assert.deepEqual(
        schools,
        theoriesEn.theories.map((t) => t.id),
      )
      for (const [id] of [
        ...ind.path.steps.flatMap((step) => step.links),
        ...ind.markets,
      ])
        assert.ok([...ids, ind.divergence.id].includes(id), id)
      for (const [id] of [
        ...th.path.steps.flatMap((step) => step.links),
        ...th.study.rows,
      ])
        assert.ok(schools.includes(id), id)
      assert.deepEqual(
        disc.sections.map((s) => s.id),
        disciplineEn.sections.map((s) => s.id),
      )
      assert.equal(disc.sections.filter((s) => s.group).length, 4)
      assert.equal(
        disc.sections.flatMap((s) => s.blocks).filter((b) => b.kind === 'sizer')
          .length,
        1,
      )
    }
  })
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

describe('cost-adjusted sizing', () => {
  for (const stop of [95, 105]) {
    it('respects the risk budget and net targets with stop ' + stop, () => {
      const input = {
        equity: 10000,
        riskPercent: 1,
        entry: 100,
        stop,
        feePercent: 0.05,
        slippagePercent: 0.01,
      }
      const result = calculatePositionSize(input)!
      assert.ok(
        Math.abs(result.size * (100 + stop) * 0.0006 - result.stopCosts) < 1e-9,
      )
      assert.ok(Math.abs(result.size * 5 + result.stopCosts - 100) < 1e-9)
      for (const target of result.rTargets) {
        const planned = calculatePositionSize({
          ...input,
          target: target.price,
        })!
        assert.ok(Math.abs(planned.plannedR! - target.multiple) < 1e-9)
        assert.ok(Math.abs(planned.plannedProfit! - target.profit) < 1e-9)
      }
    })
  }
  it('rejects invalid costs and risk budgets', () => {
    const input = { equity: 10000, riskPercent: 1, entry: 100, stop: 95 }
    for (const bad of [
      { riskPercent: 101 },
      { feePercent: -1 },
      { slippagePercent: NaN },
      { slippagePercent: 90, feePercent: 10 },
    ])
      assert.equal(calculatePositionSize({ ...input, ...bad }), null)
  })
})
