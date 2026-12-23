import { AlertTriangle, CheckCircle2, Database, RefreshCw, Server, Upload } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '../components/Badge'
import { DataNotice } from '../components/DataNotice'
import { KpiCard } from '../components/KpiCard'
import { realData } from '../services/dataStore'
import { formatNumber } from '../utils/format'
import type { BackendHealth } from '../types'

interface Props {
  backendOnline: boolean
  health: BackendHealth | null
  onRefreshBackend: () => void
  checkingBackend: boolean
}

export function DataMonitoring({ backendOnline, health, onRefreshBackend, checkingBackend }: Props) {
  const [uploadMsg, setUploadMsg] = useState<string | null>(null)

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadMsg(
      backendOnline
        ? `Selected "${file.name}" (${Math.round(file.size / 1024)} KB). Upload endpoint (/api/datasets/upload) will be wired in Stage 3 ETL.`
        : `Selected "${file.name}". Backend is offline — start FastAPI in Stage 2/3 to run server-side validation and PostgreSQL ingestion.`
    )
  }

  return (
    <div className="space-y-6">
      <DataNotice variant="real" title="Continuous Data & System Monitoring">
        Displays real status of every file discovered in `c:\Users\anish\ProcureX\dataset\` and
        live connectivity to FastAPI. World Bank Pink Sheet files are treated strictly as historical
        series — never as live market feeds.
      </DataNotice>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="Backend API Status"
          value={backendOnline ? 'Online' : 'Offline'}
          subtitle={backendOnline ? 'FastAPI responding on :8000' : 'Start uvicorn app.main:app'}
          icon={<Server className="w-5 h-5" />}
          accent={backendOnline ? 'emerald' : 'amber'}
        />
        <KpiCard
          title="Datasets Verified"
          value={`${realData.dataset_inventory.filter((d) => d.status === 'loaded').length} / ${realData.dataset_inventory.length}`}
          subtitle="1 empty directory flagged"
          icon={<Database className="w-5 h-5" />}
          accent="teal"
        />
        <KpiCard
          title="PostgreSQL Config"
          value={health ? (health.database_configured ? 'Set in .env' : 'Missing') : 'Unknown'}
          subtitle="Docker Compose available"
          icon={<CheckCircle2 className="w-5 h-5" />}
          accent="navy"
        />
        <KpiCard
          title="Twelve Data API Key"
          value={health?.twelve_data_configured ? 'Configured' : 'Not Set'}
          subtitle="Backend-only secret (.env)"
          icon={<AlertTriangle className="w-5 h-5" />}
          accent="amber"
        />
      </div>

      {/* Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-[#0f2744]">Manual Refresh &amp; Dataset Upload</h3>
          <p className="text-xs text-slate-500">
            Re-ping FastAPI health or validate a CSV/Excel dataset file for Stage 3 ETL ingestion
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={onRefreshBackend}
            disabled={checkingBackend}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingBackend ? 'animate-spin' : ''}`} />
            Refresh API Status
          </button>
          <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f2744] hover:bg-[#1a3b63] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Select Dataset (CSV/XLSX)
            <input type="file" accept=".csv,.xlsx,.xls" onChange={handleFileSelect} className="hidden" />
          </label>
        </div>
        {uploadMsg && (
          <p className="w-full text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2">
            {uploadMsg}
          </p>
        )}
      </div>

      {/* Dataset Inventory Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-[#0f2744]">Workspace Dataset Inventory</h3>
            <p className="text-xs text-slate-500">Snapshot generated: {realData.generated_at}</p>
          </div>
          <Badge variant="teal">REAL WORKSPACE AUDIT</Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 text-left">Dataset</th>
                <th className="px-4 py-3 text-left">Source Path</th>
                <th className="px-4 py-3 text-right">Records</th>
                <th className="px-4 py-3 text-left">Coverage</th>
                <th className="px-4 py-3 text-left">Origin</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-left">Notes / Warnings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {realData.dataset_inventory.map((d) => (
                <tr key={d.path} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-semibold text-[#0f2744]">{d.name}</td>
                  <td className="px-4 py-3 font-mono text-[11px] text-slate-500">{d.path}</td>
                  <td className="px-4 py-3 text-right font-mono">{formatNumber(d.records)}</td>
                  <td className="px-4 py-3 text-xs text-slate-700">{d.coverage}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{d.source_type}</td>
                  <td className="px-4 py-3">
                    <Badge variant={d.status === 'loaded' ? 'low' : 'amber'}>
                      {d.status === 'loaded' ? 'Loaded' : 'Empty / Missing'}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{d.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
