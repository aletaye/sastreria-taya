-- Sastrería Taya — talle, largo y color en el alta de una prenda (30/12/2026)
-- Se ejecuta después de 001 a 017, en Supabase → SQL Editor, ANTES de publicar la pantalla. Se puede correr más de una vez.
-- Si algo falla, no se aplica nada. No cambia ni borra datos.
--
-- · prendas.largo es una columna nueva; talle y color ya existían (001) y nunca se usaron.
-- · Los tres son opcionales y solo aceptan los valores de la pantalla (js/comun.js, DETALLES). Para sumar un color:
--   se agrega acá y en esa lista.
-- · alta_prenda (009) y sumar_prenda (010) son las mismas funciones, que ahora además guardan esos tres datos.

begin;

do $$
begin
  if to_regprocedure('public.acompanante_a_clienta(uuid,text,text,text,integer,integer)') is null then
    raise exception 'Falta correr primero 017_acompanante_cliente.sql';
  end if;
end $$;

alter table public.prendas add column if not exists largo text;
alter table public.prendas drop constraint if exists prendas_talle_valido;
alter table public.prendas drop constraint if exists prendas_largo_valido;
alter table public.prendas drop constraint if exists prendas_color_valido;
alter table public.prendas
  add constraint prendas_talle_valido check (talle in ('nino', 'chico', 'medio', 'grande')),
  add constraint prendas_largo_valido check (largo in ('corto', 'midi', 'largo')),
  add constraint prendas_color_valido check (color in (
    'negro', 'azul', 'plateado', 'verde', 'marron', 'rojo', 'dorado', 'rosa', 'bordo',
    'celeste', 'crudo', 'beige', 'gris', 'amarillo', 'violeta', 'lila', 'fucsia', 'naranja',
    'coral', 'multi', 'blanco', 'animal_print', 'mostaza', 'terracota', 'bronce'));
comment on column public.prendas.talle is 'Opcional: nino (niño/a), chico, medio o grande.';
comment on column public.prendas.largo is 'Opcional: corto, midi o largo.';
comment on column public.prendas.color is 'Opcional: un color de la lista; "multi" si tiene varios.';

-- Se borra la versión anterior: con otra cantidad de datos, Postgres la dejaría conviviendo con la nueva y no sabría cuál usar.
drop function if exists public.alta_prenda(text, text, text, text, text, boolean);
drop function if exists public.alta_prenda(text, text, text, text, text, boolean, text, text, text);
create function public.alta_prenda(
  p_codigo text, p_nombre text, p_area text default null, p_foto_url text default null, p_estado text default 'disponible',
  p_generico boolean default false, p_talle text default null, p_largo text default null, p_color text default null)
returns uuid language plpgsql set search_path = '' as $$
declare v_id uuid; a record;
begin
  if not public.codigo_valido(p_codigo) then
    raise exception 'El código % no es válido: son 7 números y el primero es el área (1 a 5)', p_codigo;
  end if;
  if exists (select 1 from public.prendas where codigo = p_codigo) then
    raise exception 'El código % ya está en el catálogo (%). Usá otra grifa',
      p_codigo, (select nombre from public.prendas where codigo = p_codigo);
  end if;
  select p.nombre, x.reemplazado_en into a
  from public.prenda_codigos_anteriores x join public.prendas p on p.id = x.prenda_id
  where x.codigo = p_codigo;
  if found then
    raise exception 'El código % fue de «%» (grifa reemplazada el %). Usá otra grifa',
      public.ver_codigo(p_codigo), a.nombre, to_char(a.reemplazado_en at time zone 'America/Montevideo', 'DD/MM');
  end if;
  if coalesce(trim(p_nombre), '') = '' then
    raise exception 'Falta el nombre de la prenda';
  end if;
  insert into public.prendas (codigo, nombre, area, foto_url, estado, generico, talle, largo, color)
  values (p_codigo, trim(p_nombre), coalesce(p_area, public.area_de_codigo(p_codigo)), p_foto_url,
          case when p_generico then 'disponible' else p_estado end, p_generico,
          nullif(p_talle, ''), nullif(p_largo, ''), nullif(p_color, ''))
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.alta_prenda(text, text, text, text, text, boolean, text, text, text) from public, anon;
grant execute on function public.alta_prenda(text, text, text, text, text, boolean, text, text, text) to authenticated, service_role;

-- Igual que en 010, salvo talle, largo y color de la prenda nueva.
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

-- La Data API relee las funciones (para que la pantalla encuentre la nueva enseguida).
notify pgrst, 'reload schema';

-- Control: tiene que decir "listo".
select case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'prendas' and column_name = 'largo')
             and (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'alta_prenda') = 1
             and pg_get_functiondef('public.sumar_prenda(uuid, jsonb)'::regprocedure) like '%talle%'
            then 'listo' else 'algo falta' end as talle_largo_color;
