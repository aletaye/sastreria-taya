-- Sastrería Taya — dirección del local en los mensajes: Rivera 340 (31/12/2026)
-- Se ejecuta en Supabase → SQL Editor. Se puede correr más de una vez. Si algo falla, no se aplica nada.
-- El 016 había dejado «Rivera 430», que estaba mal. No borra datos: en las plantillas de mensajes cambia solo esas
-- palabras (recordatorio y confirmación de prueba). Si se editó otra parte del texto, se conserva.

begin;

update public.plantillas
set texto = regexp_replace(texto, '\m([Cc]alle )?Rivera( 430)?\M(?! 340)', 'Rivera 340', 'g')
where texto ~ '\m([Cc]alle )?Rivera( 430)?\M(?! 340)';

commit;

-- Para ver cómo quedaron (tiene que decir «Rivera 340» y ninguna «Rivera 430»):
select tipo, texto from public.plantillas where texto ilike '%rivera%' order by tipo;
