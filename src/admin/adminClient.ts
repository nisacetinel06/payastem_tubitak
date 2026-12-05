import { createClient } from '@supabase/supabase-js'

// Panel, öğrenci formundan ayrı bir istemci kullanır: oturum yalnızca bu sekmede
// (sessionStorage) tutulur, tarayıcı kapatılınca hoca otomatik çıkış yapmış olur.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const adminDb = url && key
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'payastem-admin-auth', storage: window.sessionStorage } })
  : null

// Supabase Auth e-posta ister; "admin" gibi kullanıcı adları bu alan adıyla e-postaya çevrilir.
// scripts/seed-admin.mjs aynı alan adını kullanır.
export const ADMIN_EMAIL_DOMAIN = 'payastem.local'
export function usernameToEmail(username: string) {
  const u = username.trim().toLowerCase()
  return u.includes('@') ? u : `${u}@${ADMIN_EMAIL_DOMAIN}`
}
