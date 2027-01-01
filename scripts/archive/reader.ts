import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { lstat, open } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pipeline } from 'node:stream/promises'
import { createGunzip } from 'node:zlib'

import {
  type ArchiveFact,
  type ArchiveFile,
  type ArchiveManifest,
  type ArchiveMode,
  type ArchiveQuality,
  type ArchiveSeries,
  expectedPoints,
  parseManifest,
  parseSeries,
  parseQuality,
  parseBarrier,
  parseFact,
  requireArchive,
} from './validation.ts'

export type {
  ArchiveFact,
  ArchiveFile,
  ArchiveManifest,
  ArchiveMode,
  ArchiveQuality,
  ArchiveSeries,
}

export type ArchiveChange = { atMs: number; fact: ArchiveFact }

export interface ArchiveReader {
  manifest: ArchiveManifest
  series: ArchiveSeries[]
  quality: ArchiveQuality
  changes(mode: ArchiveMode, lagMs?: number): AsyncGenerator<ArchiveChange>
  close(): void
}

const metaLimit = 16 * 1024 ** 2
const lineLimit = 64 * 1024
const inflatedLimit = 8 * 1024 ** 3
const decode = new TextDecoder('utf8', { fatal: true })

async function regular(path: string, limit: number) {
  const stat = await lstat(path)
  requireArchive(
    stat.isFile() && stat.size <= limit,
    'expected a bounded regular file: ' + path,
  )
  const fd = await open(
    path,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  )
  try {
    const actual = await fd.stat()
    requireArchive(
      actual.dev === stat.dev &&
        actual.ino === stat.ino &&
        actual.size === stat.size,
      'file changed',
    )
    return fd
  } catch (e) {
    await fd.close()
    throw e
  }
}
async function metadata(
  path: string,
  sha256: string,
  bytes?: number,
): Promise<unknown> {
  const fd = await regular(path, metaLimit)
  try {
    const data = await fd.readFile()
    requireArchive(
      (bytes === undefined || bytes === data.length) &&
        createHash('sha256').update(data).digest('hex') === sha256,
      'metadata digest mismatch: ' + path,
    )
    return JSON.parse(decode.decode(data))
  } finally {
    await fd.close()
  }
}

// Update the digest on compressed bytes. Output stays private until every
// artifact passes its checksum, row count, schema and semantic checks.
async function scan(
  root: string,
  file: ArchiveFile,
  consume: (value: unknown) => void,
  budget: { remaining: number },
) {
  const fd = await regular(join(root, file.path), file.bytes)
  const hash = createHash('sha256')
  let rows = 0,
    bytes = 0
  try {
    await pipeline(
      fd.createReadStream({ autoClose: false }),
      async function* (input) {
        for await (const block of input) {
          bytes += block.length
          requireArchive(
            bytes <= file.bytes,
            'compressed size exceeds manifest',
          )
          hash.update(block)
          yield block
        }
      },
      createGunzip(),
      async (input) => {
        let tail: Buffer = Buffer.alloc(0)
        const row = (data: Buffer) => {
          requireArchive(
            data.length <= lineLimit && ++rows <= file.rows,
            'JSONL row limit exceeded',
          )
          consume(JSON.parse(decode.decode(data)))
        }
        for await (const block of input) {
          budget.remaining -= block.length
          requireArchive(
            budget.remaining >= 0,
            'decompressed snapshot exceeds limit',
          )
          const data = tail.length ? Buffer.concat([tail, block]) : block
          let start = 0
          for (
            let i = data.indexOf(10);
            i !== -1;
            i = data.indexOf(10, start)
          ) {
            row(data.subarray(start, i))
            start = i + 1
          }
          tail = data.subarray(start)
          requireArchive(
            tail.length <= lineLimit,
            'unterminated long JSONL row',
          )
        }
        if (tail.length) row(tail)
      },
    )
    requireArchive(
      bytes === file.bytes &&
        rows === file.rows &&
        hash.digest('hex') === file.sha256,
      'file integrity mismatch: ' + file.path,
    )
  } finally {
    await fd.close()
  }
}

