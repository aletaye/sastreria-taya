-- Sastrería Taya — 015: la demostración ya no borra los datos reales (28/12/2026)
--
-- Hasta ahora "Cargar demostración para hoy" (cargar_demo → borrar_datos_demo, del 006) borraba TODAS las clientas,
-- prendas, pruebas, alquileres, pagos y mensajes. Ya hay datos reales (prendas catalogadas, reservas por la web),
-- así que desde este script:
--   A. Columna es_demo (true = dato de demostración) en clientas, prendas, pruebas, alquileres, pagos y avisos.
--      Lo que crean la pantalla, la reserva web o Cal.com queda en false. La pantalla no la puede cambiar.
--      Lo que se crea sobre una clienta de demostración (una prueba anotada, un alquiler, un pago, un mensaje)
--      también es de demostración: se borra con ella.
--   B. Marcar, una sola vez, la demostración que ya está cargada (la última carga de cargar_demo).
--   C. borrar_datos_demo borra solo lo marcado y lo que depende de eso; nunca lo real.
--      cargar_demo marca todo lo que carga; si el código de una prenda de la demostración ya lo tiene una prenda
--      real (o fue de una prenda real), la demostración usa otro código y la real no se toca.
--
-- Se ejecuta una vez en Supabase → SQL Editor (se puede correr más de una vez sin problema). Necesita el 006 y el 009.
-- Guía: docs/guia-supabase.md, sección 18.

begin;

-- ─────────────────────────────────────────────────────────────
-- A. Columna es_demo
-- ─────────────────────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['clientas', 'prendas', 'pruebas', 'alquileres', 'pagos', 'avisos'] loop
    execute format('alter table public.%I add column if not exists es_demo boolean not null default false', t);
    execute format('comment on column public.%I.es_demo is %L', t,
      'true = dato de demostración (cargar_demo): "Cargar demostración para hoy" lo borra. Lo real queda en false.');
  end loop;
end $$;

-- Quién decide es_demo: la pantalla (equipo con sesión) nunca. Al crear, queda en false, salvo que dependa de algo
-- de demostración (prueba, alquiler o mensaje de una clienta de demostración; pago de un alquiler de demostración).
-- Al modificar, no cambia. Solo cargar_demo y el SQL Editor la ponen en true.
create or replace function public.marcar_demo()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_pantalla boolean := current_user in ('anon', 'authenticated');
  v_hereda boolean := false;
begin
  if tg_op = 'UPDATE' then
    if v_pantalla then new.es_demo := old.es_demo; end if;
    return new;
  end if;
  if v_pantalla then new.es_demo := false; end if;
  if not new.es_demo then
    if tg_table_name in ('pruebas', 'alquileres', 'avisos') then
      select c.es_demo into v_hereda from public.clientas c where c.id = new.clienta_id;
    elsif tg_table_name = 'pagos' then
      select a.es_demo into v_hereda from public.alquileres a where a.id = new.alquiler_id;
    end if;
    new.es_demo := coalesce(v_hereda, false);
  end if;
  return new;
