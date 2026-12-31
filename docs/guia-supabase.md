# Guía: crear el proyecto de Supabase del back-office

Supabase es la base de datos del back-office, con el inicio de sesión del equipo. Esta guía se sigue una sola vez y lleva unos 20 minutos. Si un botón de Supabase cambió de nombre, buscá el más parecido.

## Antes de empezar: lo que cuesta
- **Plan Free: US$ 0.** No pide tarjeta. Incluye 2 proyectos, 500 MB de base de datos (alcanza para años de alquileres) y 1 GB para fotos.
- **Se pausa a los 7 días sin uso.** Los datos no se pierden: se reactiva desde el panel con "Restore". Mientras lo usen todos los días, no pasa.
- **No tiene respaldos automáticos.** Haremos una exportación a mano cada semana. El plan Pro (US$ 25 por mes) los trae; por ahora no hace falta.

## 1. Crear la cuenta
1. Entrá a https://supabase.com y tocá **Start your project**.
2. Entrá con la cuenta de Google del local, `sastreria.taya.santalucia@gmail.com`, la misma de Cal.com. Así el proyecto es del local y no de una persona.

## 2. Crear la organización y el proyecto
1. **Organization:** nombre `Sastrería Taya`, tipo *Personal*, plan **Free**.
2. **New project:**
   - **Name:** `sastreria-taya`.
   - **Database password:** tocá *Generate a password* y guardala en un lugar seguro, por ejemplo el gestor de contraseñas de Google. **No me la mandes**: el back-office no la usa.
   - **Region:** *South America (São Paulo)*, la más cercana a Uruguay; las pantallas responden más rápido.
   - Si aparece la casilla **"Automatically expose new tables"** (exponer las tablas nuevas automáticamente), dejala **desmarcada**: los permisos los da nuestro `003_revision.sql`, solo para el equipo con sesión.
   - Dejá el resto como viene y tocá **Create new project**. Tarda uno o dos minutos.

## 3. Cargar el esquema
1. En el menú de la izquierda: **SQL Editor** → **New query**.
2. Abrí `supabase/001_esquema.sql`, copiá todo el contenido, pegalo y tocá **Run**.
3. Tiene que decir *Success. No rows returned*. Si aparece un error en rojo, copiámelo tal cual.
4. Comprobalo en **Table Editor**: tienen que aparecer las tablas (`alquileres`, `clientas`, `prendas`, `pruebas`…), cada una con el candado de Row Level Security activado.

## 4. Cerrar el registro y crear las usuarias
1. **Authentication** → **Sign In / Providers**:
   - Dejá **Email** activado.
   - **Apagá "Allow new users to sign up"** y guardá. Es importante: así nadie de afuera puede crearse una cuenta; las usuarias las crea solo la administración.
2. **Authentication** → **Users** → **Add user** → **Create new user**, una vez por cada una:
   - El correo de María y una contraseña provisoria. Marcá **Auto Confirm User**.
   - Lo mismo con el correo de Nazarena.
   - Las contraseñas provisorias se las dan en persona; después cada una la cambia.

## 5. Darles nombre y roles
1. **SQL Editor** → **New query**. Pegá el contenido de `supabase/002_equipo.sql`.
2. **Solo en el editor de Supabase**, cambiá los dos correos de ejemplo por los reales. El archivo del repositorio queda con los ejemplos, porque GitHub es público.
3. Tocá **Run**. Abajo tiene que aparecer una tabla con 2 filas: María y Nazarena, cada una con `administracion, arreglos, atencion`.

## 5b. Aplicar la revisión del esquema
1. **SQL Editor** → **New query**. Pegá el contenido de `supabase/003_revision.sql` y tocá **Run**.
2. Agrega los permisos para que la pantalla pueda leer y escribir (sin ellos da "permission denied"), las reglas por rol, los índices y el control de fechas en la tabla. Corre todo junto: si algo falla, no se aplica nada y me avisás el mensaje.
3. Se ejecuta una sola vez, después de `001` y `002`.

## 6. Pasarme los dos datos para conectar "Hoy"
En **Project Settings** → **API Keys** (o **Data API**) están:
- **Project URL**, del estilo `https://abcdefgh.supabase.co`.
- **Publishable key**, que empieza con `sb_publishable_…`. En proyectos viejos se llama *anon public*.

Esos dos sí me los podés pasar: son públicos a propósito y van dentro de la página. Lo que protege los datos son las reglas de Row Level Security y el inicio de sesión.

**Nunca me mandes ni pegues en el código:**
- la **Secret key** (`sb_secret_…`) ni la *service_role*: saltean todas las reglas;
- la contraseña de la base de datos;
- las contraseñas de María y Nazarena.

## 7. Citas de Cal.com que llegan solas a "Pruebas" (webhook)
Cada vez que alguien reserva, reprograma o cancela una "Prueba de vestuario" en Cal.com, Cal.com le avisa a Supabase y la prueba aparece sola en la tabla `pruebas`. Si la persona todavía no es clienta, se la crea con su celular. Archivos: `supabase/004_cal_webhook.sql` y `supabase/functions/cal-webhook/index.ts`.

**Costo:** las Edge Functions de Supabase son gratis hasta 500.000 llamadas por mes; acá serán unas pocas por día. Falta confirmar si el plan gratuito de Cal.com trae webhooks: se ve en el paso 7.1.

### 7.1. Ver si Cal.com lo permite
1. Entrá a Cal.com con la cuenta del local.
2. Andá a **Settings** → **Developer** → **Webhooks**.
3. Si aparece el botón **New** (o **Add webhook**), seguí. Si dice que hace falta un plan pago, **pará acá y avisame**: buscamos otra forma.

