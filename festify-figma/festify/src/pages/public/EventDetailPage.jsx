import { useEffect } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CalendarDays, MapPin, Navigation, Heart, Share2, Ticket, ExternalLink, Mic2, AlertTriangle, ChevronRight } from 'lucide-react'
import Poster from '@/components/ui/Poster'
import Button from '@/components/ui/Button'
import Avatar from '@/components/ui/Avatar'
import { StatusBadge } from '@/components/ui/Badge'
import { Stars } from '@/components/ui/StarRating'
import { Spinner, ErrorState, EmptyState, Alert } from '@/components/ui/States'
import EventCard, { canBuyTicket, openTicket } from '@/components/event/EventCard'
import Gallery from '@/components/event/Gallery'
import ReviewSection from '@/components/event/ReviewSection'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useFavorites } from '@/context/FavoritesContext'
import { useToast } from '@/context/ToastContext'
import { getEventBySlug, getRelatedEvents, recordView } from '@/services/eventService'
import { formatDateRange, formatTime, formatPrice, mapsDirectionsUrl, mapsEmbedUrl, youtubeEmbed, regionLabel } from '@/utils/format'

export default function EventDetailPage() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const fav = useFavorites()
  const ev = useAsync(() => getEventBySlug(slug), [slug])
  const e = ev.data
  const related = useAsync(() => (e ? getRelatedEvents(e, 3) : Promise.resolve([])), [e?.id])
  useDocumentTitle(e?.title || 'Detail event')

  useEffect(() => {
    if (e?.id) recordView(e.id)
  }, [e?.id])

  if (ev.loading) return <Spinner />
  if (ev.error) return <div className="container"><ErrorState message={ev.error} onRetry={ev.reload} /></div>
  if (!e)
    return (
      <div className="container">
        <EmptyState icon={AlertTriangle} title="Event tidak ditemukan" description="Event ini mungkin sudah diarsipkan atau tautannya salah." action={<Button to="/explore">Jelajahi event lain</Button>} />
      </div>
    )

  const isFav = fav.isFavorite(e.id)
  const rating = e.statistics?.average_rating || 0
  const reviewsCount = e.statistics?.total_reviews || 0
  const directions = mapsDirectionsUrl(e.latitude, e.longitude, `${e.venue_name} ${e.address}`)
  const videos = e.media.filter((m) => m.file_type === 'video' || m.file_type === 'video_link')
  const hasImages = e.media.some((m) => m.file_type === 'image')
  const buyable = canBuyTicket(e)
  const ended = e.status === 'completed' || new Date(e.end_date || e.start_date) < new Date()

  const back = () => (window.history.length > 1 ? navigate(-1) : navigate('/explore'))

  const share = async () => {
    const url = window.location.href
    try {
      if (navigator.share) await navigator.share({ title: e.title, url })
      else {
        await navigator.clipboard.writeText(url)
        toast.success('Tautan event disalin.')
      }
    } catch { /* dibatalkan pengguna */ }
  }

  return (
    <div className="detail-page">
      <div className="container detail-wrap">
        <button type="button" className="back-link" onClick={back}><ArrowLeft aria-hidden="true" /> Kembali</button>

        <div className="detail-top">
          <div className="detail-frame">
            <Poster src={e.poster_url} title={e.title} meta={e.region?.city} eager />
          </div>

          <div className="detail-info">
            <div className="row" style={{ gap: 8 }}>
              <span className="pill-tag">
                {[e.category?.name, e.region?.city].filter(Boolean).join(' · ')}
              </span>
              {e.status !== 'published' && <StatusBadge status={e.status} />}
            </div>
            <h1 className="detail-title">{e.title}</h1>
            <a href="#ulasan" className="detail-rating" aria-label={`Rating ${rating.toFixed(1)} dari ${reviewsCount} ulasan`}>
              <Stars value={rating} size={18} />
              <b>{rating ? rating.toFixed(1).replace('.', ',') : '–'}</b>
              <span>Rating pengunjung · {reviewsCount} ulasan</span>
            </a>

            {e.status === 'cancelled' && <Alert>Event ini dibatalkan oleh penyelenggara.{e.cancel_reason ? ` Alasan: ${e.cancel_reason}` : ''}</Alert>}

            <div className="info-list">
              <div className="info-item">
                <MapPin aria-hidden="true" />
                <div>
                  <small>Lokasi event</small>
                  <strong>{e.venue_name}</strong>
                  {e.address && <span className="text-sm text-muted" style={{ display: 'block' }}>{e.address}</span>}
                  <a className="info-link" href={directions} target="_blank" rel="noopener noreferrer">Buka di Google Maps <ExternalLink aria-hidden="true" /></a>
                  {e.region && <Link className="info-sub" to={`/explore?region=${e.region.slug}`}>Event lain di {regionLabel(e.region)}</Link>}
                </div>
              </div>
              <div className="info-item">
                <CalendarDays aria-hidden="true" />
                <div>
                  <small>Jadwal event</small>
                  <strong>{formatDateRange(e.start_date, e.end_date)}</strong>
                  <span className="text-sm text-muted" style={{ display: 'block' }}>{formatTime(e.start_date)} – {formatTime(e.end_date)} WIB</span>
                </div>
              </div>
            </div>

            <section className="detail-desc">
              <h2>Deskripsi</h2>
              <p className="prose">{e.description}</p>
            </section>

            <div className="ticket-box">
              <div className="ticket-box__price">
                <small>Tiket masuk</small>
                <b>{formatPrice(e.ticket_price_min, e.ticket_price_max)}</b>
              </div>
              <div className="ticket-box__actions">
                <Button variant="secondary" className={`fav-btn ${isFav ? 'is-active' : ''}`} onClick={() => fav.toggle(e.id)} aria-pressed={isFav}>
                  <Heart /> {isFav ? 'Tersimpan di Favorit' : 'Simpan ke Favorit'}
                </Button>
                {buyable ? (
                  <Button variant="primary" onClick={() => openTicket(e)}><Ticket /> Beli Tiket</Button>
                ) : (
                  <Button variant="primary" disabled>{e.status === 'cancelled' ? 'Event dibatalkan' : ended ? 'Event telah berakhir' : 'Tiket belum tersedia'}</Button>
                )}
              </div>
            </div>
            <div className="row-between">
              <p className="text-xs text-muted">Tiket dibeli di situs resmi penyelenggara. Festify tidak menyimpan data pembayaranmu.</p>
              <button type="button" className="info-link" onClick={share} style={{ border: 0, background: 'none' }}><Share2 aria-hidden="true" /> Bagikan</button>
            </div>

            {e.organizer && (
              <Link to={`/organizers/${e.organizer.id}`} className="org-card">
                <Avatar src={e.organizer.avatar_url} name={e.organizer.full_name} />
                <div className="grow">
                  <span className="text-xs text-muted">Diselenggarakan oleh</span>
                  <strong className="text-sm" style={{ display: 'block' }}>{e.organizer.full_name}</strong>
                </div>
                <ChevronRight size={18} aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>

        {(e.performers.length > 0 || e.schedules.length > 0) && (
          <div className="detail-cols">
            {e.performers.length > 0 && (
              <section className="detail-block" id="pengisi">
                <h2>Pengisi acara</h2>
                <div className="performers">
                  {e.performers.map((p) => (
                    <div key={p.id} className="performer">
                      <Avatar src={p.photo_url} name={p.name} />
                      <strong>{p.name}</strong>
                      <span>{p.role}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}
            {e.schedules.length > 0 && (
              <section className="detail-block" id="rundown">
                <h2>Rundown acara</h2>
                <ol className="timeline">
                  {e.schedules.map((s) => (
                    <li key={s.id}>
                      <time dateTime={s.start_time}>{formatTime(s.start_time)}<small>– {formatTime(s.end_time)}</small></time>
                      <div>
                        <strong>{s.title}</strong>
                        {s.description && <p>{s.description}</p>}
                        <div className="meta">
                          {s.speaker && <span><Mic2 aria-hidden="true" /> {s.speaker}</span>}
                          {s.location && <span><MapPin aria-hidden="true" /> {s.location}</span>}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>
        )}

        {(videos.length > 0 || hasImages) && (
          <section className="detail-block" id="galeri">
            <h2>Galeri &amp; video</h2>
            <div className="stack">
              {videos.map((v) => {
                const yt = v.file_type === 'video_link' ? youtubeEmbed(v.file_url) : null
                return (
                  <div key={v.id} className="video-frame">
                    {yt ? <iframe src={yt} title={v.caption || 'Video preview'} loading="lazy" allow="accelerometer; encrypted-media; picture-in-picture" allowFullScreen /> : <video src={v.file_url} controls preload="metadata" />}
                  </div>
                )
              })}
              {hasImages && <Gallery items={e.media} />}
            </div>
          </section>
        )}

        <section className="detail-block" id="lokasi">
          <h2>Lokasi</h2>
          <div className="map-frame">
            <iframe title={`Peta ${e.venue_name}`} src={mapsEmbedUrl(e.latitude, e.longitude, `${e.venue_name} ${e.address}`, import.meta.env.VITE_GOOGLE_MAPS_API_KEY)} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
          </div>
          <div className="row-between" style={{ marginTop: 12 }}>
            <div>
              <strong>{e.venue_name}</strong>
              <p className="text-sm text-muted">{e.address} · {regionLabel(e.region)}</p>
            </div>
            <Button href={directions} variant="secondary"><Navigation /> Petunjuk arah</Button>
          </div>
        </section>

        <section id="ulasan" className="detail-reviews">
          <ReviewSection event={e} onChanged={ev.reload} />
        </section>

        {related.data?.length > 0 && (
          <section className="detail-related">
            <h2>Event serupa</h2>
            <div className="event-grid event-grid--3">{related.data.map((r) => <EventCard key={r.id} event={r} />)}</div>
          </section>
        )}
      </div>

      {buyable && <div className="mobile-cta-spacer" aria-hidden="true" />}
      {buyable && (
        <div className="mobile-cta">
          <div className="grow"><span className="text-xs text-muted">Tiket masuk</span><br /><b>{formatPrice(e.ticket_price_min, null)}</b></div>
          <Button variant="primary" onClick={() => openTicket(e)}><Ticket /> Beli Tiket</Button>
        </div>
      )}
    </div>
  )
}
