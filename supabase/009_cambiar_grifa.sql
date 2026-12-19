-- Sastrería Taya — cambiar la grifa (código de 7 números) de una prenda que la perdió o se le deterioró (19/12/2026)
-- Se ejecuta después de 001 a 008, en Supabase → SQL Editor. Se puede correr más de una vez. Si algo falla,
-- no se aplica nada. No borra datos.
--
-- · prenda_codigos_anteriores: los códigos que tuvo cada prenda, con el motivo, quién y cuándo.
-- · cambiar_codigo_prenda(): guarda el código actual como anterior y pone el nuevo, en un solo paso.
-- · Un código que fue de una prenda no se vuelve a usar (una grifa perdida puede aparecer): lo controlan
--   cambiar_codigo_prenda, alta_prenda y un trigger en prendas (también para lo que llegue por otro lado).
-- · El código de una prenda ya no se puede cambiar con un "update" directo: solo con cambiar_codigo_prenda,
--   así siempre queda el anterior guardado.
-- · Los alquileres, pagos y mensajes apuntan a la prenda (prenda_id), no al código: siguen igual.
-- · prendas.codigo_viejo (referencias de la web, VM-02…) no se toca: es otra cosa.

begin;

do $$
begin
  if to_regprocedure('public.auditoria()') is null then
    raise exception 'Falta la auditoría: corré primero 008_auditoria.sql y después este script';
  end if;
end $$;

-- 1 000 123 (para los mensajes; igual que verCodigo en js/codigo.js)
create or replace function public.ver_codigo(codigo text)
returns text language sql immutable set search_path = '' as $$
  select left(codigo, 1) || ' ' || substr(codigo, 2, 3) || ' ' || substr(codigo, 5, 3);
$$;
revoke execute on function public.ver_codigo(text) from public, anon;
grant execute on function public.ver_codigo(text) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- A. Tabla de códigos anteriores
--    Un código aparece una sola vez (unique): no se puede volver a usar.
--    Si se borra la prenda (por ejemplo, al cargar la demostración) se borran sus códigos anteriores.
-- ─────────────────────────────────────────────────────────────
create table if not exists public.prenda_codigos_anteriores (
  id              uuid primary key default gen_random_uuid(),
  prenda_id       uuid not null references public.prendas (id) on delete cascade,
  codigo          text not null unique check (public.codigo_valido(codigo)),
  motivo          text not null check (motivo in ('perdida', 'deteriorada', 'otro')),
  nota            text,
  reemplazado_por uuid references public.perfiles (id) on delete set null,
  reemplazado_en  timestamptz not null default now()
);
comment on table public.prenda_codigos_anteriores is
  'Códigos de grifa que tuvo cada prenda antes del actual (grifa perdida o deteriorada). Se carga solo con cambiar_codigo_prenda. Un código que está acá no se vuelve a usar.';
comment on column public.prenda_codigos_anteriores.reemplazado_por is 'Quién cambió la grifa (auth.uid() dentro de cambiar_codigo_prenda).';

create index if not exists prenda_codigos_anteriores_prenda on public.prenda_codigos_anteriores (prenda_id);

-- Auditoría (008): mismas columnas y mismo trigger que las demás tablas.
alter table public.prenda_codigos_anteriores add column if not exists creado_en timestamptz not null default now();
alter table public.prenda_codigos_anteriores add column if not exists creado_por uuid references public.perfiles (id) on delete set null;
alter table public.prenda_codigos_anteriores add column if not exists modificado_por uuid references public.perfiles (id) on delete set null;
alter table public.prenda_codigos_anteriores add column if not exists modificado_en timestamptz;
drop trigger if exists auditoria on public.prenda_codigos_anteriores;
create trigger auditoria before insert or update on public.prenda_codigos_anteriores
  for each row execute function public.auditoria();

-- Acceso: el equipo lo lee; nadie lo escribe desde la pantalla (solo la función de abajo). Borrar: administración.
alter table public.prenda_codigos_anteriores enable row level security;
revoke all on public.prenda_codigos_anteriores from anon, authenticated;
grant select, delete on public.prenda_codigos_anteriores to authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on public.prenda_codigos_anteriores to service_role;
  end if;
end $$;
drop policy if exists "equipo lee" on public.prenda_codigos_anteriores;
create policy "equipo lee" on public.prenda_codigos_anteriores for select to authenticated using ((select public.es_equipo()));
drop policy if exists "administracion borra" on public.prenda_codigos_anteriores;
create policy "administracion borra" on public.prenda_codigos_anteriores for delete to authenticated
  using ((select public.tiene_rol('administracion')));

-- ─────────────────────────────────────────────────────────────
-- B. Control en prendas (vale para la pantalla, las funciones y lo que llegue por otro lado)
--    · Al dar de alta o cambiar el código: no puede ser un código anterior de ninguna prenda.
--    · El código solo cambia con cambiar_codigo_prenda (que avisa con una marca que dura solo esa transacción).
-- ─────────────────────────────────────────────────────────────
create or replace function public.controlar_codigo_prenda()
returns trigger language plpgsql set search_path = '' as $$
declare a record;
begin
  if tg_op = 'UPDATE' then
    if new.codigo is not distinct from old.codigo then return new; end if;
    if coalesce(current_setting('taya.cambiar_codigo', true), '') <> new.id::text then
      raise exception 'El código de una prenda se cambia con «Cambiar grifa», así queda guardado el anterior';
    end if;
  end if;
  select p.nombre, x.reemplazado_en into a
  from public.prenda_codigos_anteriores x join public.prendas p on p.id = x.prenda_id
  where x.codigo = new.codigo;
  if found then
    raise exception 'El código % fue de «%» (grifa reemplazada el %). Usá otra grifa',
      public.ver_codigo(new.codigo), a.nombre, to_char(a.reemplazado_en at time zone 'America/Montevideo', 'DD/MM');
  end if;
  return new;
