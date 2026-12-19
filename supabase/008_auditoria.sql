-- Sastrería Taya — auditoría básica: quién creó y quién modificó por última vez cada registro (19/12/2026)
-- Se ejecuta después de 001 a 007, en Supabase → SQL Editor. Se puede correr más de una vez. Si algo falla,
-- no se aplica nada. No borra datos.
--
-- Tablas: clientas, prendas, pruebas, alquileres, alquiler_prendas, pagos, dias_cerrados, configuracion, plantillas.
-- Columnas (las que falten):
--   creado_por     quién lo cargó             (perfiles; vacío = vino de la web o es anterior a este script)
--   creado_en      cuándo se cargó
--   modificado_por quién lo cambió por última vez
--   modificado_en  cuándo se cambió por última vez (vacío = nunca se cambió)
-- Las completa un trigger, no la pantalla: lo que venga escrito desde afuera se ignora.
-- pagos.registrado_por y avisos.enviado_por/enviado_en quedan como están.

begin;

-- ─────────────────────────────────────────────────────────────
-- A. La función que completa la auditoría (una para todas las tablas)
--    · Al insertar: creado_por = quien inició sesión (auth.uid()), creado_en = ahora; modificado_* vacíos.
--    · Al cambiar: creado_por y creado_en no se pueden cambiar (vuelven a su valor). Si cambió algún dato de verdad,
--      modificado_por = quien inició sesión y modificado_en = ahora. Si solo se tocaron columnas de auditoría, no se
--      marca nada (así nadie puede "firmar" con otro nombre).
--    · Única excepción: si se borra a alguien del equipo, la base vacía sus referencias ("on delete set null").
--      Ese vaciado se deja pasar (solo cuando esa persona ya no existe), para no dejar nombres de alguien borrado.
--    · Argumentos del trigger: columnas que calcula la base sola y no cuentan como "modificó"
--      (alquiler_prendas.bloqueo, que se recalcula al cambiar el alquiler).
--    auth.uid() sale de la sesión de quien llama, así que también vale dentro de funciones "security definer"
--    (cargar_demo, entregar_alquiler, los "Deshacer"…). Desde el webhook de Cal.com (clave de servidor) y desde el
--    SQL Editor no hay usuaria: queda vacío.
-- ─────────────────────────────────────────────────────────────
create or replace function public.auditoria()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_quien uuid := (select auth.uid());
  v_fuera text[] := array['creado_por', 'creado_en', 'modificado_por', 'modificado_en'] || coalesce(tg_argv::text[], '{}');
begin
  if tg_op = 'INSERT' then
    new.creado_por := v_quien;
    new.creado_en := now();
    new.modificado_por := null;
    new.modificado_en := null;
    return new;
  end if;

  if not (new.creado_por is null and old.creado_por is not null
          and not exists (select 1 from public.perfiles where id = old.creado_por)) then
    new.creado_por := old.creado_por;
  end if;
  new.creado_en := old.creado_en;

  if (to_jsonb(new) - v_fuera) is distinct from (to_jsonb(old) - v_fuera) then
    new.modificado_por := v_quien;
    new.modificado_en := now();
  else
    if not (new.modificado_por is null and old.modificado_por is not null
            and not exists (select 1 from public.perfiles where id = old.modificado_por)) then
      new.modificado_por := old.modificado_por;
    end if;
    new.modificado_en := old.modificado_en;
  end if;
  return new;
