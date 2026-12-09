-- Sastrería Taya — esquema del back-office (etapa 4: inventario y "Hoy"; base para la etapa 5)
-- Se pega en Supabase → SQL Editor y se ejecuta una sola vez en un proyecto vacío.
-- Todo es texto en español para que Ale pueda leerlo. Zona horaria del negocio: America/Montevideo.
--
-- Decisiones que refleja (ver CLAUDE.md):
--  * Prendas identificadas por un CÓDIGO NUMÉRICO de 7 cifras, el de la grifa cosida, que se escribe con el teclado.
--    La primera cifra es el área (1 mujer, 2 hombre, 3 niñas, 4 niños, 5 accesorios). Las grifas vienen impresas
--    en bolsas con números que no se repiten: no son correlativas ni tienen dígito de control (08/12/2026).
--  * Sin QR por ahora.
--  * Los mensajes a las clientas los mandan María o Nazarena A MANO, desde su WhatsApp personal.
--    La base solo calcula qué hay que avisar hoy (vista avisos_de_hoy) y guarda quién lo mandó (tabla avisos).
--  * Seguridad: todas las tablas con Row Level Security; solo el equipo con sesión iniciada ve datos.

-- ─────────────────────────────────────────────────────────────
-- 1. Código de prenda: 7 cifras, la primera es el área
-- ─────────────────────────────────────────────────────────────

-- ¿Es válido un código? 7 cifras que empiezan con 1 a 5. La única otra regla es que no se repita
-- (columna unique en prendas). No se controla que la primera cifra coincida con el área elegida:
-- si se acaban las grifas de una bolsa, se puede usar una de otra (decidido el 08/12/2026).
create or replace function public.codigo_valido(codigo text)
returns boolean language sql immutable as $$
  select codigo ~ '^[1-5][0-9]{6}$';
$$;

-- Área que sugiere la primera cifra (la pantalla la propone al dar de alta; se puede cambiar).
create or replace function public.area_de_codigo(codigo text)
returns text language sql immutable as $$
  select case left(codigo, 1)
    when '1' then 'mujer' when '2' then 'hombre' when '3' then 'nina' when '4' then 'nino' when '5' then 'accesorio' end;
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
  cumple_dia    int check (cumple_dia between 1 and 31),      -- cumpleaños opcional, sin año (08/12/2026):
  cumple_mes    int check (cumple_mes between 1 and 12),      -- al llegar a la prueba se avisa para ofrecer una atención
  acepta_promos boolean not null default false,               -- consentimiento aparte, nunca marcado de antemano
  acepta_promos_en timestamptz,
  notas         text,
  creado_en     timestamptz not null default now(),
  check ((cumple_dia is null) = (cumple_mes is null)),          -- los dos o ninguno
  check (cumple_dia is null or cumple_dia <= case when cumple_mes = 2 then 29 when cumple_mes in (4, 6, 9, 11) then 30 else 31 end)
);
-- Los menores no se dan de alta: todo se tramita con la ficha del adulto responsable
-- (el alquiler es suyo y los mensajes van a su celular). Quién usa la prenda se anota en alquileres.usa_nombre.
create index clientas_celular on public.clientas (celular);

-- ─────────────────────────────────────────────────────────────
-- 5. Prendas (inventario)
-- ─────────────────────────────────────────────────────────────

