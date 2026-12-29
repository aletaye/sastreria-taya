-- ═════════════════════════════════════════════════════════════════════════════
-- 014 · Reserva de pruebas desde la web, sin Cal.com (28/12/2026, etapa 2)
--
-- La página reservar.html pregunta cuántas personas vienen, muestra los horarios donde entra todo el grupo y
-- manda la reserva. La reserva pasa por la Edge Function "reservar" (que primero controla que no sea un robot,
-- con Cloudflare Turnstile) y esa función llama a reservar_web con la clave del servidor.
--
--   A. pruebas: origen 'web', grupo (une los lugares de una misma reserva), acompanante (nombre de quien
--      acompaña; vacío = la persona que reservó) y consentimiento_en.
--   B. turnos_libres(fecha) y encajes(fecha, personas): los turnos de un día según "Configuración" (013),
--      cuántos lugares quedan, y dónde entra un grupo (1 o 2 personas en un turno; 3 o 4 en turnos seguidos).
--   C. disponibilidad(personas): lo ÚNICO que puede usar la web sin sesión. Devuelve las reglas y los horarios
--      donde entra el grupo, nunca nombres ni cantidades de otras personas.
--   D. reservar_web(p): solo el servidor (service_role). Revisa todo de nuevo, con un candado para que dos
--      reservas a la vez no ganen el mismo lugar, y guarda una fila de "pruebas" por persona.
--   E. avisos_de_hoy: la confirmación también para las reservas de la web, y un solo mensaje por grupo
--      (confirmación y recordatorio van a quien reservó, no uno por acompañante).
--
-- Se puede correr más de una vez. Necesita 005 y 013.
-- ═════════════════════════════════════════════════════════════════════════════
begin;

-- ─────────────────────────────────────────────────────────────
-- A. Columnas nuevas en pruebas
-- ─────────────────────────────────────────────────────────────
alter table public.pruebas drop constraint if exists pruebas_origen_check;
alter table public.pruebas add constraint pruebas_origen_check check (origen in ('cal_com', 'local', 'telefono', 'web'));
alter table public.pruebas add column if not exists grupo uuid;
alter table public.pruebas add column if not exists acompanante text;
alter table public.pruebas add column if not exists consentimiento_en timestamptz;
alter table public.pruebas drop constraint if exists pruebas_acompanante_check;
alter table public.pruebas add constraint pruebas_acompanante_check check (acompanante is null or char_length(acompanante) between 1 and 60);
create index if not exists pruebas_grupo on public.pruebas (grupo) where grupo is not null;
create index if not exists pruebas_inicio on public.pruebas (inicio);
comment on column public.pruebas.grupo is 'Reserva de varias personas (web, 014): las filas con el mismo grupo vienen juntas. Vacío = reserva de una sola persona.';
comment on column public.pruebas.acompanante is 'Nombre de quien acompaña a la clienta (web, 014). La fila es a nombre de clienta_id (quien reservó). Vacío = la propia clienta.';
comment on column public.pruebas.consentimiento_en is 'Cuándo aceptó en la web que se usen sus datos para la prueba y los avisos (Ley 18.331). Solo en la fila de quien reservó.';

-- ─────────────────────────────────────────────────────────────
-- B. Turnos de un día y dónde entra un grupo
--    Un turno queda sin lugares si es un día cerrado, si se pisa con un horario bloqueado o si ya está lleno.
--    Las pruebas se cuentan por la hora de inicio dentro del turno (también las que no caen justo en la grilla).
-- ─────────────────────────────────────────────────────────────
create or replace function public.turnos_libres(p_fecha date)
returns table (inicio timestamptz, franja int, libres int)
language sql stable set search_path = '' as $$
  with c as (
    select horario_semana, probadores, make_interval(mins => duracion_prueba_min) as dur from public.configuracion where id
  ), f as (
    select e.n::int as franja, (e.v ->> 'desde')::time as desde, (e.v ->> 'hasta')::time as hasta
    from c, jsonb_array_elements(c.horario_semana -> (extract(dow from p_fecha)::int)::text) with ordinality as e(v, n)
    where not exists (select 1 from public.dias_cerrados d where d.fecha = p_fecha)
  ), t as (
    select f.franja, s as local_ini, s + c.dur as local_fin
    from f, c, generate_series(p_fecha + f.desde, p_fecha + f.hasta - c.dur, c.dur) as s
  )
  select (t.local_ini at time zone 'America/Montevideo'), t.franja,
    case when exists (select 1 from public.horarios_bloqueados b
                      where b.fecha = p_fecha and b.desde < t.local_fin::time and b.hasta > t.local_ini::time) then 0
         else greatest(0, (select probadores from c) - (
           select count(*) from public.pruebas p
           where p.estado <> 'cancelada'
             and p.inicio >= (t.local_ini at time zone 'America/Montevideo')
             and p.inicio <  (t.local_fin at time zone 'America/Montevideo')))::int
    end
  from t
  order by t.local_ini;
