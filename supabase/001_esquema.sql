-- Sastrería Taya — esquema del back-office (etapa 4: inventario y "Hoy"; base para la etapa 5)
-- Se pega en Supabase → SQL Editor y se ejecuta una sola vez en un proyecto vacío.
-- Todo es texto en español para que Ale pueda leerlo. Zona horaria del negocio: America/Montevideo.
--
-- Decisiones que refleja (ver CLAUDE.md):
--  * Prendas identificadas por un CÓDIGO NUMÉRICO de 7 cifras (6 + dígito de control) que se escribe con el teclado.
--    El dígito de control detecta casi todos los errores de tipeo (un número cambiado o dos vecinos invertidos).
--  * Sin QR por ahora.
--  * Los mensajes a las clientas los mandan María o Nazarena A MANO, desde su WhatsApp personal.
--    La base solo calcula qué hay que avisar hoy (vista avisos_de_hoy) y guarda quién lo mandó (tabla avisos).
--  * Seguridad: todas las tablas con Row Level Security; solo el equipo con sesión iniciada ve datos.

-- ─────────────────────────────────────────────────────────────
-- 1. Código de prenda con dígito de control (algoritmo de Luhn, el de las tarjetas)
-- ─────────────────────────────────────────────────────────────

-- Calcula el dígito de control de las 6 primeras cifras.
create or replace function public.digito_control(base text)
returns int language plpgsql immutable as $$
declare
  suma int := 0;
  d int;
  i int;
begin
  if base !~ '^[0-9]{6}$' then
    raise exception 'La base del código debe tener 6 cifras: %', base;
  end if;
  for i in 0..5 loop
    d := substr(base, 6 - i, 1)::int;          -- de derecha a izquierda
    if i % 2 = 0 then                           -- se duplica una cifra sí y otra no
      d := d * 2;
      if d > 9 then d := d - 9; end if;
    end if;
    suma := suma + d;
  end loop;
  return (10 - suma % 10) % 10;
end $$;

-- ¿Es válido un código de 7 cifras?
create or replace function public.codigo_valido(codigo text)
returns boolean language sql immutable as $$
  select codigo ~ '^[0-9]{7}$'
     and public.digito_control(left(codigo, 6)) = right(codigo, 1)::int;
$$;

-- Numeración correlativa: 100001, 100002… (la base nunca empieza con 0, así no se pierden ceros al escribir)
create sequence if not exists public.prenda_numero start 100001;

-- Devuelve el próximo código libre, ya con su dígito de control (ej.: 1000017).
create or replace function public.siguiente_codigo()
returns text language sql as $$
  with n as (select nextval('public.prenda_numero')::text as base)
  select base || public.digito_control(base)::text from n;
$$;

-- ─────────────────────────────────────────────────────────────
-- 2. Equipo y roles
-- ─────────────────────────────────────────────────────────────

-- Cada persona del equipo inicia sesión con Supabase Auth; su ficha vive acá.
create table public.perfiles (
  id        uuid primary key references auth.users (id) on delete cascade,
  nombre    text not null,                       -- "María", "Nazarena": firma los mensajes
  activo    boolean not null default true,
  creado_en timestamptz not null default now()
);

-- Una persona puede tener más de un rol.
create table public.perfil_roles (
  perfil_id uuid not null references public.perfiles (id) on delete cascade,
  rol       text not null check (rol in ('administracion', 'atencion', 'arreglos')),
  primary key (perfil_id, rol)
);

-- Ayudas para las reglas de acceso (security definer: leen perfiles sin chocar con su propia regla).
create or replace function public.es_equipo()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where id = auth.uid() and activo);
$$;

create or replace function public.tiene_rol(r text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from perfil_roles pr join perfiles p on p.id = pr.perfil_id
    where pr.perfil_id = auth.uid() and p.activo and pr.rol = r
  );
$$;

-- ─────────────────────────────────────────────────────────────
-- 3. Configuración del local (una sola fila)
-- ─────────────────────────────────────────────────────────────

create table public.configuracion (
  id                   boolean primary key default true check (id),   -- impide una segunda fila
  duracion_prueba_min  int not null default 30 check (duracion_prueba_min between 10 and 120),
  probadores           int not null default 2  check (probadores between 1 and 10),
  dias_tintoreria      int not null default 2  check (dias_tintoreria between 0 and 14),
  horario              jsonb not null default
    '[{"desde":"10:00","hasta":"12:00"},{"desde":"16:00","hasta":"19:30"}]',
  dias_abiertos        int[] not null default '{1,2,3,4,5,6}'           -- 1 = lunes … 6 = sábado (0 = domingo)
);
insert into public.configuracion default values;

