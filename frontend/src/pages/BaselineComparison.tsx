import { useMemo, useState } from 'react'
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
import { ArrowDownRight, ArrowUpRight, BarChart3, CheckCircle2, ShieldAlert } from 'lucide-react'
import { Badge } from '../components/Badge'
import { DataNotice } from '../components/DataNotice'
import { KpiCard } from '../components/KpiCard'
import { realData } from '../services/dataStore'
import { rankSuppliers } from '../utils/analytics'
import { formatCurrency } from '../utils/format'

export function BaselineComparison() {
  const [commodity, setCommodity] = useState<'Rubber' | 'Metal'>('Rubber')
  const [quantity, setQuantity] = useState(2500)
  const [budget, setBudget] = useState(350000)

  const pool = useMemo(
    () => realData.suppliers.filter((s) => s.commodity === commodity),
    [commodity]
  )

  // Baseline strategy: pick the cheapest unit-price supplier blindly (typical reactive purchasing)
  const baseline = useMemo(() => {
    const cheapest = [...pool].sort((a, b) => a.avg_unit_price - b.avg_unit_price)[0]
    return {
      supplier: cheapest,
      totalCost: cheapest.avg_unit_price * quantity,
      utilPct: (cheapest.avg_unit_price * quantity * 100) / Math.max(1, budget),
    }
  }, [pool, quantity, budget])

  // ProcureX strategy: multi-criteria risk-aware ranking within budget
  const procurex = useMemo(() => {
    const ranked = rankSuppliers(
      pool,
      { price: 30, delivery: 30, risk: 25, reliability: 15 },
      quantity
    )
    const feasible = ranked.filter((r) => r.estimatedCost <= budget)
    const best = feasible[0] ?? ranked[0]
    return {
      supplier: best.supplier,
      totalCost: best.estimatedCost,
      score: best.compositeScore,
      utilPct: (best.estimatedCost * 100) / Math.max(1, budget),
    }
  }, [pool, quantity, budget])

  const costDiff = procurex.totalCost - baseline.totalCost
  const riskDiff = procurex.supplier.heuristic_risk_score - baseline.supplier.heuristic_risk_score
  const delayDiff = procurex.supplier.avg_delay_days - baseline.supplier.avg_delay_days

  const chartData = [
    {
      metric: 'Risk Score (lower=better)',
      Baseline: baseline.supplier.heuristic_risk_score,
      ProcureX: procurex.supplier.heuristic_risk_score,
    },
    {
      metric: 'Late Rate % (lower=better)',
      Baseline: baseline.supplier.late_rate_pct,
      ProcureX: procurex.supplier.late_rate_pct,
    },
    {
      metric: 'On-Time % (higher=better)',
      Baseline: baseline.supplier.on_time_rate_pct,
      ProcureX: procurex.supplier.on_time_rate_pct,
    },
    {
      metric: 'Budget Util %',
      Baseline: Number(baseline.utilPct.toFixed(1)),
      ProcureX: Number(procurex.utilPct.toFixed(1)),
    },
  ]

  return (
    <div className="space-y-6">
      <DataNotice variant="info" title="Strategy Comparison Methodology">
        Compares a reactive <strong>Baseline Strategy</strong> (selecting the lowest unit-price
        supplier in your real CSV) against the <strong>ProcureX Multi-Criteria Strategy</strong>{' '}
        (balancing price 30%, on-time delivery 30%, risk 25%, delay reliability 15% subject to your
        budget). Cost savings or premiums are calculated strictly from real historical unit prices.
      </DataNotice>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2">
          <span className="text-slate-600 font-medium">Commodity:</span>
          <select
            value={commodity}
            onChange={(e) => setCommodity(e.target.value as 'Rubber' | 'Metal')}
            className="border border-slate-200 rounded-lg px-3 py-1.5 bg-white"
          >
            <option value="Rubber">Rubber</option>
            <option value="Metal">Metal (Aluminum/Copper/Steel)</option>
          </select>
        </label>
        <label className="flex items-center gap-2">
          <span className="text-slate-600 font-medium">Quantity:</span>
          <input
            type="number"
            min={100}
            step={100}
            value={quantity}
            onChange={(e) => setQuantity(Math.max(100, Number(e.target.value) || 100))}
            className="w-28 border border-slate-200 rounded-lg px-3 py-1.5 font-mono"
          />
        </label>
        <label className="flex items-center gap-2">
          <span className="text-slate-600 font-medium">Budget ($):</span>
          <input
            type="number"
            min={50000}
            step={10000}
            value={budget}
            onChange={(e) => setBudget(Math.max(50000, Number(e.target.value) || 50000))}
            className="w-32 border border-slate-200 rounded-lg px-3 py-1.5 font-mono"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="Cost Difference"
          value={`${costDiff >= 0 ? '+' : ''}${formatCurrency(costDiff)}`}
          subtitle={costDiff <= 0 ? 'Estimated savings vs baseline' : 'Reliability investment premium'}
          icon={costDiff <= 0 ? <ArrowDownRight className="w-5 h-5" /> : <ArrowUpRight className="w-5 h-5" />}
          accent={costDiff <= 0 ? 'emerald' : 'amber'}
        />
        <KpiCard
          title="Risk Score Change"
          value={`${riskDiff >= 0 ? '+' : ''}${riskDiff.toFixed(1)} pts`}
          subtitle={`${baseline.supplier.heuristic_risk_score} → ${procurex.supplier.heuristic_risk_score}`}
          icon={<ShieldAlert className="w-5 h-5" />}
          accent={riskDiff <= 0 ? 'teal' : 'rose'}
        />
        <KpiCard
          title="Avg Delay Delta"
          value={`${delayDiff >= 0 ? '+' : ''}${delayDiff.toFixed(2)} days`}
          subtitle={`${baseline.supplier.avg_delay_days}d → ${procurex.supplier.avg_delay_days}d`}
          icon={<BarChart3 className="w-5 h-5" />}
          accent={delayDiff <= 0 ? 'emerald' : 'amber'}
        />
        <KpiCard
          title="Budget Compliance"
          value={procurex.totalCost <= budget ? 'Compliant' : 'Over Cap'}
          subtitle={`${procurex.utilPct.toFixed(1)}% utilization`}
          icon={<CheckCircle2 className="w-5 h-5" />}
          accent={procurex.totalCost <= budget ? 'emerald' : 'rose'}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <h3 className="text-base font-semibold text-[#0f2744] mb-4">
            Baseline vs ProcureX Performance Metrics
          </h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="metric" tick={{ fontSize: 10, fill: '#64748b' }} interval={0} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Baseline" fill="#64748b" radius={[5, 5, 0, 0]} />
                <Bar dataKey="ProcureX" fill="#0d9488" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#0f2744]">Side-by-Side Comparison</h3>
            <Badge variant="teal">REAL CSV INPUTS</Badge>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3 text-left">Metric</th>
                <th className="px-5 py-3 text-right">Baseline (Lowest Price)</th>
                <th className="px-5 py-3 text-right">ProcureX Strategy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="px-5 py-3 font-medium">Selected Supplier</td>
                <td className="px-5 py-3 text-right">{baseline.supplier.supplier_name}</td>
                <td className="px-5 py-3 text-right font-semibold text-teal-700">{procurex.supplier.supplier_name}</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-medium">Unit Price</td>
                <td className="px-5 py-3 text-right font-mono">{formatCurrency(baseline.supplier.avg_unit_price)}</td>
                <td className="px-5 py-3 text-right font-mono">{formatCurrency(procurex.supplier.avg_unit_price)}</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-medium">Total Cost ({quantity} u)</td>
                <td className="px-5 py-3 text-right font-mono">{formatCurrency(baseline.totalCost)}</td>
                <td className="px-5 py-3 text-right font-mono font-semibold">{formatCurrency(procurex.totalCost)}</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-medium">Supplier Risk Tier</td>
                <td className="px-5 py-3 text-right">{baseline.supplier.risk_level}</td>
                <td className="px-5 py-3 text-right">{procurex.supplier.risk_level}</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-medium">Late Delivery Rate</td>
                <td className="px-5 py-3 text-right font-mono">{baseline.supplier.late_rate_pct}%</td>
                <td className="px-5 py-3 text-right font-mono">{procurex.supplier.late_rate_pct}%</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-medium">Avg Delivery Delay</td>
                <td className="px-5 py-3 text-right font-mono">{baseline.supplier.avg_delay_days}d</td>
                <td className="px-5 py-3 text-right font-mono">{procurex.supplier.avg_delay_days}d</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-medium">Budget Utilization</td>
                <td className="px-5 py-3 text-right font-mono">{baseline.utilPct.toFixed(1)}%</td>
                <td className="px-5 py-3 text-right font-mono">{procurex.utilPct.toFixed(1)}%</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
