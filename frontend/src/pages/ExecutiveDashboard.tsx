import {
  AlertTriangle,
  ClipboardList,
  DollarSign,
  ShieldAlert,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Badge } from '../components/Badge'
import { DataNotice } from '../components/DataNotice'
import { KpiCard } from '../components/KpiCard'
import { realData } from '../services/dataStore'
import { formatCurrency, formatNumber, formatPeriodLabel } from '../utils/format'
import type { PageId } from '../types'

const RISK_COLORS: Record<string, string> = {
  Low: '#10b981',
  Medium: '#f59e0b',
  High: '#e11d48',
}

export function ExecutiveDashboard({ onNavigate }: { onNavigate: (page: PageId) => void }) {
  const { summary, monthly_spend, commodities, dataco_summary } = realData
  const budgetLimit = 7_000_000_000 // Transparent reference budget for utilization visualization
  const budgetUtilPct = ((summary.total_spend / budgetLimit) * 100).toFixed(1)

  // Combine last 18 months of Aluminum & Copper (scaled separately via dual axis)
  const alSeries = commodities.series.Aluminum.slice(-18)
  const cuSeries = commodities.series.Copper.slice(-18)
  const metalTrend = alSeries.map((pt, idx) => ({
    month: formatPeriodLabel(pt.period),
    Aluminum: pt.price,
    Copper: cuSeries[idx]?.price ?? null,
  }))

  const spendChart = monthly_spend.map((m) => ({
    month: formatPeriodLabel(m.month),
    spendM: Number((m.spend / 1_000_000).toFixed(1)),
    lateRate: m.late_rate_pct,
  }))

  return (
    <div className="space-y-6">
      <DataNotice variant="real" title="Real Workspace Datasets Loaded">
        KPIs and charts below are aggregated directly from your workspace CSV &amp; Excel files
        (500 suppliers, 20,000 purchase orders spanning {summary.po_date_range.min} to{' '}
        {summary.po_date_range.max}, and World Bank Pink Sheet through{' '}
        {commodities.meta.columns.Aluminum.last_period}). ML model outputs (LSTM/XGBoost/SHAP)
        will activate once Stage 2–4 FastAPI endpoints are running.
      </DataNotice>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <KpiCard
          title="Total Procurement Spend"
          value={formatCurrency(summary.total_spend, true)}
          subtitle={`${formatNumber(summary.total_purchase_orders)} purchase orders`}
          icon={<DollarSign className="w-5 h-5" />}
          accent="navy"
          badge={<Badge variant="teal">REAL CSV</Badge>}
        />
        <KpiCard
          title="Total Suppliers"
          value={formatNumber(summary.total_suppliers)}
          subtitle={`Across ${summary.commodity_distribution.length} material categories`}
          icon={<Users className="w-5 h-5" />}
          accent="teal"
          badge={<Badge variant="teal">REAL CSV</Badge>}
        />
        <KpiCard
          title="High-Risk Suppliers"
          value={formatNumber(summary.high_risk_suppliers)}
          subtitle={`${summary.medium_risk_suppliers} Medium · ${summary.low_risk_suppliers} Low`}
          icon={<ShieldAlert className="w-5 h-5" />}
          accent="rose"
          badge={<Badge variant="high">{((summary.high_risk_suppliers / summary.total_suppliers) * 100).toFixed(1)}%</Badge>}
        />
        <KpiCard
          title="Late Deliveries Logged"
          value={formatNumber(summary.late_deliveries)}
          subtitle={`${summary.overall_late_rate_pct}% late rate (${formatNumber(summary.on_time_deliveries)} on time)`}
          icon={<ClipboardList className="w-5 h-5" />}
          accent="amber"
          badge={<Badge variant="amber">DELIVERIES</Badge>}
        />
        <KpiCard
          title="Avg Supplier Risk Score"
          value={`${summary.avg_heuristic_risk_score} / 100`}
          subtitle="Heuristic score (Risk_Level + delay rate)"
          icon={<AlertTriangle className="w-5 h-5" />}
          accent="amber"
          badge={<Badge variant="demo">HEURISTIC</Badge>}
        />
        <KpiCard
          title="Reference Budget Utilization"
          value={`${budgetUtilPct}%`}
          subtitle={`Against $7.0B multi-period reference cap`}
          icon={<Wallet className="w-5 h-5" />}
          accent="emerald"
          badge={<Badge variant="slate">DEMO CAP</Badge>}
        />
      </div>

      {/* Row 2: Commodity Prices & Risk Distribution */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-base font-semibold text-[#0f2744]">
                Historical Commodity Price Trends (Aluminum &amp; Copper)
              </h3>
              <p className="text-xs text-slate-500">
                World Bank Pink Sheet monthly nominal USD/mt — last 18 months (not live spot feed)
              </p>
            </div>
            <button
              onClick={() => onNavigate('forecasting')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
            >
              <TrendingUp className="w-3.5 h-3.5" /> Open Forecasting
            </button>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={metalTrend} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis
                  yAxisId="left"
                  tick={{ fontSize: 11, fill: '#0f2744' }}
                  tickFormatter={(v) => `$${v}`}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fontSize: 11, fill: '#0d9488' }}
                  tickFormatter={(v) => `$${v}`}
                />
                <Tooltip
                  formatter={(value: number, name: string) => [
                    `$${formatNumber(value, 2)}/mt`,
                    name,
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="Aluminum"
                  stroke="#0f2744"
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="Copper"
                  stroke="#0d9488"
                  strokeWidth={2.5}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-base font-semibold text-[#0f2744]">Supplier Risk Distribution</h3>
              <p className="text-xs text-slate-500">Source: suppliers.csv (500 suppliers)</p>
            </div>
            <Badge variant="teal">REAL</Badge>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={summary.risk_distribution}
                  dataKey="count"
                  nameKey="level"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={88}
                  paddingAngle={3}
                >
                  {summary.risk_distribution.map((entry) => (
                    <Cell key={entry.level} fill={RISK_COLORS[entry.level] ?? '#64748b'} />
                  ))}
                </Pie>
                <Tooltip formatter={(val: number, name: string) => [`${val} suppliers`, `${name} Risk`]} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-center">
            {summary.risk_distribution.map((r) => (
              <div key={r.level}>
                <p className="text-lg font-bold text-[#0f2744]">{r.count}</p>
                <p className="text-[11px] text-slate-500">{r.level}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 3: Monthly Spend & DataCo Shipment Late Rate */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <h3 className="text-base font-semibold text-[#0f2744]">
            Monthly Procurement Spend Trend ($M)
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Aggregated from 20,000 purchase orders ({summary.po_date_range.min} to{' '}
            {summary.po_date_range.max})
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={spendChart} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <defs>
                  <linearGradient id="spendGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0d9488" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#0d9488" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `$${v}M`} />
                <Tooltip formatter={(val: number) => [`$${val}M`, 'Monthly Spend']} />
                <Area
                  type="monotone"
                  dataKey="spendM"
                  stroke="#0d9488"
                  strokeWidth={2}
                  fill="url(#spendGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-1">
            <h3 className="text-base font-semibold text-[#0f2744]">
              Late Delivery Rate by Shipping Mode
            </h3>
            <Badge variant="slate">GENERIC DATACO</Badge>
          </div>
          <p className="text-xs text-slate-500 mb-4">
            {formatNumber(dataco_summary.total_shipments)} DataCo shipments (shipment-level reference,
            non-automotive)
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={dataco_summary.shipping_modes}
                margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="mode" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `${v}%`} />
                <Tooltip formatter={(val: number) => [`${val}%`, 'Late Delivery Rate']} />
                <Bar dataKey="late_rate_pct" fill="#0f2744" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Quick Navigation Workflow Strip */}
      <div className="bg-[#0f2744] text-white rounded-xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-teal-300 font-semibold">
            Next Action in Workflow
          </p>
          <h3 className="text-base font-semibold mt-0.5">
            Run an integrated purchasing evaluation with supplier risk &amp; budget constraints
          </h3>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onNavigate('decision-engine')}
            className="px-4 py-2 rounded-lg bg-teal-500 hover:bg-teal-400 text-[#0f2744] font-semibold text-xs transition-colors"
          >
            Open Decision Engine
          </button>
          <button
            onClick={() => onNavigate('simulation')}
            className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold text-xs transition-colors"
          >
            Run What-If Stress Test
          </button>
        </div>
      </div>
    </div>
  )
}
