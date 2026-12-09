
import { supabase } from '@/lib/supabaseClient'

function ensureSupabase() {
  if (!supabase) {
    throw new Error('Supabase belum dikonfigurasi.')
  }
}

async function ensureOwnUser(userId) {
  ensureSupabase()

  if (!userId) {
    throw new Error('User ID wajib diisi.')
  }

  const { data: { user }, error } = await supabase.auth.getUser()

  if (error) throw error

  if (!user || user.id !== userId) {
    throw new Error('Anda tidak memiliki akses ke profil ini.')
  }

  return user
}

// Mengambil profil pengguna
export async function getProfile(userId) {
  await ensureOwnUser(userId)

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle()

  if (error) throw error

  return data
}

// Memperbarui nama dan foto profil
export async function updateProfile(userId, { full_name, avatar_url }) {
  await ensureOwnUser(userId)

  const name = (full_name || '').trim()

  if (name.length < 2) {
    throw new Error('Nama minimal 2 karakter.')
  }

  const updates = {
    full_name: name,
  }

  if (avatar_url !== undefined) {
    updates.avatar_url = avatar_url
  }

  const { data, error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', userId)
    .select('*')
    .single()

  if (error) throw error

  return data
}

// Mengambil profil organizer beserta data profil pengguna
export async function getOrganizerProfile(userId) {
  await ensureOwnUser(userId)

  const [organizerResult, profileResult] = await Promise.all([
    supabase
      .from('organizer_profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle(),

    supabase
      .from('profiles')
      .select('email, full_name')
      .eq('id', userId)
      .maybeSingle(),
  ])

  if (organizerResult.error) throw organizerResult.error
  if (profileResult.error) throw profileResult.error

  const org = organizerResult.data
  const profile = profileResult.data

  if (!org || !profile) return null

  return {
    ...org,
    email: profile.email,
    full_name: profile.full_name,
  }
}

// Memperbarui data organisasi tanpa mengubah role pengguna
export async function updateOrganizerProfile(userId, input = {}) {
  await ensureOwnUser(userId)

  const organizationName = input.organization_name?.trim()

  if (!organizationName) {
    throw new Error('Nama organizer wajib diisi.')
  }

  const { data, error } = await supabase
    .from('organizer_profiles')
    .upsert(
      {
        user_id: userId,
        organization_name: organizationName,
        bio: input.bio?.trim() || '',
        phone: input.phone?.trim() || '',
        website_url: input.website_url?.trim() || '',
        instagram: input.instagram?.trim() || '',
        logo_url: input.logo_url ?? null,
      },
      { onConflict: 'user_id' }
    )
    .select('*')
    .single()

  if (error) throw error

  return data
}

// Mengaktifkan akun organizer melalui RPC Supabase
export async function becomeOrganizer(userId, input = {}) {
  await ensureOwnUser(userId)

  const organizationName = input.organization_name?.trim()

  if (!organizationName) {
    throw new Error('Nama organizer wajib diisi.')
  }

  const { error } = await supabase.rpc('become_organizer', {
    p_organization_name: organizationName,
    p_bio: input.bio?.trim() || '',
    p_phone: input.phone?.trim() || '',
    p_website_url: input.website_url?.trim() || '',
    p_instagram: input.instagram?.trim() || '',
    p_logo_url: input.logo_url ?? null,
  })

  if (error) throw error

  return await getProfile(userId)
}
