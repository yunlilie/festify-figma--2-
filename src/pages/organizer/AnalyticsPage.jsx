import { useState } from 'react'
import { Spinner, ErrorState, EmptyState } from '@/components/ui/States'
import { RangeSelect } from '@/components/dashboard/DashWidgets'
import { PerformanceBlock } from './OverviewPage'
import { useAsync } from '@/hooks/useAsync'
import { useAuth } from '@/context/AuthContext'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { getOrganizerOverview } from '@/services/statsService'
import { formatNumber, formatPercent } from '@/utils/format'

export default function AnalyticsPage() {
  useDocumentTitle('Analitik event')
  const { user } = useAuth()
  const [days, setDays] = useState(30)
  const [eventId, setEventId] = useState('')
  const ov = useAsync(() => getOrganizerOverview(user.id, { days, eventId }), [user.id, days, eventId])
  const all = useAsync(() => getOrganizerOverview(user.id, { days: 1 }), [user.id])
  const events = all.data?.perEvent || []

  const per = [...(ov.data?.perEvent || [])].filter((e) => e.status !== 'draft').sort((a, b) => b.total_views - a.total_views)
  const top = per.slice(0, 6)
  const max = Math.max(1, ...top.map((e) => e.total_views))
  const t = ov.data?.totals

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Analitik event</h1>
          <p>Kenali performa event dan perilaku audiens Anda. Views dihitung maksimal sekali per pengunjung per hari.</p>
        </div>
        <RangeSelect days={days} onChange={setDays} series={ov.data?.series} />
      </div>

      {ov.loading && !ov.data ? <Spinner /> : ov.error ? <ErrorState message={ov.error} onRetry={ov.reload} /> : !events.length && !all.loading ? (
        <div className="card"><EmptyState title="Belum ada data" description="Statistik muncul setelah event Anda diterbitkan dan dikunjungi." /></div>
      ) : (
        <div className="stack-lg" style={{ gap: 'var(--sp-5)' }}>
          <PerformanceBlock data={ov.data} days={days} eventId={eventId} onEventChange={setEventId} events={events} />

          <div className="perf-pair">
            <section className="card perf-card">
              <h2 className="card__title">Performa per event</h2>
              <p className="text-xs text-muted" style={{ marginTop: 4 }}>Total views tiap event yang sudah terbit.</p>
              <div className="bar-list">
                {!top.length ? <p className="text-sm text-muted">Belum ada event terbit.</p> : top.map((e, i) => (
                  <div key={e.id} className="bar-list__row">
                    <div className="row-between"><span>{e.title}</span><b>{formatNumber(e.total_views)}</b></div>
                    <i><span style={{ width: `${(e.total_views / max) * 100}%`, background: i % 2 ? 'var(--c-amber-400)' : 'var(--accent)' }} /></i>
                  </div>
                ))}
              </div>
            </section>
            <section className="card perf-card">
              <h2 className="card__title">Overview penonton</h2>
              <p className="text-xs text-muted" style={{ marginTop: 4 }}>Dari perhatian menjadi interaksi yang bermakna.</p>
              <div className="audience">
                <div><b>{formatNumber(t.views)}</b><span>Total views</span></div>
                <div><b>{formatNumber(t.favorites)}</b><span>Disimpan ke favorit</span></div>
                <div><b>{formatNumber(t.ticket_clicks)}</b><span>Klik tiket</span></div>
                <div className="audience__hl"><b>{formatPercent(t.ctr)}</b><span>Tingkat klik tiket</span></div>
              </div>
              <p className="text-xs text-muted">Dorong jangkauan dengan membagikan event Anda secara rutin.</p>
            </section>
          </div>

          <section className="card card--flush">
            <div className="card__head" style={{ padding: 'var(--sp-5) var(--sp-6) 0', marginBottom: 'var(--sp-4)' }}>
              <h2 className="card__title">Detail per event</h2>
            </div>
            <div className="table-wrap">
              <table className="table table--dash">
                <thead><tr><th>Event</th><th>Views</th><th>Favorit</th><th>Ulasan</th><th>Rating</th><th>Klik tiket</th><th>CTR</th></tr></thead>
                <tbody>
                  {per.map((e) => (
                    <tr key={e.id}>
                      <td><strong>{e.title}</strong></td>
                      <td>{formatNumber(e.total_views)}</td>
                      <td>{formatNumber(e.total_favorites)}</td>
                      <td>{formatNumber(e.total_reviews)}</td>
                      <td>{e.total_reviews ? `${e.average_rating.toFixed(1).replace('.', ',')} ★` : '–'}</td>
                      <td>{formatNumber(e.total_ticket_clicks)}</td>
                      <td>{formatPercent(e.ctr)}</td>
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
