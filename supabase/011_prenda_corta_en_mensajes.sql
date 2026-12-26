-- Sastrería Taya — la prenda, corta, en los mensajes a las clientas (26/12/2026)
-- Se ejecuta en Supabase → SQL Editor, después de 001 a 010. Se puede correr más de una vez. Si algo falla,
-- no se aplica nada. No borra datos: solo cambia el texto de 4 plantillas.
--
-- Antes los mensajes nombraban cada prenda con todo el detalle («tu vestido largo negro con cuello halter,
-- cartera de fiesta perlada y anillos»). Ahora dicen solo «tu vestido y los accesorios» (decidido por Ale):
--   mujer «vestido» · niña «vestido de niña» · hombre «traje» (también smoking y frac) · niño «traje de niño»
--   · nombre que empieza con "Saco" «saco» · área 5 (accesorios, también los genéricos) «los accesorios».
--   Dos iguales: «tus 2 trajes». Solo accesorios: «tus accesorios».
--   Las frases quedan sin «que era…» atado a la prenda: «Todavía no recibimos tus accesorios. La devolución era el jueves 24.»
-- La frase la arma la pantalla "Hoy" (función tuPrenda en js/hoy.js) y entra en la variable nueva {tu_prenda}.
-- {prenda} (el nombre completo) sigue existiendo, por eso las plantillas viejas andan igual hasta correr esto.
--
-- De paso, las frases quedan sin concordancia de género ni número, porque la prenda puede ser «el vestido» o
-- «los accesorios»: antes decía «Tu vestido… ya está pronta» y «¿Cuándo te queda bien traerla?».
-- Las demás plantillas (recordatorio y confirmación de prueba, agradecimiento) no nombran la prenda: no cambian.

begin;

update public.plantillas set texto = v.texto
from (values
  ('prenda_lista',
   'Hola {nombre}, te escribe {quien}, de Sastrería Taya. Ya está todo pronto para que retires {tu_prenda}, con los ajustes hechos. Tenemos agendado el retiro para {retiro}. Te esperamos de lunes a sábado, de 10 a 12 y de 16 a 19:30.'),
  ('recordatorio_devolucion',
   'Hola {nombre}, ¿cómo estuvo la fiesta? Te escribe {quien}, de Sastrería Taya. Te recuerdo que {dia} es el día para devolver {tu_prenda}. Cualquier cosa, escribime.'),
  ('devolucion_atrasada',
   'Hola {nombre}, te escribe {quien}, de Sastrería Taya. Todavía no recibimos {tu_prenda}. La devolución era {dia}. ¿Cuándo te queda bien pasar por el local?'),
  ('retiro_atrasado',
   'Hola {nombre}, te escribe {quien}, de Sastrería Taya. Ya está todo pronto para que retires {tu_prenda}: tenías el retiro agendado para {dia}. ¿Cuándo te queda bien pasar? Te esperamos de lunes a sábado, de 10 a 12 y de 16 a 19:30.')
) as v (tipo, texto)
where plantillas.tipo = v.tipo and plantillas.texto is distinct from v.texto;

commit;

-- Control: las 4 tienen que decir true.
select tipo, texto like '%{tu_prenda}%' as usa_tu_prenda
from public.plantillas
where tipo in ('prenda_lista', 'recordatorio_devolucion', 'devolucion_atrasada', 'retiro_atrasado')
order by tipo;
