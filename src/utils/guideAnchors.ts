export interface GuideAnchor {
  id: string
  path: string
  hash: string
  en: string
  zh: string
  keywords: string
}

/**
 * Lightweight deep-link index for the Command Palette so searching an
 * indicator, theory, or pre-trade tool jumps directly to its `#hash` section
 * without eagerly bundling the full guide copy chunks.
 */
export const GUIDE_ANCHORS: readonly GuideAnchor[] = [
  {
    id: 'discipline:sizer',
    path: '/discipline',
    hash: 'sizer',
    en: 'Position Sizer (R-Multiple Calculator)',
    zh: '仓位计算器（止损反推 & R 倍数）',
    keywords:
      'sizer position risk leverage stop r-multiple 仓位 计算器 止损 杠杆 风险',
  },
  {
    id: 'discipline:pre-trade',
    path: '/discipline',
    hash: 'pre-trade',
    en: 'Pre-Trade Checklist',
    zh: '开仓前检查清单',
    keywords: 'checklist pre-trade discipline 开仓 检查 清单 纪律',
  },
  {
    id: 'discipline:recipes',
    path: '/discipline',
    hash: 'recipes',
    en: 'Trading Recipes & Setups',
    zh: '可执行交易配方',
    keywords: 'recipes setups entry trigger 配方 进场 策略',
  },
  {
    id: 'indicators:ma',
    path: '/indicators',
    hash: 'ma',
    en: 'MA / EMA (Moving Averages)',
    zh: '均线（MA / EMA）',
    keywords: 'ma ema sma moving average 均线 趋势',
  },
  {
    id: 'indicators:macd',
    path: '/indicators',
    hash: 'macd',
    en: 'MACD',
    zh: 'MACD（指数平滑异同移动平均线）',
    keywords: 'macd dif dea histogram momentum 动量 金叉 死叉',
  },
  {
    id: 'indicators:adx',
    path: '/indicators',
    hash: 'adx',
    en: 'ADX / DMI',
    zh: 'ADX / DMI（趋势强度）',
    keywords: 'adx dmi trend strength 趋势 强度',
  },
  {
    id: 'indicators:rsi',
    path: '/indicators',
    hash: 'rsi',
    en: 'RSI (Relative Strength Index)',
    zh: 'RSI（相对强弱指标）',
    keywords: 'rsi overbought oversold momentum 超买 超卖 背离',
  },
  {
    id: 'indicators:stochastic',
    path: '/indicators',
    hash: 'stochastic',
    en: 'Stochastic / KDJ',
    zh: 'KDJ / 随机指标',
    keywords: 'stochastic kdj oscillator 随机 指标 超买 超卖',
  },
  {
    id: 'indicators:bollinger',
    path: '/indicators',
    hash: 'bollinger',
    en: 'Bollinger Bands',
    zh: '布林带（Bollinger Bands）',
    keywords: 'bollinger boll squeeze band volatility 布林带 收口 突破',
  },
  {
    id: 'indicators:atr',
    path: '/indicators',
    hash: 'atr',
    en: 'ATR (Average True Range)',
    zh: 'ATR（真实波幅 / 止损刻度）',
    keywords: 'atr volatility stop distance 波动率 止损',
  },
  {
    id: 'indicators:volume',
    path: '/indicators',
    hash: 'volume',
    en: 'Volume & OBV',
    zh: '成交量与 OBV',
    keywords: 'volume obv flow 成交量 放量 缩量',
  },
  {
    id: 'indicators:vwap',
    path: '/indicators',
    hash: 'vwap',
    en: 'VWAP',
    zh: 'VWAP（成交量加权均价）',
    keywords: 'vwap anchor institutional 成交量 加权 均价',
  },
  {
    id: 'indicators:volume-profile',
    path: '/indicators',
    hash: 'volume-profile',
    en: 'Volume Profile (VPVR / POC / LVN)',
    zh: '成交量分布（VPVR / POC / 真空带）',
    keywords:
      'volume profile vpvr frvp poc vah val hvn lvn 成交量分布 筹码 真空带 控制点',
  },
  {
    id: 'indicators:cvd',
    path: '/indicators',
    hash: 'cvd',
    en: 'CVD (Cumulative Volume Delta)',
    zh: 'CVD（累计主动买卖差 / 订单流）',
    keywords:
      'cvd delta taker buy sell absorption orderflow 主动买卖 累计差 吸收 订单流',
  },
  {
    id: 'indicators:fibonacci',
    path: '/indicators',
    hash: 'fibonacci',
    en: 'Fibonacci Retracement',
    zh: '斐波那契回撤',
    keywords: 'fibonacci fib 0.618 retracement 斐波那契 回撤',
  },
  {
    id: 'indicators:divergence',
    path: '/indicators',
    hash: 'divergence',
    en: 'Divergence Guide',
    zh: '背离判定专题',
    keywords: 'divergence bullish bearish hidden 背离 顶背离 底背离',
  },
  {
    id: 'indicators:misreads',
    path: '/indicators',
    hash: 'misreads',
    en: 'Common Indicator Misreads',
    zh: '常见指标误读对照',
    keywords: 'misreads traps mistakes 误读 陷阱 常见错误',
  },
  {
    id: 'theories:dow',
    path: '/theories',
    hash: 'dow',
    en: 'Dow Theory',
    zh: '道氏理论',
    keywords: 'dow theory trend structure 道氏 理论 趋势',
  },
  {
    id: 'theories:volume-price',
    path: '/theories',
    hash: 'volume-price',
    en: 'Volume-Price Analysis',
    zh: '量价分析',
    keywords: 'volume price vsa effort result 量价 分析 量价关系',
  },
  {
    id: 'theories:elliott',
    path: '/theories',
    hash: 'elliott',
    en: 'Elliott Wave Theory',
    zh: '艾略特波浪理论',
    keywords: 'elliott wave impulse corrective 波浪 理论',
  },
  {
    id: 'theories:wyckoff',
    path: '/theories',
    hash: 'wyckoff',
    en: 'Wyckoff Method',
    zh: '威科夫理论（吸筹 / 派发）',
    keywords:
      'wyckoff accumulation distribution spring upthrust 威科夫 吸筹 派发 弹簧',
  },
  {
    id: 'theories:structure',
    path: '/theories',
    hash: 'structure',
    en: 'Market Structure (BOS / CHoCH)',
    zh: '市场结构（BOS / CHoCH / 流动性）',
    keywords: 'market structure bos choch smc liquidity 市场结构 流动性 扫损',
  },
  {
    id: 'theories:candlestick',
    path: '/theories',
    hash: 'candlestick',
    en: 'Candlestick & Price Action',
    zh: 'K 线形态与价格行为',
    keywords: 'candlestick price action pinbar engulfing k线 形态 价格行为',
  },
  {
    id: 'theories:orderflow',
    path: '/theories',
    hash: 'orderflow',
    en: 'Liquidity & Order Flow (Sweeps / Absorption / FVG)',
    zh: '流动性与订单流（扫损 / 吸收 / 失衡）',
    keywords:
      'liquidity orderflow sweep stop pool absorption fvg imbalance 流动性 订单流 扫损 吸收 失衡',
  },
]
