import type { PricePoint, SupplierRecord } from '../types'

/**
 * Transparent statistical baselines derived strictly from the real historical
 * World Bank monthly price series. Clearly labeled in the UI as a statistical
 * fallback — NEVER presented as trained LSTM or XGBoost ML outputs.
 */
export interface StatisticalForecastPoint {
  period: string
  actual?: number
  ma3?: number
  ema6?: number
  forecast?: number
  lower95?: number
  upper95?: number
}

export function computeHistoricalBaselines(series: PricePoint[], horizon = 1) {
  const n = series.length
  if (n < 12) {
    return {
      points: [] as StatisticalForecastPoint[],
      nextMa3: 0,
      nextEma6: 0,
      ma3Mae: 0,
      ma3Rmse: 0,
      ma3Mape: 0,
      ema6Mae: 0,
      ema6Rmse: 0,
      ema6Mape: 0,
      monthlyVolatilityPct: 0,
      momChangePct: 0,
    }
  }

  const prices = series.map((p) => p.price)
  const alpha = 2 / (6 + 1)
  let ema = prices[0]
  const emaVals: number[] = [ema]
  for (let i = 1; i < n; i++) {
    ema = alpha * prices[i] + (1 - alpha) * ema
    emaVals.push(ema)
  }

  // Compute one-step-ahead chronological backtest errors over last 12 months
  const testStart = n - 12
  let ma3Abs = 0, ma3Sq = 0, ma3Ape = 0
  let emaAbs = 0, emaSq = 0, emaApe = 0
  for (let i = testStart; i < n; i++) {
    const ma3Prev = (prices[i - 1] + prices[i - 2] + prices[i - 3]) / 3
    const emaPrev = emaVals[i - 1]
    const errM = prices[i] - ma3Prev
    const errE = prices[i] - emaPrev
    ma3Abs += Math.abs(errM)
    ma3Sq += errM * errM
    ma3Ape += Math.abs(errM / (prices[i] || 1))
    emaAbs += Math.abs(errE)
    emaSq += errE * errE
    emaApe += Math.abs(errE / (prices[i] || 1))
  }

  // Monthly log/simple return volatility over last 24 months
  const returns: number[] = []
  for (let i = Math.max(1, n - 24); i < n; i++) {
    returns.push((prices[i] - prices[i - 1]) / (prices[i - 1] || 1))
  }
  const meanRet = returns.reduce((a, b) => a + b, 0) / returns.length
  const varRet = returns.reduce((a, b) => a + (b - meanRet) ** 2, 0) / returns.length
  const stdRet = Math.sqrt(varRet)

  const recent = series.slice(-24)
  const points: StatisticalForecastPoint[] = recent.map((p, idx) => {
    const globalIdx = n - 24 + idx
    const ma3 =
      globalIdx >= 3
        ? (prices[globalIdx - 1] + prices[globalIdx - 2] + prices[globalIdx - 3]) / 3
        : undefined
    const ema6 = globalIdx >= 1 ? emaVals[globalIdx - 1] : undefined
    return {
      period: p.period,
      actual: p.price,
      ma3: ma3 !== undefined ? Number(ma3.toFixed(3)) : undefined,
      ema6: ema6 !== undefined ? Number(ema6.toFixed(3)) : undefined,
    }
  })

  // Generate horizon projections using last EMA-6 + drift-free random-walk band
  const lastPeriod = series[n - 1].period
  const [yrStr, mStr] = lastPeriod.split('M')
  let yr = parseInt(yrStr, 10)
  let mo = parseInt(mStr, 10)

  const lastMa3 = (prices[n - 1] + prices[n - 2] + prices[n - 3]) / 3
  const lastEma6 = emaVals[n - 1]
  let rolling = lastEma6

  for (let h = 1; h <= horizon; h++) {
    mo += 1
    if (mo > 12) {
      mo = 1
      yr += 1
    }
    const label = `${yr}M${String(mo).padStart(2, '0')}`
    const band = 1.96 * stdRet * Math.sqrt(h) * rolling
    points.push({
      period: label,
      forecast: Number(rolling.toFixed(3)),
      lower95: Number(Math.max(0, rolling - band).toFixed(3)),
      upper95: Number((rolling + band).toFixed(3)),
    })
    rolling = rolling * (1 + meanRet * 0.25)
  }

  const momChangePct =
    n >= 2 ? ((prices[n - 1] - prices[n - 2]) / (prices[n - 2] || 1)) * 100 : 0

  return {
    points,
    nextMa3: Number(lastMa3.toFixed(3)),
    nextEma6: Number(lastEma6.toFixed(3)),
    ma3Mae: Number((ma3Abs / 12).toFixed(3)),
    ma3Rmse: Number(Math.sqrt(ma3Sq / 12).toFixed(3)),
    ma3Mape: Number(((ma3Ape / 12) * 100).toFixed(2)),
    ema6Mae: Number((emaAbs / 12).toFixed(3)),
    ema6Rmse: Number(Math.sqrt(emaSq / 12).toFixed(3)),
    ema6Mape: Number(((emaApe / 12) * 100).toFixed(2)),
    monthlyVolatilityPct: Number((stdRet * 100).toFixed(2)),
    momChangePct: Number(momChangePct.toFixed(2)),
  }
}

export interface SupplierWeights {
  price: number
  delivery: number
  risk: number
  reliability: number
}

export interface ScoredSupplier {
  supplier: SupplierRecord
  priceScore: number
  deliveryScore: number
  riskScore: number
  reliabilityScore: number
  compositeScore: number
  estimatedCost: number
}