end $$;
revoke execute on function public.controlar_codigo_prenda() from public, anon, authenticated;
drop trigger if exists prendas_codigo on public.prendas;
create trigger prendas_codigo before insert or update of codigo on public.prendas
  for each row execute function public.controlar_codigo_prenda();

-- ─────────────────────────────────────────────────────────────
-- C. Cambiar la grifa
--    Cualquier estado de la prenda (también alquilada, en la trastienda o en tintorería). No cambia el área
--    aunque la primera cifra sea de otra bolsa (igual que en el alta). Devuelve el código nuevo.
--    "security definer": la tabla de anteriores no se puede escribir desde la pantalla; por eso controla
--    el permiso adentro (puede_atender) y usa nombres completos (search_path vacío).
-- ─────────────────────────────────────────────────────────────
create or replace function public.cambiar_codigo_prenda(p_prenda uuid, p_codigo_nuevo text, p_motivo text, p_nota text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_prenda record;
  v_otra record;
  v_codigo text := regexp_replace(coalesce(p_codigo_nuevo, ''), '\D', '', 'g');
begin
  if not public.puede_atender() then raise exception 'No tenés permiso para esto'; end if;

  select id, codigo, nombre into v_prenda from public.prendas where id = p_prenda for update;
  if not found then raise exception 'No encontré esa prenda'; end if;

  if not public.codigo_valido(v_codigo) then
    raise exception 'El código % no es válido: son 7 números y el primero es el área (1 a 5)', coalesce(nullif(v_codigo, ''), p_codigo_nuevo);
  end if;
  if v_codigo = v_prenda.codigo then
    raise exception 'La prenda ya tiene el código %', public.ver_codigo(v_codigo);
  end if;
  if p_motivo is null or p_motivo not in ('perdida', 'deteriorada', 'otro') then
    raise exception 'Elegí el motivo: perdida, deteriorada u otro';
  end if;

  select nombre into v_otra from public.prendas where codigo = v_codigo;
  if found then
    raise exception 'El código % ya es de «%»', public.ver_codigo(v_codigo), v_otra.nombre;
  end if;
  select p.nombre, x.reemplazado_en into v_otra
  from public.prenda_codigos_anteriores x join public.prendas p on p.id = x.prenda_id
  where x.codigo = v_codigo;
  if found then
    raise exception 'El código % fue de «%» (grifa reemplazada el %)',
      public.ver_codigo(v_codigo), v_otra.nombre, to_char(v_otra.reemplazado_en at time zone 'America/Montevideo', 'DD/MM');
  end if;

  insert into public.prenda_codigos_anteriores (prenda_id, codigo, motivo, nota, reemplazado_por, reemplazado_en)
  values (v_prenda.id, v_prenda.codigo, p_motivo, nullif(trim(p_nota), ''), (select auth.uid()), now());

  perform set_config('taya.cambiar_codigo', v_prenda.id::text, true);
  update public.prendas set codigo = v_codigo where id = v_prenda.id;
  perform set_config('taya.cambiar_codigo', '', true);
  return v_codigo;
exception
  -- Dos personas usando el mismo código nuevo al mismo tiempo: lo frena la base (unique) con este mensaje.
  when unique_violation then
    raise exception 'El código % se acaba de usar en otra prenda. Usá otra grifa', public.ver_codigo(v_codigo);
end $$;
revoke execute on function public.cambiar_codigo_prenda(uuid, text, text, text) from public, anon;
grant execute on function public.cambiar_codigo_prenda(uuid, text, text, text) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- D. alta_prenda (001) también rechaza un código anterior, con mensaje claro.
--    Igual que antes en todo lo demás; ahora con search_path vacío y nombres completos.
-- ─────────────────────────────────────────────────────────────
create or replace function public.alta_prenda(
  p_codigo text, p_nombre text, p_area text default null, p_foto_url text default null, p_estado text default 'disponible',
  p_generico boolean default false)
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
  insert into public.prendas (codigo, nombre, area, foto_url, estado, generico)
  values (p_codigo, trim(p_nombre), coalesce(p_area, public.area_de_codigo(p_codigo)), p_foto_url,
          case when p_generico then 'disponible' else p_estado end, p_generico)
  returning id into v_id;
  return v_id;
end $$;

commit;

-- Control: tiene que dar una fila con todo en true.
select to_regclass('public.prenda_codigos_anteriores') is not null as tabla,
       to_regprocedure('public.cambiar_codigo_prenda(uuid, text, text, text)') is not null as funcion,
       exists (select 1 from pg_trigger where tgname = 'prendas_codigo' and tgrelid = 'public.prendas'::regclass) as control_en_prendas,
       exists (select 1 from pg_trigger where tgname = 'auditoria' and tgrelid = 'public.prenda_codigos_anteriores'::regclass) as auditoria;
