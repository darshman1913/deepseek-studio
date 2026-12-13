import type { ButtonHTMLAttributes, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import './ui.css'

type Variant = 'primary' | 'default' | 'subtle' | 'danger'

export function Button(
  { variant = 'default', icon: Icon, loading, children, disabled, ...rest }:
  { variant?: Variant; icon?: LucideIcon; loading?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>
) {
  return (
    <button className={`btn btn-${variant}${loading ? ' is-loading' : ''}`} disabled={disabled || loading} {...rest}>
      {loading ? <span className="btn-spinner" aria-hidden /> : Icon && <Icon size={16} strokeWidth={2} />}
      {children && <span>{children}</span>}
    </button>
  )
}

export function IconButton(
  { icon: Icon, label, active, ...rest }:
  { icon: LucideIcon; label: string; active?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>
) {
  return (
    <button className={`iconbtn${active ? ' is-active' : ''}`} aria-label={label} title={label} {...rest}>
      <Icon size={16} strokeWidth={2} />
    </button>
  )
}

export function StatusDot({ tone }: { tone: 'ok' | 'warn' | 'bad' | 'idle' }) {
  return <span className={`dot dot-${tone}`} aria-hidden />
}

export function EmptyState(
  { icon: Icon, title, hint, action }:
  { icon: LucideIcon; title: string; hint?: string; action?: ReactNode }
) {
  return (
    <div className="empty">
      <div className="empty-icon"><Icon size={30} strokeWidth={1.5} /></div>
      <div className="empty-title">{title}</div>
      {hint && <div className="empty-hint">{hint}</div>}
      {action && <div className="empty-action">{action}</div>}
    </div>
  )
}

export function Segmented<T extends string>(
  { value, options, onChange }:
  { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }
) {
  return (
    <div className="segmented" role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value}
          className={value === o.value ? 'is-on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