/**
 * Multi-criteria normalized supplier scoring (0–100, higher is better).
 * Deterministic decision-rule formula — transparent and configurable.
 */
export function rankSuppliers(
  suppliers: SupplierRecord[],
  weights: SupplierWeights,
  quantity = 1000
): ScoredSupplier[] {
  if (!suppliers.length) return []
  const wSum = weights.price + weights.delivery + weights.risk + weights.reliability || 1
  const wp = weights.price / wSum
  const wd = weights.delivery / wSum
  const wr = weights.risk / wSum
  const wl = weights.reliability / wSum

  const prices = suppliers.map((s) => s.avg_unit_price).filter((p) => p > 0)
  const minP = Math.min(...prices)
  const maxP = Math.max(...prices)
  const spanP = maxP - minP || 1

  return suppliers
    .map((s) => {
      const priceScore =
        s.avg_unit_price > 0 ? (1 - (s.avg_unit_price - minP) / spanP) * 100 : 50
      const deliveryScore = Math.max(0, Math.min(100, s.on_time_rate_pct))
      const riskScore = Math.max(0, Math.min(100, 100 - s.heuristic_risk_score))
      const reliabilityScore = Math.max(
        0,
        Math.min(100, 100 - Math.min(100, Math.max(0, s.avg_delay_days * 6)))
      )
      const compositeScore =
        wp * priceScore + wd * deliveryScore + wr * riskScore + wl * reliabilityScore
      return {
        supplier: s,
        priceScore: Number(priceScore.toFixed(1)),
        deliveryScore: Number(deliveryScore.toFixed(1)),
        riskScore: Number(riskScore.toFixed(1)),
        reliabilityScore: Number(reliabilityScore.toFixed(1)),
        compositeScore: Number(compositeScore.toFixed(1)),
        estimatedCost: Number((s.avg_unit_price * quantity).toFixed(2)),
      }
    })
    .sort((a, b) => b.compositeScore - a.compositeScore)
}

/** Deterministic seeded PRNG for reproducible Monte Carlo runs in the browser. */
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface MonteCarloResult {
  runs: number
  expectedCost: number
  minCost: number
  maxCost: number
  p5Cost: number
  p95Cost: number
  overrunProbabilityPct: number
  histogram: { bucket: string; count: number; overBudget: boolean }[]
  optimisticCost: number
  worstCaseCost: number
}

export function runMonteCarloSimulation(params: {
  baseUnitPrice: number
  quantity: number
  budgetLimit: number
  priceShockPct: number
  volatilityPct: number
  disruptionProbPct: number
  backupPremiumPct: number
  runs?: number
  seed?: number
}): MonteCarloResult {
  const runs = params.runs ?? 1000
  const rand = mulberry32(params.seed ?? 42)
  const costs: number[] = []
  const meanShock = params.priceShockPct / 100
  const sigma = Math.max(0.01, params.volatilityPct / 100)
  const disruptP = params.disruptionProbPct / 100
  const backupPrem = params.backupPremiumPct / 100

  let overruns = 0
  for (let i = 0; i < runs; i++) {
    // Box-Muller normal sample
    const u1 = Math.max(1e-6, rand())
    const u2 = rand()
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)
    const priceFactor = Math.max(0.5, 1 + meanShock + sigma * z)
    const disrupted = rand() < disruptP
    const supplierFactor = disrupted ? 1 + backupPrem : 1
    const cost = params.baseUnitPrice * params.quantity * priceFactor * supplierFactor
    costs.push(cost)
    if (cost > params.budgetLimit) overruns += 1
  }

  costs.sort((a, b) => a - b)
  const minCost = costs[0]
  const maxCost = costs[costs.length - 1]
  const expectedCost = costs.reduce((a, b) => a + b, 0) / runs
  const p5Cost = costs[Math.floor(runs * 0.05)]
  const p95Cost = costs[Math.floor(runs * 0.95)]

  const bucketCount = 12
  const span = maxCost - minCost || 1
  const step = span / bucketCount
  const bins = Array.from({ length: bucketCount }, (_, idx) => {
    const lo = minCost + idx * step
    const hi = lo + step
    return {
      bucket: `$${Math.round(lo / 1000)}k`,
      mid: (lo + hi) / 2,
      count: 0,
      overBudget: (lo + hi) / 2 > params.budgetLimit,
    }
  })

  for (const c of costs) {
    const idx = Math.min(bucketCount - 1, Math.floor((c - minCost) / step))
    bins[idx].count += 1
  }

  return {
    runs,
    expectedCost: Number(expectedCost.toFixed(2)),
    minCost: Number(minCost.toFixed(2)),
    maxCost: Number(maxCost.toFixed(2)),
    p5Cost: Number(p5Cost.toFixed(2)),
    p95Cost: Number(p95Cost.toFixed(2)),
    overrunProbabilityPct: Number(((overruns / runs) * 100).toFixed(1)),
    histogram: bins.map(({ bucket, count, overBudget }) => ({ bucket, count, overBudget })),
    optimisticCost: Number(
      (params.baseUnitPrice * params.quantity * Math.max(0.7, 1 + meanShock - sigma)).toFixed(2)
    ),
    worstCaseCost: Number(
      (
        params.baseUnitPrice *
        params.quantity *
        (1 + meanShock + 1.65 * sigma) *
        (1 + backupPrem)
      ).toFixed(2)
    ),
  }
}
