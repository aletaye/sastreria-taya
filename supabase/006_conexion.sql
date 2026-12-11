-- Sastrería Taya — lo que necesitan "Hoy" e "Inventario" para funcionar sobre la base (11/12/2026)
-- Se ejecuta UNA vez, después de 001 a 005, en Supabase → SQL Editor. Si algo falla, no se aplica nada.
--
-- Partes:
--   A. Modo demostración (configuracion.modo_demo): mientras esté prendido se pueden cargar y borrar los datos de
--      demostración, y WhatsApp se abre sin número. Se apaga cuando María y Nazarena den el OK y se borren los datos.
--   B. Lo que la pantalla necesita recordar: retiro adelantado, a dónde fue una devolución, cuándo volvió de tintorería.
--   C. Funciones nuevas: "Retira hoy" / "Volver a esa fecha", los "Deshacer" y registrar un mensaje.
--   D. Fotos de las prendas en Supabase Storage (carpeta "prendas", pública para leer: la web las va a mostrar).
--   E. Cargar y borrar la demostración.

begin;

-- ─────────────────────────────────────────────────────────────
-- A. Modo demostración
-- ─────────────────────────────────────────────────────────────
alter table public.configuracion add column if not exists modo_demo boolean not null default true;
comment on column public.configuracion.modo_demo is
  'Mientras es true: se pueden cargar/borrar los datos de demostración y WhatsApp se abre sin número. Pasar a false al abrir con datos reales.';

-- ─────────────────────────────────────────────────────────────
-- B. Columnas nuevas
-- ─────────────────────────────────────────────────────────────
alter table public.alquileres add column if not exists retiro_agendado date;          -- "Retira hoy": el día que tenía antes
alter table public.alquileres add column if not exists destino_devolucion text
  check (destino_devolucion in ('tintoreria', 'disponible'));                          -- a dónde fueron las prendas al recibirlas
alter table public.prendas add column if not exists volvio_en timestamptz;             -- cuándo se tocó "Volvió" (para "Deshacer")
alter table public.prendas add column if not exists volvio_desde date;                 -- el día en que tenía que volver

-- ─────────────────────────────────────────────────────────────
-- C. Funciones
-- ─────────────────────────────────────────────────────────────

-- Recibir una devolución: igual que en 003, y además guarda a dónde fueron las prendas.
create or replace function public.registrar_devolucion(p_alquiler uuid, p_destino text)
returns void language plpgsql set search_path = public as $$
begin
  if p_destino not in ('tintoreria', 'disponible') then
    raise exception 'Destino inválido: %', p_destino;
  end if;
  update alquileres set estado = 'devuelto', devuelto_en = now(), destino_devolucion = p_destino
  where id = p_alquiler and estado = 'retirado';
  if not found then raise exception 'Ese alquiler no está afuera'; end if;
  update prendas set
    estado = case when p_destino = 'tintoreria' then 'tintoreria'
                  when prenda_apartada(id) then 'en_trastienda' else 'disponible' end,
    disponible_desde = case when p_destino = 'tintoreria'
                            then hoy_uy() + (select dias_tintoreria from configuracion) end,
    volvio_en = null, volvio_desde = null
  where id in (select prenda_id from alquiler_prendas where alquiler_id = p_alquiler) and not generico;
end $$;

-- Volvió de tintorería: igual que en 003, y además guarda cuándo (para poder deshacerlo hoy).
create or replace function public.volver_de_tintoreria(p_prenda uuid)
returns void language plpgsql set search_path = public as $$
begin
  update prendas set estado = case when prenda_apartada(p_prenda) then 'en_trastienda' else 'disponible' end,
                     volvio_desde = disponible_desde, disponible_desde = null, volvio_en = now()
  where id = p_prenda and estado = 'tintoreria';
  if not found then raise exception 'Esa prenda no está en tintorería'; end if;
end $$;

-- "Retira hoy": la clienta viene antes. Usa cambiar_retiro (que controla todo) y recuerda el día que tenía.
create or replace function public.adelantar_retiro(p_alquiler uuid)
returns void language plpgsql set search_path = public as $$
declare a alquileres%rowtype;
begin
  select * into a from alquileres where id = p_alquiler;
  if a.id is null then raise exception 'No se encontró ese alquiler'; end if;
  if a.fecha_retiro <= hoy_uy() then raise exception 'Ya retira hoy'; end if;
  perform cambiar_retiro(p_alquiler, hoy_uy());
  update alquileres set retiro_agendado = coalesce(retiro_agendado, a.fecha_retiro) where id = p_alquiler;
