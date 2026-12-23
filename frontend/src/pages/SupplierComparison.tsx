import { useMemo, useState } from 'react'
import { Award, ShieldCheck, SlidersHorizontal } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Badge, RiskBadge } from '../components/Badge'
import { DataNotice } from '../components/DataNotice'
import { realData } from '../services/dataStore'
import { rankSuppliers, type SupplierWeights } from '../utils/analytics'
import { formatCurrency } from '../utils/format'

export function SupplierComparison() {
  const commodities = useMemo(
    () => realData.summary.commodity_distribution.map((c) => c.commodity),
    []
  )
  const [commodity, setCommodity] = useState(commodities[0] ?? 'Rubber')
  const [quantity, setQuantity] = useState(2000)
  const [weights, setWeights] = useState<SupplierWeights>({
    price: 30,
    delivery: 30,
    risk: 25,
    reliability: 15,
  })

  const pool = useMemo(
    () => realData.suppliers.filter((s) => s.commodity === commodity),
    [commodity]
  )
  const ranked = useMemo(
    () => rankSuppliers(pool, weights, quantity),
    [pool, weights, quantity]
  )

  const best = ranked[0]
  const backup = ranked[1]

  const chartData = ranked.slice(0, 8).map((r) => ({
    name: r.supplier.supplier_name,
    Price: r.priceScore,
    Delivery: r.deliveryScore,
    Risk: r.riskScore,
    Reliability: r.reliabilityScore,
  }))

  const totalW = weights.price + weights.delivery + weights.risk + weights.reliability || 1

  return (
    <div className="space-y-6">
      <DataNotice variant="info" title="Multi-Criteria Supplier Ranking">
        Suppliers are evaluated using configurable normalized weights across Unit Price, On-Time
        Delivery Rate, Risk Score (heuristic from real CSV), and Delay Reliability. Quality ratings
        are omitted because `suppliers.csv` does not include a quality column.
      </DataNotice>

      {/* Weight Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0f2744]">
            <SlidersHorizontal className="w-4 h-4 text-teal-600" />
            Configure Evaluation Priorities &amp; Material
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-2">
              <span className="text-slate-500">Commodity:</span>
              <select
                value={commodity}
                onChange={(e) => setCommodity(e.target.value)}
                className="border border-slate-200 rounded-lg px-3 py-1.5 bg-white font-medium"
              >
                {commodities.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2">
              <span className="text-slate-500">Order Qty:</span>
              <input
                type="number"
                min={100}
                step={100}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(100, Number(e.target.value) || 100))}
                className="w-28 border border-slate-200 rounded-lg px-3 py-1.5 font-mono"
              />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
          {(
            [
              { key: 'price', label: 'Unit Price Weight' },
              { key: 'delivery', label: 'On-Time Delivery Weight' },
              { key: 'risk', label: 'Low Risk Weight' },
              { key: 'reliability', label: 'Low Delay Weight' },
            ] as const
          ).map((item) => (
            <div key={item.key} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-slate-700">{item.label}</span>
                <span className="font-mono text-teal-700 font-semibold">
                  {Math.round((weights[item.key] / totalW) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={weights[item.key]}
                onChange={(e) =>
                  setWeights((prev) => ({ ...prev, [item.key]: Number(e.target.value) }))
                }
                className="w-full accent-teal-600"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Best & Backup Highlights */}
      {best && backup && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-[#0f2744] text-white rounded-xl p-5 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-teal-300">
                <Award className="w-4 h-4" /> #1 Best-Value Recommendation
              </span>
              <Badge variant="teal">Score: {best.compositeScore}</Badge>
            </div>
            <h3 className="text-xl font-bold">{best.supplier.supplier_name} ({best.supplier.supplier_id})</h3>
            <p className="text-xs text-slate-300 mt-1">{best.supplier.country} · {best.supplier.commodity} · {best.supplier.risk_level} Risk</p>
            <div className="grid grid-cols-3 gap-3 mt-4 pt-3 border-t border-white/10 text-xs">
              <div><span className="text-slate-400 block">Avg Unit Price</span><strong>{formatCurrency(best.supplier.avg_unit_price)}</strong></div>
              <div><span className="text-slate-400 block">Est. Order Cost</span><strong>{formatCurrency(best.estimatedCost)}</strong></div>
              <div><span className="text-slate-400 block">Late Rate</span><strong>{best.supplier.late_rate_pct}%</strong></div>
            </div>
          </div>

          <div className="bg-white border border-teal-200 rounded-xl p-5 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-teal-700">
                <ShieldCheck className="w-4 h-4" /> #2 Recommended Backup Supplier
              </span>
              <Badge variant="slate">Score: {backup.compositeScore}</Badge>
            </div>
            <h3 className="text-xl font-bold text-[#0f2744]">{backup.supplier.supplier_name} ({backup.supplier.supplier_id})</h3>
            <p className="text-xs text-slate-500 mt-1">{backup.supplier.country} · {backup.supplier.commodity} · {backup.supplier.risk_level} Risk</p>
            <div className="grid grid-cols-3 gap-3 mt-4 pt-3 border-t border-slate-100 text-xs">
              <div><span className="text-slate-400 block">Avg Unit Price</span><strong className="text-[#0f2744]">{formatCurrency(backup.supplier.avg_unit_price)}</strong></div>
              <div><span className="text-slate-400 block">Est. Order Cost</span><strong className="text-[#0f2744]">{formatCurrency(backup.estimatedCost)}</strong></div>
              <div><span className="text-slate-400 block">Late Rate</span><strong className="text-[#0f2744]">{backup.supplier.late_rate_pct}%</strong></div>
            </div>
          </div>
        </div>
      )}

      {/* Factor Breakdown Chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
        <h3 className="text-base font-semibold text-[#0f2744] mb-1">
          Top 8 Suppliers — Multi-Criteria Score Breakdown (0–100)
        </h3>
        <p className="text-xs text-slate-500 mb-4">Higher score represents stronger performance under current priorities</p>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Price" fill="#0f2744" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Delivery" fill="#0d9488" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Risk" fill="#14b8a6" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Reliability" fill="#64748b" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Comparison Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-semibold text-[#0f2744]">
            Ranked {commodity} Suppliers ({ranked.length})
          </h3>
          <Badge variant="teal">CONFIGURABLE SCORING</Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 text-left">Rank</th>
                <th className="px-4 py-3 text-left">Supplier</th>
                <th className="px-4 py-3 text-left">Country</th>
                <th className="px-4 py-3 text-left">Risk</th>
                <th className="px-4 py-3 text-right">Avg Unit Price</th>
                <th className="px-4 py-3 text-right">Est. Total ({quantity} u)</th>
                <th className="px-4 py-3 text-right">On-Time %</th>
                <th className="px-4 py-3 text-right">Avg Delay</th>
                <th className="px-4 py-3 text-right">Composite</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ranked.slice(0, 20).map((r, idx) => (
                <tr key={r.supplier.supplier_id} className={idx === 0 ? 'bg-teal-50/40' : 'hover:bg-slate-50'}>
                  <td className="px-4 py-3 font-bold text-[#0f2744]">#{idx + 1}</td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[#0f2744]">{r.supplier.supplier_name}</p>
                    <p className="text-xs text-slate-500">{r.supplier.supplier_id}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{r.supplier.country}</td>
                  <td className="px-4 py-3"><RiskBadge level={r.supplier.risk_level} /></td>
                  <td className="px-4 py-3 text-right font-mono">{formatCurrency(r.supplier.avg_unit_price)}</td>
                  <td className="px-4 py-3 text-right font-mono">{formatCurrency(r.estimatedCost)}</td>
                  <td className="px-4 py-3 text-right font-mono">{r.supplier.on_time_rate_pct}%</td>
                  <td className="px-4 py-3 text-right font-mono">{r.supplier.avg_delay_days}d</td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-teal-700">{r.compositeScore}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
