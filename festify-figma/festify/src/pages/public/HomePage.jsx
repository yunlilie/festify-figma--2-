import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, LayoutGrid, MapPin, MoreHorizontal, Search } from 'lucide-react'
import Button from '@/components/ui/Button'
import EventCard from '@/components/event/EventCard'
import CategoryIcon from '@/components/event/CategoryIcon'
import { EventGridSkeleton, ErrorState, EmptyState } from '@/components/ui/States'
import { useAsync } from '@/hooks/useAsync'
import { useAuth } from '@/context/AuthContext'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { getHomeSections, listEvents } from '@/services/eventService'
import { listCategories } from '@/services/catalogService'

const MAX_CATEGORY_TILES = 6

function Section({ title, subtitle, more, children, id }) {
  return (
    <section className="home-section container" id={id}>
      <div className="home-section__head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {more && <Link className="pill-link" to={more}>Lihat semua</Link>}
      </div>
      {children}
    </section>
  )
}

const Grid = ({ items }) => (
  <div className="event-grid event-grid--4">
    {items.map((e, i) => <EventCard key={e.id} event={e} eager={i < 2} />)}
  </div>
)

export default function HomePage() {
  useDocumentTitle()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const home = useAsync(() => getHomeSections(user?.id), [user?.id])
  const cats = useAsync(listCategories, [])
  const picked = useAsync(
    () => (category ? listEvents({ category, sort: 'popular', pageSize: 4 }).then((r) => r.data) : Promise.resolve(null)),
    [category],
  )

  const submit = (e) => {
    e.preventDefault()
    navigate(q.trim() ? `/explore?q=${encodeURIComponent(q.trim())}` : '/explore')
  }

  const d = home.data
  const tiles = (cats.data || []).slice(0, MAX_CATEGORY_TILES)
  const activeCat = (cats.data || []).find((c) => c.slug === category)
  const pickedItems = category ? picked.data : d?.recommended.slice(0, 4)

  return (
    <>
      <section className="home-hero">
        <div className="container home-hero__inner">
          <h1>Temukan Event Favorit<br />Sesuai kategori pilihanmu</h1>
          <p>Cari konser, workshop, pameran, hingga festival di sekitarmu. Lihat poster, jadwal, lokasi, dan ulasan pengunjung sebelum memutuskan datang.</p>
          <form className="home-search" role="search" onSubmit={submit}>
            <Search aria-hidden="true" />
            <input type="search" placeholder="Cari konser, workshop, pameran, atau festival…" aria-label="Cari event" value={q} onChange={(e) => setQ(e.target.value)} />
            <Button type="submit" variant="accent">Cari</Button>
          </form>
        </div>
      </section>

      <Section title="Jelajahi sesuai minatmu" subtitle="Mulai dari kategori favoritmu.">
        <div className="cat-row" role="group" aria-label="Pilih kategori">
          <button type="button" className="cat-pick" aria-pressed={!category} onClick={() => setCategory('')}>
            <span className="cat-pick__icon"><LayoutGrid aria-hidden="true" /></span>
            <span className="cat-pick__label">Semua</span>
          </button>
          {tiles.map((c) => (
            <button key={c.id} type="button" className="cat-pick" aria-pressed={category === c.slug} onClick={() => setCategory(c.slug)}>
              <span className="cat-pick__icon"><CategoryIcon slug={c.slug} /></span>
              <span className="cat-pick__label">{c.name}</span>
            </button>
          ))}
          <Link to="/explore" className="cat-pick">
            <span className="cat-pick__icon"><MoreHorizontal aria-hidden="true" /></span>
            <span className="cat-pick__label">Lainnya</span>
          </Link>
        </div>
      </Section>

      {home.loading ? (
        <section className="home-section container"><EventGridSkeleton count={4} className="event-grid--4" /></section>
      ) : home.error ? (
        <section className="home-section container"><ErrorState message={home.error} onRetry={home.reload} /></section>
      ) : !d.totalEvents ? (
        <section className="home-section container"><EmptyState title="Belum ada event" description="Event yang diterbitkan penyelenggara akan muncul di sini." /></section>
      ) : (
        <>
          <Section
            title={activeCat ? `Event ${activeCat.name}` : 'Event pilihan untukmu'}
            subtitle={activeCat ? activeCat.description : user ? 'Disesuaikan dengan event yang kamu simpan.' : 'Temukan pengalaman seru dari berbagai kota.'}
            more={activeCat ? `/explore?category=${activeCat.slug}` : '/explore?sort=rating'}
          >
            {category && picked.loading ? (
              <EventGridSkeleton count={4} className="event-grid--4" />
            ) : picked.error ? (
              <ErrorState compact message={picked.error} onRetry={picked.reload} />
            ) : !pickedItems?.length ? (
              <EmptyState compact title={`Belum ada event ${activeCat?.name || ''}`} description="Coba kategori lain atau jelajahi semua event." action={<Button variant="soft" onClick={() => setCategory('')}>Lihat semua kategori</Button>} />
            ) : (
              <Grid items={pickedItems} />
            )}
          </Section>

          <Section title="Lagi ramai" subtitle="Event yang paling banyak dilihat minggu ini." more="/explore?sort=popular">
            <Grid items={d.popular.slice(0, 4)} />
          </Section>

          <Section title="Baru masuk" subtitle="Event terbaru dari para penyelenggara." more="/explore?sort=newest">
            <Grid items={d.latest.slice(0, 4)} />
          </Section>

          <Section title="Jelajahi per wilayah" subtitle="Cari event yang paling dekat denganmu.">
            <div className="region-pills">
              {d.regions.map((r) => (
                <Link key={r.id} to={`/explore?region=${r.slug}`} className="region-pill">
                  <MapPin aria-hidden="true" />
                  <span>{r.city}</span>
                  <b>{r.total}</b>
                </Link>
              ))}
            </div>
          </Section>
        </>
      )}

      <div className="container">
        <section className="cta-band">
          <div>
            <h2>Belum ketemu yang cocok?</h2>
            <p>Saring semua event berdasarkan kategori, tanggal, wilayah, dan rentang harga, dari yang gratis sampai festival besar.</p>
          </div>
          <div className="row">
            <Button to="/explore" variant="amber" size="lg">Jelajahi semua event <ArrowRight /></Button>
            <Button to="/register?type=organizer" variant="secondary" size="lg">Promosikan event</Button>
          </div>
        </section>
      </div>
    </>
  )
}
