import { useMemo, useState } from 'react'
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
import { AlertTriangle, FlaskConical, ShieldAlert, TrendingUp } from 'lucide-react'
import { Badge } from '../components/Badge'
import { DataNotice } from '../components/DataNotice'
import { KpiCard } from '../components/KpiCard'
import { realData } from '../services/dataStore'
import { computeHistoricalBaselines, runMonteCarloSimulation } from '../utils/analytics'
import { formatCurrency } from '../utils/format'
import type { CommodityKey } from '../types'

const PRICE_PRESETS = [0, 5, 10, 20, 30]

export function WhatIfSimulation() {
  const [material, setMaterial] = useState<CommodityKey>('Rubber')
  const [quantity, setQuantity] = useState(2000)
  const [budget, setBudget] = useState(320000)
  const [priceShockPct, setPriceShockPct] = useState(10)
  const [disruptionProbPct, setDisruptionProbPct] = useState(20)
  const [backupPremiumPct, setBackupPremiumPct] = useState(12)
  const [delayDays, setDelayDays] = useState(7)

  const supplierCat = material === 'Rubber' ? 'Rubber' : 'Metal'
  const baseSupplier = useMemo(
    () => realData.suppliers.find((s) => s.commodity === supplierCat && s.risk_level === 'Low'),
    [supplierCat]
  )
  const baseUnitPrice = baseSupplier?.avg_unit_price ?? 120
  const wbVol = useMemo(
    () => computeHistoricalBaselines(realData.commodities.series[material], 1).monthlyVolatilityPct,
    [material]
  )

  const mc = useMemo(
    () =>
      runMonteCarloSimulation({
        baseUnitPrice,
        quantity,
        budgetLimit: budget,
        priceShockPct,
        volatilityPct: Math.max(4, wbVol),
        disruptionProbPct,
        backupPremiumPct,
        runs: 1000,
        seed: 2026,
      }),
    [baseUnitPrice, quantity, budget, priceShockPct, wbVol, disruptionProbPct, backupPremiumPct]
  )

  const scenarios = [
    { name: 'Optimistic', cost: mc.optimisticCost, delay: Math.max(0, Math.round(delayDays * 0.3)), color: '#10b981' },
    { name: 'Expected (MC Mean)', cost: mc.expectedCost, delay: Math.round(delayDays * (disruptionProbPct / 100) + 2), color: '#0d9488' },
    { name: 'P95 Stress', cost: mc.p95Cost, delay: delayDays, color: '#f59e0b' },
    { name: 'Worst Case', cost: mc.worstCaseCost, delay: delayDays + 6, color: '#e11d48' },
  ]

  return (
    <div className="space-y-6">
      <DataNotice variant="warning" title="Probabilistic Monte Carlo Simulation (Client-Side)">
        Runs 1,000 reproducible Monte Carlo trials combining your chosen price shock, historical
        24-month World Bank commodity volatility ({wbVol}%), supplier disruption probability, and
        backup supplier price premium. Clearly distinguishes historical volatility from simulated
        what-if assumptions.
      </DataNotice>

      {/* Scenario Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0f2744]">
            <FlaskConical className="w-4 h-4 text-teal-600" />
            Price Shock &amp; Supplier Disruption Controls
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PRICE_PRESETS.map((pct) => (
              <button
                key={pct}
                onClick={() => setPriceShockPct(pct)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border ${
                  priceShockPct === pct
                    ? 'bg-[#0f2744] text-white border-[#0f2744]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {pct === 0 ? 'Base (0%)' : `+${pct}% Shock`}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
          <label className="space-y-1 font-medium text-slate-600">
            Material
            <select
              value={material}
              onChange={(e) => setMaterial(e.target.value as CommodityKey)}
              className="w-full mt-1 border border-slate-200 rounded-lg px-2.5 py-2 text-sm bg-white"
            >
              <option value="Rubber">Rubber</option>
              <option value="Aluminum">Aluminum</option>
              <option value="Copper">Copper</option>
              <option value="Steel">Steel</option>
            </select>
          </label>

          <label className="space-y-1 font-medium text-slate-600">
            Order Qty
            <input
              type="number"
              min={100}
              step={100}
              value={quantity}
              onChange={(e) => setQuantity(Math.max(100, Number(e.target.value) || 100))}
              className="w-full mt-1 border border-slate-200 rounded-lg px-2.5 py-2 text-sm font-mono"
            />
          </label>

          <label className="space-y-1 font-medium text-slate-600">
            Budget Limit ($)
            <input
              type="number"
              min={50000}
              step={10000}
              value={budget}
              onChange={(e) => setBudget(Math.max(50000, Number(e.target.value) || 50000))}
              className="w-full mt-1 border border-slate-200 rounded-lg px-2.5 py-2 text-sm font-mono"
            />
          </label>

          <label className="space-y-1 font-medium text-slate-600">
            Custom Shock: <strong className="text-teal-700">{priceShockPct}%</strong>
            <input
              type="range"
              min={-15}
              max={45}
              value={priceShockPct}
              onChange={(e) => setPriceShockPct(Number(e.target.value))}
              className="w-full accent-teal-600 mt-2"
            />
          </label>

          <label className="space-y-1 font-medium text-slate-600">
            Disruption Prob: <strong className="text-rose-600">{disruptionProbPct}%</strong>
            <input
              type="range"
              min={0}
              max={80}
              value={disruptionProbPct}
              onChange={(e) => setDisruptionProbPct(Number(e.target.value))}
              className="w-full accent-rose-600 mt-2"
            />
          </label>

          <label className="space-y-1 font-medium text-slate-600">
            Backup Prem / Delay
            <div className="flex gap-1.5 mt-1">
              <input
                type="number"
                min={0}
                max={50}
                value={backupPremiumPct}
                onChange={(e) => setBackupPremiumPct(Math.max(0, Number(e.target.value) || 0))}
                className="w-1/2 border border-slate-200 rounded-lg px-2 py-2 text-xs font-mono"
                title="Backup Supplier Price Premium %"
              />
              <input
                type="number"
                min={0}
                max={45}
                value={delayDays}
                onChange={(e) => setDelayDays(Math.max(0, Number(e.target.value) || 0))}
                className="w-1/2 border border-slate-200 rounded-lg px-2 py-2 text-xs font-mono"
                title="Simulated Delay Days"
              />
            </div>
          </label>
        </div>
      </div>

      {/* KPI Results */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="Expected Cost (1,000 Runs)"
          value={formatCurrency(mc.expectedCost)}
          subtitle={`Base: ${formatCurrency(baseUnitPrice * quantity)} (${baseSupplier?.supplier_name ?? 'N/A'})`}
          icon={<TrendingUp className="w-5 h-5" />}
          accent="navy"
          badge={<Badge variant="demo">SIMULATED</Badge>}
        />
        <KpiCard
          title="Budget Overrun Probability"
          value={`${mc.overrunProbabilityPct}%`}
          subtitle={`vs ${formatCurrency(budget)} cap`}
          icon={<ShieldAlert className="w-5 h-5" />}
          accent={mc.overrunProbabilityPct > 35 ? 'rose' : 'amber'}
        />
        <KpiCard
          title="Simulated Min / Max"
          value={formatCurrency(mc.maxCost, true)}
          subtitle={`Min: ${formatCurrency(mc.minCost, true)} · P95: ${formatCurrency(mc.p95Cost, true)}`}
          icon={<AlertTriangle className="w-5 h-5" />}
          accent="amber"
        />
        <KpiCard
          title="Worst-Case Delay Exposure"
          value={`+${delayDays + 6} days`}
          subtitle={`Combined shock + ${backupPremiumPct}% backup premium`}
          icon={<FlaskConical className="w-5 h-5" />}
          accent="rose"
        />
      </div>

      {/* Distribution & Scenario Comparison */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <h3 className="text-base font-semibold text-[#0f2744]">
            Monte Carlo Cost Distribution (1,000 Trials)
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Teal bars = within budget ({formatCurrency(budget)}); Rose bars = budget overrun
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={mc.histogram} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="bucket" tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip formatter={(val: number) => [`${val} runs`, 'Frequency']} />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {mc.histogram.map((bin, idx) => (
                    <Cell key={idx} fill={bin.overBudget ? '#e11d48' : '#0d9488'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
          <h3 className="text-base font-semibold text-[#0f2744]">Scenario Matrix</h3>
          <p className="text-xs text-slate-500">Optimistic vs Expected vs Stress Outcomes</p>
          <div className="space-y-3 pt-2">
            {scenarios.map((sc) => (
              <div key={sc.name} className="border border-slate-200 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">{sc.name}</span>
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: sc.color }}
                  />
                </div>
                <p className="text-lg font-bold text-[#0f2744] mt-1">{formatCurrency(sc.cost)}</p>
                <p className="text-[11px] text-slate-500">
                  Est. delay: +{sc.delay} days ·{' '}
                  {sc.cost > budget ? (
                    <span className="text-rose-600 font-semibold">Over budget by {formatCurrency(sc.cost - budget)}</span>
                  ) : (
                    <span className="text-emerald-600 font-semibold">Under budget</span>
                  )}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
