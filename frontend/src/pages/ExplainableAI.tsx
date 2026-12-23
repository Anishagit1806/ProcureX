import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { BrainCircuit, Info } from 'lucide-react'
import { Badge, RiskBadge } from '../components/Badge'
import { DataNotice } from '../components/DataNotice'
import { realData } from '../services/dataStore'
import { rankSuppliers } from '../utils/analytics'

export function ExplainableAI({ backendOnline }: { backendOnline: boolean }) {
  const [selectedId, setSelectedId] = useState(realData.suppliers[0]?.supplier_id ?? '')

  const supplier = useMemo(
    () => realData.suppliers.find((s) => s.supplier_id === selectedId) ?? realData.suppliers[0],
    [selectedId]
  )

  const peerGroup = useMemo(
    () => realData.suppliers.filter((s) => s.commodity === supplier.commodity),
    [supplier.commodity]
  )

  const scored = useMemo(
    () =>
      rankSuppliers(peerGroup, { price: 30, delivery: 30, risk: 25, reliability: 15 }, 1000).find(
        (r) => r.supplier.supplier_id === supplier.supplier_id
      ),
    [peerGroup, supplier.supplier_id]
  )

  // Transparent rule-based decision factor contributions (NOT SHAP values!)
  const factorContributions = useMemo(() => {
    const avgLate = peerGroup.reduce((a, s) => a + s.late_rate_pct, 0) / Math.max(1, peerGroup.length)
    const avgPrice = peerGroup.reduce((a, s) => a + s.avg_unit_price, 0) / Math.max(1, peerGroup.length)
    const avgDelay = peerGroup.reduce((a, s) => a + s.avg_delay_days, 0) / Math.max(1, peerGroup.length)
    const riskTierImpact =
      supplier.risk_level === 'High' ? 24 : supplier.risk_level === 'Medium' ? 6 : -14

    return [
      {
        factor: 'Risk Tier (CSV Label)',
        contribution: riskTierImpact,
        detail: `${supplier.risk_level} vs peer baseline`,
      },
      {
        factor: 'Late Delivery Rate Delta',
        contribution: Number(((supplier.late_rate_pct - avgLate) * 0.8).toFixed(1)),
        detail: `${supplier.late_rate_pct}% vs ${avgLate.toFixed(1)}% avg`,
      },
      {
        factor: 'Avg Delay Days Delta',
        contribution: Number(((supplier.avg_delay_days - avgDelay) * 2.5).toFixed(1)),
        detail: `${supplier.avg_delay_days}d vs ${avgDelay.toFixed(1)}d avg`,
      },
      {
        factor: 'Unit Price Competitiveness',
        contribution: Number((((supplier.avg_unit_price - avgPrice) / Math.max(1, avgPrice)) * 20).toFixed(1)),
        detail: `$${supplier.avg_unit_price} vs $${avgPrice.toFixed(2)} avg`,
      },
    ].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
  }, [peerGroup, supplier])

  return (
    <div className="space-y-6">
      <DataNotice variant="warning" title="Important Honesty Notice — SHAP Status">
        {backendOnline
          ? 'Connected to FastAPI. Real SHAP TreeExplainer values activate once Stage 4 XGBoost/Random Forest models are trained and saved.'
          : 'True SHAP (Shapley Additive Explanations) requires the trained XGBoost / Random Forest backend models (Stages 4 & 6). Per strict scientific honesty rules, the chart below is labeled as **Rule-Based Decision Factor Contributions** (relative to commodity peer averages) — NOT SHAP output.'}
      </DataNotice>

      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <BrainCircuit className="w-5 h-5 text-teal-600" />
          <div>
            <h3 className="text-sm font-semibold text-[#0f2744]">Inspect Supplier Decision Factors</h3>
            <p className="text-xs text-slate-500">Select any supplier from suppliers.csv to decompose its risk &amp; value profile</p>
          </div>
        </div>
        <select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white min-w-[260px]"
        >
          {realData.suppliers.slice(0, 60).map((s) => (
            <option key={s.supplier_id} value={s.supplier_id}>
              {s.supplier_name} ({s.supplier_id}) — {s.commodity} · {s.risk_level}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-[#0f2744]">
                Decision Factor Impact — {supplier.supplier_name}
              </h3>
              <p className="text-xs text-slate-500">
                Positive (+) increases risk/cost penalty; Negative (−) reduces risk relative to {supplier.commodity} peers
              </p>
            </div>
            <Badge variant="demo">RULE-BASED (NON-SHAP)</Badge>
          </div>

          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={factorContributions}
                layout="vertical"
                margin={{ top: 8, right: 24, left: 30, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis type="category" dataKey="factor" width={160} tick={{ fontSize: 11, fill: '#0f2744' }} />
                <ReferenceLine x={0} stroke="#0f2744" strokeWidth={1.5} />
                <Tooltip formatter={(val: number) => [`${val > 0 ? '+' : ''}${val} pts`, 'Risk/Cost Impact']} />
                <Bar dataKey="contribution" radius={[0, 5, 5, 0]}>
                  {factorContributions.map((f, idx) => (
                    <Cell key={idx} fill={f.contribution > 0 ? '#e11d48' : '#0d9488'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#0f2744]">Natural-Language Summary</h3>
            <RiskBadge level={supplier.risk_level} />
          </div>

          <p className="text-sm text-slate-700 leading-relaxed">
            <strong>{supplier.supplier_name}</strong> ({supplier.country}, {supplier.commodity}) has a
            heuristic risk score of <strong>{supplier.heuristic_risk_score}/100</strong> and a
            multi-criteria composite value score of <strong>{scored?.compositeScore ?? '—'}/100</strong>.
          </p>

          <ul className="space-y-2 text-xs text-slate-600">
            {factorContributions.map((f) => (
              <li key={f.factor} className="flex items-start gap-2 bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                <Info className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-[#0f2744]">{f.factor}:</span>{' '}
                  {f.detail} ({f.contribution > 0 ? '+' : ''}{f.contribution} pts impact)
                </div>
              </li>
            ))}
          </ul>

          <div className="border-t border-slate-100 pt-3 text-[11px] text-slate-500">
            <strong>Stage 6 Upgrade:</strong> Backend `/api/xai/shap` will return genuine SHAP
            TreeExplainer summary plots, beeswarm data, and individual prediction waterfalls.
          </div>
        </div>
      </div>
    </div>
  )
}