create table public.prendas (
  id            uuid primary key default gen_random_uuid(),
  codigo        text not null unique check (public.codigo_valido(codigo)),   -- el número de la grifa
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
  -- Accesorio GENÉRICO (08/12/2026): un código por tipo ("Collar", "Anillos", "Zapatos") para no catalogar
  -- cada pieza chica en esta primera etapa. No se controla si está en otro alquiler y su estado no cambia.
  generico      boolean not null default false check (not generico or area = 'accesorio'),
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
  regalo           boolean not null default false,  -- recibió un regalo o cortesía en este alquiler (opcional)
  regalo_detalle   text,             -- qué se le regaló ("muestra de perfume"), para no repetir
  usa_nombre       text check (length(usa_nombre) <= 80),  -- quién usa la prenda si no es la clienta (un menor): opcional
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
  tipo   text primary key check (tipo in ('recordatorio_prueba', 'prenda_lista', 'recordatorio_devolucion', 'devolucion_atrasada',
                                        'agradecimiento', 'retiro_atrasado')),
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
   'Hola {nombre}, te escribe {quien}, de Sastrería Taya. Todavía no recibimos tu {prenda}, que era para devolver {dia}. ¿Cuándo te queda bien traerla?'),
  ('agradecimiento', 'Gracias por elegirnos',
   'Hola {nombre}, te escribe {quien}, de Sastrería Taya. Gracias por elegirnos para vestirte en un gran momento. Esperamos que lo hayas disfrutado. ¡Te esperamos cuando quieras!'),
  ('retiro_atrasado', 'No vino a retirar',
   'Hola {nombre}, te escribe {quien}, de Sastrería Taya. Tu {prenda} ya está pronta y te está esperando: tenías el retiro agendado para {dia}. ¿Cuándo te queda bien pasar? Te esperamos de lunes a sábado, de 10 a 12 y de 16 a 19:30.');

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
--  * agradecimiento: alquileres devueltos hoy (el mismo día de la devolución).
--  * retiro_atrasado: alquileres listos cuyo día de retiro ya pasó; se puede volver a avisar otro día.
--    Si los ajustes no están terminados (reservado), la demora es del local: no se avisa.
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
                  where v.tipo = 'devolucion_atrasada' and v.referencia = a.id and v.para_dia = dia.hoy)
union all
select 'agradecimiento', a.id, a.clienta_id, (a.devuelto_en at time zone 'America/Montevideo')::date, null
from public.alquileres a, dia
where a.estado = 'devuelto' and (a.devuelto_en at time zone 'America/Montevideo')::date = dia.hoy
  and not exists (select 1 from public.avisos v where v.tipo = 'agradecimiento' and v.referencia = a.id)
union all
select 'retiro_atrasado', a.id, a.clienta_id, a.fecha_retiro, null
from public.alquileres a, dia
where a.estado = 'listo' and a.fecha_retiro < dia.hoy
  and not exists (select 1 from public.avisos v
                  where v.tipo = 'retiro_atrasado' and v.referencia = a.id and v.para_dia = dia.hoy);

-- Cumpleaños: cuántos días faltan desde la fecha dada (negativo si ya pasó). Toma el cumpleaños más cercano,
-- así funciona en el cambio de año. Un 29 de febrero, en un año que no es bisiesto, se cuenta el 1 de marzo.
create or replace function public.dias_al_cumple(p_dia int, p_mes int, p_fecha date)
returns int language sql immutable as $$
  select case when p_dia is null or p_mes is null then null else (
    select d from (
      select (make_date(y, p_mes, 1) + (p_dia - 1)) - p_fecha as d
      from unnest(array[extract(year from p_fecha)::int - 1, extract(year from p_fecha)::int, extract(year from p_fecha)::int + 1]) y
    ) c order by abs(d) limit 1) end
$$;
-- Aviso en la prueba: cumple en los próximos 30 días o cumplió en la última semana.
create or replace function public.cumple_cerca(p_dia int, p_mes int, p_fecha date)
returns boolean language sql immutable as $$
  select coalesce(public.dias_al_cumple(p_dia, p_mes, p_fecha) between -7 and 30, false)
$$;

-- ─────────────────────────────────────────────────────────────
-- 9. Los pasos del flujo, como funciones (cada una hace todo o nada)
--    Corren con los permisos de quien las llama: las reglas de acceso siguen valiendo.
--    Ver el mapa en backoffice/mapa.html.
-- ─────────────────────────────────────────────────────────────

