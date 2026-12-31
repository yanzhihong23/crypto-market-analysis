import type { Messages } from './en'

/**
 * The same interface in Chinese. Typed as `Messages` rather than inferred, so a
 * key that goes missing or an argument list that drifts is a compile error here
 * rather than a gap on the board.
 *
 * Two conventions worth knowing when editing this file. Readings keep their
 * exchange-floor names — 多空比 for the account ratio, 资金费率 for funding,
 * 持仓量 for open interest — because those are the words the same numbers carry
 * on OKX's own Chinese pages, and a board that renamed them would be harder to
 * read than one left in English. And a direction goes in front of its number
 * (`高于常态 3.2σ`) where English puts it behind (`3.2σ above`), which is why
 * these are functions and not templates with numbered slots.
 */
export const zh: Messages = {
  language: {
    label: '语言',
    switchTo: '切换到英文',
  },

  common: {
    colon: '：',
    missing: '-',
    loading: '加载中…',
    cancel: '取消',
    add: '添加',
    clear: '清空',
    close: '关闭',
    open: '展开',
    errorTitle: '当前页面加载出错',
    errorDescription:
      '后台 OKX 行情与告警仍在运行，可以重试当前页面或返回看板。',
    retry: '重试',
    backHome: '返回看板',
  },

  nav: {
    okx: 'OKX',
    binance: 'Binance',
    signals: '统计',
    theories: '理论',
    indicators: '指标',
    discipline: '纪律',
  },

  navMenu: {
    open: '打开导航',
    close: '关闭导航',
    searchPlaceholder: '搜索币种、指标、理论…',
    groupMarket: '行情与信号',
    groupGuides: '知识与纪律',
    descriptions: {
      okx: '自选监控与异动看板',
      binance: '全市场多空比与涨跌分布',
      signals: '异动回测与胜率分布',
      theories: '七大流派与图表框架',
      indicators: '12 个核心指标与误读对照',
      discipline: '仓位计算与开仓前检查',
    },
    backup: '工作区备份与恢复',
    themeLight: '浅色模式',
    themeDark: '深色模式',
    switchLanguage: 'English',
  },

  colorScheme: {
    toLight: '切换到浅色模式',
    toDark: '切换到深色模式',
  },

  feed: {
    connecting: '连接中',
    reconnecting: '重连中',
    live: '实时',
    stale: (seconds) => `已滞后 ${seconds} 秒`,
    healthyTitle: '正在接收实时更新',
    staleTitle: '当前行情数据不是最新的',
  },

  alerts: {
    filterTicker: '筛选合约，例如 BTC',
    clearTicker: '清除合约筛选',
    noTickerHistory: '没有匹配的提醒记录',
    title: '提醒中心',
    titleUnseen: (unseen) => `提醒中心，${unseen} 条未读`,
    history: '提醒记录',
    settings: '提醒设置',
    channels: '提醒方式',
    filters: '桌面通知与提示音条件',
    back: '返回提醒中心',
    what: '自选合约出现异动或触发目标价后，记录会显示在这里。',
    confirmClear: '确认清空',
    clearTitle: '清空提醒记录？',
    clearHint:
      '仅清空最近提醒及其跟踪摘要。「统计」页的历史数据、价格预警和提醒设置都会保留。',
    metrics: ['已跟踪', '15 分钟延续率', '方向均幅'],
    expand: '展开详情',
    collapse: '收起详情',
    choose: '选择自选合约，添加预警',
    noRules: '暂无监控中的价格预警',
    ruleHint: '达到目标价后提醒一次，触发后可在提醒记录中查看。',
    noSymbols: '请先将合约加入自选。',
    tape: '底部提示条',
    desktopNotifications: '桌面通知',
    blocked: '已在浏览器设置中对本站禁用。',
    unsupported: '当前浏览器不支持通知。',
    sound: '提示音',
    testSignalSound: '异动音',
    testPriceSound: '目标价音',
    onlyWhenAway: '仅在离开时提醒',
    awayMeans: '离开指当前窗口不在最前。',
    highPriorityOnly: '仅高优异动发推送/提示音',
    highPriorityOnlyHint:
      '常规异动仍亮卡圈与提示条；仅强平、大周期突破、三类共振或底图共振时弹窗/响铃。',
    highPriorityTag: '重点',
    macroBurstTag: '联动',
    macroBurstHeadline: (count, up) => `${count} 个品种齐${up ? '涨' : '跌'}`,
    macroBurstNotificationTitle: (count, up) =>
      `全板联动 — ${count} 个品种齐${up ? '涨' : '跌'}`,
    macroBurstNotificationBody: (symbols, extra) =>
      extra > 0
        ? `${symbols.join(' · ')} 等共 ${symbols.length + extra} 个`
        : symbols.join(' · '),
    outcomeLine: (parts) => `后续表现：${parts.join(' · ')}`,
    empty: '暂无触发记录',
    recent: '最近提醒',
    hide: '隐藏最近提醒',
    openDetail: (symbol) => `查看 ${symbol} 详情`,
  },

  priceAlert: {
    action: '价格预警',
    title: (symbol) => `${symbol} 价格预警`,
    currentPrice: (price) => `当前 ${price}`,
    direction: '触发条件',
    above: '突破 ≥',
    below: '跌破 ≤',
    targetLabel: '目标价',
    targetPlaceholder: '输入目标价格',
    notePlaceholder: '备注（可选）',
    add: '添加预警',
    invalidPrice: '请输入大于 0 的价格',
    activeTitle: '监控中的价格预警',
    activeCount: (count) => `价格预警 (${count})`,
    delete: '删除预警',
    ruleShort: (above, price) => `${above ? '≥' : '≤'} ${price}`,
    triggeredHeadline: (above, price) =>
      above ? `突破目标价 ${price}` : `跌破目标价 ${price}`,
    triggeredPrice: (price) => `最新价 ${price}`,
    levelHigh24h: '24H 高点',
    levelLow24h: '24H 低点',
    levelHigh7d: '7D 高点',
    levelLow7d: '7D 低点',
    levelHigh30d: '30D 高点',
    levelLow30d: '30D 低点',
  },

  addTicker: {
    action: '添加合约',
    noOptions: '没有匹配的永续合约',
    placeholder: '搜索币种，例如 SOL',
    group: '所属分组',
  },

  radar: {
    action: '异动雷达',
    actionHint: '扫描自选外 OKX 永续合约的 5m 强平、24h 极值与放量异动',
    title: '全市场异动雷达',
    subtitle:
      '扫描尚未加入自选的 OKX 永续合约：实时 5 分钟强平、24 小时极值贴边与高成交额异动。',
    refresh: '刷新快照',
    filterLabel: '分类',
    tabAll: '全部',
    tabLiquidation: '5m 强平',
    tabExtreme: '24h 极值',
    tabMover: '大幅异动',
    searchPlaceholder: '筛选币种…',
    empty: '当前自选外暂无符合条件的异动合约。',
    failed: '无法从交易所获取全市场快照。',
    tagLiquidation: (share, longs) => `强平${longs ? '多' : '空'} ${share}`,
    tagExtreme: (high) => (high ? '贴近24h高点' : '贴近24h低点'),
    metaLine: (vol, range, liqUsd) =>
      liqUsd
        ? `24h 额 ${vol} · 振幅 ${range} · 5m 强平 ${liqUsd}`
        : `24h 额 ${vol} · 振幅 ${range}`,
    addToWatchlist: '加入自选',
    added: '已在自选',
  },

  command: {
    triggerHint: '快速搜索与命令（⌘K 或 /）',
    placeholder: '搜索自选合约、全市场永续、页面或快捷命令…',
    empty: '没有匹配的合约或命令',
    sectionWatchlist: '自选合约',
    sectionActions: '快捷操作',
    sectionPages: '页面跳转',
    sectionGuides: '工具与手册直达',
    sectionMarket: '全市场永续合约',
    actionFocusActive: '仅看当前异动卡片',
    actionShowAll: '显示全部自选卡片',
  },

  backup: {
    title: '配置备份与恢复',
    actionHint: '导出或导入自选列表、分组、价格预警与静音配置',
    currentTitle: '备份当前配置',
    metrics: ['自选合约', '分组', '价格预警', '单独提醒'],
    restoreTitle: '从备份恢复',
    restoreHint: '选择文件或直接粘贴 JSON，确认后才会覆盖当前配置。',
    previewTitle: '待恢复的配置',
    warning: '恢复后将覆盖当前工作区配置。',
    exportFile: '导出 JSON',
    copyJson: '复制 JSON',
    importFile: '选择文件',
    pasteJson: '粘贴 JSON',
    pasteFailed:
      '无法读取剪贴板。请在此窗口按 ⌘V 或 Ctrl+V 粘贴，或选择备份文件。',
    confirmImport: '确认恢复配置',
    exported: '已下载工作区配置备份文件。',
    copied: '已将配置 JSON 复制到剪贴板。',
    copyFailed: '无法写入剪贴板。',
    invalidFile: '无效的备份，请选择或粘贴 Vigil 导出的 JSON。',
    imported: (symbols) => `已恢复工作区配置（共 ${symbols} 个自选合约）。`,
  },

  groups: {
    defaultName: '默认',
    newGroup: '新建分组',
    renameGroup: '重命名分组',
    nameLabel: '分组名称',
    namePlaceholder: '例如：加密主流、贵金属、美股合约',
    save: '保存',
    moveUp: '上移',
    moveDown: '下移',
    delete: '删除分组',
    moreActions: '分组操作',
    addToGroup: (name) => `添加合约到「${name}」`,
    emptyHint: '拖拽卡片到此分组，或点击右侧 + 添加合约',
    dropHint: '松开移入此分组',
  },

  watchlist: {
    emptyTitle: '还没有添加合约',
    emptyBody: '添加一个永续合约即可开始接收实时行情。',
  },

  toolbar: {
    radar: '雷达',
    backup: '备份',
    controls: '显示设置',
    sortBy: '排序',
    sortDefault: '默认',
    sortGainers: '涨幅',
    sortLosers: '跌幅',
    sortVolume: '成交额',
    sortRatio: '多空比',
    sortFunding: '费率',
    sortSignals: '异动',
    filterLabel: '筛选',
    displayLabel: '显示',
    filterActive: '仅异动',
    filterActiveHint: '仅显示当前正在亮圈或有活跃信号的卡片',
    filterAlerts: '有预警',
    filterAlertsHint: '仅显示设置了价格预警的卡片',
    filterEmptyActive: '当前自选暂无活跃异动信号。',
    filterEmptyAlerts: '当前自选暂无监控中的价格预警。',
    filterReset: '显示全部卡片',
    openTime: '开盘基准',
    open24h: '24H',
    openUtc0: 'UTC+0',
    openUtc8: 'UTC+8',
    klineVolume: '量柱',
    klineVolumeHint: '在每张卡片的走势图背后画出成交量',
    compact: '简版',
    compactHint: '卡片只显示币种、涨跌幅和最新价',
    breadthUp: (count) => `${count} 涨`,
    breadthDown: (count) => `${count} 跌`,
    breadthMedian: '中位',
    breadthHint: (count) => `自选 ${count} 个品种的涨跌分布与涨跌幅中位数`,
  },

  card: {
    more: '更多操作',
    openCharts: '查看图表',
    alertMode: '单品种提醒模式',
    alertModeDefault: '跟随全局提醒',
    alertModeHighOnly: '仅重点推送',
    alertModeMuted: '静音此品种',
    pin: '置顶',
    unpin: '取消置顶',
    pinAria: '将该合约置顶',
    unpinAria: '取消该合约置顶',
    moveToGroup: '移至分组',
    remove: '从自选中移除',
    confirmRemoval: (instId) => `从自选中移除 ${instId}？`,
    removalNote: '该合约的价格提醒和通知设置也会一并清除。',
    removeConfirmButton: '确认移除',
    removeAria: '从自选列表中移除该合约',
  },

  metrics: {
    quoteVolume: '成交额',
    quoteVolumeAria: '成交额',
    ratio: '多空比',
    ratioAria: '多空账户比',
    funding: '资金费率',
    fundingAria: '资金费率',
    openInterest: '持仓量',
    openInterestAria: '持仓量变化',
    // `OI` in either language: the chip row only fits on one line because this
    // label is this short, and the tooltip spells out 持仓量 anyway.
    openInterestChange: (change) => `OI ${change}`,
    settlesIn: (countdown) => `${countdown}后结算`,
    takerFlow: (share, buying) => `主动成交 ${share} 为${buying ? '买' : '卖'}`,
  },

  priceRange: {
    open: (price) => `开盘 ${price}`,
    weightedAverage: (price) => `加权均价 ${price}`,
  },

  detail: {
    window: '时间窗口',
    window24h: '24H',
    window3d: '3D',
    window30d: '30D',
    switchTicker: '切换合约',
    filterTickers: '搜索自选合约…',
    noMatchingTicker: '自选列表中没有匹配的合约',
    prevTicker: (symbol) => `上一个 · ${symbol} (←)`,
    nextTicker: (symbol) => `下一个 · ${symbol} (→)`,
    empty: '交易所没有该品种的历史数据',
    failed: '无法从交易所获取该品种的历史数据',
    price: '价格',
    priceNote: '柱状为币本位成交量',
    toggleSignals: (count) => `历史信号 (${count})`,
    toggleLevels: '结构位',
    levelHigh30d: '30D 高',
    levelLow30d: '30D 低',
    levelHigh7d: '7D 高',
    levelLow7d: '7D 低',
    levelHigh24h: '24H 高',
    levelLow24h: '24H 低',
    levelOpen: '开盘',
    takerFlow: '主动买卖净流与 CVD',
    takerFlowNote: '柱状为单根净主动买卖 · 折线为窗口累计 Delta',
    ratio: '多空比（散户 vs 大户）',
    ratioNote: '1 表示多空持平',
    ratioLegendCrowd: '散户账户比',
    ratioLegendTop: '大户持仓比',
    openInterest: (symbol) => `持仓量（以 ${symbol} 计）`,
    funding: '资金费率',
    fundingNote: (settlements) => `最近 ${settlements} 次结算，单位 ‱`,
  },

  orderBook: {
    title: '盘口深度',
    spread: (bps) => `点差 ${bps} bps`,
    coverage: (pct) => `±${pct}%`,
    precision: '盘口聚档精度',
    precisionAria: '选择盘口聚档精度',
    refresh: '刷新盘口深度',
    loading: '正在读取盘口深度…',
    failed: '无法从交易所获取盘口深度。',
    bidsSummary: (pct, usd) => `买盘 ${pct}%（${usd}）`,
    asksSummary: (pct, usd) => `（${usd}）${pct}% 卖盘`,
    bidWall: '买墙',
    askWall: '卖墙',
    wallTooltip: (orders, coinSize, multiple) =>
      `${orders} 笔挂单 · 约 ${coinSize} · 为单档中位数的 ${multiple}`,
    noWalls: '当前精度下挂单分布均匀，无明显单档大墙。',
    showLevels: '展开前 10 档',
    hideLevels: '收起档位',
    bidsHeader: '买盘（支撑）',
    asksHeader: '卖盘（压力）',
  },

  chart: {
    volume: '成交量',
    price: '价格',
    ratio: '散户账户比',
    topRatio: '大户持仓比',
    cvd: '累计 CVD',
    takerNet: '净主动流',
    takerBuyShare: '主动买占比',
    openInterest: '持仓量',
    funding: '资金费率',
    kline: 'K线',
    ratioTrend: '多空账户比',
    openInterestHist: '持仓量历史',
  },

  binance: {
    sortVolume: '成交额',
    sortChange: '涨幅',
    sortLosers: '跌幅',
    sortRatio: '多空比',
    filterLabel: '筛选',
    filterAll: '全部',
    filterAnomalous: '多空比异动',
    searchPlaceholder: '筛选品种…',
    breadthHint: (count) =>
      `Binance ${count} 个活跃 USDT 永续合约的涨跌分布与涨跌幅中位数`,
    openOkxDetail: '查看 OKX 详情',
    addToOkxWatchlist: '加入 OKX 自选',
    inOkxWatchlist: '已在 OKX 自选',
    openBinanceFutures: '打开 Binance 盘面',
    emptyFiltered: '当前筛选条件下没有匹配的 Binance 合约。',
    resetFilter: '重置筛选',
    ratio: '多空比',
    high24h: '24小时最高',
    low24h: '24小时最低',
    volumeBase: (symbol) => `成交量(${symbol})`,
    volumeQuote: '成交额(USDT)',
  },

  funding: {
    countdownMinutes: (minutes) => `${minutes}分`,
    countdownHours: (hours, minutes) => `${hours}时${minutes}分`,
  },

  signal: {
    sigmas: (sigmas) => `${sigmas}σ`,
    deviation: (sigmas, above) => `${above ? '高于' : '低于'}常态 ${sigmas}σ`,
    describeDeviation: (sigmas, above) =>
      `${above ? '高于' : '低于'}近期区间 ${sigmas}σ`,

    momentum: (move) => `5分钟 ${move}`,
    momentumDetail: (move, sigmas) => `5分钟 ${move} · ${sigmas}`,

    volatility: (range) => `振幅 ${range}`,
    volatilityDetail: (range, sigmas) => `K线振幅 ${range} · ${sigmas}`,

    compression: (share) => `盘整 ${share}×`,
    compressionDetail: (share, quieterThan) =>
      `近 2 小时振幅为常态的 ${share}×，窄于近 8 小时内 ${quieterThan}% 的时段`,

    breakoutHigh: '24小时新高',
    breakoutHighDetail: '正处于24小时最高价',
    breakoutLow: '24小时新低',
    breakoutLowDetail: '正处于24小时最低价',

    rangeBreak: (days, high) => `${days}日新${high ? '高' : '低'}`,
    rangeBreakDetail: (days, high) =>
      `已突破 ${days} 日${high ? '最高价' : '最低价'}`,

    upperWick: '上影线',
    upperWickDetail: (share) => `冲高回落，上影线占 ${share}%`,
    lowerWick: '下影线',
    lowerWickDetail: (share) => `低位承接，下影线占 ${share}%`,

    strength: (excess) => `${excess} 相对大盘`,
    strengthDetail: (excess, sigmas) => `相对大盘 ${excess} · ${sigmas}`,

    volume: (multiple) => `成交量 ${multiple}×`,
    volumeDetail: (multiple, sigmas) =>
      `成交量为常态的 ${multiple}× · ${sigmas}`,

    taker: (share, buying) => `${buying ? '买' : '卖'}盘 ${share}`,
    takerDetail: (share, buying, sigmas) =>
      `主动成交 ${share} 为${buying ? '买' : '卖'} · ${sigmas}`,

    liquidation: (share, longs) => `强平${longs ? '多' : '空'} ${share}`,
    liquidationDetail: (share, longs) =>
      `5 分钟内 ${share} 的持仓量被强平，以${longs ? '多头' : '空头'}为主`,

    openInterest: (change) => `持仓 ${change} 5分钟`,
    openInterestDetail: (change, sigmas) =>
      `持仓量 5分钟 ${change} · ${sigmas}`,

    ratio: (sigmas) => `多空比 ${sigmas}`,
    ratioDetail: (deviation) => `多空比${deviation}`,

    divergence: (sigmas, eliteLonger) =>
      `大户${eliteLonger ? '偏多' : '偏空'} ${sigmas}`,
    divergenceDetail: (sigmas, eliteLonger) =>
      `大户持仓较散户异常${eliteLonger ? '偏多' : '偏空'} · ${sigmas}`,

    funding: (sigmas) => `资金费率 ${sigmas}`,
    fundingDetail: (deviation) => `资金费率${deviation}`,

    fundingShift: (moved) => `资金费率 ${moved}`,
    fundingShiftDetail: (moved) => `资金费率自上次结算以来变动 ${moved}`,

    basis: (basis) => `${basis} 相对现货`,
    basisDetail: (basis, over) => `较现货${over ? '溢价' : '折价'} ${basis}`,

    spread: (spread) => `价差 ${spread}`,
    spreadDetail: (spread, multiple) =>
      `盘口价差 ${spread}，为该品种常态的 ${multiple}×`,
  },

  backdrop: {
    title: '中长线',
    rangeLabel: '30 日区间位置',
    pending: '正在读取近 30 日数据。',
    relativeLabel: '相对 BTC',
    relativeWindow30d: '30 日',
    relativeWindow7d: '7 日',

    relativeStrength: (signed) => `${signed} 相对板块`,
    relativeStrengthDetail: (size, ahead) =>
      `扣除 BTC 后，30 日收益${ahead ? '领先' : '落后'}板块其余品种 ${size}`,

    rangePositionHigh: '接近30日高点',
    rangePositionLow: '接近30日低点',
    rangePositionDetail: (percent, high) =>
      `处于30日区间的 ${percent}%，距${high ? '高点' : '低点'}不足一成`,

    dailyCoil: (share) => `3日盘整 ${share}×`,
    dailyCoilDetail: (share, quieterThan) =>
      `近 3 日振幅为常态的 ${share}×，窄于历史上 ${quieterThan}% 的三日时段`,

    volRegime: (ratio) => `波动 ${ratio}× 月度`,
    volRegimeDetail: (ratio, expanding) =>
      `近一周振幅为近一月的 ${ratio}×，波动正在${expanding ? '放大' : '收敛'}`,

    oiCrowded: '持仓接近百日高位',
    oiEmpty: '持仓接近百日低位',
    oiPercentileDetail: (percent, crowded) =>
      crowded
        ? `近 100 日里有 ${percent}% 的日子持仓量比现在低，未平仓的仓位堆得很厚`
        : `近 100 日里只有 ${percent}% 的日子持仓量比现在低，未平仓的仓位很薄`,

    fundingCarry: (signed) => `周成本 ${signed}`,
    fundingCarryDetail: (paid, annual, longsPaying) =>
      `近一周${longsPaying ? '多头' : '空头'}累计支付 ${paid}，年化 ${annual}`,
  },

  timeframe: {
    title: '多周期',
    agreement: (agreed, of, up) =>
      `${of} 个周期中 ${agreed} 个向${up ? '上' : '下'}`,
    split: (of) => `${of} 个周期方向不一`,
    loading: '正在读取各周期…',
    position: (percent) => `处于该周期区间的 ${percent}%`,
    rangeBroken: (high) => (high ? '已突破上沿' : '已跌破下沿'),

    coil: (share) => `盘整 ${share}×`,
    coilDetail: (share, quieterThan) =>
      `振幅为常态的 ${share}×，窄于身后 ${quieterThan}% 的时段`,
  },

  flow: {
    'longs-building': '新多推动上涨',
    'shorts-covering': '空头平仓，而非新多进场',
    'shorts-building': '新空推动下跌',
    'longs-closing': '多头平仓，而非新空进场',
  },

  squeeze: {
    'longs-building': '新多追高进场',
    'short-squeeze': '空头被挤出行情',
    'shorts-building': '新空压价',
    'long-liquidation': '多头在下跌中被清算',
  },

  headline: {
    'price+flow': '有资金跟随的行情',
    'price+positioning': '行情撞上拥挤的持仓',
    'flow+positioning': '资金与拥挤的持仓相悖',
    'price+flow+positioning': '行情、资金与持仓同时异动',
    positioning: '两项持仓指标同时偏离',
    shortSqueeze: '空头挤仓高潮（警惕回落）',
    longLiquidation: '多头强平高潮（警惕反抽）',
    squeezeCascade: '强平高潮（警惕反抽）',
    confirmedBreakout: '放量突破确认',
    absorptionReversal: '受阻吸收反转',
    trendThrust: '顺势资金推动',
    crowdedSqueeze: '行情撞上拥挤仓位',
    other: '多项指标偏离常态',
  },

  signalLab: {
    title: '信号有效性统计',
    subtitle: '对比实盘与回测的信号延续率、收益分布和 MFE / MAE。',
    timeRange: '样本范围',
    horizon: '触发后评估周期',
    filters: '筛选',
    version: '统计口径',
    allVersions: '合并查看',
    windowed: '新版 · 窗口内',
    legacy: '历史 / 未标记',
    tier: '信号级别',
    event: '市场联动',
    direction: '方向',
    compareModels: '候选与模型对照',
    manageData: '数据管理',
    backtestHelp: '如何生成回测文件？',
    showAll: '查看全部样本',
    windowAll: '全部',
    window24h: '24H',
    window7d: '7D',
    window30d: '30D',
    sourceAll: '全部来源',
    sourceLive: '实盘',
    sourceBacktest: '回测',
    tierAll: '全部级别',
    tierHigh: '重点',
    tierStandard: '常规',
    macroAll: '全部事件',
    macroExclude: '排除联动',
    macroOnly: '仅联动',
    dirAll: '多空',
    dirUp: '偏多 ↑',
    dirDown: '偏空 ↓',
    symbolPlaceholder: '筛选品种…',
    resetFilters: '重置筛选',
    drilldownActive: (dimension, value) => `${dimension}：${value}`,
    backfill: '补全 K 线结果',
    backfilling: '补全中…',
    importJson: '导入回测 JSON',
    exportScope: (count) => `导出当前结果 · ${count} 条`,
    exportCsv: '导出 CSV',
    exportJson: '导出 JSON',
    clear: '清空',
    clearDialogTitle: '确认清空信号样本库？',
    clearDialogBody: (count, scope) =>
      `将永久删除 ${count} 条样本（${scope}）。清空只按来源执行，包含当前时间、品种等筛选条件之外的记录。此操作无法撤销。`,
    clearConfirm: '确认删除',
    clearCancel: '取消',
    backfillDone: (updated) =>
      updated > 0
        ? `已通过 1m 历史 K 线和可用报价补全 ${updated} 条样本的后续表现。`
        : '所有已到期样本均已是最新状态。',
    importDone: (count) => `已导入 ${count} 条样本到统计库。`,
    importFailed: '无法解析该 JSON 文件中的样本数据。',
    emptyTitle: '暂无已记录的信号样本',
    emptyBody:
      'OKX 看板触发异动后会自动记录样本，分别在 5 分钟、15 分钟、1 小时和 4 小时后评估表现。也可以导入已有的回测数据。',
    filteredEmptyTitle: '当前筛选条件下无匹配样本',
    filteredEmptyBody: (total) =>
      `样本库共有 ${total} 条记录，但当前筛选或下钻条件未命中任何样本。`,
    kpiSamples: '样本总数',
    kpiEvaluated: (evaluated, perDay) => [
      `已评估 ${evaluated} 条`,
      `${perDay}/日`,
    ],
    kpiContinuation: '方向延续率',
    kpiDirectionalDetail: (avg, med) => [`均幅 ${avg}`, `中位 ${med}`],
    kpiExcursion: 'MFE / MAE 偏移比',
    kpiExcursionDetail: (mfe, mae) => [`有利 ${mfe}`, `不利 ${mae}`],
    kpiTierCompare: '重点 vs 常规分级',
    kpiTierLine: (label, cont, avg, count) => [
      `${label}：${cont}`,
      `${avg}（${count} 条）`,
    ],
    chartRegimeTitle: '各剧本方向延续率（%）',
    chartDistTitle: '方向收益分布',
    chartTrendTitle: '每日触发数与延续率趋势（UTC）',
    chartTriggers: '触发数',
    chartSamples: '样本数',
    chartNoData: '当前筛选下暂无已评估的方向性样本。',
    chartSamplesCount: (count) => `n=${count}`,
    tabRegime: '按剧本',
    tabKind: '按单信号',
    tabBackdrop: '按底图共振',
    tabSession: '按交易时段',
    tabSymbol: '按品种',
    drilldownHint: '点击任意行可下钻联动',
    colGroup: '分组',
    colTotal: '触发数',
    colEval: '已评估',
    colCont: '延续率',
    colAvgDir: '平均方向收益',
    colMedDir: '中位收益',
    colMfe: '平均 MFE',
    colMae: '平均 MAE',
    colRatio: 'MFE/MAE',
    recentTitle: '最近样本明细',
    colTime: '时间',
    colSymbol: '品种',
    colSource: '来源',
    colRegime: '剧本与触发信号',
    colEntry: '触发价',
    colM5: '5分钟',
    colM15: '15分钟',
    colH1: '1小时',
    colH4: '4小时',
    badgeLive: '实盘',
    badgeBacktest: '回测',
    dirUpShort: '多',
    dirDownShort: '空',
    dirNeutralShort: '中',
    tooltipDirRet: '顺向收益',
    tooltipRawRet: '原始涨跌',
    loadMore: (remaining) => `加载更多（剩余 ${remaining} 条）`,
    expandRow: '展开或收起触发明细',
    reasonsLabel: '触发依据',
    contextLabel: '中长线底图共振',
    noDetails: '该样本未记录细粒度触发依据。',
    openChart: '查看 OKX 详情',
    sessionAsia: '亚盘 (00–08 UTC)',
    sessionEurope: '欧盘 (08–16 UTC)',
    sessionUs: '美盘 (16–24 UTC)',
    backdropNone: '无底图共振',
    regimeOther: '其他组合',
    regimes: {
      'squeeze-cascade': '强平挤仓/踩踏',
      'confirmed-breakout': '放量突破确认',
      'absorption-reversal': '受阻吸收反转',
      'trend-thrust': '顺势资金推动',
      'crowded-squeeze': '拥挤仓位行情',
      other: '其他组合',
    },
    kinds: {
      momentum: '5m 动量',
      volatility: 'K线振幅',
      compression: '窄幅盘整',
      breakout: '24H 极值突破',
      'range-break': '多日区间突破',
      rejection: '长影线受阻',
      strength: '相对大盘异动',
      volume: '放量异动',
      taker: '主动买卖失衡',
      'open-interest': '持仓量异动',
      liquidation: '强平清算',
      ratio: '多空比极值',
      divergence: '大户散户背离',
      funding: '资金费率极值',
      'funding-shift': '资金费率突变',
      basis: '期现基差',
      spread: '盘口价差放大',
    },
    backdrops: {
      'daily-coil': '3日盘整蓄势',
      'range-position': '30日区间极位',
      'vol-regime': '周/月波动切换',
      'oi-percentile': '百日持仓分位',
      'funding-carry': '周费率成本',
      'relative-strength': '30日相对板块',
      none: '无底图共振',
    },
  },
}
