<#
  Supabase kurulum/test yardımcıları.

  Kullanım (proje klasöründe, kendi PowerShell terminalinde):
    powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\supabase.ps1 <görev> [-ProjectRef <ref>] [...]

  Görevler:
    login         Supabase CLI oturumu açar (tarayıcı onayı ister).
    projects      Erişilebilen projeleri listeler; ProjectRef'i buradan doğrulayın.
    secrets-test  Test secret'larını ayarlar (Cloudflare test secret'ı, yeni RATE_LIMIT_SALT,
                  ALLOWED_ORIGIN=http://localhost:5173, BYPASS_APPLICATION_DATES=true).
    secrets-live  Canlı secret'larını ayarlar. Gerçek Turnstile secret'ı gizli olarak sorulur,
                  -LiveOrigin zorunludur, BYPASS_APPLICATION_DATES kaldırılır, yeni salt üretilir.
    secrets-list  Yalnızca secret İSİMLERİNİ listeler (değerler gösterilmez).
    env-local     Proje URL'si ve anon/publishable anahtarı CLI'dan alıp .env.local oluşturur
                  (test site key ve VITE_BYPASS_DATES=true ile). Var olan dosya için -Force gerekir.
    deploy        submit-application Edge Function'ını yayınlar.
    smoke-test    Edge Function'a uçtan uca test istekleri gönderir (.env.local okunur).
                  Tarih kapalıyken 403 beklemek için -ExpectClosed ekleyin.
    db-push       supabase/migrations altındaki yeni migration'ları uzak veritabanına uygular.
    admin-smoke-test  Hoca paneli API'lerinin oturumsuz isteklere kapalı (401/403) olduğunu test eder.
                  .env.admin.local içinde ADMIN_PASSWORD varsa giriş yapılmış okumayı da dener.
#>
param(
  [Parameter(Mandatory = $true, Position = 0)]
  [ValidateSet('login', 'projects', 'secrets-test', 'secrets-live', 'secrets-list', 'env-local', 'deploy', 'smoke-test', 'db-push', 'admin-smoke-test')]
  [string]$Task,
  [string]$ProjectRef = 'jkzxomgdhlnowzixdgqe',
  [string]$LiveOrigin,
  [switch]$Force,
  [switch]$ExpectClosed
)

$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path

# Cloudflare'ın resmi test anahtarları (her zaman başarılı). Yalnızca test içindir.
$TestTurnstileSecret = '1x0000000000000000000000000000000AA'
$TestTurnstileSiteKey = '1x00000000000000000000AA'
$LocalOrigin = 'http://localhost:5173'

function Use-Node {
  $portableNode = Join-Path $projectRoot '.tools\unpacked\node-v26.14.0-win-x64'
  foreach ($dir in @($portableNode, 'C:\Program Files\nodejs')) {
    if (Test-Path (Join-Path $dir 'node.exe')) { $env:PATH = "$dir;$env:PATH"; return }
  }
  if (-not (Get-Command npx.cmd -ErrorAction SilentlyContinue)) {
    throw 'Node.js/npx bulunamadı. Node.js LTS kurun veya .tools klasörünü geri yükleyin.'
  }
}

function Invoke-Supabase {
  param([Parameter(ValueFromRemainingArguments = $true)][string[]]$CliArgs)
  & npx.cmd --yes supabase @CliArgs
  if ($LASTEXITCODE -ne 0) { throw "supabase $($CliArgs -join ' ') başarısız oldu (çıkış kodu $LASTEXITCODE)." }
}

function New-Salt {
  $bytes = New-Object byte[] 32
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  return -join ($bytes | ForEach-Object { $_.ToString('x2') })
}

# Secret değerleri komut satırında görünmesin diye geçici env dosyası ile gönderilir.
function Set-Secrets([hashtable]$Values) {
  $tmp = Join-Path $env:TEMP ("sb-secrets-" + [guid]::NewGuid().ToString('N') + '.env')
  try {
    $lines = $Values.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" }
    [System.IO.File]::WriteAllLines($tmp, [string[]]$lines, (New-Object System.Text.UTF8Encoding($false)))
    Invoke-Supabase secrets set --env-file $tmp --project-ref $ProjectRef
  } finally {
    if (Test-Path $tmp) { Remove-Item $tmp -Force }
  }
  Write-Host ("Ayarlanan secret'lar: " + (($Values.Keys | Sort-Object) -join ', '))
}

