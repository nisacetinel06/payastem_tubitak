-- Başvuru tablosu ve ileride hoca rolüne açılabilecek temel rol modeli.
create extension if not exists pgcrypto;
do $$ begin
  create type public.application_experience as enum ('yok', 'baslangic', 'orta');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.application_status as enum ('beklemede', 'kabul', 'yedek', 'red');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.app_role as enum ('hoca');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.app_role not null default 'hoca',
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
-- Bu aşamada profil tablosu da istemci API'sinden kapalıdır. Hoca politikaları
-- admin paneli tasarlanırken ayrıca ve dikkatle eklenecektir.
revoke all on public.profiles from anon, authenticated;

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  referans_kodu text not null unique,
  tc_kimlik_no text not null unique check (tc_kimlik_no ~ '^[1-9][0-9]{10}$'),
  ad_soyad text not null,
  okul text not null,
  sinif smallint not null check (sinif between 9 and 12),
  ilce text not null check (ilce in ('Altınözü','Antakya','Arsuz','Belen','Defne','Dörtyol','Erzin','Hassa','İskenderun','Kırıkhan','Kumlu','Payas','Reyhanlı','Samandağ','Yayladağı')),
  ogrenci_telefon text not null check (ogrenci_telefon ~ '^05[0-9]{9}$'),
  veli_ad_soyad text not null,
  veli_telefon text not null check (veli_telefon ~ '^05[0-9]{9}$'),
  lgs_puani numeric(5,2) not null check (lgs_puani between 0 and 500),
  cevap_1 text not null,
  cevap_2 text not null,
  cevap_3 text not null,
  cevap_4 text not null default '',
  deneyim public.application_experience not null,
  taahhut_katilim boolean not null check (taahhut_katilim),
  veli_izni boolean not null check (veli_izni),
  ulasim_beyani boolean not null check (ulasim_beyani),
  kvkk_onay boolean not null check (kvkk_onay),
  durum public.application_status not null default 'beklemede',
  notlar text
);
alter table public.applications enable row level security;
revoke all on public.applications from anon, authenticated;
-- Service role, RLS bypass yetkisiyle yalnızca Edge Function içinde kullanılır.
grant all on public.applications to service_role;

-- Dakikalık hız sınırlayıcı: IP adresi yerine yalnızca gizli tuzla özetlenmiş
-- anahtar tutulur ve eski kayıtlar her çağrıda temizlenir.
create table if not exists public.submission_rate_limits (
  ip_hash text not null,
  attempted_at timestamptz not null default now()
);
create index if not exists submission_rate_limits_attempted_at_idx on public.submission_rate_limits(attempted_at);
alter table public.submission_rate_limits enable row level security;
revoke all on public.submission_rate_limits from anon, authenticated;
grant all on public.submission_rate_limits to service_role;

create or replace function public.allow_application_submission(p_ip_hash text, p_max integer default 5)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_ip_hash, 0));
  delete from public.submission_rate_limits where attempted_at < now() - interval '2 minutes';
  select count(*) into v_count from public.submission_rate_limits
    where ip_hash = p_ip_hash and attempted_at > now() - interval '1 minute';
  if v_count >= p_max then return false; end if;
  insert into public.submission_rate_limits(ip_hash) values (p_ip_hash);
  return true;
end;
$$;
revoke all on function public.allow_application_submission(text, integer) from public, anon, authenticated;
grant execute on function public.allow_application_submission(text, integer) to service_role;
