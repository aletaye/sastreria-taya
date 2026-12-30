-- Sastrería Taya — dirección correcta del local en los mensajes: Rivera 430 (29/12/2026)
-- Se ejecuta en Supabase → SQL Editor. Se puede correr más de una vez. Si algo falla, no se aplica nada.
-- No borra datos: en el texto de las plantillas de mensajes cambia «calle Rivera» por «Rivera 430»
-- (recordatorio y confirmación de prueba). Cambia solo esas palabras: si se editó otra parte del texto, se conserva.

begin;

update public.plantillas
set texto = regexp_replace(texto, '\m[Cc]alle Rivera\M', 'Rivera 430', 'g')
where texto ~ '\m[Cc]alle Rivera\M';

commit;

-- Para ver cómo quedaron (tiene que decir «Rivera 430» y ninguna «calle Rivera»):
select tipo, texto from public.plantillas where texto ilike '%rivera%' order by tipo;
