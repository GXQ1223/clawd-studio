-- Create storage buckets used by edge functions and frontend
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('renders', 'renders', true, 52428800, '{"image/png","image/jpeg","image/webp"}'),
  ('project-assets', 'project-assets', false, 52428800, null),
  ('reference-images', 'reference-images', false, 52428800, '{"image/png","image/jpeg","image/webp","image/gif"}')
on conflict (id) do nothing;

-- renders bucket: public read access (needed for getPublicUrl)
create policy "Public read for renders"
  on storage.objects for select
  using (bucket_id = 'renders');

create policy "Authenticated upload to renders"
  on storage.objects for insert
  with check (
    bucket_id = 'renders'
    and auth.role() = 'authenticated'
  );

-- project-assets: user-scoped access via folder path
create policy "Users can read own project assets"
  on storage.objects for select
  using (
    bucket_id = 'project-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can upload own project assets"
  on storage.objects for insert
  with check (
    bucket_id = 'project-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can delete own project assets"
  on storage.objects for delete
  using (
    bucket_id = 'project-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- reference-images: user-scoped access via folder path
create policy "Users can read own reference images"
  on storage.objects for select
  using (
    bucket_id = 'reference-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can upload own reference images"
  on storage.objects for insert
  with check (
    bucket_id = 'reference-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can delete own reference images"
  on storage.objects for delete
  using (
    bucket_id = 'reference-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
