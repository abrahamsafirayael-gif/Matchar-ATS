-- ============================================================================
-- SCRIPT SQL PARA SUPABASE (EJECUTAR UNA VEZ EN SQL EDITOR)
-- 1. Crea la tabla de precios públicos con lectura para todos y escritura SOLO para vos.
-- 2. Asigna contraseña a tu usuario administrador si fue creado con Google (OAuth).
-- ============================================================================

-- 1. Tabla de precios
create table if not exists public.config_precios (
  id int primary key default 1,
  usd numeric not null default 30,
  ars numeric not null default 35000,
  updated_at timestamptz not null default now()
);

insert into public.config_precios (id, usd, ars)
values (1, 30, 35000)
on conflict (id) do nothing;

-- Activar seguridad a nivel de fila (RLS)
alter table public.config_precios enable row level security;

-- Cualquier visitante puede leer los precios publicados
drop policy if exists "Lectura publica de precios" on public.config_precios;
create policy "Lectura publica de precios"
on public.config_precios
for select
to anon, authenticated
using (true);

-- SOLO tu correo autenticado puede insertar o modificar precios
drop policy if exists "Solo admin modifica precios" on public.config_precios;
create policy "Solo admin modifica precios"
on public.config_precios
for all
to authenticated
using (lower(auth.jwt() ->> 'email') = 'abrahamsafirayael@gmail.com')
with check (lower(auth.jwt() ->> 'email') = 'abrahamsafirayael@gmail.com');

-- 2. (Opcional) Si tu cuenta entró por Google OAuth y aún no tiene contraseña:
-- Reemplazá 'TuClaveSegura123' por la contraseña que quieras usar y ejecutá:
-- update auth.users
-- set encrypted_password = crypt('TuClaveSegura123', gen_salt('bf'))
-- where email = 'abrahamsafirayael@gmail.com';
