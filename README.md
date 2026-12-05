# Payas'ın Çevre Dedektifleri

TÜBİTAK 4004 projesi öğrenci başvuru sayfası. Arayüz Vite, React, TypeScript, Tailwind CSS, React Hook Form ve Zod ile; kayıt uç noktası Supabase Edge Function ve PostgreSQL ile hazırlanmıştır.

## Geliştirme

1. Bu çalışma alanında Node.js 26 ve npm `.tools` klasörüne taşınabilir olarak kurulmuştur; `scripts/run.ps1` bunları otomatik kullanır. Projeyi başka bir yere kopyalarsanız Node.js 20 veya üzerini kurun.
2. PowerShell'de `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\run.ps1 install` çalıştırın (bağımlılıklar zaten kuruluysa bu adımı atlayın). Komut, npm 11 kullanıldığında Vite'ın gerekli esbuild betiğini de onaylar.
3. Gerçek başvuru gönderimi için `.env.example` dosyasını `.env.local` olarak kopyalayın ve Supabase URL/anon anahtarı ile Turnstile site anahtarını girin. Bu anahtarlar olmadan başvuru gönderimi çalışmaz.
4. PowerShell'de `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\run.ps1 dev` ile yerel sunucuyu başlatın; terminalde görünen `http://localhost:5173` adresini tarayıcıda açın. Sunucuyu `Ctrl+C` ile durdurun.

`powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\run.ps1 build` statik siteyi `dist/` klasörüne üretir. `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\run.ps1 test` birim testlerini çalıştırır. Node.js sistemde kuruluysa `npm run dev`, `npm run build` ve `npm test` komutları da kullanılabilir.

## Supabase kurulumu

1. Bir Supabase projesi oluşturup SQL Editor veya Supabase CLI ile `supabase/migrations/202612030001_initial_schema.sql` migration'ını uygulayın.
2. Edge Function'ı `supabase functions deploy submit-application` ile yayınlayın. Function içinde `verify_jwt = false`; başvuru oturumsuz öğrenci erişimi için açıktır. Koruma katmanları form doğrulaması, Turnstile, tarih sınırı ve hız sınırlamasıdır.
3. Function secrets ayarlayın:

   ```sh
   supabase secrets set TURNSTILE_SECRET_KEY=... RATE_LIMIT_SALT="uzun-rastgele-bir-deger"
   ```

   `SUPABASE_URL` ve `SUPABASE_SERVICE_ROLE_KEY` Supabase tarafından function ortamına sağlanır. Service role anahtarını asla `VITE_` değişkeni olarak kullanmayın.
4. Cloudflare Turnstile'da sitenizin alan adını tanımlayıp site anahtarını `.env.local` içindeki `VITE_TURNSTILE_SITE_KEY` değerine, gizli anahtarı Supabase `TURNSTILE_SECRET_KEY` secret'ına ekleyin.
5. `ALLOWED_ORIGIN` Supabase secret'ı ile CORS'u yayın alan adınıza kısıtlayın (ör. `https://basvuru.ornek.org`). Virgülle ayrılmış liste de kabul edilir (ör. `http://localhost:5173,https://basvuru.ornek.org`). Tanımsız bırakılırsa `*` döner; canlıda mutlaka ayarlayın.
6. Yayın öncesinde kurum/veri sorumlusu, saklama ve ilgili kişi haklarını içeren KVKK modalındaki örnek metni yetkili kişiyle tamamlayın.

### Yardımcı betik (`scripts/supabase.ps1`)

Supabase CLI adımları tek betikte toplanmıştır. Node PATH'te olmasa da `.tools` veya `C:\Program Files\nodejs` altındaki kurulumu kullanır. Varsayılan proje referansı `jkzxomgdhlnowzixdgqe`'dir; farklıysa `-ProjectRef` verin. Komut kalıbı: `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\supabase.ps1 <görev>`

| Sıra | Görev | Ne yapar |
|---|---|---|
| 1 | `login` | CLI oturumu (tarayıcı onayı) |
| 2 | `projects` | Projeleri listeler; referansı doğrulayın |
| 3 | `secrets-test` | Cloudflare test secret'ı, yeni `RATE_LIMIT_SALT`, `ALLOWED_ORIGIN=http://localhost:5173`, `BYPASS_APPLICATION_DATES=true` |
| 4 | `secrets-list` | Yalnızca secret isimlerini gösterir, eksik/test ayarı varsa uyarır |
| 5 | `env-local` | Proje URL'si + anon/publishable anahtar + test site key ile `.env.local` oluşturur |
| 6 | `deploy` | `submit-application` function'ını yayınlar |
| 7 | `smoke-test` | CORS, 405, bozuk JSON/hatalı form (400), geçerli başvuru (201), tekrar (409), hız sınırı (429). Tarih kapalıyken `-ExpectClosed` ile 403 bekler |
| Canlı | `secrets-live -LiveOrigin https://...` | Gerçek Turnstile secret'ını gizli girişle sorar, yeni salt üretir, origin'i ayarlar, `BYPASS_APPLICATION_DATES`'i kaldırır |

Secret değerleri komut satırına yazılmaz; geçici bir env dosyasıyla gönderilip hemen silinir. `smoke-test` gerçek bir test kaydı oluşturur; çıktıda yazan TC ile kaydı testten sonra veritabanından silin. Hız sınırı dakikada 5 POST olduğundan testi tekrar çalıştırmadan önce bir dakika bekleyin.