$$;

-- Dónde entra un grupo de p_personas: tantos turnos seguidos (de la misma franja) como hagan falta con los
-- probadores de "Configuración" (con 2: 1 o 2 personas en un turno, 3 o 4 en dos). Cada turno recibe todas las
-- personas que entren, en orden; "reparto" dice cuántas van en cada turno ({2,1} = 2 en el primero, 1 en el segundo).
create or replace function public.encajes(p_fecha date, p_personas int)
returns table (inicio timestamptz, reparto int[])
language plpgsql stable set search_path = '' as $$
declare
  ini timestamptz[]; fr int[]; lib int[];
  v_prob int; v_k int; n int;
  i int; j int; quedan int; rep int[]; ok boolean;
begin
  select probadores into v_prob from public.configuracion where id;
  v_k := ceil(p_personas::numeric / v_prob)::int;
  select array_agg(x.inicio order by x.inicio), array_agg(x.franja order by x.inicio), array_agg(x.libres order by x.inicio)
    into ini, fr, lib from public.turnos_libres(p_fecha) x;
  n := coalesce(array_length(ini, 1), 0);
  for i in 1 .. n - v_k + 1 loop
    quedan := p_personas; rep := '{}'; ok := true;
    for j in i .. i + v_k - 1 loop
      if fr[j] <> fr[i] or lib[j] < 1 then ok := false; exit; end if;
      rep := rep || least(lib[j], quedan);
      quedan := quedan - least(lib[j], quedan);
    end loop;
    if ok and quedan = 0 then
      inicio := ini[i]; reparto := rep;
      return next;
    end if;
  end loop;
end $$;

-- ─────────────────────────────────────────────────────────────
-- C. Lo que ve la web: reglas y horarios donde entra el grupo
--    security definer: la web no puede leer pruebas; esta función las cuenta y devuelve solo horas.
-- ─────────────────────────────────────────────────────────────
create or replace function public.disponibilidad(p_personas int default 1)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  c record;
  v_hoy date := public.hoy_uy();
  d date;
  dias jsonb := '[]';
  horas jsonb;
  abierto boolean;
begin
  select * into c from public.configuracion where id;
  if p_personas is null or p_personas < 1 or p_personas > c.reserva_personas_max then
    raise exception 'Por la web se reservan hasta % personas. Para más, escribinos.', c.reserva_personas_max;
  end if;
  for d in select generate_series(v_hoy + c.reserva_dias_min, v_hoy + c.reserva_dias_max, interval '1 day')::date loop
    abierto := jsonb_array_length(c.horario_semana -> (extract(dow from d)::int)::text) > 0
               and not exists (select 1 from public.dias_cerrados x where x.fecha = d);
    select coalesce(jsonb_agg(to_char(e.inicio at time zone 'America/Montevideo', 'HH24:MI') order by e.inicio), '[]')
      into horas
      from public.encajes(d, p_personas) e
      where abierto and e.inicio > now() + interval '30 minutes';
    dias := dias || jsonb_build_object('fecha', d, 'abierto', abierto, 'horas', horas);
  end loop;
  return jsonb_build_object(
    'reglas', jsonb_build_object('dias_max', c.reserva_dias_max, 'dias_min', c.reserva_dias_min,
      'personas_max', c.reserva_personas_max, 'aviso_dias', c.reserva_aviso_dias,
      'duracion', c.duracion_prueba_min, 'probadores', c.probadores),
    'hoy', v_hoy,
    'dias', dias);
end $$;

