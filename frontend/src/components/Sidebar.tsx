import {
  Activity,
  BarChart3,
  BrainCircuit,
  ClipboardList,
  Compass,
  Database,
  FileText,
  FlaskConical,
  GitCompare,
  LayoutDashboard,
  ShieldAlert,
  TrendingUp,
  X,
  Truck,
} from 'lucide-react'
import type { PageId } from '../types'

interface NavItem {
  id: PageId
  label: string
  group: string
  icon: typeof LayoutDashboard
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Executive Dashboard', group: 'Overview', icon: LayoutDashboard },
  { id: 'forecasting', label: 'Material Price Forecasting', group: 'Predict', icon: TrendingUp },
  {id: 'shipment-risk-prediction',label: 'Shipment Risk Prediction',group: 'Predict',icon: Truck},
  { id: 'supplier-risk', label: 'Supplier Risk Analysis', group: 'Predict', icon: ShieldAlert },
  { id: 'supplier-comparison', label: 'Supplier Comparison', group: 'Recommend', icon: GitCompare },
  { id: 'decision-engine', label: 'Decision Engine', group: 'Recommend', icon: Compass },
  { id: 'simulation', label: 'What-If Simulation', group: 'Stress-Test', icon: FlaskConical },
  { id: 'baseline-comparison', label: 'Baseline Comparison', group: 'Stress-Test', icon: BarChart3 },
  { id: 'explainable-ai', label: 'Explainable AI', group: 'Explain', icon: BrainCircuit },
  { id: 'purchase-orders', label: 'Purchase Orders', group: 'Operations', icon: ClipboardList },
  { id: 'monitoring', label: 'Data & Monitoring', group: 'Operations', icon: Database },
  { id: 'reports', label: 'Reports & Exports', group: 'Operations', icon: FileText },
]

interface SidebarProps {
  activePage: PageId
  onNavigate: (page: PageId) => void
  open: boolean
  onClose: () => void
  backendOnline: boolean
}

export function Sidebar({ activePage, onNavigate, open, onClose, backendOnline }: SidebarProps) {
  const groups = ['Overview', 'Predict', 'Recommend', 'Stress-Test', 'Explain', 'Operations']

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 backdrop-blur-[1px] lg:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#0f2744] text-slate-100 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-teal-500/20 border border-teal-400/40 flex items-center justify-center">
                <Activity className="w-4 h-4 text-teal-300" />
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight text-white leading-none">
                  Procure<span className="text-teal-400">X</span>
                </h1>
                <p className="text-[10px] text-slate-300/80 uppercase tracking-wider mt-0.5">
                  Automotive AI Suite
                </p>
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="lg:hidden text-slate-300 hover:text-white p-1"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {groups.map((group) => (
            <div key={group}>
              <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-teal-300/70">
                {group}
              </p>
              <div className="space-y-0.5">
                {NAV_ITEMS.filter((i) => i.group === group).map((item) => {
                  const Icon = item.icon
                  const active = activePage === item.id
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        onNavigate(item.id)
                        onClose()
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors text-left ${
                        active
                          ? 'bg-teal-500/20 text-white border border-teal-400/30 shadow-xs'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-teal-300' : 'text-slate-400'}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10 text-xs">
          <div className="flex items-center gap-2 bg-white/5 rounded-lg px-3 py-2.5">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                backendOnline ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
              }`}
            />
            <div className="min-w-0">
              <p className="font-medium text-white truncate">
                {backendOnline ? 'FastAPI Connected' : 'Local Dataset Mode'}
              </p>
              <p className="text-[10px] text-slate-300/80 truncate">
                {backendOnline ? 'Live backend endpoint ready' : 'Real workspace snapshots active'}
              </p>
            </div>
          </div>
        </div>
      </aside>
    </>
  )
}
