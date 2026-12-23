import { Download, FileSpreadsheet, FileText } from 'lucide-react'
import { Badge } from '../components/Badge'
import { DataNotice } from '../components/DataNotice'
import { realData } from '../services/dataStore'
import { downloadCsv, downloadTextReport, formatCurrency } from '../utils/format'

export function Reports() {
  const reportDate = new Date().toISOString().slice(0, 19).replace('T', ' ')

  const buildExecutiveSummary = () => {
    const s = realData.summary
    return [
      'PROCUREX — EXECUTIVE PROCUREMENT ANALYSIS REPORT',
      `Generated At: ${reportDate}`,
      `Data Snapshot: ${realData.generated_at}`,
      'Sources: World Bank Pink Sheet (Monthly), suppliers.csv, purchase_orders.csv, deliveries.csv, DataCo',
      '------------------------------------------------------------------------',
      `Total Procurement Spend: ${formatCurrency(s.total_spend)}`,
      `Total Suppliers: ${s.total_suppliers} (Low: ${s.low_risk_suppliers}, Medium: ${s.medium_risk_suppliers}, High: ${s.high_risk_suppliers})`,
      `Total Purchase Orders: ${s.total_purchase_orders} (${s.po_date_range.min} to ${s.po_date_range.max})`,
      `Delivery Performance: ${s.on_time_deliveries} On Time / ${s.late_deliveries} Late (${s.overall_late_rate_pct}% late)`,
      `Average Heuristic Risk Score: ${s.avg_heuristic_risk_score} / 100`,
      '------------------------------------------------------------------------',
      'ASSUMPTIONS & LIMITATIONS:',
      '- World Bank Pink Sheet contains Iron ore (cfr spot) as upstream Steel proxy.',
      '- Numeric risk scores are heuristic baselines; ML models (LSTM/XGBoost/RF/SHAP) pending Stage 4.',
      '- DataCo Supply Chain statistics represent shipment-level retail logistics (non-automotive).',
      '- Financial and quality rating columns are absent from suppliers.csv and not fabricated.',
    ].join('\n')
  }

  const cards = [
    {
      title: 'Procurement Executive Summary',
      desc: 'KPI overview, supplier breakdown, data sources, and documented assumptions.',
      type: 'TXT / Printable Report',
      action: () => downloadTextReport('procurex_executive_report.txt', buildExecutiveSummary()),
      btn: 'Download Summary',
      icon: FileText,
    },
    {
      title: 'Supplier Risk & Performance Report',
      desc: 'All 500 suppliers with risk tiers, heuristic scores, late rates, and avg delays.',
      type: 'CSV Export',
      action: () =>
        downloadCsv(
          'procurex_supplier_risk_report.csv',
          realData.suppliers as unknown as Record<string, unknown>[]
        ),
      btn: 'Download CSV',
      icon: FileSpreadsheet,
    },
    {
      title: 'Commodity Historical Prices (Aluminum & Copper)',
      desc: '84 monthly World Bank Pink Sheet observations for aluminum pricing.',
      type: 'CSV Export',
      action: () =>
        downloadCsv(
          'procurex_aluminum_prices.csv',
          realData.commodities.series.Aluminum as unknown as Record<string, unknown>[]
        ),
      btn: 'Download CSV',
      icon: FileSpreadsheet,
    },
    {
      title: 'Purchase Orders Snapshot Report',
      desc: 'Sample of 150 purchase orders with supplier, quantity, unit price, and delivery status.',
      type: 'CSV Export',
      action: () =>
        downloadCsv(
          'procurex_purchase_orders_report.csv',
          realData.purchase_orders as unknown as Record<string, unknown>[]
        ),
      btn: 'Download CSV',
      icon: FileSpreadsheet,
    },
    {
      title: 'Monthly Procurement Spend Report',
      desc: 'Aggregated monthly spend, PO counts, and late delivery rate trends.',
      type: 'CSV Export',
      action: () =>
        downloadCsv(
          'procurex_monthly_spend.csv',
          realData.monthly_spend as unknown as Record<string, unknown>[]
        ),
      btn: 'Download CSV',
      icon: FileSpreadsheet,
    },
    {
      title: 'DataCo Shipping Mode Benchmark',
      desc: 'Shipment-level late delivery statistics across 180.5k retail logistics records.',
      type: 'CSV Export',
      action: () =>
        downloadCsv(
          'procurex_dataco_shipping_modes.csv',
          realData.dataco_summary.shipping_modes as unknown as Record<string, unknown>[]
        ),
      btn: 'Download CSV',
      icon: FileSpreadsheet,
    },
  ]

  return (
    <div className="space-y-6">
      <DataNotice variant="info" title="Downloadable Reports & Exports">
        Every export below is generated directly from your verified workspace datasets with
        transparent metadata and documented limitations. Server-side formatted PDF reports
        (ReportLab) will be added in Stage 6/7 via FastAPI.
      </DataNotice>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {cards.map((c) => {
          const Icon = c.icon
          return (
            <div
              key={c.title}
              className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="p-2.5 rounded-lg bg-[#0f2744]/8 text-[#0f2744]">
                    <Icon className="w-5 h-5" />
                  </div>
                  <Badge variant="teal">{c.type}</Badge>
                </div>
                <h3 className="text-base font-semibold text-[#0f2744]">{c.title}</h3>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">{c.desc}</p>
              </div>
              <button
                onClick={c.action}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0f2744] hover:bg-[#1a3b63] text-white py-2 text-xs font-semibold transition-colors"
              >
                <Download className="w-3.5 h-3.5" /> {c.btn}
              </button>
            </div>
          )
        })}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-[#0f2744] mb-2">
          Live Preview — Executive Report Text
        </h3>
        <pre className="text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-4 overflow-x-auto leading-relaxed">
          {buildExecutiveSummary()}
        </pre>
      </div>
    </div>
  )
}
