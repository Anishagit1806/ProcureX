import { Menu, RefreshCw } from 'lucide-react'
import { NAV_ITEMS } from './Sidebar'
import { Badge } from './Badge'
import type { PageId } from '../types'

interface HeaderProps {
  activePage: PageId
  onOpenMenu: () => void
  backendOnline: boolean
  onRefreshBackend: () => void
  checkingBackend: boolean
}

export function Header({
  activePage,
  onOpenMenu,
  backendOnline,
  onRefreshBackend,
  checkingBackend,
}: HeaderProps) {
  const current = NAV_ITEMS.find((i) => i.id === activePage)

  return (
    <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 lg:px-8 py-3.5">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onOpenMenu}
            className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-[#0f2744] truncate">
              {current?.label ?? 'ProcureX'}
            </h2>
            <p className="text-[11px] text-slate-500 hidden sm:block tracking-wide">
              PREDICT &rarr; RECOMMEND &rarr; STRESS-TEST &rarr; SIMULATE &rarr; EXPLAIN
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Badge variant={backendOnline ? 'teal' : 'amber'}>
            {backendOnline ? 'LIVE FASTAPI' : 'OFFLINE BACKEND • REAL DATA SNAPSHOT'}
          </Badge>
          <button
            onClick={onRefreshBackend}
            disabled={checkingBackend}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            title="Re-check FastAPI backend connection"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingBackend ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Check API</span>
          </button>
        </div>
      </div>
    </header>
  )
}
