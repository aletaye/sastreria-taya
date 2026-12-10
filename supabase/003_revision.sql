-- Sastrería Taya — revisión del esquema (09/12/2026), PROPUESTA para aprobar.
-- Se ejecuta UNA vez, después de 001_esquema.sql y 002_equipo.sql, en Supabase → SQL Editor.
-- No cambia 001: agrega permisos, índices, la restricción de fechas y reemplaza algunas reglas y funciones.
-- Revisado con las skills oficiales de Supabase ("supabase" y "supabase-postgres-best-practices").
-- Ver el informe en docs/back-office.md ("Revisión del esquema").
--
-- Partes:
--   A. Permisos para la Data API (crítico: desde el 30/05/2026 los proyectos nuevos no los dan solos)
--   B. Funciones de seguridad más cerradas
--   C. Reglas de acceso (RLS) por rol del equipo
--   D. Índices
--   E. Restricción en la tabla: una prenda no puede estar en dos alquileres con fechas que se pisan
--   F. Tintorería: la prenda vuelve solo cuando María o Nazarena tocan "Volvió" (10/12/2026)
--   G. Mostrar en la web de clientes: solo con foto (10/12/2026)

begin;

-- ─────────────────────────────────────────────────────────────
-- A. Permisos para la Data API
--    Los proyectos de Supabase creados desde el 30/05/2026 ya no dan permisos automáticos sobre las
--    tablas nuevas de "public": sin estos GRANT, la pantalla (supabase-js) recibe "permission denied".
--    Solo el equipo con sesión iniciada (rol authenticated) recibe permisos; las reglas RLS de la parte C
--    deciden qué filas ve y qué puede cambiar. Nadie sin sesión (anon) recibe nada.
-- ─────────────────────────────────────────────────────────────

revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from public, anon;

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

-- service_role: solo para tareas del servidor (por ejemplo, el webhook de Cal.com, más adelante).
-- Su clave NUNCA va en el front ni en el repositorio.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant usage on schema public to service_role;
    grant select, insert, update, delete on all tables in schema public to service_role;
    grant execute on all functions in schema public to service_role;
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────
-- B. Funciones de seguridad
--    es_equipo y tiene_rol son "security definer" (leen perfiles sin chocar con su propia regla).
--    Se cierran como pide Supabase: search_path vacío (nombres completos) y sin permiso para anon.
-- ─────────────────────────────────────────────────────────────

create or replace function public.es_equipo()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.perfiles where id = (select auth.uid()) and activo);
$$;

create or replace function public.tiene_rol(r text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.perfil_roles pr join public.perfiles p on p.id = pr.perfil_id
    where pr.perfil_id = (select auth.uid()) and p.activo and pr.rol = r
  );
$$;

-- Nueva: atiende a las clientas (cobra, anota pruebas, manda mensajes). Administración también puede.
create or replace function public.puede_atender()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.perfil_roles pr join public.perfiles p on p.id = pr.perfil_id
    where pr.perfil_id = (select auth.uid()) and p.activo and pr.rol in ('atencion', 'administracion')
  );
$$;

revoke execute on function public.es_equipo(), public.tiene_rol(text), public.puede_atender() from public, anon;
grant execute on function public.es_equipo(), public.tiene_rol(text), public.puede_atender() to authenticated;

-- ─────────────────────────────────────────────────────────────
-- C. Reglas de acceso (RLS) por rol
--    Hoy María y Nazarena tienen los tres roles, así que para ellas no cambia nada. Sirve el día que se sume
--    alguien solo para arreglos: ve todo, marca ajustes y prendas, pero no cobra ni cambia datos de clientas.
--      · Leer: todo el equipo.
--      · Clientas, pruebas, pagos, mensajes: agrega y cambia atención (o administración).
--      · Alquileres y sus prendas: los crea atención; los cambia todo el equipo (marcar un ajuste
--        pasa el alquiler a "listo").
--      · Prendas: todo el equipo (alta, foto, estado).
--      · Días cerrados (feriados): administración, igual que la configuración.
--      · Borrar: solo administración.
--    Las funciones se llaman como (select …): Postgres las evalúa una vez por consulta y no una por fila.
--    Además, quién cobró o mandó un mensaje queda con la persona que inició sesión (no se puede firmar por otra).
-- ─────────────────────────────────────────────────────────────

