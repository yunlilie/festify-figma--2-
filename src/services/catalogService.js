
import { supabase } from '@/lib/supabaseClient'
import { slugify } from '@/utils/slugify'

class ServiceError extends Error {
  constructor(message, code = 'service_error') {
    super(message)
    this.name = 'ServiceError'
    this.code = code
  }
}

function ensureSupabase() {
  if (!supabase) {
    throw new ServiceError('Supabase belum dikonfigurasi.')
  }
}

function handleError(error) {
  if (error.code === '23505') {
    throw new ServiceError('Slug sudah digunakan.')
  }

  if (error.code === '23503') {
    throw new ServiceError('Data masih digunakan oleh event.')
  }

  throw new ServiceError(
    error.message || 'Terjadi kesalahan pada database.'
  )
}

export async function listCategories() {
  ensureSupabase()

  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .order('name', { ascending: true })

  if (error) handleError(error)
  return data || []
}

export async function listRegions() {
  ensureSupabase()

  const { data, error } = await supabase
    .from('regions')
    .select('*')
    .order('province', { ascending: true })
    .order('city', { ascending: true })

  if (error) handleError(error)
  return data || []
}

export async function saveCategory(input) {
  ensureSupabase()

  const name = input.name?.trim()
  if (!name) throw new ServiceError('Nama kategori wajib diisi.')

  const slug = slugify(input.slug || name)

  let duplicateQuery = supabase
    .from('categories')
    .select('id')
    .eq('slug', slug)

  if (input.id) duplicateQuery = duplicateQuery.neq('id', input.id)

  const { data: duplicate, error: duplicateError } =
    await duplicateQuery.maybeSingle()

  if (duplicateError) handleError(duplicateError)
  if (duplicate) throw new ServiceError('Slug kategori sudah dipakai.')

  const payload = {
    name,
    slug,
    description: input.description?.trim() || null,
  }

  const query = input.id
    ? supabase.from('categories').update(payload).eq('id', input.id)
    : supabase.from('categories').insert(payload)

  const { data, error } = await query.select().single()

  if (error) handleError(error)
  return data
}

export async function deleteCategory(id) {
  ensureSupabase()

  const { data: events, error: checkError } = await supabase
    .from('events')
    .select('id')
    .eq('category_id', id)
    .limit(1)

  if (checkError) handleError(checkError)

  if (events?.length) {
    throw new ServiceError(
      'Kategori masih dipakai oleh event. Pindahkan event terlebih dahulu.'
    )
  }

  const { error } = await supabase
    .from('categories')
    .delete()
    .eq('id', id)

  if (error) handleError(error)
  return true
}

export async function saveRegion(input) {
  ensureSupabase()

  if (!input.province?.trim() || !input.city?.trim()) {
    throw new ServiceError('Provinsi dan kota wajib diisi.')
  }

  const slug = slugify(
    input.slug || [input.city, input.district].filter(Boolean).join(' ')
  )

  let duplicateQuery = supabase
    .from('regions')
    .select('id')
    .eq('slug', slug)

  if (input.id) duplicateQuery = duplicateQuery.neq('id', input.id)

  const { data: duplicate, error: duplicateError } =
    await duplicateQuery.maybeSingle()

  if (duplicateError) handleError(duplicateError)
  if (duplicate) throw new ServiceError('Slug wilayah sudah dipakai.')

  const payload = {
    province: input.province.trim(),
    city: input.city.trim(),
    district: input.district?.trim() || null,
    slug,
  }

  const query = input.id
    ? supabase.from('regions').update(payload).eq('id', input.id)
    : supabase.from('regions').insert(payload)

  const { data, error } = await query.select().single()

  if (error) handleError(error)
  return data
}

export async function deleteRegion(id) {
  ensureSupabase()

  const { data: events, error: checkError } = await supabase
    .from('events')
    .select('id')
    .eq('region_id', id)
    .limit(1)

  if (checkError) handleError(checkError)

  if (events?.length) {
    throw new ServiceError('Wilayah masih dipakai oleh event.')
  }

  const { error } = await supabase
    .from('regions')
    .delete()
    .eq('id', id)

  if (error) handleError(error)
  return true
}