end $$;

-- "Volver a esa fecha": deshace "Retira hoy".
create or replace function public.volver_retiro(p_alquiler uuid)
returns void language plpgsql set search_path = public as $$
declare a alquileres%rowtype;
begin
  select * into a from alquileres where id = p_alquiler;
  if a.retiro_agendado is null then raise exception 'Ese retiro no se había adelantado'; end if;
  perform cambiar_retiro(p_alquiler, a.retiro_agendado);
  update alquileres set retiro_agendado = null where id = p_alquiler;
end $$;

-- Registrar un mensaje como mandado u omitido ("Sí, mandado" / "No mandar"). Queda a nombre de quien inició sesión.
-- Si ya había uno igual hoy (por ejemplo, una segunda confirmación tras reprogramar), se actualiza.
create or replace function public.registrar_aviso(p_tipo text, p_referencia uuid, p_clienta uuid, p_estado text, p_texto text)
returns uuid language plpgsql set search_path = public as $$
declare v_id uuid; v_prueba boolean := p_tipo in ('recordatorio_prueba', 'confirmacion_prueba');
begin
  insert into public.avisos (tipo, prueba_id, alquiler_id, clienta_id, estado, texto)
  values (p_tipo, case when v_prueba then p_referencia end, case when not v_prueba then p_referencia end,
          p_clienta, p_estado, nullif(p_texto, ''))
  on conflict (tipo, referencia, para_dia) do update
    set estado = excluded.estado, texto = excluded.texto, enviado_por = auth.uid(), enviado_en = now()
  returning id into v_id;
  return v_id;
end $$;