-- Anotar una prueba en el local (clienta extra que entra en un turno). Si el celular ya existe, usa esa clienta.
-- El cumpleaños (día y mes) es opcional; si viene, se guarda o se actualiza.
create or replace function public.anotar_prueba(
  p_nombre text, p_celular text, p_inicio timestamptz, p_apellido text default null, p_notas text default null,
  p_cumple_dia int default null, p_cumple_mes int default null)
returns uuid language plpgsql set search_path = public as $$
declare v_clienta uuid; v_prueba uuid;
begin
  select id into v_clienta from clientas where celular = p_celular order by creado_en limit 1;
  if v_clienta is null then
    insert into clientas (nombre, apellido, celular, cumple_dia, cumple_mes)
    values (trim(p_nombre), nullif(trim(p_apellido), ''), p_celular, p_cumple_dia, p_cumple_mes) returning id into v_clienta;
  elsif p_cumple_dia is not null then
    update clientas set cumple_dia = p_cumple_dia, cumple_mes = p_cumple_mes where id = v_clienta;
  end if;
  insert into pruebas (clienta_id, inicio, origen, estado, notas)
  values (v_clienta, p_inicio, 'local', 'agendada', nullif(trim(p_notas), '')) returning id into v_prueba;
  return v_prueba;
end $$;

-- Alta de una prenda con el número de la grifa que se le cose. Avisa claro si el código ya existe.
create or replace function public.alta_prenda(
  p_codigo text, p_nombre text, p_area text default null, p_foto_url text default null, p_estado text default 'disponible',
  p_generico boolean default false)
returns uuid language plpgsql set search_path = public as $$
declare v_id uuid;
begin
  if not codigo_valido(p_codigo) then
    raise exception 'El código % no es válido: son 7 números y el primero es el área (1 a 5)', p_codigo;
  end if;
  if exists (select 1 from prendas where codigo = p_codigo) then
    raise exception 'El código % ya está en el catálogo (%). Usá otra grifa',
      p_codigo, (select nombre from prendas where codigo = p_codigo);
  end if;
  if coalesce(trim(p_nombre), '') = '' then
    raise exception 'Falta el nombre de la prenda';
  end if;
  insert into prendas (codigo, nombre, area, foto_url, estado, generico)
  values (p_codigo, trim(p_nombre), coalesce(p_area, area_de_codigo(p_codigo)), p_foto_url,
          case when p_generico then 'disponible' else p_estado end, p_generico)
  returning id into v_id;
  return v_id;
end $$;

-- Suma una prenda a un alquiler (la usan crear_alquiler y agregar_prendas). Recibe un elemento del JSON:
--   { prenda_id, arreglos }  o  { nueva: { codigo, nombre, area, foto_url }, arreglos }
--   (en "nueva" se puede indicar generico: true para un accesorio genérico)
-- Controla que la prenda no esté comprometida en fechas que se pisan (contando los días de tintorería)
-- y la pasa a la trastienda; los accesorios genéricos no se controlan ni cambian de estado.
-- Devuelve true si la prenda lleva ajustes.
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
        and daterange(x.fecha_retiro, x.fecha_devolucion + v_tintoreria, '[]') && daterange(a.fecha_retiro, a.fecha_devolucion, '[]')
    ) then
      raise exception 'La prenda % ya está alquilada en esas fechas', (select codigo from prendas where id = v_prenda);
    end if;
    if (select estado from prendas where id = v_prenda) in ('baja', 'arreglo') then
      raise exception 'La prenda % no se puede alquilar ahora', (select codigo from prendas where id = v_prenda);
    end if;
    -- Si hoy está libre, pasa a la trastienda; si está afuera (reservada para más adelante), queda como está.
    update prendas set estado = 'en_trastienda', disponible_desde = null
    where id = v_prenda and estado in ('disponible', 'tintoreria') and not generico;
  end if;
  insert into alquiler_prendas (alquiler_id, prenda_id, arreglos)
  values (p_alquiler, v_prenda, nullif(trim(p_item->>'arreglos'), ''));
  return coalesce(trim(p_item->>'arreglos'), '') <> '';
