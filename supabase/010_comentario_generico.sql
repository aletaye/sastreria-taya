-- Sastrería Taya — comentario de un accesorio genérico en cada alquiler (20/12/2026)
-- Se ejecuta después de 001 a 009, en Supabase → SQL Editor. Se puede correr más de una vez. Si algo falla,
-- no se aplica nada. No borra datos.
--
-- Un genérico (por ejemplo 5 000 011 «Zapatos») representa un tipo de accesorio: no se etiqueta cada par.
-- Al agregarlo a un alquiler, además de "Ajustes", María y Nazarena escriben un comentario corto que dice
-- cuál se llevó: «sandalias negras», «de tacón», «a rayas rojas». En la pantalla se ve pegado al nombre:
-- «Zapatos (sandalias negras)», también en los mensajes y en la etiqueta.
--
-- · alquiler_prendas.comentario: texto corto (hasta 60 letras), solo para prendas genéricas. Es de cada
--   alquiler, no de la prenda: el mismo genérico puede llevar otro comentario en otro alquiler.
-- · sumar_prenda (la que usan crear_alquiler y agregar_prendas): guarda el comentario si la prenda es
--   genérica; en una prenda común lo ignora. Es la misma función de 003 con ese único cambio.

begin;

do $$
begin
  if to_regprocedure('public.auditoria()') is null then
    raise exception 'Falta la auditoría: corré primero 008_auditoria.sql (y 009) y después este script';
  end if;
end $$;

alter table public.alquiler_prendas add column if not exists comentario text;
alter table public.alquiler_prendas drop constraint if exists comentario_corto;
alter table public.alquiler_prendas add constraint comentario_corto
  check (comentario is null or (char_length(comentario) between 1 and 60 and comentario = trim(comentario)));
comment on column public.alquiler_prendas.comentario is
  'Accesorio genérico: cuál se llevó en este alquiler («sandalias negras»). Se ve pegado al nombre de la prenda.';

-- Igual que en 003_revision.sql, salvo el comentario al final.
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
            && daterange(a.fecha_retiro, a.fecha_devolucion + v_tintoreria, '[]')
    ) then
      raise exception 'La prenda % ya está alquilada en esas fechas', (select codigo from prendas where id = v_prenda);
    end if;
    if (select estado from prendas where id = v_prenda) in ('baja', 'arreglo') then
      raise exception 'La prenda % no se puede alquilar ahora', (select codigo from prendas where id = v_prenda);
    end if;
    if exists (select 1 from prendas where id = v_prenda and estado = 'tintoreria' and disponible_desde > a.fecha_retiro) then
      raise exception 'La prenda % está en tintorería: vuelve el %. El retiro tiene que ser desde ese día',
        (select codigo from prendas where id = v_prenda), (select to_char(disponible_desde, 'DD/MM') from prendas where id = v_prenda);
    end if;
    update prendas set estado = 'en_trastienda', disponible_desde = null
    where id = v_prenda and estado = 'disponible' and not generico;
  end if;
  if char_length(trim(coalesce(p_item->>'comentario', ''))) > 60 then
    raise exception 'El comentario de la prenda % es muy largo: hasta 60 letras', (select codigo from prendas where id = v_prenda);
  end if;
  insert into alquiler_prendas (alquiler_id, prenda_id, arreglos, comentario)
  values (p_alquiler, v_prenda, nullif(trim(p_item->>'arreglos'), ''),
          case when (select generico from prendas where id = v_prenda) then nullif(trim(p_item->>'comentario'), '') end);
  return coalesce(trim(p_item->>'arreglos'), '') <> '';
end $$;

commit;

-- Control: tiene que dar una fila con todo en true.
select exists (select 1 from information_schema.columns
               where table_schema = 'public' and table_name = 'alquiler_prendas' and column_name = 'comentario') as columna,
       exists (select 1 from pg_constraint where conname = 'comentario_corto') as limite_60,
       pg_get_functiondef('public.sumar_prenda(uuid, jsonb)'::regprocedure) like '%comentario%' as sumar_prenda;