### 7.2. Preparar la base (una vez)
1. Supabase → **SQL Editor** → **New query**. Pegá el contenido de `supabase/004_cal_webhook.sql` y tocá **Run**.
2. Agrega a `pruebas` el lugar de cada persona en el turno (los turnos tienen 2 lugares), la función que pasa el celular a `+598…` y la función que guarda cada aviso. Si algo falla, no se aplica nada: avisame el mensaje.
3. Se ejecuta una sola vez, después de `003`.

### 7.3. Inventar el secreto del webhook
El secreto es una contraseña que comparten Cal.com y Supabase: con ella Supabase comprueba que el aviso viene de verdad de Cal.com.
1. Generalo en PowerShell (copiá y pegá las dos líneas):
   ```powershell
   $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
   ($b | ForEach-Object { $_.ToString('x2') }) -join ''
   ```
2. Te devuelve 64 letras y números. Guardalo un momento en el portapapeles: lo vas a pegar en dos lugares (7.4 y 7.6).
3. **No me lo mandes, no lo pegues en el código ni en GitHub.** Si se filtra, se inventa otro y se cambia en los dos lugares.

### 7.4. Guardar el secreto en Supabase
1. Supabase → **Edge Functions** → **Secrets**.
2. **Add new secret**: nombre `CAL_WEBHOOK_SECRET`, valor: el secreto del paso 7.3. Guardá.
3. (Opcional) Si el nombre corto del evento en Cal.com no es `pruebadevestuario`, agregá otro secreto `CAL_EVENTO` con el nombre corto que tenga. Es lo que aparece al final del enlace de reserva.

### 7.5. Crear la función
1. Supabase → **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. Nombre: `cal-webhook` (exacto, en minúsculas).
3. Borrá el ejemplo que trae el editor y pegá todo el contenido de `supabase/functions/cal-webhook/index.ts`. Tocá **Deploy function**.
4. Entrá a la función → **Details** (o **Settings**) y **apagá "Verify JWT"** (puede decir *Enforce JWT verification*). Guardá.
   Por qué: Cal.com no tiene una sesión de Supabase. Lo que protege la función es la firma con el secreto: un aviso sin la firma correcta se rechaza sin guardar nada.
5. Copiá la dirección de la función. Es esta:
   `https://conbiihwunqawrwuwunw.supabase.co/functions/v1/cal-webhook`

### 7.6. Crear el webhook en Cal.com
1. Cal.com → **Settings** → **Developer** → **Webhooks** → **New**. También se puede crear dentro del evento "Prueba de vestuario" (pestaña **Webhooks**), así solo avisa de ese evento.
2. **Subscriber URL:** la dirección del paso 7.5.
3. **Event triggers:** marcá solo **Booking Created**, **Booking Rescheduled** y **Booking Cancelled**. Desmarcá los demás.
4. **Secret:** el mismo secreto del paso 7.3.
5. **Payload template:** dejalo vacío (formato normal). **Webhook version:** la que venga por defecto.
6. Tocá **Ping test**. Tiene que responder `200` con `{"resultado":"pong"}`. Si responde `401`, el secreto no coincide entre Cal.com y Supabase. Si responde `500` con "Falta configurar", falta el secreto en Supabase.
7. Guardá el webhook (**Create**).

### 7.7. Probar con una reserva de prueba
Las reservas que ya estaban hechas antes de este paso no se pasan: solo las nuevas.
1. Abrí el enlace de reserva del evento y reservá un turno con un nombre de prueba y un celular de prueba (por ejemplo `099 000 001`).
2. Supabase → **Table Editor** → `pruebas`: tiene que aparecer una fila con `origen = cal_com`, `estado = agendada` y la hora del turno. En `clientas` aparece la clienta nueva con el celular `099000001` (desde el paso 8; antes se guardaba `+59899000001`).
3. Reservá **el mismo turno** con otro nombre y otro celular (`099 000 002`). Tiene que aparecer una **segunda fila**, sin tocar la primera.
4. Desde el correo de confirmación de la primera persona, **reprogramá** a otro horario. Su fila cambia de hora; la de la segunda persona queda igual.
5. **Cancelá** la reserva de la segunda persona. Su fila pasa a `cancelada` (no se borra).
6. Reservá otra vez con el celular `099 000 001`: no crea otra clienta, usa la que ya existe.
7. Supabase → **Edge Functions** → `cal-webhook` → **Logs**. Cada aviso deja una línea como `cal-webhook: BOOKING_CREATED <reserva> creada`. Los registros nunca muestran nombres ni celulares.
8. Al terminar, borrá las reservas de prueba en Cal.com y las filas de prueba en Supabase. Son datos de prueba, como todo hasta la apertura.

### Si algo sale mal
| Qué se ve | Qué pasa | Qué hacer |
|---|---|---|
| Ping o reserva con `401 Firma inválida` | El secreto de Cal.com y el de Supabase no son iguales | Volvé a pegar el mismo secreto en los dos lugares (7.4 y 7.6) |
| `401` con "Missing authorization header" o "Invalid JWT" | "Verify JWT" quedó prendido | Apagalo (7.5, punto 4) |
| `500` "Falta configurar la función" | No está `CAL_WEBHOOK_SECRET` | Paso 7.4 |
| `500` "La reserva no trae un celular válido" | El formulario de Cal.com no mandó el celular, o no es un celular uruguayo (09X XXX XXX) | Revisá que el campo de celular del evento sea obligatorio. La reserva queda en Cal.com: anotala a mano en el back-office |
| `500` "Could not find the function public.cal_reserva" | No se ejecutó `004` | Paso 7.2 |
| `200` "ignorado: otro evento" | El aviso es de otro evento, o el nombre corto no es `pruebadevestuario` | Si es la prueba de vestuario, poné el nombre corto en el secreto `CAL_EVENTO` (7.4) |
| La reserva aparece repetida o no aparece | — | Mandame la línea del **Logs** de la función (sin datos de la clienta) |