// SQLite integers cannot represent arbitrary v1 sequence numbers. A fixed-width
// digit count prefix preserves unsigned numeric ordering for all admitted strings.
const ordinal = (seq: string) => String(seq.length).padStart(3, '0') + seq
function before(a: ArchiveFact, b: ArchiveFact) {
  if (a.usable_ms !== b.usable_ms) return a.usable_ms < b.usable_ms
  if (a.seq !== b.seq) return BigInt(a.seq) < BigInt(b.seq)
  if (a.series_id !== b.series_id) return a.series_id < b.series_id
  if (a.event_ms !== b.event_ms) return a.event_ms < b.event_ms
  return a.subkey < b.subkey
}

// A newer revision can become usable earlier than its predecessor. Never let
// that late predecessor undo a correction, including a withdrawal.
const keyMatch =
  'n.series=f.series AND n.event=f.event AND n.subkey=f.subkey AND n.seq>f.seq'
const observed = `SELECT visible AS at_ms, body FROM fact f
 WHERE NOT EXISTS (SELECT 1 FROM fact n WHERE ${keyMatch} AND n.visible<=f.visible)
 ORDER BY visible,seq,series,event,subkey`
const historical = `SELECT ending AS at_ms, body FROM fact f
 WHERE withdrawn=0 AND NOT EXISTS (SELECT 1 FROM fact n WHERE ${keyMatch})
 ORDER BY ending,seq,series,event,subkey`

// Reconcile the quality ledger against the verified bytes, independently of
// producer counters. Numeric ordinal order also handles a delayed predecessor.
function reconcile(
  db: DatabaseSync,
  series: Map<string, ArchiveSeries>,
  quality: ArchiveQuality,
  hasBarriers: boolean,
) {
  const scan =
    db.prepare(`SELECT event,subkey,visible,ending,withdrawn FROM fact
    WHERE series=? ORDER BY event,subkey,seq`)
  for (const q of quality.series) {
    let keys = 0,
      revisions = 0,
      complete = 0,
      onTime = 0
    let priorEvent = -1,
      priorSubkey = '',
      final = 0,
      timely = 0
    for (const row of scan.iterate(q.series_id)) {
      if (row.event !== priorEvent || row.subkey !== priorSubkey) {
        complete += final
        onTime += timely
        final = timely = 0
        keys++
        priorEvent = Number(row.event)
        priorSubkey = String(row.subkey)
      } else revisions++
      final = row.withdrawn === 0 ? 1 : 0
      if (Number(row.visible) - Number(row.ending) <= q.deadline_ms)
        timely = final
    }
    requireArchive(
      q.revisions === revisions &&
        q.complete === complete + final &&
        (!hasBarriers || q.on_time === onTime + timely) &&
        q.expected === expectedPoints(series.get(q.series_id)!, keys),
      'quality disagrees with facts: ' + q.series_id,
    )
  }
}

/** Verify a local exchange package against a separately obtained manifest hash.
 * The anonymous index isolates the approved bytes from later file changes.
 * Release it with close() after consuming the snapshot. */
