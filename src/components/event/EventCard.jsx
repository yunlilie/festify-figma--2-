import { Link } from 'react-router-dom'
import { Heart, MapPin, Star } from 'lucide-react'
import Poster from '../ui/Poster'
import Button from '../ui/Button'
import { useFavorites } from '@/context/FavoritesContext'
import { recordTicketClick } from '@/services/eventService'
import { formatPrice, formatShortDate } from '@/utils/format'

export const canBuyTicket = (e) =>
  e.status === 'published' && !!e.ticket_url && new Date(e.end_date || e.start_date) >= new Date()

export const openTicket = (e) => {
  recordTicketClick(e.id)
  window.open(e.ticket_url, '_blank', 'noopener,noreferrer')
}

/**
 * Kartu event sesuai desain Figma.
 * layout="wide"  → gambar lanskap (beranda, event serupa, dashboard organizer)
 * layout="tall"  → poster 3:4 "kartu memanjang" (halaman jelajah)
 * `footer` menggantikan tombol Lihat Detail / Beli Sekarang (dipakai di dashboard organizer).
 */
export default function EventCard({ event, layout = 'wide', eager, footer, badge, hideFavorite }) {
  const fav = useFavorites()
  const active = fav.isFavorite(event.id)
  const rating = event.statistics?.average_rating || 0
  const reviews = event.statistics?.total_reviews || 0
  const buyable = canBuyTicket(event)

  return (
    <article className={`ecard ecard--${layout}`}>
      <div className="ecard__media">
        <Link to={`/events/${event.slug}`} tabIndex={-1} aria-hidden="true">
          <Poster src={event.poster_url} title={event.title} meta={event.region?.city} eager={eager} />
        </Link>
        {badge && <span className="ecard__badge">{badge}</span>}
        {!hideFavorite && (
          <span className="ecard__notch">
            <button
              type="button"
              className={`ecard__fav ${active ? 'is-active' : ''}`}
              onClick={() => fav.toggle(event.id)}
              aria-pressed={active}
              aria-label={active ? `Hapus ${event.title} dari favorit` : `Simpan ${event.title} ke favorit`}
            >
              <Heart fill={active ? 'currentColor' : 'none'} />
            </button>
          </span>
        )}
      </div>
      <div className="ecard__body">
        <h3 className="ecard__title"><Link to={`/events/${event.slug}`}>{event.title}</Link></h3>
        <div className="ecard__meta">
          <span><MapPin aria-hidden="true" className="ecard__pin" /> {event.region?.city || event.venue_name}</span>
          <span className="ecard__dot" aria-hidden="true">•</span>
          <span className="ecard__rating" aria-label={rating ? `Rating ${rating.toFixed(1)}` : 'Belum ada rating'}>
            <Star aria-hidden="true" /> <b>{rating ? rating.toFixed(1).replace('.', ',') : '–'}</b>
          </span>
        </div>
        <div className="ecard__tags">
          <span className="ecard__chips">
            {event.category && <span className="tag">{event.category.name}</span>}
            <span className="tag">{formatShortDate(event.start_date)}</span>
          </span>
          <span className="ecard__aside">{reviews ? `${reviews} ulasan` : formatPrice(event.ticket_price_min, event.ticket_price_max)}</span>
        </div>
        {footer ?? (
          <div className="ecard__actions">
            <Button variant="outline" size="sm" to={`/events/${event.slug}`}>Lihat Detail</Button>
            {buyable ? (
              <Button variant="cta" size="sm" onClick={() => openTicket(event)} aria-label={`Beli tiket ${event.title} di situs resmi (tab baru)`}>Beli Sekarang</Button>
            ) : (
              <Button variant="cta" size="sm" disabled>{event.status === 'cancelled' ? 'Dibatalkan' : 'Tiket ditutup'}</Button>
            )}
          </div>
        )}
      </div>
    </article>
  )
}
