-- Matchar ATS: base de datos y seguridad. Ejecutar completo en Supabase -> SQL Editor.
-- ATENCIÓN: reemplaza las políticas de "profiles" y quita el acceso anónimo a esa tabla.
-- Antes de ejecutar, tu cuenta abrahamsafirayael@gmail.com tiene que existir en
-- Authentication -> Users y estar confirmada.

begin;

create table if not exists public.profiles (
  id bigint generated always as identity primary key,
  full_name text, role text, modality text, location text,
  whatsapp text, cv_url text, is_approved boolean not null default false
);

alter table public.profiles
  add column if not exists user_id uuid default auth.uid() references auth.users(id) on delete set null,
  add column if not exists area text not null default 'otros',
  add column if not exists skills text[] not null default '{}',
  add column if not exists summary text not null default '',
  add column if not exists cv_path text,
  add column if not exists ya_aprobado boolean not null default false,
  add column if not exists updated_at timestamptz not null default now();

-- Convierte los datos viejos ("Modalidad||area||habilidades").
update public.profiles set
  area = coalesce(nullif(split_part(modality, '||', 2), ''), 'otros'),
  skills = coalesce(string_to_array(nullif(split_part(modality, '||', 3), ''), ', '), '{}'),
  modality = split_part(modality, '||', 1)
where modality like '%||%';

-- Límites de tamaño y formato. "not valid": no revisa filas viejas.
alter table public.profiles drop constraint if exists datos_validos;
-- Se hace antes de crear los límites para que un perfil viejo incompleto no frene la instalación.
update public.profiles set ya_aprobado = true where is_approved and not ya_aprobado;
alter table public.profiles add constraint datos_validos check (
  char_length(full_name) between 3 and 90
  and char_length(role) between 2 and 90
  and char_length(location) between 3 and 140
  and char_length(coalesce(modality, '')) <= 20
  and char_length(area) <= 40
  and char_length(summary) <= 1500
  and coalesce(cardinality(skills), 0) <= 20
  and char_length(array_to_string(skills, ',')) <= 900
  and coalesce(whatsapp, '') ~ '^([0-9]{8,15})?$'
  and char_length(coalesce(cv_url, '')) <= 300
  and char_length(coalesce(cv_path, '')) <= 100
) not valid;

-- El autor se identifica por el ID de su cuenta, guardado en una tabla sin acceso público.
create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.app_admins enable row level security;
revoke all on public.app_admins from anon, authenticated;
insert into public.app_admins
  select id from auth.users
  where lower(email) = 'abrahamsafirayael@gmail.com' and email_confirmed_at is not null
  on conflict do nothing;

do $$ begin
  if not exists (select 1 from public.app_admins) then
    raise exception 'No existe una cuenta confirmada para el autor. No se aplicó ningún cambio.';
  end if;
end $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_admins where user_id = auth.uid())
$$;

-- Usuarios comunes: todo alta o cambio queda pendiente de revisión.
-- Altas: 1 pendiente y 3 en total como máximo.
create or replace function public.control_solicitud() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  if auth.uid() is null or public.is_admin() then
    if new.is_approved then new.ya_aprobado := true; end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
    if exists (select 1 from public.profiles where user_id = auth.uid() and not is_approved)
       or (select count(*) from public.profiles where user_id = auth.uid()) >= 3 then
      raise exception 'LIMITE';
    end if;
    new.user_id := auth.uid();
    new.ya_aprobado := false;
  else
    new.id := old.id;
    new.user_id := old.user_id;
    new.ya_aprobado := old.ya_aprobado;
    -- Un archivo nuevo tiene que ser de la carpeta propia.
    if new.cv_path is distinct from old.cv_path
       and coalesce(new.cv_path, '') not like auth.uid()::text || '/%' then
      raise exception 'CV_AJENO';
    end if;
    if coalesce(new.whatsapp, '') = '' then raise exception 'FALTA_WHATSAPP'; end if;
  end if;
  new.is_approved := false;
  if new.cv_url !~ '^https://' then new.cv_url := null; end if;
  return new;
end $$;
drop trigger if exists control_solicitud on public.profiles;
create trigger control_solicitud before insert or update on public.profiles
  for each row execute function public.control_solicitud();

