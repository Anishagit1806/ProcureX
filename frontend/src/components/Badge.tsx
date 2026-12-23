import type { ReactNode } from 'react'

type BadgeVariant = 'navy' | 'teal' | 'low' | 'medium' | 'high' | 'slate' | 'amber' | 'demo'

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  navy: 'bg-[#0f2744]/10 text-[#0f2744] border-[#0f2744]/20',
  teal: 'bg-teal-50 text-teal-700 border-teal-200',
  low: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  medium: 'bg-amber-50 text-amber-700 border-amber-200',
  high: 'bg-rose-50 text-rose-700 border-rose-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-300',
  demo: 'bg-violet-50 text-violet-700 border-violet-200',
}

export function Badge({
  children,
  variant = 'slate',
  className = '',
}: {
  children: ReactNode
  variant?: BadgeVariant
  className?: string
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  )
}

export function RiskBadge({ level }: { level: 'Low' | 'Medium' | 'High' | string }) {
  const variant: BadgeVariant =
    level === 'Low' ? 'low' : level === 'Medium' ? 'medium' : 'high'
  return <Badge variant={variant}>{level} Risk</Badge>
}
