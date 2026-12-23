import { useMemo, useState } from 'react'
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
import { Calendar, Cpu, Database, TrendingUp } from 'lucide-react'
import { Badge } from '../components/Badge'
import { DataNotice } from '../components/DataNotice'
import { KpiCard } from '../components/KpiCard'
import { realData } from '../services/dataStore'
import { computeHistoricalBaselines } from '../utils/analytics'
import { formatNumber, formatPeriodLabel } from '../utils/format'
import type { CommodityKey } from '../types'

const COMMODITIES: { key: CommodityKey; label: string; note?: string }[] = [
  { key: 'Aluminum', label: 'Aluminum' },
  { key: 'Copper', label: 'Copper' },
  { key: 'Steel', label: 'Steel (Iron Ore Proxy)', note: 'World Bank Pink Sheet has no direct steel column; uses Iron ore, cfr spot.' },
  { key: 'Rubber', label: 'Rubber (TSR20)' },
]

export function MaterialPriceForecasting({ backendOnline }: { backendOnline: boolean }) {
  const [selected, setSelected] = useState<CommodityKey>('Aluminum')
  const [horizon, setHorizon] = useState<number>(3)

  const meta = realData.commodities.meta.columns[selected]
  const rawSeries = realData.commodities.series[selected]
  const baseline = useMemo(() => computeHistoricalBaselines(rawSeries, horizon), [rawSeries, horizon])

  const chartData = useMemo(
    () =>
      baseline.points.map((p) => ({
        ...p,
        label: formatPeriodLabel(p.period),
      })),
    [baseline]
  )

  const latest = rawSeries[rawSeries.length - 1]
  const activeMeta = COMMODITIES.find((c) => c.key === selected)

  return (
    <div className="space-y-6">
      <DataNotice variant={backendOnline ? 'real' : 'warning'} title="Forecasting Transparency">
        {backendOnline
          ? 'Connected to FastAPI. Showing real World Bank historical series alongside statistical baselines until trained LSTM/XGBoost endpoints are deployed in Stage 4.'
          : 'Backend ML models (TensorFlow LSTM & XGBoost) are NOT trained/running yet. The projections below are transparent 3-month Moving Average (MA-3) and 6-month Exponential Moving Average (EMA-6) statistical baselines calculated strictly on your real World Bank historical data — never fabricated ML outputs.'}
      </DataNotice>

      {/* Controls */}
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
        <DataNotice variant="info" title="Material Proxy Notice">
          {activeMeta.note}
        </DataNotice>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="Latest Observation"
          value={`$${formatNumber(latest?.price ?? 0, 2)}`}
          subtitle={`${meta.unit} · ${latest?.period ?? 'N/A'}`}
          icon={<Calendar className="w-5 h-5" />}
          accent="navy"
          badge={<Badge variant={baseline.momChangePct >= 0 ? 'high' : 'low'}>{baseline.momChangePct >= 0 ? '+' : ''}{baseline.momChangePct}% MoM</Badge>}
        />
        <KpiCard
          title="Next-Month MA-3 Baseline"
          value={`$${formatNumber(baseline.nextMa3, 2)}`}
          subtitle={`MAE: ${baseline.ma3Mae} · MAPE: ${baseline.ma3Mape}%`}
          icon={<TrendingUp className="w-5 h-5" />}
          accent="teal"
          badge={<Badge variant="demo">STATISTICAL</Badge>}
        />
        <KpiCard
          title="Next-Month EMA-6 Baseline"
          value={`$${formatNumber(baseline.nextEma6, 2)}`}
          subtitle={`MAE: ${baseline.ema6Mae} · MAPE: ${baseline.ema6Mape}%`}
          icon={<Cpu className="w-5 h-5" />}
          accent="teal"
          badge={<Badge variant="demo">STATISTICAL</Badge>}
        />
        <KpiCard
          title="24M Monthly Volatility"
          value={`${baseline.monthlyVolatilityPct}%`}
          subtitle={`${meta.total_obs} monthly observations total`}
          icon={<Database className="w-5 h-5" />}
          accent="amber"
          badge={<Badge variant="slate">HISTORICAL</Badge>}
        />
      </div>

      {/* Main Chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-base font-semibold text-[#0f2744]">
              {activeMeta?.label} — Historical Prices &amp; {horizon}-Month Baseline Projection
            </h3>
            <p className="text-xs text-slate-500">
              Source: {realData.commodities.meta.source} ({realData.commodities.meta.updated_note}) · Last obs: {meta.last_period}
            </p>
          </div>
          <Badge variant="demo">MA-3 / EMA-6 BASELINE (95% BAND)</Badge>
        </div>

        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 16, left: 6, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} domain={['auto', 'auto']} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Area
                type="monotone"
                dataKey="upper95"
                name="95% Upper Band"
                stroke="none"
                fill="#0d9488"
                fillOpacity={0.14}
              />
              <Area
                type="monotone"
                dataKey="lower95"
                name="95% Lower Band"
                stroke="none"
                fill="#ffffff"
                fillOpacity={1}
              />
              <Line type="monotone" dataKey="actual" name="Actual Price" stroke="#0f2744" strokeWidth={2.5} dot={{ r: 2 }} />
              <Line type="monotone" dataKey="ma3" name="MA-3 (Backtest)" stroke="#64748b" strokeWidth={1.5} strokeDasharray="4 4" dot={false} />
              <Line type="monotone" dataKey="ema6" name="EMA-6 (Backtest)" stroke="#0d9488" strokeWidth={1.8} strokeDasharray="3 3" dot={false} />
              <Line type="monotone" dataKey="forecast" name="Baseline Forecast" stroke="#0d9488" strokeWidth={2.8} dot={{ r: 4 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Model Comparison Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-[#0f2744]">
              Forecasting Model Comparison (Chronological 12-Month Holdout)
            </h3>
            <p className="text-xs text-slate-500">
              Statistical baselines evaluated fairly. Deep learning &amp; tree models pending Stage 4 training.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3 text-left">Model</th>
                <th className="px-5 py-3 text-left">Status</th>
                <th className="px-5 py-3 text-right">Next-Month ({meta.unit})</th>
                <th className="px-5 py-3 text-right">MAE</th>
                <th className="px-5 py-3 text-right">RMSE</th>
                <th className="px-5 py-3 text-right">MAPE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="px-5 py-3 font-medium text-[#0f2744]">Moving Average (MA-3)</td>
                <td className="px-5 py-3"><Badge variant="demo">Statistical Baseline</Badge></td>
                <td className="px-5 py-3 text-right font-mono">${formatNumber(baseline.nextMa3, 2)}</td>
                <td className="px-5 py-3 text-right font-mono">{baseline.ma3Mae}</td>
                <td className="px-5 py-3 text-right font-mono">{baseline.ma3Rmse}</td>
                <td className="px-5 py-3 text-right font-mono">{baseline.ma3Mape}%</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-medium text-[#0f2744]">Exponential Moving Avg (EMA-6)</td>
                <td className="px-5 py-3"><Badge variant="demo">Statistical Baseline</Badge></td>
                <td className="px-5 py-3 text-right font-mono">${formatNumber(baseline.nextEma6, 2)}</td>
                <td className="px-5 py-3 text-right font-mono">{baseline.ema6Mae}</td>
                <td className="px-5 py-3 text-right font-mono">{baseline.ema6Rmse}</td>
                <td className="px-5 py-3 text-right font-mono">{baseline.ema6Mape}%</td>
              </tr>
              <tr className="bg-slate-50/50 text-slate-500">
                <td className="px-5 py-3 font-medium">XGBoost Regressor</td>
                <td className="px-5 py-3"><Badge variant="slate">Pending Stage 4 Training</Badge></td>
                <td className="px-5 py-3 text-right">—</td>
                <td className="px-5 py-3 text-right">—</td>
                <td className="px-5 py-3 text-right">—</td>
                <td className="px-5 py-3 text-right">—</td>
              </tr>
              <tr className="bg-slate-50/50 text-slate-500">
                <td className="px-5 py-3 font-medium">LSTM Neural Network (Keras)</td>
                <td className="px-5 py-3"><Badge variant="slate">Pending Python 3.12 / Stage 4</Badge></td>
                <td className="px-5 py-3 text-right">—</td>
                <td className="px-5 py-3 text-right">—</td>
                <td className="px-5 py-3 text-right">—</td>
                <td className="px-5 py-3 text-right">—</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Metadata footer */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs text-slate-600 bg-white border border-slate-200 rounded-xl p-4">
        <div><span className="text-slate-400 block">Data Source</span><strong className="text-[#0f2744]">World Bank Pink Sheet</strong></div>
        <div><span className="text-slate-400 block">Last Observation</span><strong className="text-[#0f2744]">{meta.last_period}</strong></div>
        <div><span className="text-slate-400 block">Snapshot Extracted</span><strong className="text-[#0f2744]">{realData.generated_at}</strong></div>
        <div><span className="text-slate-400 block">Freshness Status</span><strong className="text-teal-700">Historical Monthly (Valid)</strong></div>
      </div>
    </div>
  )
}
