-- Sastrería Taya — celular en formato local y confirmación de prueba por WhatsApp (10/12/2026)
-- Se ejecuta UNA vez, después de 001, 002, 003 y 004, en Supabase → SQL Editor.
-- Si algo falla, no se aplica nada (todo va entre begin y commit).
--
-- 1. Celular como 099123456 (9 cifras, empieza con 09), decidido con Ale el 10/12/2026: el negocio es chico y se
--    lee mejor así. WhatsApp necesita el código del país: la pantalla le agrega 598 solo al armar el enlace.
-- 2. "Confirmación de prueba": Cal.com confirma por correo; a quien reservó sin correo no le llega nada.
--    Para ellas aparece un mensaje nuevo en "Mensajes para mandar". El recordatorio del día anterior sigue
--    yendo a todas (Cal.com solo manda la confirmación, no recordatorios).

begin;

-- ─────────────────────────────────────────────────────────────
-- A. Celular: 099 123 456 · 99123456 · +598 99 123 456 · +598 099 123 456 · 0059899123456 → 099123456
--    Devuelve null si no es un celular uruguayo (otro país, teléfono fijo, cifras de menos o de más).
-- ─────────────────────────────────────────────────────────────
create or replace function public.normalizar_celular(p text)
returns text language sql immutable set search_path = '' as $$
  with d as (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as n),
       s as (select case when n ~ '^00598' then substr(n, 6)
                         when n ~ '^598' and length(n) in (11, 12) then substr(n, 4)
                         else n end as n
             from d)
  select case when n ~ '^9[0-9]{7}$' then '0' || n
              when n ~ '^09[0-9]{7}$' then n
         end
  from s;
$$;

-- Las clientas que ya están cargadas pasan al formato nuevo.
alter table public.clientas drop constraint if exists clientas_celular_check;
update public.clientas set celular = public.normalizar_celular(celular)
where public.normalizar_celular(celular) is not null and celular <> public.normalizar_celular(celular);
do $$
declare v_n int;
begin
  select count(*) into v_n from public.clientas where celular !~ '^09[0-9]{7}$';
  if v_n > 0 then
    raise exception 'Hay % clienta(s) con un celular que no es 09X XXX XXX. Corregilos en Table Editor → clientas y volvé a ejecutar este archivo.', v_n;
  end if;
end $$;
alter table public.clientas add constraint clientas_celular_check check (celular ~ '^09[0-9]{7}$');
comment on column public.clientas.celular is 'Celular uruguayo: 9 cifras que empiezan con 09 (099123456). WhatsApp: 598 + sin el 0.';

-- Se escriba como se escriba, se guarda normalizado (si no es un celular válido, la regla de arriba lo rechaza).
create or replace function public.clientas_celular_normal()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.celular := coalesce(public.normalizar_celular(new.celular), new.celular);
  return new;
end $$;
drop trigger if exists clientas_celular_normal on public.clientas;
create trigger clientas_celular_normal before insert or update of celular on public.clientas
  for each row execute function public.clientas_celular_normal();

-- Anotar una prueba en el local: busca a la clienta por el celular ya normalizado (si no, "099 123 456" y
-- "099123456" serían dos clientas distintas).
create or replace function public.anotar_prueba(
  p_nombre text, p_celular text, p_inicio timestamptz, p_apellido text default null, p_notas text default null,
  p_cumple_dia int default null, p_cumple_mes int default null)
returns uuid language plpgsql set search_path = public as $$
declare v_clienta uuid; v_prueba uuid; v_celular text := normalizar_celular(p_celular);
begin
  if v_celular is null then
    raise exception 'Revisá el celular: tiene que ser como 099 123 456';
  end if;
  select id into v_clienta from clientas where celular = v_celular order by creado_en limit 1;
  if v_clienta is null then
    insert into clientas (nombre, apellido, celular, cumple_dia, cumple_mes)
    values (trim(p_nombre), nullif(trim(p_apellido), ''), v_celular, p_cumple_dia, p_cumple_mes) returning id into v_clienta;
  elsif p_cumple_dia is not null then
    update clientas set cumple_dia = p_cumple_dia, cumple_mes = p_cumple_mes where id = v_clienta;
  end if;
  insert into pruebas (clienta_id, inicio, origen, estado, notas)
  values (v_clienta, p_inicio, 'local', 'agendada', nullif(trim(p_notas), '')) returning id into v_prueba;
  return v_prueba;
end $$;

-- ─────────────────────────────────────────────────────────────
-- B. Mensaje nuevo: "Confirmación de prueba" (para quien reservó por Cal.com sin correo)
-- ─────────────────────────────────────────────────────────────
alter table public.plantillas drop constraint if exists plantillas_tipo_check;
alter table public.plantillas add constraint plantillas_tipo_check check (tipo in (
  'confirmacion_prueba', 'recordatorio_prueba', 'prenda_lista', 'recordatorio_devolucion', 'devolucion_atrasada',
  'agradecimiento', 'retiro_atrasado'));
insert into public.plantillas (tipo, titulo, texto) values
  ('confirmacion_prueba', 'Confirmación de prueba',
   'Hola {nombre}, te escribe {quien}, de Sastrería Taya. Te confirmo tu prueba de vestuario {dia} a las {hora}, en calle Rivera. Si no podés venir, avisame por acá y la cambiamos.')
on conflict (tipo) do nothing;

-- La vista de avisos, igual que en 003, más la confirmación:
--  * confirmacion_prueba: prueba agendada por Cal.com, clienta sin correo, todavía por venir y no confirmada.
--    Si se reprograma después de confirmarla, vuelve a aparecer con el horario nuevo (se compara la hora del
--    último aviso de Cal.com con la hora en que se mandó la confirmación).
--    Si la prueba es el próximo día que abre el local, no aparece: ese día ya sale el recordatorio.
--    Al registrar una segunda confirmación el mismo día, actualizar la fila de avisos (on conflict do update),
--    porque avisos no admite dos filas del mismo tipo, prueba y día.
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
                  where v.tipo = 'retiro_atrasado' and v.referencia = a.id and v.para_dia = dia.hoy)
union all
select 'confirmacion_prueba', p.id, p.clienta_id,
       (p.inicio at time zone 'America/Montevideo')::date,
       to_char(p.inicio at time zone 'America/Montevideo', 'HH24:MI')
from public.pruebas p join public.clientas c on c.id = p.clienta_id, dia
where p.estado = 'agendada' and p.origen = 'cal_com' and c.correo is null
  and p.inicio > now()
  and (p.inicio at time zone 'America/Montevideo')::date <> dia.proximo
  and not exists (select 1 from public.avisos v
                  where v.tipo = 'confirmacion_prueba' and v.referencia = p.id
                    and v.enviado_en >= coalesce(p.cal_evento_en, p.creado_en));

-- Permisos: igual que el resto (solo el equipo con sesión y el servidor).
revoke execute on function public.clientas_celular_normal() from public, anon, authenticated;
revoke execute on function public.anotar_prueba(text, text, timestamptz, text, text, int, int) from public, anon;
grant execute on function public.anotar_prueba(text, text, timestamptz, text, text, int, int) to authenticated;
revoke execute on function public.normalizar_celular(text) from public, anon;
grant execute on function public.normalizar_celular(text) to authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.normalizar_celular(text) to service_role;
  end if;
end $$;

commit;