Si Cal.com manda el mismo aviso dos veces, o llega tarde un aviso viejo, la función lo reconoce y no duplica ni pisa nada (responde "repetida").

## 8. Celular como 099123456 y confirmación por WhatsApp (11/12/2026)
1. **SQL Editor** → **New query**. Pegá el contenido de `supabase/005_celular_y_confirmacion.sql` y tocá **Run**. Se ejecuta una vez, después de `004`.
2. **Qué cambia:**
   - Los celulares se guardan como `099123456` (9 cifras, empiezan con `09`). Las clientas que ya estaban en `+598…` pasan solas al formato nuevo.
   - La base no acepta otro formato (otro país, teléfono fijo, cifras de menos). Se escriba como se escriba (`099 123 456`, `+598 99 123 456`…), se guarda igual.
   - WhatsApp necesita el código del país: la pantalla le agrega `598` solo al abrir WhatsApp.
   - En "Mensajes para mandar" aparece **"Confirmación de prueba"** para quien reservó por Cal.com **sin correo** (Cal.com solo confirma por correo). El **recordatorio** del día anterior sigue yendo a todas, porque Cal.com no manda recordatorios.
3. **Si aparece "Hay N clienta(s) con un celular que no es 09X XXX XXX":** no se cambió nada. Andá a **Table Editor** → `clientas`, corregí o borrá esas filas (son datos de prueba) y volvé a ejecutar `005`.
4. La Edge Function `cal-webhook` **no cambia**: no hay que volver a publicarla.
5. **Para probarlo:** reservá en Cal.com un turno a más de 2 días, sin correo y con el celular `+598 99 000 003`. En `clientas` queda `099000003`; en **SQL Editor**, `select * from avisos_de_hoy;` muestra una fila `confirmacion_prueba`.

## 9. Conectar "Hoy" e "Inventario" a la base (11/12/2026)
Desde ahora las pantallas del back-office trabajan sobre Supabase: piden iniciar sesión, leen y guardan en la base y suben las fotos de las prendas a Supabase Storage.

**Costo:** sigue siendo gratis. Storage del plan gratis: 1 GB, alcanza para unas 2500 prendas con sus dos fotos.

### 9.1. Preparar la base (una vez)
1. **SQL Editor** → **New query**. Pegá el contenido de `supabase/006_conexion.sql` y tocá **Run**. Se ejecuta una vez, después de `005`.
2. **Qué agrega:**
   - los "Deshacer" de la pantalla (entregar, recibir, "Volvió", mensajes), "Retira hoy" y "Volver a esa fecha";
   - la carpeta de fotos `prendas` en **Storage** (pública para leer, porque la web va a mostrar esas fotos; solo el equipo puede subir o borrar);
   - el **modo demostración** y la carga de los datos de demostración.
3. Revisá en **Storage** que aparezca la carpeta `prendas`.

### 9.2. Tu usuaria para probar
Para entrar al back-office hace falta una usuaria en **Authentication** y su ficha en el equipo.
1. **Authentication** → **Users** → **Add user** → **Create new user**: tu correo y una contraseña. Marcá **Auto Confirm User**.
2. **SQL Editor** → **New query**, pegá esto, **cambiá el correo y el nombre solo en el editor** y tocá **Run**:
   ```sql
   insert into public.perfiles (id, nombre)
   select id, 'Ale' from auth.users where email = 'tu-correo@ejemplo.com'
   on conflict (id) do update set nombre = excluded.nombre, activo = true;
   insert into public.perfil_roles (perfil_id, rol)
   select id, r from auth.users, unnest(array['administracion', 'atencion', 'arreglos']) r where email = 'tu-correo@ejemplo.com'
   on conflict do nothing;
   ```
3. El nombre es el que firma los mensajes ("Te escribe Ale, de Sastrería Taya"). Para la demostración con María y Nazarena, cada una entra con su usuaria.
4. **Contraseña olvidada:** **Authentication** → **Users** → la usuaria → **Reset password** (o borrarla y crearla de nuevo).

### 9.3. Entrar y cargar la demostración
1. Abrí `https://aletaye.github.io/sastreria-taya/backoffice/entrar.html` y entrá con tu correo y contraseña.
2. Arriba aparece **Modo demostración** y el botón **Cargar demostración para hoy** (solo para administración).
3. Tocalo: se borran los datos de demostración y se vuelven a cargar, con fechas alrededor de hoy. Se puede repetir antes de cada sesión de entrenamiento. Hasta el 28/12/2026 **se borraba todo**; desde el `015` solo se borra lo que tiene la marca de demostración y los datos reales no se tocan (sección 18).
4. Mientras esté en modo demostración, **WhatsApp se abre sin número**: nunca se le escribe a nadie por error.
5. Las reservas nuevas de Cal.com siguen llegando solas y aparecen en "Hoy" junto con las de la demostración.

### 9.4. Qué probar
Todo lo del prototipo, ahora sobre la base: mensajes (mandado, no mandar, deshacer), pruebas (vino, no vino, eligió prenda, anotar), alquiler (con prenda existente y con alta nueva con foto), trastienda (ajuste hecho), retiros (entregar, cobrar, retira hoy, deshacer), devoluciones, tintorería, buscar prenda, inventario (alta, foto, "En la web"). Con dos personas a la vez: lo que hace una aparece en la pantalla de la otra al volver a la pestaña (o en 2 minutos).

