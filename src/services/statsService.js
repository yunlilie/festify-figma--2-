
import { supabase } from '@/lib/supabaseClient'

const ctr = (clicks, views) => (views ? (clicks / views) * 100 : 0)

const ensureUser = async (userId) => {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.')

  const { data: { user }, error } = await supabase.auth.getUser()
  if (error) throw error
  if (!user) throw new Error('Silakan login terlebih dahulu.')

  if (userId && user.id !== userId) {
    throw new Error('Anda tidak memiliki akses.')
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
  if (data.role !== 'admin') throw new Error('Akses admin diperlukan.')

  return user
}

const getStartDate = (days) => {
  const safeDays = Math.max(1, Math.min(Number(days) || 30, 365))
  const date = new Date()
  date.setDate(date.getDate() - safeDays + 1)
  return date.toISOString().slice(0, 10)
}

const buildSeries = (dailyRows, days) => {
  const byDate = new Map()

  for (const row of dailyRows || []) {
    const current = byDate.get(row.stat_date) || {
      date: row.stat_date,
      views: 0,
      ticket_clicks: 0,
      favorites: 0,
    }

    current.views += Number(row.views || 0)
    current.ticket_clicks += Number(row.ticket_clicks || 0)
    current.favorites += Number(row.favorites || 0)

    byDate.set(row.stat_date, current)
  }

  return [...byDate.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-Math.max(1, Number(days) || 30))
}

const getEventStatistics = (events, statistics, dailyRows) => {
  const statsMap = new Map(
    (statistics || []).map((item) => [String(item.event_id), item])
  )

  const dailyMap = new Map()

  for (const row of dailyRows || []) {
    const key = String(row.event_id)
    const current = dailyMap.get(key) || {
      total_ticket_clicks: 0,
      total_views: 0,
      total_favorites: 0,
    }

    current.total_ticket_clicks += Number(row.ticket_clicks || 0)
    current.total_views += Number(row.views || 0)
    current.total_favorites += Number(row.favorites || 0)

    dailyMap.set(key, current)
  }

  return (events || []).map((event) => {
    const stats = statsMap.get(String(event.id)) || {}
    const daily = dailyMap.get(String(event.id)) || {}

    return {
      ...event,
      total_views: Number(stats.total_views ?? daily.total_views ?? 0),
      total_favorites: Number(
        stats.total_favorites ?? daily.total_favorites ?? 0
      ),
      total_reviews: Number(stats.total_reviews || 0),
      total_ticket_clicks: Number(daily.total_ticket_clicks || 0),
      average_rating: Number(stats.average_rating || 0),
      statistics: {
        ...stats,
        total_views: Number(stats.total_views ?? daily.total_views ?? 0),
        total_favorites: Number(
          stats.total_favorites ?? daily.total_favorites ?? 0
        ),
        total_reviews: Number(stats.total_reviews || 0),
        average_rating: Number(stats.average_rating || 0),
      },
    }
  })
}

const sum = (rows, key) =>
  rows.reduce((total, row) => total + Number(row[key] || 0), 0)

const getDailyRows = async (eventIds, days) => {
  if (!eventIds.length) return []

  const { data, error } = await supabase
    .from('event_daily_stats')
    .select('event_id,stat_date,views,ticket_clicks,favorites,reviews')
    .in('event_id', eventIds)
    .gte('stat_date', getStartDate(days))
    .order('stat_date', { ascending: true })

  if (error) throw error
  return data || []
}

export async function getOrganizerOverview(
  organizerId,
  { days = 30, eventId = '' } = {}
) {
  await ensureUser(organizerId)

  if (!organizerId) throw new Error('Organizer ID wajib diisi.')

  let query = supabase
    .from('events')
    .select(`
      *,
      category:categories(*),
      region:regions(*),
      statistics:event_statistics(*)
    `)
    .eq('organizer_id', organizerId)

  if (eventId) query = query.eq('id', eventId)

  const { data: events, error } = await query.order('created_at', {
    ascending: false,
  })

  if (error) throw error

  const eventIds = (events || []).map((event) => event.id)
  const statistics = (events || []).flatMap(
    (event) => event.statistics || []
  )

  const dailyRows = await getDailyRows(eventIds, days)

  const perEvent = getEventStatistics(events, statistics, dailyRows)
  const totals = {
    events: perEvent.length,
    published: perEvent.filter((event) => event.status === 'published').length,
    views: sum(perEvent, 'total_views'),
    favorites: sum(perEvent, 'total_favorites'),
    reviews: sum(perEvent, 'total_reviews'),
    ticket_clicks: sum(perEvent, 'total_ticket_clicks'),
  }

  const rated = perEvent.filter((event) => event.total_reviews > 0)

  totals.ctr = ctr(totals.ticket_clicks, totals.views)
  totals.average_rating = rated.length
    ? rated.reduce(
        (total, event) =>
          total + event.average_rating * event.total_reviews,
        0
      ) / totals.reviews
    : 0

  return {
    totals,
    series: buildSeries(dailyRows, days),
    perEvent: perEvent
      .map((event) => ({
        ...event,
        ctr: ctr(event.total_ticket_clicks, event.total_views),
      }))
      .sort((a, b) => b.total_views - a.total_views),
  }
}

export async function getPlatformStats({ days = 30 } = {}) {
  await ensureAdmin()

  const [
    profilesResult,
    eventsResult,
    reviewsResult,
    favoritesResult,
    categoriesResult,
  ] = await Promise.all([
    supabase.from('profiles').select('id,role'),
    supabase.from('events').select(`
      *,
      category:categories(*),
      statistics:event_statistics(*)
    `),
    supabase.from('reviews').select('id,status'),
    supabase.from('favorites').select('id'),
    supabase.from('categories').select('id,name'),
  ])

  for (const result of [
    profilesResult,
    eventsResult,
    reviewsResult,
    favoritesResult,
    categoriesResult,
  ]) {
    if (result.error) throw result.error
  }

  const profiles = profilesResult.data || []
  const events = eventsResult.data || []
  const reviews = reviewsResult.data || []
  const favorites = favoritesResult.data || []
  const categories = categoriesResult.data || []

  const statistics = events.flatMap((event) => event.statistics || [])
  const eventIds = events.map((event) => event.id)
  const dailyRows = await getDailyRows(eventIds, days)

  const perEvent = getEventStatistics(events, statistics, dailyRows)

  const views = sum(perEvent, 'total_views')
  const clicks = sum(perEvent, 'total_ticket_clicks')

  const byCategory = new Map()

  for (const event of events) {
    const category = event.category
    if (!category) continue

    byCategory.set(
      category.id,
      (byCategory.get(category.id) || {
        name: category.name,
        total: 0,
      })
    )

    byCategory.get(category.id).total += 1
  }

  return {
    users: profiles.length,

    byRole: ['user', 'organizer', 'admin'].map((role) => ({
      role,
      total: profiles.filter((profile) => profile.role === role).length,
    })),

    events: events.length,

    byStatus: ['draft', 'published', 'cancelled', 'completed'].map(
      (status) => ({
        status,
        total: events.filter((event) => event.status === status).length,
      })
    ),

    reviews: reviews.length,
    hiddenReviews: reviews.filter((review) => review.status === false).length,
    favorites: favorites.length,
    views,
    clicks,
    ctr: ctr(clicks, views),

    series: buildSeries(dailyRows, days),

    byCategory: [...byCategory.values()]
      .filter((category) => category.total)
      .sort((a, b) => b.total - a.total),

    topEvents: perEvent
      .sort((a, b) => b.total_views - a.total_views)
      .slice(0, 5),
  }
}
