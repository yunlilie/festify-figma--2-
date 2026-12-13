
import { supabase } from '@/lib/supabaseClient'
import { PAGE_SIZE } from '@/utils/constants'
import { slugify } from '@/utils/slugify'

const ensureSupabase = () => {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.')
}

const ensureUser = async (userId) => {
  ensureSupabase()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error) throw error
  if (!user) throw new Error('Silakan login terlebih dahulu.')
  if (userId && user.id !== userId) {
    throw new Error('Anda tidak memiliki akses ke event ini.')
  }
  return user
}

const eventSelect = `
  *,
  category:categories(*),
  region:regions(*),
  organizer:profiles(*),
  performers:event_performers(*),
  schedules(*),
  media(*),
  statistics:event_statistics(*)
`

const normalizeEvent = (event) => {
  if (!event) return null

  const statistics = Array.isArray(event.statistics)
    ? event.statistics[0] || null
    : event.statistics || null

  return {
    ...event,
    category: event.category || null,
    region: event.region || null,
    organizer: event.organizer || null,
    performers: [...(event.performers || [])].sort(
      (a, b) => a.sort_order - b.sort_order
    ),
    schedules: [...(event.schedules || [])].sort(
      (a, b) => a.sort_order - b.sort_order
    ),
    media: [...(event.media || [])].sort(
      (a, b) => a.sort_order - b.sort_order
    ),
    statistics: statistics || {
      total_views: 0,
      total_favorites: 0,
      total_reviews: 0,
      average_rating: 0,
    },
  }
}

const isPublic = (event) =>
  event.status === 'published' && !event.archived_at

const dateWindow = (preset, from, to) => {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)

  switch (preset) {
    case 'today':
      end.setDate(end.getDate() + 1)
      return [start, end]
    case 'week':
      end.setDate(end.getDate() + 7)
      return [start, end]
    case 'month':
      return [start, new Date(start.getFullYear(), start.getMonth() + 1, 1)]
    case 'weekend': {
      const dow = start.getDay()
      const s = new Date(start)
      s.setDate(s.getDate() + ((6 - dow + 7) % 7))
      const e = new Date(s)
      e.setDate(e.getDate() + 2)
      return [dow === 0 ? start : s, e]
    }
    case 'custom':
      return [
        from ? new Date(from) : null,
        to ? new Date(new Date(to).getTime() + 86400000) : null,
      ]
    default:
      return [null, null]
  }
}

export async function listEvents({
  q = '',
  category = '',
  region = '',
  date = '',
  from = '',
  to = '',
  min = '',
  max = '',
  sort = 'upcoming',
  page = 1,
  pageSize = PAGE_SIZE,
} = {}) {
  ensureSupabase()

  const [ds, de] = dateWindow(date, from, to)

  let query = supabase
    .from('events')
    .select(eventSelect, { count: 'exact' })
    .eq('status', 'published')
    .is('archived_at', null)

  if (q.trim()) {
    const term = q.trim().replace(/[,%()]/g, ' ')
    query = query.or(`title.ilike.%${term}%,description.ilike.%${term}%`)
  }

  if (category) {
    const { data: cat, error } = await supabase
      .from('categories')
      .select('id')
      .eq('slug', category)
      .maybeSingle()
    if (error) throw error
    if (!cat) return { data: [], count: 0 }
    query = query.eq('category_id', cat.id)
  }

  if (region) {
    const { data: reg, error } = await supabase
      .from('regions')
      .select('id')
      .eq('slug', region)
      .maybeSingle()
    if (error) throw error
    if (!reg) return { data: [], count: 0 }
    query = query.eq('region_id', reg.id)
  }

  if (ds) query = query.gte('end_date', ds.toISOString())
  if (de) query = query.lt('start_date', de.toISOString())
  if (min !== '') query = query.gte('ticket_price_max', Number(min))
  if (max !== '') query = query.lte('ticket_price_min', Number(max))

  const sorters = {
    upcoming: ['start_date', true],
    newest: ['created_at', false],
    popular: ['event_statistics.total_views', false],
    rating: ['event_statistics.average_rating', false],
    price_asc: ['ticket_price_min', true],
    price_desc: ['ticket_price_max', false],
  }

  const [column, ascending] = sorters[sort] || sorters.upcoming

  if (column.startsWith('event_statistics.')) {
    query = query.order('created_at', { ascending: false })
  } else {
    query = query.order(column, { ascending, nullsFirst: false })
  }

  const fromIndex = Math.max(0, (page - 1) * pageSize)
  query = query.range(fromIndex, fromIndex + pageSize - 1)

  const { data, error, count } = await query
  if (error) throw error

  let rows = (data || []).map(normalizeEvent)

  if (sort === 'popular') {
    rows.sort((a, b) =>
      Number(b.statistics.total_views || 0) -
      Number(a.statistics.total_views || 0)
    )
  } else if (sort === 'rating') {
    rows.sort((a, b) =>
      Number(b.statistics.average_rating || 0) -
      Number(a.statistics.average_rating || 0)
    )
  }

  return { data: rows, count: count || 0 }
}

