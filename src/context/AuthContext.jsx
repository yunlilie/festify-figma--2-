import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'

import { supabase, isSupabaseConfigured } from '@/lib/supabaseClient'
import { isEmail, passwordIssues } from '@/utils/validators'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)

  // Mengambil profil dari database Supabase
  const fetchProfile = useCallback(async (userId) => {
    if (!supabase || !userId) {
      setProfile(null)
      return null
    }

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()

    if (error) {
      console.error('Gagal mengambil profil:', error)
      return null
    }

    setProfile(data)
    return data
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false)
      return
    }

    let mounted = true

    const initialize = async () => {
      const { data, error } = await supabase.auth.getSession()
      if (error) console.error('Gagal mengambil session:', error)
      if (!mounted) return

      setSession(data?.session ?? null)

      if (data?.session?.user) {
        await fetchProfile(data.session.user.id)
      }

      if (mounted) setLoading(false)
    }

    initialize()

   const { data: { subscription } } = supabase.auth.onAuthStateChange(
  (_event, currentSession) => {
    if (!mounted) return

    setSession(currentSession ?? null)

    if (currentSession?.user) {
      setLoading(true)

      setTimeout(async () => {
        if (!mounted) return

        try {
          await fetchProfile(currentSession.user.id)
        } finally {
          if (mounted) setLoading(false)
        }
      }, 0)
    } else {
      setProfile(null)
      setLoading(false)
    }
  }
)
    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [fetchProfile])

  // REGISTER
  const signUp = useCallback(async ({
    fullName,
    email,
    password,
    accountType,
    organizationName,
  }) => {
    if (!supabase) throw new Error('Supabase belum dikonfigurasi.')

    if (!isEmail(email)) {
      throw new Error('Format email tidak valid.')
    }

    if (passwordIssues(password).length) {
      throw new Error('Password belum memenuhi persyaratan.')
    }

    const role = accountType === 'organizer' ? 'organizer' : 'user'

    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: fullName.trim(),
          role,
          organization_name: organizationName?.trim() || '',
        },
      },
    })

    if (error) throw error

    return {
      needsVerification: !data.session,
      email: data.user?.email,
      user: data.user,
    }
  }, [])

  // LOGIN
  const signIn = useCallback(async ({ email, password }) => {
    if (!supabase) throw new Error('Supabase belum dikonfigurasi.')

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })

    if (error) throw error

    if (data.user) {
      await fetchProfile(data.user.id)
    }

    return data.user
  }, [fetchProfile])

  // LOGIN GOOGLE
  const signInWithGoogle = useCallback(async () => {
    if (!supabase) throw new Error('Supabase belum dikonfigurasi.')

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: import.meta.env.VITE_SITE_URL || window.location.origin,
      },
    })

    if (error) throw error
  }, [])

  // RESET PASSWORD
  const sendPasswordReset = useCallback(async (email) => {
    if (!supabase) throw new Error('Supabase belum dikonfigurasi.')

    if (!isEmail(email)) {
      throw new Error('Format email tidak valid.')
    }

    const { error } = await supabase.auth.resetPasswordForEmail(
      email.trim(),
      {
        redirectTo: `${window.location.origin}/reset-password`,
      },
    )

    if (error) throw error
  }, [])

  // UPDATE PASSWORD
  const updatePassword = useCallback(async (password) => {
    if (!supabase) throw new Error('Supabase belum dikonfigurasi.')

    if (passwordIssues(password).length) {
      throw new Error('Password belum memenuhi persyaratan.')
    }

    const { error } = await supabase.auth.updateUser({ password })

    if (error) throw error
  }, [])

  // LOGOUT
  const signOut = useCallback(async () => {
    if (!supabase) return

    const { error } = await supabase.auth.signOut()

    if (error) throw error

    setSession(null)
    setProfile(null)
  }, [])

  // Refresh profil ketika data profil diedit
  const refreshProfile = useCallback(async () => {
    if (!session?.user?.id) return null
    return fetchProfile(session.user.id)
  }, [session, fetchProfile])

  const user = useMemo(() => {
    if (!session?.user) return null
    return {
      id: session.user.id,
      email: session.user.email,
      fullName:
        profile?.full_name ||
        session.user.user_metadata?.full_name ||
        session.user.user_metadata?.name ||
        session.user.email?.split('@')[0],
      avatarUrl:
        profile?.avatar_url ||
        session.user.user_metadata?.avatar_url ||
        session.user.user_metadata?.picture ||
        null,
    }
  }, [session, profile])

  // Jika sudah login (session.user ada) tapi profil di DB belum ada, default ke 'user' (bukan 'guest')
  const role = session?.user ? (profile?.role || 'user') : 'guest'

  const value = useMemo(() => ({
    user,
    profile,
    role,
    isAuthenticated: !!session?.user,
    loading,
    signIn,
    signUp,
    signInWithGoogle,
    sendPasswordReset,
    updatePassword,
    signOut,
    refreshProfile,
  }), [
    user,
    profile,
    role,
    session,
    loading,
    signIn,
    signUp,
    signInWithGoogle,
    sendPasswordReset,
    updatePassword,
    signOut,
    refreshProfile,
  ])

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth harus dipakai di dalam AuthProvider')
  }

  return context
}