end $$;

-- Crear el alquiler al terminar la prueba. Recibe un JSON:
-- { clienta_id, prueba_id, tipo_evento, fecha_evento, fecha_retiro, fecha_devolucion, precio, sena, medio,
--   regalo, regalo_detalle, usa_nombre, cumple_dia, cumple_mes, prendas: [ ver sumar_prenda ] }
-- usa_nombre: quién usa la prenda si no es la clienta (un menor; el alquiler es del adulto). El cumpleaños, si viene, se guarda en la clienta.
-- Las prendas pasan a la trastienda. Sin ajustes, el alquiler queda "listo" directamente.
create or replace function public.crear_alquiler(p jsonb)
returns uuid language plpgsql set search_path = public as $$
declare
  v_id uuid; v_item jsonb; v_pendientes boolean := false; v_sena int;
begin
  if jsonb_array_length(coalesce(p->'prendas', '[]')) = 0 then
    raise exception 'El alquiler necesita al menos una prenda';
  end if;
  -- La seña es obligatoria para apartar la prenda; el monto es libre (confirmado por María y Nazarena, 06/12/2026).
  v_sena := coalesce((p->>'sena')::int, 0);
  if v_sena <= 0 then
    raise exception 'Falta la seña: es obligatoria para apartar la prenda';
  end if;
  if coalesce((p->>'precio')::int, 0) < v_sena then
    raise exception 'La seña no puede ser mayor que el precio';
  end if;

  insert into alquileres (clienta_id, prueba_id, tipo_evento, fecha_evento, fecha_retiro, fecha_devolucion, estado, precio,
                          regalo, regalo_detalle, usa_nombre, notas)
  values ((p->>'clienta_id')::uuid, (p->>'prueba_id')::uuid, nullif(p->>'tipo_evento', ''), (p->>'fecha_evento')::date,
          (p->>'fecha_retiro')::date, (p->>'fecha_devolucion')::date, 'reservado', coalesce((p->>'precio')::int, 0),
          coalesce((p->>'regalo')::boolean, false), nullif(trim(p->>'regalo_detalle'), ''), nullif(trim(p->>'usa_nombre'), ''),
          nullif(p->>'notas', ''))
  returning id into v_id;
  if p->>'cumple_dia' is not null then
    update clientas set cumple_dia = (p->>'cumple_dia')::int, cumple_mes = (p->>'cumple_mes')::int where id = (p->>'clienta_id')::uuid;
  end if;

  for v_item in select * from jsonb_array_elements(p->'prendas') loop
    v_pendientes := sumar_prenda(v_id, v_item) or v_pendientes;
  end loop;
  if not v_pendientes then
    update alquileres set estado = 'listo' where id = v_id;
  end if;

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

