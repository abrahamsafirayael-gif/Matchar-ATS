-- ============================================================================
-- Matchar ATS: base de datos y seguridad (versión 2).
-- Ejecutar COMPLETO en Supabase -> SQL Editor. Se puede ejecutar más de una vez.
-- NO borra administradores que hayas agregado desde el panel.
-- ANTES: abrahamsafirayael@gmail.com tiene que existir y estar confirmada
-- en Authentication -> Users.
-- ============================================================================
begin;

-- ---------- Administradores (la dueña + quienes ella habilite) ----------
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
  if not exists (select 1 from public.app_admins a join auth.users u on u.id = a.user_id
                 where lower(u.email) = 'abrahamsafirayael@gmail.com') then
    raise exception 'No existe una cuenta confirmada para la dueña. No se aplicó ningún cambio.';
  end if;
end $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_admins where user_id = auth.uid())
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Solo la dueña puede agregar o quitar administradores.
create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users
                 where id = auth.uid() and lower(email) = 'abrahamsafirayael@gmail.com')
$$;
revoke execute on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated;

-- Cuenta no suspendida (la administración puede suspender usuarios).
create or replace function public.activo() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and not exists (
    select 1 from auth.users where id = auth.uid() and banned_until is not null and banned_until > now())
$$;
revoke execute on function public.activo() from public, anon;
grant execute on function public.activo() to authenticated;

create or replace function public.list_admins()
returns table (user_id uuid, email text, es_duena boolean)
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'No autorizada'; end if;
  return query select a.user_id, u.email::text, lower(u.email) = 'abrahamsafirayael@gmail.com'
               from public.app_admins a join auth.users u on u.id = a.user_id order by 3 desc, 2;
end $$;
revoke execute on function public.list_admins() from public, anon;
grant execute on function public.list_admins() to authenticated;

