-- Sastrería Taya — pagos a cuenta de una deuda (27/12/2026)
-- Se ejecuta después de 001 a 011, en Supabase → SQL Editor. Se puede correr más de una vez. Si algo falla,
-- no se aplica nada. No borra datos.
--
-- Cuando una prenda se entrega sin cobrar, la clienta queda debiendo el saldo (el aviso "Debe $…" se calcula
-- con precio − pagos de cada alquiler entregado). Hasta ahora no había cómo anotar que después pagó.
-- En Inventario → Clientas, la ficha de quien debe tiene el botón "Pago/Entrega": se escribe lo que trae (todo o
-- una parte) y se registra acá. Cuando completa, el aviso desaparece de todo el back-office.
--
-- · pagos.tipo suma 'deuda': lo que se paga después de entregada la prenda. Queda separado de 'sena' (al
--   reservar) y 'saldo' (al entregar), así un futuro estado de cuenta distingue cada cosa. Además, "Deshacer" una
--   entrega (borra los 'saldo' de hoy) no toca estos pagos.
-- · pagar_deuda(clienta, monto, medio): reparte el monto entre los alquileres entregados que deben, del más viejo
--   al más nuevo, con un pago por alquiler. No deja pagar más de lo que debe. Devuelve lo que queda debiendo.
--   Cada pago queda con la fecha, el medio y quién lo registró (registrado_por), como los demás.

begin;

-- 1. El tipo nuevo. La restricción de 001 no tiene nombre propio: Postgres la llamó pagos_tipo_check.
alter table public.pagos drop constraint if exists pagos_tipo_check;
alter table public.pagos add constraint pagos_tipo_check check (tipo in ('sena', 'saldo', 'otro', 'deuda'));
comment on column public.pagos.tipo is
  'sena: al reservar · saldo: al entregar · deuda: pagado después de entregar (Pago/Entrega en Inventario) · otro';

-- 2. Registrar lo que trae la clienta.
create or replace function public.pagar_deuda(p_clienta uuid, p_monto int, p_medio text default 'efectivo')
returns int language plpgsql set search_path = public as $$
declare
  v_deuda int;
  v_resto int := p_monto;
  v_parte int;
  r record;
begin
  if not puede_atender() then raise exception 'No tenés permiso para esto'; end if;
  if p_monto is null or p_monto <= 0 then raise exception 'Escribí un monto mayor que cero'; end if;
  -- Se trancan sus alquileres entregados: si dos personas registran a la vez, la segunda espera y ve el saldo nuevo.
  perform 1 from alquileres where clienta_id = p_clienta and estado in ('retirado', 'devuelto') for update;
  select coalesce(sum(s.saldo), 0) into v_deuda
  from alquileres a join alquileres_saldo s on s.alquiler_id = a.id
  where a.clienta_id = p_clienta and a.estado in ('retirado', 'devuelto') and s.saldo > 0;
  if v_deuda = 0 then raise exception 'Esta clienta no debe nada'; end if;
  if p_monto > v_deuda then raise exception 'Es más de lo que debe: la deuda es de $ %', v_deuda; end if;
  for r in
    select a.id, s.saldo
    from alquileres a join alquileres_saldo s on s.alquiler_id = a.id
    where a.clienta_id = p_clienta and a.estado in ('retirado', 'devuelto') and s.saldo > 0
    order by a.fecha_retiro, a.creado_en
  loop
    exit when v_resto = 0;
    v_parte := least(v_resto, r.saldo);
    insert into pagos (alquiler_id, monto, tipo, medio) values (r.id, v_parte, 'deuda', p_medio);
    v_resto := v_resto - v_parte;
  end loop;
  return v_deuda - p_monto;
end $$;
revoke execute on function public.pagar_deuda(uuid, int, text) from public, anon;
grant execute on function public.pagar_deuda(uuid, int, text) to authenticated;

commit;

-- Control: tiene que dar una fila con "deuda" dentro de la restricción y la función creada.
select pg_get_constraintdef(c.oid) as tipos_de_pago,
       to_regprocedure('public.pagar_deuda(uuid, integer, text)') is not null as funcion_creada
from pg_constraint c where c.conname = 'pagos_tipo_check';
