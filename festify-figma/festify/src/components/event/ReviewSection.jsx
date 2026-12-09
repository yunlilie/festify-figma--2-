import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { MessageSquareText, BadgeCheck, LogIn } from 'lucide-react'
import Avatar from '../ui/Avatar'
import Button from '../ui/Button'
import { Textarea } from '../ui/Field'
import { Stars, StarInput } from '../ui/StarRating'
import { EmptyState, ErrorState, LinesSkeleton, Alert } from '../ui/States'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { listEventReviews, submitReview, getMyReview } from '@/services/reviewService'
import { formatDate, timeAgo } from '@/utils/format'
import { friendlyError } from '@/utils/errors'

export default function ReviewSection({ event, onChanged }) {
  const { user } = useAuth()
  const location = useLocation()
  const toast = useToast()
  const reviews = useAsync(() => listEventReviews(event.id), [event.id])
  const [form, setForm] = useState({ rating: 0, comment: '' })
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(false)
  const [mine, setMine] = useState(null)

  useEffect(() => {
    if (!user) { setMine(null); return }
    getMyReview(user.id, event.id).then((r) => {
      setMine(r)
      if (r) setForm({ rating: r.rating, comment: r.comment })
    })
  }, [user, event.id])

  const list = reviews.data || []
  const total = list.length
  const avg = total ? list.reduce((a, r) => a + r.rating, 0) / total : 0
  const dist = [5, 4, 3, 2, 1].map((s) => ({ s, n: list.filter((r) => r.rating === s).length }))

  const submit = async (e) => {
    e.preventDefault()
    setErr('')
    if (!form.rating) return setErr('Pilih rating 1 sampai 5 bintang.')
    if (form.comment.trim().length < 10) return setErr('Ulasan minimal 10 karakter.')
    setSaving(true)
    try {
      const saved = await submitReview(user.id, event.id, form)
      setMine(saved)
      setEditing(false)
      toast.success(mine ? 'Ulasan diperbarui.' : 'Terima kasih! Ulasanmu sudah tayang.')
      reviews.reload()
      onChanged?.()
    } catch (e2) {
      setErr(friendlyError(e2))
    } finally {
      setSaving(false)
    }
  }

  const showForm = user && (!mine || editing)
  const canReview = event.status !== 'cancelled'

  return (
    <div className="review-cols">
      <div>
        <h2 className="review-cols__title">Tulis Ulasan</h2>
        <div className="review-card">
          {!canReview ? (
            <p className="text-sm text-muted">Ulasan ditutup karena event ini dibatalkan.</p>
          ) : !user ? (
            <div className="stack-sm" style={{ alignItems: 'flex-start' }}>
              <span className="review-card__label">Rating</span>
              <StarInput value={0} onChange={() => {}} disabled />
              <p className="text-sm text-muted">Masuk dulu untuk memberi rating dan berbagi pengalamanmu.</p>
              <Button to="/login" state={{ from: location.pathname }} variant="primary" block><LogIn /> Masuk untuk menulis ulasan</Button>
            </div>
          ) : mine && !editing ? (
            <div className="stack-sm" style={{ alignItems: 'flex-start' }}>
              <span className="review-card__label">Ulasanmu</span>
              <Stars value={mine.rating} />
              <p className="text-sm">{mine.comment}</p>
              <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>Ubah ulasan</Button>
            </div>
          ) : (
            <form className="stack" onSubmit={submit} noValidate>
              <div className="stack-sm">
                <span className="review-card__label">Rating</span>
                <StarInput value={form.rating} onChange={(rating) => setForm((f) => ({ ...f, rating }))} disabled={saving} />
              </div>
              <Textarea
                label="Komentar"
                required
                rows={4}
                maxLength={1000}
                placeholder="Bagikan pengalamanmu tentang event ini…"
                value={form.comment}
                onChange={(e) => setForm((f) => ({ ...f, comment: e.target.value }))}
                hint={`${form.comment.length}/1000 · Gunakan bahasa yang sopan.`}
              />
              {err && <Alert>{err}</Alert>}
              <Button type="submit" variant="primary" block loading={saving}>{mine ? 'Simpan perubahan' : 'Kirim Ulasan'}</Button>
              {editing && <Button variant="ghost" block onClick={() => setEditing(false)}>Batal</Button>}
            </form>
          )}
        </div>
      </div>

      <div>
        <div className="row-between" style={{ alignItems: 'baseline' }}>
          <h2 className="review-cols__title">Ulasan Pengunjung</h2>
          {total > 0 && <span className="text-sm text-muted"><b style={{ color: 'var(--text)' }}>{avg.toFixed(1).replace('.', ',')}</b> / 5 · {total} ulasan</span>}
        </div>
        {total > 0 && (
          <div className="bars review-bars" aria-label="Distribusi rating">
            {dist.map(({ s, n }) => (
              <div key={s}>
                <span>{s}★</span>
                <i><span style={{ width: `${total ? (n / total) * 100 : 0}%` }} /></i>
                <span className="text-muted">{n}</span>
              </div>
            ))}
          </div>
        )}
        {reviews.loading ? (
          <LinesSkeleton />
        ) : reviews.error ? (
          <ErrorState compact message={reviews.error} onRetry={reviews.reload} />
        ) : !total ? (
          <div className="review-card"><EmptyState compact icon={MessageSquareText} title="Belum ada ulasan" description="Jadilah yang pertama membagikan pengalaman tentang event ini." /></div>
        ) : (
          <div className="stack">
            {list.map((r) => (
              <article key={r.id} className="review-card review-item">
                <div className="review__head">
                  <Avatar src={r.user?.avatar_url} name={r.user?.full_name} size="sm" />
                  <div className="grow">
                    <strong>{r.user?.full_name}</strong>
                    <Stars value={r.rating} size={14} />
                  </div>
                  <time dateTime={r.created_at} title={formatDate(r.created_at)}>{timeAgo(r.created_at)}</time>
                </div>
                <p className="review__body">{r.comment}</p>
                {r.reply && (
                  <div className="review__reply">
                    <strong><BadgeCheck aria-hidden="true" /> {event.organizer?.full_name} · Penyelenggara</strong>
                    {r.reply.reply}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
