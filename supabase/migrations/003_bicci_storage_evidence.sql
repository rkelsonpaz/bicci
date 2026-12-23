-- Bicci — Migration 003: Supabase Storage bucket para fotos de evidência (com RLS por family_id)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'evidence-photos',
  'evidence-photos',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic']
)
on conflict (id) do nothing;

-- Políticas de acesso ao bucket: usuários autenticados podem enviar/ler fotos da própria família (pasta <family_id>/*)
drop policy if exists "evidence_photos_insert_family" on storage.objects;
create policy "evidence_photos_insert_family"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'evidence-photos'
    and (storage.foldername(name))[1] = public.get_my_family_id()::text
  );

drop policy if exists "evidence_photos_select_public" on storage.objects;
create policy "evidence_photos_select_public"
  on storage.objects for select
  to public
  using (bucket_id = 'evidence-photos');

drop policy if exists "evidence_photos_delete_family" on storage.objects;
create policy "evidence_photos_delete_family"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'evidence-photos'
    and (storage.foldername(name))[1] = public.get_my_family_id()::text
  );