**Si algo da error:** el mensaje que aparece abajo viene de la base y dice qué pasó. Si no se entiende, mandame una captura (sin contraseñas).

### 9.5. Al abrir con datos reales (más adelante)
Cuando María y Nazarena den el OK: borrar los datos de demostración y apagar el modo demostración (WhatsApp empieza a abrirse con el número de la clienta). Lo hacemos juntos con un script; no lo hagas antes.

## 10. Que un mensaje no se mande dos veces (19/12/2026)
1. **SQL Editor** → **New query**. Pegá el contenido de `supabase/007_aviso_ya_mandado.sql` y tocá **Run**. Va después de `006`. Se puede correr más de una vez sin problema.
2. Abajo tiene que aparecer una tabla con 2 filas: `estado_aviso` y `registrar_aviso`, las dos con `search_path=""`.
3. **Qué cambia:** al tocar **Abrir WhatsApp**, la pantalla pregunta si alguien ya mandó ese mensaje hoy. Si lo mandó la otra persona, no abre WhatsApp y avisa "Ya lo mandó María a las 15:40". Y si las dos lo abren a la vez, la segunda que toca **Sí, mandado** recibe ese aviso y el registro queda a nombre de la primera.
4. **Orden:** primero ejecutá `007`, después se publica la pantalla. Si la pantalla nueva se publica antes, igual funciona (abre WhatsApp como antes), pero hasta que ejecutes `007` la base no controla nada.
5. **Para probarlo con María y Nazarena:** las dos entran a "Hoy" en sus celulares. Una toca **Abrir WhatsApp** en un mensaje y después **Sí, mandado**. La otra, sin refrescar, toca **Abrir WhatsApp** en el mismo mensaje: no se abre WhatsApp y aparece el aviso con el nombre y la hora.

## 11. Auditoría: quién cargó y quién cambió cada registro (19/12/2026)
1. **SQL Editor** → **New query**. Pegá el contenido de `supabase/008_auditoria.sql` y tocá **Run**. Va después de `007`. Se puede correr más de una vez sin problema y no borra nada.
2. Abajo tiene que aparecer una tabla con 9 filas (de `alquiler_prendas` a `pruebas`), todas con `columnas` = 4 y `trigger` = true.
3. **Qué cambia:** cada clienta, prenda, prueba, alquiler, pago (y los días cerrados, la configuración y las plantillas) guarda quién lo cargó y cuándo, y quién lo cambió por última vez y cuándo. Lo completa la base con la usuaria que inició sesión; desde la pantalla no se puede poner otro nombre. En la pantalla no se ve nada nuevo por ahora.
4. **Vacío** en "quién" quiere decir que entró sin usuaria: una reserva por la web (Cal.com), algo cargado desde el SQL Editor, o un registro de antes de este script.
5. **La pantalla no hay que volver a publicarla** por este cambio.
6. **Para ver qué cargó una usuaria entre dos fechas** (por ejemplo, para borrar a mano datos de prueba). Solo mira, no borra nada. Cambiá el correo y las fechas:
   ```sql
   -- Lo que cargó una usuaria entre dos fechas (clientas, pruebas, alquileres y pagos). Solo mira: no borra nada.
   -- Cambiá el correo y las dos fechas (hora de Uruguay; "hasta" no se incluye).
   with quien as (
     select id from auth.users where lower(email) = lower('correo-de-la-usuaria@ejemplo.com')
   ), rango as (
     select timestamptz '2026-12-19 00:00 America/Montevideo' as desde,
            timestamptz '2026-12-20 00:00 America/Montevideo' as hasta
   )
   select que, cargado, detalle, id
   from (
     select 'clienta' as que, c.creado_en as en, c.id,
            c.nombre || coalesce(' ' || c.apellido, '') || ' · ' || c.celular as detalle
     from public.clientas c
     where c.creado_por = (select id from quien)
     union all
     select 'prueba', p.creado_en, p.id,
            cl.nombre || coalesce(' ' || cl.apellido, '') || ' · ' || to_char(p.inicio at time zone 'America/Montevideo', 'DD/MM HH24:MI') || ' · ' || p.estado
     from public.pruebas p join public.clientas cl on cl.id = p.clienta_id
     where p.creado_por = (select id from quien)
     union all
     select 'alquiler', a.creado_en, a.id,
            cl.nombre || coalesce(' ' || cl.apellido, '') || ' · retira ' || to_char(a.fecha_retiro, 'DD/MM') || ' · ' || a.estado || ' · $ ' || a.precio
     from public.alquileres a join public.clientas cl on cl.id = a.clienta_id
     where a.creado_por = (select id from quien)
     union all
     select 'pago', g.creado_en, g.id,
            cl.nombre || coalesce(' ' || cl.apellido, '') || ' · ' || g.tipo || ' $ ' || g.monto || ' (' || g.medio || ')'
     from public.pagos g join public.alquileres a on a.id = g.alquiler_id join public.clientas cl on cl.id = a.clienta_id
     where g.creado_por = (select id from quien)
   ) x
   cross join lateral (select to_char(x.en at time zone 'America/Montevideo', 'DD/MM/YYYY HH24:MI') as cargado) h
   where x.en >= (select desde from rango) and x.en < (select hasta from rango)
   order by x.en;
   ```
   Muestra qué es (clienta, prueba, alquiler o pago), cuándo se cargó, un detalle para reconocerlo y su `id` (el que se usa para borrarlo a mano).