do $$
declare t text; pol record;
begin
  -- Se borran las reglas de 001 de estas tablas y se vuelven a crear.
  for pol in select tablename, policyname from pg_policies
             where schemaname = 'public'
               and tablename in ('clientas', 'prendas', 'pruebas', 'alquileres', 'alquiler_prendas', 'pagos', 'avisos',
                                 'dias_cerrados', 'configuracion', 'plantillas', 'perfiles', 'perfil_roles') loop
    execute format('drop policy %I on public.%I', pol.policyname, pol.tablename);
  end loop;

  -- Leer: todo el equipo. Borrar: administración.
  foreach t in array array['clientas', 'prendas', 'pruebas', 'alquileres', 'alquiler_prendas', 'pagos', 'avisos',
                           'dias_cerrados', 'configuracion', 'plantillas', 'perfiles', 'perfil_roles'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "equipo lee" on public.%I for select to authenticated using ((select public.es_equipo()))', t);
  end loop;
  foreach t in array array['clientas', 'prendas', 'pruebas', 'alquileres', 'alquiler_prendas', 'pagos', 'avisos', 'dias_cerrados'] loop
    execute format('create policy "administracion borra" on public.%I for delete to authenticated using ((select public.tiene_rol(''administracion'')))', t);
  end loop;

  -- Atención: clientas y pruebas.
  foreach t in array array['clientas', 'pruebas'] loop
    execute format('create policy "atencion agrega" on public.%I for insert to authenticated with check ((select public.puede_atender()))', t);
    execute format('create policy "atencion cambia" on public.%I for update to authenticated using ((select public.puede_atender())) with check ((select public.puede_atender()))', t);
  end loop;

  -- Alquileres y sus prendas: los crea atención; los cambia todo el equipo.
  foreach t in array array['alquileres', 'alquiler_prendas'] loop
    execute format('create policy "atencion agrega" on public.%I for insert to authenticated with check ((select public.puede_atender()))', t);
    execute format('create policy "equipo cambia" on public.%I for update to authenticated using ((select public.es_equipo())) with check ((select public.es_equipo()))', t);
  end loop;

  -- Prendas: todo el equipo.
  execute 'create policy "equipo agrega" on public.prendas for insert to authenticated with check ((select public.es_equipo()))';
  execute 'create policy "equipo cambia" on public.prendas for update to authenticated using ((select public.es_equipo())) with check ((select public.es_equipo()))';

  -- Días cerrados, configuración y plantillas: administración.
  execute 'create policy "administracion agrega" on public.dias_cerrados for insert to authenticated with check ((select public.tiene_rol(''administracion'')))';
  foreach t in array array['dias_cerrados', 'configuracion', 'plantillas'] loop
    execute format('create policy "administracion cambia" on public.%I for update to authenticated using ((select public.tiene_rol(''administracion''))) with check ((select public.tiene_rol(''administracion'')))', t);
  end loop;

  -- Perfiles y roles: administración.
  foreach t in array array['perfiles', 'perfil_roles'] loop
    execute format('create policy "administracion gestiona" on public.%I for all to authenticated using ((select public.tiene_rol(''administracion''))) with check ((select public.tiene_rol(''administracion'')))', t);
  end loop;
end $$;

-- Pagos y mensajes: atención, y quedan a nombre de quien inició sesión.
create policy "atencion agrega" on public.pagos for insert to authenticated
  with check ((select public.puede_atender()) and registrado_por = (select auth.uid()));
create policy "atencion cambia" on public.pagos for update to authenticated
  using ((select public.puede_atender())) with check ((select public.puede_atender()));
create policy "atencion agrega" on public.avisos for insert to authenticated
  with check ((select public.puede_atender()) and enviado_por = (select auth.uid()));
create policy "atencion cambia" on public.avisos for update to authenticated
  using ((select public.puede_atender())) with check ((select public.puede_atender()));

-- ─────────────────────────────────────────────────────────────
-- D. Índices
--    Postgres no crea índices solo para las claves foráneas. Con pocos datos casi no se nota,
--    pero son baratos y evitan que las búsquedas y los controles de fechas lean la tabla entera.
-- ─────────────────────────────────────────────────────────────

-- Claves foráneas que usan las pantallas
create index if not exists alquiler_prendas_prenda on public.alquiler_prendas (prenda_id);   -- ¿en qué alquileres está esta prenda?
create index if not exists pagos_alquiler on public.pagos (alquiler_id);                     -- saldo de cada alquiler
create index if not exists alquileres_clienta on public.alquileres (clienta_id);             -- alquileres de una clienta (Inventario › Clientas)
create index if not exists alquileres_prueba on public.alquileres (prueba_id);
create index if not exists pruebas_clienta on public.pruebas (clienta_id);
create index if not exists avisos_alquiler on public.avisos (alquiler_id);
create index if not exists avisos_prueba on public.avisos (prueba_id);
create index if not exists avisos_clienta on public.avisos (clienta_id);

-- Estado: "Hoy" separa por estado (Trastienda = reservado, Retiros = listo, Devoluciones = retirado)
-- e Inventario filtra prendas por estado.
create index if not exists alquileres_estado_retiro on public.alquileres (estado, fecha_retiro);
create index if not exists alquileres_estado_devolucion on public.alquileres (estado, fecha_devolucion);
create index if not exists prendas_estado on public.prendas (estado);

-- Pruebas de un día (en hora de Uruguay): "Hoy › Pruebas" y el recordatorio del día siguiente.
create index if not exists pruebas_dia on public.pruebas (((inicio at time zone 'America/Montevideo')::date));

-- Ya existían y alcanzan: prendas.codigo (único), clientas.celular, alquileres por fecha_retiro y fecha_devolucion.

-- ─────────────────────────────────────────────────────────────
-- E. Una prenda no puede estar en dos alquileres con fechas que se pisan (lo controla la tabla)
--    Hoy lo controla solo la función sumar_prenda (y cambiar_retiro). La tabla no puede mirar otras tablas,
--    así que cada fila de alquiler_prendas guarda su "bloqueo": del retiro a la devolución más los días de
--    tintorería. Lo calculan unos disparadores (triggers) cada vez que cambia algo que lo afecta:
--      · el alquiler (fechas o estado), la prenda (si es genérica) o la configuración (días de tintorería).
--    El bloqueo queda vacío (no bloquea) si:
--      · la prenda es un accesorio genérico (puede estar en varios alquileres a la vez), o
--      · el alquiler está cancelado o devuelto.
--    La restricción EXCLUDE rechaza dos bloqueos de la misma prenda que se pisen, venga de donde venga el dato
--    (la pantalla, el SQL Editor, una importación) y aunque dos personas guarden al mismo tiempo.
-- ─────────────────────────────────────────────────────────────

create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;

alter table public.alquiler_prendas add column if not exists bloqueo daterange;

-- Bloqueo de una prenda en un alquiler (null = no bloquea).
create or replace function public.bloqueo_de(p_alquiler uuid, p_prenda uuid)
returns daterange language sql stable set search_path = '' as $$
  select case when a.estado in ('reservado', 'listo', 'retirado') and not p.generico
              then daterange(a.fecha_retiro, a.fecha_devolucion + c.dias_tintoreria, '[]') end
  from public.alquileres a, public.prendas p, public.configuracion c
  where a.id = p_alquiler and p.id = p_prenda;
$$;

-- Al agregar una prenda a un alquiler.
create or replace function public.alquiler_prendas_bloqueo()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.bloqueo := public.bloqueo_de(new.alquiler_id, new.prenda_id);
  return new;
end $$;
drop trigger if exists bloqueo_al_agregar on public.alquiler_prendas;
create trigger bloqueo_al_agregar before insert or update of alquiler_id, prenda_id on public.alquiler_prendas
  for each row execute function public.alquiler_prendas_bloqueo();

-- Al cambiar las fechas o el estado del alquiler.
create or replace function public.alquileres_bloqueo()
returns trigger language plpgsql set search_path = '' as $$
begin
  update public.alquiler_prendas set bloqueo = public.bloqueo_de(alquiler_id, prenda_id) where alquiler_id = new.id;
  return null;
end $$;
drop trigger if exists bloqueo_al_cambiar_alquiler on public.alquileres;
create trigger bloqueo_al_cambiar_alquiler after update of fecha_retiro, fecha_devolucion, estado on public.alquileres
  for each row execute function public.alquileres_bloqueo();

-- Si una prenda pasa a ser (o deja de ser) genérica.
create or replace function public.prendas_bloqueo()
returns trigger language plpgsql set search_path = '' as $$
begin
  update public.alquiler_prendas set bloqueo = public.bloqueo_de(alquiler_id, prenda_id) where prenda_id = new.id;
  return null;
end $$;
drop trigger if exists bloqueo_al_cambiar_prenda on public.prendas;
create trigger bloqueo_al_cambiar_prenda after update of generico on public.prendas
  for each row execute function public.prendas_bloqueo();

-- Si cambian los días de tintorería: se recalcula todo (si algo choca con el valor nuevo, el cambio se rechaza).
create or replace function public.configuracion_bloqueo()
returns trigger language plpgsql set search_path = '' as $$
begin
  update public.alquiler_prendas set bloqueo = public.bloqueo_de(alquiler_id, prenda_id);
  return null;
end $$;
drop trigger if exists bloqueo_al_cambiar_tintoreria on public.configuracion;
create trigger bloqueo_al_cambiar_tintoreria after update of dias_tintoreria on public.configuracion
  for each row execute function public.configuracion_bloqueo();

-- Las filas que ya existan.
update public.alquiler_prendas set bloqueo = public.bloqueo_de(alquiler_id, prenda_id);

alter table public.alquiler_prendas drop constraint if exists prenda_sin_choque;
alter table public.alquiler_prendas add constraint prenda_sin_choque
  exclude using gist (prenda_id with =, bloqueo with &&) where (bloqueo is not null);

-- Las funciones siguen controlando antes, para dar un mensaje claro. Se corrige su control: tomaba los días de
-- tintorería solo del alquiler que ya estaba cargado, no del nuevo. Así, un alquiler que devolvía el 19
-- (tintorería hasta el 21) se aceptaba si OTRO ya retiraba el 20 y se había cargado antes.
-- Ahora las dos comparan el bloqueo completo, igual que la restricción.
create or replace function public.sumar_prenda(p_alquiler uuid, p_item jsonb)
returns boolean language plpgsql set search_path = public as $$
declare
  v_prenda uuid;
  a alquileres%rowtype;
  v_tintoreria int;
begin
  select * into a from alquileres where id = p_alquiler;
  select dias_tintoreria into v_tintoreria from configuracion;
  if p_item ? 'nueva' then
    -- Primer alquiler de la prenda: se da de alta con el número de su grifa.
    v_prenda := alta_prenda(p_item->'nueva'->>'codigo', p_item->'nueva'->>'nombre',
                            p_item->'nueva'->>'area', p_item->'nueva'->>'foto_url', 'en_trastienda',
                            coalesce((p_item->'nueva'->>'generico')::boolean, false));
  else
    v_prenda := (p_item->>'prenda_id')::uuid;
    if exists (select 1 from alquiler_prendas where alquiler_id = p_alquiler and prenda_id = v_prenda) then
      raise exception 'La prenda % ya es parte de este alquiler', (select codigo from prendas where id = v_prenda);
    end if;
    if not (select generico from prendas where id = v_prenda) and exists (
      select 1 from alquiler_prendas ap join alquileres x on x.id = ap.alquiler_id
      where ap.prenda_id = v_prenda and x.id <> p_alquiler and x.estado in ('reservado', 'listo', 'retirado')
        and daterange(x.fecha_retiro, x.fecha_devolucion + v_tintoreria, '[]')
            && daterange(a.fecha_retiro, a.fecha_devolucion + v_tintoreria, '[]')   -- 003: + tintorería también acá
    ) then
      raise exception 'La prenda % ya está alquilada en esas fechas', (select codigo from prendas where id = v_prenda);
    end if;
    if (select estado from prendas where id = v_prenda) in ('baja', 'arreglo') then
      raise exception 'La prenda % no se puede alquilar ahora', (select codigo from prendas where id = v_prenda);
    end if;
    -- 003 (10/12/2026): en tintorería se puede apartar, pero solo para retirar desde el día en que vuelve.
    if exists (select 1 from prendas where id = v_prenda and estado = 'tintoreria' and disponible_desde > a.fecha_retiro) then
      raise exception 'La prenda % está en tintorería: vuelve el %. El retiro tiene que ser desde ese día',
        (select codigo from prendas where id = v_prenda), (select to_char(disponible_desde, 'DD/MM') from prendas where id = v_prenda);
    end if;
    -- Si hoy está libre, pasa a la trastienda. Si está afuera (reservada para más adelante) o en tintorería, queda
    -- como está: vuelve a la trastienda cuando se recibe (registrar_devolucion) o cuando vuelve (volver_de_tintoreria).
    update prendas set estado = 'en_trastienda', disponible_desde = null
    where id = v_prenda and estado = 'disponible' and not generico;
  end if;
  insert into alquiler_prendas (alquiler_id, prenda_id, arreglos)
  values (p_alquiler, v_prenda, nullif(trim(p_item->>'arreglos'), ''));
  return coalesce(trim(p_item->>'arreglos'), '') <> '';
end $$;

create or replace function public.cambiar_retiro(p_alquiler uuid, p_fecha date)
returns void language plpgsql set search_path = public as $$
declare a alquileres%rowtype; v_tintoreria int; v_codigo text;
begin
  select * into a from alquileres where id = p_alquiler;
  if a.id is null or a.estado not in ('reservado', 'listo') then
    raise exception 'Solo se cambia el día de retiro antes de la entrega';
  end if;
  if p_fecha < hoy_uy() then raise exception 'El retiro no puede ser antes de hoy'; end if;
  if p_fecha > a.fecha_devolucion then raise exception 'El retiro no puede ser después de la devolución'; end if;
  if p_fecha < a.fecha_retiro then
    if a.estado = 'reservado' then raise exception 'Tiene ajustes pendientes: no se puede adelantar el retiro'; end if;
    select p.codigo into v_codigo from alquiler_prendas ap join prendas p on p.id = ap.prenda_id
    where ap.alquiler_id = p_alquiler and not p.generico and p.estado in ('alquilada', 'tintoreria') limit 1;
    if v_codigo is not null then raise exception 'La prenda % todavía no está en el local', v_codigo; end if;
    select dias_tintoreria into v_tintoreria from configuracion;
    select p.codigo into v_codigo from alquiler_prendas ap join prendas p on p.id = ap.prenda_id
      join alquiler_prendas ap2 on ap2.prenda_id = ap.prenda_id join alquileres x on x.id = ap2.alquiler_id
    where ap.alquiler_id = p_alquiler and not p.generico and x.id <> p_alquiler and x.estado in ('reservado', 'listo', 'retirado')
      and daterange(x.fecha_retiro, x.fecha_devolucion + v_tintoreria, '[]')
          && daterange(p_fecha, a.fecha_devolucion + v_tintoreria, '[]')   -- 003: + tintorería también acá
    limit 1;
    if v_codigo is not null then raise exception 'La prenda % está apartada para otro alquiler en esas fechas', v_codigo; end if;
  end if;
  update alquileres set fecha_retiro = p_fecha where id = p_alquiler;
end $$;

-- ─────────────────────────────────────────────────────────────
-- F. Tintorería (10/12/2026, propuesto por Ale)
--    Los días de tintorería se siguen usando para planificar (el bloqueo de la parte E), pero la prenda NO queda
--    disponible sola: sigue "En tintorería" hasta que María o Nazarena tocan "Volvió" (volver_de_tintoreria).
--    Si se atrasa, la pantalla dice "Debió haber vuelto el …" en rojo.
--    · Apartarla mientras está en tintorería: solo para retirar desde el día en que vuelve (ver sumar_prenda).
--    · Al volver (o al recibirla sin tintorería): si ya está apartada para otro alquiler, va a la trastienda.
--    · No se entrega un alquiler si alguna prenda no está en el local (en tintorería o con otra clienta).
--    · "Prenda lista" y "No vino a retirar" esperan a que todas las prendas estén en el local.
-- ─────────────────────────────────────────────────────────────

-- ¿La prenda está apartada para un alquiler que todavía no se entregó?
create or replace function public.prenda_apartada(p_prenda uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from public.alquiler_prendas ap join public.alquileres a on a.id = ap.alquiler_id
                 where ap.prenda_id = p_prenda and a.estado in ('reservado', 'listo'));
$$;

-- ¿Todas las prendas (no genéricas) del alquiler están en el local?
create or replace function public.prendas_en_el_local(p_alquiler uuid)
returns boolean language sql stable set search_path = '' as $$
  select not exists (select 1 from public.alquiler_prendas ap join public.prendas p on p.id = ap.prenda_id
                     where ap.alquiler_id = p_alquiler and not p.generico and p.estado in ('tintoreria', 'alquilada'));
$$;

create or replace function public.volver_de_tintoreria(p_prenda uuid)
returns void language plpgsql set search_path = public as $$
begin
  update prendas set estado = case when prenda_apartada(p_prenda) then 'en_trastienda' else 'disponible' end,
                     disponible_desde = null
  where id = p_prenda and estado = 'tintoreria';
  if not found then raise exception 'Esa prenda no está en tintorería'; end if;
end $$;

create or replace function public.registrar_devolucion(p_alquiler uuid, p_destino text)
returns void language plpgsql set search_path = public as $$
begin
  if p_destino not in ('tintoreria', 'disponible') then
    raise exception 'Destino inválido: %', p_destino;
  end if;
  update alquileres set estado = 'devuelto', devuelto_en = now() where id = p_alquiler and estado = 'retirado';
  if not found then raise exception 'Ese alquiler no está afuera'; end if;
  -- (el alquiler ya está "devuelto": prenda_apartada solo ve otros alquileres)
  update prendas set
    estado = case when p_destino = 'tintoreria' then 'tintoreria'
                  when prenda_apartada(id) then 'en_trastienda' else 'disponible' end,
    disponible_desde = case when p_destino = 'tintoreria'
                            then hoy_uy() + (select dias_tintoreria from configuracion) end
  where id in (select prenda_id from alquiler_prendas where alquiler_id = p_alquiler) and not generico;
end $$;

create or replace function public.entregar_alquiler(p_alquiler uuid, p_cobrar_saldo boolean, p_medio text default 'efectivo')
returns void language plpgsql set search_path = public as $$
declare v_saldo int; v_codigo text; v_estado text;
begin
  -- Solo se entrega lo que está pronto (09/12/2026): con ajustes pendientes sigue en la trastienda.
  if (select estado from alquileres where id = p_alquiler) = 'reservado' then
    raise exception 'Tiene ajustes pendientes: primero hay que terminarlos';
  end if;
  -- 003 (10/12/2026): y con todas las prendas en el local.
  select p.codigo, p.estado into v_codigo, v_estado from alquiler_prendas ap join prendas p on p.id = ap.prenda_id
  where ap.alquiler_id = p_alquiler and not p.generico and p.estado in ('tintoreria', 'alquilada') limit 1;
  if v_codigo is not null then
    raise exception 'La prenda % todavía no está en el local (%)', v_codigo,
      case v_estado when 'tintoreria' then 'en tintorería' else 'la tiene otra clienta' end;
  end if;
  update alquileres set estado = 'retirado', retirado_en = now()
  where id = p_alquiler and estado = 'listo';
  if not found then raise exception 'Ese alquiler no está para entregar'; end if;
  update prendas set estado = 'alquilada'
  where id in (select prenda_id from alquiler_prendas where alquiler_id = p_alquiler) and not generico;
  select saldo into v_saldo from alquileres_saldo where alquiler_id = p_alquiler;
  if p_cobrar_saldo and v_saldo > 0 then
    insert into pagos (alquiler_id, monto, tipo, medio) values (p_alquiler, v_saldo, 'saldo', p_medio);
  end if;
end $$;

-- La vista de avisos, igual que en 001, salvo que "prenda lista" y "no vino a retirar" esperan a que
-- todas las prendas estén en el local (si una sigue en tintorería, la demora es del local: no se avisa).
create or replace view public.avisos_de_hoy with (security_invoker = true) as
with dia as (select public.hoy_uy() as hoy, public.siguiente_dia_abierto(public.hoy_uy()) as proximo)
select 'recordatorio_prueba'::text as tipo, p.id as referencia, p.clienta_id,
       (p.inicio at time zone 'America/Montevideo')::date as fecha,
       to_char(p.inicio at time zone 'America/Montevideo', 'HH24:MI') as hora
from public.pruebas p, dia
where p.estado = 'agendada'
  and (p.inicio at time zone 'America/Montevideo')::date = dia.proximo
  and not exists (select 1 from public.avisos v where v.tipo = 'recordatorio_prueba' and v.referencia = p.id)
union all
select 'prenda_lista', a.id, a.clienta_id, a.fecha_retiro, null
from public.alquileres a
where a.estado = 'listo' and public.prendas_en_el_local(a.id)
  and not exists (select 1 from public.avisos v where v.tipo = 'prenda_lista' and v.referencia = a.id)
union all
select 'recordatorio_devolucion', a.id, a.clienta_id, a.fecha_devolucion, null
from public.alquileres a, dia
where a.estado = 'retirado' and a.fecha_devolucion = dia.proximo
  and not exists (select 1 from public.avisos v where v.tipo = 'recordatorio_devolucion' and v.referencia = a.id)
union all
select 'devolucion_atrasada', a.id, a.clienta_id, a.fecha_devolucion, null
from public.alquileres a, dia
where a.estado = 'retirado' and a.fecha_devolucion < dia.hoy
  and not exists (select 1 from public.avisos v
                  where v.tipo = 'devolucion_atrasada' and v.referencia = a.id and v.para_dia = dia.hoy)
union all
select 'agradecimiento', a.id, a.clienta_id, (a.devuelto_en at time zone 'America/Montevideo')::date, null
from public.alquileres a, dia
where a.estado = 'devuelto' and (a.devuelto_en at time zone 'America/Montevideo')::date = dia.hoy
  and not exists (select 1 from public.avisos v where v.tipo = 'agradecimiento' and v.referencia = a.id)
union all
select 'retiro_atrasado', a.id, a.clienta_id, a.fecha_retiro, null
from public.alquileres a, dia
where a.estado = 'listo' and a.fecha_retiro < dia.hoy and public.prendas_en_el_local(a.id)
  and not exists (select 1 from public.avisos v
                  where v.tipo = 'retiro_atrasado' and v.referencia = a.id and v.para_dia = dia.hoy);

-- ─────────────────────────────────────────────────────────────
-- G. Mostrar en la web de clientes (10/12/2026)
--    La casilla "Mostrar en la web de clientes" (Inventario) guarda prendas.publicacion = 'publicada'
--    (sin marcar: 'sin_publicar'; 'propuesta_lista' queda para el asistente de fotos de la etapa 8).
--    Solo con foto: el catálogo de la web la muestra en un carrusel.
-- ─────────────────────────────────────────────────────────────
alter table public.prendas drop constraint if exists prendas_web_con_foto;
alter table public.prendas add constraint prendas_web_con_foto check (publicacion <> 'publicada' or foto_url is not null);

-- Las funciones nuevas de esta revisión: solo para el equipo con sesión.
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;

commit;