-- Feriados y cierres puntuales.
create table public.dias_cerrados (
  fecha  date primary key,
  motivo text not null
);
insert into public.dias_cerrados (fecha, motivo) values
  ('2026-12-25', 'Navidad'),
  ('2027-01-01', 'Año Nuevo');

-- Próximo día en que el local abre (para mandar los recordatorios el día hábil anterior).
create or replace function public.siguiente_dia_abierto(d date)
returns date language plpgsql stable as $$
declare
  x date := d + 1;
  abiertos int[];
begin
  select dias_abiertos into abiertos from public.configuracion;
  while not (extract(dow from x)::int = any (abiertos))
        or exists (select 1 from public.dias_cerrados where fecha = x) loop
    x := x + 1;
  end loop;
  return x;
end $$;

-- Hoy, en la hora de Uruguay (el servidor de Supabase está en UTC).
create or replace function public.hoy_uy()
returns date language sql stable as $$
  select (now() at time zone 'America/Montevideo')::date;
$$;

-- ─────────────────────────────────────────────────────────────
-- 4. Clientas
-- ─────────────────────────────────────────────────────────────

create table public.clientas (
  id            uuid primary key default gen_random_uuid(),
  nombre        text not null check (length(nombre) between 1 and 80),
  apellido      text check (length(apellido) <= 80),
  celular       text not null check (celular ~ '^\+[0-9]{8,15}$'),   -- formato internacional: +59899123456
  correo        text check (correo is null or correo ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  ci            text,                -- solo al firmar el alquiler
  direccion     text,                -- solo al firmar el alquiler
  cumple_dia    int check (cumple_dia between 1 and 31),      -- sin año
  cumple_mes    int check (cumple_mes between 1 and 12),
  acepta_promos boolean not null default false,               -- consentimiento aparte, nunca marcado de antemano
  acepta_promos_en timestamptz,
  notas         text,
  creado_en     timestamptz not null default now()
);
create index clientas_celular on public.clientas (celular);

-- ─────────────────────────────────────────────────────────────
-- 5. Prendas (inventario)
-- ─────────────────────────────────────────────────────────────

create table public.prendas (
  id            uuid primary key default gen_random_uuid(),
  codigo        text not null unique check (public.codigo_valido(codigo)),
  codigo_viejo  text,                -- referencia interna anterior (VM-02…)
  nombre        text not null,       -- "Vestido largo verde esmeralda"
  area          text not null check (area in ('mujer', 'hombre', 'nina', 'nino', 'accesorio')),
  tipo          text,                -- "vestido largo", "traje", "moño"… (lista libre por ahora)
  talle         text,
  color         text,
  descripcion   text,                -- se completa después del alta
  foto_url      text,                -- Supabase Storage
  estado        text not null default 'disponible'
                check (estado in ('disponible', 'en_trastienda', 'alquilada', 'tintoreria', 'arreglo', 'baja')),
                -- en_trastienda: elegida en la prueba, apartada para ajustes y entrega
  disponible_desde date,             -- cuando vuelve de tintorería
  publicacion   text not null default 'sin_publicar'
                check (publicacion in ('sin_publicar', 'propuesta_lista', 'publicada')),
  notas         text,                -- bloc libre
  alta_en       timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────
-- 6. Pruebas (citas): vienen de Cal.com o se anotan en el local
-- ─────────────────────────────────────────────────────────────

create table public.pruebas (
  id          uuid primary key default gen_random_uuid(),
  clienta_id  uuid not null references public.clientas (id),
  inicio      timestamptz not null,
  origen      text not null default 'cal_com' check (origen in ('cal_com', 'local', 'telefono')),
  cal_uid     text unique,           -- identificador de la reserva en Cal.com (para el webhook, más adelante)
  estado      text not null default 'agendada'
              check (estado in ('agendada', 'vino', 'no_vino', 'cancelada')),
  notas       text,                  -- "Quiero probarme…", ocasión
  creado_en   timestamptz not null default now()
);
create index pruebas_inicio on public.pruebas (inicio);

-- ─────────────────────────────────────────────────────────────
-- 7. Alquileres, sus prendas y los pagos
-- ─────────────────────────────────────────────────────────────

create table public.alquileres (
  id               uuid primary key default gen_random_uuid(),
  clienta_id       uuid not null references public.clientas (id),
  prueba_id        uuid references public.pruebas (id),
  tipo_evento      text,             -- no obligatorio
  fecha_evento     date,
  fecha_retiro     date not null,
  fecha_devolucion date not null,
  estado           text not null default 'reservado'
                   check (estado in ('reservado', 'listo', 'retirado', 'devuelto', 'cancelado')),
                   -- reservado: seña cobrada, prendas en la trastienda esperando ajustes
                   -- listo: ajustes hechos, se puede retirar
  precio           int not null default 0 check (precio >= 0),   -- pesos uruguayos, sin centésimos
  notas            text,
  retirado_en      timestamptz,      -- cuándo se entregó
  devuelto_en      timestamptz,      -- cuándo volvió
  creado_en        timestamptz not null default now(),
  check (fecha_devolucion >= fecha_retiro)
);
create index alquileres_retiro on public.alquileres (fecha_retiro);
create index alquileres_devolucion on public.alquileres (fecha_devolucion);

create table public.alquiler_prendas (
  alquiler_id uuid not null references public.alquileres (id) on delete cascade,
  prenda_id   uuid not null references public.prendas (id),
  arreglos    text,                  -- "Subir ruedo 3 cm"; si tiene texto, la prenda lleva AJUSTES
  arreglos_hechos boolean not null default false,
  primary key (alquiler_id, prenda_id)
);

create table public.pagos (
  id          uuid primary key default gen_random_uuid(),
  alquiler_id uuid not null references public.alquileres (id) on delete cascade,
  fecha       date not null default public.hoy_uy(),
  monto       int not null check (monto > 0),
  tipo        text not null check (tipo in ('sena', 'saldo', 'otro')),
  medio       text not null default 'efectivo' check (medio in ('efectivo', 'transferencia', 'tarjeta', 'otro')),
  registrado_por uuid references public.perfiles (id) default auth.uid()
);

-- Saldo de cada alquiler.
create view public.alquileres_saldo with (security_invoker = true) as
select a.id as alquiler_id,
       a.precio,
       coalesce(sum(p.monto), 0)::int as pagado,
       (a.precio - coalesce(sum(p.monto), 0))::int as saldo
from public.alquileres a
left join public.pagos p on p.alquiler_id = a.id
group by a.id;

-- ─────────────────────────────────────────────────────────────
-- 8. Mensajes: plantillas, avisos del día y registro de lo enviado
-- ─────────────────────────────────────────────────────────────

-- Textos base. Variables: {nombre} {quien} {dia} {hora} {prenda} {retiro}. Se editan antes de mandar.
create table public.plantillas (
  tipo   text primary key check (tipo in ('recordatorio_prueba', 'prenda_lista', 'recordatorio_devolucion', 'devolucion_atrasada')),
  titulo text not null,
  texto  text not null
);
insert into public.plantillas (tipo, titulo, texto) values
  ('recordatorio_prueba', 'Recordatorio de prueba',
   'Hola {nombre}, ¿cómo estás? Te escribe {quien}, de Sastrería Taya. Te recuerdo que {dia} a las {hora} te esperamos para tu prueba en calle Rivera. Si no podés venir, avisame por acá y lo cambiamos.'),
  ('prenda_lista', 'Prenda lista para retirar',
   'Hola {nombre}, te escribe {quien}, de Sastrería Taya. Ya está todo pronto para que retires tu {prenda}, con los ajustes hechos. Tenemos agendado el retiro para {retiro}. Te esperamos de lunes a sábado, de 10 a 12 y de 16 a 19:30.'),
  ('recordatorio_devolucion', 'Recordatorio de devolución',
   'Hola {nombre}, ¿cómo estuvo la fiesta? Te escribe {quien}, de Sastrería Taya. Te recuerdo que {dia} es el día para devolver tu {prenda}. Cualquier cosa, escribime.'),
  ('devolucion_atrasada', 'Devolución atrasada',
   'Hola {nombre}, te escribe {quien}, de Sastrería Taya. Todavía no recibimos tu {prenda}, que era para devolver {dia}. ¿Cuándo te queda bien traerla?');

-- Registro: cada aviso que alguien mandó (o decidió no mandar).
create table public.avisos (
  id          uuid primary key default gen_random_uuid(),
  tipo        text not null references public.plantillas (tipo),
  prueba_id   uuid references public.pruebas (id) on delete cascade,
  alquiler_id uuid references public.alquileres (id) on delete cascade,
  clienta_id  uuid not null references public.clientas (id),
  para_dia    date not null default public.hoy_uy(),
  estado      text not null check (estado in ('enviado', 'omitido')),
  texto       text,                  -- el texto tal como se mandó
  enviado_por uuid references public.perfiles (id) default auth.uid(),
  enviado_en  timestamptz not null default now(),
  referencia  uuid generated always as (coalesce(prueba_id, alquiler_id)) stored,
  check ((prueba_id is null) <> (alquiler_id is null)),
  unique (tipo, referencia, para_dia)
);

-- Lo que hay que avisar HOY y todavía nadie avisó. La pantalla "Hoy" lee esta vista.
--  * recordatorio_prueba: pruebas del próximo día abierto (un sábado recuerda las del lunes).
--  * prenda_lista: alquileres con los ajustes hechos que todavía no se avisaron.
--  * recordatorio_devolucion: devoluciones del próximo día abierto.
--  * devolucion_atrasada: devoluciones vencidas; se puede volver a avisar otro día.
create view public.avisos_de_hoy with (security_invoker = true) as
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
where a.estado = 'listo'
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
                  where v.tipo = 'devolucion_atrasada' and v.referencia = a.id and v.para_dia = dia.hoy);

-- ─────────────────────────────────────────────────────────────
-- 9. Los pasos del flujo, como funciones (cada una hace todo o nada)
--    Corren con los permisos de quien las llama: las reglas de acceso siguen valiendo.
--    Ver el mapa en backoffice/mapa.html.
-- ─────────────────────────────────────────────────────────────

-- Anotar una prueba en el local (clienta extra que entra en un turno). Si el celular ya existe, usa esa clienta.
create or replace function public.anotar_prueba(
  p_nombre text, p_celular text, p_inicio timestamptz, p_apellido text default null, p_notas text default null)
returns uuid language plpgsql set search_path = public as $$
declare v_clienta uuid; v_prueba uuid;
begin
  select id into v_clienta from clientas where celular = p_celular order by creado_en limit 1;
  if v_clienta is null then
    insert into clientas (nombre, apellido, celular)
    values (trim(p_nombre), nullif(trim(p_apellido), ''), p_celular) returning id into v_clienta;
  end if;
  insert into pruebas (clienta_id, inicio, origen, estado, notas)
  values (v_clienta, p_inicio, 'local', 'agendada', nullif(trim(p_notas), '')) returning id into v_prueba;
  return v_prueba;
end $$;

-- Crear el alquiler al terminar la prueba. Recibe un JSON:
-- { clienta_id, prueba_id, tipo_evento, fecha_evento, fecha_retiro, fecha_devolucion, precio, sena, medio,
--   prendas: [ { prenda_id, arreglos } | { nueva: { nombre, area, foto_url }, arreglos } ] }
-- Una prenda "nueva" se da de alta acá mismo, con el próximo código (es su primer alquiler).
-- Las prendas pasan a la trastienda. Sin ajustes, el alquiler queda "listo" directamente.
create or replace function public.crear_alquiler(p jsonb)
returns uuid language plpgsql set search_path = public as $$
declare
  v_id uuid; v_item jsonb; v_prenda uuid; v_pendientes boolean; v_sena int;
  v_retiro date := (p->>'fecha_retiro')::date;
  v_devolucion date := (p->>'fecha_devolucion')::date;
  v_tintoreria int;
begin
  if jsonb_array_length(coalesce(p->'prendas', '[]')) = 0 then
    raise exception 'El alquiler necesita al menos una prenda';
  end if;
  -- La seña es obligatoria para apartar la prenda (confirmado por María y Nazarena, 06/12/2026).
  v_sena := coalesce((p->>'sena')::int, 0);
  if v_sena <= 0 then
    raise exception 'Falta la seña: es obligatoria para apartar la prenda';
  end if;
  if coalesce((p->>'precio')::int, 0) < v_sena then
    raise exception 'La seña no puede ser mayor que el precio';
  end if;
  select dias_tintoreria into v_tintoreria from configuracion;
  select coalesce(bool_or(coalesce(trim(x->>'arreglos'), '') <> ''), false) into v_pendientes
  from jsonb_array_elements(p->'prendas') x;

  insert into alquileres (clienta_id, prueba_id, tipo_evento, fecha_evento, fecha_retiro, fecha_devolucion, estado, precio, notas)
  values ((p->>'clienta_id')::uuid, (p->>'prueba_id')::uuid, nullif(p->>'tipo_evento', ''), (p->>'fecha_evento')::date,
          v_retiro, v_devolucion, case when v_pendientes then 'reservado' else 'listo' end,
          coalesce((p->>'precio')::int, 0), nullif(p->>'notas', ''))
  returning id into v_id;

  for v_item in select * from jsonb_array_elements(p->'prendas') loop
    if v_item ? 'nueva' then
      insert into prendas (codigo, nombre, area, foto_url, estado)
      values (siguiente_codigo(), v_item->'nueva'->>'nombre', v_item->'nueva'->>'area', v_item->'nueva'->>'foto_url', 'en_trastienda')
      returning id into v_prenda;
    else
      v_prenda := (v_item->>'prenda_id')::uuid;
      -- ¿Ya está comprometida en esas fechas (contando los días de tintorería)?
      if exists (
        select 1 from alquiler_prendas ap join alquileres a on a.id = ap.alquiler_id
        where ap.prenda_id = v_prenda and a.estado in ('reservado', 'listo', 'retirado')
          and daterange(a.fecha_retiro, a.fecha_devolucion + v_tintoreria, '[]') && daterange(v_retiro, v_devolucion, '[]')
      ) then
        raise exception 'La prenda % ya está alquilada en esas fechas', (select codigo from prendas where id = v_prenda);
      end if;
      if (select estado from prendas where id = v_prenda) in ('baja', 'arreglo') then
        raise exception 'La prenda % no se puede alquilar ahora', (select codigo from prendas where id = v_prenda);
      end if;
      -- Si hoy está libre, pasa a la trastienda; si está afuera (reservada para más adelante), queda como está.
      update prendas set estado = 'en_trastienda', disponible_desde = null
      where id = v_prenda and estado in ('disponible', 'tintoreria');
    end if;
    insert into alquiler_prendas (alquiler_id, prenda_id, arreglos)
    values (v_id, v_prenda, nullif(trim(v_item->>'arreglos'), ''));
  end loop;

  insert into pagos (alquiler_id, monto, tipo, medio) values (v_id, v_sena, 'sena', coalesce(p->>'medio', 'efectivo'));
  if p->>'prueba_id' is not null then
    update pruebas set estado = 'vino' where id = (p->>'prueba_id')::uuid;
  end if;
  -- Sin ajustes no hace falta el aviso de "prenda lista": queda registrado como no enviado.
  if not v_pendientes then
    insert into avisos (tipo, alquiler_id, clienta_id, estado, texto)
    values ('prenda_lista', v_id, (p->>'clienta_id')::uuid, 'omitido', 'Sin ajustes');
  end if;
  return v_id;
end $$;

-- Marcar un ajuste como hecho (o deshacerlo). Cuando no queda ninguno pendiente, el alquiler pasa a "listo"
-- y aparece el mensaje "Prenda lista para retirar".
create or replace function public.marcar_ajuste(p_alquiler uuid, p_prenda uuid, p_hecho boolean default true)
returns text language plpgsql set search_path = public as $$
declare v_estado text;
begin
  update alquiler_prendas set arreglos_hechos = p_hecho where alquiler_id = p_alquiler and prenda_id = p_prenda;
  update alquileres set estado = case when exists (
      select 1 from alquiler_prendas where alquiler_id = p_alquiler and arreglos is not null and not arreglos_hechos)
    then 'reservado' else 'listo' end
  where id = p_alquiler and estado in ('reservado', 'listo')
  returning estado into v_estado;
  return v_estado;
end $$;

-- Entregar: el alquiler pasa a "retirado", las prendas a "alquilada" y, si se cobró, se registra el saldo.
create or replace function public.entregar_alquiler(p_alquiler uuid, p_cobrar_saldo boolean, p_medio text default 'efectivo')
returns void language plpgsql set search_path = public as $$
declare v_saldo int;
begin
  update alquileres set estado = 'retirado', retirado_en = now()
  where id = p_alquiler and estado in ('reservado', 'listo');
  if not found then raise exception 'Ese alquiler no está para entregar'; end if;
  update prendas set estado = 'alquilada'
  where id in (select prenda_id from alquiler_prendas where alquiler_id = p_alquiler);
  select saldo into v_saldo from alquileres_saldo where alquiler_id = p_alquiler;
  if p_cobrar_saldo and v_saldo > 0 then
    insert into pagos (alquiler_id, monto, tipo, medio) values (p_alquiler, v_saldo, 'saldo', p_medio);
  end if;
end $$;

-- Recibir una devolución: las prendas van a tintorería (vuelven en N días) o quedan disponibles.
create or replace function public.registrar_devolucion(p_alquiler uuid, p_destino text)
returns void language plpgsql set search_path = public as $$
begin
  if p_destino not in ('tintoreria', 'disponible') then
    raise exception 'Destino inválido: %', p_destino;
  end if;
  update alquileres set estado = 'devuelto', devuelto_en = now() where id = p_alquiler and estado = 'retirado';
  if not found then raise exception 'Ese alquiler no está afuera'; end if;
  update prendas set
    estado = p_destino,
    disponible_desde = case when p_destino = 'tintoreria'
                            then hoy_uy() + (select dias_tintoreria from configuracion) end
  where id in (select prenda_id from alquiler_prendas where alquiler_id = p_alquiler);
end $$;

-- Volvió de tintorería: queda disponible.
create or replace function public.volver_de_tintoreria(p_prenda uuid)
returns void language plpgsql set search_path = public as $$
begin
  update prendas set estado = 'disponible', disponible_desde = null where id = p_prenda and estado = 'tintoreria';
  if not found then raise exception 'Esa prenda no está en tintorería'; end if;
end $$;

-- ─────────────────────────────────────────────────────────────
-- 10. Seguridad (Row Level Security)
--    Sin sesión del equipo no se ve nada. Borrar, solo administración.
--    La clave "anon" del front no alcanza para leer datos: hace falta iniciar sesión.
-- ─────────────────────────────────────────────────────────────

do $$
declare t text;
begin
  foreach t in array array['clientas', 'prendas', 'pruebas', 'alquileres', 'alquiler_prendas', 'pagos', 'avisos', 'dias_cerrados']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "equipo lee" on public.%I for select to authenticated using (public.es_equipo())', t);
    execute format('create policy "equipo agrega" on public.%I for insert to authenticated with check (public.es_equipo())', t);
    execute format('create policy "equipo cambia" on public.%I for update to authenticated using (public.es_equipo()) with check (public.es_equipo())', t);
    execute format('create policy "administracion borra" on public.%I for delete to authenticated using (public.tiene_rol(''administracion''))', t);
  end loop;
end $$;

-- Configuración y plantillas: las lee todo el equipo, las cambia administración.
alter table public.configuracion enable row level security;
create policy "equipo lee" on public.configuracion for select to authenticated using (public.es_equipo());
create policy "administracion cambia" on public.configuracion for update to authenticated
  using (public.tiene_rol('administracion')) with check (public.tiene_rol('administracion'));

alter table public.plantillas enable row level security;
create policy "equipo lee" on public.plantillas for select to authenticated using (public.es_equipo());
create policy "administracion cambia" on public.plantillas for update to authenticated
  using (public.tiene_rol('administracion')) with check (public.tiene_rol('administracion'));

-- Perfiles y roles: cada una ve al equipo; los cambia administración.
alter table public.perfiles enable row level security;
create policy "equipo lee" on public.perfiles for select to authenticated using (public.es_equipo());
create policy "administracion gestiona" on public.perfiles for all to authenticated
  using (public.tiene_rol('administracion')) with check (public.tiene_rol('administracion'));

alter table public.perfil_roles enable row level security;
create policy "equipo lee" on public.perfil_roles for select to authenticated using (public.es_equipo());
create policy "administracion gestiona" on public.perfil_roles for all to authenticated
  using (public.tiene_rol('administracion')) with check (public.tiene_rol('administracion'));

-- La numeración de códigos solo la usa el equipo.
revoke all on sequence public.prenda_numero from anon;
revoke execute on function public.siguiente_codigo() from anon, public;
grant execute on function public.siguiente_codigo() to authenticated;