-- Los "Deshacer" (solo lo de hoy). Borran o cambian filas que las reglas solo dejan tocar a administración,
-- por eso corren como "security definer" y controlan ellas mismas que quien llama atienda a las clientas.
create or replace function public.deshacer_aviso(p_aviso uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.puede_atender() then raise exception 'No tenés permiso para esto'; end if;
  delete from public.avisos where id = p_aviso and para_dia = public.hoy_uy();
  if not found then raise exception 'Solo se puede deshacer un mensaje de hoy'; end if;
end $$;

create or replace function public.deshacer_entrega(p_alquiler uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.puede_atender() then raise exception 'No tenés permiso para esto'; end if;
  if not exists (select 1 from public.alquileres where id = p_alquiler and estado = 'retirado'
                 and (retirado_en at time zone 'America/Montevideo')::date = public.hoy_uy()) then
    raise exception 'Solo se puede deshacer una entrega de hoy';
  end if;
  delete from public.pagos where alquiler_id = p_alquiler and tipo = 'saldo' and fecha = public.hoy_uy();
  update public.alquileres set estado = 'listo', retirado_en = null where id = p_alquiler;
  update public.prendas set estado = 'en_trastienda'
  where id in (select prenda_id from public.alquiler_prendas where alquiler_id = p_alquiler) and not generico;
end $$;

create or replace function public.deshacer_devolucion(p_alquiler uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.puede_atender() then raise exception 'No tenés permiso para esto'; end if;
  if not exists (select 1 from public.alquileres where id = p_alquiler and estado = 'devuelto'
                 and (devuelto_en at time zone 'America/Montevideo')::date = public.hoy_uy()) then
    raise exception 'Solo se puede deshacer una devolución de hoy';
  end if;
  update public.alquileres set estado = 'retirado', devuelto_en = null, destino_devolucion = null where id = p_alquiler;
  update public.prendas set estado = 'alquilada', disponible_desde = null
  where id in (select prenda_id from public.alquiler_prendas where alquiler_id = p_alquiler) and not generico;
end $$;

create or replace function public.deshacer_volvio(p_prenda uuid)
returns void language plpgsql set search_path = public as $$
begin
  update prendas set estado = 'tintoreria', disponible_desde = volvio_desde, volvio_en = null, volvio_desde = null
  where id = p_prenda and estado in ('disponible', 'en_trastienda')
    and (volvio_en at time zone 'America/Montevideo')::date = hoy_uy();
  if not found then raise exception 'Solo se puede deshacer una vuelta de tintorería de hoy'; end if;
end $$;

-- ─────────────────────────────────────────────────────────────
-- D. Fotos de las prendas (Supabase Storage)
--    Carpeta "prendas", pública para leer (el catálogo de la web las va a mostrar; son fotos de ropa).
--    Subir, cambiar y borrar: solo el equipo con sesión. Hasta 5 MB por foto, solo imágenes.
--    Se guardan dos tamaños por foto: <código>/<fecha>.jpg (catálogo, 1200 × 1600) y <código>/<fecha>-mini.jpg (450 × 600).
-- ─────────────────────────────────────────────────────────────
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('prendas', 'prendas', true, 5242880, array['image/jpeg', 'image/webp', 'image/png'])
    on conflict (id) do update set public = true, file_size_limit = 5242880,
                                   allowed_mime_types = array['image/jpeg', 'image/webp', 'image/png'];
    execute 'drop policy if exists "equipo sube fotos de prendas" on storage.objects';
    execute 'drop policy if exists "equipo cambia fotos de prendas" on storage.objects';
    execute 'drop policy if exists "equipo borra fotos de prendas" on storage.objects';
    execute $p$create policy "equipo sube fotos de prendas" on storage.objects for insert to authenticated
              with check (bucket_id = 'prendas' and (select public.es_equipo()))$p$;
    execute $p$create policy "equipo cambia fotos de prendas" on storage.objects for update to authenticated
              using (bucket_id = 'prendas' and (select public.es_equipo()))$p$;
    execute $p$create policy "equipo borra fotos de prendas" on storage.objects for delete to authenticated
              using (bucket_id = 'prendas' and (select public.es_equipo()))$p$;
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────
-- E. Datos de demostración
--    Los arma la pantalla (los mismos del prototipo, con las fechas alrededor del día en que se cargan) y los
--    manda en un JSON. Antes de cargar se BORRA TODO lo operativo (clientas, prendas, pruebas, alquileres, pagos,
--    mensajes): por eso solo funciona en modo demostración y solo para administración.
-- ─────────────────────────────────────────────────────────────
create or replace function public.borrar_datos_demo()
returns text language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.tiene_rol('administracion') then raise exception 'Solo administración puede borrar los datos'; end if;
  if not (select modo_demo from public.configuracion) then
    raise exception 'El modo demostración está apagado: hay datos reales y no se borran desde acá';
  end if;
  select count(*) into n from public.clientas;
  delete from public.avisos where true;
  delete from public.pagos where true;
  delete from public.alquiler_prendas where true;
  delete from public.alquileres where true;
  delete from public.pruebas where true;
  delete from public.prendas where true;
  delete from public.clientas where true;
  return 'Borrados los datos (' || n || ' clientas)';
end $$;

-- p = { clientas: [{k, nombre, apellido, celular, correo, cumple_dia, cumple_mes}],
--       prendas: [{k, codigo, nombre, area, codigo_viejo, foto_url, generico, estado, disponible_desde, publicada}],
--       pruebas: [{k, clienta, inicio, estado, origen, notas}],
--       alquileres: [{k, clienta, prueba, tipo_evento, fecha_retiro, fecha_devolucion, estado, precio, regalo, regalo_detalle,
--                     usa_nombre, retirado_en, devuelto_en, items: [{prenda, arreglos, hechos}], pagos: [{monto, tipo, medio, fecha}]}],
--       avisos: [{tipo, referencia, clienta, para_dia, estado, texto}] }      ("k" es el identificador del prototipo: c1, p12, a3…)
create or replace function public.cargar_demo(p jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare m jsonb := '{}'; x jsonb; y jsonb; v uuid;
begin
  perform public.borrar_datos_demo();   -- controla administración y modo demostración
  for x in select * from jsonb_array_elements(p->'clientas') loop
    insert into public.clientas (nombre, apellido, celular, correo, cumple_dia, cumple_mes)
    values (x->>'nombre', x->>'apellido', x->>'celular', x->>'correo', (x->>'cumple_dia')::int, (x->>'cumple_mes')::int)
    returning id into v;
    m := m || jsonb_build_object(x->>'k', v);
  end loop;
  for x in select * from jsonb_array_elements(p->'prendas') loop
    insert into public.prendas (codigo, nombre, area, codigo_viejo, foto_url, generico, estado, disponible_desde, publicacion)
    values (x->>'codigo', x->>'nombre', x->>'area', x->>'codigo_viejo', x->>'foto_url', coalesce((x->>'generico')::boolean, false),
            x->>'estado', (x->>'disponible_desde')::date,
            case when (x->>'publicada')::boolean then 'publicada' else 'sin_publicar' end)
    returning id into v;
    m := m || jsonb_build_object(x->>'k', v);
  end loop;
  for x in select * from jsonb_array_elements(p->'pruebas') loop
    insert into public.pruebas (clienta_id, inicio, estado, origen, notas)
    values ((m->>(x->>'clienta'))::uuid, (x->>'inicio')::timestamptz, x->>'estado', x->>'origen', nullif(x->>'notas', ''))
    returning id into v;
    m := m || jsonb_build_object(x->>'k', v);
  end loop;
  for x in select * from jsonb_array_elements(p->'alquileres') loop
    insert into public.alquileres (clienta_id, prueba_id, tipo_evento, fecha_retiro, fecha_devolucion, estado, precio, regalo,
                            regalo_detalle, usa_nombre, retirado_en, devuelto_en)
    values ((m->>(x->>'clienta'))::uuid, (m->>(x->>'prueba'))::uuid, nullif(x->>'tipo_evento', ''), (x->>'fecha_retiro')::date,
            (x->>'fecha_devolucion')::date, x->>'estado', (x->>'precio')::int, coalesce((x->>'regalo')::boolean, false),
            nullif(x->>'regalo_detalle', ''), nullif(x->>'usa_nombre', ''), (x->>'retirado_en')::timestamptz, (x->>'devuelto_en')::timestamptz)
    returning id into v;
    m := m || jsonb_build_object(x->>'k', v);
    for y in select * from jsonb_array_elements(x->'items') loop
      insert into public.alquiler_prendas (alquiler_id, prenda_id, arreglos, arreglos_hechos)
      values (v, (m->>(y->>'prenda'))::uuid, nullif(y->>'arreglos', ''), coalesce((y->>'hechos')::boolean, false));
    end loop;
    for y in select * from jsonb_array_elements(x->'pagos') loop
      insert into public.pagos (alquiler_id, monto, tipo, medio, fecha)
      values (v, (y->>'monto')::int, y->>'tipo', coalesce(y->>'medio', 'efectivo'), (y->>'fecha')::date);
    end loop;
  end loop;
  for x in select * from jsonb_array_elements(coalesce(p->'avisos', '[]')) loop
    insert into public.avisos (tipo, prueba_id, alquiler_id, clienta_id, para_dia, estado, texto)
    values (x->>'tipo',
            case when x->>'tipo' in ('recordatorio_prueba', 'confirmacion_prueba') then (m->>(x->>'referencia'))::uuid end,
            case when x->>'tipo' not in ('recordatorio_prueba', 'confirmacion_prueba') then (m->>(x->>'referencia'))::uuid end,
            (m->>(x->>'clienta'))::uuid, (x->>'para_dia')::date, x->>'estado', nullif(x->>'texto', ''));
  end loop;
  return 'Demostración cargada: ' || jsonb_array_length(p->'clientas') || ' clientas, ' || jsonb_array_length(p->'prendas')
         || ' prendas, ' || jsonb_array_length(p->'pruebas') || ' pruebas, ' || jsonb_array_length(p->'alquileres') || ' alquileres';
end $$;

-- ─────────────────────────────────────────────────────────────
-- Permisos: las funciones nuevas, solo para el equipo con sesión (las reglas internas deciden el resto).
-- ─────────────────────────────────────────────────────────────
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
-- El webhook de Cal.com (servidor) sigue pudiendo usar lo suyo; nadie con sesión puede usar cal_reserva.
revoke execute on function public.cal_reserva(jsonb) from authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.cal_reserva(jsonb), public.normalizar_celular(text) to service_role;
  end if;
end $$;

commit;
