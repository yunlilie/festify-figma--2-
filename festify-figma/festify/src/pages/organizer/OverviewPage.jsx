import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, CalendarDays, Eye, MousePointerClick, Plus, Star } from 'lucide-react'
import Button from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/Badge'
import { Spinner, ErrorState, EmptyState } from '@/components/ui/States'
import { Kpi, Delta, RangeSelect, ComboChart, ChartLegend, InsightCard, DateBox, trend } from '@/components/dashboard/DashWidgets'
import { useAsync } from '@/hooks/useAsync'
import { useAuth } from '@/context/AuthContext'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { getOrganizerOverview } from '@/services/statsService'
import { formatNumber, formatPercent, formatShortDate } from '@/utils/format'

/** Blok KPI + grafik + insight — dipakai Overview dan Laporan. */
export function PerformanceBlock({ data, days, eventId, onEventChange, events }) {
  const { totals, series } = data
  const drafts = totals.events - totals.published
  return (
    <>
      <div className="kpi-grid">
        <Kpi dark label="Event aktif" value={formatNumber(totals.published)} icon={CalendarDays}>
          <span className="kpi__accent">{formatNumber(drafts)} draft</span>
          <span className="kpi__muted">dari {formatNumber(totals.events)} event</span>
        </Kpi>
        <Kpi label="Rating event" value={totals.average_rating ? totals.average_rating.toFixed(1).replace('.', ',') : '–'} icon={Star} tone="amber">
          <span className="kpi__muted">/ 5,0</span>
          <span className="kpi__muted">dari {formatNumber(totals.reviews)} ulasan</span>
        </Kpi>
        <Kpi label="Total views" value={formatNumber(totals.views)} icon={Eye}>
          <Delta value={trend(series, 'views')} suffix={`vs ${Math.floor(days / 2)} hari sebelumnya`} />
        </Kpi>
        <Kpi label="Tingkat klik tiket" value={formatPercent(totals.ctr)} icon={MousePointerClick} tone="violet">
          <Delta value={trend(series, 'ticket_clicks')} suffix={`${formatNumber(totals.ticket_clicks)} klik tiket`} />
        </Kpi>
      </div>

      <div className="perf-grid">
        <section className="card perf-card">
          <div className="card__head" style={{ marginBottom: 8 }}>
            <div>
              <h2 className="card__title">Ringkasan event</h2>
              <p className="text-xs text-muted">Lihat bagaimana audiens menemukan dan berinteraksi dengan event Anda.</p>
            </div>
            {events && (
              <select className="select select--sm" value={eventId} onChange={(e) => onEventChange(e.target.value)} aria-label="Pilih event">
                <option value="">Semua event</option>
                {events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
              </select>
            )}
          </div>
          <ChartLegend />
          <ComboChart data={series} />
        </section>
        <InsightCard ctr={totals.ctr} clicks={totals.ticket_clicks} views={totals.views} />
      </div>
    </>
  )
}

export default function OverviewPage() {
  useDocumentTitle('Overview event')
  const { user } = useAuth()
  const [days, setDays] = useState(30)
  const [eventId, setEventId] = useState('')
  const ov = useAsync(() => getOrganizerOverview(user.id, { days, eventId }), [user.id, days, eventId])
  const all = useAsync(() => getOrganizerOverview(user.id, { days: 1 }), [user.id])

  const events = all.data?.perEvent || []
  const now = Date.now()
  const upcoming = events.filter((e) => new Date(e.end_date || e.start_date) >= now).sort((a, b) => new Date(a.start_date) - new Date(b.start_date))
  const past = events.filter((e) => new Date(e.end_date || e.start_date) < now).sort((a, b) => new Date(b.start_date) - new Date(a.start_date))
  const latest = [...upcoming, ...past]

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Overview event</h1>
          <p>Pantau performa, kenali audiens, dan buat momen yang berkesan.</p>
        </div>
        <div className="row">
          <RangeSelect days={days} onChange={setDays} series={ov.data?.series} />
          <Button variant="accent" to="/organizer/events/new"><Plus /> Buat event baru</Button>
        </div>
      </div>

      {ov.loading && !ov.data ? <Spinner /> : ov.error ? <ErrorState message={ov.error} onRetry={ov.reload} /> : !all.loading && !events.length ? (
        <div className="card">
          <EmptyState icon={CalendarDays} title="Belum ada event" description="Buat event pertama Anda. Simpan sebagai draft dulu, lalu terbitkan setelah semua data lengkap." action={<Button variant="accent" to="/organizer/events/new"><Plus /> Buat event baru</Button>} />
        </div>
      ) : (
        <div className="stack-lg" style={{ gap: 'var(--sp-5)' }}>
          <PerformanceBlock data={ov.data} days={days} eventId={eventId} onEventChange={setEventId} events={events} />

          <section className="card card--flush">
            <div className="card__head" style={{ padding: 'var(--sp-5) var(--sp-6) 0', marginBottom: 'var(--sp-4)' }}>
              <h2 className="card__title row" style={{ gap: 10 }}>Event Anda <span className="count-pill">{events.length}</span></h2>
              <Link to="/organizer/events" className="text-link">Lihat semua event <ArrowRight aria-hidden="true" /></Link>
            </div>
            <div className="table-wrap">
              <table className="table table--dash">
                <thead>
                  <tr><th>Nama event</th><th>Jadwal</th><th>Status</th><th>Klik tiket</th><th>Views</th><th><span className="sr-only">Buka</span></th></tr>
                </thead>
                <tbody>
                  {latest.slice(0, 5).map((e) => (
                    <tr key={e.id}>
                      <td>
                        <div className="row" style={{ flexWrap: 'nowrap' }}>
                          <DateBox iso={e.start_date} />
                          <div>
                            <strong style={{ display: 'block' }}>{e.title}</strong>
                            <span className="text-xs text-muted">{e.category?.name}</span>
                          </div>
                        </div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{formatShortDate(e.start_date)} {new Date(e.start_date).getFullYear()}</td>
                      <td><StatusBadge status={e.status} archived={e.archived_at} /></td>
                      <td>{e.status === 'draft' ? '—' : formatNumber(e.total_ticket_clicks)}</td>
                      <td>{e.status === 'draft' ? '—' : formatNumber(e.total_views)}</td>
                      <td><Link className="icon-link" to={`/organizer/events/${e.id}/edit`} aria-label={`Kelola ${e.title}`}><ArrowUpRight /></Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </>
  )
}
