-- Düzeltme: anon rolünün is_staff() fonksiyonunu çalıştırma yetkisi yok; tek politikada
-- "not archived or is_staff()" anon okumasını 401 ile kırıyordu. Politika rol bazında ikiye ayrılır.
drop policy if exists "form_fields_public_read" on public.form_fields;
drop policy if exists "form_fields_anon_read" on public.form_fields;
create policy "form_fields_anon_read" on public.form_fields for select to anon using (not archived);
drop policy if exists "form_fields_auth_read" on public.form_fields;
create policy "form_fields_auth_read" on public.form_fields for select to authenticated using (not archived or public.is_staff());