export async function openArchive(
  manifestPath: string,
  trustedSha256: string,
): Promise<ArchiveReader> {
  requireArchive(
    /^[a-f0-9]{64}$/.test(trustedSha256),
    'trusted SHA-256 required',
  )
  const path = resolve(manifestPath)
  const root = dirname(path)
  requireArchive(
    (await lstat(root)).isDirectory(),
    'snapshot root must not be a symlink',
  )
  const manifest = parseManifest(await metadata(path, trustedSha256))
  const cutoff = BigInt(manifest.cutoff_seq)
  const files = new Map(manifest.files.map((f) => [f.path, f]))
  async function load(name: string) {
    const file = files.get(name)
    requireArchive(file, 'missing ' + name)
    return metadata(join(root, name), file.sha256, file.bytes)
  }
  const series = parseSeries(await load('series.json'), manifest)
  const byId = new Map(series.map((s) => [s.series_id, s]))
  const quality = parseQuality(await load('quality.json'), manifest, byId)
  requireArchive(
    files.get('series.json')?.rows === series.length &&
      files.get('quality.json')?.rows === 1,
    'metadata row count mismatch',
  )
  const barriers = files.get('barriers.jsonl.gz')
  const modes = new Set(manifest.modes)
  requireArchive(
    barriers || !modes.has('observed'),
    'observed mode requires barriers',
  )
  requireArchive(
    (await lstat(join(root, 'facts'))).isDirectory(),
    'facts must not be a symlink',
  )
  const db = new DatabaseSync('')
  const budget = { remaining: inflatedLimit }
  try {
    db.exec(`PRAGMA journal_mode=OFF; PRAGMA temp_store=FILE;
   CREATE TABLE barrier(seq TEXT PRIMARY KEY, published INTEGER NOT NULL) WITHOUT ROWID;
   CREATE TABLE fact(series TEXT,event INTEGER,subkey TEXT,seq TEXT,visible INTEGER,ending INTEGER,withdrawn INTEGER,body TEXT,
      PRIMARY KEY(series,event,subkey,seq)) WITHOUT ROWID;
   BEGIN;`)
    if (barriers) {
      const add = db.prepare('INSERT OR IGNORE INTO barrier VALUES (?,?)')
      let lastTime = -1,
        lastSeq = -1n
      await scan(
        root,
        barriers,
        (row) => {
          const b = parseBarrier(row)
          const seq = BigInt(b.visible_seq)
          requireArchive(
            (lastTime !== -1 || b.published_ms <= manifest.warmup_from_ms) &&
              b.published_ms >= lastTime &&
              b.published_ms <= quality.as_of_ms &&
              seq >= lastSeq &&
              seq <= cutoff,
            'invalid barrier order or coverage',
          )
          lastTime = b.published_ms
          lastSeq = seq
          add.run(ordinal(b.visible_seq), lastTime)
        },
        budget,
      )
      requireArchive(lastSeq === cutoff, 'missing cutoff barrier')
    }
    const published = db.prepare(
      'SELECT published FROM barrier WHERE seq>=? ORDER BY seq LIMIT 1',
    )
    const add = db.prepare('INSERT INTO fact VALUES (?,?,?,?,?,?,?,?)')
    for (const file of manifest.files) {
      if (!file.path.startsWith('facts/')) continue
      let prev: ArchiveFact | undefined
      await scan(
        root,
        file,
        (row) => {
          const f = parseFact(row, byId, cutoff)
          requireArchive(
            f.event_ms >= manifest.warmup_from_ms &&
              f.event_ms < manifest.labels_until_ms &&
              f.recorded_ms <= quality.as_of_ms,
            'fact outside snapshot bounds',
          )
          requireArchive(
            !prev || before(prev, f),
            'out-of-order or duplicate fact',
          )
          prev = f
          const seq = ordinal(f.seq)
          const at = barriers ? Number(published.get(seq)?.published) : 0
          requireArchive(
            Number.isSafeInteger(at) && (!barriers || at >= f.recorded_ms),
            'invalid fact publication barrier',
          )
          add.run(
            f.series_id,
            f.event_ms,
            f.subkey,
            seq,
            Math.max(at, f.usable_ms),
            f.end_ms,
            Number(f.state === 'withdrawn'),
            JSON.stringify(f),
          )
        },
        budget,
      )
    }
    reconcile(db, byId, quality, Boolean(barriers))
    db.exec('COMMIT; PRAGMA query_only=ON')
    return {
      manifest,
      series,
      quality,
      close: () => {
        if (db.isOpen) db.close()
      },
      async *changes(mode, lagMs) {
        requireArchive(modes.has(mode), 'unsupported mode')
        const past = mode === 'historical'
        const lag = past ? lagMs : 0
        requireArchive(
          lag !== undefined && Number.isSafeInteger(lag) && lag >= 0,
          'historical mode requires explicit non-negative lagMs',
        )
        for (const row of db.prepare(past ? historical : observed).iterate()) {
          const atMs = Number(row.at_ms) + lag
          requireArchive(
            Number.isSafeInteger(atMs),
            'effective timestamp overflow',
          )
          yield { atMs, fact: JSON.parse(String(row.body)) as ArchiveFact }
        }
      },
    }
  } catch (e) {
    db.close()
    throw e
  }
}
