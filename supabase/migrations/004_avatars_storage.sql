-- Monixing: fotos de perfil no Supabase Storage (bucket público "avatars", até 2 MB, JPG/PNG/WebP).
-- Cada pessoa só grava, troca e apaga arquivos na própria pasta (<id do usuário>/...).
-- Em blocos protegidos: se o papel do banco não puder criar as regras, o resto do deploy segue.
do $$ begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
  on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];
exception when others then raise notice 'avatars: bucket não criado (%)', sqlerrm;
end $$;

do $$ begin
  drop policy if exists "avatar: ler" on storage.objects;
  create policy "avatar: ler" on storage.objects for select using (bucket_id = 'avatars');
  drop policy if exists "avatar: enviar o próprio" on storage.objects;
  create policy "avatar: enviar o próprio" on storage.objects for insert to authenticated
    with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
  drop policy if exists "avatar: trocar o próprio" on storage.objects;
  create policy "avatar: trocar o próprio" on storage.objects for update to authenticated
    using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
  drop policy if exists "avatar: apagar o próprio" on storage.objects;
  create policy "avatar: apagar o próprio" on storage.objects for delete to authenticated
    using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
exception when others then raise notice 'avatars: regras não criadas (%)', sqlerrm;
end $$;
