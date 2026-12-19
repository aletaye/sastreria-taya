-- Sastrería Taya — que un mismo mensaje no se mande dos veces (19/12/2026)
-- Se ejecuta después de 001 a 006, en Supabase → SQL Editor. Se puede correr más de una vez (solo crea o
-- reemplaza funciones). Si algo falla, no se aplica nada.
--
-- El problema: María y Nazarena pueden tener "Hoy" abierto a la vez y ven la misma lista de mensajes; la pantalla
-- se refresca al volver a la pestaña o cada 2 minutos. En ese rato las dos pueden abrir el mismo mensaje y la
-- clienta lo recibe dos veces. Además, registrar_aviso (006) pisaba sin avisar el "Sí, mandado" de la otra.
--
--   A. estado_aviso(tipo, referencia): ¿ya hay un registro de hoy para ese mensaje? Estado, quién y a qué hora.
--      La pantalla lo consulta al tocar "Abrir WhatsApp".
--   B. registrar_aviso: si otra persona ya lo marcó como mandado hoy, no lo pisa y avisa
--      "Ya lo mandó María a las 15:40". Si es la misma persona, o el anterior estaba "No mandar", sigue igual.
--      deshacer_aviso no cambia.

begin;

-- ─────────────────────────────────────────────────────────────
-- A. ¿Ya se registró hoy este mensaje?
--    Devuelve una fila (o ninguna): estado ('enviado' u 'omitido'), quién (nombre del perfil), hora en Uruguay
--    (HH:MM) y si fue quien pregunta (mio).
-- ─────────────────────────────────────────────────────────────
create or replace function public.estado_aviso(p_tipo text, p_referencia uuid)
returns table (estado text, quien text, hora text, mio boolean)
language plpgsql stable set search_path = '' as $$
begin
  if not public.puede_atender() then raise exception 'No tenés permiso para esto'; end if;
  return query
    select a.estado,
           coalesce(p.nombre, 'alguien del equipo'),
           to_char(a.enviado_en at time zone 'America/Montevideo', 'HH24:MI'),
           a.enviado_por is not distinct from (select auth.uid())
    from public.avisos a
    left join public.perfiles p on p.id = a.enviado_por
    where a.tipo = p_tipo and a.referencia = p_referencia and a.para_dia = public.hoy_uy();
end $$;

-- ─────────────────────────────────────────────────────────────
-- B. Registrar un mensaje como mandado u omitido ("Sí, mandado" / "No mandar"), a nombre de quien inició sesión.
--    Si ya había uno igual hoy, se actualiza, SALVO que lo haya mandado otra persona: entonces no se toca y se
--    avisa quién y a qué hora. La condición va dentro del mismo "insert … on conflict", así que dos personas que
--    tocan a la vez no se pisan: la segunda espera a la primera y recibe el aviso.
-- ─────────────────────────────────────────────────────────────
create or replace function public.registrar_aviso(p_tipo text, p_referencia uuid, p_clienta uuid, p_estado text, p_texto text)
returns uuid language plpgsql set search_path = '' as $$
declare
  v_id uuid;
  v_prueba boolean := p_tipo in ('recordatorio_prueba', 'confirmacion_prueba');
  v_quien text; v_hora text;
begin
  insert into public.avisos as a (tipo, prueba_id, alquiler_id, clienta_id, estado, texto)
  values (p_tipo, case when v_prueba then p_referencia end, case when not v_prueba then p_referencia end,
          p_clienta, p_estado, nullif(p_texto, ''))
  on conflict (tipo, referencia, para_dia) do update
    set estado = excluded.estado, texto = excluded.texto, enviado_por = (select auth.uid()), enviado_en = now()
    where not (a.estado = 'enviado' and a.enviado_por is distinct from (select auth.uid()))
  returning a.id into v_id;

  if v_id is null then
    -- No se actualizó: ya lo había mandado otra persona.
    select e.quien, e.hora into v_quien, v_hora from public.estado_aviso(p_tipo, p_referencia) e;
    raise exception 'Ya lo mandó % a las %', coalesce(v_quien, 'alguien del equipo'), coalesce(v_hora, '?');
  end if;
  return v_id;
end $$;

-- ─────────────────────────────────────────────────────────────
-- Permisos: solo el equipo con sesión (adentro, puede_atender decide).
-- ─────────────────────────────────────────────────────────────
revoke execute on function public.estado_aviso(text, uuid) from public, anon;
revoke execute on function public.registrar_aviso(text, uuid, uuid, text, text) from public, anon;
grant execute on function public.estado_aviso(text, uuid) to authenticated;
grant execute on function public.registrar_aviso(text, uuid, uuid, text, text) to authenticated;

commit;

-- Control: tiene que mostrar las dos funciones, con search_path vacío.
select p.proname as funcion, p.proconfig as ajustes
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in ('estado_aviso', 'registrar_aviso');
