import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Search, MoreHorizontal, Eye, Pencil, Send, Ban, Archive, ArchiveRestore, Trash2, CalendarDays, MousePointerClick } from 'lucide-react'
import Button from '@/components/ui/Button'
import Pagination from '@/components/ui/Pagination'
import { Textarea } from '@/components/ui/Field'
import { StatusBadge } from '@/components/ui/Badge'
import { ConfirmDialog } from '@/components/ui/Modal'
import { EventGridSkeleton, ErrorState, EmptyState } from '@/components/ui/States'
import EventCard from '@/components/event/EventCard'
import EventQuickEdit from './EventQuickEdit'
import { useAsync } from '@/hooks/useAsync'
import { useDebounce } from '@/hooks/useDebounce'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { listMyEvents, setEventStatus, archiveEvent, deleteEvent } from '@/services/eventService'
import { formatCompact } from '@/utils/format'
import { friendlyError } from '@/utils/errors'

const FILTERS = [
  { value: '', label: 'Semua event' },
  { value: 'published', label: 'Aktif' },
  { value: 'draft', label: 'Draft' },
  { value: 'completed', label: 'Selesai' },
  { value: 'cancelled', label: 'Dibatalkan' },
  { value: 'archived', label: 'Arsip' },
]

const SORTS = {
  updated: { label: 'Terbaru diubah', fn: (a, b) => new Date(b.updated_at) - new Date(a.updated_at) },
  date: { label: 'Tanggal terdekat', fn: (a, b) => new Date(a.start_date) - new Date(b.start_date) },
  views: { label: 'Views terbanyak', fn: (a, b) => b.statistics.total_views - a.statistics.total_views },
}

const PER_PAGE = 9

const DIALOG = {
  archive: { title: 'Arsipkan event?', message: 'Event disembunyikan dari katalog dan halaman publik. Ulasan dan statistik tetap tersimpan dan bisa dikembalikan kapan saja.', confirmLabel: 'Arsipkan', tone: 'primary' },
  unarchive: { title: 'Kembalikan dari arsip?', message: 'Event akan kembali sesuai statusnya.', confirmLabel: 'Kembalikan', tone: 'primary' },
  cancel: { title: 'Batalkan event?', message: 'Event tetap terlihat dengan label “Dibatalkan” dan tombol tiket dinonaktifkan. Pengguna yang memfavoritkan akan menerima notifikasi.', confirmLabel: 'Batalkan event' },
  publish: { title: 'Terbitkan event?', message: 'Event akan tampil di katalog publik.', confirmLabel: 'Terbitkan', tone: 'primary' },
  delete: { title: 'Hapus event?', message: 'Hanya draft tanpa ulasan dan favorit yang bisa dihapus permanen. Tindakan ini tidak bisa dibatalkan.', confirmLabel: 'Hapus permanen' },
}

const DONE = { archive: 'Event diarsipkan.', unarchive: 'Event dikembalikan dari arsip.', cancel: 'Event dibatalkan.', publish: 'Event diterbitkan.', delete: 'Event dihapus.' }

function MoreMenu({ event, onAction }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])
  const act = (type) => () => { setOpen(false); onAction(type) }
  const live = !event.archived_at
  return (
    <div className="more" ref={ref}>
      <button type="button" className="icon-link" aria-haspopup="menu" aria-expanded={open} aria-label={`Aksi lain untuk ${event.title}`} onClick={() => setOpen((o) => !o)}><MoreHorizontal /></button>
      {open && (
        <div className="menu menu--up" role="menu">
          {event.status === 'published' && live && <Link className="menu__item" role="menuitem" to={`/events/${event.slug}`}><Eye /> Lihat halaman publik</Link>}
          <Link className="menu__item" role="menuitem" to={`/organizer/events/${event.id}/edit`}><Pencil /> Editor lengkap</Link>
          {event.status === 'draft' && live && <button type="button" className="menu__item" role="menuitem" onClick={act('publish')}><Send /> Terbitkan</button>}
          {event.status === 'published' && live && <button type="button" className="menu__item" role="menuitem" onClick={act('cancel')}><Ban /> Batalkan event</button>}
          {live ? (
            <button type="button" className="menu__item" role="menuitem" onClick={act('archive')}><Archive /> Arsipkan</button>
          ) : (
            <button type="button" className="menu__item" role="menuitem" onClick={act('unarchive')}><ArchiveRestore /> Kembalikan dari arsip</button>
          )}
        </div>
      )}
    </div>
  )
}

