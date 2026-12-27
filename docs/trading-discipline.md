# Chart reading and trading discipline

A general framework for watching a board: structure sets direction, indicators confirm and filter, discipline governs size and behaviour.

**Best read in the app** at [`/discipline`](/discipline), which lays this out as cards with contents navigation. This file is generated from the same source for Git and offline reading — edit the content module, not this file.

Back to the [README](../README.md) · the board’s readings are described in [signals.md](signals.md).

## Contents

- [The core of it](#the-core-of-it)
- [Reading order](#how-to-read-the-board)
- [Price structure](#candles-and-structure)
- [Indicators](#what-each-indicator-actually-answers)
- [Perpetual data](#perpetual-data-the-half-a-chart-cannot-show)
- [Recipes](#combinations-you-can-use-as-they-are)
- [What not to do](#combinations-to-avoid-and-what-to-reach-for-instead)
- [Market regime](#regime-first-then-strategy-then-indicators)
- [Perpetual mechanics](#perpetuals-price-margin-liquidation-funding)
- [Leverage and symbols](#leverage-bands-and-choosing-what-to-trade)
- [Execution and exits](#execution-exits-and-adding)
- [Timing and events](#timing-and-events)
- [How it goes wrong](#the-usual-ways-it-goes-wrong)
- [Using Vigil](#working-with-the-vigil-board-optional-rules)
- [The rules](#trading-discipline)
- [Before entering](#checklist-before-you-enter)
- [Review and journal](#review-and-journal-template)

## The core of it

| Dimension                        | Guidance           |
| -------------------------------- | ------------------ |
| Reading order                    | Structure first    |
| Base risk per trade (2% ceiling) | 1%                 |
| Bar to entry                     | Two sources        |
| Default state                    | Flat is a position |

> Indicators are different projections of the same price, and stacking more of the same kind does not raise your hit rate. A combination that works is trend/structure + momentum + volatility or volume, each answering a different question. The trap specific to perpetuals is treating leverage or margin used as "risk" — the real risk is what the account loses when the stop is hit. Fix the risk percentage, size back from ATR or the invalidation level, and set a separate daily loss limit (4R–6R) as the actual fuse. What that percentage should be is not a question of whether the position comes out big enough to bother with — 1% risk against a 2% stop is half your equity in notional — but of how deep a drawdown you are buying with the size of each win.

## How to read the board

### 1. Fix the structure first

Daily and 4H give you trend, swing highs and lows, and the levels that matter; 15m–5m only time the entry. When the higher timeframe has no direction, the lower one is all noise.

### 2. Indicators confirm

Use moving averages and MACD to check you are with the trend, RSI or KD for exhaustion and divergence, Bollinger or ATR to size volatility and stop width — never to predict direction.

### 3. Volume and the book

Volume, VWAP and open interest answer whether anyone is behind the move. A breakout on no volume, or price up while open interest falls, is a fake until proven otherwise.

### 4. Wait for agreement

At least two independent kinds of evidence pointing the same way: a structural break plus volume, or a pullback to the moving average with RSI turning up near its midline (40–50) and the MACD histogram turning. One indicator lighting up is not enough.

## Candles and structure

| Subject                  | What to do                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Timeframe alignment      | Only take trades with the higher timeframe. Against it, nothing more than a bounce or pullback scalp, at half size.                                                                                                                                                                                                                                                                                       |
| Levels first             | Prior highs and lows, round numbers, the daily and weekly open, high-volume nodes. On a perpetual there is a second layer: those are also where the stops are, so being swept through before the move goes the other way is the norm rather than an accident. Expect it — entering on the reclaim after the sweep beats resting a stop just behind the level. No clear invalidation level means no trade. |
| Spotting a fake break    | Thin volume on the break, a long wick rejecting it, no close holding above — treat it as a fake first.                                                                                                                                                                                                                                                                                                    |
| Expansion vs compression | The first high-volume candle out of a tight range carries the most information; chasing after a violent move rarely pays.                                                                                                                                                                                                                                                                                 |
| Wicks and closes         | Read the close against the body, not the intraday extreme. But separate two kinds of long wick here: one with volume, landing on a level, with no follow-through, is a rejection; one that happens inside a liquidation cascade, running through a shelf of stops and snapping back, is a clearing wick — it carries no direction, only a measurement of what was resting there.                          |
| Relative strength        | Pick the leader or the laggard within a group: what stays strong while the market is weak is the better long, and the reverse for shorts.                                                                                                                                                                                                                                                                 |

## What each indicator actually answers

Choose indicators by the role they play before arguing about parameters. Running two of the same kind — RSI and Stochastic, say — is close to counting the same evidence twice. Everything in this table is a rearrangement of price; the layer that only exists on a perpetual — funding, open interest, basis, liquidations — is not here, it has the next section to itself. Principles, formulas, chart readings and schematics live on the in-app Indicators page.

| Role                    | Usual tools                                                           | How to use it / how not to                                                                                                                                                                                                                                   |
| ----------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Trend and location      | MA / EMA (20·50·200), Ichimoku, VWAP, ADX                             | Price above the averages with the averages stacked bullish leans long; take the pullback that holds. Do not use a moving average cross as your only entry. ADX says how strong a trend is and never which way: under 20 read it as no trend, over 25 as one. |
| Momentum                | MACD, RSI, ROC, Stochastic                                            | Read direction and divergence: a new price high the oscillator does not follow means momentum is fading. Do not fight overbought readings in the middle of a trend.                                                                                          |
| Volatility and channels | Bollinger, Keltner, ATR, Donchian                                     | A break out of narrow bands often runs; ATR sets stop width. Do not chase a push through the band once the bands are already wide.                                                                                                                           |
| Volume                  | Volume, OBV, VWAP, volume profile                                     | A breakout needs volume to confirm; a quiet pullback is healthy. Price and volume disagreeing is a warning.                                                                                                                                                  |
| Structural helpers      | Fibonacci retracement/extension, pivots, horizontal supply and demand | A retracement level carries more weight where it lands on a prior high or low. Fibonacci alone is not a system.                                                                                                                                              |

## Perpetual data: the half a chart cannot show

Every row in the table above is a rearrangement of price, and would compute the same in any market. Funding, open interest, basis, the long/short ratio and liquidations are not: they describe positioning — who is holding what, at what carrying cost, and how fragile it is. A candle structurally cannot contain that, and it is the closest thing to an edge available to a retail trader here, precisely because it is not a lagging transform of price. Which is why it gets a section rather than a seventh row.

| Reading                                      | What it says                                                                    | How to use it                                                                                                                                                        |
| -------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Funding                                      | Which side is paying to hold, and how much                                      | Price it into R as a cost first. Sustained extremes mean one side is crowded — raise your guard for the reverse, but it cannot time anything                         |
| Open interest                                | How many contracts are open: money arriving or money leaving                    | Always read against price, per the quadrants below. On its own it means nothing                                                                                      |
| Basis                                        | How far the contract sits from the spot index                                   | An extreme premium is the contract chasing spot. Convergence is certain; its timing is not, so it is not an entry                                                    |
| Long/short ratio and elite-retail divergence | Crowding at the account level, and which side each group is on                  | Read the deviation from its own history, never the absolute level. A widening split tends to show up near turns                                                      |
| Liquidations                                 | Who is being removed involuntarily                                              | A risk switch, and the trigger for the squeeze recipe. Never trend confirmation                                                                                      |
| Taker direction / CVD                        | Who is crossing the spread to get filled, and the cumulative net taker delta    | One of the firmer pieces of directional evidence. Watch for price extremes unconfirmed by CVD (absorption/divergence); extreme spikes cluster near the end of a move |
| Order book depth walls                       | Bid/ask book imbalance and concentrated resting limit liquidity near key levels | Useful for resistance/support friction and slippage awareness; resting size can be pulled at any time (spoofing), so never treat a wall as a guaranteed turn         |
| Spread                                       | What getting in and out costs right now                                         | A cost, not a signal. When it widens is not when you open something new                                                                                              |

### Price against open interest: the four quadrants

| Combination         | What is happening                  | What it means                                                                                                          |
| ------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Price up, OI up     | New long money arriving            | The most trend-like combination there is. Hold with it, stop by structure                                              |
| Price up, OI down   | Shorts closing                     | Short covering, and the fuel is finite. Not a trend start — prefer trimming into strength                              |
| Price down, OI up   | New short money arriving           | The fall has participation. Treat bounces as retracements rather than bottoms                                          |
| Price down, OI down | Longs closing or being cleared out | Deleveraging, and it often lands near a durable low — but wait for the liquidations to stop before calling it an entry |

| Taken together                             | What it usually is                                             | What to do                                                                          |
| ------------------------------------------ | -------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Funding extreme + OI high + price stalling | Crowding has run out of room and a squeeze is building         | Stop adding, shorten the hold, and have the squeeze-reversal recipe ready           |
| Funding mild + OI rising with price        | A healthy trend with money arriving normally                   | Trade with it at a normal holding period; no reason to leave early                  |
| Liquidations spiking + OI collapsing       | The clearing is happening right now                            | Do not chase direction. Wait for it to stop and for the swept level to be reclaimed |
| Basis and funding disagreeing              | Spot and the contract are arguing; the evidence is not aligned | Lower your confidence in the trade — half size, or skip it                          |

### What this layer cannot do

- It describes positioning, not the future. Crowding runs for weeks, and extreme funding is never an entry by itself.
- It changes your bar and your size, not your direction — direction still comes from structure.
- Read every one of these as a deviation from its own history rather than an absolute: what counts as normal funding, basis or ratio differs wildly between contracts.

## Combinations you can use as they are

### Trend pullback (trending market)

- **Setup**: Price above EMA20/50 for longs, below for shorts, with the higher-timeframe MACD histogram on the same side.
- **Entry**: A pullback into EMA20 or the Bollinger midline, RSI turning back up from the middle of its range (around 40–50) without breaking the prior low.
- **Filter**: Volume drying up into the pullback and picking back up on the resumption; ATR normal, not blown out.
- **Target**: The prior high, or the last leg projected from here. Check it clears 1.5R before taking it.
- **Invalidation**: A close below the moving average being tested, or below the prior swing low.

### Breakout continuation (after compression)

- **Setup**: Bollinger bandwidth or ATR near recent lows — volatility compressed.
- **Entry**: A close through the range, the Donchian channel or the prior high, on clearly expanded volume.
- **Confirmation**: The MACD histogram flipping the way of the break, or price holding the right side of VWAP or the broken average.
- **Target**: The height of the range projected from the break. If that is under 1.5R, let it go.
- **Invalidation**: A long wick through the level that closes back inside, or volume dying immediately after the break.

### Divergence reversal (range or late trend)

- **Setup**: The higher timeframe has gone sideways or the trend has flattened — not the middle of a one-way move.
- **Signal**: Price makes a new high or low that RSI or MACD does not follow.
- **Entry**: Wait for structure to confirm — a short-term trendline break or a reclaimed key candle — rather than entering the moment divergence appears.
- **Target**: The previous structural low or high, or the midline. A reversal trade does not chase a distant target.
- **Caution**: In a strong trend divergence can print several times in a row. Small size, tight stop.

### Squeeze reversal (perpetuals only)

- **Setup**: Funding extreme on one side and staying there, open interest high — one side is crowded enough to be paying to stay.
- **Trigger**: A liquidation cascade drives price through a level while open interest drops hard: positions being cleared out, not new money arriving.
- **Entry**: Wait for the liquidations to stop and for price to reclaim the swept level, then take the side that was squeezed out.
- **Target**: Where the squeezed leg began, or the last consolidation. A squeeze travels fast — do not mistake it for the start of a trend.
- **Invalidation**: A close still on the swept side, or a second cascade right behind the first — the clearing is not finished.

### Mean reversion (range-bound market)

- **Setup**: Price oscillating in a defined range, averages tangled, ADX low, no clear trend.
- **Entry**: A touch of the Bollinger band or the range edge with RSI into overbought or oversold and a rejection candle.
- **Target**: The midline or the opposite edge. Do not run a range playbook on the trend day that follows a break.
- **Switch off**: The moment a close breaks the range on volume, stop thinking in reversion.

## Combinations to avoid, and what to reach for instead

| Practice                                            | Verdict                                                        | Better                                                                                    |
| --------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| RSI + Stochastic + CCI together                     | Weak: all three are momentum, closely correlated               | Keep one momentum reading, add trend and volume                                           |
| Entering on a MACD cross alone                      | Weak: it lags, and a range market prints false ones repeatedly | The cross plus the right side of a key average plus a structural level                    |
| Treating the Bollinger bands as buy and sell points | Weak: a trend walks the band for a long time                   | Decide trend or range first, then decide whether a band touch is reversal or continuation |
| Retuning parameters every day                       | Weak: overfitting to the last few sessions                     | Fix a small set of parameters and filter with timeframe and structure                     |
| Fighting the higher timeframe with a lower one      | Weak: usually costs you both hit rate and payoff               | Higher timeframe for direction, lower one only for the entry                              |

### A set that is enough

- Main chart: EMA20 + EMA50 (or VWAP) + volume
- Sub chart: MACD or RSI, one of the two
- Volatility: ATR, for the stop
- Occasional: Bollinger when you need to see compression or expansion
- Perpetuals: open interest and funding as filters on top

## Regime first, then strategy, then indicators

The same indicators perform very differently across regimes. Work out what kind of market you are in before deciding whether to trade trend, breakout or reversion.

| Regime             | How to recognise it                                                                                 | Suits                                                                                              | Avoid                                                               |
| ------------------ | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Trend              | Higher highs or lower lows, price holding one side of the averages, ADX elevated or bands expanding | Trend pullbacks, breakout continuation, trailing stops                                             | Picking tops and bottoms, mean reversion                            |
| Range              | Clear boundaries, tangled averages, frequent fake breaks                                            | Fading the edges, small size in and out                                                            | Chasing breakouts, sitting through a wide stop                      |
| Chop               | Long wicks both ways, direction reversing, volume confirming nothing                                | Flat, or a token position                                                                          | Anything that needs a clean trend                                   |
| Crowded trend      | A real trend, but with funding extreme on one side and open interest piling up alongside it         | Trade with it on a shorter leash and bank earlier; or wait for the squeeze and take the other side | Adding where funding peaks — that is the seat at the end of the run |
| Extreme volatility | ATR spiking, liquidation cascades, spreads widening, wicks                                          | Cutting size, managing what you already hold, waiting it out                                       | Opening size, moving stops further away                             |

## Perpetuals: price, margin, liquidation, funding

This is where perpetuals actually differ from spot. Everything above about structure and indicators holds in any market; what follows holds only here — and none of it is trivia. Each one is a specific way your plan gets ended for you by the exchange.

### Mark price and trigger price

- Liquidation is always computed on the mark price, which tracks an index rather than the last trade on this book. That is why a wick can pierce your liquidation price on the chart and leave you alive — the chart is drawing last price.
- Which price triggers your stop is your choice. On mark, a wick through a thin book cannot take you out; on last, it fills you for real. Defaults differ by exchange, so check it once before you enter — this is the single easiest way to get stopped out for nothing.
- The cost is that mark lags slightly and confirms a real break a beat later. Triggering on mark with the stop just outside structure beats triggering on last with the stop pushed further away.

### Margin and liquidation

- Isolated caps the worst case at the margin in that position — right for testing an idea and for trades you are unsure of. Cross shares the account balance and rides out more noise, but one position out of control can take the account with it.
- Isolated liquidation sits roughly (1 ÷ leverage − maintenance margin rate) from entry. At 10× with a 0.5% maintenance rate that is about 9.5%, not 10% — and the missing slice is exactly where you needed it.
- Liquidation has to sit well beyond the invalidation level. If it lands near the stop, how the trade ends is no longer decided by your plan.

### Funding

- Funding is a cost of carry, not a direction signal. Extreme funding says one side is crowded, and crowded can last a long time.
- It is charged on notional, not on margin — it scales with the position, not with your risk. On a position whose stop is 1% of price, a 0.05% rate takes 5% of your R every settlement, which is 15% across a day.
- Most contracts settle every 8 hours, some every 4 or every 1. Price it into the payoff if the plan crosses one. Funding, basis and the long/short ratio all extreme the same way is a squeeze setup, not a reason to chase.

| Also waiting to bite | What it is                                                                                                                                    | What to do                                                                                                                             |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Tiered margin        | The larger the position, the higher the maintenance rate and the lower the leverage allowed. Liquidation is closer than 1 ÷ leverage suggests | Recompute the liquidation price every time the position crosses a tier; the intuition from small size does not carry                   |
| Auto-deleveraging    | When the insurance fund cannot cover a bankrupt position, the exchange force-closes profitable ones instead, ranked by profit and leverage    | Deep in profit on high leverage puts you at the front of that queue. Scaling out of a big move beats letting the system pick your exit |
| Position mode        | In one-way mode an order larger than the position flips you to the other side; hedge mode holds both, and pays funding on both                | One-way by default. Hedge mode is usually a way to postpone admitting you are wrong, not a hedge                                       |
| Reduce-only          | The flag that means close, never open. Without it an oversized closing order turns a long straight into a short                               | Set it on every stop and target. It is a one-time setting, not a per-trade decision                                                    |

## Leverage bands and choosing what to trade

Leverage does not set risk — risk is stop distance × position ÷ equity, as above. Leverage sets something else: how close liquidation sits to your entry. So there is only one test for choosing it. Liquidation has to be well beyond the invalidation level, with room left over for a wick. The distances below are the rough isolated case (about 1 ÷ leverage), before maintenance margin and unrealised profit, both of which bring it closer in practice.

| Band   | Liquidation from entry (isolated) | Which means                                                                                                                                                                                          |
| ------ | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2–5×   | About 20%–50%                     | Liquidation effectively cannot come before the stop, so stop width is set purely by structure. Most trades belong here not because it is "safe" but because it takes liquidation out of the decision |
| 5–10×  | About 10%–20%                     | Still well outside most structural invalidations; suits short-term trades where the level was already close                                                                                          |
| 10–20× | About 5%–10%                      | Now the same order of magnitude as a normal stop. One wick can reach liquidation before it reaches the stop — and that trade did not end in R                                                        |
| 20×+   | Under 5%                          | Liquidation sits inside the noise and the stop stops meaning anything: what gets closed is the position, not the plan                                                                                |

| Tier                | How to choose                                                                | Sizing                                                                 |
| ------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Majors (BTC/ETH)    | Tight spreads, real depth, behaviour that repeats                            | Fine as the default. Count correlated positions as one risk            |
| Large-cap alts      | Move with BTC but further — higher beta: BTC does 1%, these often do 1.5%–3% | Smaller than BTC. More fake breaks, so raise the bar for confirmation  |
| Illiquid small caps | Easy to stop-hunt, easy to wick, easy to manipulate                          | Skip by default. If you must: isolated, tiny R, nothing held overnight |

## Execution, exits and adding

| Subject                        | What to do                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stop order type                | Stop-market when it is moving fast, because getting out is the point; stop-limit is fine in good liquidity if you accept it may not fill.                                                                                                                                                                                                   |
| Expect slippage                | On wicks, liquidation cascades and data releases the fill can be some way from the chart. Leave room for it in the size.                                                                                                                                                                                                                    |
| Scaling out                    | Take 30%–50% at the first target, then move the stop to break-even or to structure — whichever is further out. Break-even usually sits much closer than the invalidation level, so moving there unconditionally hands the rest of the position to the noise. Trail the remainder by structure rather than holding it all for a perfect top. |
| Adding                         | Pyramid only into profit, and only when the new tranche has its own invalidation. Never average down a loser — that is swapping a bigger risk for a guess.                                                                                                                                                                                  |
| Reduce-only                    | Every stop and every target goes out reduce-only. In one-way mode an oversized closing order flips you to the other side — that is not a stop, that is an unplanned new position.                                                                                                                                                           |
| Time stop                      | On breakout or squeeze-snapback trades that expect prompt follow-through, if price stalls sideways for N bars (e.g. 4–8 bars on 15m / 1–2 hours) without moving, the original thesis is gone — exit proactively instead of paying funding while waiting to bleed into your price stop.                                                      |
| Trading costs (Maker vs Taker) | Fees are a fixed tax on every trade: typical taker rates (~0.05%/side) cost ~2.5× maker rates (~0.02%/side). Against a 0.8% stop, a ~0.1% taker round trip eats over 12% of your R. Prefer limit entries and resting take-profits on tight-stop setups, while keeping stop-losses market-triggered to guarantee exit.                       |
| Minimum payoff                 | Do the arithmetic before entering: if the stop is 1R, the target should be at least 1.5R–2R, otherwise the hit rate has to be extraordinary. Count R net — fees, funding and expected slippage come off first.                                                                                                                              |
| Expectancy                     | Hit rate × average win − loss rate × average loss has to be positive to survive, and it has to be computed net of costs; the gross number is a lie over any length of time. Recording money instead of R hides a system that is decaying.                                                                                                   |

## Timing and events

| Window                                  | What to watch                                                                                                                                                                                                                                                                                                                                         |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Around funding settlement               | Volatility tends to pick up, and when funding is extreme, watch for forced closes and fake breaks. With no clear edge, stay out for 15–30 minutes either side.                                                                                                                                                                                        |
| Macro data (CPI, FOMC)                  | Spreads and slippage get worse and invalidation levels get swept. Cut size beforehand, or only manage what you hold.                                                                                                                                                                                                                                  |
| Weekends and holidays                   | Liquidity thins, fake breaks and wicks multiply. Half size, or raise the bar for entry.                                                                                                                                                                                                                                                               |
| Session                                 | Asia tends to grind inside a range, Europe opens a direction, and the US session brings both the widest move of the day and the most fakes. The same recipe does not perform the same across them — break the review down by session (you can cross-check this directly in the Signal Lab tab), which tells you more than breaking it down by symbol. |
| Listings, maintenance, on-chain trouble | Exchange notices, suspended deposits and withdrawals, contracts being delisted — when in doubt, open nothing.                                                                                                                                                                                                                                         |

## The usual ways it goes wrong

| Situation                               | Why it costs you                                                                                                                        | How to stop it                                                                                                          |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Widening the stop past invalidation     | "A little more room" means the risk on the trade is no longer defined                                                                   | Fix R first, then the stop. Move the stop and you have to resize                                                        |
| Sizing up right after a big win         | Excitement inflates the position and one giveback costs a week                                                                          | The next trade after a big win goes back to standard size. No raising risk again that day                               |
| Switching symbols after a losing streak | Revenge in a different market — no edge, just a different table                                                                         | A losing streak means stopping to review before deciding whether to trade on. Changing symbol does not count as a break |
| Right on direction, stopped out anyway  | The direction was fine but the size or leverage was not                                                                                 | Direction and size are two decisions. Leverage serves the invalidation level, not your confidence                       |
| Treating open profit as realised        | Sizing up on unrealised gains, then falling apart on the drawdown                                                                       | Only a closed trade is a win. Open profit does not join the balance you size the next one from                          |
| Liquidated rather than stopped out      | Leverage too high, or the stop set to trigger on last price, and the exchange acts before your plan does                                | Liquidation stays well beyond invalidation, and stops trigger on mark. Do not let a single wick make the decision       |
| Chasing a liquidation cascade           | Liquidation-driven moves end quickly and you take the last of it                                                                        | Cascades can be scalped; do not mistake one for the start of a trend                                                    |
| Zooming out mid-loss for comfort        | A 15m entry nears its stop, so you flip to the 4H chart and decide "structure still holds", turning a scalp into an oversized swing bag | Entry timeframe owns the stop. Exit at invalidation first; if you want the 4H trade, resize it cleanly from flat        |
| Boredom trading after staring too long  | Three hours of watching with no setup quietly lowers your bar until you force a trade in empty chop                                     | Trade in fixed windows or let Vigil alerts wake you up — step away when the tape is dead                                |

## Working with the Vigil board (optional rules)

The board is a noise filter, not a signal generator. Written into the rules it is steadier than clicking whatever card catches your eye.

| Rule                                         | How to apply it                                                                                                                                                                                                                                                                                                           |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HIGH vs standard tier                        | Two signal families firing puts a symbol on the shortlist; HIGH marks empirically proven regimes or 3-day daily-coil confluence, while standard stays watch-first with a higher bar. A single 3σ reading is never an entry.                                                                                               |
| Read the regime before the candle            | A ring is never a market order. In particular, squeeze-cascade regimes point contrarian (watch snapback/bounce) rather than chasing liquidations; every regime still waits for structure and an invalidation level.                                                                                                       |
| Macro bursts                                 | When multiple symbols fire together in the same direction, Vigil tags a macro burst — that is market-wide flow rather than idiosyncratic alpha. Check BTC structure first and count correlated positions as one risk instead of opening four copies of the same bet.                                                      |
| Detail microstructure + 30m cooldown         | Open the detail drawer to check three layers before acting: order book depth walls (avoid buying straight into a wall or trusting a spoof), taker flow / CVD agreement, and medium-term backdrop (3d coil, 100d OI percentile, weekly carry). Each symbol enforces a hard 30m cooldown so alerts do not bait overtrading. |
| Standalone coil, breadth & Signal Lab review | Compression alone only marks a watchlist candidate; strength requires 8+ watched symbols; review continuation rates and MFE/MAE by regime, tier, and session in the in-app Signal Lab.                                                                                                                                    |

What each reading is for. On the left is the signal shown on cards and in Signal Lab; on the right is where the reading belongs in a trade. This table is about what a ring should make you do; how the readings themselves are interpreted, the perpetual ones especially, is the perpetual data section above. Most of them are filters or timing — very few can be read as direction.

| Reading                                        | Use it as                                                                                                                           | Do not use it as                                                                   |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 5m Momentum (momentum)                         | A nudge: this symbol just moved, worth pulling up the chart                                                                         | An entry — five minutes of deviation says nothing about how long it lasts          |
| Bar Volatility (volatility)                    | An input to stop width: wider ranges mean smaller size                                                                              | Trend confirmation. It reports expansion, not direction                            |
| Compression (compression)                      | A watchlist: coils often precede a run, so mark the levels now                                                                      | A reason to enter. A coil can hold for a long time                                 |
| 24h / Multi-day Break (breakout / range-break) | Structural evidence, and the trigger for the breakout recipe when volume or a 3d coil agrees                                        | Something to chase without volume — treat it as a fake first                       |
| Wick Rejection (rejection)                     | Evidence for an invalidation level: the rejected end can anchor the stop, especially with opposing flow                             | A reversal on its own. One candle is not a turn                                    |
| Relative Strength (strength)                   | Symbol selection: when long either way, take the one still strong net of the board                                                  | Anything, with fewer than 8 symbols on the watchlist                               |
| Volume Surge (volume)                          | The confirming layer. Breakouts and reversals both need it to sign off                                                              | A direction. Volume alone says only that it changed hands                          |
| Taker Imbalance (taker)                        | One of the harder pieces of directional evidence: who is crossing the spread, paired with detail CVD for absorption                 | A reason to chase into a spike, where extreme readings cluster                     |
| OI Surge (open-interest)                       | Telling new money from closing: price up with open interest up is what a trend looks like                                           | A trend start when price is up and open interest is down — that is shorts covering |
| Liquidation (liquidation)                      | A risk switch and contrarian squeeze clue: cut leverage, expect slippage, wait for the cascade to stop before looking for a reclaim | Trend confirmation, ever. Cascades end fast                                        |
| L/S Ratio & Divergence (ratio / divergence)    | Crowding: raise the bar for confirmation, or look the other way, when one side is packed or top traders split from the crowd        | Timing. Crowding can persist for weeks                                             |
| Funding & Shift (funding / funding-shift)      | Cost of carry and crowding: price it into the payoff before holding through settlement                                              | A direction signal                                                                 |
| Spot-Perp Basis (basis)                        | Spot and perpetual disagreeing — at the extremes, one-sided sentiment in the contract                                               | A trade on its own. Basis converges on no schedule                                 |
| Spread Widening (spread)                       | The cost light: a wider spread means getting in and out costs more right now                                                        | A moment to open anything new                                                      |

## Trading discipline

### Size and risk

- Risk = stop distance × position ÷ equity. Not leverage, and not how much margin is tied up.
- Base 1%, ceiling 2%, chosen from the table below. What decides it is whether you have a measured sample, not how much you want to make — and do not let "1% is too small to bother with" be the reason to go up: 1% risk against a 2% stop is half your equity in notional.
- Set stop width from structure or 1.5–2×ATR — default 14 periods, on the timeframe you are executing on rather than the structural one — and size back from it. Deciding how big you want to be and then fitting a stop around it is the usual road to liquidation.
- Down 4R–6R on the day ends the session. That one is hard, because it is the rule that constrains money directly; in R rather than a fixed percentage so that it follows you when the band changes.
- Three losses in a row means stop and review, not necessarily stop trading: at a 45% hit rate roughly one in six sets of three comes out that way, so it usually says the regime moved or execution slipped rather than that the system is broken.
- Portfolio heat cap: keep total open unprotected risk across all live positions at or below 2R–3R; count correlated same-side bets (BTC + ETH + SOL all long) at 0.7–1.0 combined weight, and only free risk budget once an existing trade’s stop is locked at break-even.

### Entries and exits

- Write the plan first: regime, trigger, invalidation, target, size.
- The stop is part of the entry. No invalidation level means no trade.
- Move the stop to protect profit; do not put off the exit indefinitely because an indicator has not rolled over yet.

### Behaviour

- Never: revenge trades, averaging down, an unplanned feeling that it is going up.
- Never: full size into data releases, listings or maintenance windows.
- Flat is allowed. With no structure and no agreement, watching is not an obligation to trade.

Which band you pick is not a preference, it is buying the size of each win with the depth of the drawdown. At a 45% hit rate the longest losing streak in 250 trades runs about nine (ln(250) ÷ ln(1 ÷ 0.55)): that streak alone costs 8.6% at 1%, 16.6% at 2% and 24.0% at 3%. Count the scattered losses around it and an ordinary year looks like the right-hand column.

| Risk per trade | When this band applies                                                                                                                           | Peak-to-trough in an ordinary year |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------- |
| 0.5%           | Calibrating: fewer than 50 trades recorded in R, or expectancy not yet positive. On an unproven system, more risk only reaches the answer faster | 7%–9%                              |
| 1%             | The default. A verified system traded at any real frequency                                                                                      | 13%–17%                            |
| 2%             | The ceiling. Verified and low frequency — a few trades a week, not a few a day — and you accept the right-hand column now                        | 25%–33%                            |
| 3%             | Not a band but an exception. Write down why this one is worth it; if you cannot, there is no reason                                              | 36%–48%                            |

These are orders of magnitude, not promises, and they assume every loss is exactly 1R — wicks and slippage on a perpetual make the realised average nearer 1.2R, so the right-hand column wants nudging up. There is one way to use this: choosing 2% is accepting a 25%–30% drawdown now, not when it arrives. If that is not acceptable, the number comes down today. Changing the rule while the drawdown is happening is not risk management.

## Checklist before you enter

- [ ] **Regime**: Trend or range right now? Does the strategy match it?
- [ ] **Higher timeframe**: Do the daily and 4H support this direction?
- [ ] **Structure and invalidation**: Where is the level? At what price are you wrong?
- [ ] **Agreement**: Do at least two of trend, momentum and volume point the same way?
- [ ] **Sizing**: Have you divided the risk amount by the stop distance (ATR will do)?
- [ ] **Liquidation price**: Isolated or cross, does liquidation sit well beyond invalidation? (About 1 ÷ leverage − maintenance rate.)
- [ ] **Trigger and mode**: Is the stop placed? Does it trigger on mark or last? Is reduce-only on?
- [ ] **Holding period**: If it crosses a funding settlement, is the trade still worth the cost?
- [ ] **Event window**: Anything in the next hour — data, maintenance, a volatility spike?
- [ ] **Board check**: On Vigil: HIGH or standard tier? Two families without a crowded macro burst? Do detail depth walls and CVD agree?
- [ ] **State of mind**: Just lost, short of sleep, elated after a win, in a hurry to make it back? Then skip it.

### Position sizer

Fix the risk, then let the stop distance give you the size. The other order round is the road to liquidation.

```
Amount at risk = equity × risk%; position = amount at risk ÷ |entry − stop|; notional = position × entry; leverage needed = notional ÷ equity.
```

Leverage needed is the minimum this position requires, not a recommendation — the higher it is, the closer the stop sits and the less a wick has to do to reach it. Fees and funding are not in these numbers.

## Review and journal template

| Dimension            | What to record                                                                          |
| -------------------- | --------------------------------------------------------------------------------------- |
| Plan adherence       | In and out as planned? Any rule changed mid-trade?                                      |
| Process quality      | The result is secondary; a profit that broke the rules is still a bad trade.            |
| R multiple           | How many R did it make or lose? Counting in R shows decay that counting in money hides. |
| Redundant indicators | Which confirmation did work? Which one was repeating the same thing?                    |
| Reusable             | Can the trigger be written down as a fixed recipe?                                      |
| Emotion              | Where did fear or greed show up? How do you catch it next time?                         |

### The minimum a trade should record

| Field                     | Example                                                           |
| ------------------------- | ----------------------------------------------------------------- |
| Symbol / side / timeframe | BTCUSDT · long · 15m execution on 4H structure                    |
| Regime                    | Trend / range / chop / extreme volatility                         |
| Trigger and invalidation  | Pullback to EMA20; stop on a close below the prior low            |
| Planned R                 | 1% of equity at risk (default band); 2R target, remainder trailed |
| Actual fills and slippage | Entry, exit, whether it was swept                                 |
| Costs                     | Fees + funding + slippage, recorded in R                          |
| Result (R)                | +1.8R or −1R                                                      |
| Discipline tag            | To plan / cut early / stop moved / revenge / averaged down        |
| Screenshots               | One before and one after; review the chart, not your memory       |

## In one line

> Structure sets direction, indicators agree or you pass; only trade a plan that has an invalidation level.

No plan, no order · No stop, no position · No stacked duplicates · Never average down · Never revenge · Name the regime first · Flat is a position

**Tool manuals:** Principles, formulas, chart readings and misread schematics live on the Indicators page; volume-price, Elliott, Wyckoff and kin live on Theories; this page owns recipes and discipline. → [`/indicators`](/indicators)

---

General trading practice, not investment advice. Parameters and timeframes need calibrating to what you trade.