end $$;
revoke execute on function public.marcar_demo() from public, anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- B. Marcar la demostración que ya está cargada (solo si todavía no hay nada marcado)
--    cargar_demo carga todo en una sola operación, así que sus filas tienen la misma hora de creación. Esa hora
--    se toma de las clientas de demostración (celulares 099 000 101 a 099 000 114, datos-prueba.js). Lo que se creó
--    en otro momento (prendas catalogadas, reservas, clientas reales) tiene otra hora y queda como real.
--    Los triggers de auditoría se apagan mientras tanto, para que marcar no cuente como "modificó".
-- ─────────────────────────────────────────────────────────────
do $$
declare t text; v_lote timestamptz[];
begin
  if exists (select 1 from public.clientas where es_demo) or exists (select 1 from public.prendas where es_demo)
     or exists (select 1 from public.pruebas where es_demo) or exists (select 1 from public.alquileres where es_demo) then
    return;   -- ya se marcó antes: no se vuelve a adivinar
  end if;
  foreach t in array array['clientas', 'prendas', 'pruebas', 'alquileres', 'pagos'] loop
    execute format('alter table public.%I disable trigger auditoria', t);
  end loop;

  select coalesce(array_agg(distinct creado_en), '{}') into v_lote
    from public.clientas where celular ~ '0?990001(0[1-9]|1[0-4])$';

  update public.clientas set es_demo = true where creado_en = any (v_lote);
  update public.prendas set es_demo = true where alta_en = any (v_lote) or creado_en = any (v_lote);
  update public.pruebas set es_demo = true
   where creado_en = any (v_lote) or clienta_id in (select id from public.clientas where es_demo);
  update public.alquileres set es_demo = true
   where creado_en = any (v_lote) or clienta_id in (select id from public.clientas where es_demo);
  update public.pagos set es_demo = true where alquiler_id in (select id from public.alquileres where es_demo);
  update public.avisos set es_demo = true
   where clienta_id in (select id from public.clientas where es_demo)
      or prueba_id in (select id from public.pruebas where es_demo)
      or alquiler_id in (select id from public.alquileres where es_demo);

  foreach t in array array['clientas', 'prendas', 'pruebas', 'alquileres', 'pagos'] loop
    execute format('alter table public.%I enable trigger auditoria', t);
  end loop;
end $$;

-- El trigger va después de marcar (en el SQL Editor no cambiaría nada, pero así queda claro el orden).
do $$
declare t text;
begin
  foreach t in array array['clientas', 'prendas', 'pruebas', 'alquileres', 'pagos', 'avisos'] loop
    execute format('drop trigger if exists marcar_demo on public.%I', t);
    execute format('create trigger marcar_demo before insert or update on public.%I for each row execute function public.marcar_demo()', t);
  end loop;
end $$;

-- ─────────────────────────────────────────────────────────────
-- C. Borrar y cargar la demostración
-- ─────────────────────────────────────────────────────────────

-- Un código libre para una prenda de la demostración: el suyo, si no lo tiene ni lo tuvo una prenda;
-- si no, otro de la misma área, empezando desde arriba (1 999 999, 1 999 998…), lejos de las grifas reales.
create or replace function public.codigo_libre_demo(p_codigo text)
returns text language plpgsql stable set search_path = '' as $$
declare v text := p_codigo; n int := 999999;
begin
  while exists (select 1 from public.prendas where codigo = v)
     or exists (select 1 from public.prenda_codigos_anteriores where codigo = v) loop
    if n < 1 then raise exception 'No hay un código libre para la prenda % de la demostración', p_codigo; end if;
    v := left(p_codigo, 1) || lpad(n::text, 6, '0');
    n := n - 1;
  end loop;
  return v;
end $$;
revoke execute on function public.codigo_libre_demo(text) from public, anon, authenticated;