-- ─────────────────────────────────────────────────────────────
-- D. Guardar la reserva (solo el servidor, desde la Edge Function "reservar")
--    p: {"nombre","apellido","celular","acompanantes":["Sofía","Tomás"],"fecha":"2027-01-04","hora":"16:00",
--        "notas","consiente":true}
-- ─────────────────────────────────────────────────────────────
create or replace function public.reservar_web(p jsonb)
returns jsonb language plpgsql set search_path = public as $$
declare
  c record;
  v_hoy date := hoy_uy();
  v_nombre text := nullif(trim(p ->> 'nombre'), '');
  v_apellido text := nullif(trim(p ->> 'apellido'), '');
  v_celular text := normalizar_celular(p ->> 'celular');
  v_notas text := left(nullif(trim(p ->> 'notas'), ''), 300);
  v_fecha date;
  v_hora time;
  v_inicio timestamptz;
  v_acomp text[];
  v_personas int;
  v_rep int[];
  v_clienta uuid;
  v_grupo uuid;
  v_otra timestamptz;
  v_dur interval;
  quien text[];
  k int := 1;
  i int; j int;
  v_turno timestamptz;
begin
  select * into c from configuracion where id;
  v_dur := make_interval(mins => c.duracion_prueba_min);

  -- Datos de quien reserva
  if v_nombre is null or char_length(v_nombre) > 60 then raise exception 'Escribí tu nombre.'; end if;
  if v_apellido is null or char_length(v_apellido) > 60 then raise exception 'Escribí tu apellido.'; end if;
  if v_celular is null then raise exception 'Revisá el celular: tiene que ser como 099 123 456.'; end if;
  if coalesce((p ->> 'consiente')::boolean, false) is not true then
    raise exception 'Para reservar tenés que aceptar que usemos tus datos para la prueba y los avisos.';
  end if;

  -- Acompañantes: solo los nombres
  select coalesce(array_agg(trim(x)), '{}') into v_acomp
    from jsonb_array_elements_text(coalesce(p -> 'acompanantes', '[]')) x where trim(x) <> '';
  if exists (select 1 from unnest(v_acomp) a where char_length(a) > 60) then raise exception 'Revisá los nombres de quienes te acompañan.'; end if;
  v_personas := 1 + coalesce(array_length(v_acomp, 1), 0);
  if jsonb_array_length(coalesce(p -> 'acompanantes', '[]')) <> v_personas - 1 then
    raise exception 'Escribí el nombre de cada persona que te acompaña.';
  end if;
  if v_personas > c.reserva_personas_max then
    raise exception 'Por la web se reservan hasta % personas. Para más, escribinos.', c.reserva_personas_max;
  end if;

  -- Día y hora
  begin
    v_fecha := (p ->> 'fecha')::date;
    v_hora := (p ->> 'hora')::time;
  exception when others then raise exception 'Elegí el día y el horario.';
  end;
  if v_fecha is null or v_hora is null then raise exception 'Elegí el día y el horario.'; end if;
  if v_fecha < v_hoy + c.reserva_dias_min or v_fecha > v_hoy + c.reserva_dias_max then
    raise exception 'Ese día no se puede reservar por la web. Elegí otro, por favor.';
  end if;
  if jsonb_array_length(c.horario_semana -> (extract(dow from v_fecha)::int)::text) = 0
     or exists (select 1 from dias_cerrados where fecha = v_fecha) then
    raise exception 'Ese día el local está cerrado. Elegí otro, por favor.';
  end if;
  v_inicio := (v_fecha + v_hora) at time zone 'America/Montevideo';
  if v_inicio <= now() + interval '30 minutes' then raise exception 'Ese horario ya pasó. Elegí otro, por favor.'; end if;

  -- Candado: las reservas de la web se guardan de a una, así dos personas no ganan el mismo lugar.
  perform pg_advisory_xact_lock(hashtext('taya:reserva_web'));

  -- Freno contra abusos (además del control de robots): muchas reservas en una hora.
  if (select count(*) from pruebas where origen = 'web' and acompanante is null and creado_en > now() - interval '1 hour') >= 20 then
    raise exception 'Hay muchas reservas en este momento. Probá de nuevo en un rato, o escribinos.';
  end if;

  -- Una reserva por celular: si ya tiene una de la web por venir, que la cambie por WhatsApp.
  select p2.inicio into v_otra
    from pruebas p2 join clientas cl on cl.id = p2.clienta_id
    where cl.celular = v_celular and p2.origen = 'web' and p2.estado = 'agendada' and p2.acompanante is null and p2.inicio > now()
    order by p2.inicio limit 1;
  if v_otra is not null then
    raise exception 'Ya tenés una prueba reservada para el % a las %. Si querés cambiarla, escribinos.',
      to_char(v_otra at time zone 'America/Montevideo', 'DD/MM'), to_char(v_otra at time zone 'America/Montevideo', 'HH24:MI');
  end if;

  -- ¿Sigue entrando el grupo en ese horario?
  select e.reparto into v_rep from encajes(v_fecha, v_personas) e where e.inicio = v_inicio;
  if v_rep is null then
    raise exception 'Ese horario se acaba de ocupar. Elegí otro, por favor.';
  end if;

  -- La clienta: por el celular; si no existe, se crea (sus datos no se cambian si ya existe).
  select id into v_clienta from clientas where celular = v_celular order by creado_en limit 1;
  if v_clienta is null then
    insert into clientas (nombre, apellido, celular) values (v_nombre, v_apellido, v_celular) returning id into v_clienta;
  end if;

  -- Una fila por persona: primero quien reservó, después cada acompañante, llenando los turnos en orden.
  v_grupo := case when v_personas > 1 then gen_random_uuid() end;
  quien := array[null::text] || v_acomp;
  for i in 1 .. array_length(v_rep, 1) loop
    v_turno := v_inicio + v_dur * (i - 1);
    for j in 1 .. v_rep[i] loop
      insert into pruebas (clienta_id, inicio, origen, estado, notas, grupo, acompanante, consentimiento_en)
      values (v_clienta, v_turno, 'web', 'agendada', case when k = 1 then v_notas end, v_grupo, quien[k],
              case when k = 1 then now() end);
      k := k + 1;
    end loop;
  end loop;

  return jsonb_build_object('fecha', v_fecha, 'hora', to_char(v_hora, 'HH24:MI'),
    'hasta', to_char(v_hora + v_dur * array_length(v_rep, 1), 'HH24:MI'), 'personas', v_personas);
