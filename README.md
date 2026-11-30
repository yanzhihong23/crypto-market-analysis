# Vigil

**Perpetuals, watched.** A live board for perpetual futures — prices, positioning
and the readings that say when one of them has left its usual range.

The market has no bell, so the board is built to be left open: a card rings only
when two independent kinds of reading disagree with normal at the same time, and
an alert fires on the edge rather than on the state.

## Documentation

- **[Signals](docs/signals.md)** — what each of the seventeen readings measures,
  when it fires, how regimes and high-priority tiers are classified, and how the
  offline backtester works. ([中文](docs/signals.zh.md))
- **[Trading discipline](docs/trading-discipline.md)** — chart-reading workflow,
  indicator combinations, and risk rules. Prefer the in-app page at `/discipline`.
  ([中文](docs/trading-discipline.zh.md))

## Running it

Node 24 and pnpm; both are pinned in `package.json`.

```bash
pnpm install
```

```bash
pnpm dev
```

No credentials are needed — every source is a public exchange endpoint. On a
machine that cannot reach OKX directly, copy `.env.example` to `.env` and set
`DEV_PROXY` (or export `HTTPS_PROXY` in the shell) so Vite's `/okx` proxy routes
outbound requests through your proxy.

| Script                | Does                                                                     |
| --------------------- | ------------------------------------------------------------------------ |
| `pnpm dev`            | Vite dev server, with the proxy the statistics endpoints need            |
| `pnpm build`          | Typecheck, then build                                                    |
| `pnpm preview`        | Serve the build                                                          |
| `pnpm test`           | Run unit tests (`tests/*.test.ts`) with Node's built-in runner           |
| `pnpm lint`           | ESLint with `--fix`                                                      |
| `pnpm backtest`       | Run the causal offline signal backtester (`scripts/backtest-signals.ts`) |
| `pnpm docs`           | Reprint `docs/trading-discipline*.md` from the page's content            |
| `pnpm download-logos` | Fetch local symbol logos into `public/logos`                             |

Commits run Prettier and ESLint over the staged files, and the message is
checked against conventional-commit rules.

## What is on it

| Page          |                                                                               |
| ------------- | ----------------------------------------------------------------------------- |
| `/`           | OKX perpetuals — grouped watchlist, live signals, price alerts, detail charts |
| `/binance`    | Binance perpetuals                                                            |
| `/signals`    | Signal Effectiveness Lab — IndexedDB journal, 5m backfill, backtest analytics |
| `/theories`   | Technical analysis theories reference                                         |
| `/indicators` | Technical indicators reference                                                |
| `/discipline` | Chart-reading tips and trading discipline                                     |

The legacy `/charts` route still resolves for saved links, though it is hidden
from the top navigation. The interface supports English and Chinese as well as
light and dark schemes, both switched from the top bar.

### Board & detail highlights

- **Watchlist & layout** — pin symbols to the front, organize contracts into
  collapsible drag-and-drop groups, switch between full and compact cards, and
  read market-wide advancers/decliners and median change in the toolbar.
- **Detail dialog** — multi-timeframe ladder (`15m` / `1H` / `4H` / `1D` / `30D`),
  medium-term backdrop, synced `24H` / `3D` / `30D` price, L/S ratio, open
  interest and funding charts, plus an inline watchlist ticker switcher
  (searchable dropdown, `‹` / `›` buttons, and `←` / `→` shortcuts).
- **Alerts & tracking** — edge-triggered anomaly alerts with priority tiers,
  escalation caps, bottom ticker tape, desktop notifications, and distinct audio
  chimes for anomalies vs. user-defined target price alerts. Live alerts are
  recorded in IndexedDB and backfilled from 5m candles for follow-through and
  MFE/MAE review on `/signals`.

## How the data arrives

Prices, open interest, funding rates, the spot index and exchange liquidations
all stream over one OKX websocket. Liquidations are the odd one out: a single
subscription carries every swap on the exchange and is filtered to the watchlist
on arrival, since the channel offers no per-instrument form.

Everything else is polled. Candles are requested with `adjust=forward` so stock
perpetuals remain continuous across splits; they refresh once a minute for the
board, while the account ratio, taker split and elite-versus-crowd gap poll
every five minutes, and slower baselines poll every half hour to an hour. For
equity perpetuals (`instCategory === '3'`), open-interest history is
forward-adjusted against completed split events from `/public/corporate-actions`.

The exchange's statistics endpoints serve no CORS header, so they are bounced
off this app's own origin — `vercel.json` in production and the Vite proxy in
development — and paced by a limiter, one queue per path.

[docs/signals.md](docs/signals.md) has the cadence table and the reasoning behind
each threshold.

## Stack

React 19 · TypeScript · Vite · MUI · Zustand · Recharts · dnd-kit · react-router
