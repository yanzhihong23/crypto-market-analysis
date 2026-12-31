/**
 * Every string the interface says, in English, and the shape every other
 * language is held to: `Messages` is this object's type, so a translation that
 * drops a key or takes the wrong arguments fails to compile instead of leaving
 * a blank on the board.
 *
 * Interpolation is a function per message rather than a placeholder syntax.
 * Every number here is formatted by whoever owns its unit — a percent by the
 * detector that measured it, a volume by the compact formatter — so what a
 * message needs is somewhere to put a string that is already finished. A
 * signature says which pieces and in what order, and lets a language put them
 * in a different one, which is the whole difficulty: Chinese wants the
 * direction in front of the number where English wants it behind.
 *
 * Punctuation that separates readings — the middle dot, the em dash — is not in
 * here. It is the same mark in both languages, so having it in the dictionary
 * would be two copies of one thing to keep in step.
 */
export const en = {
  language: {
    label: 'Language',
    /** Names the language being switched *to*, so it reads as the action. */
    switchTo: 'Switch to Chinese',
  },

  common: {
    resumeReading: 'Continue reading',
    /** Full width in Chinese, which is why it cannot stay in the markup. */
    colon: ': ',
    /** Stands in for a reading the feed has not sent yet. */
    missing: '-',
    loading: 'Loading…',
    cancel: 'Cancel',
    add: 'Add',
    clear: 'Clear',
    close: 'Close',
    /** MUI names the button that drops an Autocomplete's list open. */
    open: 'Open',
    errorTitle: 'Something went wrong on this page',
    errorDescription:
      'Live OKX monitoring and alerts are still running. You can retry this view or return to the board.',
    retry: 'Retry',
    backHome: 'Back to board',
  },

  /**
   * One entry per page, and nothing else: `NAV_ITEMS` keys into this, so an
   * added route without a name for it will not compile.
   */
  nav: {
    // Exchange names, which are the same word everywhere.
    okx: 'OKX',
    binance: 'Binance',
    signals: 'Signals',
    theories: 'Theories',
    indicators: 'Indicators',
    discipline: 'Discipline',
  },

  navMenu: {
    open: 'Open navigation',
    close: 'Close navigation',
    searchPlaceholder: 'Search symbols, guides…',
    groupMarket: 'Markets & Signals',
    groupGuides: 'Playbook & Guides',
    descriptions: {
      okx: 'Watchlist & live anomalies',
      binance: 'Perp breadth & L/S ratio',
      signals: 'Outcome stats & journal',
      theories: '7 schools & chart frameworks',
      indicators: '12 indicators & misreads',
      discipline: 'Position sizer & checklist',
    },
    backup: 'Backup & restore',
    themeLight: 'Light mode',
    themeDark: 'Dark mode',
    switchLanguage: '中文',
  },

  colorScheme: {
    toLight: 'Switch to light mode',
    toDark: 'Switch to dark mode',
  },

  feed: {
    connecting: 'Connecting',
    reconnecting: 'Reconnecting',
    live: 'Live',
    stale: (seconds: number) => `Stale ${seconds}s`,
    healthyTitle: 'Receiving live updates',
    staleTitle: 'The price feed is not currently up to date',
  },

  alerts: {
    filterTicker: 'Filter by ticker, e.g. BTC',
    clearTicker: 'Clear ticker filter',
    noTickerHistory: 'No matching alerts',
    title: 'Alert center',
    titleUnseen: (unseen: number) => `Alert center, ${unseen} new`,
    history: 'History',
    settings: 'Alert settings',
    channels: 'Delivery channels',
    filters: 'Desktop and sound filters',
    back: 'Back to alert center',
    what: 'Market activity and triggered price targets from your watchlist will appear here.',
    confirmClear: 'Clear history',
    clearTitle: 'Clear alert history?',
    clearHint:
      'Only recent alerts and their tracking summary will be cleared. History on the Stats page, active price alerts and notification settings will be preserved.',
    metrics: ['Tracked', '15m follow-through', 'Avg. signed move'],
    expand: 'Show details',
    collapse: 'Hide details',
    choose: 'Add an alert for a watchlist symbol',
    noRules: 'No active price alerts',
    ruleHint: 'Each target fires once. Triggered alerts appear in History.',
    noSymbols: 'Add a symbol to your watchlist first.',
    tape: 'Tape along the bottom',
    desktopNotifications: 'Desktop notifications',
    blocked: 'Blocked for this site in your browser settings.',
    unsupported: 'This browser does not support notifications.',
    sound: 'Sound',
    testSignalSound: 'Anomaly',
    testPriceSound: 'Price target',
    /** Gates both channels above, so it reads as a condition on them. */
    onlyWhenAway: 'Only when I am away',
    awayMeans: 'Away is this window not being the one in front.',
    highPriorityOnly: 'High-priority regimes only',
    highPriorityOnlyHint:
      'Skip desktop ping/sound on routine rings; keep liquidations, major breakouts and 3-family signals.',
    highPriorityTag: 'HIGH',
    macroBurstTag: 'BURST',
    macroBurstHeadline: (count: number, up: boolean) =>
      `${count} symbols ${up ? 'surging' : 'dropping'} together`,
    macroBurstNotificationTitle: (count: number, up: boolean) =>
      `Market burst — ${count} symbols ${up ? 'up' : 'down'}`,
    macroBurstNotificationBody: (symbols: string[], extra: number) =>
      extra > 0 ? `${symbols.join(' · ')} +${extra} more` : symbols.join(' · '),
    outcomeLine: (parts: string[]) => `After: ${parts.join(' · ')}`,
    empty: 'Nothing has fired yet',
    /** Names the strip along the bottom, which has no room to name itself. */
    recent: 'Recent alerts',
    hide: 'Hide recent alerts',
    openDetail: (symbol: string) => `Open ${symbol} details`,
  },

  priceAlert: {
    edit: 'Edit alert',
    save: 'Save changes',
    addNote: 'Add note',
    deleted: 'Price alert deleted',
    undo: 'Undo',
    expired:
      'This alert has triggered or was removed. Cancel editing to continue.',
    action: 'Price alert',
    title: (symbol: string) => `${symbol} price alert`,
    currentPrice: (price: string) => `Last ${price}`,
    direction: 'Condition',
    above: 'Above ≥',
    below: 'Below ≤',
    targetLabel: 'Target price',
    targetPlaceholder: 'Enter target price',
    notePlaceholder: 'Note (optional)',
    add: 'Add price alert',
    invalidPrice: 'Enter a price greater than zero',
    activeTitle: 'Active price alerts',
    activeCount: (count: number) => `Price alerts (${count})`,
    delete: 'Remove price alert',
    ruleShort: (above: boolean, price: string) =>
      `${above ? '≥' : '≤'} ${price}`,
    triggeredHeadline: (above: boolean, price: string) =>
      above ? `Crossed above ${price}` : `Crossed below ${price}`,
    triggeredPrice: (price: string) => `Last ${price}`,
    levelHigh24h: '24H high',
    levelLow24h: '24H low',
    levelHigh7d: '7D high',
    levelLow7d: '7D low',
    levelHigh30d: '30D high',
    levelLow30d: '30D low',
  },

  addTicker: {
    /** The button, its label and the dialog's title are one phrase. */
    action: 'Add ticker',
    noOptions: 'No matching perpetual',
    placeholder: 'Search a symbol, e.g. SOL',
    group: 'Group',
  },

  radar: {
    action: 'Market radar',
    actionHint: 'Scan un-watched OKX perpetuals for liquidations and breakouts',
    title: 'Market Radar',
    subtitle:
      'Active anomalies outside your watchlist — live 5m liquidations, 24h range extremes, and high-volume movers.',
    refresh: 'Refresh snapshot',
    filterLabel: 'Category',
    tabAll: 'All',
    tabLiquidation: '5m Liq',
    tabExtreme: '24h Extremes',
    tabMover: 'Movers',
    searchPlaceholder: 'Filter symbol…',
    empty: 'No un-watched perpetuals match right now.',
    failed: 'Could not reach the exchange for market-wide snapshot.',
    tagLiquidation: (share: string, longs: boolean) =>
      `${share} ${longs ? 'longs' : 'shorts'} liq`,
    tagExtreme: (high: boolean): string =>
      high ? 'Near 24h high' : 'Near 24h low',
    metaLine: (vol: string, range: string, liqUsd?: string) =>
      liqUsd
        ? `24h Vol ${vol} · Range ${range} · 5m Liq ${liqUsd}`
        : `24h Vol ${vol} · Range ${range}`,
    addToWatchlist: 'Add to watchlist',
    added: 'In watchlist',
  },

  command: {
    triggerHint: 'Quick search (⌘K or /)',
    placeholder: 'Search symbols, pages, or commands…',
    empty: 'No matching symbol or command',
    sectionWatchlist: 'Watchlist',
    sectionActions: 'Actions',
    sectionPages: 'Pages',
    sectionGuides: 'Tools & Reference',
    sectionMarket: 'All OKX Perpetuals',
    actionFocusActive: 'Focus active signals',
    actionShowAll: 'Show all watched cards',
  },

  backup: {
    title: 'Workspace Backup',
    actionHint: 'Export or import watchlist, groups, and alert settings',
    currentTitle: 'Back up current settings',
    metrics: ['Symbols', 'Groups', 'Price alerts', 'Overrides'],
    restoreTitle: 'Restore from backup',
    restoreHint:
      'Choose a file or paste JSON. You’ll review it before replacing your settings.',
    previewTitle: 'Backup preview',
    warning: 'Restoring will replace your current workspace settings.',
    exportFile: 'Export JSON',
    copyJson: 'Copy JSON',
    importFile: 'Choose file',
    pasteJson: 'Paste JSON',
    pasteFailed:
      'Clipboard unavailable. Press ⌘V or Ctrl+V here, or choose a backup file.',
    confirmImport: 'Restore workspace',
    exported: 'Workspace backup downloaded.',
    copied: 'Workspace JSON copied to clipboard.',
    copyFailed: 'Could not write to clipboard.',
    invalidFile: 'Not a valid Vigil workspace backup JSON.',
    imported: (symbols: number) =>
      `Restored workspace with ${symbols} watched symbols.`,
  },

  groups: {
    defaultName: 'Default',
    newGroup: 'New group',
    renameGroup: 'Rename group',
    nameLabel: 'Group name',
    namePlaceholder: 'e.g. Majors, Commodities, Equities',
    save: 'Save',
    moveUp: 'Move up',
    moveDown: 'Move down',
    delete: 'Delete group',
    moreActions: 'Group actions',
    addToGroup: (name: string) => `Add ticker to ${name}`,
    emptyHint: 'Drag cards here or click + to add a ticker',
    dropHint: 'Drop to move here',
  },

  watchlist: {
    emptyTitle: 'No tickers yet',
    emptyBody: 'Add a perpetual to start streaming prices.',
  },

  toolbar: {
    radar: 'Radar',
    backup: 'Backup',
    controls: 'Display options',
    sortBy: 'Sort by',
    sortDefault: 'Default',
    sortGainers: 'Gainers',
    sortLosers: 'Losers',
    sortVolume: 'Volume',
    sortRatio: 'L/S',
    sortFunding: 'Funding',
    sortSignals: 'Signals',
    filterLabel: 'Filter',
    displayLabel: 'Display',
    filterActive: 'Signals',
    filterActiveHint: 'Show only cards currently firing a signal or ring',
    filterAlerts: 'Alerts',
    filterAlertsHint: 'Show only cards with active target price alerts',
    filterEmptyActive: 'No watched symbols are firing signals right now.',
    filterEmptyAlerts: 'No watched symbols have active price alerts.',
    filterReset: 'Show all cards',
    openTime: 'Open',
    // Clock references, which stay as they are in both languages.
    open24h: '24H',
    openUtc0: 'UTC+0',
    openUtc8: 'UTC+8',
    // Not `Volume`, which is already what the sort by turnover is called two
    // controls to the left. These are the bars, and saying so tells the two
    // apart without either of them getting longer.
    klineVolume: 'Volume bars',
    klineVolumeHint: 'Volume behind the sparkline on every card',
    compact: 'Compact',
    compactHint: 'Show only symbol, change and last price on each card',
    breadthUp: (count: number) => `${count} up`,
    breadthDown: (count: number) => `${count} down`,
    breadthMedian: 'Median',
    breadthHint: (count: number) =>
      `Advancers, decliners and median change across ${count} watched symbols`,
  },

  card: {
    more: 'More actions',
    openCharts: 'Open charts',
    alertMode: 'Symbol alert mode',
    alertModeDefault: 'Default alerts',
    alertModeHighOnly: 'High-priority only',
    alertModeMuted: 'Mute symbol',
    pin: 'Pin to front',
    unpin: 'Unpin',
    pinAria: 'Pin ticker to front',
    unpinAria: 'Unpin ticker',
    moveToGroup: 'Move to group',
    remove: 'Remove from watchlist',
    confirmRemoval: (instId: string) => `Remove ${instId} from your watchlist?`,
    removalNote:
      'This also clears price alerts and notification settings for this contract.',
    removeConfirmButton: 'Remove',
    removeAria: 'Remove ticker from watchlist',
  },

  metrics: {
    quoteVolume: 'Quote Volume',
    quoteVolumeAria: 'Quote volume',
    ratio: 'L/S Ratio',
    ratioAria: 'Long/short ratio',
    funding: 'Funding Rate',
    fundingAria: 'Funding rate',
    openInterest: 'Open Interest',
    openInterestAria: 'Open interest change',
    /**
     * The session change, on a chip narrow enough to need the abbreviation —
     * which is why it stays `OI` in Chinese too.
     */
    openInterestChange: (change: string) => `OI ${change}`,
    settlesIn: (countdown: string) => `settles in ${countdown}`,
    /**
     * The side of the last five minutes of market orders, on the volume chip's
     * tooltip. Carried whenever it is known rather than only when it is
     * unusual: how much traded and who was doing it are one question, and the
     * chip already answers the first half.
     */
    takerFlow: (share: string, buying: boolean) =>
      `takers ${share} ${buying ? 'buying' : 'selling'}`,
  },

  priceRange: {
    open: (price: string) => `Open ${price}`,
    weightedAverage: (price: string) => `Weighted average ${price}`,
  },

  detail: {
    enlarge: (name: string) => `Enlarge chart · ${name}`,
    window: 'Window',
    window24h: '24H',
    window3d: '3D',
    window30d: '30D',
    switchTicker: 'Switch ticker',
    filterTickers: 'Search watchlist…',
    noMatchingTicker: 'No matching ticker in watchlist',
    prevTicker: (symbol: string) => `Previous · ${symbol} (←)`,
    nextTicker: (symbol: string) => `Next · ${symbol} (→)`,
    empty: 'The exchange has no history for this one',
    failed: "Could not reach the exchange for this symbol's history",
    price: 'Price',
    priceNote: 'bars are coin volume',
    toggleSignals: (count: number) => `Signals (${count})`,
    toggleLevels: 'Key levels',
    levelHigh30d: '30D H',
    levelLow30d: '30D L',
    levelHigh7d: '7D H',
    levelLow7d: '7D L',
    levelHigh24h: '24H H',
    levelLow24h: '24H L',
    levelOpen: 'Open',
    takerFlow: 'Taker net flow & CVD',
    takerFlowNote: 'bars are net buy/sell · line is window CVD',
    ratio: 'Long/short ratio',
    ratioNote: '1 is an even crowd',
    ratioLegendCrowd: 'Crowd accounts',
    ratioLegendTop: 'Top positions',
    openInterest: (symbol: string) => `Open interest, in ${symbol}`,
    funding: 'Funding rate',
    fundingNote: (settlements: number) =>
      `last ${settlements} settlements, in ‱`,
  },

  orderBook: {
    title: 'Order book depth',
    spread: (bps: string) => `spread ${bps} bps`,
    coverage: (pct: string) => `±${pct}%`,
    precision: 'Price precision',
    precisionAria: 'Select order book price precision',
    refresh: 'Refresh order book',
    loading: 'Reading order book…',
    failed: 'Could not reach the exchange for order book depth.',
    bidsSummary: (pct: number, usd: string) => `Bids ${pct}% (${usd})`,
    asksSummary: (pct: number, usd: string) => `(${usd}) ${pct}% Asks`,
    bidWall: 'Bid wall',
    askWall: 'Ask wall',
    wallTooltip: (orders: number, coinSize: string, multiple: string) =>
      `${orders} resting orders · ${coinSize} · ${multiple} median level`,
    noWalls: 'Liquidity distributed evenly at this precision.',
    showLevels: 'Top 10 ladder',
    hideLevels: 'Hide ladder',
    bidsHeader: 'Bids (Support)',
    asksHeader: 'Asks (Resistance)',
  },

  chart: {
    /** Series names in a shared tooltip, so both want to be short. */
    volume: 'Vol',
    price: 'Price',
    /**
     * The rest of the tooltip names, for the charts that carry one series
     * each. Shorter than the heading above them — the heading has room to say
     * which unit the series is counted in, and the tooltip puts that on the
     * number instead.
     */
    ratio: 'Crowd L/S',
    topRatio: 'Top L/S',
    cvd: 'CVD',
    takerNet: 'Net taker',
    takerBuyShare: 'Buy share',
    openInterest: 'Open interest',
    funding: 'Funding',
    kline: 'Kline',
    ratioTrend: 'Long Short Account Ratio',
    openInterestHist: 'Open Interest Hist',
  },

  binance: {
    sortVolume: 'Volume',
    sortChange: 'Gainers',
    sortLosers: 'Losers',
    sortRatio: 'L/S Ratio',
    filterLabel: 'Filter',
    filterAll: 'All',
    filterAnomalous: 'L/S ±3σ',
    searchPlaceholder: 'Filter symbol…',
    breadthHint: (count: number) =>
      `Binance USDT perpetuals breadth across ${count} live contracts`,
    openOkxDetail: 'Open OKX detail',
    addToOkxWatchlist: 'Add to OKX watchlist',
    inOkxWatchlist: 'In OKX watchlist',
    openBinanceFutures: 'Open on Binance',
    emptyFiltered: 'No Binance contracts match the current filter.',
    resetFilter: 'Reset filter',
    ratio: 'Long/Short Ratio',
    high24h: '24h High',
    low24h: '24h Low',
    volumeBase: (symbol: string) => `Volume(${symbol})`,
    volumeQuote: 'Volume(USDT)',
  },

  funding: {
    /** Rounded up, so a countdown never reads zero before it has settled. */
    countdownMinutes: (minutes: number) => `${minutes}m`,
    countdownHours: (hours: number, minutes: number) => `${hours}h${minutes}m`,
  },

  signal: {
    /**
     * Magnitude only, for a detail that already carries its own direction.
     * Sigma is the same symbol in both languages.
     */
    sigmas: (sigmas: string) => `${sigmas}σ`,
    /**
     * The sign is the whole point — above means the crowd is longer, or paying
     * more, than it has been, and below means the opposite.
     */
    deviation: (sigmas: string, above: boolean) =>
      `${sigmas}σ ${above ? 'above' : 'below'}`,
    describeDeviation: (sigmas: string, above: boolean) =>
      `${sigmas}σ ${above ? 'above' : 'below'} its recent range`,

    momentum: (move: string) => `5m ${move}`,
    momentumDetail: (move: string, sigmas: string) => `5m ${move} · ${sigmas}`,

    volatility: (range: string) => `range ${range}`,
    volatilityDetail: (range: string, sigmas: string) =>
      `bar range ${range} · ${sigmas}`,

    /**
     * A multiple and a percentile rather than a sigma: a bar range cannot be
     * three sigma quiet, since the mean less three of them is below zero.
     */
    compression: (share: string) => `coiled ${share}×`,
    /** Eight hours, because that is the series the stretch is ranked within. */
    compressionDetail: (share: string, quieterThan: number) =>
      `last 2h ranging ${share}× its usual, quieter than ${quieterThan}% of the last 8h`,

    breakoutHigh: '24h high',
    breakoutHighDetail: 'at its 24h high',
    breakoutLow: '24h low',
    breakoutLowDetail: 'at its 24h low',

    /**
     * The window is a number rather than two spelled-out readings, because the
     * same sentence covers a week and a month and only the figure differs.
     * "Through" rather than "at", unlike the day's breakout: this is measured
     * against closed daily bars, so the price is genuinely past all of them.
     */
    rangeBreak: (days: number, high: boolean) =>
      `${days}d ${high ? 'high' : 'low'}`,
    rangeBreakDetail: (days: number, high: boolean) =>
      `through its ${days}-day ${high ? 'high' : 'low'}`,

    upperWick: 'upper wick',
    upperWickDetail: (share: number) =>
      `rejected from the high, ${share}% wick`,
    lowerWick: 'lower wick',
    lowerWickDetail: (share: number) => `bought off the low, ${share}% wick`,

    strength: (excess: string) => `${excess} vs board`,
    strengthDetail: (excess: string, sigmas: string) =>
      `${excess} against the board · ${sigmas}`,

    volume: (multiple: string) => `${multiple}× volume`,
    volumeDetail: (multiple: string, sigmas: string) =>
      `volume ${multiple}× its usual · ${sigmas}`,

    taker: (share: string, buying: boolean) =>
      `${share} ${buying ? 'buys' : 'sells'}`,
    takerDetail: (share: string, buying: boolean, sigmas: string) =>
      `${share} of takers ${buying ? 'buying' : 'selling'} · ${sigmas}`,

    /**
     * A share of open interest, not a sigma: most windows on most instruments
     * hold no liquidation at all, so there is no history to be unusual against.
     */
    liquidation: (share: string, longs: boolean) =>
      `${share} ${longs ? 'longs' : 'shorts'} liquidated`,
    liquidationDetail: (share: string, longs: boolean) =>
      `${share} of open interest liquidated in 5m, mostly ${longs ? 'longs' : 'shorts'}`,

    openInterest: (change: string) => `OI ${change} 5m`,
    openInterestDetail: (change: string, sigmas: string) =>
      `OI ${change} in 5m · ${sigmas}`,

    ratio: (sigmas: string) => `L/S ${sigmas}`,
    ratioDetail: (deviation: string) => `L/S ${deviation}`,

    /**
     * Which way round the two are standing, not which of them is long: the gap
     * has a level of its own on every contract, and what fires is the gap
     * widening from there.
     */
    divergence: (sigmas: string, eliteLonger: boolean) =>
      `top ${eliteLonger ? 'long' : 'short'} vs crowd ${sigmas}`,
    divergenceDetail: (sigmas: string, eliteLonger: boolean) =>
      `top traders leaning ${eliteLonger ? 'longer' : 'shorter'} against the crowd than usual · ${sigmas}`,

    funding: (sigmas: string) => `funding ${sigmas}`,
    fundingDetail: (deviation: string) => `funding ${deviation}`,

    fundingShift: (moved: string) => `funding ${moved}`,
    fundingShiftDetail: (moved: string) =>
      `funding moved ${moved} since it last settled`,

    basis: (basis: string) => `${basis} vs spot`,
    basisDetail: (basis: string, over: boolean) =>
      `${basis} ${over ? 'over' : 'under'} spot`,

    spread: (spread: string) => `spread ${spread}`,
    /**
     * A multiple rather than a sigma, because a book that quotes one tick for
     * hours has no spread of its own to be a sigma of. The volume surge says it
     * the same way, and the two mean the same thing by it.
     */
    spreadDetail: (spread: string, multiple: string) =>
      `spread ${spread}, ${multiple}× what this book usually quotes`,
  },

  /**
   * The readings that describe weeks rather than minutes. Every one of them says
   * which window it covers out loud, because that is the only thing separating
   * them from the reading of the same name on the intraday side — "coiled 0.6×"
   * means an afternoon there and a fortnight here.
   */
  backdrop: {
    title: 'Medium term',
    /**
     * Spelled out rather than abbreviated. This began life as `30d 50%`, which
     * is readable once you know what it is and unreadable until then, on a
     * surface that has the room to just say it.
     */
    rangeLabel: '30-day range',
    pending: 'Still reading the last 30 days.',
    /** Points, not percent of anything: this is one return minus another. */
    relativeLabel: 'vs BTC',
    /**
     * Bar codes rather than prose, because these caption a column of figures
     * now instead of running through a sentence.
     */
    relativeWindow30d: '30d',
    relativeWindow7d: '7d',

    /**
     * The board is already out of this number by the time it is printed, so
     * the sentence says so — otherwise a reader would net it out again in
     * their head against the `vs BTC` figure sitting directly above it.
     */
    relativeStrength: (signed: string) => `${signed} vs board`,
    relativeStrengthDetail: (size: string, ahead: boolean) =>
      `${ahead ? 'ahead of' : 'behind'} the rest of the board by ${size} on the month, with BTC taken out`,

    /** Plain strings, like the 24h breakout: a place is not a quantity. */
    rangePositionHigh: 'near 30d high',
    rangePositionLow: 'near 30d low',
    rangePositionDetail: (percent: number, high: boolean) =>
      `${percent}% up its 30-day range, within a tenth of the ${high ? 'high' : 'low'}`,

    dailyCoil: (share: string) => `3d coiled ${share}×`,
    dailyCoilDetail: (share: string, quieterThan: number) =>
      `last 3d ranging ${share}× its usual, quieter than ${quieterThan}% of the three-day stretches behind it`,

    volRegime: (ratio: string) => `vol ${ratio}× month`,
    volRegimeDetail: (ratio: string, expanding: boolean) =>
      `this week ranging ${ratio}× its month — volatility ${expanding ? 'expanding' : 'winding down'}`,

    oiCrowded: 'OI near 100d high',
    oiEmpty: 'OI near 100d low',
    oiPercentileDetail: (percent: number, crowded: boolean) =>
      crowded
        ? `open interest above ${percent}% of the last 100 days — open positions stacked thick`
        : `open interest above only ${percent}% of the last 100 days — open positions stacked thin`,

    /** Signed, like the rate on the card: which side pays is most of it. */
    fundingCarry: (signed: string) => `carry ${signed}/wk`,
    /**
     * Unsigned here, because the sentence names the side that paid and a
     * negative amount next to it would say the opposite. The direction is which
     * side has been paying, not which way the price went: a positive rate is
     * longs paying shorts, and a week of it is the crowd charged for being long.
     */
    fundingCarryDetail: (paid: string, annual: string, longsPaying: boolean) =>
      `${longsPaying ? 'longs' : 'shorts'} paid ${paid} over the last week, ${annual} a year`,
  },

  /**
   * The same instrument at four bar sizes. Bar codes — `15m`, `1H` — are the
   * exchange's own and are not translated; they are what the row is labelled
   * with everywhere anyone has seen this instrument before.
   */
  timeframe: {
    title: 'Across timeframes',
    /**
     * A count, not a verdict. "3 of 4 up" says what was counted and leaves the
     * reader to decide what it is worth, which is the whole difference between
     * this panel and a rating.
     */
    agreement: (agreed: number, of: number, up: boolean) =>
      `${agreed} of ${of} ${up ? 'up' : 'down'}`,
    /**
     * The even split. Worth its own sentence because it is the one state the
     * count cannot describe: "2 of 4 up" is true of a tie and reads as a lean.
     */
    split: (of: number) => `${of} periods split`,
    loading: 'Reading the periods…',
    position: (percent: number) => `${percent}% up this period's range`,

    /**
     * The month's rung, once the price has left the range printed beside it.
     *
     * A share of a range the price is no longer inside is not a share of
     * anything, and the track below it has already pinned its marker to the
     * end — so `-1%` under a marker sitting on the floor had the two halves of
     * one reading disagreeing. The verb is the `rangeBreak` signal's, because
     * this is that fact seen from the dialog rather than a second name for it.
     */
    rangeBroken: (high: boolean) => `past the ${high ? 'high' : 'low'}`,

    /**
     * The coil, worded without naming a window: the row it sits on is already
     * labelled with the period, where the board's own version has only one and
     * so says "the last 2h" out loud.
     */
    coil: (share: string) => `coiled ${share}×`,
    coilDetail: (share: string, quieterThan: number) =>
      `ranging ${share}× its usual, quieter than ${quieterThan}% of the stretches behind it`,
  },

  /**
   * What a price move and a session's open interest move say together. Each says
   * what the move is and what it is not, because the pair that shares a price
   * direction is what gets confused.
   */
  flow: {
    'longs-building': 'new longs behind the move up',
    'shorts-covering': 'shorts covering, not new longs',
    'shorts-building': 'new shorts behind the move down',
    'longs-closing': 'longs closing, not new shorts',
  },

  /** The same four quadrants over five minutes, where an exit can be forced. */
  squeeze: {
    'longs-building': 'new longs paying up',
    'short-squeeze': 'shorts squeezed out of the move',
    'shorts-building': 'new shorts pressing it down',
    'long-liquidation': 'longs liquidated into the fall',
  },

  /** The combination in words, for a notification title and the alert list. */
  headline: {
    'price+flow': 'Move with flow behind it',
    'price+positioning': 'Move into a crowded book',
    'flow+positioning': 'Flow against a crowded book',
    'price+flow+positioning': 'Move, flow and positioning at once',
    positioning: 'Positioning stretched on two readings',
    shortSqueeze: 'Short squeeze climax (watch snapback)',
    longLiquidation: 'Long liquidation climax (watch bounce)',
    squeezeCascade: 'Liquidation climax (watch snapback)',
    confirmedBreakout: 'Confirmed breakout with flow',
    absorptionReversal: 'Rejection against flow',
    trendThrust: 'Directional move confirmed by flow',
    crowdedSqueeze: 'Move into crowded positioning',
    other: 'Several readings out of range',
  },

  signalLab: {
    utcDay: 'Date (UTC)',
    chartHint: 'Select a bar to filter samples. Select it again to clear.',
    smallSample: (n: number) =>
      `Only ${n} directional samples evaluated. Results below 5 samples may be unreliable.`,
    title: 'Signal Effectiveness Lab',
    subtitle:
      'Compare follow-through, returns and excursions across live and backtested signals.',
    timeRange: 'Sample range',
    horizon: 'Time after signal',
    filters: 'Filters',
    version: 'Analytics version',
    allVersions: 'All versions',
    windowed: 'Windowed',
    legacy: 'Legacy',
    tier: 'Signal tier',
    event: 'Macro burst',
    direction: 'Direction',
    compareModels: 'Models',
    manageData: 'Data',
    backtestHelp: 'How do I generate a backtest file?',
    showAll: 'Show all samples',
    windowAll: 'All',
    window24h: '24H',
    window7d: '7D',
    window30d: '30D',
    sourceAll: 'All sources',
    sourceLive: 'Live',
    sourceBacktest: 'Backtest',
    tierAll: 'All tiers',
    tierHigh: 'HIGH',
    tierStandard: 'STD',
    macroAll: 'All events',
    macroExclude: 'No burst',
    macroOnly: 'Burst only',
    dirAll: 'Both',
    dirUp: 'Long ↑',
    dirDown: 'Short ↓',
    symbolPlaceholder: 'Filter symbol…',
    resetFilters: 'Reset filters',
    drilldownActive: (dimension: string, value: string) =>
      `${dimension}: ${value}`,
    backfill: 'Backfill K-lines',
    backfilling: 'Backfilling…',
    importJson: 'Import JSON',
    exportScope: (count: number) => `Export current results · ${count}`,
    exportCsv: 'Export CSV',
    exportJson: 'Export JSON',
    clear: 'Clear',
    clearDialogTitle: 'Clear recorded signal samples?',
    clearDialogBody: (count: number, scope: string) =>
      `This will permanently delete ${count} sample${count === 1 ? '' : 's'} (${scope}) from this device. Only the source filter applies. This includes records outside the selected dates, symbols and other filters.`,
    clearConfirm: 'Delete samples',
    clearCancel: 'Cancel',
    backfillDone: (updated: number) =>
      updated > 0
        ? `Backfilled ${updated} sample outcomes using 1m candles and available quotes.`
        : 'All matured samples are already up to date.',
    importDone: (count: number) => `Imported ${count} samples into journal.`,
    importFailed: 'Could not read samples from that JSON file.',
    emptyTitle: 'No signal samples recorded yet',
    emptyBody:
      'OKX alerts are recorded automatically and evaluated after 5 minutes, 15 minutes, 1 hour and 4 hours. You can also import a backtest.',
    filteredEmptyTitle: 'No samples match the current filters',
    filteredEmptyBody: (total: number) =>
      `${total} total sample${total === 1 ? '' : 's'} in journal, but none match the active filter or drilldown criteria.`,
    kpiSamples: 'Samples',
    kpiEvaluated: (evaluated: number, perDay: string) => [
      `${evaluated} evaluated`,
      `${perDay}/day`,
    ],
    kpiContinuation: 'Continuation Rate',
    kpiDirectionalDetail: (avg: string, med: string) => [
      `Avg ${avg}`,
      `Med ${med}`,
    ],
    kpiExcursion: 'MFE / MAE',
    kpiExcursionDetail: (mfe: string, mae: string) => [
      `MFE ${mfe}`,
      `MAE ${mae}`,
    ],
    kpiTierCompare: 'HIGH vs Standard',
    kpiTierLine: (label: string, cont: string, avg: string, count: number) => [
      `${label}: ${cont}`,
      `${avg} (n=${count})`,
    ],
    chartRegimeTitle: 'Continuation % by Regime',
    chartDistTitle: 'Directional Return Distribution',
    chartTrendTitle: 'Daily Triggers & Continuation (UTC)',
    chartTriggers: 'Triggers',
    chartSamples: 'Samples',
    chartNoData: 'No evaluated directional samples in this view.',
    chartSamplesCount: (count: number) => `n=${count}`,
    tabRegime: 'By Regime',
    tabKind: 'By Signal',
    tabBackdrop: 'By Backdrop',
    tabSession: 'By Session',
    tabSymbol: 'By Symbol',
    drilldownHint: 'Click any row to drill down',
    colGroup: 'Group',
    colTotal: 'Total',
    colEval: 'Eval',
    independent: 'Non-overlapping by contract',
    burstGroups: 'Burst groups',
    weighted: 'Equal-weight return',
    unlinked: 'Ungrouped',
    scopeNote:
      'Keep the first trigger per source and contract until its window ends. Bursts use observed direction.',
    monitor: 'Board online',
    monitorLight: 'Background polling',
    monitorActive: 'Streaming',
    monitorN: 'In daily rate',
    monitorMissing: 'Unverified',
    monitorUnknown: 'No verified online duration',
    monitorStates: {
      active: 'Streaming',
      light: 'Polling',
      warmup: 'Warm-up',
      disconnected: 'Disconnected',
      stale: 'Stale prices',
      hibernated: 'Hibernated',
      offline: 'Offline',
      hidden: 'Suspended',
      stopped: 'Stopped',
      empty: 'Empty watchlist',
    },
    monitorEvents: {
      start: 'Start',
      heartbeat: 'Heartbeat',
      mode: 'Mode change',
      connection: 'Feed change',
      online: 'Network restored',
      offline: 'Network lost',
      pagehide: 'Page hidden',
      pageshow: 'Page shown',
      visibilitychange: 'Visibility change',
      stop: 'Stop',
      gap: 'Heartbeat gap',
    },
    monitorHint:
      'Verified board heartbeats with quotes, merged across tabs for up to 90 days.',
    ruleVersion: 'Rules',
    marketMove: 'Market',
    eventDirection: 'Event',
    strategyDirection: 'Regime',
    detectorInput: 'Detector inputs at trigger',
    burstN: 'Directional groups',
    colDirN: 'Dir n',
    colExtN: 'Full path n',
    colReverse: 'Reverse %',
    colFlat: 'Flat %',
    qEndpoint: 'Endpoint',
    qQuote: 'Quotes',
    qCandle: 'Candles',
    qUnknown: 'Unknown',
    qPath: 'Excursion path',
    qComplete: 'Complete',
    qPartial: 'Partial estimates',
    qRounded: 'Legacy zeros may reflect rounding',
    qGap: 'Uncovered edges',
    qLag: 'Before target',
    colCont: 'Cont %',
    colAvgDir: 'Avg Dir',
    colMedDir: 'Med Dir',
    colMfe: 'Avg MFE',
    colMae: 'Avg MAE',
    colRatio: 'MFE/MAE',
    recentTitle: 'Recent Samples',
    colTime: 'Time',
    colSymbol: 'Symbol',
    colSource: 'Source',
    colRegime: 'Regime & Signals',
    colEntry: 'Entry',
    colM5: '5m',
    colM15: '15m',
    colH1: '1h',
    colH4: '4h',
    badgeLive: 'Live',
    badgeBacktest: 'BT',
    dirUpShort: 'UP',
    dirDownShort: 'DN',
    dirNeutralShort: 'NEU',
    tooltipDirRet: 'Directional',
    tooltipRawRet: 'Price move',
    loadMore: (remaining: number) => `Load more (${remaining} remaining)`,
    expandRow: 'Toggle signal details',
    reasonsLabel: 'Triggered signals',
    contextLabel: 'Medium-term backdrop',
    noDetails: 'No granular trigger details recorded for this sample.',
    openChart: 'Open OKX detail',
    sessionAsia: 'Asia (00–08 UTC)',
    sessionEurope: 'Europe (08–16 UTC)',
    sessionUs: 'US (16–24 UTC)',
    backdropNone: 'No backdrop reading',
    regimeOther: 'Other combination',
    regimes: {
      'squeeze-cascade': 'Squeeze / Liquidation',
      'confirmed-breakout': 'Confirmed Breakout',
      'absorption-reversal': 'Absorption / Rejection',
      'trend-thrust': 'Trend Thrust',
      'crowded-squeeze': 'Crowded Positioning',
      other: 'Other',
    },
    kinds: {
      momentum: '5m Momentum',
      volatility: 'Bar Volatility',
      compression: 'Compression',
      breakout: '24h Breakout',
      'range-break': 'Multi-day Range Break',
      rejection: 'Wick Rejection',
      strength: 'Relative Strength',
      volume: 'Volume Surge',
      taker: 'Taker Imbalance',
      'open-interest': 'OI Surge',
      liquidation: 'Liquidation',
      ratio: 'L/S Ratio Extreme',
      divergence: 'Top vs Crowd Divergence',
      funding: 'Funding Extreme',
      'funding-shift': 'Funding Shift',
      basis: 'Spot-Perp Basis',
      spread: 'Spread Widening',
    },
    backdrops: {
      'daily-coil': '3d Daily Coil',
      'range-position': '30d Range Extreme',
      'vol-regime': 'Volatility Regime',
      'oi-percentile': '100d OI Percentile',
      'funding-carry': 'Weekly Funding Carry',
      'relative-strength': '30d Relative Strength',
      none: 'No backdrop reading',
    },
  },
}

export type Messages = typeof en
