import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  adjustOpenInterestForSplits,
  extractCompletedSplits,
  type OkxCorporateActionEvent,
} from '../src/utils/corporateActions'

describe('corporateActions split adjustment', () => {
  it('extracts only completed split/reverse-split events sorted chronologically', () => {
    const events: OkxCorporateActionEvent[] = [
      {
        actionType: 'CASH_DIVIDEND',
        caClass: 'DIVIDEND',
        status: 'COMPLETED',
        plannedCutoverAt: '2026-11-10T01:00:00Z',
      },
      {
        actionType: 'STOCK_SPLIT',
        caClass: 'SPLIT',
        status: 'SCHEDULED',
        ratioFrom: '1',
        ratioTo: '4',
        plannedCutoverAt: '2026-12-05T01:00:00Z',
      },
      {
        actionType: 'STOCK_SPLIT',
        caClass: 'SPLIT',
        status: 'COMPLETED',
        ratioFrom: '1',
        ratioTo: '8',
        plannedCutoverAt: '2026-11-20T01:00:00Z',
      },
      {
        actionType: 'REVERSE_STOCK_SPLIT',
        caClass: 'SPLIT',
        status: 'COMPLETED',
        ratioFrom: '10',
        ratioTo: '1',
        plannedCutoverAt: '2025-06-01T01:00:00Z',
      },
    ]

    assert.deepEqual(extractCompletedSplits(events), [
      { cutoverMs: Date.parse('2025-06-01T01:00:00Z'), quantityFactor: 0.1 },
      { cutoverMs: Date.parse('2026-11-20T01:00:00Z'), quantityFactor: 8 },
    ])
  })

  it('scales pre-split daily OI rows without touching cutover-straddling post-split bars or oiUsd', () => {
    const splits = extractCompletedSplits([
      {
        actionType: 'STOCK_SPLIT',
        caClass: 'SPLIT',
        status: 'COMPLETED',
        ratioFrom: '1',
        ratioTo: '8',
        plannedCutoverAt: '2026-11-20T01:00:00Z',
      },
    ])

    const rows: Array<[string, string, string, string]> = [
      // Post-split daily bar
      [
        String(Date.parse('2026-11-20T16:00:00Z')),
        '600000',
        '600000',
        '48000000',
      ],
      // Straddling bar: opens before 01:00Z cutover, closes after -> already post-split
      [
        String(Date.parse('2026-11-19T16:00:00Z')),
        '750000',
        '750000',
        '61000000',
      ],
      // Pre-split daily bar: closes 2026-11-19T16:00:00Z <= cutover -> scale ×8
      [
        String(Date.parse('2026-11-18T16:00:00Z')),
        '105000',
        '105000',
        '84000000',
      ],
    ]

    const adjusted = adjustOpenInterestForSplits(rows, '1D', splits)
    assert.deepEqual(adjusted, [
      rows[0],
      rows[1],
      [
        String(Date.parse('2026-11-18T16:00:00Z')),
        '840000',
        '840000',
        '84000000',
      ],
    ])
  })

  it('compounds multiple historical splits accurately on hourly bars', () => {
    const splits = [
      { cutoverMs: Date.parse('2026-11-10T01:00:00Z'), quantityFactor: 2 },
      { cutoverMs: Date.parse('2026-11-20T01:00:00Z'), quantityFactor: 8 },
    ]

    const rows: Array<[string, string, string, string]> = [
      // After both splits -> ×1
      [String(Date.parse('2026-11-20T01:00:00Z')), '800', '800', '80000'],
      // Between splits -> ×8
      [String(Date.parse('2026-11-20T00:00:00Z')), '100', '100', '80000'],
      // Before both splits -> ×16
      [String(Date.parse('2026-11-10T00:00:00Z')), '50', '50', '80000'],
    ]

    const adjusted = adjustOpenInterestForSplits(rows, '1H', splits)
    assert.deepEqual(adjusted, [
      rows[0],
      [String(Date.parse('2026-11-20T00:00:00Z')), '800', '800', '80000'],
      [String(Date.parse('2026-11-10T00:00:00Z')), '800', '800', '80000'],
    ])
  })
})
