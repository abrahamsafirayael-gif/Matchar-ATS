-- ============================================================================
-- Matchar ATS - Etapa 2: cuentas de consultoras, planes y límite mensual de CVs.
-- Ejecutar COMPLETO en Supabase -> SQL Editor (después de supabase-setup.sql).
-- Se puede ejecutar más de una vez.
-- ============================================================================
begin;

create table if not exists public.planes (
  id text primary key check (id ~ '^[a-z0-9_-]{2,30}$'),
  nombre text not null check (char_length(nombre) between 1 and 60),
  precio_usd numeric(8,2) not null check (precio_usd >= 0),
  usuarios int not null check (usuarios >= 1),
  cvs_mes int not null check (cvs_mes >= 0),
  vacantes int not null check (vacantes >= -1),   -- -1 = sin límite
  recomendado boolean not null default false,
  activo boolean not null default true,
  orden int not null default 0
);
insert into public.planes (id, nombre, precio_usd, usuarios, cvs_mes, vacantes, recomendado, orden) values
  ('inicio',  'Plan Inicio',            13, 1,  100,  3, false, 1),
  ('pro',     'Plan Pro (Recomendado)', 33, 3,  500, 15, true,  2),
  ('agencia', 'Plan Agencia',           83, 10, 2000, -1, false, 3)
on conflict (id) do nothing;

create table if not exists public.consultoras (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null check (char_length(nombre) between 2 and 90),
  plan_id text references public.planes(id),
  estado text not null default 'sin_plan' check (estado in ('sin_plan','activa','vencida','suspendida')),
  vence_en timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.uso_mensual (
  user_id uuid not null references auth.users(id) on delete cascade,
  mes date not null,
  cvs int not null default 0,
  primary key (user_id, mes)
);

alter table public.planes enable row level security;
alter table public.consultoras enable row level security;
alter table public.uso_mensual enable row level security;

do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies
           where schemaname = 'public' and tablename in ('planes','consultoras','uso_mensual')
  loop execute format('drop policy %I on public.%I', p.policyname, p.tablename); end loop;
end $$;

revoke all on public.planes, public.consultoras, public.uso_mensual from anon, authenticated;
grant select on public.planes to anon, authenticated;
grant insert, update, delete on public.planes to authenticated;
grant select, update, delete on public.consultoras to authenticated;
grant select on public.uso_mensual to authenticated;

create policy "ver planes anon" on public.planes for select to anon using (activo);
create policy "ver planes" on public.planes for select to authenticated using (activo or public.is_admin());
create policy "admin planes" on public.planes for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "ver propia" on public.consultoras for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "admin edita" on public.consultoras for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin borra" on public.consultoras for delete to authenticated using (public.is_admin());
create policy "ver uso" on public.uso_mensual for select to authenticated using (user_id = auth.uid() or public.is_admin());

-- Alta de la consultora (una por cuenta). El plan lo asigna la administración o el pago.
create or replace function public.registrar_consultora(p_nombre text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Iniciá sesión'; end if;
  if char_length(trim(p_nombre)) < 2 or char_length(trim(p_nombre)) > 90 then raise exception 'Nombre inválido'; end if;
  insert into public.consultoras (user_id, nombre) values (auth.uid(), trim(p_nombre)) on conflict do nothing;
end $$;
revoke execute on function public.registrar_consultora(text) from public, anon;
grant execute on function public.registrar_consultora(text) to authenticated;

-- Estado de mi cuenta.
create or replace function public.mi_cuenta() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c record; pl record; u int;
begin
  if auth.uid() is null then return null; end if;
  select * into c from public.consultoras where user_id = auth.uid();
  if not found then return null; end if;
  select * into pl from public.planes where id = c.plan_id;
  select coalesce(sum(cvs), 0) into u from public.uso_mensual
    where user_id = auth.uid() and mes = date_trunc('month', now() at time zone 'America/Argentina/Buenos_Aires')::date;
  return jsonb_build_object(
    'nombre', c.nombre, 'estado', c.estado, 'vence_en', c.vence_en,
    'vigente', c.estado = 'activa' and c.plan_id is not null and (c.vence_en is null or c.vence_en > now()),
    'plan', case when pl.id is null then null else to_jsonb(pl) end,
    'cvs_usados', u);
end $$;
revoke execute on function public.mi_cuenta() from public, anon;
grant execute on function public.mi_cuenta() to authenticated;

-- Descuenta CVs del mes. Falla si el plan no está vigente o se supera el límite.
create or replace function public.consumir_cvs(p_n int) returns int
language plpgsql security definer set search_path = '' as $$
declare c record; pl record; v_mes date; v_usados int;
begin
  if auth.uid() is null then raise exception 'Iniciá sesión con tu cuenta de consultora'; end if;
  if p_n is null or p_n < 1 or p_n > 100 then raise exception 'Cantidad inválida'; end if;
  select * into c from public.consultoras where user_id = auth.uid();
  if not found then raise exception 'Primero creá tu consultora en Mi cuenta'; end if;
  if c.estado <> 'activa' or c.plan_id is null or (c.vence_en is not null and c.vence_en <= now()) then
    raise exception 'Tu plan no está activo. Elegí un plan en Mi cuenta';
  end if;
  select * into pl from public.planes where id = c.plan_id;
  v_mes := date_trunc('month', now() at time zone 'America/Argentina/Buenos_Aires')::date;
  insert into public.uso_mensual (user_id, mes, cvs) values (auth.uid(), v_mes, 0) on conflict do nothing;
  select m.cvs into v_usados from public.uso_mensual m where m.user_id = auth.uid() and m.mes = v_mes for update;
  if v_usados + p_n > pl.cvs_mes then
    raise exception 'Superás el límite mensual de tu plan (% CVs). Te quedan %', pl.cvs_mes, greatest(pl.cvs_mes - v_usados, 0);
  end if;
  update public.uso_mensual m set cvs = m.cvs + p_n where m.user_id = auth.uid() and m.mes = v_mes;
  return pl.cvs_mes - v_usados - p_n;
end $$;
revoke execute on function public.consumir_cvs(int) from public, anon;
grant execute on function public.consumir_cvs(int) to authenticated;

-- Lista para la administración (incluye el correo).
create or replace function public.list_consultoras()
returns table (user_id uuid, email text, nombre text, plan_id text, estado text, vence_en timestamptz, cvs_mes_actual int)
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'No autorizada'; end if;
  return query
    select c.user_id, u.email::text, c.nombre, c.plan_id, c.estado, c.vence_en,
           coalesce((select m.cvs from public.uso_mensual m where m.user_id = c.user_id
                     and m.mes = date_trunc('month', now() at time zone 'America/Argentina/Buenos_Aires')::date), 0)
    from public.consultoras c join auth.users u on u.id = c.user_id order by c.created_at desc;
end $$;
revoke execute on function public.list_consultoras() from public, anon;
grant execute on function public.list_consultoras() to authenticated;

commit;
