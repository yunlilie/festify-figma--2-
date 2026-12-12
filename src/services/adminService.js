
import { supabase } from '@/lib/supabaseClient'

const ensureAdmin = async (actorId) => {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.')

  const { data: { user }, error: authError } =
    await supabase.auth.getUser()

  if (authError) throw authError
  if (!user) throw new Error('Silakan login terlebih dahulu.')

  if (actorId && actorId !== user.id) {
    throw new Error('Anda tidak memiliki akses.')
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (error) throw error
  if (data.role !== 'admin') {
    throw new Error('Akses admin diperlukan.')
  }

  return user
}

const getEventCounts = async () => {
  const { data, error } = await supabase
    .from('events')
    .select('organizer_id')

  if (error) throw error

  const counts = new Map()

  for (const event of data || []) {
    counts.set(
      event.organizer_id,
      (counts.get(event.organizer_id) || 0) + 1
    )
  }

  return counts
}

export async function listUsers({ q = '', role = '' } = {}) {
  await ensureAdmin()

  let query = supabase
    .from('profiles')
    .select(`
      *,
      organizer:organizer_profiles!organizer_profiles_user_id_fkey(*)
    `)

  if (role) query = query.eq('role', role)

  const { data, error } = await query.order('created_at', {
    ascending: false,
  })

  if (error) throw error

  const eventCounts = await getEventCounts()
  const search = q.trim().toLowerCase()

  return (data || [])
    .map((profile) => ({
      ...profile,
      organizer: Array.isArray(profile.organizer)
        ? profile.organizer[0] || null
        : profile.organizer || null,
      events: eventCounts.get(profile.id) || 0,
    }))
    .filter((profile) => {
      if (!search) return true

      return `${profile.full_name || ''} ${profile.email || ''}`
        .toLowerCase()
        .includes(search)
    })
}

export async function setUserRole(actorId, userId, role) {
  const user = await ensureAdmin(actorId)

  if (user.id === userId) {
    throw new Error('Anda tidak dapat mengubah role akun sendiri.')
  }

  if (!['user', 'organizer', 'admin'].includes(role)) {
    throw new Error('Role tidak valid.')
  }

  if (!userId) {
    throw new Error('Pengguna tidak ditemukan.')
  }

  const { data, error } = await supabase.rpc('admin_set_role', {
    p_user_id: userId,
    p_role: role,
  })

  if (error) throw error
  return data
}

export async function listOrganizers({ q = '' } = {}) {
  await ensureAdmin()

  const { data, error } = await supabase
    .from('profiles')
    .select(`
      *,
      organizer:organizer_profiles!organizer_profiles_user_id_fkey(*)
    `)
    .eq('role', 'organizer')
    .order('created_at', { ascending: false })

  if (error) throw error

  const eventCounts = await getEventCounts()
  const search = q.trim().toLowerCase()

  return (data || [])
    .map((profile) => {
      const organizer = Array.isArray(profile.organizer)
        ? profile.organizer[0] || {}
        : profile.organizer || {}

      return {
        ...profile,
        ...organizer,
        id: profile.id,
        total_events: eventCounts.get(profile.id) || 0,
      }
    })
    .map(async (organizer) => {
      const { count, error: countError } = await supabase
        .from('events')
        .select('id', { count: 'exact', head: true })
        .eq('organizer_id', organizer.id)
        .eq('status', 'published')

      if (countError) throw countError

      return { ...organizer, published: count || 0 }
    })
    .reduce(async (previous, current) => {
      const results = await previous
      results.push(await current)
      return results
    }, Promise.resolve([]))
    .then((organizers) =>
      organizers.filter((organizer) => {
        if (!search) return true

        return `${organizer.organization_name || ''} ${organizer.email || ''}`
          .toLowerCase()
          .includes(search)
      })
    )
}