# Windows PowerShell 5.1'de ConvertFrom-Json bir JSON dizisini TEK nesne olarak döndürür;
# Where-Object o zaman tüm diziyi geçirir. Bu yardımcı diziyi tek tek öğelere açar.
function ConvertFrom-JsonArray([string]$Text) {
  $items = New-Object System.Collections.ArrayList
  foreach ($item in ($Text | ConvertFrom-Json)) { [void]$items.Add($item) }
  return , $items.ToArray()
}

function Get-SecretNames {
  $raw = & npx.cmd --yes supabase secrets list --project-ref $ProjectRef -o json
  if ($LASTEXITCODE -ne 0) { throw 'secrets list başarısız oldu.' }
  return @((ConvertFrom-JsonArray ($raw -join "`n")) | ForEach-Object { $_.name })
}

function Read-EnvFile([string]$Path) {
  $result = @{}
  if (-not (Test-Path $Path)) { return $result }
  foreach ($line in Get-Content $Path -Encoding UTF8) {
    # -cmatch: Türkçe sistemlerde -match büyük/küçük harf duyarsızken 'I' harfini eşleştiremez.
    if ($line -cmatch '^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$') { $result[$Matches[1]] = $Matches[2].Trim('"', "'") }
  }
  return $result
}

function New-TcKimlik {
  $rand = New-Object System.Random
  do {
    $d = @($rand.Next(1, 10)) + (1..8 | ForEach-Object { $rand.Next(0, 10) })
    $odd = $d[0] + $d[2] + $d[4] + $d[6] + $d[8]
    $even = $d[1] + $d[3] + $d[5] + $d[7]
  } while ($odd * 7 - $even -lt 0)  # sunucudaki JS % negatif sonuç verebilir
  $d += ($odd * 7 - $even) % 10
  $d += (($d | Measure-Object -Sum).Sum) % 10
  return -join $d
}

