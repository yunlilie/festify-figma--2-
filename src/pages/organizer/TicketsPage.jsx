import { ExternalLink, Link2Off, MousePointerClick, Pencil, Ticket, Eye } from 'lucide-react'
import Button from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/Badge'
import { Spinner, ErrorState, EmptyState } from '@/components/ui/States'
import { Kpi, DateBox } from '@/components/dashboard/DashWidgets'
import { useAsync } from '@/hooks/useAsync'
import { useAuth } from '@/context/AuthContext'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { getOrganizerOverview } from '@/services/statsService'
import { formatNumber, formatPercent, formatPrice } from '@/utils/format'

const host = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export default function TicketsPage() {
  useDocumentTitle('Tiket')
  const { user } = useAuth()
  const ov = useAsync(() => getOrganizerOverview(user.id, { days: 30 }), [user.id])

  if (ov.loading) return <Spinner />
  if (ov.error) return <ErrorState message={ov.error} onRetry={ov.reload} />
  const { totals, perEvent } = ov.data
  const missing = perEvent.filter((e) => !e.ticket_url).length
  const rows = [...perEvent].sort((a, b) => b.total_ticket_clicks - a.total_ticket_clicks)

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Tiket</h1>
          <p>Penjualan tiket terjadi di situs resmi Anda. Di sini Anda memantau tautan tiket dan berapa kali pengunjung mengkliknya.</p>
        </div>
      </div>

      <div className="kpi-grid" style={{ marginBottom: 'var(--sp-5)' }}>
        <Kpi dark label="Klik tiket" value={formatNumber(totals.ticket_clicks)} icon={MousePointerClick}>
          <span className="kpi__muted">total semua event</span>
        </Kpi>
        <Kpi label="Tingkat klik tiket" value={formatPercent(totals.ctr)} icon={Ticket} tone="violet">
          <span className="kpi__muted">klik tiket ÷ views</span>
        </Kpi>
        <Kpi label="Total views" value={formatNumber(totals.views)} icon={Eye}>
          <span className="kpi__muted">halaman detail event</span>
        </Kpi>
        <Kpi label="Tanpa tautan tiket" value={formatNumber(missing)} icon={Link2Off} tone="amber">
          <span className="kpi__muted">{missing ? 'lengkapi sebelum terbit' : 'semua event lengkap'}</span>
        </Kpi>
      </div>

      <section className="card card--flush">
        <div className="card__head" style={{ padding: 'var(--sp-5) var(--sp-6) 0', marginBottom: 'var(--sp-4)' }}>
          <h2 className="card__title">Tautan tiket per event</h2>
        </div>
        {!rows.length ? (
          <EmptyState compact icon={Ticket} title="Belum ada event" description="Tautan tiket muncul setelah Anda membuat event." action={<Button variant="accent" to="/organizer/events/new">Buat event baru</Button>} />
        ) : (
          <div className="table-wrap">
            <table className="table table--dash">
              <thead>
                <tr><th>Event</th><th>Status</th><th>Harga</th><th>Tautan resmi</th><th>Klik tiket</th><th>Views</th><th>CTR</th><th><span className="sr-only">Aksi</span></th></tr>
              </thead>
              <tbody>
                {rows.map((e) => (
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
                    <td><StatusBadge status={e.status} archived={e.archived_at} /></td>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatPrice(e.ticket_price_min, e.ticket_price_max)}</td>
                    <td>
                      {e.ticket_url ? (
                        <a className="text-link" href={e.ticket_url} target="_blank" rel="noopener noreferrer">{host(e.ticket_url)} <ExternalLink aria-hidden="true" /></a>
                      ) : (
                        <span className="badge badge--warning">Belum diisi</span>
                      )}
                    </td>
                    <td>{formatNumber(e.total_ticket_clicks)}</td>
                    <td>{formatNumber(e.total_views)}</td>
                    <td>{formatPercent(e.ctr)}</td>
                    <td><Button variant="ghost" size="sm" to={`/organizer/events/${e.id}/edit`}><Pencil /> Ubah</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}