export async function getHomeSections(userId) {
  ensureSupabase()

  const { data: events, error } = await supabase
    .from('events')
    .select(eventSelect)
    .eq('status', 'published')
    .is('archived_at', null)
    .order('start_date', { ascending: true })

  if (error) throw error

  const pub = (events || []).map(normalizeEvent)
  const popular = [...pub]
    .sort((a, b) => Number(b.statistics.total_views || 0) - Number(a.statistics.total_views || 0))
    .slice(0, 8)

  const latest = [...pub]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 8)

  let favorites = []
  if (userId) {
    const { data, error: favoriteError } = await supabase
      .from('favorites')
      .select('event_id')
      .eq('user_id', userId)

    if (favoriteError) throw favoriteError
    favorites = data || []
  }

  const favoriteIds = new Set(favorites.map((f) => f.event_id))
  const favoriteCategories = new Set(
    pub.filter((e) => favoriteIds.has(e.id)).map((e) => e.category_id)
  )

  let recommended = pub.filter(
    (e) => favoriteCategories.has(e.category_id) && !favoriteIds.has(e.id)
  )

  if (recommended.length < 4) {
    recommended = [
      ...recommended,
      ...[...pub]
        .sort((a, b) =>
          Number(b.statistics.average_rating || 0) -
          Number(a.statistics.average_rating || 0)
        )
        .filter((e) => !recommended.some((r) => r.id === e.id)),
    ]
  }

  const { data: regions, error: regionError } = await supabase
    .from('regions')
    .select('*')

  if (regionError) throw regionError

  const regionCounts = (regions || [])
    .map((r) => ({
      ...r,
      total: pub.filter((e) => e.region_id === r.id).length,
    }))
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total)

  return {
    popular,
    latest,
    recommended: recommended.slice(0, 8),
    regions: regionCounts,
    totalEvents: pub.length,
  }
}

export async function getEventBySlug(slug) {
  ensureSupabase()

  const { data, error } = await supabase
  .from('events')
  .select(eventSelect)
  .eq('slug', slug)
  .in('status', ['published', 'completed', 'cancelled'])
  .is('archived_at', null)
  .maybeSingle()

if (error) throw error
return normalizeEvent(data)
  }
  
export async function getRelatedEvents(event, limit = 4) {
  ensureSupabase()
  if (!event?.id) return []

  const { data, error } = await supabase
    .from('events')
    .select(eventSelect)
    .eq('status', 'published')
    .is('archived_at', null)
    .neq('id', event.id)
    .or(`category_id.eq.${event.category_id},region_id.eq.${event.region_id}`)
    .limit(limit * 3)

  if (error) throw error

  return (data || [])
    .map(normalizeEvent)
    .sort((a, b) =>
      Number(b.category_id === event.category_id) -
      Number(a.category_id === event.category_id)
    )
    .slice(0, limit)
}

export async function listEventsByOrganizer(organizerId) {
  ensureSupabase()
  if (!organizerId) return []

  const { data, error } = await supabase
    .from('events')
    .select(eventSelect)
    .eq('organizer_id', organizerId)
    .eq('status', 'published')
    .is('archived_at', null)
    .order('start_date', { ascending: true })

  if (error) throw error
  return (data || []).map(normalizeEvent)
}

const viewedKey = 'festify_viewed'

export async function recordView(eventId) {
  ensureSupabase()
  if (!eventId) return

  try {
    const today = new Date().toISOString().slice(0, 10)
    const seen = JSON.parse(sessionStorage.getItem(viewedKey) || '{}')
    if (seen[eventId] === today) return

    const viewerKey = `guest-${eventId}-${today}`
    const { error } = await supabase.rpc('record_event_view', {
      p_event_id: eventId,
      p_viewer_key: viewerKey,
    })

    if (error) throw error

    seen[eventId] = today
    sessionStorage.setItem(viewedKey, JSON.stringify(seen))
  } catch (error) {
    if (error?.code) throw error
  }
}

