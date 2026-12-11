import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Bell, ChevronDown, ExternalLink, HelpCircle, LogOut, Menu, Settings, Sparkles, User, CalendarDays, Check } from 'lucide-react'
import Button from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/context/AuthContext'
import { countUnread } from '@/services/notificationService'
import { initials } from '@/utils/format'

const PLANS = [
  { name: 'Starter', price: 'Gratis', current: true, perks: ['Event tanpa batas', 'Statistik views, favorit, dan klik tiket', 'Balas ulasan pengunjung'] },
  { name: 'Pro', price: 'Segera hadir', perks: ['Posisi promosi di beranda', 'Statistik per sumber kunjungan', 'Ekspor laporan ke CSV'] },
]

function PlanModal({ open, onClose }) {
  return (
    <Modal open={open} onClose={onClose} title="Paket organizer" size="lg">
      <p className="text-sm text-muted" style={{ marginBottom: 16 }}>Semua fitur inti Festify gratis untuk penyelenggara. Paket Pro sedang disiapkan.</p>
      <div className="plan-grid">
        {PLANS.map((p) => (
          <div key={p.name} className={`plan ${p.current ? 'is-current' : ''}`}>
            <div className="row-between">
              <strong className="plan__name">{p.name}</strong>
              {p.current && <span className="badge badge--pink">Paket Anda</span>}
            </div>
            <b className="plan__price">{p.price}</b>
            <ul>{p.perks.map((x) => <li key={x}><Check aria-hidden="true" /> {x}</li>)}</ul>
          </div>
        ))}
      </div>
    </Modal>
  )
}

/**
 * Layout dashboard organizer & admin (desain Figma: rail plum + header putih).
 * nav: [{ to, label, icon, end? }] · space: label di header · settingsTo: tujuan ikon pengaturan
 */
export default function DashboardLayout({ nav, space = 'Organizer space', settingsTo = '/profile', showPlan = false }) {
  const { profile, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const [menu, setMenu] = useState(false)
  const [plans, setPlans] = useState(false)
  const [unread, setUnread] = useState(0)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const menuRef = useRef(null)

  useEffect(() => {
    setOpen(false)
    setMenu(false)
    window.scrollTo(0, 0)
  }, [pathname])

  useEffect(() => {
    if (profile) countUnread(profile.id).then(setUnread).catch(() => {})
  }, [profile, pathname])

  useEffect(() => {
    const close = (e) => menuRef.current && !menuRef.current.contains(e.target) && setMenu(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const logout = async () => {
    await signOut()
    navigate('/')
  }

  const roleLabel = profile?.role === 'admin' ? 'Admin' : 'Penyelenggara'

  return (
    <div className="dash">
      <aside className={`rail ${open ? 'is-open' : ''}`} aria-label="Navigasi dashboard">
        <Link to={nav[0].to} className="rail__logo" aria-label="Festify dashboard">f</Link>
        <nav className="rail__nav">
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className="rail__link" title={n.label}>
              <n.icon aria-hidden="true" />
              <span>{n.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="rail__foot">
          <NavLink to="/faq" className="rail__link rail__link--mini" title="Bantuan"><HelpCircle aria-hidden="true" /><span>Bantuan</span></NavLink>
          <NavLink to={settingsTo} className="rail__link rail__link--mini" title="Profil & pengaturan"><Settings aria-hidden="true" /><span>Profil</span></NavLink>
          <button type="button" className="rail__link rail__link--mini" onClick={logout} title="Keluar"><LogOut aria-hidden="true" /><span>Keluar</span></button>
        </div>
      </aside>
      {open && <div className="side-scrim" onClick={() => setOpen(false)} aria-hidden="true" />}

      <div className="dash__main">
        <header className="dtop">
          <button type="button" className="nav__icon-btn dtop__burger" onClick={() => setOpen(true)} aria-label="Buka navigasi"><Menu /></button>
          <Link to={nav[0].to} className="dtop__brand">festify</Link>
          <span className="dtop__space">{space}</span>
          <span className="grow" />
          {showPlan && (
            <>
              <span className="dtop__plan"><Sparkles aria-hidden="true" /> Starter</span>
              <Button variant="amber" className="dtop__upgrade" onClick={() => setPlans(true)}>Upgrade paket</Button>
            </>
          )}
          <NavLink to="/notifications" className="nav__icon-btn" aria-label={`Notifikasi${unread ? `, ${unread} belum dibaca` : ''}`}>
            <Bell />
            {unread > 0 && <span className="nav__dot">{unread > 9 ? '9+' : unread}</span>}
          </NavLink>
          <div className="dtop__user" ref={menuRef}>
            <button type="button" onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu}>
              <span className="dtop__avatar">
                {profile?.avatar_url ? <img src={profile.avatar_url} alt="" /> : profile?.role === 'organizer' ? <CalendarDays aria-hidden="true" /> : initials(profile?.full_name)}
              </span>
              <span className="dtop__who">
                <strong>{profile?.full_name}</strong>
                <small>{roleLabel}</small>
              </span>
              <ChevronDown aria-hidden="true" className="dtop__chev" />
            </button>
            {menu && (
              <div className="menu" role="menu">
                <Link className="menu__item" role="menuitem" to="/"><ExternalLink aria-hidden="true" /> Lihat situs</Link>
                <Link className="menu__item" role="menuitem" to={settingsTo}><User aria-hidden="true" /> Profil</Link>
                <Link className="menu__item" role="menuitem" to="/notifications"><Bell aria-hidden="true" /> Notifikasi</Link>
                <button type="button" className="menu__item" role="menuitem" onClick={logout}><LogOut aria-hidden="true" /> Keluar</button>
              </div>
            )}
          </div>
        </header>
        <main className="dash__content page-enter" key={pathname}>
          <Outlet />
        </main>
        <footer className="dash__foot">
          <span>© {new Date().getFullYear()} Festify · {space}</span>
          <Link to="/faq">Pusat bantuan</Link>
        </footer>
      </div>
      {showPlan && <PlanModal open={plans} onClose={() => setPlans(false)} />}
    </div>
  )
}
