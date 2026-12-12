
import { supabase } from '@/lib/supabaseClient'

const ensureSupabase = () => {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.')
}

const ensureUser = async (userId) => {
  ensureSupabase()

  const { data: { user }, error } = await supabase.auth.getUser()
  if (error) throw error

  if (!user) throw new Error('Silakan login terlebih dahulu.')
  if (userId && user.id !== userId) {
    throw new Error('Anda tidak memiliki akses ke notifikasi ini.')
  }

  return user
}

const ensureAdmin = async () => {
  const user = await ensureUser()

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

export async function listNotifications(userId) {
  await ensureUser(userId)

  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })

  if (error) throw error
  return data || []
}

export async function countUnread(userId) {
  await ensureUser(userId)

  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('is_read', false)

  if (error) throw error
  return count || 0
}

export async function markRead(userId, id) {
  await ensureUser(userId)

  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', id)
    .eq('user_id', userId)

  if (error) throw error
  return true
}

export async function markAllRead(userId) {
  await ensureUser(userId)

  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', userId)
    .eq('is_read', false)

  if (error) throw error
  return true
}

/** Admin: kirim pengumuman melalui RPC security definer. */
export async function broadcast({ title, message, audience }) {
  await ensureAdmin()

  const cleanTitle = title?.trim()
  const cleanMessage = message?.trim()

  if (!cleanTitle || !cleanMessage) {
    throw new Error('Judul dan isi pengumuman wajib diisi.')
  }

  if (!['all', 'user', 'organizer'].includes(audience)) {
    throw new Error('Target penerima tidak valid.')
  }

  const { data, error } = await supabase.rpc('admin_broadcast', {
    p_title: cleanTitle,
    p_message: cleanMessage,
    p_audience: audience,
  })

  if (error) throw error
  return data
}

/** Admin: daftar pengumuman yang pernah dikirim. */
export async function listAnnouncements() {
  await ensureAdmin()

  const { data, error } = await supabase
    .from('notifications')
    .select('title,message,notification_type,created_at,user_id')
    .eq('notification_type', 'announcement')
    .order('created_at', { ascending: false })

  if (error) throw error

  const seen = new Map()

  for (const notification of data || []) {
    const key = `${notification.title}|${notification.created_at}`

    const current = seen.get(key) || {
      ...notification,
      recipients: 0,
    }

    current.recipients += 1
    seen.set(key, current)
  }

  return [...seen.values()]
}
