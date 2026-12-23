import type { ReactNode } from 'react'

interface KpiCardProps {
  title: string
  value: string
  subtitle?: string
  icon: ReactNode
  accent?: 'navy' | 'teal' | 'rose' | 'amber' | 'emerald'
  badge?: ReactNode
}

const ACCENT_BG: Record<NonNullable<KpiCardProps['accent']>, string> = {
  navy: 'bg-[#0f2744]/8 text-[#0f2744]',
  teal: 'bg-teal-50 text-teal-700',
  rose: 'bg-rose-50 text-rose-600',
  amber: 'bg-amber-50 text-amber-600',
  emerald: 'bg-emerald-50 text-emerald-600',
}

export function KpiCard({
  title,
  value,
  subtitle,
  icon,
  accent = 'teal',
  badge,
}: KpiCardProps) {
  return (
    <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-xs hover:shadow-sm transition-shadow">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            {title}
          </p>
          <p className="mt-2 text-2xl font-bold text-[#0f2744] tracking-tight truncate">
            {value}
          </p>
        </div>
        <div className={`p-2.5 rounded-lg shrink-0 ${ACCENT_BG[accent]}`}>{icon}</div>
      </div>
      {(subtitle || badge) && (
        <div className="mt-3 flex items-center justify-between gap-2">
          {subtitle && <p className="text-xs text-slate-500 truncate">{subtitle}</p>}
          {badge}
        </div>
      )}
    </div>
  )
}