export default function EventsPage() {
  useDocumentTitle('Manajemen event')
  const { user } = useAuth()
  const toast = useToast()
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState('updated')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const dq = useDebounce(q, 300)
  const list = useAsync(() => listMyEvents(user.id, { status, q: dq }), [user.id, status, dq])
  const [editing, setEditing] = useState(null)
  const [dialog, setDialog] = useState(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => setPage(1), [status, dq, sort])

  const rows = useMemo(() => [...(list.data || [])].sort(SORTS[sort].fn), [list.data, sort])
  const shown = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE)

  const run = async () => {
    const { type, event } = dialog
    setBusy(true)
    try {
      if (type === 'archive') await archiveEvent(event.id, user.id, true)
      if (type === 'unarchive') await archiveEvent(event.id, user.id, false)
      if (type === 'cancel') await setEventStatus(event.id, user.id, 'cancelled', reason)
      if (type === 'publish') await setEventStatus(event.id, user.id, 'published')
      if (type === 'delete') await deleteEvent(event.id, { organizerId: user.id })
      toast.success(DONE[type])
      setDialog(null)
      setReason('')
      list.reload()
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Manajemen event</h1>
          <p>Kelola event, perbarui detail, dan siapkan pengalaman berikutnya.</p>
        </div>
        <Button variant="accent" to="/organizer/events/new"><Plus /> Buat event baru</Button>
      </div>

      <div className="mgr-toolbar">
        <div className="input-icon mgr-toolbar__search">
          <Search aria-hidden="true" />
          <input className="input" type="search" placeholder="Cari nama event…" aria-label="Cari event" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="seg" role="group" aria-label="Filter status">
          {FILTERS.map((f) => (
            <button key={f.value} type="button" aria-pressed={status === f.value} onClick={() => setStatus(f.value)}>{f.label}</button>
          ))}
        </div>
        <select className="select mgr-toolbar__sort" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Urutkan">
          {Object.entries(SORTS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
        </select>
      </div>

      {list.loading ? (
        <EventGridSkeleton count={6} className="event-grid--3" />
      ) : list.error ? (
        <ErrorState message={list.error} onRetry={list.reload} />
      ) : !rows.length ? (
        <div className="card">
          <EmptyState icon={CalendarDays} title="Tidak ada event" description={q ? 'Tidak ada event yang cocok dengan pencarian.' : 'Belum ada event di kategori ini.'} action={<Button variant="accent" to="/organizer/events/new"><Plus /> Buat event baru</Button>} />
        </div>
      ) : (
        <>
          <div className="event-grid event-grid--3">
            {shown.map((e) => (
              <EventCard
                key={e.id}
                event={e}
                hideFavorite
                badge={<StatusBadge status={e.status} archived={e.archived_at} />}
                footer={
                  <>
                    <div className="mgr-stats">
                      <span><Eye aria-hidden="true" /> {formatCompact(e.statistics.total_views)} views</span>
                      <span><MousePointerClick aria-hidden="true" /> {formatCompact(e.statistics.total_ticket_clicks || 0)} klik tiket</span>
                    </div>
                    <div className="ecard__foot">
                      <button type="button" className="text-link" onClick={() => setEditing(e.id)}><Pencil aria-hidden="true" /> Edit event</button>
                      <div className="row" style={{ gap: 4 }}>
                        {e.status === 'draft' && !e.archived_at && (
                          <button type="button" className="text-link text-link--danger" onClick={() => setDialog({ type: 'delete', event: e })}><Trash2 aria-hidden="true" /> Hapus</button>
                        )}
                        <MoreMenu event={e} onAction={(type) => setDialog({ type, event: e })} />
                      </div>
                    </div>
                  </>
                }
              />
            ))}
          </div>
          <div className="row-between" style={{ marginTop: 'var(--sp-6)' }}>
            <span className="text-sm text-muted">Menampilkan {shown.length} dari {rows.length} event</span>
            <Pagination page={page} pageSize={PER_PAGE} total={rows.length} onChange={setPage} />
          </div>
        </>
      )}

      {editing && <EventQuickEdit eventId={editing} onClose={() => setEditing(null)} onSaved={list.reload} />}
      {dialog && (
        <ConfirmDialog open onClose={() => setDialog(null)} onConfirm={run} loading={busy} {...DIALOG[dialog.type]}>
          <p className="text-sm" style={{ marginTop: 8 }}><strong>{dialog.event.title}</strong></p>
          {dialog.type === 'cancel' && <div style={{ marginTop: 12 }}><Textarea label="Alasan pembatalan (opsional)" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} /></div>}
        </ConfirmDialog>
      )}
    </>
  )
}