create or replace function public.borrar_datos_demo()
returns text language plpgsql security definer set search_path = '' as $$
declare n_cli int; n_pre int; n_pru int; n_alq int; n_arr int := 0; v_reales uuid[];
begin
  if not public.tiene_rol('administracion') then raise exception 'Solo administración puede borrar los datos'; end if;
  if not (select modo_demo from public.configuracion) then
    raise exception 'El modo demostración está apagado: los datos de demostración no se borran desde acá';
  end if;

  -- 1. Lo que se hizo en la pantalla sobre la demostración también es demostración (por si quedó algo sin marcar).
  update public.pruebas set es_demo = true where not es_demo and clienta_id in (select id from public.clientas where es_demo);
  update public.alquileres set es_demo = true where not es_demo and clienta_id in (select id from public.clientas where es_demo);
  update public.pagos set es_demo = true where not es_demo and alquiler_id in (select id from public.alquileres where es_demo);
  update public.avisos set es_demo = true
   where not es_demo and (clienta_id in (select id from public.clientas where es_demo)
                          or prueba_id in (select id from public.pruebas where es_demo)
                          or alquiler_id in (select id from public.alquileres where es_demo));

  select count(*) into n_cli from public.clientas where es_demo;
  select count(*) into n_pre from public.prendas where es_demo;
  select count(*) into n_pru from public.pruebas where es_demo;
  select count(*) into n_alq from public.alquileres where es_demo;

  -- 2. Prendas reales que estaban en un alquiler de demostración (por ejemplo, al practicar): se anotan para
  --    devolverlas a "disponible" si después no les queda ningún alquiler en curso.
  select coalesce(array_agg(distinct ap.prenda_id), '{}') into v_reales
      from public.alquiler_prendas ap
      join public.alquileres a on a.id = ap.alquiler_id
      join public.prendas p on p.id = ap.prenda_id
     where a.es_demo and not p.es_demo;

  -- 3. Borrar, de lo que depende a lo principal. Solo filas de demostración y sus dependencias.
  delete from public.avisos where es_demo;
  delete from public.pagos where es_demo;
  update public.alquileres set prueba_id = null
   where not es_demo and prueba_id in (select id from public.pruebas where es_demo);
  delete from public.alquiler_prendas
   where alquiler_id in (select id from public.alquileres where es_demo)
      or prenda_id in (select id from public.prendas where es_demo);
  delete from public.alquileres where es_demo;
  delete from public.pruebas where es_demo;
  delete from public.prendas where es_demo;
  delete from public.clientas where es_demo;

  update public.prendas p set estado = 'disponible'
   where p.id = any (v_reales)
     and p.estado in ('en_trastienda', 'alquilada')
     and not exists (select 1 from public.alquiler_prendas ap join public.alquileres a on a.id = ap.alquiler_id
                      where ap.prenda_id = p.id and a.estado in ('reservado', 'listo', 'retirado'));
  get diagnostics n_arr = row_count;

  return 'Borrada la demostración (' || n_cli || ' clientas, ' || n_pre || ' prendas, ' || n_pru || ' pruebas, '
         || n_alq || ' alquileres); los datos reales no se tocaron'
         || case when n_arr > 0 then ' (' || n_arr || ' prenda(s) real(es) que estaban en un alquiler de demostración volvieron a disponible)' else '' end;
end $$;

