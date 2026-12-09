import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ImagePlus, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import Button from '@/components/ui/Button'
import Poster from '@/components/ui/Poster'
import { Input, Select, Textarea } from '@/components/ui/Field'
import { Spinner, Alert } from '@/components/ui/States'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { getEventForEdit, saveEvent, publishChecklist } from '@/services/eventService'
import { listCategories } from '@/services/catalogService'
import { uploadFile } from '@/services/storageService'
import { toLocalInput, fromLocalInput } from '@/utils/datetime'
import { FILE_RULES } from '@/utils/constants'
import { friendlyError } from '@/utils/errors'

/** Modal "Edit event" (desain Figma): ubah poster & info inti. Rundown, pengisi acara, media, dan tiket di editor lengkap. */
export default function EventQuickEdit({ eventId, onClose, onSaved }) {
  const { user } = useAuth()
  const toast = useToast()
  const fileRef = useRef(null)
  const [ev, setEv] = useState(null)
  const [cats, setCats] = useState([])
  const [v, setV] = useState(null)
  const [err, setErr] = useState('')
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    let alive = true
    Promise.all([getEventForEdit(eventId, user.id), listCategories()])
      .then(([e, c]) => {
        if (!alive) return
        if (!e) { setErr('Event tidak ditemukan.'); return }
        setEv(e)
        setCats(c)
        const local = toLocalInput(e.start_date)
        setV({ title: e.title, category_id: e.category_id, date: local.slice(0, 10), time: local.slice(11, 16), venue_name: e.venue_name || '', description: e.description || '', poster_url: e.poster_url })
      })
      .catch((x) => alive && setErr(friendlyError(x)))
    return () => { alive = false }
  }, [eventId, user.id])

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !busy && onClose()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [busy, onClose])

  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }))

  const pickPoster = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setUploading(true)
    try {
      const { url } = await uploadFile(f, { kind: 'image' })
      setV((x) => ({ ...x, poster_url: url }))
    } catch (x) {
      toast.error(friendlyError(x))
    } finally {
      setUploading(false)
    }
  }

  const save = async () => {
    const es = {}
    if (!v.title.trim()) es.title = 'Nama event wajib diisi.'
    if (!v.date) es.date = 'Pilih tanggal event.'
    if (!v.time) es.time = 'Pilih waktu mulai.'
    if (!v.venue_name.trim()) es.venue_name = 'Lokasi wajib diisi.'
    setErrors(es)
    if (Object.keys(es).length) return
    const start = fromLocalInput(`${v.date}T${v.time}`)
    const duration = ev.end_date ? new Date(ev.end_date) - new Date(ev.start_date) : 0
    const payload = {
        ...ev,
        title: v.title.trim(),
        category_id: Number(v.category_id) || v.category_id,
        start_date: start,
        end_date: ev.end_date ? new Date(new Date(start).getTime() + duration).toISOString() : null,
        venue_name: v.venue_name.trim(),
        description: v.description,
        poster_url: v.poster_url,
    }
    if (ev.status === 'published') {
      const missing = publishChecklist(payload).filter((c) => !c.ok).map((c) => c.label)
      if (missing.length) {
        setErr(`Event ini sudah terbit, jadi data wajib harus lengkap. Belum lengkap: ${missing.join(', ')}. Lengkapi lewat Detail tambahan.`)
        return
      }
    }
    setBusy(true)
    setErr('')
    try {
      await saveEvent(user.id, payload)
      toast.success('Perubahan event disimpan.')
      onSaved?.()
      onClose()
    } catch (x) {
      setErr(friendlyError(x))
    } finally {
      setBusy(false)
    }
  }

  const category = cats.find((c) => String(c.id) === String(v?.category_id))

  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="modal qe" role="dialog" aria-modal="true" aria-labelledby="qe-title">
        <div className="qe__head">
          <div>
            <h2 id="qe-title">Edit event</h2>
            <p>Perbarui poster dan informasi event Anda.</p>
          </div>
          <button type="button" className="qe__close" onClick={onClose} aria-label="Tutup"><X /></button>
        </div>

        {!v ? (
          err ? <div className="qe__body"><Alert>{err}</Alert></div> : <Spinner />
        ) : (
          <div className="qe__body">
            <div className="qe__poster">
              <span className="field__label">Poster event</span>
              <div className="qe__frame"><Poster src={v.poster_url} title={v.title || 'Event'} meta={category?.name} /></div>
              <input ref={fileRef} type="file" accept={FILE_RULES.image.types.join(',')} hidden onChange={pickPoster} />
              <Button variant="soft" block onClick={() => fileRef.current?.click()} loading={uploading}><ImagePlus /> Ganti poster</Button>
              <p className="text-xs text-muted">{FILE_RULES.image.label}. Pastikan informasi pada poster mudah dibaca.</p>
            </div>
            <div className="stack">
              {err && <Alert>{err}</Alert>}
              <Input label="Nama event" value={v.title} onChange={set('title')} error={errors.title} maxLength={150} />
              <Select label="Kategori" value={v.category_id} onChange={set('category_id')}>
                {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
              <div className="form-grid form-grid--2">
                <Input label="Tanggal event" type="date" value={v.date} onChange={set('date')} error={errors.date} />
                <Input label="Waktu mulai (WIB)" type="time" value={v.time} onChange={set('time')} error={errors.time} />
              </div>
              <Input label="Lokasi (nama tempat)" value={v.venue_name} onChange={set('venue_name')} error={errors.venue_name} placeholder="Tambahkan lokasi lengkap event" />
              <Textarea label="Deskripsi event" rows={4} value={v.description} onChange={set('description')} placeholder="Ceritakan rangkaian acara dan informasi untuk pengunjung." maxLength={5000} />
              <Link to={`/organizer/events/${eventId}/edit`} className="qe__more" onClick={onClose}>
                <span><strong>Detail tambahan</strong><small>Rundown, pengisi acara, galeri, titik peta, harga, dan tautan tiket</small></span>
                <ArrowRight aria-hidden="true" />
              </Link>
            </div>
          </div>
        )}

        <div className="qe__foot">
          <span className="text-xs text-muted">Periksa kembali informasi sebelum menyimpan.</span>
          <div className="row">
            <Button variant="secondary" onClick={onClose} disabled={busy}>Batal</Button>
            <Button variant="accent" onClick={save} loading={busy} disabled={!v}>Simpan perubahan</Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
