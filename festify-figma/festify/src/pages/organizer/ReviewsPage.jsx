import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { MessageSquareText, Star } from 'lucide-react'
import Button from '@/components/ui/Button'
import Pagination from '@/components/ui/Pagination'
import { Textarea } from '@/components/ui/Field'
import { ConfirmDialog } from '@/components/ui/Modal'
import { Spinner, ErrorState, EmptyState } from '@/components/ui/States'
import { useAsync } from '@/hooks/useAsync'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { listOrganizerReviews, replyToReview, deleteReply } from '@/services/reviewService'
import { listMyEvents } from '@/services/eventService'
import { formatNumber, initials, timeAgo } from '@/utils/format'
import { friendlyError } from '@/utils/errors'

const TABS = [
  { value: 'all', label: 'Semua ulasan' },
  { value: 'pending', label: 'Belum dibalas' },
  { value: 'replied', label: 'Sudah dibalas' },
]
const SORTS = {
  newest: { label: 'Paling baru', fn: (a, b) => new Date(b.created_at) - new Date(a.created_at) },
  lowest: { label: 'Rating terendah', fn: (a, b) => a.rating - b.rating || new Date(b.created_at) - new Date(a.created_at) },
  highest: { label: 'Rating tertinggi', fn: (a, b) => b.rating - a.rating || new Date(b.created_at) - new Date(a.created_at) },
}
const PER_PAGE = 5

function ReviewCard({ review, orgName, onChanged }) {
  const { user } = useAuth()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(review.reply?.reply || '')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)

  const submit = async () => {
    setBusy(true)
    setErr('')
    try {
      await replyToReview(user.id, review.id, text)
      toast.success('Balasan terkirim.')
      setOpen(false)
      onChanged()
    } catch (e) {
      setErr(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    setBusy(true)
    try {
      await deleteReply(user.id, review.id)
      toast.success('Balasan dihapus.')
      setText('')
      setConfirm(false)
      onChanged()
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="rv">
      <div className="rv__head">
        <span className={`rv__avatar ${String(review.id).length % 2 ? 'is-amber' : ''}`}>{initials(review.user?.full_name)}</span>
        <div className="grow">
          <strong>{review.user?.full_name}</strong>
          <span>
            Ulasan untuk <Link to={`/events/${review.event?.slug}`}>{review.event?.title}</Link> · {timeAgo(review.created_at)}
          </span>
        </div>
        <div className="rv__side">
          <span className="rv__score">{review.rating} / 5 <Star aria-hidden="true" /></span>
          {!review.reply && <span className="rv__wait">Menunggu balasan Anda</span>}
        </div>
      </div>
      <p className="rv__body">{review.comment}</p>
      {review.reply && !open && (
        <div className="rv__reply">
          <strong>{orgName} · Penyelenggara</strong>
          <p>{review.reply.reply}</p>
        </div>
      )}
      {open && (
        <div className="stack-sm" style={{ marginTop: 16 }}>
          <Textarea label="Balasan Anda" rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} error={err} placeholder="Terima kasih atas ulasannya…" />
          <div className="row">
            <Button variant="accent" size="sm" onClick={submit} loading={busy} disabled={!text.trim()}>Kirim balasan</Button>
            <Button variant="ghost" size="sm" onClick={() => { setOpen(false); setText(review.reply?.reply || '') }}>Batal</Button>
          </div>
        </div>
      )}
      <div className="rv__foot">
        {!open && <button type="button" className="text-link" onClick={() => setOpen(true)}>{review.reply ? 'Edit balasan' : 'Balas ulasan'}</button>}
        <span className="grow" />
        {review.reply && !open && <button type="button" className="text-link text-link--danger" onClick={() => setConfirm(true)}>Hapus balasan</button>}
      </div>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={remove} loading={busy} title="Hapus balasan?" message="Balasan Anda akan dihapus dari halaman event. Ulasan pengunjung tetap tampil." confirmLabel="Hapus balasan" />
    </article>
  )
}

export default function ReviewsPage() {
  useDocumentTitle('Ulasan audiens')
  const { user, profile } = useAuth()
  const [tab, setTab] = useState('all')
  const [sort, setSort] = useState('newest')
  const [eventId, setEventId] = useState('')
  const [page, setPage] = useState(1)
  const events = useAsync(() => listMyEvents(user.id), [user.id])
  const list = useAsync(() => listOrganizerReviews(user.id, { eventId }), [user.id, eventId])

  useEffect(() => setPage(1), [tab, sort, eventId])

  const all = list.data || []
  const avg = all.length ? all.reduce((a, r) => a + r.rating, 0) / all.length : 0
  const counts = { all: all.length, pending: all.filter((r) => !r.reply).length, replied: all.filter((r) => r.reply).length }
  const rows = useMemo(
    () => all.filter((r) => tab === 'all' || (tab === 'pending' ? !r.reply : !!r.reply)).sort(SORTS[sort].fn),
    [all, tab, sort],
  )
  const shown = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE)

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Ulasan audiens</h1>
          <p>Dengarkan masukan pengunjung dan bangun pengalaman yang lebih baik.</p>
        </div>
        <div className="score-box">
          <div>
            <b>{avg ? avg.toFixed(1).replace('.', ',') : '–'} / 5</b>
            <small>Rating penyelenggara</small>
          </div>
          <span>{formatNumber(all.length)} ulasan</span>
        </div>
      </div>

      <div className="mgr-toolbar">
        <div className="seg" role="group" aria-label="Filter ulasan">
          {TABS.map((t) => (
            <button key={t.value} type="button" aria-pressed={tab === t.value} onClick={() => setTab(t.value)}>{t.label} · {counts[t.value]}</button>
          ))}
        </div>
        <select className="select mgr-toolbar__sort" value={eventId} onChange={(e) => setEventId(e.target.value)} aria-label="Pilih event">
          <option value="">Semua event</option>
          {(events.data || []).map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
        </select>
        <select className="select mgr-toolbar__sort" style={{ marginLeft: 0 }} value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Urutkan">
          {Object.entries(SORTS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
        </select>
      </div>

      {list.loading ? <Spinner /> : list.error ? <ErrorState message={list.error} onRetry={list.reload} /> : !rows.length ? (
        <div className="card">
          <EmptyState icon={MessageSquareText} title={tab === 'pending' ? 'Semua ulasan sudah dibalas' : 'Belum ada ulasan'} description="Ulasan pengunjung untuk event Anda akan tampil di sini." />
        </div>
      ) : (
        <>
          <div className="stack">
            {shown.map((r) => <ReviewCard key={r.id} review={r} orgName={profile.full_name} onChanged={list.reload} />)}
          </div>
          <div className="row-between" style={{ marginTop: 'var(--sp-6)' }}>
            <span className="text-sm text-muted">Menampilkan {shown.length} dari {rows.length} ulasan</span>
            <Pagination page={page} pageSize={PER_PAGE} total={rows.length} onChange={setPage} />
          </div>
          <p className="text-xs text-muted" style={{ marginTop: 'var(--sp-4)' }}>Ulasan yang melanggar aturan dimoderasi oleh admin Festify.</p>
        </>
      )}
    </>
  )
}