## 12. Cambiar la grifa de una prenda (19/12/2026)
1. Primero tiene que estar corrido el `008` (sección 11). Si no está, el 009 se frena con el aviso "Falta la auditoría: corré primero 008_auditoria.sql…" y no aplica nada.
2. **SQL Editor** → **New query**. Pegá el contenido de `supabase/009_cambiar_grifa.sql` y tocá **Run**. Se puede correr más de una vez y no borra nada.
3. Abajo tiene que aparecer una fila con `tabla`, `funcion`, `control_en_prendas` y `auditoria`, todas en `true`.
4. **Qué cambia:** en cada tarjeta de Inventario aparece "Cambiar grifa" (solo ahí, no en "Hoy"). El código anterior queda guardado y no se puede volver a usar. Buscar por un código viejo encuentra la prenda con el aviso "Grifa reemplazada: ahora es …".
5. **Publicar la pantalla:** después de correr el 009, subí los cambios a GitHub. Si la pantalla nueva se publica antes, funciona igual, pero "Cambiar grifa" da error hasta que corras el script.
6. Para ver todos los cambios de grifa (solo mira, no borra nada):
   ```sql
   select p.codigo as ahora, x.codigo as antes, x.motivo, x.nota,
          to_char(x.reemplazado_en at time zone 'America/Montevideo', 'DD/MM/YYYY HH24:MI') as cuando, f.nombre as quien, p.nombre
   from public.prenda_codigos_anteriores x
   join public.prendas p on p.id = x.prenda_id
   left join public.perfiles f on f.id = x.reemplazado_por
   order by x.reemplazado_en;
   ```

## 13. Comentario del accesorio genérico (20/12/2026)
1. Primero tienen que estar corridos el `008` y el `009` (secciones 11 y 12). Si falta el 008, el 010 se frena con "Falta la auditoría…" y no aplica nada.
2. **SQL Editor** → **New query**. Pegá el contenido de `supabase/010_comentario_generico.sql` y tocá **Run**. Se puede correr más de una vez y no borra nada.
3. Abajo tiene que aparecer una fila con `columna`, `limite_60` y `sumar_prenda`, todas en `true`.
4. **Qué cambia:** al agregar a un alquiler un accesorio genérico (por ejemplo 5 000 011 Zapatos), debajo de "Ajustes" aparece "Comentario" (hasta 60 letras). Lo que se escribe se ve pegado al nombre en todo el sistema: «Zapatos (sandalias negras)», también en los mensajes y en la etiqueta.
5. **Orden:** corré el 010 **antes** de subir la pantalla nueva. Si la pantalla se publica antes, el alquiler se guarda igual pero el comentario se pierde sin aviso (la base vieja no lo conoce).
6. Para ver los comentarios cargados (solo mira, no borra nada):
   ```sql
   select a.fecha_retiro, c.nombre, p.codigo, p.nombre, ap.comentario
   from public.alquiler_prendas ap
   join public.alquileres a on a.id = ap.alquiler_id
   join public.clientas c on c.id = a.clienta_id
   join public.prendas p on p.id = ap.prenda_id
   where ap.comentario is not null
   order by a.fecha_retiro desc;
   ```

## 14. La prenda, corta, en los mensajes (26/12/2026)
1. **Orden:** primero tiene que estar publicada la pantalla nueva de "Hoy" (el commit que trae `{tu_prenda}`). Si corrés el 011 antes, los mensajes mostrarían la palabra `{tu_prenda}` tal cual. Al revés no pasa nada: con la pantalla nueva y las plantillas viejas, los mensajes siguen saliendo con el nombre completo.
2. **SQL Editor** → **New query**. Pegá el contenido de `supabase/011_prenda_corta_en_mensajes.sql` y tocá **Run**. Se puede correr más de una vez y no borra nada: solo cambia el texto de 4 plantillas.
3. Abajo tienen que aparecer 4 filas (`devolucion_atrasada`, `prenda_lista`, `recordatorio_devolucion`, `retiro_atrasado`) con `usa_tu_prenda` en `true`.
4. **Qué cambia:** los mensajes dicen «tu vestido y los accesorios» en vez de «tu vestido largo negro con cuello halter, cartera de fiesta perlada y anillos». Mujer «vestido», niña «vestido de niña», hombre «traje» (también smoking y frac), niño «traje de niño», un nombre que empieza con "Saco" «saco», y todo lo del área 5 «los accesorios». Dos iguales: «tus 2 trajes»; solo accesorios: «tus accesorios». La pantalla y la etiqueta siguen mostrando el nombre completo.
5. Si en "Hoy" ya habías editado el texto de un mensaje de hoy, ese texto queda como lo dejaste (se guarda en el navegador): tocá otro día o borrá el cambio a mano.

## 15. Pago/Entrega: cobrar una deuda después (27/12/2026)
1. **Orden:** primero el 012, después se publica la pantalla. Si la pantalla llega antes, el botón "Pago/Entrega" aparece pero al anotar avisa que no encuentra la función `pagar_deuda` (no guarda nada ni rompe nada).
2. **SQL Editor** → **New query**. Pegá el contenido de `supabase/012_pago_deuda.sql` y tocá **Run**. Se puede correr más de una vez y no borra nada.
3. Abajo tiene que aparecer una fila: en `tipos_de_pago` tiene que estar `'deuda'` y `funcion_creada` en `true`.
4. **Qué cambia:** en Inventario → Clientas, la ficha de quien tiene "Debe" lleva el botón **Pago/Entrega**. Se escribe lo que trae (todo o una parte) y cómo paga; se puede anotar varias veces hasta completar. La base reparte el monto entre los alquileres que deben, del más viejo al más nuevo, y no deja pagar de más. Al completar, el "Debe" desaparece de todas las pantallas.
5. **Dónde queda:** en la tabla `pagos`, con `tipo = 'deuda'`, la fecha, el medio y quién lo anotó (`registrado_por`). Para ver los de una clienta:
   ```sql
   select p.fecha, p.monto, p.medio, pe.nombre as anoto
   from pagos p join alquileres a on a.id = p.alquiler_id
   join clientas c on c.id = a.clienta_id left join perfiles pe on pe.id = p.registrado_por
   where p.tipo = 'deuda' and c.nombre ilike 'Bruno%'
   order by p.fecha;
   ```
