import { Fragment } from 'react'
import { Link } from 'react-router-dom'

const LINKS = [
  { to: '/', label: 'Beranda' },
  { to: '/explore', label: 'Jelajahi Event' },
  { to: '/faq', label: 'Bantuan' },
  { to: '/register?type=organizer', label: 'Jadi organizer' },
]

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer__row">
        <Link to="/" className="footer__brand">Festify</Link>
        <p className="footer__tag">Temukan cerita baru di setiap event. Tiket dibeli langsung di platform resmi penyelenggara.</p>
        <nav className="footer__links" aria-label="Tautan footer">
          {LINKS.map((l, i) => (
            <Fragment key={l.to}>
              {i > 0 && <span aria-hidden="true">·</span>}
              <Link to={l.to}>{l.label}</Link>
            </Fragment>
          ))}
        </nav>
      </div>
      <div className="container footer__bottom">
        <span>© {new Date().getFullYear()} Festify</span>
        <span><Link to="/syarat-ketentuan">Syarat &amp; Ketentuan</Link> · <Link to="/kebijakan-privasi">Kebijakan Privasi</Link></span>
      </div>
    </footer>
  )
}
