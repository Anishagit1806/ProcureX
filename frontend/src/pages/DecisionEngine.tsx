import { useMemo, useState } from 'react'
import { AlertCircle, CheckCircle2, Compass, ShieldCheck, ThumbsUp } from 'lucide-react'
import { Badge, RiskBadge } from '../components/Badge'
import { DataNotice } from '../components/DataNotice'
import { realData } from '../services/dataStore'
import { computeHistoricalBaselines, rankSuppliers } from '../utils/analytics'
import { formatCurrency } from '../utils/format'
import type { CommodityKey } from '../types'

const COMMODITY_MAP: Record<CommodityKey, string> = {
  Aluminum: 'Metal',
  Copper: 'Metal',
  Steel: 'Metal',
  Rubber: 'Rubber',
}

export function DecisionEngine() {
  const [material, setMaterial] = useState<CommodityKey>('Rubber')
  const [quantity, setQuantity] = useState(2500)
  const [budget, setBudget] = useState(400000)
  const [strategyMode, setStrategyMode] = useState<'balanced' | 'risk-averse' | 'cost-first'>('balanced')
  const [acceptedId, setAcceptedId] = useState<string | null>(null)

  const weights = useMemo(() => {
    if (strategyMode === 'risk-averse') return { price: 15, delivery: 35, risk: 35, reliability: 15 }
    if (strategyMode === 'cost-first') return { price: 60, delivery: 20, risk: 10, reliability: 10 }
    return { price: 30, delivery: 30, risk: 25, reliability: 15 }
  }, [strategyMode])

  const wbBaseline = useMemo(
    () => computeHistoricalBaselines(realData.commodities.series[material], 1),
    [material]
  )

  const supplierCategory = COMMODITY_MAP[material]
  const pool = useMemo(
    () => realData.suppliers.filter((s) => s.commodity === supplierCategory),
    [supplierCategory]
  )

  const ranked = useMemo(() => rankSuppliers(pool, weights, quantity), [pool, weights, quantity])
  const feasible = ranked.filter((r) => r.estimatedCost <= budget)
  const primary = feasible[0] ?? ranked[0]
  const backup = feasible[1] ?? ranked[1]
  const cheapest = useMemo(
    () => [...pool].sort((a, b) => a.avg_unit_price - b.avg_unit_price)[0],
    [pool]
  )

  const withinBudget = primary ? primary.estimatedCost <= budget : false
  const budgetPct = primary ? ((primary.estimatedCost / Math.max(1, budget)) * 100).toFixed(1) : '0'
  const wbUnit = realData.commodities.meta.columns[material].unit

  return (
    <div className="space-y-6">
      <DataNotice variant="warning" title="Decision Engine Mode">
        Integrates real World Bank historical price baselines, real `suppliers.csv` &amp;
        `purchase_orders.csv` unit prices, heuristic risk scores, and your budget constraint.
        Note: `suppliers.csv` maps Aluminum/Copper/Steel under the <strong>Metal</strong> category.
        Once Stage 4 ML models are connected via FastAPI, forecasted prices &amp; ML risk scores
        automatically replace the baseline inputs.
      </DataNotice>

      {/* Input Panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#0f2744] mb-4">
          <Compass className="w-4 h-4 text-teal-600" />
          Procurement Request Parameters
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <label className="block space-y-1 text-xs font-medium text-slate-600">
            Raw Material
            <select
              value={material}
              onChange={(e) => {
                setMaterial(e.target.value as CommodityKey)
                setAcceptedId(null)
              }}
              className="w-full mt-1 border border-slate-200 rounded-lg px-3 py-2 text-sm text-[#0f2744] bg-white"
            >
              <option value="Rubber">Rubber (TSR20 / Rubber suppliers)</option>
              <option value="Aluminum">Aluminum (Metal suppliers)</option>
              <option value="Copper">Copper (Metal suppliers)</option>
              <option value="Steel">Steel / Iron Ore Proxy (Metal suppliers)</option>
            </select>
          </label>

          <label className="block space-y-1 text-xs font-medium text-slate-600">
            Required Quantity (units)
            <input
              type="number"
              min={100}
              step={100}
              value={quantity}
              onChange={(e) => setQuantity(Math.max(100, Number(e.target.value) || 100))}
              className="w-full mt-1 border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono text-[#0f2744]"
            />
          </label>

          <label className="block space-y-1 text-xs font-medium text-slate-600">
            Procurement Budget (USD)
            <input
              type="number"
              min={10000}
              step={10000}
              value={budget}
              onChange={(e) => setBudget(Math.max(10000, Number(e.target.value) || 10000))}
              className="w-full mt-1 border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono text-[#0f2744]"
            />
          </label>

          <label className="block space-y-1 text-xs font-medium text-slate-600">
            Decision Priority Mode
            <select
              value={strategyMode}
              onChange={(e) => setStrategyMode(e.target.value as typeof strategyMode)}
              className="w-full mt-1 border border-slate-200 rounded-lg px-3 py-2 text-sm text-[#0f2744] bg-white"
            >
              <option value="balanced">Balanced (Price 30 / Deliv 30 / Risk 25)</option>
              <option value="risk-averse">Risk-Averse (Deliv 35 / Risk 35)</option>
              <option value="cost-first">Cost-Focused (Price 60 / Deliv 20)</option>
            </select>
          </label>
        </div>
      </div>

      {/* Primary Recommendation Card */}
      {primary && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          <div className="xl:col-span-2 bg-white border-2 border-teal-500/60 rounded-xl p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Badge variant="teal">RECOMMENDED SUPPLIER</Badge>
                  <RiskBadge level={primary.supplier.risk_level} />
                  {withinBudget ? (
                    <Badge variant="low"><CheckCircle2 className="w-3 h-3" /> Within Budget</Badge>
                  ) : (
                    <Badge variant="high"><AlertCircle className="w-3 h-3" /> Exceeds Budget</Badge>
                  )}
                </div>
                <h3 className="text-2xl font-bold text-[#0f2744]">
                  {primary.supplier.supplier_name}{' '}
                  <span className="text-sm font-normal text-slate-500">({primary.supplier.supplier_id})</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {primary.supplier.country} · Primary Plant: {primary.supplier.primary_plant} · Composite Score: <strong>{primary.compositeScore}/100</strong>
                </p>
              </div>
              <button
                onClick={() => setAcceptedId(primary.supplier.supplier_id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                  acceptedId === primary.supplier.supplier_id
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#0f2744] hover:bg-[#1a3b63] text-white'
                }`}
              >
                <ThumbsUp className="w-4 h-4" />
                {acceptedId === primary.supplier.supplier_id ? 'Approved for PO' : 'Approve Recommendation'}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 rounded-xl p-4">
              <div>
                <p className="text-[11px] uppercase text-slate-500">Est. Total Cost</p>
                <p className="text-lg font-bold text-[#0f2744]">{formatCurrency(primary.estimatedCost)}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase text-slate-500">Budget Utilization</p>
                <p className={`text-lg font-bold ${withinBudget ? 'text-teal-700' : 'text-rose-600'}`}>{budgetPct}%</p>
              </div>
              <div>
                <p className="text-[11px] uppercase text-slate-500">Avg Delay</p>
                <p className="text-lg font-bold text-[#0f2744]">{primary.supplier.avg_delay_days} days</p>
              </div>
              <div>
                <p className="text-[11px] uppercase text-slate-500">On-Time Rate</p>
                <p className="text-lg font-bold text-[#0f2744]">{primary.supplier.on_time_rate_pct}%</p>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Transparent Reasons for Recommendation
              </h4>
              <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-5">
                <li>
                  Achieves highest weighted score (<strong>{primary.compositeScore}/100</strong>) among{' '}
                  {feasible.length > 0 ? `${feasible.length} budget-feasible` : `all ${pool.length}`} {supplierCategory} suppliers under the <strong>{strategyMode}</strong> policy.
                </li>
                <li>
                  Global commodity benchmark ({material}) next-month EMA-6 baseline is{' '}
                  <strong>${wbBaseline.nextEma6} {wbUnit}</strong> (24M volatility: {wbBaseline.monthlyVolatilityPct}%), helping evaluate unit-price exposure.
                </li>
                {cheapest && cheapest.supplier_id !== primary.supplier.supplier_id && (
                  <li>
                    Avoided solely picking cheapest supplier (<strong>{cheapest.supplier_name}</strong> at{' '}
                    {formatCurrency(cheapest.avg_unit_price)}/unit, {cheapest.risk_level} Risk,{' '}
                    {cheapest.late_rate_pct}% late) in favor of lower delivery/risk exposure.
                  </li>
                )}
                {!withinBudget && (
                  <li className="text-rose-700 font-medium">
                    No supplier meets the {formatCurrency(budget)} cap for {quantity} units; consider reducing order quantity or increasing budget.
                  </li>
                )}
              </ul>
            </div>
          </div>

          {/* Alternative / Backup Panel */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0f2744]">
              <ShieldCheck className="w-4 h-4 text-teal-600" />
              Alternative Backup Option
            </div>
            {backup ? (
              <div className="space-y-3">
                <div>
                  <p className="font-bold text-lg text-[#0f2744]">{backup.supplier.supplier_name}</p>
                  <p className="text-xs text-slate-500">{backup.supplier.supplier_id} · {backup.supplier.country}</p>
                  <div className="mt-2"><RiskBadge level={backup.supplier.risk_level} /></div>
                </div>
                <div className="space-y-2 text-xs pt-2 border-t border-slate-100">
                  <div className="flex justify-between"><span className="text-slate-500">Est. Cost</span><strong className="font-mono">{formatCurrency(backup.estimatedCost)}</strong></div>
                  <div className="flex justify-between"><span className="text-slate-500">Cost Delta vs #1</span><strong className="font-mono">{formatCurrency(backup.estimatedCost - primary.estimatedCost)}</strong></div>
                  <div className="flex justify-between"><span className="text-slate-500">Late Rate</span><strong className="font-mono">{backup.supplier.late_rate_pct}%</strong></div>
                  <div className="flex justify-between"><span className="text-slate-500">Score</span><strong className="font-mono text-teal-700">{backup.compositeScore}/100</strong></div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">No backup candidate found.</p>
            )}
            <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500">
              Procurement managers must review and approve recommendations before issuing purchase orders.
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