Anon ve authenticated rollerinde uygulama tablosu için SELECT, INSERT, UPDATE, DELETE izinleri yoktur; RLS açıktır ve kayıt ekleme yalnızca Edge Function service role ile yapılır. Hoca paneli veya hoca politikası bu sürümde bulunmaz. `profiles` tablosu ileride `hoca` rolünü tanımlamaya hazırdır ve istemciye kapalıdır. Hız sınırı IP adresini saklamaz; tuzlu SHA-256 özetiyle dakikada en fazla 5 istek kabul eder.

## Ortam değişkenleri

| Değişken | Nerede | Açıklama |
|---|---|---|
| `VITE_SUPABASE_URL` | İstemci | Supabase proje URL'si |
| `VITE_SUPABASE_ANON_KEY` | İstemci | Yalnızca anon/public anahtar |
| `VITE_TURNSTILE_SITE_KEY` | İstemci | Turnstile public site key |
| `TURNSTILE_SECRET_KEY` | Edge Function secret | Turnstile doğrulama anahtarı |
| `RATE_LIMIT_SALT` | Edge Function secret | IP özetlerini korumak için rastgele gizli değer |
| `ALLOWED_ORIGIN` | Edge Function secret, isteğe bağlı | CORS için yayın origin'i |
| `BYPASS_APPLICATION_DATES` | Edge Function secret, test dışında kapalı | Sunucu başvuru tarihi kontrolünü test için kapatır |
| `VITE_BYPASS_DATES` | Yerel istemci, test dışında `false` | Tarih kapalı durumunu yerel arayüzde açar; sunucudaki karşılığıyla birlikte kullanılmalı |

## Tarihler ve test

Gerçek başvuru aralığı sunucuda Türkiye saatiyle 1 Şubat 2027 00.00 ile 16 Mart 2027 00.00 (bitiş hariç) arasındadır. Test için Supabase'de `BYPASS_APPLICATION_DATES=true` ve yerel `.env.development.local` içinde `VITE_BYPASS_DATES=true` ayarlayın. Bu değişkeni `.env.local` dosyasına yazmayın: `.env.local` yayın build'inde de okunur ve canlı sitede tarih kilidini açar. Test sonrasında Supabase secret'ını `secrets-live` ile kaldırın. Test ortamında gerçek olmayan Turnstile anahtarları kullanın. İstemci tarih ayarına güvenilmez; Edge Function kendi saatini denetler.

## Yayına alma

`npm run build` çıktısını Vercel veya Cloudflare Pages'e statik site olarak yayınlayın. Build komutu `npm run build`, çıktı klasörü `dist` olmalıdır. Yayın ortamına üç `VITE_` değişkenini ekleyin ve yeniden build alın. TLS/HTTPS'i hosting sağlayıcısında etkin tutun. Ardından Supabase `ALLOWED_ORIGIN` değerini kesin yayın origin'ine ayarlayın.

## Veri güvenliği notları

Kimlik no ve telefon alanları tarayıcı geçici kaydına dahil edilmez; sayfa yenilenince bunlar tekrar girilir. Referans kodu yalnızca sayfanın geçerli görünümünde tutulur ve yenilemede kaybolur. Uygulamada analitik, reklam pikseli veya başvuru bilgisi loglama yoktur. Turnstile servisi doğrulama amacıyla Cloudflare'a bağlanır. Google Fonts çağrısı kullanılmaz; fontlar sistemden seçilir.
 
## Hoca paneli (`/admin`)

Hocalar `/admin/login` adresinden ortak hesapla giriş yapar; başvuruları listeler/arar, detayını görür, form sorularını ekler/düzenler/siler/sıralar ve başvurabilecek sınıfları kısıtlar.

- **Yetki sunucudadır:** Supabase RLS yalnızca `profiles` tablosunda kaydı olan hesaba başvuru okuma ve form düzenleme izni verir. Oturumsuz veya öğrenci (anon) istekleri `401` alır. Öğrenci başvuruları okuyamaz; yalnızca `submit-application` Edge Function'ı üzerinden ekleyebilir.
- **Şifre:** Supabase Auth'ta bcrypt ile hash'li saklanır. Dışarıdan kayıt kapalı olmalıdır (aşağıda).
- **Soru silme = arşivleme:** Silinen soruya daha önce verilmiş yanıtlar `applications.answers` içinde kalır ve detayda "kaldırılmış soru" etiketiyle görünür.

Kurulum (bir kez):

1. `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\supabase.ps1 db-push` — migration'ı uygular (veri silmez).
2. `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\supabase.ps1 deploy` — güncel Edge Function'ı yayınlar.
3. `.env.admin.example` dosyasını `.env.admin.local` olarak kopyalayın, `SUPABASE_SERVICE_ROLE_KEY` ve `ADMIN_PASSWORD` değerlerini doldurun (git'e gönderilmez).
4. `.\scripts\run.ps1 seed-admin` — hesabı oluşturur (tekrar çalıştırmak şifreyi günceller).
5. Supabase panelinde **Authentication → Sign In / Providers → "Allow new users to sign up"** seçeneğini kapatın.
6. `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\supabase.ps1 admin-smoke-test` — oturumsuz erişimin kapalı olduğunu doğrular.

Vercel'de `/admin` adresleri `vercel.json` ile uygulamaya yönlendirilir.