-- p = { clientas: [...], prendas: [...], pruebas: [...], alquileres: [...], avisos: [...] }   (igual que en el 006)
create or replace function public.cargar_demo(p jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare m jsonb := '{}'; x jsonb; y jsonb; v uuid; v_codigo text; n_otro int := 0;
begin
  perform public.borrar_datos_demo();   -- controla administración y modo demostración; borra solo la demostración
  for x in select * from jsonb_array_elements(p->'clientas') loop
    insert into public.clientas (nombre, apellido, celular, correo, cumple_dia, cumple_mes, es_demo)
    values (x->>'nombre', x->>'apellido', x->>'celular', x->>'correo', (x->>'cumple_dia')::int, (x->>'cumple_mes')::int, true)
    returning id into v;
    m := m || jsonb_build_object(x->>'k', v);
  end loop;
  for x in select * from jsonb_array_elements(p->'prendas') loop
    v_codigo := public.codigo_libre_demo(x->>'codigo');
    if v_codigo <> x->>'codigo' then n_otro := n_otro + 1; end if;
    insert into public.prendas (codigo, nombre, area, codigo_viejo, foto_url, generico, estado, disponible_desde, publicacion, es_demo)
    values (v_codigo, x->>'nombre', x->>'area', x->>'codigo_viejo', x->>'foto_url', coalesce((x->>'generico')::boolean, false),
            x->>'estado', (x->>'disponible_desde')::date,
            case when (x->>'publicada')::boolean then 'publicada' else 'sin_publicar' end, true)
    returning id into v;
    m := m || jsonb_build_object(x->>'k', v);
  end loop;
  for x in select * from jsonb_array_elements(p->'pruebas') loop
    insert into public.pruebas (clienta_id, inicio, estado, origen, notas, es_demo)
    values ((m->>(x->>'clienta'))::uuid, (x->>'inicio')::timestamptz, x->>'estado', x->>'origen', nullif(x->>'notas', ''), true)
    returning id into v;
    m := m || jsonb_build_object(x->>'k', v);
  end loop;
  for x in select * from jsonb_array_elements(p->'alquileres') loop
    insert into public.alquileres (clienta_id, prueba_id, tipo_evento, fecha_retiro, fecha_devolucion, estado, precio, regalo,
                            regalo_detalle, usa_nombre, retirado_en, devuelto_en, es_demo)
    values ((m->>(x->>'clienta'))::uuid, (m->>(x->>'prueba'))::uuid, nullif(x->>'tipo_evento', ''), (x->>'fecha_retiro')::date,
            (x->>'fecha_devolucion')::date, x->>'estado', (x->>'precio')::int, coalesce((x->>'regalo')::boolean, false),
            nullif(x->>'regalo_detalle', ''), nullif(x->>'usa_nombre', ''), (x->>'retirado_en')::timestamptz, (x->>'devuelto_en')::timestamptz, true)
    returning id into v;
    m := m || jsonb_build_object(x->>'k', v);
    for y in select * from jsonb_array_elements(x->'items') loop
      insert into public.alquiler_prendas (alquiler_id, prenda_id, arreglos, arreglos_hechos)
      values (v, (m->>(y->>'prenda'))::uuid, nullif(y->>'arreglos', ''), coalesce((y->>'hechos')::boolean, false));
    end loop;
    for y in select * from jsonb_array_elements(x->'pagos') loop
      insert into public.pagos (alquiler_id, monto, tipo, medio, fecha, es_demo)
      values (v, (y->>'monto')::int, y->>'tipo', coalesce(y->>'medio', 'efectivo'), (y->>'fecha')::date, true);
    end loop;
  end loop;
  for x in select * from jsonb_array_elements(coalesce(p->'avisos', '[]')) loop
    insert into public.avisos (tipo, prueba_id, alquiler_id, clienta_id, para_dia, estado, texto, es_demo)
    values (x->>'tipo',
            case when x->>'tipo' in ('recordatorio_prueba', 'confirmacion_prueba') then (m->>(x->>'referencia'))::uuid end,
            case when x->>'tipo' not in ('recordatorio_prueba', 'confirmacion_prueba') then (m->>(x->>'referencia'))::uuid end,
            (m->>(x->>'clienta'))::uuid, (x->>'para_dia')::date, x->>'estado', nullif(x->>'texto', ''), true);
  end loop;
  return 'Demostración cargada: ' || jsonb_array_length(p->'clientas') || ' clientas, ' || jsonb_array_length(p->'prendas')
         || ' prendas, ' || jsonb_array_length(p->'pruebas') || ' pruebas, ' || jsonb_array_length(p->'alquileres') || ' alquileres'
         || case when n_otro > 0 then ' (' || n_otro || ' prenda(s) con otro código, porque el suyo ya es de una prenda real)' else '' end
         || '. Los datos reales no se tocaron';
end $$;

-- Permisos: como en el 006, solo el equipo con sesión (las funciones controlan administración por dentro).
revoke execute on function public.borrar_datos_demo(), public.cargar_demo(jsonb) from public, anon;
grant execute on function public.borrar_datos_demo(), public.cargar_demo(jsonb) to authenticated;

commit;

-- Para revisar: cuántas filas quedaron de demostración y cuántas reales en cada tabla.
-- Las prendas reales (catalogadas por ustedes) tienen que aparecer en "reales".
select t.tabla, t.demostracion, t.reales from (
  select 1 o, 'clientas' tabla, count(*) filter (where es_demo) demostracion, count(*) filter (where not es_demo) reales from public.clientas
  union all select 2, 'prendas', count(*) filter (where es_demo), count(*) filter (where not es_demo) from public.prendas
  union all select 3, 'pruebas', count(*) filter (where es_demo), count(*) filter (where not es_demo) from public.pruebas
  union all select 4, 'alquileres', count(*) filter (where es_demo), count(*) filter (where not es_demo) from public.alquileres
  union all select 5, 'pagos', count(*) filter (where es_demo), count(*) filter (where not es_demo) from public.pagos
  union all select 6, 'avisos', count(*) filter (where es_demo), count(*) filter (where not es_demo) from public.avisos
) t order by t.o;
