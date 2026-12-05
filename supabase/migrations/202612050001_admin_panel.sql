-- Hoca yönetim paneli: veritabanından okunan form soruları, sınıf kısıtı ve
-- yalnızca yetkili hesapların başvuruları okuyabildiği RLS kuralları.
-- Bu migration hiçbir başvuru verisini silmez.

-- Yetkili hesap = profiles tablosunda kaydı olan kullanıcı. Profil yalnızca
-- seed script'i (service role) ile oluşturulur; dışarıdan kayıt olan biri yetki alamaz.
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid());
$$;
revoke all on function public.is_staff() from public, anon;
grant execute on function public.is_staff() to authenticated, service_role;

-- Hesap kendi profilini görebilir (panel girişte yetkiyi bununla kontrol eder).
grant select on public.profiles to authenticated;
drop policy if exists "profiles_self_select" on public.profiles;
create policy "profiles_self_select" on public.profiles for select to authenticated using (id = auth.uid());

-- Form soruları. Silme = arşivleme; satır asla silinmez, eski cevapların etiketi korunur.
create table if not exists public.form_fields (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z][a-z0-9_]{1,40}$'),
  label text not null check (char_length(btrim(label)) between 3 and 400),
  required boolean not null default false,
  sort_order integer not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.form_fields enable row level security;
revoke all on public.form_fields from anon, authenticated;
grant select on public.form_fields to anon, authenticated;
grant insert (key, label, required, sort_order), update (label, required, sort_order, archived, updated_at) on public.form_fields to authenticated;
grant all on public.form_fields to service_role;
drop policy if exists "form_fields_public_read" on public.form_fields;
create policy "form_fields_public_read" on public.form_fields for select to anon, authenticated using (not archived or public.is_staff());
drop policy if exists "form_fields_staff_insert" on public.form_fields;
create policy "form_fields_staff_insert" on public.form_fields for insert to authenticated with check (public.is_staff());
drop policy if exists "form_fields_staff_update" on public.form_fields;
create policy "form_fields_staff_update" on public.form_fields for update to authenticated using (public.is_staff()) with check (public.is_staff());

insert into public.form_fields (key, label, required, sort_order) values
  ('cevap_1', 'Sizce Payas''ın en büyük çevre sorunu nedir? Neden?', true, 1),
  ('cevap_2', 'Bir sensörle (sıcaklık, nem, hava kalitesi, ses) neyi ölçerdiniz ve neden?', true, 2),
  ('cevap_3', 'Bu projeden ne bekliyorsunuz ve ekibe nasıl katkı sunabilirsiniz?', true, 3),
  ('cevap_4', 'Daha önce katıldığınız bilim, kodlama veya proje etkinlikleri varsa belirtiniz.', false, 4)
on conflict (key) do nothing;

-- Tek satırlık form ayarları: başvurabilecek sınıflar.
create table if not exists public.form_settings (
  id boolean primary key default true check (id),
  allowed_grades smallint[] not null default '{9,10,11,12}'
    check (cardinality(allowed_grades) >= 1 and allowed_grades <@ '{9,10,11,12}'::smallint[]),
  updated_at timestamptz not null default now()
);
alter table public.form_settings enable row level security;
revoke all on public.form_settings from anon, authenticated;
grant select on public.form_settings to anon, authenticated;
grant update (allowed_grades, updated_at) on public.form_settings to authenticated;
grant all on public.form_settings to service_role;
drop policy if exists "form_settings_public_read" on public.form_settings;
create policy "form_settings_public_read" on public.form_settings for select to anon, authenticated using (true);
drop policy if exists "form_settings_staff_update" on public.form_settings;
create policy "form_settings_staff_update" on public.form_settings for update to authenticated using (public.is_staff()) with check (public.is_staff());
insert into public.form_settings (id) values (true) on conflict (id) do nothing;

-- Başvurular: soru cevapları artık answers (jsonb) içinde tutulur.
-- Eski cevap_1..4 sütunları silinmez; mevcut cevaplar answers içine kopyalanır.
alter table public.applications add column if not exists answers jsonb not null default '{}'::jsonb;
update public.applications
  set answers = jsonb_strip_nulls(jsonb_build_object('cevap_1', cevap_1, 'cevap_2', cevap_2, 'cevap_3', cevap_3, 'cevap_4', nullif(cevap_4, '')))
  where answers = '{}'::jsonb;
alter table public.applications alter column cevap_1 drop not null;
alter table public.applications alter column cevap_2 drop not null;
alter table public.applications alter column cevap_3 drop not null;

-- Öğrenci (anon) başvuruları okuyamaz ve doğrudan ekleyemez; ekleme yalnızca
-- Turnstile + hız sınırı yapan Edge Function üzerinden olur. Yetkili hesap yalnızca okur.
revoke all on public.applications from anon;
grant select on public.applications to authenticated;
drop policy if exists "applications_staff_select" on public.applications;
create policy "applications_staff_select" on public.applications for select to authenticated using (public.is_staff());
