-- ═════════════════════════════════════════════════════════════════════════════
-- 017 · Un acompañante pasa a ser cliente, con su nombre y su celular (30/12/2026)
--
-- En una reserva web de varias personas (014), todas las filas de "pruebas" quedan a nombre de quien reservó y
-- cada acompañante lleva solo su nombre. acompanante_a_clienta le pone a esa prueba su propia ficha: desde ahí,
-- "Eligió prenda", la trastienda, el retiro, la devolución y los mensajes van a su nombre y a su celular.
--   · Si el celular ya es de una clienta, usa esa ficha (no la duplica ni le cambia el nombre).
--   · Si es el celular de quien reservó, no se puede: es el caso de un menor, que sigue a nombre del adulto.
--   · "grupo" no cambia: así la pantalla sigue mostrando con quién vino.
--
-- Se ejecuta en Supabase → SQL Editor. Se puede correr más de una vez. No cambia ningún dato. Necesita 014.
-- ═════════════════════════════════════════════════════════════════════════════
begin;

create or replace function public.acompanante_a_clienta(
  p_prueba uuid, p_nombre text, p_celular text, p_apellido text default null,
  p_cumple_dia int default null, p_cumple_mes int default null)
returns uuid language plpgsql set search_path = '' as $$
declare
  v_prueba public.pruebas;
  v_clienta uuid;
  v_celular text := public.normalizar_celular(p_celular);
begin
  if v_celular is null then
    raise exception 'Revisá el celular: tiene que ser como 099 123 456';
  end if;
  if nullif(trim(p_nombre), '') is null then
    raise exception 'Falta el nombre';
  end if;

  -- "for update": si María y Nazarena lo tocan a la vez, la segunda espera y ve que ya está hecho.
  select * into v_prueba from public.pruebas where id = p_prueba for update;
  if not found then
    raise exception 'No encontré esa prueba. Actualizá la página.';
  end if;
  if v_prueba.acompanante is null then
    raise exception 'Esta persona ya tiene su propia ficha';
  end if;
  if v_prueba.estado <> 'vino' then
    raise exception 'Primero marcá que vino';
  end if;
  if exists (select 1 from public.alquileres where prueba_id = p_prueba and estado <> 'cancelado') then
    raise exception 'Ya tiene un alquiler a nombre de quien hizo la reserva';
  end if;
  if exists (select 1 from public.clientas where id = v_prueba.clienta_id and celular = v_celular) then
    raise exception 'Ese celular es de quien hizo la reserva. Si es menor, no hace falta crear la ficha: tocá «Eligió prenda».';
  end if;

  select id into v_clienta from public.clientas where celular = v_celular order by creado_en limit 1;
  if v_clienta is null then
    insert into public.clientas (nombre, apellido, celular, cumple_dia, cumple_mes)
    values (trim(p_nombre), nullif(trim(p_apellido), ''), v_celular, p_cumple_dia, p_cumple_mes)
    returning id into v_clienta;
  elsif p_cumple_dia is not null then
    update public.clientas set cumple_dia = p_cumple_dia, cumple_mes = p_cumple_mes where id = v_clienta;
  end if;

  update public.pruebas set clienta_id = v_clienta, acompanante = null where id = p_prueba;
  return v_clienta;
end $$;

-- Permisos: solo el equipo con sesión (las reglas por rol de clientas y pruebas se siguen aplicando).
revoke execute on function public.acompanante_a_clienta(uuid, text, text, text, int, int) from public, anon;
grant execute on function public.acompanante_a_clienta(uuid, text, text, text, int, int) to authenticated;

commit;

-- Control: tiene que decir "listo".
select case when to_regprocedure('public.acompanante_a_clienta(uuid,text,text,text,integer,integer)') is not null
            then 'listo' else 'falta la función' end as acompanante_a_clienta;
