import { supabase } from '@/lib/supabaseClient'

function ensureSupabase() {
  if (!supabase) {
    throw new Error('Supabase belum dikonfigurasi.')
  }
}

export async function listFavoriteIds(userId) {
  ensureSupabase()

  if (!userId) {
    throw new Error('User ID wajib diisi.')
  }

  const { data, error } = await supabase
    .from('favorites')
    .select('event_id')
    .eq('user_id', userId)

  if (error) throw error

  return new Set((data || []).map((item) => item.event_id))
}

export async function listFavorites(userId) {
  ensureSupabase()

  if (!userId) {
    throw new Error('User ID wajib diisi.')
  }

  const { data, error } = await supabase
    .from('favorites')
    .select(`
      id,
      user_id,
      event_id,
      created_at,
      event:events(
        *,
        category:categories(*),
        region:regions(*),
        organizer:profiles(*),
        performers:event_performers(*),
        schedules(*),
        media(*),
        statistics:event_statistics(*)
      )
    `)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })

  if (error) throw error

  return (data || [])
    .filter((item) => item.event)
    .map((item) => ({
      ...item.event,
      category: item.event.category,
      region: item.event.region,
      organizer: item.event.organizer,
      performers: item.event.performers || [],
      schedules: item.event.schedules || [],
      media: item.event.media || [],
      statistics: item.event.statistics?.[0] || null,
      favorite_created_at: item.created_at,
    }))
}

export async function toggleFavorite(userId, eventId) {
  ensureSupabase()

  if (!userId || !eventId) {
    throw new Error('User ID dan Event ID wajib diisi.')
  }

  const { data: existing, error: checkError } = await supabase
    .from('favorites')
    .select('id')
    .eq('user_id', userId)
    .eq('event_id', eventId)
    .maybeSingle()

  if (checkError) throw checkError

  if (existing) {
    const { error } = await supabase
      .from('favorites')
      .delete()
      .eq('id', existing.id)

    if (error) throw error

    return false
  }

  const { error } = await supabase
    .from('favorites')
    .insert({
      user_id: userId,
      event_id: eventId,
    })

  if (error) throw error

  return true
}