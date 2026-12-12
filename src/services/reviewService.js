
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

const normalize = (s = '') =>
  s.toLowerCase()
    .replace(/[0@]/g, 'o')
    .replace(/[1!]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/\$/g, 's')

export const findBlockedWord = async (text = '') => {
  ensureSupabase()

  const { data, error } = await supabase
    .from('blocked_words')
    .select('word')

  if (error) throw error

  const normalizedText = normalize(text)

  return (data || []).find((item) => {
    const word = normalize(item.word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const pattern = new RegExp(
      `(^|[^a-z])${word.replace(/\s+/g, '\\s+')}($|[^a-z])`
    )
    return pattern.test(normalizedText)
  })?.word || null
}

const reviewSelect = `
  *,
  user:profiles!reviews_user_id_fkey(
    id,full_name,avatar_url
  ),
  event:events!reviews_event_id_fkey(
    id,title,slug
  ),
  reply:replies(*)
`

const normalizeReview = (review) => {
  if (!review) return null

  return {
    ...review,
    status: review.status === false ? 'hidden' : 'visible',
    reply: Array.isArray(review.reply)
      ? review.reply[0] || null
      : review.reply || null,
  }
}

export async function listEventReviews(eventId) {
  ensureSupabase()

  const { data, error } = await supabase
    .from('reviews')
    .select(reviewSelect)
    .eq('event_id', eventId)
    .or('status.is.null,status.eq.true')
    .order('created_at', { ascending: false })

  if (error) throw error
  return (data || []).map(normalizeReview)
}

export async function submitReview(userId, eventId, { rating, comment }) {
  await ensureUser(userId)

  const r = Number(rating)
  if (!Number.isInteger(r) || r < 1 || r > 5) {
    throw new Error('Pilih rating 1 sampai 5 bintang.')
  }

  const text = (comment || '').trim()
  if (text.length < 10) throw new Error('Ulasan minimal 10 karakter.')
  if (text.length > 1000) throw new Error('Ulasan maksimal 1.000 karakter.')

  const bad = await findBlockedWord(text)
  if (bad) {
    throw new Error(
      'Ulasan tidak dapat dikirim karena mengandung kata yang tidak diperbolehkan. Gunakan bahasa yang sopan.'
    )
  }

  const { data, error } = await supabase
    .from('reviews')
    .upsert({
      user_id: userId,
      event_id: eventId,
      rating: r,
      comment: text,
      status: true,
      updated_at: new Date().toISOString(),
    }, {
      onConflict: 'user_id,event_id',
    })
    .select(reviewSelect)
    .single()

  if (error) throw error
  return normalizeReview(data)
}

export async function getMyReview(userId, eventId) {
  await ensureUser(userId)

  const { data, error } = await supabase
    .from('reviews')
    .select(reviewSelect)
    .eq('user_id', userId)
    .eq('event_id', eventId)
    .maybeSingle()

  if (error) throw error
  return normalizeReview(data)
}

export async function deleteMyReview(userId, reviewId) {
  await ensureUser(userId)

  const { error } = await supabase
    .from('reviews')
    .delete()
    .eq('id', reviewId)
    .eq('user_id', userId)

  if (error) throw error
  return true
}

/* ================= Organizer ================= */

export async function listOrganizerReviews(
  organizerId,
  { eventId = '', rating = '' } = {}
) {
  await ensureUser(organizerId)

  let query = supabase
    .from('reviews')
    .select(`
      ${reviewSelect}
    `)
    .eq('events.organizer_id', organizerId)
    .or('status.is.null,status.eq.true')

  if (eventId) query = query.eq('event_id', eventId)
  if (rating) query = query.eq('rating', Number(rating))

  const { data, error } = await query.order('created_at', {
    ascending: false,
  })

  if (error) throw error
  return (data || []).map(normalizeReview)
}

export async function replyToReview(organizerId, reviewId, text) {
  await ensureUser(organizerId)

  const t = (text || '').trim()
  if (t.length < 2) throw new Error('Balasan tidak boleh kosong.')

  const bad = await findBlockedWord(t)
  if (bad) throw new Error('Balasan mengandung kata yang tidak diperbolehkan.')

  const { data: review, error: reviewError } = await supabase
    .from('reviews')
    .select('id,event:events!reviews_event_id_fkey(organizer_id)')
    .eq('id', reviewId)
    .single()

  if (reviewError) throw reviewError

  if (review.event?.organizer_id !== organizerId) {
    throw new Error('Anda hanya bisa membalas ulasan event milik Anda.')
  }

  const { data, error } = await supabase
    .from('replies')
    .upsert({
      review_id: reviewId,
      organizer_id: organizerId,
      reply: t,
    }, {
      onConflict: 'review_id',
    })
    .select('*')
    .single()

  if (error) throw error
  return data
}

export async function deleteReply(organizerId, reviewId) {
  await ensureUser(organizerId)

  const { error } = await supabase
    .from('replies')
    .delete()
    .eq('review_id', reviewId)
    .eq('organizer_id', organizerId)

  if (error) throw error
  return true
}

/* ================= Admin moderation ================= */

export async function listAllReviews({ status = '', q = '' } = {}) {
  await ensureAdmin()

  let query = supabase
    .from('reviews')
    .select(reviewSelect)

  if (status === 'visible') query = query.eq('status', true)
  if (status === 'hidden') query = query.eq('status', false)

  if (q.trim()) {
    query = query.ilike('comment', `%${q.trim()}%`)
  }

  const { data, error } = await query.order('created_at', {
    ascending: false,
  })

  if (error) throw error

  let rows = (data || []).map(normalizeReview)

  if (q.trim()) {
    const term = q.toLowerCase()
    rows = rows.filter((r) =>
      `${r.comment || ''} ${r.user?.full_name || ''} ${r.event?.title || ''}`
        .toLowerCase()
        .includes(term)
    )
  }

  return rows
}

export async function setReviewStatus(reviewId, status) {
  await ensureAdmin()

  const dbStatus = status === 'visible' ? true : status === 'hidden' ? false : null

  if (dbStatus === null) throw new Error('Status ulasan tidak valid.')

  const { data, error } = await supabase
    .from('reviews')
    .update({ status: dbStatus })
    .eq('id', reviewId)
    .select('*')
    .single()

  if (error) throw error
  return normalizeReview(data)
}

export async function adminDeleteReview(reviewId) {
  await ensureAdmin()

  const { error } = await supabase
    .from('reviews')
    .delete()
    .eq('id', reviewId)

  if (error) throw error
  return true
}

/* ================= Blocked words ================= */

export async function listBlockedWords() {
  await ensureAdmin()

  const { data, error } = await supabase
    .from('blocked_words')
    .select('*')
    .order('word', { ascending: true })

  if (error) throw error
  return data || []
}

export async function addBlockedWord(word) {
  await ensureAdmin()

  const w = (word || '').trim().toLowerCase()
  if (w.length < 2) throw new Error('Kata minimal 2 huruf.')

  const { data: existing, error: checkError } = await supabase
    .from('blocked_words')
    .select('id')
    .eq('word', w)
    .maybeSingle()

  if (checkError) throw checkError
  if (existing) throw new Error('Kata sudah ada di daftar.')

  const { data, error } = await supabase
    .from('blocked_words')
    .insert({ word: w })
    .select('*')
    .single()

  if (error) throw error
  return data
}

export async function removeBlockedWord(id) {
  await ensureAdmin()

  const { error } = await supabase
    .from('blocked_words')
    .delete()
    .eq('id', id)

  if (error) throw error
  return true
}