create or replace function public.add_admin(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.is_owner() then raise exception 'Solo la dueña puede agregar administradores'; end if;
  insert into public.app_admins
    select id from auth.users where lower(email) = lower(trim(p_email)) and email_confirmed_at is not null
    on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'No se agregó: la cuenta no existe, no está confirmada o ya era administradora'; end if;
end $$;
revoke execute on function public.add_admin(text) from public, anon;
grant execute on function public.add_admin(text) to authenticated;

create or replace function public.remove_admin(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'Solo la dueña puede quitar administradores'; end if;
  if exists (select 1 from auth.users where id = p_user and lower(email) = 'abrahamsafirayael@gmail.com') then
    raise exception 'La dueña no se puede quitar';
  end if;
  delete from public.app_admins where user_id = p_user;
end $$;
revoke execute on function public.remove_admin(uuid) from public, anon;
grant execute on function public.remove_admin(uuid) to authenticated;

-- ---------- Tablas ----------
create table if not exists public.config_precios (
  id int primary key default 1,
  usd numeric not null default 30,
  ars numeric not null default 35000,
  updated_at timestamptz not null default now()
);
insert into public.config_precios (id, usd, ars) values (1, 30, 35000) on conflict (id) do nothing;

create table if not exists public.candidatos (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 90),
  role text not null check (char_length(role) between 1 and 90),
  area text not null check (area in ('Tecnología', 'Administración', 'Comercial', 'Operaciones')),
  location text not null default '' check (char_length(location) <= 120),
  skills text[] not null default '{}' check (cardinality(skills) <= 20),
  created_at timestamptz not null default now()
);

create table if not exists public.vacantes (
  id bigint generated always as identity primary key,
  empresa text not null check (char_length(empresa) between 1 and 90),
  titulo text not null check (char_length(titulo) between 1 and 120),
  descripcion text not null default '' check (char_length(descripcion) <= 8000),
  must text[] not null default '{}' check (cardinality(must) <= 30),
  nice text[] not null default '{}' check (cardinality(nice) <= 30),
  years_req int not null default 0 check (years_req between 0 and 40),
  edu_req int not null default 0 check (edu_req between 0 and 5),
  ubicacion text not null default '' check (char_length(ubicacion) <= 120),
  activa boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.postulaciones (
  id bigint generated always as identity primary key,
  vacante_id bigint not null references public.vacantes(id) on delete cascade,
  nombre text not null default '' check (char_length(nombre) <= 90),
  email text not null check (char_length(email) between 5 and 160),
  phone text check (char_length(phone) <= 30),
  score numeric(5,1) not null check (score between 0 and 100),
  must_ok text[] not null default '{}' check (cardinality(must_ok) <= 30),
  must_falta text[] not null default '{}' check (cardinality(must_falta) <= 30),
  years numeric(4,1) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.ats_leads (
  id bigint generated always as identity primary key,
  email text not null check (char_length(email) <= 160),
  phone text check (char_length(phone) <= 30),
  score int,
  created_at timestamptz not null default now()
);

-- ---------- Permisos ----------
alter table public.config_precios enable row level security;
alter table public.candidatos enable row level security;
alter table public.vacantes enable row level security;
alter table public.postulaciones enable row level security;
alter table public.ats_leads enable row level security;

do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies
           where schemaname = 'public'
             and tablename in ('config_precios','candidatos','vacantes','postulaciones','ats_leads')
  loop execute format('drop policy %I on public.%I', p.policyname, p.tablename); end loop;
end $$;

revoke all on public.config_precios, public.candidatos, public.vacantes,
              public.postulaciones, public.ats_leads from anon, authenticated;

-- Todo el contenido es privado: solo lee quien tiene sesión y cuenta no suspendida.
grant select on public.config_precios, public.candidatos to authenticated;
grant insert, update, delete on public.config_precios, public.candidatos to authenticated;
create policy "leer" on public.config_precios for select to authenticated using (public.activo());
create policy "solo admin" on public.config_precios for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "leer" on public.candidatos for select to authenticated using (public.activo());
create policy "solo admin" on public.candidatos for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Vacantes: con sesión se ven las abiertas; la administración ve todas.
grant select, insert, update, delete on public.vacantes to authenticated;
create policy "leer activas" on public.vacantes for select to authenticated using (public.activo() and activa);
create policy "solo admin" on public.vacantes for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Postulaciones: se postula quien tiene sesión; solo la administración las ve.
grant insert on public.postulaciones to authenticated;
grant select, delete on public.postulaciones to authenticated;
create policy "postularse" on public.postulaciones for insert to authenticated
  with check (public.activo() and exists (select 1 from public.vacantes v where v.id = vacante_id and v.activa));
create policy "ver admin" on public.postulaciones for select to authenticated using (public.is_admin());
create policy "borrar admin" on public.postulaciones for delete to authenticated using (public.is_admin());

-- Contactos del analizador: se insertan con sesión; solo se leen desde Supabase.
grant insert on public.ats_leads to authenticated;
create policy "insertar" on public.ats_leads for insert to authenticated with check (public.activo());

-- Tabla vieja "profiles": sin acceso público (no se borra ningún dato).
do $$ begin
  if to_regclass('public.profiles') is not null then
    alter table public.profiles enable row level security;
    revoke all on public.profiles from anon;
  end if;
end $$;

commit;

-- ============================================================================
-- CONTRASEÑA (solo si tu cuenta no tiene una). Ejecutá esto APARTE, cambiando
-- la clave por una tuya (larga). No la guardes en este archivo ni la subas.
--
-- update auth.users
-- set encrypted_password = extensions.crypt('ESCRIBI-TU-CLAVE-ACA', extensions.gen_salt('bf'))
-- where lower(email) = 'abrahamsafirayael@gmail.com';
--
-- PARA DAR ACCESO A OTRA PERSONA: que se registre/exista en Authentication -> Users
-- (Add user -> Create new user, con "Auto Confirm User"), y vos la habilitás
-- desde el panel (admin.html -> Administradores).
-- ============================================================================
