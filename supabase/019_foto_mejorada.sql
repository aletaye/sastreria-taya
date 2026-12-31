-- Sastrería Taya — "Mejorar foto": la foto original se guarda aparte (30/12/2026, etapa 8, primera parte)
-- Se ejecuta después de 001 a 018, en Supabase → SQL Editor. Se puede correr más de una vez.
-- Si algo falla, no se aplica nada. No cambia ni borra datos.
--
-- · prendas.foto_url sigue siendo la foto que se muestra en todos lados.
-- · prendas.foto_original_url (nueva) tiene la foto original SOLO cuando la que se muestra es la mejorada.
--   Vacía = no hay mejorada. "Volver a la original" la pasa de nuevo a foto_url.
-- · Los archivos no se borran nunca: la mejorada se sube con otro nombre (…-mejorada.webp).
-- · Auditoría: no hace falta nada nuevo. El trigger "auditoria" (008) mira la fila entera, así que usar la mejorada o
--   volver a la original queda con quién y cuándo (modificado_por, modificado_en). El control del final lo revisa.
-- · Permisos: los mismos de la tabla prendas (003): solo el equipo con sesión.

begin;

do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'prendas' and column_name = 'largo') then
    raise exception 'Falta correr primero 018_talle_largo_color.sql';
  end if;
end $$;

alter table public.prendas add column if not exists foto_original_url text;
comment on column public.prendas.foto_original_url is 'La foto original, solo cuando foto_url es la mejorada. Vacía si no hay mejorada.';

-- No puede haber una original guardada sin una foto a la vista.
alter table public.prendas drop constraint if exists prendas_original_con_foto;
alter table public.prendas add constraint prendas_original_con_foto check (foto_original_url is null or foto_url is not null);

-- Una prenda nueva cargada dentro de un alquiler (Hoy) puede venir con la foto ya mejorada: guarda también la original.
-- Es la misma función del 018; solo se agrega ese paso.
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
                            coalesce((p_item->'nueva'->>'generico')::boolean, false),
                            p_item->'nueva'->>'talle', p_item->'nueva'->>'largo', p_item->'nueva'->>'color');
    if nullif(p_item->'nueva'->>'foto_original_url', '') is not null then -- 019: vino con la foto ya mejorada
      update prendas set foto_original_url = p_item->'nueva'->>'foto_original_url' where id = v_prenda;
    end if;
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

-- La Data API relee las tablas (para que la pantalla encuentre la columna enseguida).
notify pgrst, 'reload schema';

-- Control: tiene que decir "listo".
select case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'prendas' and column_name = 'foto_original_url')
             and exists (select 1 from pg_trigger where tgrelid = 'public.prendas'::regclass and tgname = 'auditoria' and tgenabled <> 'D')
             and pg_get_functiondef('public.sumar_prenda(uuid, jsonb)'::regprocedure) like '%foto_original_url%'
            then 'listo' else 'algo falta' end as foto_mejorada;