export async function recordTicketClick(eventId) {
  ensureSupabase()
  if (!eventId) return

  const { error } = await supabase.rpc('record_ticket_click', {
    p_event_id: eventId,
  })

  if (error) throw error
}

export const publishChecklist = (e) => [
  { key: 'title', label: 'Judul acara', ok: !!e.title?.trim() },
  { key: 'description', label: 'Deskripsi (min. 50 karakter)', ok: (e.description?.trim().length || 0) >= 50 },
  { key: 'category', label: 'Kategori event', ok: !!e.category_id },
  { key: 'region', label: 'Wilayah', ok: !!e.region_id },
  { key: 'date', label: 'Tanggal & waktu pelaksanaan', ok: !!e.start_date && (!e.end_date || new Date(e.end_date) >= new Date(e.start_date)) },
  { key: 'venue', label: 'Venue & alamat', ok: !!e.venue_name?.trim() && !!e.address?.trim() },
  { key: 'location', label: 'Titik lokasi peta', ok: e.latitude != null && e.longitude != null },
  { key: 'performers', label: 'Minimal 1 pengisi acara', ok: (e.performers?.length || 0) > 0 },
  { key: 'schedules', label: 'Minimal 1 rundown', ok: (e.schedules?.length || 0) > 0 },
  { key: 'ticket', label: 'Link tiket resmi (https)', ok: /^https:\/\//.test(e.ticket_url || '') },
  { key: 'poster', label: 'Poster utama', ok: !!e.poster_url },
]

const replaceChildren = async (table, eventId, rows, mapper) => {
  const { error: deleteError } = await supabase
    .from(table)
    .delete()
    .eq('event_id', eventId)

  if (deleteError) throw deleteError
  if (!rows.length) return

  const payload = rows.map((row, index) => mapper(row, index, eventId))
  const { error } = await supabase.from(table).insert(payload)
  if (error) throw error
}

async function generateUniqueSlug(title, excludeId = null) {
  const baseSlug = slugify(title) || 'event'
  let candidate = baseSlug
  let counter = 2

  while (true) {
    let query = supabase
      .from('events')
      .select('id')
      .eq('slug', candidate)
      .limit(1)

    if (excludeId) {
      query = query.neq('id', excludeId)
    }

    const { data, error } = await query

    if (error) throw error
    if (!data?.length) return candidate

    candidate = `${baseSlug}-${counter}`
    counter++
  }
}

export async function saveEvent(organizerId, input) {
  await ensureUser(organizerId)

  if (!input.title?.trim()) {
  throw new Error('Judul event wajib diisi.')
}

const slug = await generateUniqueSlug(
  input.slug || input.title,
  input.id || null
)

const { schedules = [], performers = [], media = [], ...fields } = input

  const payload = {
    ...fields,
    slug,
    organizer_id: organizerId,
    ticket_price_min: fields.ticket_price_min === '' ? 0 : Number(fields.ticket_price_min ?? 0),
    ticket_price_max:
      fields.ticket_price_max === '' || fields.ticket_price_max == null
        ? null
        : Number(fields.ticket_price_max),
  }

  delete payload.id
  delete payload.category
  delete payload.region
  delete payload.organizer
  delete payload.statistics
  delete payload.created_at
  delete payload.updated_at
  delete payload.archived_at

  if (input.status === 'published' && publishChecklist(input).some((c) => !c.ok)) {
    throw new Error('Lengkapi semua data wajib sebelum menerbitkan event.')
  }

  let savedEvent

  if (input.id) {
    const { data, error } = await supabase
      .from('events')
      .update(payload)
      .eq('id', input.id)
      .eq('organizer_id', organizerId)
      .select('*')
      .single()

    if (error) throw error
    savedEvent = data
  } else {
    const { data, error } = await supabase
      .from('events')
      .insert(payload)
      .select('*')
      .single()

    if (error) throw error
    savedEvent = data
  }

  const eventId = savedEvent.id

  await replaceChildren('schedules', eventId, schedules, (row, index, id) => ({
    ...(row.id ? { id: row.id } : {}),
    event_id: id,
    title: row.title,
    description: row.description || null,
    start_time: row.start_time,
    end_time: row.end_time || null,
    speaker: row.speaker || null,
    location: row.location || null,
    sort_order: index,
  }))

  await replaceChildren('event_performers', eventId, performers, (row, index, id) => ({
    ...(row.id ? { id: row.id } : {}),
    event_id: id,
    name: row.name,
    role: row.role || null,
    photo_url: row.photo_url || null,
    sort_order: index,
  }))

  await replaceChildren('media', eventId, media, (row, index, id) => ({
    ...(row.id ? { id: row.id } : {}),
    event_id: id,
    file_url: row.file_url || row.url,
    file_type: row.file_type || 'image',
    caption: row.caption || null,
    is_primary: Boolean(row.is_primary),
    sort_order: index,
  }))

  return {
    ...savedEvent,
    schedules,
    performers,
    media,
  }
}


export async function listMyEvents(organizerId, { status = '', q = '' } = {}) {
  ensureSupabase()

  if (organizerId) {
    await ensureUser(organizerId)
  } else {
    // Jika ownerId null, hanya Admin yang boleh melihat semua event.
    const { data: { user }, error: authError } =
      await supabase.auth.getUser()

    if (authError) throw authError
    if (!user) throw new Error('Silakan login terlebih dahulu.')

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (profileError) throw profileError
    if (profile.role !== 'admin') {
      throw new Error('Akses admin diperlukan.')
    }
  }

  let query = supabase
    .from('events')
    .select(eventSelect)

  // Organizer hanya melihat event miliknya.
  // Admin dapat melihat semua event.
  if (organizerId) {
    query = query.eq('organizer_id', organizerId)
  }

  if (status === 'archived') {
    query = query.not('archived_at', 'is', null)
  } else {
    query = query.is('archived_at', null)
    if (status) query = query.eq('status', status)
  }

  if (q.trim()) {
    query = query.ilike('title', `%${q.trim()}%`)
  }

  const { data, error } = await query.order(
    'updated_at',
    { ascending: false }
  )

  if (error) throw error

  return (data || []).map(normalizeEvent)
}


export async function getEventForEdit(id, organizerId) {
  await ensureUser(organizerId)

  const { data, error } = await supabase
    .from('events')
    .select(eventSelect)
    .eq('id', id)
    .eq('organizer_id', organizerId)
    .maybeSingle()

  if (error) throw error
  return normalizeEvent(data)
}

export async function setEventStatus(id, organizerId, status, reason) {
  await ensureUser(organizerId)

  if (!['draft', 'published', 'completed', 'cancelled'].includes(status)) {
    throw new Error('Status event tidak valid.')
  }

  if (status === 'published') {
    const event = await getEventForEdit(id, organizerId)
    if (!event) throw new Error('Event tidak ditemukan.')

    if (publishChecklist(event).some((c) => !c.ok)) {
      throw new Error('Event belum lengkap. Buka form edit untuk melengkapi data wajib.')
    }
  }

  const { data, error } = await supabase
    .from('events')
    .update({
      status,
      cancel_reason: status === 'cancelled' ? reason || null : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('organizer_id', organizerId)
    .select('*')
    .single()

  if (error) throw error
  return data
}

export async function archiveEvent(id, organizerId, archive = true) {
  await ensureUser(organizerId)

  const { data, error } = await supabase
    .from('events')
    .update({
      archived_at: archive ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('organizer_id', organizerId)
    .select('*')
    .single()

  if (error) throw error
  return data
}

export async function deleteEvent(id, { asAdmin = false, organizerId } = {}) {
  ensureSupabase()

  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError) throw userError
  if (!user) throw new Error('Silakan login terlebih dahulu.')

  const { data: event, error } = await supabase
    .from('events')
    .select('id, organizer_id, status')
    .eq('id', id)
    .maybeSingle()

  if (error) throw error
  if (!event) throw new Error('Event tidak ditemukan.')

  if (asAdmin) {
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (profileError) throw profileError
    if (profile.role !== 'admin') throw new Error('Akses admin diperlukan.')
  } else {
    if (user.id !== organizerId || event.organizer_id !== user.id) {
      throw new Error('Anda tidak berhak menghapus event ini.')
    }
    if (event.status !== 'draft') {
      throw new Error('Hanya event draft yang bisa dihapus.')
    }

    const [reviews, favorites] = await Promise.all([
      supabase.from('reviews').select('id').eq('event_id', id).limit(1),
      supabase.from('favorites').select('id').eq('event_id', id).limit(1),
    ])

    if (reviews.error) throw reviews.error
    if (favorites.error) throw favorites.error

    if (reviews.data.length || favorites.data.length) {
      throw new Error('Event yang memiliki ulasan atau favorit tidak bisa dihapus. Gunakan Arsipkan.')
    }
  }

  const { error: deleteError } = await supabase
    .from('events')
    .delete()
    .eq('id', id)

  if (deleteError) throw deleteError
  return true
}