end $$;
revoke execute on function public.auditoria() from public, anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- B. Columnas
--    Los triggers se sacan primero, para que completar las filas que ya existen no cuente como "modificó".
-- ─────────────────────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['clientas', 'prendas', 'pruebas', 'alquileres', 'alquiler_prendas', 'pagos',
                           'dias_cerrados', 'configuracion', 'plantillas'] loop
    execute format('drop trigger if exists auditoria on public.%I', t);
  end loop;

  -- prendas y alquiler_prendas no tenían "cuándo": la primera vez se completa con el dato que ya había
  -- (prendas.alta_en; para las prendas de un alquiler, cuándo se creó el alquiler).
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'prendas' and column_name = 'creado_en') then
    alter table public.prendas add column creado_en timestamptz not null default now();
    update public.prendas set creado_en = alta_en;
  end if;
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'alquiler_prendas' and column_name = 'creado_en') then
    alter table public.alquiler_prendas add column creado_en timestamptz not null default now();
    update public.alquiler_prendas ap set creado_en = a.creado_en from public.alquileres a where a.id = ap.alquiler_id;
  end if;

  foreach t in array array['clientas', 'prendas', 'pruebas', 'alquileres', 'alquiler_prendas', 'pagos',
                           'dias_cerrados', 'configuracion', 'plantillas'] loop
    -- clientas, pruebas y alquileres ya tenían creado_en: queda como está. En las demás, las filas que ya
    -- existen quedan con la hora en que se corre este script (salvo prendas y alquiler_prendas, arriba).
    execute format('alter table public.%I add column if not exists creado_en timestamptz not null default now()', t);
    execute format('alter table public.%I add column if not exists creado_por uuid references public.perfiles (id) on delete set null', t);
    execute format('alter table public.%I add column if not exists modificado_por uuid references public.perfiles (id) on delete set null', t);
    execute format('alter table public.%I add column if not exists modificado_en timestamptz', t);

    execute format($c$comment on column public.%I.creado_por is
      'Quién lo cargó (lo pone el trigger auditoria con auth.uid(); lo que mande la pantalla se ignora). Vacío: se cargó sin usuaria (SQL Editor o servidor) o es anterior a 008_auditoria.sql.'$c$, t);
    execute format($c$comment on column public.%I.creado_en is 'Cuándo se cargó (lo pone el trigger auditoria).'$c$, t);
    execute format($c$comment on column public.%I.modificado_por is
      'Quién cambió algún dato por última vez (trigger auditoria). Vacío con modificado_en: lo cambió el servidor o el SQL Editor.'$c$, t);
    execute format($c$comment on column public.%I.modificado_en is 'Cuándo se cambió algún dato por última vez. Vacío: nunca se cambió.'$c$, t);
  end loop;
end $$;

-- Lo que llega del webhook de Cal.com (Edge Function con la clave de servidor) no tiene usuaria: creado_por vacío.
comment on column public.clientas.creado_por is
  'Quién la cargó (trigger auditoria con auth.uid(); lo que mande la pantalla se ignora). Vacío = vino de la web (reserva de Cal.com por el webhook cal-webhook), del SQL Editor, o es anterior a 008_auditoria.sql.';
comment on column public.pruebas.creado_por is
  'Quién la anotó (trigger auditoria con auth.uid(); lo que mande la pantalla se ignora). Vacío = vino de la web (reserva de Cal.com por el webhook cal-webhook), del SQL Editor, o es anterior a 008_auditoria.sql.';
comment on column public.pruebas.modificado_por is
  'Quién la cambió por última vez (trigger auditoria). Vacío con modificado_en = la cambió la web (Cal.com: reprogramó o canceló) o el SQL Editor.';

-- ─────────────────────────────────────────────────────────────
-- C. Triggers
-- ─────────────────────────────────────────────────────────────
create trigger auditoria before insert or update on public.clientas for each row execute function public.auditoria();
create trigger auditoria before insert or update on public.prendas for each row execute function public.auditoria();
create trigger auditoria before insert or update on public.pruebas for each row execute function public.auditoria();
create trigger auditoria before insert or update on public.alquileres for each row execute function public.auditoria();
create trigger auditoria before insert or update on public.alquiler_prendas
  for each row execute function public.auditoria('bloqueo');
create trigger auditoria before insert or update on public.pagos for each row execute function public.auditoria();
create trigger auditoria before insert or update on public.dias_cerrados for each row execute function public.auditoria();
create trigger auditoria before insert or update on public.configuracion for each row execute function public.auditoria();
create trigger auditoria before insert or update on public.plantillas for each row execute function public.auditoria();

-- ─────────────────────────────────────────────────────────────
-- D. Índices para buscar lo que cargó cada usuaria
-- ─────────────────────────────────────────────────────────────
create index if not exists clientas_creado_por on public.clientas (creado_por);
create index if not exists pruebas_creado_por on public.pruebas (creado_por);
create index if not exists alquileres_creado_por on public.alquileres (creado_por);

commit;

-- Control: 9 tablas, cada una con sus 4 columnas y el trigger "auditoria".
select c.relname as tabla,
       (select count(*) from information_schema.columns k where k.table_schema = 'public' and k.table_name = c.relname
          and k.column_name in ('creado_por', 'creado_en', 'modificado_por', 'modificado_en')) as columnas,
       exists (select 1 from pg_trigger g where g.tgrelid = c.oid and g.tgname = 'auditoria') as trigger
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('clientas', 'prendas', 'pruebas', 'alquileres', 'alquiler_prendas', 'pagos',
                                             'dias_cerrados', 'configuracion', 'plantillas')
order by 1;
