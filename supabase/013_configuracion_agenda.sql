-- ═════════════════════════════════════════════════════════════════════════════
-- 013 · Configuración de la agenda desde el back-office (28/12/2026)
--
-- Primera etapa de la reserva propia, sin Cal.com (decidido el 28/12/2026; ver CLAUDE.md).
-- Lo que María y Nazarena carguen en la pantalla "Configuración" lo usan el back-office (Hoy, Agenda, Anotar)
-- y, en la etapa 2, la página de reserva de la web.
--
--   A. Horario por día de la semana (configuracion.horario_semana). Un día sin horario = cerrado.
--      configuracion.dias_abiertos (que usa siguiente_dia_abierto para los avisos) se calcula solo.
--   B. Reglas de la reserva por web: hasta 3 semanas, hasta el día anterior, hasta 4 personas,
--      aviso de la prenda que puede volver dañada para reservas a más de 15 días.
--   C. Horarios bloqueados: cerrar unas horas de un día sin cerrar el día entero.
--   D. Funciones para la pantalla: guardar_configuracion, agregar/quitar día cerrado, agregar/quitar bloqueo.
--      Solo administración (las reglas de acceso de 003 ya lo exigen; acá además se avisa con un texto claro).
--
-- Se puede correr más de una vez. Necesita 001, 003 y 008.
-- ═════════════════════════════════════════════════════════════════════════════
begin;

