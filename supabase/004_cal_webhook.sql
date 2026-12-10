-- Sastrería Taya — citas de Cal.com que llegan solas a "pruebas" (10/12/2026)
-- Se ejecuta UNA vez, después de 001, 002 y 003, en Supabase → SQL Editor.
-- La Edge Function supabase/functions/cal-webhook recibe los avisos de Cal.com, verifica la firma y llama a
-- public.cal_reserva(). Toda la lógica de datos está acá, para poder probarla y leerla en un solo lugar.
--
-- Cómo manda Cal.com los avisos (verificado en su código, 10/12/2026):
--   · El evento "Prueba de vestuario" tiene 2 lugares por turno ("seats"). Las dos personas de un turno comparten
--     el MISMO uid de reserva; cada una tiene su propio identificador de lugar (attendeeSeatId).
--   · Cada aviso trae solo a la persona de ese lugar.
--   · Al reprogramar, la reserva puede cambiar de uid (rescheduleUid = el anterior); el lugar de la persona se mantiene.
--   · Cal.com puede reenviar el mismo aviso: se reconoce por el lugar (o la reserva y la clienta) y por la hora del aviso.

begin;

-- ─────────────────────────────────────────────────────────────
-- A. Una fila por persona, no por reserva
-- ─────────────────────────────────────────────────────────────
alter table public.pruebas add column if not exists cal_asiento text;        -- attendeeSeatId de Cal.com (una por persona)
alter table public.pruebas add column if not exists cal_evento_en timestamptz; -- hora del último aviso aplicado (para ignorar reenvíos y avisos viejos)

-- En 001, cal_uid era único: con 2 lugares por turno, la segunda persona chocaría con la primera.
alter table public.pruebas drop constraint if exists pruebas_cal_uid_key;
create unique index if not exists pruebas_cal_asiento on public.pruebas (cal_asiento) where cal_asiento is not null;
create unique index if not exists pruebas_cal_uid_clienta on public.pruebas (cal_uid, clienta_id) where cal_uid is not null;

-- ─────────────────────────────────────────────────────────────
-- B. Celular en formato internacional (+598…)
--    099 123 456 · 99123456 · +598 99 123 456 · +598 099 123 456 · 0059899123456 → +59899123456
--    Fijos uruguayos (2… o 4…, 8 cifras) también. Otros países: si vienen con +, se dejan como están.
--    Devuelve null si no parece un número.
-- ─────────────────────────────────────────────────────────────
create or replace function public.normalizar_celular(p text)
returns text language sql immutable set search_path = '' as $$
  with d as (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as n, ltrim(coalesce(p, '')) like '+%' as mas)
  select case
    when n ~ '^(00)?(598)?0?[249][0-9]{7}$' and (n ~ '^(00)?598' or not mas) then '+598' || right(n, 8)
    when mas and length(n) between 8 and 15 then '+' || n
    when n ~ '^00[1-9][0-9]{7,14}$' then '+' || substr(n, 3)
  end
  from d;
$$;

-- ─────────────────────────────────────────────────────────────
-- C. Guardar un aviso de Cal.com (lo llama solo la Edge Function, con la clave secreta del servidor)
--    p = { evento, uid, uid_anterior, asiento, inicio, nombre, correo, celular, notas, enviado_en }
--    Devuelve qué hizo: creada, actualizada, cancelada, repetida…
-- ─────────────────────────────────────────────────────────────
create or replace function public.cal_reserva(p jsonb)
returns text language plpgsql set search_path = public as $$
declare
  v_evento   text := p->>'evento';
  v_uid      text := nullif(trim(p->>'uid'), '');
  v_anterior text := nullif(trim(p->>'uid_anterior'), '');
  v_asiento  text := nullif(trim(p->>'asiento'), '');
  v_inicio   timestamptz := nullif(p->>'inicio', '')::timestamptz;
  v_en       timestamptz := coalesce(nullif(p->>'enviado_en', '')::timestamptz, now());
  v_celular  text := normalizar_celular(p->>'celular');
  v_correo   text := lower(nullif(trim(p->>'correo'), ''));
  v_nombre   text := nullif(trim(regexp_replace(coalesce(p->>'nombre', ''), '\s+', ' ', 'g')), '');
  v_notas    text := nullif(trim(p->>'notas'), '');
  v_clienta  uuid;
  v_prueba   pruebas%rowtype;
  v_n        int;
