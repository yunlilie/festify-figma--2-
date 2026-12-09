import { useEffect, useRef, useState } from 'react'
import { ExternalLink, Upload } from 'lucide-react'
import Button from '@/components/ui/Button'
import { Input, Textarea } from '@/components/ui/Field'
import { Spinner, ErrorState, Alert } from '@/components/ui/States'
import { useAsync } from '@/hooks/useAsync'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { getOrganizerProfile, updateOrganizerProfile } from '@/services/profileService'
import { uploadFile } from '@/services/storageService'
import { isHttpsUrl } from '@/utils/validators'
import { friendlyError } from '@/utils/errors'
import { initials } from '@/utils/format'
import { FILE_RULES } from '@/utils/constants'

export default function OrganizerProfilePage() {
  useDocumentTitle('Profil penyelenggara')
  const { user, refreshProfile } = useAuth()
  const toast = useToast()
  const fileRef = useRef(null)
  const org = useAsync(() => getOrganizerProfile(user.id), [user.id])
  const [v, setV] = useState(null)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [formErr, setFormErr] = useState('')

  useEffect(() => {
    if (org.data) setV(org.data)
  }, [org.data])

  if (org.loading || !v) return org.error ? <ErrorState message={org.error} onRetry={org.reload} /> : <Spinner />
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }))
  const dirty = JSON.stringify(v) !== JSON.stringify(org.data)

  const pickLogo = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setUploading(true)
    try {
      const { url } = await uploadFile(f, { kind: 'image' })
      setV((x) => ({ ...x, logo_url: url }))
    } catch (x) {
      toast.error(friendlyError(x))
    } finally {
      setUploading(false)
    }
  }

  const save = async (e) => {
    e.preventDefault()
    const errs = {}
    if (!v.organization_name?.trim()) errs.organization_name = 'Nama organisasi wajib diisi.'
    if (v.website_url && !isHttpsUrl(v.website_url)) errs.website_url = 'Gunakan alamat yang diawali https://'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setSaving(true)
    setFormErr('')
    try {
      await updateOrganizerProfile(user.id, v)
      await org.reload()
      refreshProfile?.()
      toast.success('Profil penyelenggara disimpan.')
    } catch (err) {
      setFormErr(friendlyError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} noValidate>
      <div className="page-head">
        <div>
          <h1>Profil penyelenggara</h1>
          <p>Lengkapi identitas organisasi agar lebih mudah dikenali audiens.</p>
        </div>
        <Button variant="secondary" to={`/organizers/${user.id}`}><ExternalLink /> Lihat profil publik</Button>
      </div>

      <div className="org-layout">
        <aside className="card org-side">
          <span className="org-logo">{v.logo_url ? <img src={v.logo_url} alt={`Logo ${v.organization_name}`} /> : initials(v.organization_name)}</span>
          <h2>{v.organization_name || 'Nama organisasi'}</h2>
          <span className="text-sm text-muted">Penyelenggara event</span>
          <input ref={fileRef} type="file" accept={FILE_RULES.image.types.join(',')} hidden onChange={pickLogo} />
          <Button variant="soft" onClick={() => fileRef.current?.click()} loading={uploading}><Upload /> Ganti logo</Button>
          <p className="text-xs text-muted org-side__hint">{FILE_RULES.image.label}. Gunakan gambar persegi agar logo terlihat jelas di semua halaman.</p>
          <hr />
          <span className="org-side__kicker">Identitas publik</span>
          <p className="text-sm text-muted">Informasi ini tampil di halaman penyelenggara dan setiap event yang Anda publikasikan.</p>
        </aside>

        <section className="card org-form">
          <h2 className="card__title">Informasi organisasi</h2>
          <p className="text-sm text-muted" style={{ marginTop: 4 }}>Pastikan detail kontak Anda selalu terbaru.</p>
          <div className="stack" style={{ marginTop: 'var(--sp-6)' }}>
            {formErr && <Alert>{formErr}</Alert>}
            <Input label="Nama organisasi" required value={v.organization_name || ''} onChange={set('organization_name')} error={errors.organization_name} maxLength={100} />
            <div className="form-grid form-grid--2">
              <Input label="Email organisasi" value={v.email || ''} disabled hint="Sama dengan email akun." />
              <Input label="Nomor telepon" type="tel" value={v.phone || ''} onChange={set('phone')} placeholder="Tambahkan nomor telepon" />
            </div>
            <div className="form-grid form-grid--2">
              <Input label="Situs web" type="url" value={v.website_url || ''} onChange={set('website_url')} error={errors.website_url} placeholder="https://" />
              <Input label="Instagram" value={v.instagram || ''} onChange={set('instagram')} placeholder="@namaakun" />
            </div>
            <Textarea label="Deskripsi organisasi" rows={4} value={v.bio || ''} onChange={set('bio')} maxLength={500} placeholder="Ceritakan organisasi dan pengalaman event yang Anda hadirkan." />
          </div>
        </section>
      </div>

      <div className="org-actions">
        <span className="text-sm text-muted">{dirty ? 'Ada perubahan yang belum disimpan.' : 'Perubahan tersimpan setelah Anda menekan Simpan.'}</span>
        <Button type="submit" variant="accent" size="lg" loading={saving} disabled={!dirty}>Simpan perubahan</Button>
      </div>
    </form>
  )
}