Use-Node
Push-Location $projectRoot
try {
  switch ($Task) {
    'login' { Invoke-Supabase login }
    'projects' { Invoke-Supabase projects list }

    'secrets-test' {
      Write-Host "Hedef proje: $ProjectRef (projects görevi ile doğruladığınızdan emin olun)" -ForegroundColor Yellow
      Set-Secrets @{
        TURNSTILE_SECRET_KEY     = $TestTurnstileSecret
        RATE_LIMIT_SALT          = (New-Salt)
        ALLOWED_ORIGIN           = $LocalOrigin
        BYPASS_APPLICATION_DATES = 'true'
      }
      Write-Warning 'TEST AYARLARI AKTİF. Canlıya geçmeden önce secrets-live görevini çalıştırın.'
    }

    'secrets-live' {
      if (-not $LiveOrigin) { throw '-LiveOrigin zorunludur (ör. https://basvuru.ornek.org).' }
      if ($LiveOrigin -notmatch '^https://[^/\s,]+$') { throw 'LiveOrigin https:// ile başlamalı, yol veya sondaki / içermemelidir.' }
      $secure = Read-Host 'Gerçek Cloudflare Turnstile secret key' -AsSecureString
      $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
      try { $realSecret = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
      finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
      if (-not $realSecret -or $realSecret -like '1x0000*' -or $realSecret -like '2x0000*' -or $realSecret -like '3x0000*') {
        throw 'Geçerli bir canlı Turnstile secret girilmedi (test secret kabul edilmez).'
      }
      Set-Secrets @{
        TURNSTILE_SECRET_KEY = $realSecret
        RATE_LIMIT_SALT      = (New-Salt)
        ALLOWED_ORIGIN       = $LiveOrigin
      }
      $realSecret = $null
      if ((Get-SecretNames) -contains 'BYPASS_APPLICATION_DATES') {
        Invoke-Supabase secrets unset BYPASS_APPLICATION_DATES --project-ref $ProjectRef
        Write-Host 'BYPASS_APPLICATION_DATES kaldırıldı.'
      }
      Write-Host 'Canlı secret ayarları tamam. Hosting ortamında VITE_BYPASS_DATES tanımlı olmamalı ve gerçek site key kullanılmalıdır.' -ForegroundColor Green
    }

    'secrets-list' {
      $names = Get-SecretNames
      $names | Sort-Object | ForEach-Object { Write-Host " - $_" }
      foreach ($required in 'TURNSTILE_SECRET_KEY', 'RATE_LIMIT_SALT', 'ALLOWED_ORIGIN') {
        if ($names -notcontains $required) { Write-Warning "$required eksik." }
      }
      if ($names -contains 'BYPASS_APPLICATION_DATES') { Write-Warning 'BYPASS_APPLICATION_DATES tanımlı: canlıda kaldırılmalı.' }
    }

    'env-local' {
      $target = Join-Path $projectRoot '.env.local'
      if ((Test-Path $target) -and -not $Force) { throw '.env.local zaten var. Üzerine yazmak için -Force ekleyin.' }
      $raw = & npx.cmd --yes supabase projects api-keys --project-ref $ProjectRef -o json
      if ($LASTEXITCODE -ne 0) { throw 'API anahtarları alınamadı.' }
      $keys = ConvertFrom-JsonArray ($raw -join "`n")
      $publicKey = [string](@($keys | Where-Object { $_.type -eq 'publishable' })[0].api_key)
      if (-not $publicKey) { $publicKey = [string](@($keys | Where-Object { $_.name -eq 'anon' })[0].api_key) }
      if (-not $publicKey) { throw 'anon/publishable anahtar bulunamadı.' }
      # Güvenlik: tarayıcıya giden dosyaya asla gizli (secret/service_role) anahtar yazılmamalı.
      foreach ($k in $keys) {
        if (($k.name -eq 'service_role' -or $k.type -eq 'secret') -and $k.api_key -and $publicKey.Contains([string]$k.api_key)) {
          throw 'Seçilen anahtar gizli bir anahtar içeriyor; .env.local yazılmadı.'
        }
      }
      if ($publicKey -match '\s') { throw 'Anahtar beklenmedik biçimde; .env.local yazılmadı.' }
      $content = @(
        "VITE_SUPABASE_URL=https://$ProjectRef.supabase.co",
        "VITE_SUPABASE_ANON_KEY=$publicKey",
        '# Cloudflare test site key - yalnızca yerel test için.',
        "VITE_TURNSTILE_SITE_KEY=$TestTurnstileSiteKey"
        # VITE_BYPASS_DATES buraya yazılmaz: .env.local build sırasında da okunur.
        # Yerel tarih kilidi yalnızca .env.development.local ile açılır.
      )
      [System.IO.File]::WriteAllLines($target, [string[]]$content, (New-Object System.Text.UTF8Encoding($false)))
      Write-Host '.env.local oluşturuldu (service_role anahtarı içermez).' -ForegroundColor Green
    }

    'deploy' { Invoke-Supabase functions deploy submit-application "--remote=$ProjectRef" --yes }

    # Migration'lar yalnızca ekleme/kopyalama yapar; mevcut başvuru verisi silinmez.
    'db-push' { Invoke-Supabase db push "--remote=$ProjectRef" --yes }

    'admin-smoke-test' {
      Add-Type -AssemblyName System.Net.Http
      $envFile = Read-EnvFile (Join-Path $projectRoot '.env.local')
      $baseUrl = $envFile['VITE_SUPABASE_URL']; $apiKey = $envFile['VITE_SUPABASE_ANON_KEY']
      if (-not $baseUrl -or -not $apiKey) { throw '.env.local içinde VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY gerekli.' }
      $baseUrl = $baseUrl.TrimEnd('/')
      $client = New-Object System.Net.Http.HttpClient
      $script:failures = 0

      function Call([string]$Method, [string]$Path, [string]$Key, [string]$Bearer, [string]$Body) {
        $req = New-Object System.Net.Http.HttpRequestMessage((New-Object System.Net.Http.HttpMethod($Method)), "$baseUrl$Path")
        if ($Key) { $req.Headers.Add('apikey', $Key) }
        if ($Bearer) { $req.Headers.Add('Authorization', "Bearer $Bearer") }
        if (-not [string]::IsNullOrEmpty($Body)) { $req.Content = New-Object System.Net.Http.StringContent($Body, [Text.Encoding]::UTF8, 'application/json') }
        $res = $client.SendAsync($req).GetAwaiter().GetResult()
        return [pscustomobject]@{ Status = [int]$res.StatusCode; Body = $res.Content.ReadAsStringAsync().GetAwaiter().GetResult() }
      }
      function Expect([string]$Name, $Res, [int[]]$Expected) {
        if ($Expected -contains $Res.Status) { Write-Host "[OK]   $Name -> $($Res.Status)" -ForegroundColor Green }
        else { $script:failures++; Write-Host "[HATA] $Name -> $($Res.Status) (beklenen: $($Expected -join '/')) $($Res.Body)" -ForegroundColor Red }
      }

      $denied = 401, 403
      Expect 'Anahtarsız başvuru okuma' (Call 'GET' '/rest/v1/applications?select=id&limit=1' $null $null $null) $denied
      Expect 'Öğrenci (anon) başvuru okuma' (Call 'GET' '/rest/v1/applications?select=id&limit=1' $apiKey $null $null) $denied
      Expect 'Öğrenci (anon) doğrudan başvuru ekleme' (Call 'POST' '/rest/v1/applications' $apiKey $null '{"ad_soyad":"x"}') $denied
      Expect 'Öğrenci (anon) profil okuma' (Call 'GET' '/rest/v1/profiles?select=id' $apiKey $null $null) $denied
      Expect 'Öğrenci (anon) soru ekleme' (Call 'POST' '/rest/v1/form_fields' $apiKey $null '{"key":"hack_test","label":"hack test"}') $denied
      Expect 'Öğrenci (anon) soru güncelleme' (Call 'PATCH' '/rest/v1/form_fields?key=eq.cevap_1' $apiKey $null '{"label":"degisti"}') $denied
      Expect 'Öğrenci (anon) sınıf ayarı değiştirme' (Call 'PATCH' '/rest/v1/form_settings?id=eq.true' $apiKey $null '{"allowed_grades":[9]}') $denied
      Expect 'Sahte token ile başvuru okuma' (Call 'GET' '/rest/v1/applications?select=id&limit=1' $apiKey 'gecersiz.token.degeri' $null) $denied
      Expect 'Herkese açık form soruları okunabilir' (Call 'GET' '/rest/v1/form_fields?select=key&archived=eq.false' $apiKey $null $null) 200

      $adminEnv = Read-EnvFile (Join-Path $projectRoot '.env.admin.local')
      if ($adminEnv['ADMIN_PASSWORD']) {
        $user = if ($adminEnv['ADMIN_USERNAME']) { $adminEnv['ADMIN_USERNAME'] } else { 'admin' }
        $email = if ($user.Contains('@')) { $user } else { "$($user.ToLowerInvariant())@payastem.local" }
        $login = Call 'POST' '/auth/v1/token?grant_type=password' $apiKey $null (@{ email = $email; password = $adminEnv['ADMIN_PASSWORD'] } | ConvertTo-Json -Compress)
        Expect 'Hoca girişi' $login 200
        if ($login.Status -eq 200) {
          $token = ($login.Body | ConvertFrom-Json).access_token
          Expect 'Giriş yapmış hoca başvuruları okur' (Call 'GET' '/rest/v1/applications?select=id&limit=1' $apiKey $token $null) 200
          Expect 'Giriş yapmış hoca kaldırılmış soruları da görür' (Call 'GET' '/rest/v1/form_fields?select=key' $apiKey $token $null) 200
        }
        Expect 'Yanlış şifre reddedilir' (Call 'POST' '/auth/v1/token?grant_type=password' $apiKey $null (@{ email = $email; password = 'yanlis-sifre-123' } | ConvertTo-Json -Compress)) 400
      } else {
        Write-Warning '.env.admin.local içinde ADMIN_PASSWORD yok; giriş yapılmış testler atlandı.'
      }

      if ($script:failures -gt 0) { throw "$($script:failures) test başarısız." }
      Write-Host 'Tüm yetki testleri geçti.' -ForegroundColor Green
    }

    'smoke-test' {
      Add-Type -AssemblyName System.Net.Http
      $envFile = Read-EnvFile (Join-Path $projectRoot '.env.local')
      $baseUrl = $envFile['VITE_SUPABASE_URL']; $apiKey = $envFile['VITE_SUPABASE_ANON_KEY']
      if (-not $baseUrl -or -not $apiKey) { throw '.env.local içinde VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY gerekli (env-local görevini çalıştırın).' }
      $url = "$($baseUrl.TrimEnd('/'))/functions/v1/submit-application"
      $client = New-Object System.Net.Http.HttpClient
      $script:failures = 0

      function Send([string]$Method, [string]$Body, [string]$Origin = $LocalOrigin) {
        $req = New-Object System.Net.Http.HttpRequestMessage((New-Object System.Net.Http.HttpMethod($Method)), $url)
        $req.Headers.Add('apikey', $apiKey); $req.Headers.Add('Authorization', "Bearer $apiKey"); $req.Headers.Add('Origin', $Origin)
        if ($Method -eq 'OPTIONS') { $req.Headers.Add('Access-Control-Request-Method', 'POST') }
        # [string] parametre $null'ı '' yapar; GET/OPTIONS isteklerine gövde eklenmemeli.
        if (-not [string]::IsNullOrEmpty($Body)) { $req.Content = New-Object System.Net.Http.StringContent($Body, [Text.Encoding]::UTF8, 'application/json') }
        $res = $client.SendAsync($req).GetAwaiter().GetResult()
        $text = $res.Content.ReadAsStringAsync().GetAwaiter().GetResult()
        $allow = $null; $vals = $null
        if ($res.Headers.TryGetValues('Access-Control-Allow-Origin', [ref]$vals)) { $allow = @($vals)[0] }
        return [pscustomobject]@{ Status = [int]$res.StatusCode; Body = $text; AllowOrigin = $allow }
      }
      function Check([string]$Name, $Res, [int[]]$Expected) {
        if ($Expected -contains $Res.Status) { Write-Host "[OK]   $Name -> $($Res.Status)" -ForegroundColor Green }
        else { $script:failures++; Write-Host "[HATA] $Name -> $($Res.Status) (beklenen: $($Expected -join '/')) $($Res.Body)" -ForegroundColor Red }
      }

      $tc = New-TcKimlik
      $valid = [ordered]@{
        tc_kimlik_no = $tc; ad_soyad = 'Duman Testi'; okul = 'Test Lisesi'; sinif = '10'; ilce = 'Payas'
        ogrenci_telefon = '05000000000'; veli_ad_soyad = 'Veli Testi'; veli_telefon = '05000000001'; lgs_puani = 400
        answers = @{ cevap_1 = 'test yaniti'; cevap_2 = 'test yaniti'; cevap_3 = 'test yaniti' }; deneyim = 'yok'
        taahhut_katilim = $true; veli_izni = $true; ulasim_beyani = $true; kvkk_onay = $true
        turnstile_token = 'XXXX.DUMMY.TOKEN.XXXX'
      }
      $validJson = $valid | ConvertTo-Json -Compress

      # Hız sınırı yalnızca POST isteklerini sayar: dakikada 5 istek.
      $r = Send 'OPTIONS' $null; Check 'CORS ön kontrol' $r 200
      if ($r.AllowOrigin -ne $LocalOrigin -and $r.AllowOrigin -ne '*') { $script:failures++; Write-Host "[HATA] Access-Control-Allow-Origin = $($r.AllowOrigin)" -ForegroundColor Red }
      elseif ($r.AllowOrigin -eq '*') { Write-Warning 'ALLOWED_ORIGIN ayarlı değil (Allow-Origin: *).' }
      Check 'GET reddedilir' (Send 'GET' $null) 405
      Check 'Bozuk JSON (POST 1)' (Send 'POST' '{bozuk') 400
      Check 'Hatalı form (POST 2)' (Send 'POST' '{"tc_kimlik_no":"123"}') 400
      $r = Send 'POST' $validJson
      if ($ExpectClosed) { Check 'Tarih dışı başvuru (POST 3)' $r 403 }
      else {
        Check 'Geçerli başvuru (POST 3)' $r 201
        if ($r.Status -eq 201) { Write-Host "       Test kaydı TC: $tc, yanıt: $($r.Body) - testten sonra veritabanından silin." -ForegroundColor Yellow }
        Check 'Tekrarlı başvuru (POST 4)' (Send 'POST' $validJson) 409
      }
      for ($i = 0; $i -lt 3; $i++) { $last = Send 'POST' '{}' }
      Check 'Hız sınırı (6+. POST)' $last 429

      if ($script:failures -gt 0) { throw "$($script:failures) test başarısız." }
      Write-Host 'Tüm duman testleri geçti.' -ForegroundColor Green
    }
  }
} finally {
  Pop-Location
}
