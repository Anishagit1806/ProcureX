import { AlertTriangle, Info, Database } from 'lucide-react'
import type { ReactNode } from 'react'

export function DataNotice({
  variant = 'info',
  title,
  children,
}: {
  variant?: 'info' | 'warning' | 'real'
  title: string
  children: ReactNode
}) {
  const styles = {
    info: 'bg-slate-50 border-slate-200 text-slate-700',
    warning: 'bg-amber-50/80 border-amber-200 text-amber-900',
    real: 'bg-teal-50/70 border-teal-200 text-teal-900',
  }
  const Icon = variant === 'warning' ? AlertTriangle : variant === 'real' ? Database : Info
  return (
    <div className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs leading-relaxed ${styles[variant]}`}>
      <Icon className="w-4 h-4 shrink-0 mt-0.5 opacity-80" />
      <div>
        <span className="font-semibold">{title}: </span>
        {children}
      </div>
    </div>
  )
}
