-- Sastrería Taya — alta del equipo
-- Se ejecuta UNA vez, después de 001_esquema.sql y después de crear las usuarias
-- en Authentication › Users (con "Auto Confirm User" marcado).
--
-- Antes de ejecutarlo: cambiar los dos correos de abajo por los reales.
-- Los correos quedan solo en Supabase; este archivo se guarda en el repositorio con los ejemplos.

insert into public.perfiles (id, nombre)
select u.id, x.nombre
from (values
  ('correo-de-maria@ejemplo.com',    'María'),
  ('correo-de-nazarena@ejemplo.com', 'Nazarena')
) as x (correo, nombre)
join auth.users u on lower(u.email) = lower(x.correo)
on conflict (id) do update set nombre = excluded.nombre, activo = true;

-- Las dos tienen todos los roles: administran, atienden y hacen arreglos.
insert into public.perfil_roles (perfil_id, rol)
select p.id, r.rol
from public.perfiles p
cross join (values ('administracion'), ('atencion'), ('arreglos')) as r (rol)
where p.nombre in ('María', 'Nazarena')
on conflict do nothing;

-- Control: tiene que mostrar 2 filas, cada una con sus 3 roles.
select p.nombre, u.email, string_agg(pr.rol, ', ' order by pr.rol) as roles
from public.perfiles p
join auth.users u on u.id = p.id
left join public.perfil_roles pr on pr.perfil_id = p.id
group by p.nombre, u.email;
