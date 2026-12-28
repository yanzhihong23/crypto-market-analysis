import type { TheoriesContent } from './types'

export const theoriesEn: TheoriesContent = {
  title: 'Technical analysis theories',
  lede: 'Indicators are rulers; theories are coordinate systems. Each school below is a short illustrated article: what question it answers, what it looks like on a chart, and how it lands in a plan — diagrams are geometry, not a trade replay.',
  tocLabel: 'Contents',
  labelJoin: ': ',

  stats: [
    { value: '7 schools', label: 'Core set' },
    { value: '24 figures', label: 'Schematics' },
    { value: 'Structure first', label: 'Reading order' },
    { value: 'One narrative', label: 'Selection rule' },
  ],

  principle:
    'Choose one framework and use other views to check for contradictions. Separate visible facts from hypotheses that still need evidence.',

  fields: {
    pitfalls: 'Common traps',
  },

  path: {
    id: 'path',
    label: 'Path',
    title: 'Read structure before joining a school',
    intro:
      'Do not start from a full Elliott or Wyckoff glossary. Follow the order below until you can see trend and volume agreement on the pane, then decide whether a finer framework earns its keep. Each school has several schematics — read with the figures, not the headings alone.',
    steps: [
      {
        links: [
          ['dow', 'Dow'],
          ['structure', 'Structure'],
        ],
        title: 'Dow + market structure',
        body: 'Use swing sequences for the primary trend and phase; name HH/HL or LH/LL. Without a structural bias, patterns and wave labels have no anchor.',
      },
      {
        links: [['volume-price', 'Price & volume']],
        title: 'Volume-price',
        body: 'Ask whether breaks, pullbacks, tops and bottoms have volume agreement. A quiet leave of a key level defaults to watch-only, not an entry reason.',
      },
      {
        links: [['candlestick', 'Candles']],
        title: 'Candles as triggers',
        body: 'Only at locations where structure and volume already align, use engulfing or long-wick bars as timing — not as stand-alone reversal forecasts.',
      },
      {
        links: [
          ['wyckoff', 'Wyckoff'],
          ['elliott', 'Elliott'],
        ],
        title: 'Wyckoff / Elliott on demand',
        body: 'Reach for Wyckoff when you need accumulation/distribution phases; for Elliott when you need numbered impulse and correction scenarios. Skip them when unused.',
      },
    ],
    toolboxTitle: 'Default narrative stack (write it into the plan)',
    toolboxItems: [
      'Primary narrative: market structure (trend / range / transition)',
      'Check: does volume-price agree with that narrative?',
      'Timing: candle confirmation at the key level',
      'Optional: Wyckoff phase or Elliott count as a scenario',
    ],
  },

  overview: {
    id: 'overview',
    label: 'Map',
    title: 'Pick by the question, then learn the jargon',
    intro:
      'This table is the map for the page. Open a school for the multi-figure write-up; for one question keep one primary frame so you do not treat “Elliott says wave five” and “structure says range” as two separate signals.',
    headers: ['Theory', 'Main question', 'Best fit', 'How not to use it'],
    rows: [
      [
        'Dow Theory',
        'Is the primary trend intact? Which phase?',
        'Bias on daily and higher',
        'Do not treat intraday noise as a trend reversal',
      ],
      [
        'Volume-price',
        'Is the move funded?',
        'Break and accumulation checks',
        'Do not treat thin volume as confirmation',
      ],
      [
        'Elliott Wave',
        'Impulse or correction? Rough targets?',
        'Scenario planning in trends',
        'Do not treat a forced count as an entry order',
      ],
      [
        'Wyckoff',
        'Accumulating, marking up, or distributing?',
        'Ranges and phase shifts',
        'Do not label every pause a full accumulation',
      ],
      [
        'Market structure',
        'Are swings bullish or bearish?',
        'Default daily chart language',
        'Do not flip bias on every noisy bar',
      ],
      [
        'Candlesticks',
        'What is the immediate auction here?',
        'Triggers at key levels',
        'Do not hunt reversals in empty space',
      ],
      [
        'Liquidity & order flow',
        'Where are stops pooled? Who is absorbing flow?',
        'Perp sweeps, depth walls and CVD checks',
        'Do not treat a resting wall or wick as a guaranteed turn',
      ],
    ],
  },

  study: {
    title: 'One breakout, five readings',
    intro:
      'In this example the third test of resistance breaks out on higher volume at B. The pullback at C has lighter volume. Bars below show volume.',
    rows: [
      [
        'dow',
        'Dow',
        'Higher highs and lows support a local uptrend. Check the higher timeframe separately.',
      ],
      [
        'structure',
        'Structure',
        'B clears the high at A. C tests that level. Sustained trading back inside weakens the breakout case.',
      ],
      [
        'wyckoff',
        'Wyckoff',
        'B and C could mark strength and a support test. Earlier context is needed to establish accumulation.',
      ],
      [
        'volume-price',
        'Price & volume',
        'Volume at B exceeds A and fades at C. Watch whether it expands on the next advance.',
      ],
      [
        'orderflow',
        'Order flow',
        'Total volume hides trade direction. Assessing absorption requires aggressor data and price response.',
      ],
    ],
    note: 'Write down what would invalidate the breakout. These readings share price and volume data and cannot count as five independent confirmations.',
  },
  theories: [
    {
      id: 'dow',
      name: 'Dow Theory',
      tag: 'Trend foundation',
      lede: 'Dow is the floor under modern trend work: prices discount what is known, markets move in graded trends, and related markets plus volume should confirm. It will not hand you a precise entry, but it decides which timeframe’s direction you are allowed to claim.',
      sections: [
        {
          title: 'Three degrees: do not grab the wrong ruler',
          body: [
            'Dow splits movement into three degrees. The primary trend usually runs for months and is the layer your bias and size should match; secondary retracements last weeks and often give back a third to two-thirds of the primary swing while remaining corrections inside it; daily fluctuations are mostly noise for swing traders.',
            'The usual error is letting a daily spike veto the primary trend, or promoting a secondary pullback into a primary reversal. The plan must say which degree you claim and which degree’s break rewrites bias.',
          ],
          points: [
            {
              label: 'Primary',
              text: 'Clear HH/HL or LH/LL on the higher timeframe — default long/short direction.',
            },
            {
              label: 'Secondary',
              text: 'Against the primary, shorter in time — where pullback entries live, not instant flips.',
            },
            {
              label: 'Daily',
              text: 'Filter before you mark structure, or every wiggle becomes a swing.',
            },
          ],
          diagram: 'dow-degrees',
          caption:
            'Thick path = primary, polyline = secondary, local sawtooth = daily noise — trade only the degree you claim.',
        },
        {
          title: 'Three phases of a primary bull (or bear)',
          body: [
            'A primary advance is often told in three phases: informed accumulation, public participation, then climax and distribution. Bears mirror that: panic selling, weak rallies, despair and the hand-off into new accumulation.',
            'Phase labels are almost always clear only in hindsight. Treat them as a scenario frame: when volume, breadth and peer markets show public mania while leaders lag, raise the weight on “phase three” — but do not calendar the day distribution begins.',
          ],
          points: [
            {
              label: 'Phase one',
              text: 'Price still soft or sideways; informed money builds; narratives stay bearish.',
            },
            {
              label: 'Phase two',
              text: 'Trend is widely accepted; advances are cleanest and pullbacks most “textbook”.',
            },
            {
              label: 'Phase three',
              text: 'Good news is common knowledge; volatility rises; price and peers start to split.',
            },
          ],
          diagram: 'dow-phases',
          caption:
            'Coloured bands are teaching partitions after the fact — not tradable exact boundaries.',
        },
        {
          title: 'Confirmation and volume',
          body: [
            'Classic Dow wanted industrials and transports to confirm. In crypto: related leaders, market breadth (such as the board’s advancer/decliner breadth readout), spot vs perp, and price vs volume (or OBV) should broadly agree. A single contract at a new extreme while volume and peers peel off is failed confirmation — trim and tighten first, do not fade on that alone.',
            'Volume’s rule is equally plain: expansion with the primary trend and contraction against it looks healthy; the opposite is a warning. A warning is not an instant reverse — it demotes “add with the trend” in priority.',
          ],
          points: [
            {
              label: 'Confirmation holds',
              text: 'Price and peers/volume print extremes together; pullbacks quiet down.',
            },
            {
              label: 'Confirmation fails',
              text: 'Price dances alone while volume or peers lag — check for a late-stage tape.',
            },
            {
              label: 'Bridge to structure',
              text: 'Dow’s primary ≈ a clear higher-timeframe HH/HL or LH/LL sequence.',
            },
          ],
          diagram: 'dow-confirm',
          caption:
            'Price HH while volume/peers stall: confirmation fails — cut risk before calling a reversal.',
        },
      ],
      playbook: {
        title: 'Dow checklist',
        steps: [
          {
            label: 'Degree',
            text: 'Write the timeframe and trend degree you claim (primary / secondary).',
          },
          {
            label: 'Bias',
            text: 'HH/HL or LH/LL on that degree? Which swing voids it?',
          },
          {
            label: 'Confirm',
            text: 'Do peers and volume agree? If not, size down.',
          },
          {
            label: 'Execute',
            text: 'Hunt entries as secondary retracements end without breaking primary structure; daily noise does not rewrite bias.',
          },
        ],
      },
      pitfalls: [
        'Labelling every pullback “phase-three distribution”.',
        'Declaring a primary reversal on an unconfirmed break.',
        'Ignoring mutual confirmation and staring at one contract’s local wiggle.',
        'Using five-minute Dow language to run a daily position.',
      ],
      summary:
        'Dow answers which layer you stand on and which way you face; precise triggers stay with structure, volume-price and candles.',
    },
    {
      id: 'volume-price',
      name: 'Volume-price analysis',
      tag: 'Flow check',
      lede: 'Price says what happened; volume says how many agreed. Volume-price is the shared base under almost every school: breaks, springs, third waves, structural voids — without a volume story, the narrative should be demoted.',
      sections: [
        {
          title: 'Four quadrants: a shared vocabulary',
          body: [
            'Split price and volume into up/down and you get four basic reads. They are not automatic trade signals — they tag the bar or swing with a flow label, then location interprets it.',
            'Layer Wyckoff’s “Effort vs Result” on top: volume is effort, candle body travel is result. Extreme effort (heavy volume) yielding a tiny body or long wick means matching passive size is absorbing the push on the other side.',
          ],
          points: [
            {
              label: 'Price up/down on rising volume',
              text: 'Participation confirms direction on trend legs and valid breaks; at the end of a vertical stretch with a long wick, it flips into climax exhaustion.',
            },
            {
              label: 'Price up/down on falling volume',
              text: 'Thin volume on a breakout raises false-break risk; thin volume on a with-trend pullback is healthy because sellers are not rushing out.',
            },
            {
              label: 'Effort without result (huge vol, tiny body)',
              text: 'Relative volume ≥2.5× producing a narrow body or heavy wick flags aggressive flow hitting passive absorption — tighten risk first.',
            },
          ],
          diagram: 'vp-quadrants',
          caption:
            'Quadrants are labels, not strategies: the same tag means different things at support and in empty air.',
        },
        {
          title: 'Valid breaks and retests',
          body: [
            'When you write “breakout” as an executable rule, volume-price is the easiest piece to objectify: close beyond resistance, clear expansion vs recent average volume, then a quiet retest that holds — the textbook valid break.',
            'A spike that snaps back, a break bar with flat volume, or a retest that expands straight back into the range raises false-break odds. On perps, open-interest change is a second check — not a replacement for relative volume.',
          ],
          points: [
            {
              label: 'Valid break',
              text: 'Close beyond + expansion + quiet retest that holds.',
            },
            {
              label: 'False-break smell',
              text: 'Long wick reclaim, ordinary volume, or an immediate expanding failure.',
            },
            {
              label: 'Relative volume',
              text: 'Compare to your own 20–50 bar average — not absolute size across symbols.',
            },
          ],
          diagram: 'vp-breakout',
          caption:
            'Expansion on the break, contraction on the retest: volume and structure confirm together, not a line touch alone.',
        },
        {
          title: 'Divergence & climax volume: warnings, not reverse orders',
          body: [
            'Price at a higher high while volume or OBV cannot follow is a bearish warning; its late-trend twin is Buying/Selling Climax — an extreme 3×+ volume bar with a long wick after an extended run, marking forced closes or emotional exhaustion.',
            'For both divergence and climax bars, the safest first response is to trim, tighten stops, and stop pyramiding — only trade the reverse once price structure actually breaks.',
          ],
          points: [
            {
              label: 'Bearish divergence (thin new high)',
              text: 'Two consecutive highs on shrinking volume → fading follow-through; stop chasing.',
            },
            {
              label: 'Climax volume',
              text: '3×+ volume spike with a long rejection wick at a stretch extreme → blow-off exhaustion that often shifts into balance or snapback.',
            },
            {
              label: 'Exhaustion vs no-bid drift',
              text: 'Shrinking volume at lows only signals exhaustion at key support with a reclaim; drifting lower on thin volume in mid-air simply means no buyers.',
            },
          ],
          diagram: 'vp-divergence',
          caption:
            'Price HH, volume LH: cut risk first. Whether it reverses still depends on structure breaking.',
        },
      ],
      playbook: {
        title: 'Volume-price checklist',
        steps: [
          {
            label: 'Baseline',
            text: 'Show relative volume or an average on the pane — do not call “expansion” by feel.',
          },
          {
            label: 'Break rule',
            text: 'Entry conditions name a relative-volume hurdle; miss it and you only watch.',
          },
          {
            label: 'Pullback',
            text: 'Quiet pullbacks earn points; expansion through the pullback low voids the plan.',
          },
          {
            label: 'Divergence',
            text: 'Risk switch only — never the sole reason to open a trade.',
          },
        ],
      },
      pitfalls: [
        'Judging absolute volume without a recent average.',
        'Chasing quiet breaks as if they were mandatory.',
        'Equating divergence with an instant reversal.',
        'Ignoring location: “contraction” in empty space means little.',
      ],
      summary:
        'Volume-price answers whether anyone is coming along; without that story, structural breaks and candle triggers are demoted.',
    },
    {
      id: 'elliott',
      name: 'Elliott Wave',
      tag: 'Path narrative',
      lede: 'Elliott splits trends into a fractal “five-wave impulse + three-wave correction” and uses Fibonacci relations for retracements and extensions. It excels at scenario planning: keep a primary and an alternate count, switch when price invalidates — do not marry the labels.',
      sections: [
        {
          title: 'Impulse 1–5: rules before aesthetics',
          body: [
            'An impulse has five legs with the larger-degree trend. Common rules (variants exist; learn the trunk first): wave 2 does not retrace beyond wave 1’s start; wave 3 is often the longest and usually not the shortest impulse leg; wave 4 typically stays out of wave 1’s price territory.',
            'When counting, check rules before “does it look nice”. A count that breaks hard rules should be discarded, not rescued by ever-finer wiggles.',
          ],
          points: [
            {
              label: 'Wave 1',
              text: 'Often begins after old structure breaks; the crowd still doubts.',
            },
            {
              label: 'Wave 2',
              text: 'Deep retrace that holds the origin; volume often contracts.',
            },
            {
              label: 'Wave 3',
              text: 'Recognition flips; strongest advance; volume active.',
            },
            {
              label: 'Waves 4 / 5',
              text: 'Four is often complex; five may equal or extend, often with divergence.',
            },
          ],
          diagram: 'elliott-impulse',
          caption:
            'Satisfy “2 holds above 0, 4 stays clear of 1” before arguing about a pretty five.',
        },
        {
          title: 'Corrections A–B–C: shapes & alternation',
          body: [
            'Corrections run against the primary trend; the basic form is three waves A–B–C. Zigzags are steep and fast; flats let wave B probe or exceed A’s start and grind sideways (trapping breakout chasers); triangles commonly appear in wave 4 or B before one final thrust.',
            'One of Elliott’s most practical rules is Alternation: if wave 2 is a sharp, deep zigzag, wave 4 tends to be a slow sideways flat or triangle (and vice versa). Knowing this stops you from bleeding fees chopping through wave 4.',
          ],
          points: [
            {
              label: 'Zigzag (5-3-5)',
              text: 'Deep, swift pullback typical of wave 2; commonly lands in the 0.5–0.618 retrace band.',
            },
            {
              label: 'Flat (3-3-5)',
              text: 'Time-consuming sideways range where wave B often sweeps prior highs before wave C finishes.',
            },
            {
              label: 'Wave selection',
              text: 'Focus capital on wave 3 impulses and clean wave C legs; deliberately skip messy wave 4 and wave B chop.',
            },
          ],
          diagram: 'elliott-correction',
          caption:
            'Zigzag on the left, flat on the right — both A–B–C, different geometry and trade meaning.',
        },
        {
          title: 'Fibonacci: zones, not bullseyes',
          body: [
            'Paired with wave counts, Fibonacci frames high-probability reaction bands and tests whether a setup has room for at least 1.5R. On arrival, read structure and volume rather than hanging blind must-fill limits.',
            'Waves supply the narrative; Fibonacci grids supply location — the same ruler as on the indicators page, hung here on a degree hypothesis.',
          ],
          points: [
            {
              label: 'Wave 2 retrace',
              text: 'Commonly 0.5–0.618 (up to 0.786); breaching wave 1’s origin immediately voids the impulse count.',
            },
            {
              label: 'Wave 3 extension',
              text: 'Frequently reaches 1.618× wave 1 (up to 2.618× in strong crypto trends) with peak volume and momentum.',
            },
            {
              label: 'Wave 4 / Wave 5 guides',
              text: 'Wave 4 often retraces a shallow 0.236–0.382 of wave 3; wave 5 often equals wave 1 with momentum divergence — scale out into strength.',
            },
          ],
          diagram: 'elliott-fib',
          caption:
            'Retracements and extensions mark bands, not ticks; invalidation still comes from structure and wave rules.',
        },
      ],
      playbook: {
        title: 'Elliott checklist',
        steps: [
          {
            label: 'Larger degree',
            text: 'Fix daily/weekly direction first, then count secondary waves on the execution timeframe.',
          },
          {
            label: 'Two counts',
            text: 'Write a primary and an alternate, each with its invalidation.',
          },
          {
            label: 'Targets',
            text: 'Fibonacci zones as take-profit scenarios — not mandatory fills.',
          },
          {
            label: 'Entries',
            text: 'Still fire from structure pullbacks + volume/candles; wave labels are not the only trigger.',
          },
        ],
      },
      pitfalls: [
        'Perfect hindsight counts and live labels that rewrite every pivot.',
        'Forcing fives by calling corrections impulses.',
        'Treating a wave target as a limit that must fill.',
        'Confident counts on several timeframes that cannot coexist.',
      ],
      summary:
        'Elliott is a scenario engine: primary + alternate + invalidation; entries still belong to structure and volume-price.',
    },
    {
      id: 'wyckoff',
      name: 'Wyckoff method',
      tag: 'Phase & intent',
      lede: 'Wyckoff reads ranges through a “composite operator”: accumulation → markup → distribution → markdown. It answers whether they are building or unloading, focusing on supply/demand tests (springs, upthrusts) and volume — not exact tops and bottoms.',
      sections: [
        {
          title: 'The full cycle: cause and effect in a loop',
          body: [
            'Wyckoff casts the tape as one repeating supply/demand play: after a decline, accumulation builds the “cause”; leaving the range into markup delivers the “effect”; a high range of distribution builds the opposite cause; markdown delivers it. The four phases chain — one cycle’s markdown often feeds the next accumulation.',
            'Ask first which phase you are in, then decide whether to trade range tests or trend pullbacks. Mis-labelling a continuation flag as a full accumulation/distribution usually means the phase was never identified. The figure below is the whole loop; the next three sections zoom accumulation, distribution and the spring.',
          ],
          points: [
            {
              label: 'Accumulation',
              text: 'Sideways building after a decline; spring and SOS often precede the leave.',
            },
            {
              label: 'Markup',
              text: 'Demand-led trend; pullbacks tend to quiet — the “effect”.',
            },
            {
              label: 'Distribution',
              text: 'High sideways unloading; upthrusts and SOW hint supply is winning.',
            },
            {
              label: 'Markdown',
              text: 'Supply-led trend until a new accumulation range forms again.',
            },
          ],
          diagram: 'wyckoff-cycle',
          caption:
            'One loop, four phases: accumulation (SC → spring → SOS) → markup → distribution (UT → SOW) → markdown. Ranges are cause; trends are effect.',
        },
        {
          title: 'Accumulation: from cause to effect',
          body: [
            'A sideways range after a decline may be accumulation. Longer, better-turned ranges often precede larger trend “effects” — probabilistic, not guaranteed.',
            'Discipline: until a break and retest confirm, the range is only an accumulation hypothesis. Rather than memorising textbook codes, track these three tape behaviours.',
          ],
          points: [
            {
              label: 'SC (Selling Climax) + AR (Auto Rally)',
              text: 'Heavy-volume stopping flush followed by a sharp bounce, setting the initial range floor and ceiling.',
            },
            {
              label: 'ST (Secondary Test)',
              text: 'Price retests the range floor on noticeably lighter volume and smaller spread, signalling selling exhaustion.',
            },
            {
              label: 'SOS (Sign of Strength) + LPS',
              text: 'Expanding break above the range ceiling followed by a quiet higher-low retest — promoting the hypothesis into markup.',
            },
          ],
          diagram: 'wyckoff-accum',
          caption:
            'Only the leave after a spring promotes the accumulation hypothesis into a tradable markup phase.',
        },
        {
          title: 'Distribution: the mirror',
          body: [
            'High sideways after a primary advance may be distribution — the exact mirror of accumulation, where large holders unload into euphoric breakout buyers.',
            'Forcing “distribution” onto a with-trend flag is a common abuse — check higher-timeframe trend health first, then watch for these three signs of supply.',
          ],
          points: [
            {
              label: 'BC (Buying Climax) + AR (Auto Reaction)',
              text: 'Euphoric heavy-volume surge that stalls and drops back, framing the upper balance box.',
            },
            {
              label: 'UT / UTAD (Upthrust)',
              text: 'False breakout above the range ceiling that absorbs late breakout longs and short stops before snapping back inside — the top mirror of a spring.',
            },
            {
              label: 'SOW (Sign of Weakness) + LPSY',
              text: 'Expanding breakdown below range support followed by a weak, low-volume bounce into markdown.',
            },
          ],
          diagram: 'wyckoff-distrib',
          caption:
            'After a failed upthrust and a break of the range floor, the distribution hypothesis enters the execution phase.',
        },
        {
          title: 'The spring: intent on display',
          body: [
            'A spring is a false breakdown of range support: stops are run, supply is absorbed, price reclaims quickly — often with a panic expansion then demand on the reclaim. It is famous because intent shows up fast on the chart — it still needs a hold and follow-through volume.',
            'A quiet wick under support is usually noise. An upthrust is the spring’s mirror at the range ceiling.',
          ],
          points: [
            {
              label: 'Setup',
              text: 'A clear range already exists — not two arbitrary points joined by a line.',
            },
            {
              label: 'Trigger',
              text: 'False breach then reclaim back into the range or above mid.',
            },
            {
              label: 'Confirm',
              text: 'Retest is quiet and holds; otherwise the spring failed.',
            },
          ],
          diagram: 'wyckoff-spring',
          caption:
            'False break + reclaim + a volume story: a spring is a test, not an unconditional reversal signal.',
        },
      ],
      playbook: {
        title: 'Wyckoff checklist',
        steps: [
          {
            label: 'Box it',
            text: 'Only clear ranges get an accumulation/distribution hypothesis and written confirm conditions.',
          },
          {
            label: 'Wait for the test',
            text: 'Trade springs/upthrusts only near the drawn boundary.',
          },
          {
            label: 'Verify',
            text: 'After the leave, ask whether the retest is quiet and holds.',
          },
          {
            label: 'Abstain',
            text: 'Edges probe without a test or break — keep waiting; do not prepay the phase.',
          },
        ],
      },
      pitfalls: [
        'Drawing every pause as a textbook five-phase accumulation.',
        'Ignoring higher-timeframe trend and calling a bear-flag bottom accumulation.',
        'Replacing “did support hold?” with ornate letter labels.',
        'Calling a quiet wick a spring.',
      ],
      summary:
        'Wyckoff answers phase and intent; breaks and springs need volume agreement or they stay hypotheses.',
    },
    {
      id: 'structure',
      name: 'Market structure',
      tag: 'Default language',
      lede: 'State is the sequence of swing highs and lows: bullish (HH+HL), bearish (LH+LL), and transitions (BoS / ChoCH). It is the lowest common language of chart reading — other schools eventually ask whether structure changed.',
      sections: [
        {
          title: 'Trend structure: HH/HL and valid swings',
          body: [
            'Bullish structure requires higher highs (HH) and higher lows (HL); bearish structure mirrors that. The usual trap is marking every minor wiggle as a swing and flipping bias three times an hour.',
            'Use the valid-swing rule: a pullback low only becomes a protected HL after price prints a new higher high (BoS). Any bounce before a new high is internal noise, not structural invalidation.',
          ],
          points: [
            {
              label: 'Protected HL / LH',
              text: 'Only the swing low that actually drove a new HH counts as the protected HL — and the formal invalidation level of the uptrend.',
            },
            {
              label: 'BoS (Break of Structure)',
              text: 'A candle body closing beyond the prior swing high/low confirms continuation; best entries sit on the pullback after BoS, not the breakout tip.',
            },
            {
              label: 'Internal vs external structure',
              text: 'Lower-timeframe swings inside a higher-timeframe leg are internal — they time entries without changing external direction.',
            },
          ],
          diagram: 'structure-trend',
          caption:
            'Clear HH/HL: bullish bias — hunt long triggers on HL retests.',
        },
        {
          title: 'Change of character: ChoCH, sweeps & multi-TF nesting',
          body: [
            'Breaking the last protected HL against the prior trend is ChoCH (Change of Character). Yet most structure traders trip on one classic mistake: treating a lower-timeframe ChoCH as a higher-timeframe reversal.',
            'Separate two rules cleanly: first, check the close — a wick spiking past and snapping back is a liquidity sweep, whereas only a body closing beyond counts as ChoCH; second, respect nesting — inside a 4H uptrend, a 15m bearish ChoCH is usually just the 4H HL pullback, and the subsequent 15m bullish ChoCH at 4H support is a prime with-trend entry.',
          ],
          points: [
            {
              label: 'Body close vs wick sweep',
              text: 'Wick below HL then reclaim = liquidity sweep (like a Wyckoff spring); body closing below = formal ChoCH.',
            },
            {
              label: 'Multi-TF nesting (HTF + LTF)',
              text: 'Higher timeframe owns direction and key zones; lower-timeframe ChoCH signals when the pullback ends and realigns with HTF.',
            },
            {
              label: 'Transition response',
              text: 'After a same-timeframe ChoCH, trim or exit and wait for a lower high (LH) before building full reverse size.',
            },
          ],
          diagram: 'structure-choch',
          caption:
            'Break of the prior HL: transition alert. Wait for a new sequence before building the reverse book.',
        },
        {
          title: 'Premium and discount: pick a half of the swing',
          body: [
            'Take a valid swing (protected HL to new HH); the 50% equilibrium (EQ) splits premium above from discount below. Buying pullbacks in discount naturally yields tighter stops and better R; chasing in premium gets stopped out by routine noise. Downtrends mirror that.',
            'This overlaps Fibonacci’s midpoint, grounded in structural balance rather than mysticism. It turns entries from “click the green” into “only act in the favourable half”.',
          ],
          points: [
            {
              label: 'Uptrend → hunt longs in discount',
              text: 'Retraces below 50% overlapping prior support, HVN, or an imbalance band offer clean R back to the prior high.',
            },
            {
              label: 'Downtrend → hunt shorts in premium',
              text: 'Wait for bounces above 50% into resistance rather than shorting right at range lows.',
            },
            {
              label: 'Strong-trend exception',
              text: 'Runaway trends sometimes only pull back to EQ (50%) or 0.382 — never fade the trend just because it did not reach deep discount.',
            },
          ],
          diagram: 'structure-value',
          caption:
            'In the same uptrend, a discount retest beats a premium chase.',
        },
      ],
      playbook: {
        title: 'Structure checklist',
        steps: [
          {
            label: 'Mark swings',
            text: 'On the execution timeframe, mark valid HH/HL or LH/LL and filter wicks.',
          },
          {
            label: 'Write bias',
            text: 'Sentence one of the plan: structural bias and the voiding swing.',
          },
          {
            label: 'Enter',
            text: 'Prefer retests; break chase needs volume and explicit plan permission.',
          },
          {
            label: 'Transition',
            text: 'After ChoCH, reduce and wait — do not prepay a full reverse trend.',
          },
        ],
      },
      pitfalls: [
        'Flipping HH/HL on a tiny timeframe until bias thrashes.',
        'Treating a liquidity sweep as a formal ChoCH.',
        'Reading only highs or only lows — half a structure.',
        'Speaking structure without drawing the invalidation, so you can “wait forever”.',
      ],
      summary:
        'Structure is the default language: bias, invalidation, retest zones; other theories translate back into it.',
    },
    {
      id: 'candlestick',
      name: 'Candlestick patterns',
      tag: 'Timing trigger',
      lede: 'Single bars and short combinations describe a brief auction: long wicks, engulfing, continuation pauses. They almost never form a system alone — only at support/resistance, structural turns or volume key levels do they act as entry, add or invalidation triggers.',
      sections: [
        {
          title: 'Reversal family: Pin Bars and engulfing',
          body: [
            'Hammers and shooting stars (Pin Bars) signal sharp wick rejection; engulfing bars signal a full-body hand-off of control. Set hard geometric hurdles so “close enough” never turns every bar into a trigger.',
            'Always wait for the candle to close — crypto candles routinely look like textbook hammers for ten minutes and close as full-body breakdowns.',
          ],
          points: [
            {
              label: 'Pin Bar hurdle',
              text: 'Rejection wick at least 2× the body size, closing back inside the strong outer third of the bar, ideally on expanded volume.',
            },
            {
              label: 'Valid engulfing hurdle',
              text: 'The second candle’s body must completely cover the prior body (wick sweeps alone do not count), backed by relative volume.',
            },
            {
              label: 'Two-bar reclaim (SFP)',
              text: 'One bar sweeps a key level and the immediate next bar closes firmly back inside — often cleaner than a single Pin Bar on 15m/1H perps.',
            },
          ],
          diagram: 'candle-reversal',
          caption:
            'Hammer and engulfing earn the lesson at support; a shooting star needs resistance to be the mirror.',
        },
        {
          title: 'Continuation family: Inside Bars and trend pauses',
          body: [
            'On crypto perpetuals, textbook “rising three methods” are rare; the workhorse continuation patterns are Inside Bars and tight bull/bear flags — 1–3 small candles staying strictly inside a strong mother bar, digesting gains rather than reversing.',
            'Their job is providing tight stop anchors and add-on rhythm inside an established trend; mistaking a quiet high-level pause for exhaustion is one of the costliest trend-day traps.',
          ],
          points: [
            {
              label: 'Inside Bar coil break',
              text: 'Child bar stays completely within the mother bar’s high/low; enter on a with-trend close beyond the mother bar, stop behind the opposite side.',
            },
            {
              label: 'Healthy pause hallmarks',
              text: 'Small counter-bodies holding above the mother bar’s 50% midpoint on shrinking volume → tight supply.',
            },
            {
              label: 'Continuation void',
              text: 'An expanding counter-bar wiping out the mother bar’s origin signals exhaustion rather than a pause — stand down.',
            },
          ],
          diagram: 'candle-continuation',
          caption:
            'Small counter bars inside an impulse are a pause, not a reversal; an expanding resume bar confirms continuation.',
        },
        {
          title: 'Location decides everything',
          body: [
            'The same bullish engulfing at a pre-drawn support or HL retest can be a trigger; in empty air it should be ignored. The figure locks that contrast — similarity of shape can be high while trade value is one-sided.',
            'Write invalidation ahead of time: for example, a close beyond the engulfing extreme voids the signal — you do not get “one more confirming bar”.',
          ],
          points: [
            {
              label: 'Valid trigger',
              text: 'Key level + complete pattern + non-contradictory volume, and the next bar does not erase it.',
            },
            {
              label: 'Ignore',
              text: 'Patterns in empty space, or pretty shapes against higher-timeframe structure.',
            },
            {
              label: 'Stop',
              text: 'Beyond the pattern extreme — not an arbitrary round number.',
            },
          ],
          diagram: 'candle-location',
          caption:
            'Support on the left, none on the right: the same engulfing only earns an entry discussion on the left.',
        },
      ],
      playbook: {
        title: 'Candlestick checklist',
        steps: [
          {
            label: 'Level first',
            text: 'Draw structure and key levels, then wait for patterns.',
          },
          {
            label: 'One evidence',
            text: 'Multiple patterns at one spot count once — no double scoring.',
          },
          {
            label: 'Write the void',
            text: 'Opposite close beyond the pattern extreme → exit; no “one more confirm”.',
          },
          {
            label: 'Matching degree',
            text: 'Trigger with execution-timeframe candles; do not let a lower-timeframe shape drive a higher-timeframe book.',
          },
        ],
      },
      pitfalls: [
        'Memorising dozens of names without binding them to location.',
        'Treating a tiny lower-timeframe engulfing as a higher-timeframe reversal.',
        'No invalidation rule after the pattern prints.',
        'Calling every long wick mid-trend a reversal.',
      ],
      summary:
        'Candles are triggers, not systems; if the location is wrong, a pretty pattern still does not open a trade.',
    },
    {
      id: 'orderflow',
      name: 'Liquidity & order flow',
      tag: 'Microstructure · perps',
      lede: 'Candles record the outcome; order flow explains why price keeps hunting stops first. On leveraged perpetuals, price naturally gravitates toward pools of stops and liquidations. Reading passive limit liquidity (Makers) against aggressive market flow (Takers) turns wicks, absorption, and displacement gaps into coherent structure.',
      sections: [
        {
          title: 'Stop pools & sweeps: why textbook levels break first',
          body: [
            'Clean equal highs, equal lows, and obvious trendlines accumulate dense clusters of stop-loss orders, breakout stops, and high-leverage liquidations. Large players need counterparty volume to enter or unwind without massive slippage, and those triggered market orders supply it on demand.',
            'That is why piercing a clean level and snapping right back inside is routine on perpetuals rather than a conspiracy. Plan around it: either wait for the sweep-and-reclaim to enter, or place invalidation outside the liquidity pool rather than right on the textbook line.',
          ],
          points: [
            {
              label: 'Liquidity pools',
              text: 'Equal highs/lows, prior day extremes, round numbers, and obvious trendline edges.',
            },
            {
              label: 'Valid sweep',
              text: 'A wick spikes past to clear stops/liquidations and snaps back inside, often alongside an OI drop.',
            },
            {
              label: 'Real break boundary',
              text: 'A full candle body closing beyond with follow-through volume → stop treating it as a sweep.',
            },
          ],
          diagram: 'orderflow-liquidity',
          caption:
            'Stops stack under equal lows: sweeping the pool and reclaiming beats sitting on the obvious line.',
        },
        {
          title: 'Passive absorption vs aggressive initiative',
          body: [
            'Market orders (Takers) push price across the spread, while limit orders (Makers / resting depth walls) absorb the impact. Whether a breakout runs or stalls depends on which side runs out first.',
            'When volume and taker flow / CVD surge aggressively in one direction yet candles print tiny bodies or long rejection wicks, passive liquidity is absorbing the attack — the exact mechanism behind Vigil’s absorption-reversal regime.',
          ],
          points: [
            {
              label: 'Initiative drive',
              text: 'Price, volume, and CVD expand together with full bodies → respect the trend.',
            },
            {
              label: 'Passive absorption',
              text: 'Heavy volume and extreme taker/CVD with price stalling → watch for a turn once structure breaks.',
            },
            {
              label: 'Spoof warning',
              text: 'Resting book walls can cancel before getting hit; only executed absorption visible in CVD and candle closes counts.',
            },
          ],
          diagram: 'orderflow-absorption',
          caption:
            'Repeated aggressive buying stalls into a passive ask wall; once buyers exhaust, price unwinds.',
        },
        {
          title: 'Imbalance & vacuum retests: skip the tip of the impulse',
          body: [
            'A violent liquidation cascade or news candle leaves thin two-way trade behind — appearing as a three-bar Fair Value Gap (FVG) on candles and a Low Volume Node (LVN) on Volume Profile.',
            'Once the initial rush cools, price frequently revisits that imbalance band to reprice before deciding whether to continue. Keeping this in mind cures chasing the tip of a vertical bar — better payoff sits on the retest.',
          ],
          points: [
            {
              label: 'Valid retest',
              text: 'Quiet pullback into the band’s 50% midpoint printing a rejection wick or lower-TF ChoCH in the original impulse direction.',
            },
            {
              label: 'Invalidated imbalance (inversion)',
              text: 'An expanding full-body close straight through the entire gap shows opposing control — the band can flip into reverse S/R.',
            },
            {
              label: 'Confluence upgrade',
              text: 'Imbalances overlapping discount/premium, prior break levels, or VAH/POC hold far better than isolated mid-air gaps.',
            },
          ],
          diagram: 'orderflow-imbalance',
          caption:
            'Fast displacement leaves an unfilled imbalance band (FVG/LVN); waiting for the retest improves R.',
        },
        {
          title:
            'Liquidation cascades & spoofing: how waterfalls start and stop',
          body: [
            'Perpetuals have a unique runaway loop — the liquidation cascade: hitting one cluster of leveraged longs forces the matching engine to dump market sells, which pushes price into the next liquidation tier. That selloff is forced inventory clearing rather than fresh conviction, marked by surging liquidations alongside collapsing Open Interest (OI).',
            'On the passive side sits book spoofing: oversized limit walls placed a few ticks away to herd retail flow, then pulled right before getting filled. The only wall you trust is one that actually takes hits and leaves executed absorption in volume and CVD.',
          ],
          points: [
            {
              label: 'Never chase mid-cascade',
              text: 'Liquidation fuel burns out fast while slippage explodes; when Vigil fires a squeeze-cascade regime, cut leverage and do not chase the waterfall.',
            },
            {
              label: 'Exhaustion turn',
              text: 'Liquidation bars dry up, OI stops collapsing, and price reclaims the swept level → often sparks a sharp snapback.',
            },
            {
              label: 'Separating real walls from spoofs',
              text: 'Resting depth alone is not enough — cross-check Vigil’s detail taker flow / CVD: executed fills stalling price count as real absorption; disappearing size is bait.',
            },
          ],
          diagram: 'orderflow-cascade',
          caption:
            'Liquidation spikes + falling OI mean forced clearing; wait for the flush to stop and reclaim rather than chasing the steepest bar.',
        },
      ],
      playbook: {
        title: 'Liquidity & order flow checklist',
        steps: [
          {
            label: 'Map pools',
            text: 'Mark equal highs/lows next to key levels and anticipate a sweep before the real move.',
          },
          {
            label: 'Check absorption',
            text: 'Open Vigil’s detail drawer at key levels to check depth walls and CVD for stalling or divergence.',
          },
          {
            label: 'Wait for reclaim',
            text: 'After a sweep or absorption, require a closing reclaim and place the stop beyond the sweep extreme.',
          },
          {
            label: 'Do not chase gaps',
            text: 'After a vertical displacement bar, wait for a retest of the imbalance or a fresh balance box.',
          },
        ],
      },
      pitfalls: [
        'Calling every genuine breakdown a “sweep” and catching falling knives.',
        'Fading a resting depth wall before fills prove it is not a spoof.',
        'Assuming every FVG must fill 100% and fighting a runaway trend.',
        'Reading noisy 1-minute order flow without higher-timeframe structure.',
      ],
      summary:
        'Liquidity explains where price hunts counterparties; order flow tells initiative from absorption. Pair it with structure and volume.',
    },
  ],

  compare: {
    id: 'compare',
    label: 'Choosing',
    title: 'When schools overlap, pick deliberately',
    intro:
      'Several theories can describe the same stretch of tape. Use the tables to name a primary narrative in the plan and at most one veto.',
    tables: [
      {
        title: 'Direction: Dow vs structure vs Elliott',
        headers: ['Need', 'Better fit', 'Why'],
        rows: [
          [
            'A clear long/short bias only',
            'Market structure',
            'Few rules, executable, default daily language',
          ],
          [
            'Phase and long-horizon narrative',
            'Dow',
            'Degrees and mutual confirmation constrain big direction',
          ],
          [
            'Path and target-zone scenarios',
            'Elliott',
            'Strong at planning, expensive to maintain',
          ],
        ],
      },
      {
        title: 'Phase: Wyckoff vs volume-price vs candles',
        headers: ['Need', 'Better fit', 'Why'],
        rows: [
          [
            'Is the range building or unloading?',
            'Wyckoff',
            'Full phase and test (spring) vocabulary',
          ],
          [
            'Is this break real?',
            'Volume-price',
            'Direct hurdles you can write into conditions',
          ],
          [
            'Which bar fires the entry?',
            'Candlesticks',
            'Triggers only — they do not explain the phase',
          ],
          [
            'Reading stop sweeps and wall absorption',
            'Liquidity & order flow',
            'Explains stop pools, aggressive takers, and passive walls',
          ],
        ],
      },
    ],
  },

  combine: {
    id: 'combine',
    label: 'With indicators',
    title: 'Theories narrate; indicators confirm',
    intro:
      'This page answers “what story is price telling?”; the indicators page answers “which rulers confirm and size risk?”. Keep the jobs apart so RSI overbought and “Elliott wave five” do not become two independent short reasons.',
    headers: ['Layer', 'Theory side', 'Indicator side', 'How they combine'],
    rows: [
      [
        'Bias',
        'Structure / Dow / Elliott primary count',
        'MA stack, ADX',
        'Theory sets long/short; indicators may agree or abstain',
      ],
      [
        'Check',
        'Volume-price, Wyckoff tests',
        'Relative volume, OBV, open interest',
        'Breaks and springs need volume agreement',
      ],
      [
        'Timing',
        'Candle triggers, structural pullbacks',
        'RSI back to mid, MACD histogram turn',
        'Oscillators only after location is right; never alone',
      ],
      [
        'Risk',
        'Structural invalidation (HL / LH break)',
        'ATR distance and size',
        'Void with structure; width with ATR',
      ],
    ],
    noteTitle: 'Combination discipline',
    noteItems: [
      'The plan names one primary theory narrative; a second theory at most says “if this appears, skip the trade”.',
      'Indicators do not upgrade into a second narrative — they have no waves or accumulation phases of their own.',
      'When price voids the narrative, change bias before you retune indicator parameters.',
    ],
  },

  related: {
    label: 'Next',
    href: '/indicators',
    text: 'Theories are the coordinate system; the concrete rulers — averages, RSI, Bollinger, ATR — and their chart readings live on the Indicators page. Recipes and sizing live on Discipline.',
    cta: 'Open technical indicators',
  },

  closing: {
    label: 'In one line',
    oneLiner:
      'Structure sets direction, volume checks it, patterns only trigger; learn many schools, keep one primary narrative in the plan.',
    chips: [
      'Structure first',
      'Volume confirms',
      'One narrative',
      'Waves are scenarios',
      'Wyckoff for phases',
      'Candles not alone',
      'Invalidate → switch',
    ],
    disclaimer:
      'Educational material, not investment advice. Theories summarise historical experience; they do not guarantee outcomes. Diagrams are schematic geometry, not live replays. Calibrate to your timeframe and the liquidity of what you trade.',
  },
}