6. **Si se anotó mal:** por ahora no hay "Deshacer" en la pantalla. Se borra ese pago en el SQL Editor (`delete from pagos where id = '…'`, con el id que da la consulta de arriba agregando `p.id`).

## 16. Configuración de la agenda (28/12/2026)
Primera etapa de la reserva propia, sin Cal.com: horario, probadores, días cerrados y horarios bloqueados se cargan desde el back-office.
1. **Orden:** primero el 013, después se publica la pantalla. Si la pantalla llega antes, todo sigue andando con el horario de siempre y "Configuración" avisa que falta el 013 (se ve pero no se puede cambiar).
2. **SQL Editor** → **New query**. Pegá el contenido de `supabase/013_configuracion_agenda.sql` y tocá **Run**. Se puede correr más de una vez y no borra nada.
3. Abajo tiene que aparecer una fila: `horario_semana` con los 7 días (del `"0"` domingo, vacío, al `"6"` sábado), `dias_abiertos` = `{1,2,3,4,5,6}`, `probadores` 2, `duracion_prueba_min` 30, las reglas de la web (21, 1, 4, 15) y `tabla_bloqueos` = `horarios_bloqueados`.
4. **Qué cambia:** en el menú del nombre aparece **Configuración**. Ahí se carga el horario de cada día (un día sin horario queda cerrado; puede tener hasta 3 horarios, por ejemplo mañana y tarde), los probadores (lugares por turno), la duración del turno, los días cerrados y feriados, y los horarios bloqueados (unas horas de un día). Hoy, Agenda y "Anotar" lo usan enseguida. Las reglas de "Reserva por la web" se guardan ya, pero se usan cuando esté la página de reserva (etapa 2).
5. **Quién puede:** solo administración (lo controla la base). El resto del equipo ve la pantalla para consultar.
6. **Lo que no hace:** cerrar un día o bloquear un horario **no borra ni mueve** las pruebas anotadas; la pantalla avisa "Hay 2 pruebas anotadas: avisales…". Tampoco cambia Cal.com: mientras siga funcionando, un feriado o un bloqueo hay que cargarlo también ahí.
7. Para ver lo cargado desde el SQL Editor:
   ```sql
   select * from dias_cerrados where fecha >= current_date order by fecha;
   select fecha, desde, hasta, motivo from horarios_bloqueados where fecha >= current_date order by fecha, desde;
   ```

## 17. Reserva de pruebas desde la web (28/12/2026)
Etapa 2 de la reserva propia. La página `reservar.html` muestra los horarios con lugar (según Configuración) y guarda la reserva en la base. Archivos: `supabase/014_reserva_web.sql`, `supabase/functions/reservar/index.ts`, `reservar.html`, `js/reservar.js`, `css/reservar.css`.

**Cómo está protegida:** la web solo puede *consultar* horarios (`disponibilidad`, que nunca devuelve nombres). Para *reservar* pasa por la Edge Function `reservar`, que primero le pregunta a **Cloudflare Turnstile** si quien reserva es una persona (un control casi siempre invisible, sin "elegí los semáforos"). Solo esa función, con la clave secreta del servidor, puede guardar.

### 17.1. Preparar la base
1. **SQL Editor** → **New query**. Pegá `supabase/014_reserva_web.sql` y tocá **Run**. Se puede correr más de una vez. **Orden:** el `014` y el `015` (sección 18) no dependen uno del otro: se pueden correr en cualquier orden. Los números dicen cuándo se escribió cada script; el `015` se corrió primero (28/12/2026) porque la demostración era urgente.
2. Abajo aparece una fila: `reglas` (21, 1, 4, 15…), y el primer día con horarios para 1 persona y para 3 (para 3 hay menos horarios: necesitan dos turnos seguidos).
3. Qué cambia en el back-office: las reservas de la web llevan la marca **"Reserva web"**; en un grupo, cada acompañante aparece con su nombre y "Viene con …". La **confirmación** de una reserva web entra a la lista de mensajes de "Hoy" (si la prueba es al día siguiente, sale directamente el recordatorio), y el recordatorio va una sola vez por grupo.

### 17.2. Secreto de Turnstile (de prueba, por ahora)
Mientras no esté la cuenta de Cloudflare se usan las claves de **prueba** que publica Cloudflare: siempre dejan pasar. Sirven para probar todo; antes de difundir la página se cambian por las reales (17.5).
1. Supabase → **Edge Functions** → **Secrets** → **Add new secret**.
2. Nombre: `TURNSTILE_SECRET`. Valor: `1x0000000000000000000000000000000AA` (la clave secreta de prueba de Cloudflare: es pública, no hay problema en que esté acá). Guardá.

### 17.3. Crear la función
1. **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. Nombre: `reservar` (exacto, en minúsculas).
3. Borrá el ejemplo y pegá todo `supabase/functions/reservar/index.ts`. **Deploy function**.
4. En la función → **Details**: **apagá "Verify JWT"**. Guardá. (La página no tiene sesión; la protege Turnstile.)
5. Solo acepta pedidos que vienen de `https://aletaye.github.io` (y de `localhost:8000` para probar en la computadora). Si la web pasa a otra dirección, se agrega un secreto `ORIGENES_EXTRA` con esa dirección (varias, separadas por coma). Para el dominio `sastreriataya.com.uy` (contratado, sin conectar al 30/12/2026): `https://www.sastreriataya.com.uy,https://sastreriataya.com.uy` (pasos en `docs/dominio.md`).

