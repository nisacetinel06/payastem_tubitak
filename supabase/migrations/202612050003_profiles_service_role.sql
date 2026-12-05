-- Düzeltme: profiles tablosunda service_role yetkisi eksikti; seed script'i
-- (scripts/seed-admin.mjs) hoca hesabına panel yetkisi verebilsin diye eklenir.
grant all on public.profiles to service_role;
