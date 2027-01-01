-- ============================================================================
-- Matchar ATS - Etapa 3: gestión de usuarios y cotización del dólar.
-- Ejecutar COMPLETO en Supabase -> SQL Editor (después de setup y etapa2).
-- Se puede ejecutar más de una vez.
-- ============================================================================
begin;

-- ---------- Usuarios: lista, suspensión y baja (solo administración) ----------
create or replace function public.list_usuarios()
returns table (user_id uuid, email text, creado timestamptz, ultimo_ingreso timestamptz,
               suspendido boolean, es_admin boolean, consultora text, plan_id text, estado text)
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'No autorizada'; end if;
  return query
    select u.id, u.email::text, u.created_at, u.last_sign_in_at,
           (u.banned_until is not null and u.banned_until > now()),
           exists (select 1 from public.app_admins a where a.user_id = u.id),
           c.nombre, c.plan_id, c.estado
    from auth.users u left join public.consultoras c on c.user_id = u.id
    order by u.created_at desc;
end $$;
revoke execute on function public.list_usuarios() from public, anon;
grant execute on function public.list_usuarios() to authenticated;

create or replace function public.suspender_usuario(p_user uuid, p_suspender boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'No autorizada'; end if;
  if p_user = auth.uid() then raise exception 'No podés suspenderte a vos misma'; end if;
  if exists (select 1 from auth.users where id = p_user and lower(email) = 'abrahamsafirayael@gmail.com') then
    raise exception 'La dueña no se puede suspender'; end if;
  if exists (select 1 from public.app_admins where user_id = p_user) and not public.is_owner() then
    raise exception 'Solo la dueña puede suspender a otra administradora'; end if;
  update auth.users set banned_until = case when p_suspender then now() + interval '100 years' else null end where id = p_user;
  if p_suspender then
    delete from auth.sessions where user_id = p_user;
    update public.consultoras set estado = 'suspendida' where user_id = p_user;
  else
    update public.consultoras set estado = 'sin_plan' where user_id = p_user and estado = 'suspendida';
  end if;
end $$;
revoke execute on function public.suspender_usuario(uuid, boolean) from public, anon;
grant execute on function public.suspender_usuario(uuid, boolean) to authenticated;

create or replace function public.eliminar_usuario(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'No autorizada'; end if;
  if p_user = auth.uid() then raise exception 'No podés eliminarte a vos misma'; end if;
  if exists (select 1 from auth.users where id = p_user and lower(email) = 'abrahamsafirayael@gmail.com') then
    raise exception 'La dueña no se puede eliminar'; end if;
  if exists (select 1 from public.app_admins where user_id = p_user) and not public.is_owner() then
    raise exception 'Solo la dueña puede eliminar a otra administradora'; end if;
  delete from auth.users where id = p_user;
end $$;
revoke execute on function public.eliminar_usuario(uuid) from public, anon;
grant execute on function public.eliminar_usuario(uuid) to authenticated;

-- ---------- Cotización USD -> ARS ----------
-- Prioridad: (1) valor manual activo, (2) cotización automática vigente, (3) última conocida (marcada como vieja).
create table if not exists public.config_cotizacion (
  id int primary key default 1 check (id = 1),
  modo text not null default 'auto' check (modo in ('auto','manual')),
  manual_ars numeric(12,2) check (manual_ars is null or manual_ars > 0),
  manual_nota text check (char_length(manual_nota) <= 200),
  manual_en timestamptz,
  tipo text not null default 'oficial' check (tipo in ('oficial','bolsa','tarjeta','mayorista')),
  ttl_horas int not null default 6 check (ttl_horas between 1 and 168),
  auto_ars numeric(12,2) check (auto_ars is null or auto_ars > 0),
  auto_tipo text,
  auto_fuente text,
  auto_actualizado timestamptz
);
insert into public.config_cotizacion (id) values (1) on conflict (id) do nothing;
alter table public.config_cotizacion enable row level security;
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname='public' and tablename='config_cotizacion'
  loop execute format('drop policy %I on public.config_cotizacion', p.policyname); end loop;
end $$;
revoke all on public.config_cotizacion from anon, authenticated;
grant select, update on public.config_cotizacion to authenticated;
create policy "admin lee" on public.config_cotizacion for select to authenticated using (public.is_admin());
create policy "admin edita" on public.config_cotizacion for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Lo que ven las usuarias: el valor vigente y de dónde sale (nunca un número inventado).
create or replace function public.cotizacion_vigente() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c record; fresca boolean;
begin
  if not public.activo() then return null; end if;
  select * into c from public.config_cotizacion where id = 1;
  if c.modo = 'manual' and c.manual_ars is not null then
    return jsonb_build_object('valor', c.manual_ars, 'origen', 'manual', 'tipo', c.tipo,
      'actualizado', c.manual_en, 'vigente', true, 'nota', c.manual_nota);
  end if;
  if c.auto_ars is null then
    return jsonb_build_object('valor', null, 'origen', 'sin_datos', 'tipo', c.tipo, 'actualizado', null, 'vigente', false);
  end if;
  fresca := c.auto_actualizado > now() - make_interval(hours => c.ttl_horas) and c.auto_tipo = c.tipo;
  return jsonb_build_object('valor', c.auto_ars, 'origen', case when fresca then 'auto' else 'respaldo' end,
    'tipo', c.auto_tipo, 'actualizado', c.auto_actualizado, 'vigente', fresca, 'fuente', c.auto_fuente);
end $$;
revoke execute on function public.cotizacion_vigente() from public, anon;
grant execute on function public.cotizacion_vigente() to authenticated;

-- La escribe solo la función de Edge (service_role), nunca el navegador.
create or replace function public.guardar_cotizacion_auto(p_valor numeric, p_tipo text, p_fuente text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_valor is null or p_valor <= 0 or p_valor > 100000 then raise exception 'Valor inválido'; end if;
  update public.config_cotizacion set auto_ars = p_valor, auto_tipo = p_tipo, auto_fuente = left(p_fuente, 120),
    auto_actualizado = now() where id = 1;
end $$;
revoke execute on function public.guardar_cotizacion_auto(numeric, text, text) from public, anon, authenticated;
grant execute on function public.guardar_cotizacion_auto(numeric, text, text) to service_role;


-- Para que las páginas verifiquen que la sesión sigue habilitada (no suspendida).
create or replace function public.sesion_valida() returns boolean
language sql stable security definer set search_path = '' as $$ select public.activo() $$;
revoke execute on function public.sesion_valida() from public, anon;
grant execute on function public.sesion_valida() to authenticated;

commit;
