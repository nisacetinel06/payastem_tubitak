// İlk (ortak) hoca hesabını oluşturur veya şifresini günceller.
// Kullanım: .\scripts\run.ps1 seed-admin   (veya: node --env-file=.env.admin.local scripts/seed-admin.mjs)
// Gerekli değişkenler .env.admin.local dosyasında durur; bu dosya git'e gönderilmez.
import { createClient } from '@supabase/supabase-js'

const ADMIN_EMAIL_DOMAIN = 'payastem.local' // src/admin/adminClient.ts ile aynı olmalı
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_USERNAME = 'admin', ADMIN_PASSWORD } = process.env

function fail(message) { console.error(`HATA: ${message}`); process.exit(1) }
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) fail('.env.admin.local içinde SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY tanımlı olmalı.')
if (!ADMIN_PASSWORD || ADMIN_PASSWORD.length < 8) fail('.env.admin.local içinde en az 8 karakterlik ADMIN_PASSWORD tanımlı olmalı.')

const username = ADMIN_USERNAME.trim().toLowerCase()
const email = username.includes('@') ? username : `${username}@${ADMIN_EMAIL_DOMAIN}`
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })

async function findUser() {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 })
    if (error) fail(`Kullanıcılar listelenemedi: ${error.message}`)
    const user = data.users.find(u => u.email?.toLowerCase() === email)
    if (user || data.users.length < 200) return user
  }
}

let user = await findUser()
if (user) {
  // Supabase şifreyi bcrypt ile hash'leyerek saklar; düz metin hiçbir yerde tutulmaz.
  const { error } = await db.auth.admin.updateUserById(user.id, { password: ADMIN_PASSWORD, email_confirm: true })
  if (error) fail(`Şifre güncellenemedi: ${error.message}`)
  console.log(`Var olan hesabın şifresi güncellendi: ${username}`)
} else {
  const { data, error } = await db.auth.admin.createUser({ email, password: ADMIN_PASSWORD, email_confirm: true })
  if (error) fail(`Hesap oluşturulamadı: ${error.message}`)
  user = data.user
  console.log(`Hesap oluşturuldu: ${username}`)
}

const { error: profileError } = await db.from('profiles').upsert({ id: user.id }, { onConflict: 'id' })
if (profileError) fail(`Panel yetkisi verilemedi (migration uygulandı mı?): ${profileError.message}`)
console.log('Panel yetkisi verildi. Giriş: /admin/login')