### 17.4. Probar
**Estado: pruebas hechas por Ale (30/12/2026); la consulta sobre los acompañantes se resolvió con el 017 (sección 20). Sigue: apagar Cal.com (17.6).**

1. Abrí https://aletaye.github.io/sastreria-taya/reservar.html en el celular.
2. Elegí 1 persona, un día y un horario; completá con tu nombre y celular y tocá **Reservar**. Tiene que decir "Recibimos tu reserva".
3. En el back-office → **Agenda**, ese día: tiene que aparecer con "Reserva web". En **Hoy → Mensajes** aparece la confirmación (si la prueba no es mañana).
4. Probá un grupo de 3 o 4: tienen que quedar en dos turnos seguidos, cada acompañante con su nombre.
5. Probá reservar dos veces con el mismo celular: la segunda vez dice "Ya tenés una prueba reservada…".
6. Al terminar, borrá las pruebas de prueba en el SQL Editor:
   ```sql
   delete from pruebas where origen = 'web' and inicio > now();
   ```
   (Borra todas las reservas web por venir: usalo solo mientras se está probando.)
7. **Si algo falla:** Edge Functions → `reservar` → **Logs** muestra el día, la hora y el mensaje (sin nombres ni celulares).

### 17.5. Antes de difundir: claves reales de Turnstile
1. Crear una cuenta gratuita en https://dash.cloudflare.com (con el Gmail del local).
2. **Turnstile** → **Add widget**: nombre "Reserva Taya", dominios `aletaye.github.io` y `sastreriataya.com.uy`, modo **Managed**.
3. Cloudflare da dos claves: la **Site Key** (pública) va en `js/reservar.js`, constante `TURNSTILE_SITIO` (me la pasás y la cambio); la **Secret Key** la guardás vos en Supabase, en el secreto `TURNSTILE_SECRET` (reemplaza el de prueba). **La Secret Key no me la mandes ni la pegues en el código.**

### 17.6. Los botones del sitio y Cal.com
- **Desde el 29/12/2026** los botones "Reservá tu prueba" de la página principal (`propuesta-3.html`) llevan a `reservar.html`, en la misma pestaña (constante `RESERVA` en `js/propuesta-3.js`; antes iban a Cal.com). Las propuestas viejas (4 a 12) siguen con Cal.com: son solo para comparar diseños.
- **Apagar Cal.com, cuando la reserva nueva esté probada:** borrar el webhook en Cal.com (sección 7.6, al revés), borrar las reservas de prueba que haya en Cal.com y ocultar o borrar el evento "Prueba de vestuario". La función `cal-webhook` de Supabase puede quedar: sin el webhook no recibe nada.
- **Sin convivencia (decidido el 28/12/2026):** se deja Cal.com y no hace falta que funcionen las dos a la vez. Como la web no está abierta al público ni a los buscadores, no importa si por unos días no se puede reservar desde ella. Al pasar los botones se apaga el webhook de Cal.com y se borran sus reservas de prueba.

## 18. La demostración ya no borra los datos reales (28/12/2026)
Hasta ahora **"Cargar demostración para hoy" borraba todo** (clientas, prendas, pruebas, alquileres, pagos y mensajes). Ya hay datos reales (prendas catalogadas, reservas por la web), así que con el `015` cada fila sabe si es de demostración (columna `es_demo`) y el botón borra y vuelve a cargar **solo la demostración**. Archivo: `supabase/015_datos_demo.sql`.

1. **Importante, hasta correr el 015: no toquen "Cargar demostración para hoy".** Todavía usa la función vieja, que borra todo.
2. **SQL Editor** → **New query**. Pegá el contenido de `supabase/015_datos_demo.sql` y tocá **Run**. Se puede correr más de una vez y no borra nada.
3. **Qué hace con lo que ya está cargado:** busca la última demostración (la carga en una sola operación, así que todas sus filas tienen la misma hora de creación; la saca de las clientas de demostración, celulares 099 000 101 a 099 000 114) y la marca como demostración. Lo creado en otro momento (prendas catalogadas, reservas, clientas reales) queda como real. Lo que se hizo en la pantalla sobre una clienta de demostración (una prueba anotada, un alquiler, un pago, un mensaje) también queda como demostración.
4. **Revisá el resultado:** abajo aparece una tabla con cuántas filas de cada tabla son de demostración y cuántas reales. Si la demostración estaba cargada: 14 clientas, 36 prendas, 13 pruebas y 10 alquileres de demostración (algunas más si practicaron anotando pruebas o alquileres para ellas). Para ver las prendas reales:
   ```sql
   select codigo, nombre from prendas where not es_demo order by codigo;
   ```
   Si alguna quedara mal marcada, se corrige desde acá (la pantalla no puede cambiar esta marca):
   ```sql
   update prendas set es_demo = false where codigo = '1234567';   -- es real
   ```
