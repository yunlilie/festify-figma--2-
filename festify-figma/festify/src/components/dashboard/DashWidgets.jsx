import { useState } from 'react'
import { ArrowDownRight, ArrowUpRight, CalendarDays, ChevronDown } from 'lucide-react'
import { formatNumber, formatPercent } from '@/utils/format'

const TZ = 'Asia/Jakarta'
const fmtDay = (iso, opts = { day: 'numeric', month: 'short' }) =>
  new Intl.DateTimeFormat('id-ID', { ...opts, timeZone: TZ }).format(new Date(iso))

/** Perubahan paruh kedua periode dibanding paruh pertama (dalam %). null bila tidak bisa dihitung. */
export function trend(series = [], key) {
  if (series.length < 4) return null
  const mid = Math.floor(series.length / 2)
  const a = series.slice(0, mid).reduce((s, d) => s + (d[key] || 0), 0)
  const b = series.slice(mid).reduce((s, d) => s + (d[key] || 0), 0)
  if (!a) return null
  return ((b - a) / a) * 100
}

export function Delta({ value, suffix }) {
  if (value == null || !Number.isFinite(value)) return <span className="kpi__muted">{suffix}</span>
  const up = value >= 0
  const Icon = up ? ArrowUpRight : ArrowDownRight
  return (
    <>
      <span className={`kpi__delta ${up ? '' : 'is-down'}`}><Icon aria-hidden="true" /> {formatPercent(Math.abs(value))}</span>
      <span className="kpi__muted">{suffix}</span>
    </>
  )
}

export function Kpi({ label, value, icon: Icon, tone = 'pink', dark, children }) {
  return (
    <div className={`kpi ${dark ? 'kpi--dark' : ''}`}>
      <div className="kpi__top">
        <span>{label}</span>
        <span className={`kpi__icon kpi__icon--${dark ? 'dark' : tone}`}><Icon aria-hidden="true" /></span>
      </div>
      <b className="kpi__value">{value}</b>
      <div className="kpi__foot">{children}</div>
    </div>
  )
}

export const RANGE_OPTIONS = [7, 14, 30]

export function RangeSelect({ days, onChange, series }) {
  const label = series?.length ? `${fmtDay(series[0].date, { day: 'numeric', month: 'short' })} – ${fmtDay(series.at(-1).date, { day: 'numeric', month: 'long', year: 'numeric' })}` : `${days} hari terakhir`
  return (
    <label className="range-select">
      <CalendarDays aria-hidden="true" />
      <span className="range-select__label">{label}</span>
      <ChevronDown aria-hidden="true" />
      <select value={days} onChange={(e) => onChange(Number(e.target.value))} aria-label="Rentang waktu">
        {RANGE_OPTIONS.map((d) => <option key={d} value={d}>{d} hari terakhir</option>)}
      </select>
    </label>
  )
}

const niceMax = (v) => {
  if (v <= 0) return 4
  const p = 10 ** Math.floor(Math.log10(v))
  const n = Math.ceil(v / p)
  const step = n <= 2 ? 2 : n <= 4 ? 4 : n <= 5 ? 5 : n <= 8 ? 8 : 10
  return step * p
}

/** Grafik kombinasi: batang = klik tiket ×10, garis = views. */
export function ComboChart({ data = [] }) {
  const [hover, setHover] = useState(null)
  if (!data.length) return <p className="text-sm text-muted" style={{ padding: '40px 0', textAlign: 'center' }}>Belum ada data pada periode ini.</p>
  const W = 900, H = 260, L = 48, R = 12, T = 12, B = 30
  const max = niceMax(Math.max(...data.map((d) => Math.max(d.views, d.ticket_clicks * 10)), 1))
  const iw = W - L - R, ih = H - T - B
  const step = iw / data.length
  const x = (i) => L + step * i + step / 2
  const y = (v) => T + ih - (v / max) * ih
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(max * t))
  const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i)},${y(d.views)}`).join(' ')
  const area = `${line} L${x(data.length - 1)},${T + ih} L${x(0)},${T + ih} Z`
  const bw = Math.min(18, step * 0.5)
  const every = Math.ceil(data.length / 7)
  const hv = hover != null ? data[hover] : null
  return (
    <div className="combo">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Grafik views dan klik tiket per hari" onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="combo-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#c2185b" stopOpacity=".14" /><stop offset="1" stopColor="#c2185b" stopOpacity="0" /></linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#ece8f1" />
            <text x={L - 10} y={y(t) + 4} textAnchor="end" className="chart__axis">{formatNumber(t)}</text>
          </g>
        ))}
        {data.map((d, i) => (
          <g key={d.date} onMouseEnter={() => setHover(i)}>
            <rect x={L + step * i} y={T} width={step} height={ih} fill={hover === i ? '#f6f3fa' : 'transparent'} />
            <rect x={x(i) - bw / 2} y={y(d.ticket_clicks * 10)} width={bw} height={Math.max(0, T + ih - y(d.ticket_clicks * 10))} rx="3" fill="#f5b041" opacity={hover == null || hover === i ? 1 : 0.55} />
          </g>
        ))}
        <path d={area} fill="url(#combo-area)" pointerEvents="none" />
        <path d={line} fill="none" stroke="#c2185b" strokeWidth="2.2" strokeLinejoin="round" pointerEvents="none" />
        {data.map((d, i) => (i === hover || i === 0 || i === data.length - 1 || i % every === 0) && (
          <circle key={d.date} cx={x(i)} cy={y(d.views)} r={hover === i ? 5 : 3} fill="#fff" stroke="#c2185b" strokeWidth="2" pointerEvents="none" />
        ))}
        {data.map((d, i) => (i % every === 0 || i === data.length - 1) && (
          <text key={d.date} x={x(i)} y={H - 8} textAnchor="middle" className="chart__axis">{fmtDay(d.date)}</text>
        ))}
      </svg>
      {hv && (
        <div className="combo__tip" style={{ left: `${Math.min(78, Math.max(2, (x(hover) / W) * 100 - 8))}%` }}>
          <strong>{fmtDay(hv.date, { weekday: 'short', day: 'numeric', month: 'short' })}</strong>
          <span><i style={{ background: '#c2185b' }} /> Views: {formatNumber(hv.views)}</span>
          <span><i style={{ background: '#f5b041' }} /> Klik tiket: {formatNumber(hv.ticket_clicks)}</span>
        </div>
      )}
    </div>
  )
}

export function ChartLegend() {
  return (
    <div className="chart__legend">
      <span><i style={{ background: '#c2185b', height: 3, width: 16 }} /> Views</span>
      <span><i style={{ background: '#f5b041' }} /> Klik tiket (×10)</span>
    </div>
  )
}

export function InsightCard({ ctr, clicks, views }) {
  return (
    <div className="insight">
      <span className="insight__kicker">Audience insight</span>
      <h3>Makin dilihat,<br />makin diminati.</h3>
      <b className="insight__value">{formatPercent(ctr)}</b>
      <span className="insight__label">tingkat klik tiket</span>
      <p>{formatNumber(clicks)} klik tiket dari {formatNumber(views)} views. Terus bagikan event Anda untuk menjangkau lebih banyak audiens.</p>
    </div>
  )
}

export function DateBox({ iso }) {
  const d = new Date(iso)
  return (
    <span className="datebox">
      <b>{new Intl.DateTimeFormat('id-ID', { day: '2-digit', timeZone: TZ }).format(d)}</b>
      <small>{new Intl.DateTimeFormat('id-ID', { month: 'short', timeZone: TZ }).format(d).replace('.', '').toUpperCase()}</small>
    </span>
  )
}