end $$;

-- ─────────────────────────────────────────────────────────────
-- E. Mensajes de "Hoy": igual que en 005, con dos cambios
--    · recordatorio_prueba: uno por reserva (no a cada acompañante: el celular es el de quien reservó).
--    · confirmacion_prueba: también las reservas de la web (con o sin correo), una por reserva.
-- ─────────────────────────────────────────────────────────────
create or replace view public.avisos_de_hoy with (security_invoker = true) as
with dia as (select public.hoy_uy() as hoy, public.siguiente_dia_abierto(public.hoy_uy()) as proximo)
select 'recordatorio_prueba'::text as tipo, p.id as referencia, p.clienta_id,
       (p.inicio at time zone 'America/Montevideo')::date as fecha,
       to_char(p.inicio at time zone 'America/Montevideo', 'HH24:MI') as hora
from public.pruebas p, dia
where p.estado = 'agendada' and p.acompanante is null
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
                  where v.tipo = 'retiro_atrasado' and v.referencia = a.id and v.para_dia = dia.hoy)
union all
select 'confirmacion_prueba', p.id, p.clienta_id,
       (p.inicio at time zone 'America/Montevideo')::date,
       to_char(p.inicio at time zone 'America/Montevideo', 'HH24:MI')
from public.pruebas p join public.clientas c on c.id = p.clienta_id, dia
where p.estado = 'agendada' and p.acompanante is null
  and ((p.origen = 'cal_com' and c.correo is null) or p.origen = 'web')
  and p.inicio > now()
  and (p.inicio at time zone 'America/Montevideo')::date <> dia.proximo
  and not exists (select 1 from public.avisos v
                  where v.tipo = 'confirmacion_prueba' and v.referencia = p.id
                    and v.enviado_en >= coalesce(p.cal_evento_en, p.creado_en));

-- ─────────────────────────────────────────────────────────────
-- Permisos
--   disponibilidad: la web sin sesión (anon) y el equipo.
--   reservar_web: solo el servidor (la Edge Function, con la clave secreta). Nunca anon: así nadie se saltea
--   el control de robots llamando directo a la base.
--   turnos_libres y encajes: el equipo (anon las usa solo a través de disponibilidad).
-- ─────────────────────────────────────────────────────────────
revoke execute on function public.turnos_libres(date), public.encajes(date, int), public.disponibilidad(int),
  public.reservar_web(jsonb) from public, anon, authenticated;
grant execute on function public.turnos_libres(date), public.encajes(date, int) to authenticated, service_role;
grant execute on function public.disponibilidad(int) to anon, authenticated, service_role;
grant execute on function public.reservar_web(jsonb) to service_role;

commit;

-- Control: las reglas y los primeros días con horarios para 1 persona y para 3.
select disponibilidad(1) -> 'reglas' as reglas,
       jsonb_path_query_first(disponibilidad(1), '$.dias[*] ? (@.abierto == true)') as primer_dia_1_persona,
       jsonb_path_query_first(disponibilidad(3), '$.dias[*] ? (@.abierto == true)') as primer_dia_3_personas;