5. **Qué cambia en la pantalla:**
   - Las tarjetas de datos de demostración llevan la marca **DEMO** (borde punteado): mensajes, pruebas (en Hoy y Agenda), retiros, devoluciones, trastienda, tintorería, buscador, prendas y clientas de Inventario.
   - "Cargar demostración para hoy" pregunta "Se borran los datos de demostración (los que tienen la marca «Demo») y se vuelven a cargar…" y **no toca lo real**.
   - Si una prenda real se agregó a un alquiler de demostración (por ejemplo, practicando), al borrar la demostración vuelve a "disponible".
   - Si el código de una prenda de la demostración ya lo tiene una prenda real (o lo tuvo, por una grifa cambiada), la demostración usa otro código de la misma área, desde arriba (1 999 999, 1 999 998…), y lo avisa al cargar. La prenda real no se toca.
   - Lo nuevo que se crea en la pantalla, por la reserva web o por Cal.com es real.
6. **Lo que no cambia:** solo administración puede cargar la demostración y solo con el modo demostración prendido. Mientras esté prendido, WhatsApp se abre sin número.
7. **Tené en cuenta:** las pruebas de la demostración ocupan lugares en la agenda, así que la página de reserva también los ve ocupados.

## 19. Dirección en los mensajes (29/12/2026)
**Estado: ejecutado con éxito (30/12/2026). Reemplazado por la sección 23: la dirección correcta es Rivera 340, no 430.**

Los mensajes de recordatorio y de confirmación de prueba decían «en calle Rivera». La dirección correcta es **Rivera 430**. En las páginas ya está corregida; en los mensajes, el texto vive en la base (tabla `plantillas`), así que hay que correr un script.
1. **SQL Editor** → **New query**. Pegá `supabase/016_direccion.sql` y tocá **Run**. Se puede correr más de una vez.
2. Abajo aparecen las plantillas que nombran la calle: tienen que decir «en Rivera 430».
3. Cambia solo esas palabras: si María o Nazarena habían editado otra parte del texto, se conserva.
4. Los textos editados en un celular (guardados en ese navegador) no cambian solos: si alguno dice «calle Rivera», se corrige a mano en la pantalla del mensaje.

## 20. Un acompañante pasa a ser cliente (30/12/2026)
**Estado: ejecutado con éxito (30/12/2026).**

En una reserva web de varias personas, todas quedan a nombre de quien reservó. Con este script, un acompañante que vino puede tener su propia ficha, y su alquiler y sus mensajes van a su nombre y su celular.
1. **SQL Editor** → **New query**. Pegá `supabase/017_acompanante_cliente.sql` y tocá **Run**. Abajo tiene que decir `listo`. No cambia ningún dato y se puede correr más de una vez.
2. Después se publica la pantalla (`git push`). En ese orden: si la pantalla se publica primero, el botón aparece pero da error hasta que se corra el script.
3. **Probar** en Hoy › Pruebas, con una reserva web de 2 o más personas para hoy (la web reserva desde el día siguiente, así que se prueba el día de la reserva):
   - Tocá **Vino** en un acompañante: aparecen "Eligió prenda" y "Crear como cliente".
   - **Adulto:** "Crear como cliente" → celular → guardar. La tarjeta pasa a mostrar su celular y "Vino con …". Después, "Eligió prenda": en Retiros sale a su nombre.
   - **Menor:** directamente "Eligió prenda". El campo "Lo usa otra persona" ya tiene su nombre, y en Retiros sale el adulto con "Lo usa: …".

## 21. Talle, largo y color de una prenda (30/12/2026)
**Estado: ejecutado con éxito (30/12/2026).**

El alta de una prenda ahora permite elegir talle, largo y color (opcionales). La base necesita dónde guardarlos.
1. **SQL Editor** → **New query**. Pegá `supabase/018_talle_largo_color.sql` y tocá **Run**. Abajo tiene que decir `listo`. No cambia ningún dato y se puede correr más de una vez.
2. Después se publica la pantalla (`git push`). En ese orden: la pantalla actual sigue andando con el script ya corrido, pero la pantalla nueva no puede dar de alta prendas sin él.
3. **Probar** en Inventario → "Dar de alta una prenda": elegí talle, largo y color, y guardá. Los tres se ven en la tarjeta, debajo del nombre. Con **Editar**, en la misma tarjeta, se completan o corrigen después.

## 22. Mejorar foto: guardar también la original (30/12/2026)
**Estado: ejecutado con éxito (30/12/2026).**

"Mejorar foto" guarda la foto mejorada como otro archivo. La base necesita dónde anotar cuál era la original, para poder volver.
1. **SQL Editor** → **New query**. Pegá `supabase/019_foto_mejorada.sql` y tocá **Run**. Abajo tiene que decir `listo`. No cambia ningún dato y se puede correr más de una vez.
2. Se puede correr antes o después de publicar la pantalla: sin el script, el botón "Mejorar foto" no aparece y todo lo demás funciona igual.
3. **Probar** en Inventario: recargá la página, tocá **Mejorar foto** en una prenda con foto, compará y elegí **Usar la mejorada**. Después, **Volver a la original**. Las dos fotos quedan en Storage → `prendas` → la carpeta con el código.

## 23. Dirección correcta: Rivera 340 (31/12/2026)
**Estado: ejecutado con éxito (31/12/2026).**

El 016 había dejado «Rivera 430» en los mensajes, y la dirección es **Rivera 340**. En las páginas ya está corregida; en los mensajes, el texto vive en la base (tabla `plantillas`).
1. **SQL Editor** → **New query**. Pegá `supabase/020_direccion_340.sql` y tocá **Run**. Se puede correr más de una vez, antes o después de publicar.
2. Abajo aparecen las plantillas que nombran la calle: tienen que decir «en Rivera 340».
3. Los textos editados en un celular (guardados en ese navegador) no cambian solos: si alguno dice «430», se corrige a mano en la pantalla del mensaje.
4. En Cal.com, mientras siga prendido, la dirección del evento se cambia a mano (`docs/guia-cal-com.md`).
