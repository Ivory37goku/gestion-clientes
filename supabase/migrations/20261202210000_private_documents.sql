insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gestion-clientes-documentos', 'gestion-clientes-documentos', false, 2097152,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "GC read own documents" on storage.objects for select to authenticated
using (bucket_id = 'gestion-clientes-documentos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "GC upload own documents" on storage.objects for insert to authenticated
with check (bucket_id = 'gestion-clientes-documentos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "GC update own documents" on storage.objects for update to authenticated
using (bucket_id = 'gestion-clientes-documentos' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'gestion-clientes-documentos' and (storage.foldername(name))[1] = (select auth.uid())::text);
