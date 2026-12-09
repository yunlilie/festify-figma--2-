
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Heart,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  User,
  Bell,
  Megaphone,
} from 'lucide-react'

import Avatar from '../ui/Avatar'
import { RoleBadge } from '../ui/Badge'
import { useAuth } from '@/context/AuthContext'

export default function UserMenu() {
  const { profile, user, signOut } = useAuth()

  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    const close = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false)
      }
    }

    const esc = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }

    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)

    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [])

  const logout = async () => {
    setOpen(false)

    try {
      await signOut()
      navigate('/')
    } catch (error) {
      console.error('Gagal logout:', error)
    }
  }

  const item = (to, Icon, label) => (
    <Link
      className="menu__item"
      to={to}
      role="menuitem"
      onClick={() => setOpen(false)}
    >
      <Icon aria-hidden="true" />
      {label}
    </Link>
  )

  // Fallback ketika profil belum berhasil dimuat
  const fullName =
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split('@')[0] ||
    'Pengguna Festify'

  const avatarUrl =
    profile?.avatar_url ||
    user?.user_metadata?.avatar_url ||
    user?.user_metadata?.picture ||
    null

  const email = profile?.email || user?.email || ''

  const role = profile?.role || user?.user_metadata?.role || 'user'

  return (
    <div className="nav__user" ref={ref}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Menu akun"
        onClick={() => setOpen((o) => !o)}
      >
        <Avatar src={avatarUrl} name={fullName} />
      </button>

      {open && (
        <div className="menu" role="menu">
          <div className="menu__head">
            <strong
              className="text-sm"
              style={{ display: 'block' }}
            >
              {fullName}
            </strong>

            <span
              className="text-xs text-muted"
              style={{ display: 'block', marginBottom: 6 }}
            >
              {email}
            </span>

            <RoleBadge role={role} />
          </div>

          {role === 'organizer' &&
            item('/organizer', LayoutDashboard, 'Dashboard organizer')}

          {role === 'admin' &&
            item('/admin', ShieldCheck, 'Panel admin')}

          {item('/profile', User, 'Profil saya')}
          {item('/favorites', Heart, 'Event favorit')}
          {item('/notifications', Bell, 'Notifikasi')}

          {role === 'user' &&
            item('/become-organizer', Megaphone, 'Jadi organizer')}

          <button
            type="button"
            className="menu__item"
            role="menuitem"
            onClick={logout}
          >
            <LogOut aria-hidden="true" />
            Keluar
          </button>
        </div>
      )}
    </div>
  )
}