alter table public.profiles enable row level security;
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'profiles'
  loop execute format('drop policy %I on public.profiles', p.policyname); end loop;
end $$;
revoke all on public.profiles from anon, authenticated;
grant select, insert, update, delete on public.profiles to authenticated;

create policy "leer" on public.profiles for select to authenticated
  using (is_approved or user_id = auth.uid() or public.is_admin());
create policy "enviar" on public.profiles for insert to authenticated
  with check (public.is_admin() or (
    user_id = auth.uid() and not is_approved
    and coalesce(whatsapp, '') <> ''
    and cv_path like auth.uid()::text || '/%'));
create policy "editar propio o autor" on public.profiles for update to authenticated
  using (public.is_admin() or user_id = auth.uid())
  with check (public.is_admin() or (user_id = auth.uid() and not is_approved));
create policy "borrar solo autor" on public.profiles for delete to authenticated
  using (public.is_admin());

-- Currículums: carpeta privada, 8 MB, solo PDF/DOC/DOCX.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cvs', 'cvs', false, 8388608, array[
  'application/pdf', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.cantidad_cvs() returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from storage.objects
  where bucket_id = 'cvs' and (storage.foldername(name))[1] = auth.uid()::text
$$;

drop policy if exists "cv subir" on storage.objects;
drop policy if exists "cv leer" on storage.objects;
drop policy if exists "cv borrar" on storage.objects;
create policy "cv subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'cvs' and (public.is_admin() or (
    (storage.foldername(name))[1] = auth.uid()::text and public.cantidad_cvs() < 5)));
create policy "cv leer" on storage.objects for select to authenticated
  using (bucket_id = 'cvs' and (
    public.is_admin()
    or (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.profiles p where p.cv_path = storage.objects.name and p.is_approved)));
-- El usuario solo puede borrar un archivo propio que no esté en ningún perfil (subida fallida).
create policy "cv borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'cvs' and (public.is_admin() or (
    (storage.foldername(name))[1] = auth.uid()::text
    and not exists (select 1 from public.profiles p where p.cv_path = storage.objects.name))));

revoke execute on function public.is_admin(), public.cantidad_cvs() from public, anon;
grant execute on function public.is_admin(), public.cantidad_cvs() to authenticated;

-- Textos y precios: todos los leen, solo el editor los cambia.
create table if not exists public.ajustes (
  id int primary key check (id = 1),
  titulo text not null check (char_length(titulo) between 1 and 90),
  bajada text not null check (char_length(bajada) between 1 and 400),
  precio_usd numeric(10,2) not null check (precio_usd >= 0),
  precio_ars bigint not null check (precio_ars >= 0)
);
insert into public.ajustes values (1,
  'Tu próximo paso profesional empieza con una buena conexión.',
  'Matchar ATS ayuda a presentar tu experiencia de forma clara, detectar oportunidades de mejora en tu CV y acercarte a quienes buscan talento. Una plataforma simple, accesible y pensada para el mercado argentino: menos barreras, más posibilidades.',
  6, 10000) on conflict (id) do nothing;
alter table public.ajustes add column if not exists config jsonb not null default '{}'
  check (char_length(config::text) <= 6000);
-- Si ya habías ejecutado una versión anterior, recupera los textos originales.
update public.ajustes set titulo = 'Tu próximo paso profesional empieza con una buena conexión.', bajada = 'Matchar ATS ayuda a presentar tu experiencia de forma clara, detectar oportunidades de mejora en tu CV y acercarte a quienes buscan talento. Una plataforma simple, accesible y pensada para el mercado argentino: menos barreras, más posibilidades.'
  where titulo in ('Talento verificado, listo para contactar.', 'Tu CV, en la carpeta donde lo van a buscar.');
alter table public.ajustes enable row level security;
revoke all on public.ajustes from anon, authenticated;
grant select on public.ajustes to anon, authenticated;
grant update on public.ajustes to authenticated;
drop policy if exists "ver ajustes" on public.ajustes;
drop policy if exists "editar ajustes" on public.ajustes;
create policy "ver ajustes" on public.ajustes for select to anon, authenticated using (true);
create policy "editar ajustes" on public.ajustes for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

commit;
