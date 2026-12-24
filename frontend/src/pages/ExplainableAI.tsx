import { useEffect, useMemo, useState } from 'react'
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

interface ShapFeature {
  feature: string
  shap_value: number
  impact: string
}

interface ShipmentExplanation {
  prediction: string
  risk_probability: number
  explainability: {
    method: string
    base_value: number
    explained_probability: number
    contribution_scale: string
    top_features: ShapFeature[]
    total_features_explained: number
  }
}

export function ExplainableAI({ backendOnline }: { backendOnline: boolean }) {
  const [selectedId, setSelectedId] = useState(realData.suppliers[0]?.supplier_id ?? '')
  const [shipmentResult, setShipmentResult] =
  useState<ShipmentExplanation | null>(null)

  const [shapLoading, setShapLoading] = useState(false)
  const [shapError, setShapError] = useState('')

  useEffect(() => {
    if (!backendOnline) return

    let active = true

    const loadExplanation = async () => {
    setShapLoading(true)
    setShapError('')

    try {
      const response = await fetch(
        'http://127.0.0.1:8000/api/ml/shipment-risk/sample?index=0'
      )

      if (!response.ok) {
        throw new Error(`API returned ${response.status}`)
      }

      const data = await response.json()

      if (active) {
        if (!data.result?.explainability) {
          throw new Error('SHAP explanation missing from API response.')
        }

        setShipmentResult(data.result)
      }
    } catch (error) {
      if (active) {
        setShapError(
          error instanceof Error ? error.message : 'Unable to load SHAP results.'
        )
      }
    } finally {
      if (active) setShapLoading(false)
    }
  }

  loadExplanation()

  return () => {
    active = false
  }
}, [backendOnline])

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
      <div className="bg-white border border-teal-200 rounded-xl p-5 shadow-xs space-y-4">
  <div className="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h3 className="text-base font-semibold text-[#0f2744]">
        Shipment Risk — SHAP Explainability
      </h3>
      <p className="text-xs text-slate-500 mt-1">
        Actual XGBoost prediction explained using native TreeSHAP contributions
      </p>
    </div>
    <Badge variant="success">GENUINE MODEL EXPLANATION</Badge>
  </div>

  {shapLoading && (
    <p className="text-sm text-slate-500">Loading prediction and SHAP values...</p>
  )}

  {shapError && (
    <p className="text-sm text-rose-600">{shapError}</p>
  )}

  {shipmentResult && (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-slate-50 rounded-lg p-3">
          <p className="text-xs text-slate-500">Prediction</p>
          <p className="font-semibold text-sm text-[#0f2744] mt-1">
            {shipmentResult.prediction}
          </p>
        </div>

        <div className="bg-slate-50 rounded-lg p-3">
          <p className="text-xs text-slate-500">Late-delivery probability</p>
          <p className="font-semibold text-xl text-[#0f2744] mt-1">
            {shipmentResult.risk_probability}%
          </p>
        </div>

        <div className="bg-slate-50 rounded-lg p-3">
          <p className="text-xs text-slate-500">Features explained</p>
          <p className="font-semibold text-xl text-[#0f2744] mt-1">
            {shipmentResult.explainability.total_features_explained}
          </p>
        </div>
      </div>

      <div>
        <h4 className="text-sm font-semibold text-[#0f2744] mb-1">
          Top 10 Feature Contributions
        </h4>
        <p className="text-xs text-slate-500 mb-3">
          Positive values increase model output; negative values reduce it.
          Contributions are measured in log-odds.
        </p>

        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={shipmentResult.explainability.top_features}
              layout="vertical"
              margin={{ top: 5, right: 25, left: 20, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis type="number" tick={{ fontSize: 10 }} />
              <YAxis
                type="category"
                dataKey="feature"
                width={190}
                tick={{ fontSize: 10 }}
              />
              <ReferenceLine x={0} stroke="#0f2744" />
              <Tooltip
                formatter={(value: number) => [
                  value.toFixed(6),
                  'SHAP contribution'
                ]}
              />
              <Bar dataKey="shap_value" radius={[0, 4, 4, 0]}>
                {shipmentResult.explainability.top_features.map((f, index) => (
                  <Cell
                    key={index}
                    fill={f.shap_value > 0 ? '#e11d48' : '#0d9488'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="border-t border-slate-100 pt-3 text-xs text-slate-500">
        Explanation method: {shipmentResult.explainability.method}.
        Base value: {shipmentResult.explainability.base_value.toFixed(4)}.
        This is a model explanation, not a causal analysis.
      </div>
    </>
  )}
</div>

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
