import { useMemo, useState } from 'react'
import { AlertTriangle, Clock, Search, ShieldAlert, ShieldCheck } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Badge, RiskBadge } from '../components/Badge'
import { DataNotice } from '../components/DataNotice'
import { KpiCard } from '../components/KpiCard'
import { realData } from '../services/dataStore'
import { formatCurrency, formatNumber } from '../utils/format'

export function SupplierRiskAnalysis() {
  const [search, setSearch] = useState('')
  const [riskFilter, setRiskFilter] = useState<'All' | 'Low' | 'Medium' | 'High'>('All')
  const [commodityFilter, setCommodityFilter] = useState('All')

  const commodities = useMemo(
    () => ['All', ...realData.summary.commodity_distribution.map((c) => c.commodity)],
    []
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return realData.suppliers.filter((s) => {
      if (riskFilter !== 'All' && s.risk_level !== riskFilter) return false
      if (commodityFilter !== 'All' && s.commodity !== commodityFilter) return false
      if (
        q &&
        !s.supplier_id.toLowerCase().includes(q) &&
        !s.supplier_name.toLowerCase().includes(q) &&
        !s.country.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [search, riskFilter, commodityFilter])

  const avgByCommodity = useMemo(() => {
    const map = new Map<string, { total: number; count: number }>()
    for (const s of realData.suppliers) {
      const cur = map.get(s.commodity) ?? { total: 0, count: 0 }
      cur.total += s.late_rate_pct
      cur.count += 1
      map.set(s.commodity, cur)
    }
    return Array.from(map.entries()).map(([commodity, v]) => ({
      commodity,
      avgLatePct: Number((v.total / v.count).toFixed(1)),
    }))
  }, [])

  const highRiskList = useMemo(
    () => realData.suppliers.filter((s) => s.risk_level === 'High'),
    []
  )

  const findBackup = (commodity: string, excludeId: string) =>
    realData.suppliers.find(
      (s) => s.commodity === commodity && s.risk_level === 'Low' && s.supplier_id !== excludeId
    )

  return (
    <div className="space-y-6">
      <DataNotice variant="warning" title="Dataset Limitation & Risk Scoring Note">
        Supplier risk levels (`Low`, `Medium`, `High`) and delivery delay rates come directly from
        your real `suppliers.csv` &amp; `deliveries.csv` files. The numeric risk score (0–100) is a
        transparent heuristic combining `Risk_Level` and observed late-delivery rate — NOT a trained
        Random Forest or XGBoost classifier output yet (those models train in Stage 4). Financial
        and quality ratings are not present in the source CSV and are never fabricated.
      </DataNotice>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="High-Risk Suppliers"
          value={formatNumber(highRiskList.length)}
          subtitle="Require backup sourcing review"
          icon={<ShieldAlert className="w-5 h-5" />}
          accent="rose"
        />
        <KpiCard
          title="Medium-Risk Suppliers"
          value={formatNumber(realData.summary.medium_risk_suppliers)}
          subtitle="Monitor delivery variance"
          icon={<AlertTriangle className="w-5 h-5" />}
          accent="amber"
        />
        <KpiCard
          title="Low-Risk Suppliers"
          value={formatNumber(realData.summary.low_risk_suppliers)}
          subtitle="Preferred pool candidates"
          icon={<ShieldCheck className="w-5 h-5" />}
          accent="emerald"
        />
        <KpiCard
          title="Overall Late Delivery Rate"
          value={`${realData.summary.overall_late_rate_pct}%`}
          subtitle={`${formatNumber(realData.summary.late_deliveries)} of 20,000 POs`}
          icon={<Clock className="w-5 h-5" />}
          accent="navy"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-base font-semibold text-[#0f2744]">
                Average Late Delivery Rate by Commodity
              </h3>
              <p className="text-xs text-slate-500">Real CSV: deliveries.csv joined with suppliers.csv</p>
            </div>
            <Badge variant="teal">REAL CSV</Badge>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={avgByCommodity} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="commodity" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `${v}%`} />
                <Tooltip formatter={(val: number) => [`${val}%`, 'Avg Late Rate']} />
                <Bar dataKey="avgLatePct" radius={[6, 6, 0, 0]}>
                  {avgByCommodity.map((entry) => (
                    <Cell
                      key={entry.commodity}
                      fill={entry.avgLatePct > 78 ? '#e11d48' : '#0d9488'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-base font-semibold text-[#0f2744]">
                Shipment-Level Reference (DataCo Dataset)
              </h3>
              <p className="text-xs text-slate-500">
                Non-automotive retail logistics — kept strictly separate from supplier risk
              </p>
            </div>
            <Badge variant="slate">SHIPMENT-LEVEL</Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 text-left">Shipping Mode</th>
                  <th className="px-4 py-2.5 text-right">Shipments</th>
                  <th className="px-4 py-2.5 text-right">Scheduled (d)</th>
                  <th className="px-4 py-2.5 text-right">Actual (d)</th>
                  <th className="px-4 py-2.5 text-right">Late %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {realData.dataco_summary.shipping_modes.map((m) => (
                  <tr key={m.mode}>
                    <td className="px-4 py-2.5 font-medium text-[#0f2744]">{m.mode}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{formatNumber(m.total)}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{m.avg_scheduled_days}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{m.avg_real_days}</td>
                    <td className="px-4 py-2.5 text-right font-semibold text-rose-600">{m.late_rate_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Filters & Supplier Risk Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search supplier ID, name, or country..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value as typeof riskFilter)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="All">All Risk Levels</option>
            <option value="High">High Risk</option>
            <option value="Medium">Medium Risk</option>
            <option value="Low">Low Risk</option>
          </select>
          <select
            value={commodityFilter}
            onChange={(e) => setCommodityFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            {commodities.map((c) => (
              <option key={c} value={c}>{c === 'All' ? 'All Commodities' : c}</option>
            ))}
          </select>
          <span className="text-xs text-slate-500">
            Showing {Math.min(50, filtered.length)} of {filtered.length} suppliers
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 text-left">Supplier</th>
                <th className="px-4 py-3 text-left">Commodity</th>
                <th className="px-4 py-3 text-left">Country</th>
                <th className="px-4 py-3 text-left">Classification</th>
                <th className="px-4 py-3 text-right">Heuristic Score</th>
                <th className="px-4 py-3 text-right">Late Rate</th>
                <th className="px-4 py-3 text-right">Avg Delay</th>
                <th className="px-4 py-3 text-right">Total Spend</th>
                <th className="px-4 py-3 text-left">Suggested Alternative</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.slice(0, 50).map((s) => {
                const alt = s.risk_level === 'High' ? findBackup(s.commodity, s.supplier_id) : null
                return (
                  <tr key={s.supplier_id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#0f2744]">{s.supplier_name}</p>
                      <p className="text-xs text-slate-500">{s.supplier_id}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{s.commodity}</td>
                    <td className="px-4 py-3 text-slate-600">{s.country}</td>
                    <td className="px-4 py-3"><RiskBadge level={s.risk_level} /></td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[#0f2744]">
                      {s.heuristic_risk_score}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-rose-600">{s.late_rate_pct}%</td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700">{s.avg_delay_days}d</td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700">
                      {formatCurrency(s.total_spend, true)}
                    </td>
                    <td className="px-4 py-3 text-xs text-teal-700">
                      {alt ? `${alt.supplier_name} (${alt.late_rate_pct}% late)` : '—'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