begin
  if v_evento not in ('BOOKING_CREATED', 'BOOKING_RESCHEDULED', 'BOOKING_CANCELLED') then
    return 'ignorado';
  end if;
  if v_uid is null then raise exception 'El aviso de Cal.com no trae el uid de la reserva'; end if;
  -- Correo opcional en el formulario: se descarta si no es un correo de verdad.
  if v_correo is not null and (v_correo !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or v_correo ~ '@([a-z0-9-]+\.)*cal\.com$') then
    v_correo := null;
  end if;

  -- ¿Ya es clienta? Primero por celular, después por correo.
  if v_celular is not null then
    select id into v_clienta from clientas where celular = v_celular order by creado_en limit 1;
  end if;
  if v_clienta is null and v_correo is not null then
    select id into v_clienta from clientas where lower(correo) = v_correo order by creado_en limit 1;
  end if;

  -- La fila de ESTA persona: por su lugar; si no viene, por la reserva (o la anterior, si se reprogramó) y la clienta.
  if v_asiento is not null then
    select * into v_prueba from pruebas where cal_asiento = v_asiento;
  end if;
  if v_prueba.id is null and v_clienta is not null then
    select * into v_prueba from pruebas
    where cal_uid in (v_uid, coalesce(v_anterior, v_uid)) and clienta_id = v_clienta
    order by (cal_uid = v_uid) desc, creado_en desc limit 1;
  end if;

  -- Reenvío del mismo aviso, o un aviso más viejo que el último aplicado: no se toca nada.
  if v_prueba.id is not null and v_prueba.cal_evento_en is not null and v_prueba.cal_evento_en >= v_en then
    return 'repetida';
  end if;

  if v_evento = 'BOOKING_CANCELLED' then
    if v_prueba.id is not null then
      update pruebas set estado = case when estado = 'agendada' then 'cancelada' else estado end, cal_evento_en = v_en
      where id = v_prueba.id;
      return 'cancelada';
    end if;
    -- Sin datos de la persona (la reserva entera se canceló): se cancelan todas las de esa reserva.
    if v_asiento is null and v_clienta is null and v_celular is null and v_correo is null then
      update pruebas set estado = 'cancelada', cal_evento_en = v_en
      where cal_uid = v_uid and estado = 'agendada' and (cal_evento_en is null or cal_evento_en < v_en);
      get diagnostics v_n = row_count;
      return 'cancelada la reserva entera (' || v_n || ')';
    end if;
    return 'no estaba';
  end if;

  -- Creada o reprogramada: hace falta la hora y la clienta.
  if v_inicio is null then raise exception 'El aviso de Cal.com no trae la hora de la prueba'; end if;
  if v_clienta is null then
    if v_celular is null then
      raise exception 'La reserva no trae un celular válido (%): no se puede crear la clienta', coalesce(p->>'celular', 'vacío');
    end if;
    insert into clientas (nombre, apellido, celular, correo)
    values (coalesce(nullif(split_part(v_nombre, ' ', 1), ''), 'Sin nombre'),
            nullif(substr(v_nombre, length(split_part(v_nombre, ' ', 1)) + 2), ''),
            v_celular, v_correo)
    returning id into v_clienta;
  else
    update clientas set correo = coalesce(correo, v_correo) where id = v_clienta;
  end if;

  if v_prueba.id is not null then
    update pruebas set cal_uid = v_uid, cal_asiento = coalesce(v_asiento, cal_asiento), inicio = v_inicio,
                       estado = case when estado in ('vino', 'no_vino') then estado else 'agendada' end,
                       notas = coalesce(v_notas, notas), cal_evento_en = v_en
    where id = v_prueba.id;
    return case when v_evento = 'BOOKING_RESCHEDULED' then 'reprogramada' else 'actualizada' end;
  end if;

  insert into pruebas (clienta_id, inicio, origen, cal_uid, cal_asiento, estado, notas, cal_evento_en)
  values (v_clienta, v_inicio, 'cal_com', v_uid, v_asiento, 'agendada', v_notas, v_en);
  return 'creada';
end $$;

-- Solo el servidor (la Edge Function, con la clave secreta) puede guardar reservas de Cal.com.
-- Supabase da permiso de ejecutar a anon y authenticated en las funciones nuevas: se quita.
revoke execute on function public.cal_reserva(jsonb) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.cal_reserva(jsonb) to service_role;
    grant execute on function public.normalizar_celular(text) to service_role;
  end if;
end $$;
revoke execute on function public.normalizar_celular(text) from public, anon;
grant execute on function public.normalizar_celular(text) to authenticated;

commit;
