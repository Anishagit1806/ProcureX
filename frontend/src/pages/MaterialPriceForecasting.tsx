import { useEffect, useMemo, useState } from 'react'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Activity, Calendar, Cpu, Database } from 'lucide-react'
import { Badge } from '../components/Badge'
import { DataNotice } from '../components/DataNotice'
import { KpiCard } from '../components/KpiCard'
import { realData } from '../services/dataStore'
import { fetchCommodityForecast } from '../services/api'
import { computeHistoricalBaselines } from '../utils/analytics'
import { formatNumber, formatPeriodLabel } from '../utils/format'
import type { CommodityForecastResult, CommodityKey } from '../types'

const COMMODITIES: { key: CommodityKey; label: string; note?: string }[] = [
  { key: 'Aluminum', label: 'Aluminum' },
  { key: 'Copper', label: 'Copper' },
  { key: 'Steel', label: 'Steel (Iron Ore Proxy)', note: 'World Bank Pink Sheet has no direct finished-steel column; this model forecasts the Iron ore, cfr spot feedstock proxy.' },
  { key: 'Rubber', label: 'Rubber (TSR20)' },
]

export function MaterialPriceForecasting({ backendOnline }: { backendOnline: boolean }) {
  const [selected, setSelected] = useState<CommodityKey>('Aluminum')
  const [horizon, setHorizon] = useState<number>(3)
  const [mlResult, setMlResult] = useState<CommodityForecastResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const meta = realData.commodities.meta.columns[selected]
  const rawSeries = realData.commodities.series[selected]
  const baseline = useMemo(() => computeHistoricalBaselines(rawSeries, horizon), [rawSeries, horizon])

  useEffect(() => {
    let active = true
    if (!backendOnline) {
      setMlResult(null)
      setError('FastAPI is offline. Start the backend to receive trained XGBoost forecasts.')
      return
    }

    setLoading(true)
    setError(null)
    fetchCommodityForecast(selected, horizon)
      .then((result) => {
        if (active) setMlResult(result)
      })
      .catch((err: unknown) => {
        if (!active) return
        setMlResult(null)
        const message = err instanceof Error ? err.message : 'Unknown API error'
        setError(`Trained XGBoost forecast could not be loaded: ${message}`)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => { active = false }
  }, [selected, horizon, backendOnline])

  const latest = rawSeries[rawSeries.length - 1]
  const activeMeta = COMMODITIES.find((c) => c.key === selected)

  const chartData = useMemo(() => {
    const byPeriod = new Map<string, Record<string, number | string | undefined>>()
    baseline.points.forEach((point) => {
      byPeriod.set(point.period, { ...point, label: formatPeriodLabel(point.period) })
    })
    mlResult?.forecasts.forEach((point) => {
      const existing = byPeriod.get(point.period) ?? { period: point.period, label: formatPeriodLabel(point.period) }
      existing.xgbForecast = point.price
      byPeriod.set(point.period, existing)
    })
    return [...byPeriod.values()]
  }, [baseline.points, mlResult])

  const nextXgb = mlResult?.forecasts[0]?.price

  return (
    <div className="space-y-6">

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {COMMODITIES.map((c) => (
            <button
              key={c.key}
              onClick={() => setSelected(c.key)}
              className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
                selected === c.key
                  ? 'bg-[#0f2744] text-white border-[#0f2744]'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-sm">
          <span className="text-slate-600 font-medium">Forecast Horizon:</span>
          {[1, 3, 6].map((h) => (
            <button
              key={h}
              onClick={() => setHorizon(h)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                horizon === h
                  ? 'bg-teal-600 text-white border-teal-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {h}M
            </button>
          ))}
        </div>
      </div>

      {activeMeta?.note && (
        <DataNotice variant="info" title="Material Proxy Notice">{activeMeta.note}</DataNotice>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="Latest Observed Price"
          value={`$${formatNumber(latest?.price ?? 0, 2)}`}
          subtitle={`${meta.unit} · ${latest?.period ?? 'N/A'}`}
          icon={<Calendar className="w-5 h-5" />}
          accent="navy"
        />
        <KpiCard
          title="XGBoost Next-Month Prediction"
          value={nextXgb === undefined ? (loading ? 'Loading…' : 'Unavailable') : `$${formatNumber(nextXgb, 2)}`}
          subtitle={mlResult ? `${mlResult.unit} · trained ML output` : 'Waiting for backend model'}
          icon={<Cpu className="w-5 h-5" />}
          accent="teal"
          badge={<Badge variant={mlResult ? 'high' : 'slate'}>{mlResult ? 'TRAINED ML' : 'NOT CONNECTED'}</Badge>}
        />
        <KpiCard
          title="XGBoost Holdout MAPE"
          value={mlResult ? `${mlResult.evaluation.mape.toFixed(2)}%` : '—'}
          subtitle={mlResult ? `MAE ${formatNumber(mlResult.evaluation.mae, 2)} · RMSE ${formatNumber(mlResult.evaluation.rmse, 2)}` : 'Model evaluation metrics'}
          icon={<Activity className="w-5 h-5" />}
          accent="teal"
        />
        <KpiCard
          title="24M Historical Volatility"
          value={`${baseline.monthlyVolatilityPct}%`}
          subtitle={`${meta.total_obs} monthly observations in source`}
          icon={<Database className="w-5 h-5" />}
          accent="amber"
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-base font-semibold text-[#0f2744]">
              {activeMeta?.label} — Historical Prices and Trained XGBoost Forecast
            </h3>
            <p className="text-xs text-slate-500">
              World Bank Pink Sheet · Last observation: {meta.last_period}
            </p>
          </div>
          <Badge variant={mlResult ? 'high' : 'slate'}>{mlResult ? 'XGBOOST MODEL OUTPUT' : 'MODEL OUTPUT UNAVAILABLE'}</Badge>
        </div>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 16, left: 6, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} domain={['auto', 'auto']} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Area type="monotone" dataKey="upper95" name="Baseline Upper Band" stroke="none" fill="#0d9488" fillOpacity={0.10} />
              <Area type="monotone" dataKey="lower95" name="Baseline Lower Band" stroke="none" fill="#ffffff" fillOpacity={1} />
              <Line type="monotone" dataKey="actual" name="Actual Price" stroke="#0f2744" strokeWidth={2.5} dot={{ r: 2 }} />
              <Line type="monotone" dataKey="ma3" name="MA-3 Baseline" stroke="#94a3b8" strokeWidth={1.4} strokeDasharray="4 4" dot={false} />
              <Line type="monotone" dataKey="ema6" name="EMA-6 Baseline" stroke="#64748b" strokeWidth={1.4} strokeDasharray="3 3" dot={false} />
              <Line type="monotone" dataKey="xgbForecast" name="Trained XGBoost Forecast" stroke="#0d9488" strokeWidth={3} dot={{ r: 5 }} connectNulls />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        {loading && <p className="mt-3 text-sm text-teal-700">Generating trained model prediction…</p>}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-[#0f2744]">Forecast Output — {selected}</h3>
          <p className="text-xs text-slate-500">Predictions returned directly by the FastAPI XGBoost model.</p>
        </div>
        {mlResult ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3 text-left">Forecast Period</th>
                  <th className="px-5 py-3 text-right">Predicted Price ({mlResult.unit})</th>
                  <th className="px-5 py-3 text-right">Change vs Latest</th>
                  <th className="px-5 py-3 text-right">Model</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {mlResult.forecasts.map((point) => {
                  const change = ((point.price - mlResult.latest_observed_price) / mlResult.latest_observed_price) * 100
                  return (
                    <tr key={point.period}>
                      <td className="px-5 py-3 font-medium">{formatPeriodLabel(point.period)}</td>
                      <td className="px-5 py-3 text-right font-mono font-semibold">${formatNumber(point.price, 2)}</td>
                      <td className={`px-5 py-3 text-right font-mono ${change >= 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                        {change >= 0 ? '+' : ''}{change.toFixed(2)}%
                      </td>
                      <td className="px-5 py-3 text-right">XGBoost</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-6 text-sm text-slate-500">
            {loading ? 'Waiting for model prediction…' : 'No trained model result received. Check that the backend is running and the commodity model artifacts are present.'}
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="font-semibold text-[#0f2744] mb-2">Model Validation</h3>
        {mlResult ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div><p className="text-slate-500">Model</p><strong>{mlResult.model}</strong></div>
            <div><p className="text-slate-500">Training rows</p><strong>{mlResult.evaluation.train_rows.toLocaleString()}</strong></div>
            <div><p className="text-slate-500">Holdout rows</p><strong>{mlResult.evaluation.holdout_rows.toLocaleString()}</strong></div>
            <div><p className="text-slate-500">MAPE</p><strong>{mlResult.evaluation.mape.toFixed(2)}%</strong></div>
          </div>
        ) : (
          <p className="text-sm text-slate-500">Model validation metrics will appear after the backend responds.</p>
        )}
        <p className="text-xs text-slate-500 mt-3">
          Historical evaluation uses a chronological 85%/15% split. The deployed model is refitted using all available observations through {meta.last_period}. Steel is represented by the World Bank iron-ore feedstock proxy, not finished-steel prices.
        </p>
      </div>
    </div>
  )
}
