
import { supabase } from '@/lib/supabaseClient'
import { validateFile } from '@/utils/validators'

const AVATAR_BUCKET = 'Avatar'
const EVENT_MEDIA_BUCKET = 'event-media'

function ensureSupabase() {
  if (!supabase) {
    throw new Error('Supabase belum dikonfigurasi.')
  }
}

function checkFile(file, kind = 'image') {
  const validationError = validateFile(file, kind)

  if (validationError) {
    throw new Error(validationError)
  }
}

function getExtension(file) {
  return file.name.split('.').pop()?.toLowerCase() || 'bin'
}

export async function uploadFile(file, { kind = 'image' } = {}) {
  ensureSupabase()

  if (!file) {
    throw new Error('File wajib dipilih.')
  }

  checkFile(file, kind)

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError) throw userError
  if (!user) throw new Error('Silakan login terlebih dahulu.')

  const path = `${user.id}/${Date.now()}.${getExtension(file)}`

  const { data, error } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(path, file, {
      upsert: true,
      contentType: file.type,
    })

  if (error) throw error

  const { data: publicData } = supabase.storage
    .from(AVATAR_BUCKET)
    .getPublicUrl(data.path)

  return {
    path: data.path,
    url: publicData.publicUrl,
  }
}


export async function uploadAvatar(userId, file) {
  ensureSupabase()

  if (!file) {
    throw new Error('File wajib dipilih.')
  }

  checkFile(file, 'image')

  // Pastikan pengguna benar-benar memiliki sesi aktif
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError) throw userError

  if (!user) {
    throw new Error('Sesi login tidak ditemukan. Silakan login kembali.')
  }

  // Pastikan ID yang dikirim sesuai dengan pengguna aktif
  if (user.id !== userId) {
    throw new Error('User ID tidak sesuai dengan akun yang sedang login.')
  }

  const path = `${user.id}/${Date.now()}.${getExtension(file)}`

  const { data, error } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(path, file, {
      upsert: true,
      contentType: file.type,
    })

  if (error) throw error

  const { data: publicData } = supabase.storage
    .from(AVATAR_BUCKET)
    .getPublicUrl(data.path)

  return {
    path: data.path,
    url: publicData.publicUrl,
  }
}


export async function uploadEventMedia(userId, eventId, file) {
  ensureSupabase()

  if (!userId || !eventId || !file) {
    throw new Error('User ID, Event ID, dan file wajib diisi.')
  }

  checkFile(file, 'image')

  const path = `${eventId}/${userId}/${Date.now()}.${getExtension(file)}`

  const { data, error } = await supabase.storage
    .from(EVENT_MEDIA_BUCKET)
    .upload(path, file, {
      upsert: false,
      contentType: file.type,
    })

  if (error) throw error

  const { data: publicData } = supabase.storage
    .from(EVENT_MEDIA_BUCKET)
    .getPublicUrl(data.path)

  return {
    path: data.path,
    url: publicData.publicUrl,
  }
}

export async function removeFile(bucket, path) {
  ensureSupabase()

  if (!bucket || !path) {
    throw new Error('Bucket dan path wajib diisi.')
  }

  if (![AVATAR_BUCKET, EVENT_MEDIA_BUCKET].includes(bucket)) {
    throw new Error('Bucket tidak dikenali.')
  }

  const { error } = await supabase.storage
    .from(bucket)
    .remove([path])

  if (error) throw error

  return true
}