-- Agregar prendas a un alquiler en cualquier momento antes de la entrega (un accesorio, zapatos, un abrigo…).
-- p_prendas es una lista como la de crear_alquiler. p_suma_precio (opcional) se suma al precio.
-- Si alguna trae ajustes, el alquiler vuelve a "reservado" hasta que se terminen. Si ya se había avisado
-- "prenda lista", no se repite el aviso: la clienta ya sabe que retira ese día.
create or replace function public.agregar_prendas(p_alquiler uuid, p_prendas jsonb, p_suma_precio int default 0)
returns text language plpgsql set search_path = public as $$
declare v_item jsonb; v_ajustes boolean := false; v_estado text;
begin
  if not exists (select 1 from alquileres where id = p_alquiler and estado in ('reservado', 'listo')) then
    raise exception 'Solo se pueden agregar prendas antes de la entrega';
  end if;
  if jsonb_array_length(coalesce(p_prendas, '[]')) = 0 then
    raise exception 'No hay prendas para agregar';
  end if;
  if coalesce(p_suma_precio, 0) < 0 then
    raise exception 'La suma al precio no puede ser negativa';
  end if;
  for v_item in select * from jsonb_array_elements(p_prendas) loop
    v_ajustes := sumar_prenda(p_alquiler, v_item) or v_ajustes;
  end loop;
  update alquileres set precio = precio + coalesce(p_suma_precio, 0),
                        estado = case when v_ajustes then 'reservado' else estado end
  where id = p_alquiler
  returning estado into v_estado;
  return v_estado;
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
-- Cambiar el día de retiro antes de la entrega (09/12/2026). Sirve para "Retira hoy": la clienta viene antes de lo
-- agendado. Para adelantarlo, el alquiler tiene que estar listo (sin ajustes pendientes), cada prenda tiene que estar en el local (no afuera con otra clienta ni en tintorería)
-- y no chocar con otro alquiler en las fechas nuevas. También sirve para volver a la fecha anterior.
create or replace function public.cambiar_retiro(p_alquiler uuid, p_fecha date)
returns void language plpgsql set search_path = public as $$
declare a alquileres%rowtype; v_tintoreria int; v_codigo text;
begin
  select * into a from alquileres where id = p_alquiler;
  if a.id is null or a.estado not in ('reservado', 'listo') then
    raise exception 'Solo se cambia el día de retiro antes de la entrega';
  end if;
  if p_fecha < hoy_uy() then raise exception 'El retiro no puede ser antes de hoy'; end if;
  if p_fecha > a.fecha_devolucion then raise exception 'El retiro no puede ser después de la devolución'; end if;
  if p_fecha < a.fecha_retiro then
    if a.estado = 'reservado' then raise exception 'Tiene ajustes pendientes: no se puede adelantar el retiro'; end if;
    select p.codigo into v_codigo from alquiler_prendas ap join prendas p on p.id = ap.prenda_id
    where ap.alquiler_id = p_alquiler and not p.generico and p.estado in ('alquilada', 'tintoreria') limit 1;
    if v_codigo is not null then raise exception 'La prenda % todavía no está en el local', v_codigo; end if;
    select dias_tintoreria into v_tintoreria from configuracion;
    select p.codigo into v_codigo from alquiler_prendas ap join prendas p on p.id = ap.prenda_id
      join alquiler_prendas ap2 on ap2.prenda_id = ap.prenda_id join alquileres x on x.id = ap2.alquiler_id
    where ap.alquiler_id = p_alquiler and not p.generico and x.id <> p_alquiler and x.estado in ('reservado', 'listo', 'retirado')
      and daterange(x.fecha_retiro, x.fecha_devolucion + v_tintoreria, '[]') && daterange(p_fecha, a.fecha_devolucion, '[]')
    limit 1;
    if v_codigo is not null then raise exception 'La prenda % está apartada para otro alquiler en esas fechas', v_codigo; end if;
  end if;
  update alquileres set fecha_retiro = p_fecha where id = p_alquiler;
end $$;

create or replace function public.entregar_alquiler(p_alquiler uuid, p_cobrar_saldo boolean, p_medio text default 'efectivo')
returns void language plpgsql set search_path = public as $$
declare v_saldo int;
begin
  -- Solo se entrega lo que está pronto (09/12/2026): con ajustes pendientes sigue en la trastienda.
  if (select estado from alquileres where id = p_alquiler) = 'reservado' then
    raise exception 'Tiene ajustes pendientes: primero hay que terminarlos';
  end if;
  update alquileres set estado = 'retirado', retirado_en = now()
  where id = p_alquiler and estado = 'listo';
  if not found then raise exception 'Ese alquiler no está para entregar'; end if;
  update prendas set estado = 'alquilada'
  where id in (select prenda_id from alquiler_prendas where alquiler_id = p_alquiler) and not generico;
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
  where id in (select prenda_id from alquiler_prendas where alquiler_id = p_alquiler) and not generico;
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