-- ─────────────────────────────────────────────────────────────
-- A. Horario por día de la semana
--    {"1": [{"desde":"10:00","hasta":"12:00"}, {"desde":"16:00","hasta":"19:30"}], ..., "0": []}
--    Claves "0" (domingo) a "6" (sábado), como getDay() de JavaScript.
-- ─────────────────────────────────────────────────────────────
create or replace function public.horario_semana_valido(h jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare k text; f jsonb; d time; a time; ant time;
begin
  if h is null or jsonb_typeof(h) <> 'object' then return false; end if;
  for k in select jsonb_object_keys(h) loop
    if k !~ '^[0-6]$' or jsonb_typeof(h -> k) <> 'array' or jsonb_array_length(h -> k) > 4 then return false; end if;
    ant := null;
    for f in select * from jsonb_array_elements(h -> k) loop
      if (f ->> 'desde') !~ '^\d{2}:\d{2}$' or (f ->> 'hasta') !~ '^\d{2}:\d{2}$' then return false; end if;
      d := (f ->> 'desde')::time; a := (f ->> 'hasta')::time;
      if d >= a or (ant is not null and d < ant) then return false; end if;  -- en orden y sin pisarse
      ant := a;
    end loop;
  end loop;
  return true;
exception when others then return false;
end $$;

alter table public.configuracion add column if not exists horario_semana jsonb;
-- La primera vez se arma con lo que ya había (el mismo horario todos los días abiertos).
update public.configuracion c
set horario_semana = (
  select jsonb_object_agg(d::text, case when d = any (c.dias_abiertos) then c.horario else '[]'::jsonb end)
  from generate_series(0, 6) d)
where horario_semana is null;
alter table public.configuracion alter column horario_semana set not null;
alter table public.configuracion drop constraint if exists configuracion_horario_semana_check;
alter table public.configuracion add constraint configuracion_horario_semana_check check (public.horario_semana_valido(horario_semana));
comment on column public.configuracion.horario_semana is
  'Horario de atención de cada día de la semana: claves "0" (domingo) a "6" (sábado), cada una con sus franjas [{"desde","hasta"}]. Sin franjas = cerrado. Lo usan las pruebas (turnos) del back-office y de la web. Reemplaza a "horario" (013).';
comment on column public.configuracion.horario is 'Reemplazado por horario_semana (013). Se mantiene igual al primer día abierto, por compatibilidad.';
comment on column public.configuracion.dias_abiertos is 'Se calcula solo desde horario_semana (013): los días con alguna franja.';

-- dias_abiertos y horario se calculan solos (los usan siguiente_dia_abierto y los avisos).
create or replace function public.configuracion_sincronizar()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.dias_abiertos := coalesce((select array_agg(k::int order by k::int) from jsonb_object_keys(new.horario_semana) k
                                 where jsonb_array_length(new.horario_semana -> k) > 0), '{}');
  new.horario := coalesce((select new.horario_semana -> (k::text) from unnest(new.dias_abiertos) k limit 1), '[]'::jsonb);
  return new;
end $$;
revoke execute on function public.configuracion_sincronizar() from public, anon, authenticated;
drop trigger if exists sincronizar_dias on public.configuracion;
create trigger sincronizar_dias before insert or update on public.configuracion
  for each row execute function public.configuracion_sincronizar();

-- ─────────────────────────────────────────────────────────────
-- B. Reglas de la reserva por web
-- ─────────────────────────────────────────────────────────────
alter table public.configuracion add column if not exists reserva_dias_max int not null default 21;
alter table public.configuracion add column if not exists reserva_dias_min int not null default 1;
alter table public.configuracion add column if not exists reserva_personas_max int not null default 4;
alter table public.configuracion add column if not exists reserva_aviso_dias int not null default 15;
alter table public.configuracion drop constraint if exists configuracion_reserva_check;
alter table public.configuracion add constraint configuracion_reserva_check check (
  reserva_dias_max between 1 and 90 and reserva_dias_min between 0 and 14 and reserva_dias_min <= reserva_dias_max
  and reserva_personas_max between 1 and 8 and reserva_aviso_dias between 0 and 90);
comment on column public.configuracion.reserva_dias_max is 'Reserva por web: hasta cuántos días adelante (21 = 3 semanas).';
comment on column public.configuracion.reserva_dias_min is 'Reserva por web: desde cuántos días adelante (1 = hasta el día anterior; 0 = también el mismo día).';
comment on column public.configuracion.reserva_personas_max is 'Reserva por web: cuántas personas en total como máximo (con más, se pide escribir por WhatsApp).';
comment on column public.configuracion.reserva_aviso_dias is 'Reserva por web: a partir de cuántos días adelante se muestra el aviso de la prenda que puede volver dañada.';

-- ─────────────────────────────────────────────────────────────
-- C. Horarios bloqueados
-- ─────────────────────────────────────────────────────────────
create table if not exists public.horarios_bloqueados (
  id     uuid primary key default gen_random_uuid(),
  fecha  date not null,
  desde  time not null,
  hasta  time not null,
  motivo text not null default '' check (char_length(motivo) <= 80),
  check (desde < hasta)
);
create index if not exists horarios_bloqueados_fecha on public.horarios_bloqueados (fecha);
comment on table public.horarios_bloqueados is
  'Horas de un día en que no se toman pruebas (sin cerrar el día entero). Un turno queda bloqueado si se pisa con alguna (013).';

-- Auditoría (igual que 008).
alter table public.horarios_bloqueados add column if not exists creado_en timestamptz not null default now();
alter table public.horarios_bloqueados add column if not exists creado_por uuid references public.perfiles (id) on delete set null;
alter table public.horarios_bloqueados add column if not exists modificado_por uuid references public.perfiles (id) on delete set null;
alter table public.horarios_bloqueados add column if not exists modificado_en timestamptz;
drop trigger if exists auditoria on public.horarios_bloqueados;
create trigger auditoria before insert or update on public.horarios_bloqueados for each row execute function public.auditoria();

-- Reglas de acceso: lee el equipo; agrega, cambia y borra administración (como dias_cerrados).
alter table public.horarios_bloqueados enable row level security;
drop policy if exists "equipo lee" on public.horarios_bloqueados;
drop policy if exists "administracion agrega" on public.horarios_bloqueados;
drop policy if exists "administracion cambia" on public.horarios_bloqueados;
drop policy if exists "administracion borra" on public.horarios_bloqueados;
create policy "equipo lee" on public.horarios_bloqueados for select to authenticated using ((select public.es_equipo()));
create policy "administracion agrega" on public.horarios_bloqueados for insert to authenticated
  with check ((select public.tiene_rol('administracion')));
create policy "administracion cambia" on public.horarios_bloqueados for update to authenticated
  using ((select public.tiene_rol('administracion'))) with check ((select public.tiene_rol('administracion')));
create policy "administracion borra" on public.horarios_bloqueados for delete to authenticated
  using ((select public.tiene_rol('administracion')));
revoke all on public.horarios_bloqueados from anon, public;
grant select, insert, update, delete on public.horarios_bloqueados to authenticated;
grant select, insert, update, delete on public.horarios_bloqueados to service_role;

-- ─────────────────────────────────────────────────────────────
-- D. Funciones para la pantalla "Configuración"
--    Con los permisos de quien las usa (security invoker): las reglas de acceso se aplican igual.
-- ─────────────────────────────────────────────────────────────
create or replace function public.solo_administracion()
returns void language plpgsql stable set search_path = public as $$
begin
  if not tiene_rol('administracion') then
    raise exception 'Solo administración puede cambiar la configuración.';
  end if;
end $$;

-- p: {"horario_semana": {...}, "probadores": 2, "duracion_prueba_min": 30,
--     "reserva_dias_max": 21, "reserva_dias_min": 1, "reserva_personas_max": 4, "reserva_aviso_dias": 15}
create or replace function public.guardar_configuracion(p jsonb)
returns void language plpgsql set search_path = public as $$
begin
  perform solo_administracion();
  if not horario_semana_valido(p -> 'horario_semana') then
    raise exception 'Revisá el horario: cada franja tiene que empezar antes de terminar, y las de un mismo día no se pueden pisar.';
  end if;
  update configuracion set
    horario_semana       = p -> 'horario_semana',
    probadores           = (p ->> 'probadores')::int,
    duracion_prueba_min  = (p ->> 'duracion_prueba_min')::int,
    reserva_dias_max     = (p ->> 'reserva_dias_max')::int,
    reserva_dias_min     = (p ->> 'reserva_dias_min')::int,
    reserva_personas_max = (p ->> 'reserva_personas_max')::int,
    reserva_aviso_dias   = (p ->> 'reserva_aviso_dias')::int
  -- Supabase rechaza un update sin where ("UPDATE requires a WHERE clause", corregido el 28/12/2026).
  -- La tabla tiene una sola fila y su id es siempre true: "where id" elige esa fila.
  where id;
exception
  when check_violation then raise exception 'Revisá los números: algún valor está fuera de lo permitido.';
  when invalid_text_representation then raise exception 'Revisá los números: hay un valor que no es un número.';
end $$;

create or replace function public.agregar_dia_cerrado(p_fecha date, p_motivo text)
returns void language plpgsql set search_path = public as $$
begin
  perform solo_administracion();
  if p_fecha < hoy_uy() then raise exception 'Esa fecha ya pasó.'; end if;
  if nullif(trim(p_motivo), '') is null then raise exception 'Escribí el motivo (por ejemplo, Feriado o Inventario).'; end if;
  insert into dias_cerrados (fecha, motivo) values (p_fecha, left(trim(p_motivo), 80))
  on conflict (fecha) do update set motivo = excluded.motivo;
end $$;

create or replace function public.quitar_dia_cerrado(p_fecha date)
returns void language plpgsql set search_path = public as $$
begin
  perform solo_administracion();
  delete from dias_cerrados where fecha = p_fecha;
end $$;

create or replace function public.agregar_bloqueo(p_fecha date, p_desde time, p_hasta time, p_motivo text default '')
returns uuid language plpgsql set search_path = public as $$
declare v uuid;
begin
  perform solo_administracion();
  if p_fecha < hoy_uy() then raise exception 'Esa fecha ya pasó.'; end if;
  if p_desde is null or p_hasta is null or p_desde >= p_hasta then raise exception 'La hora de inicio tiene que ser antes que la de fin.'; end if;
  insert into horarios_bloqueados (fecha, desde, hasta, motivo)
  values (p_fecha, p_desde, p_hasta, left(coalesce(trim(p_motivo), ''), 80)) returning id into v;
  return v;
end $$;

create or replace function public.quitar_bloqueo(p_id uuid)
returns void language plpgsql set search_path = public as $$
begin
  perform solo_administracion();
  delete from horarios_bloqueados where id = p_id;
end $$;

-- Permisos: solo el equipo con sesión (adentro se exige administración).
revoke execute on function public.horario_semana_valido(jsonb), public.solo_administracion(), public.guardar_configuracion(jsonb),
  public.agregar_dia_cerrado(date, text), public.quitar_dia_cerrado(date),
  public.agregar_bloqueo(date, time, time, text), public.quitar_bloqueo(uuid) from public, anon;
grant execute on function public.horario_semana_valido(jsonb), public.solo_administracion(), public.guardar_configuracion(jsonb),
  public.agregar_dia_cerrado(date, text), public.quitar_dia_cerrado(date),
  public.agregar_bloqueo(date, time, time, text), public.quitar_bloqueo(uuid) to authenticated;

commit;

-- Control: el horario de cada día, los días abiertos calculados y las reglas de la web.
select horario_semana, dias_abiertos, probadores, duracion_prueba_min,
       reserva_dias_max, reserva_dias_min, reserva_personas_max, reserva_aviso_dias,
       to_regclass('public.horarios_bloqueados') as tabla_bloqueos
from public.configuracion;
