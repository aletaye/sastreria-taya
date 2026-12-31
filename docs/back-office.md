# Back-office de Sastrería Taya — diseño (etapa 4)

Estado: **borrador del 06/12/2026**, a revisar con María y Nazarena.
Archivos: `supabase/001_esquema.sql` (base de datos), `supabase/003_revision.sql` (revisión del 09/12/2026), `backoffice/hoy.html` (prototipo de la pantalla "Hoy" con datos de prueba) y `backoffice/mapa.html` (mapa del recorrido, de los estados y de las pantallas por etapa).

## Decisiones de partida (06/12/2026)
- Las prendas se identifican con un **código numérico de 7 cifras** que se escribe con el teclado. Sin QR por ahora.
- **No habrá un teléfono del local por ahora.** Los mensajes salen del WhatsApp personal de María o de Nazarena, **a mano**: ellas quieren un trato personal con cada clienta.
- El sistema **asiste**: calcula a quién hay que escribirle hoy, prepara el texto firmado por quien lo manda y abre WhatsApp con el texto ya escrito. La persona lo lee, lo cambia si quiere y lo manda.
- Automatizar los avisos (API de Meta) queda para una segunda etapa, cuando haya número del local.

## Correcciones de la primera revisión (06/12/2026)
1. **En tintorería:** la prenda ya tenía ese estado. Ahora "Hoy" tiene una sección Tintorería que muestra cuándo vuelve cada prenda y un botón "Volvió: disponible".
2. **Código como `1 000 001`:** se muestra y se escribe así; el campo agrupa los números solo. La ficha de la prenda muestra la foto, o "Foto pendiente" si no tiene.
3. **Anotar pruebas en el local:** en Pruebas, el botón "Anotar una prueba en el local" o tocando un turno libre. Pide celular (si ya es clienta la reconoce), nombre y turno. Si el turno está lleno, entra como "Extra". Función `anotar_prueba`.
4. **De la prueba a la trastienda:** "Vino" y después "Eligió prenda" abren el alquiler: el código de cada prenda (o el alta de una prenda nueva, con foto y su código para la grifa), los ajustes, las fechas (se completan con el día de la fiesta y se pueden cambiar), el precio y la seña, que es obligatoria. Las prendas pasan al estado **En trastienda** (antes se llamaba "en depósito"). La sección Trastienda tiene "Marcar ajuste hecho"; cuando no queda ninguno, aparece el mensaje "Prenda lista". Funciones `crear_alquiler` y `marcar_ajuste`.
5. **Dos caminos al devolver:** "Recibida: a tintorería" o "Recibida: queda disponible". Función `registrar_devolucion`.

Además: en Retiros, "Cobré y entregué" o "Entregar sin cobrar" (`entregar_alquiler`), y cada acción se puede deshacer en el día.

## El código de prenda (cambiado el 08/12/2026)
- Es el **número impreso en la grifa** que se cose en la prenda: **7 cifras**, que se muestran como `1 000 001`.
- La **primera cifra es el área**: 1 mujer, 2 hombre, 3 niñas, 4 niños, 5 accesorios (carteras, zapatos, corbatas, moños, bijouterie, chales).
- Las grifas vienen impresas en **bolsas, una por área**, con números que no se repiten. **No son correlativas ni tienen dígito de control.** Al dar de alta una prenda se saca una grifa de la bolsa y se escribe su número; la única regla es que **no exista ya en el catálogo** (la base lo rechaza y dice de qué prenda es).
- La primera cifra **propone** el área en el alta, pero se puede cambiar: si se acaban las grifas de una bolsa, se usa una de otra. Más adelante, cuando María y Nazarena estén entrenadas, se puede agregar un aviso si no coinciden.
- Como no hay dígito de control, un error de tipeo puede encontrar otra prenda: por eso la búsqueda y el alquiler **muestran la foto y el nombre** para confirmar.
- Antes (hasta el 06/12) el código era correlativo con dígito de control (`siguiente_codigo()`); se quitó porque las grifas vienen numeradas de fábrica.
- **Si la grifa se pierde o se deteriora** (19/12/2026): se le cose otra y se cambia el código con "Cambiar grifa". El código anterior queda guardado y **no se vuelve a usar** (ver "Cambiar la grifa de una prenda", más abajo).

## Segunda revisión (08/12/2026)
1. **Datos de prueba con catálogo:** 33 prendas (12 de mujer, 7 de hombre, 3 de niñas, 3 de niños, 8 accesorios) con códigos correlativos por área solo para ubicarlas (`1 000 001…`, `2 000 001…`). Fotos: las 7 ilustrativas de la web y 22 fotos con licencia libre (Wikimedia Commons y Flickr vía Openverse; créditos en Inventario y en `js/datos-prueba.js`). Algunas no tienen foto a propósito. Sin fotos de caras de chicos reales: las de niñas son vestidos sobre muñecas o sueltos.
2. **Pantalla Inventario** (`backoffice/inventario.html`): prendas con filtro por área y estado, buscador por código o nombre, alta con el número de la grifa y lista de clientas con sus alquileres y regalos.
   **Aviso "Debe $ xxx"** (17/12/2026, solo informativo): deuda de cada alquiler ya entregado (la tiene o devuelto) = precio total − lo pagado. El saldo de un alquiler reservado o listo no es deuda. No traba ninguna acción. Va debajo del nombre de la clienta en todas las pantallas (suma de sus alquileres) y, en Clientas, al final de la línea de cada alquiler que debe. Se calcula igual que la vista `alquileres_saldo`; la deuda se cerrará desde la administración contable. **Pago/Entrega (27/12/2026, `supabase/012`):** en Inventario → Clientas, la ficha de quien debe tiene ese botón en la barra (acción principal): se anota lo que trae, todo o una parte, y el medio; se repite hasta completar. `pagar_deuda` lo reparte del alquiler más viejo al más nuevo, no deja pagar de más y lo guarda en `pagos` con tipo `deuda` (aparte de seña y saldo, para el futuro estado de cuenta). Al completar, el aviso desaparece en todo el sistema.
3. **Regalo o cortesía:** casilla opcional por alquiler y qué se regaló (`alquileres.regalo`, `regalo_detalle`). Se marca al crear el alquiler, en Retiros o en Trastienda. Si la clienta ya recibió algo antes, se avisa ("Ya recibió antes: muestra de perfume") para no repetir.
4. **Agregar prendas a un alquiler** en cualquier momento antes de la entrega: botón "Agregar prenda" en Pruebas (si ya alquiló), Retiros y Trastienda. Mismos controles que al alquilar (código, choque de fechas). Se puede sumar un monto al precio. Si lo agregado trae ajustes, el alquiler vuelve a "Esperando ajustes"; el mensaje "Prenda lista" no se repite si ya se mandó. Función `agregar_prendas`. Todo lo que se agrega se alquila y vuelve.
5. **Etiqueta adhesiva:** cada prenda del alquiler tiene "Imprimir etiqueta" con la vista previa: nombre y apellido, día de retiro grande, recuadro AJUSTES y el código de la prenda. Se pensó primero para un rollo de 62 mm en negro y rojo, con el diálogo del navegador; desde el 27/12/2026 la impresora es la **Marklife X4** (solo negro; etiquetas de **80 × 50 mm** desde el 29/12/2026, apaisadas, en las dos maneras de imprimir) y en Chrome para Android se imprime directo por Bluetooth (ver más abajo y `docs/impresora.md`). En la Trastienda se puede reimprimir. Sin QR por ahora. Una vez impresa, su botón queda en verde en la barra (26/12/2026; se guarda en el navegador y se apaga si cambia el contenido de la etiqueta, para reimprimirla). **Impresora Bluetooth (27/12/2026):** en Chrome para Android (y Chrome en computadora) la hoja muestra la etiqueta tal como sale en la Marklife X4 (80 × 50 mm, blanco y negro) y el botón principal "Imprimir por Bluetooth" (Web Serial + TSPL, `js/impresora.js`). Avisa si la impresora no está conectada, tiene la tapa abierta o no tiene etiquetas. La primera vez se elige la impresora; después se usa sola. "Imprimir desde el navegador" queda como segunda opción (y es la única en iPhone).
6. **Alta con el número de la grifa:** en el alquiler ("Es una prenda nueva") y en Inventario se escribe el código de la grifa. Función `alta_prenda`.
7. **Accesorios genéricos:** para no catalogar cada accesorio chico en esta primera etapa, un código puede representar un tipo ("5 000 009 Collar", "5 000 010 Anillos", "5 000 011 Zapatos"). Se marca con la casilla "Accesorio genérico" al darlo de alta (solo en accesorios). Un genérico **se entrega y se devuelve con cada alquiler como cualquier prenda** (aparece en Trastienda, Retiros y Devoluciones y lleva su etiqueta). Lo único que no se controla es el **stock**: puede estar en varios alquileres a la vez y su estado queda siempre "Disponible". (Aclarado el 19/12/2026: la ficha decía "se presta sin controlar fechas", que daba a entender otra cosa; ahora la ficha y la tarjeta de Inventario muestran en qué alquileres en curso está.) Los accesorios catalogados uno por uno (por ejemplo la cartera 5 000 001) se controlan como cualquier prenda. El inventario se irá cargando de a poco. Columna `prendas.generico`.
8. **Respuestas (08/12/2026):** después de la entrega no se agregan prendas (sería un alquiler nuevo); si se agrega algo con ajustes a un alquiler ya avisado, no se repite el mensaje "Prenda lista"; etiqueta por prenda.

## Tablas
| Tabla | Para qué |
|---|---|
| `perfiles`, `perfil_roles` | El equipo. Cada persona puede tener varios roles: administración, atención, arreglos |
| `configuracion` | Duración de la prueba (30 min), probadores (2), días de tintorería (2), horario y días abiertos |
| `dias_cerrados` | Feriados y cierres (25/12, 1/1…) |
| `clientas` | Nombre, celular (+598…), correo opcional, CI y dirección solo al alquilar, cumpleaños sin año, consentimiento de promociones |
| `prendas` | Código (número de la grifa; la primera cifra es el área), nombre, área, tipo, talle, color, foto, estado (disponible, en trastienda, alquilada, tintorería, en reparación, de baja) y publicación (sin publicar → propuesta lista → publicada) |
| `pruebas` | Citas: vienen de Cal.com o se anotan en el local; estado agendada / vino / no vino / cancelada |
| `alquileres` + `alquiler_prendas` | Fechas de retiro y devolución, estado (reservado → listo → retirado → devuelto), regalo o cortesía, arreglos de cada prenda |
| `pagos` | Seña, saldo u otro, con medio y quién lo registró. La vista `alquileres_saldo` calcula lo que falta cobrar |
| `plantillas` | Textos base de los mensajes (6), con variables `{nombre}`, `{quien}`, `{dia}`, `{hora}`, `{prenda}`, `{retiro}` |
| `avisos` | Registro de cada mensaje: quién lo mandó, cuándo y con qué texto, o si se decidió no mandarlo |

**Seguridad:** todas las tablas usan Row Level Security. Sin sesión iniciada del equipo no se ve nada. Borrar datos y cambiar plantillas o configuración es solo para el rol administración.

## Tercera revisión (08/12/2026)
1. **Mensaje de agradecimiento:** el mismo día en que la clienta devuelve, aparece en Mensajes "Gracias por elegirnos": *"Hola {nombre}, te escribe {quien}, de Sastrería Taya. Gracias por elegirnos para vestirte en un gran momento. Esperamos que lo hayas disfrutado. ¡Te esperamos cuando quieras!"* Se puede editar antes de mandar. Si se deshace la devolución, desaparece. Plantilla `agradecimiento`.
2. **Cumpleaños (opcional, día y mes, sin año):** se pide al anotar la prueba en el local y en el alquiler (viene cargado si ya se sabe). Si cumple en los próximos 30 días de la prueba o cumplió en la última semana, la prueba lo avisa ("Cumple el 13/12 (en 5 días) · ofrecé una atención"). Solo se ve en pantalla; mandarle una promo por WhatsApp necesita su consentimiento (`acepta_promos`). Columnas `clientas.cumple_dia` y `cumple_mes` (ya existían; ahora se controla que estén los dos y que la fecha exista), funciones `dias_al_cumple` y `cumple_cerca`. Hay que incluirlo en la política de privacidad.
3. **Menores:** el menor no se da de alta. Todo se tramita con la ficha del adulto responsable: el alquiler es suyo (firma, paga y recibe los mensajes). En el alquiler se anota, opcional, quién usa la prenda ("Lo usa: Tomás (8 años)"); se ve en Retiros, Devoluciones, Trastienda, la etiqueta y Clientas. Columna `alquileres.usa_nombre`. Así no hace falta repetir celulares.
4. **Etiqueta "Prenda 1 de 3" (09/12/2026):** si el alquiler tiene más de una prenda o accesorio, cada etiqueta lo dice en un recuadro negro ("PRENDA 2 DE 3"), para que en la trastienda se sepa que hay que juntar todo para la entrega. Con una sola prenda no aparece. Si después se agregan prendas, la pantalla avisa que hay que reimprimir las etiquetas anteriores desde la Trastienda (el total cambió).
5. **Dos percheros: Trastienda y Retiros (09/12/2026, definido por Ale):** en el local la trastienda tiene dos percheros, y la pantalla los sigue. **Trastienda** = alquileres con **ajustes pendientes** (cualquier fecha; si retira hoy dice "Urgente: retira hoy", si ya pasó "Atrasado"). **Retiros** = lo que está **pronto** (sin ajustes pendientes): arriba lo que se retira hoy (y lo que no vino a retirar, con aviso), con cobro y entrega; abajo, **Próximos días**. Cada alquiler está en un solo lugar: al marcar el último ajuste pasa de Trastienda a Retiros, y si se agrega una prenda con ajustes vuelve a la Trastienda. **No se entrega con ajustes pendientes** (también lo controla la base). Si la clienta viene antes, **"Retira hoy"** (solo en Próximos días, o sea con todo pronto) lo pasa a los retiros de hoy; ahí dice "Adelantado: era el viernes 11" y se puede **volver a esa fecha**. Para adelantarlo, cada prenda tiene que estar en el local y no chocar con otro alquiler. Si la clienta no vino en su día y está listo, aparece en Mensajes el recordatorio **"No vino a retirar"** (María o Nazarena deciden si mandarlo; puede volver a aparecer cada día). Funciones `cambiar_retiro` y `entregar_alquiler`, plantilla `retiro_atrasado`.
6. **Sin mensaje al retirar (09/12/2026, decidido por Ale):** por ahora no se manda nada cuando la clienta retira; el agradecimiento va recién al devolver. Se puede agregar más adelante.
7. **Foto de la prenda: cámara o archivo, nunca obligatoria (09/12/2026, pedido por Ale):** en las dos altas (dentro del alquiler y en Inventario) hay dos botones: **"Sacar foto"** abre la cámara del celular y **"Elegir archivo"** abre la galería o una carpeta. Se ve la vista previa, con "Cambiar foto" y "Quitar". Si no hay tiempo durante la prueba, se deja sin foto ("Foto pendiente") y se agrega después desde **Inventario** (filtro "Foto pendiente" y botones en cada tarjeta) o desde la ficha de **Buscar prenda** en "Hoy". En la computadora queda solo "Elegir archivo". La foto se piensa desde ya para el **catálogo de la web** (ver "Fotos para el catálogo"): el formulario aconseja "vertical, con la prenda entera y fondo liso" y avisa si la foto está horizontal o es chica.

## A futuro: catálogo en la web y modelos elegidos al agendar (anotado el 09/12/2026)
- Las prendas se van a mostrar en un **catálogo en la web** para las clientas, con las fotos en un **carrusel**.
- Desde la web, la clienta va a poder **agendar la prueba y elegir un par de modelos**. Así María y Nazarena tienen trabajo adelantado: buscan y preparan esas prendas antes de que llegue.
- Lo que esto pide a futuro (todavía no está hecho):
  - En `prendas`: marca de **publicar en la web** (solo las que ellas aprueban), y quizás talle y una descripción corta.
  - Una tabla nueva **`pruebas_prendas`** (prueba y prenda) con los modelos que eligió, para mostrarlos en "Hoy › Pruebas" junto a cada turno.
  - Cómo llegan los modelos elegidos junto con la reserva: por una pregunta del formulario de Cal.com o con un formulario propio. Hay que evaluarlo.
- Es parte de la etapa 8 ("Mi probador"). Ya está anotada en `CLAUDE.md`.

## Fotos para el catálogo (decidido el 09/12/2026)
Para que se vean bien en el carrusel de la web, en el celular y en la computadora:
- **Vertical 3:4**, con la prenda entera, fondo liso y buena luz.
- **Mínimo 1200 × 1600 px.** En un celular la foto ocupa todo el ancho de la pantalla, y las pantallas tienen 2 o 3 píxeles por punto: hacen falta unos 1100 a 1200 px de ancho para que se vea nítida. Las cámaras de los celulares sacan mucho más (por ejemplo 3000 × 4000), así que "Sacar foto" siempre alcanza.
- **Se guardan dos tamaños** en Supabase Storage: **catálogo** (1200 × 1600, unos 250 a 350 KB) y **miniatura** (450 × 600, unos 40 KB, para las listas del back-office y la grilla del catálogo). Los dos se generan en el navegador antes de subirlos. Esto es **gratis**: Supabase cobra el cambio de tamaño automático de las imágenes (plan Pro, 25 USD por mes), y así no lo necesitamos.
- **Lugar:** el plan gratis de Supabase tiene 1 GB de archivos, que alcanza para unas 2500 prendas con los dos tamaños.
- **En el prototipo** solo se guarda la miniatura, porque el almacenamiento del navegador es chico. El aviso de calidad se calcula sobre la foto original.
- El "asistente de fotos" de la etapa 8 (fondo crema, luz, recorte 3:4) va a trabajar sobre la foto de catálogo.

## Revisión del esquema (09/12/2026) — `supabase/003_revision.sql`
Revisado con las skills oficiales de Supabase (`supabase` y `supabase-postgres-best-practices`). No cambia `001`: se ejecuta después de `001` y `002`. Aprobada por Ale.
1. **Permisos (crítico):** desde el 30/05/2026 los proyectos nuevos de Supabase no dan permisos automáticos sobre las tablas. Sin `GRANT`, la pantalla recibiría "permission denied". Ahora: permisos solo para el equipo con sesión (`authenticated`); nada para quien no inició sesión (`anon`), ni siquiera ejecutar funciones.
2. **Hueco en el control de fechas (corregido):** la tintorería se sumaba solo al alquiler ya cargado. Un alquiler que devolvía el 19 (tintorería hasta el 21) se aceptaba si otro, cargado antes, retiraba el 20. Corregido en `sumar_prenda`, `cambiar_retiro` y en el prototipo (`chocaFechas`).
3. **Restricción en la tabla:** cada fila de `alquiler_prendas` guarda su `bloqueo` (del retiro a la devolución + días de tintorería), calculado por disparadores; `EXCLUDE USING gist` (con `btree_gist`) rechaza dos bloqueos de la misma prenda que se pisen, venga el dato de donde venga y aunque dos personas guarden a la vez. Los genéricos, cancelados y devueltos no bloquean. Si se suben los días de tintorería y eso haría chocar alquileres cargados, el cambio se rechaza.
4. **Reglas por rol:** leer, todo el equipo; clientas, pruebas, cobros y mensajes, atención (o administración); crear alquileres, atención; marcar ajustes y cambiar alquileres y prendas, todo el equipo; feriados, configuración, plantillas y equipo, administración; borrar, administración. Para María y Nazarena (tienen los tres roles) no cambia nada. Cobros y mensajes quedan a nombre de quien inició sesión. Las funciones de seguridad quedan con `search_path` vacío y las reglas las evalúan una vez por consulta.
5. **Índices:** 12 nuevos (claves foráneas, estado + fecha en alquileres, estado en prendas, pruebas por día en hora de Uruguay). Búsqueda por parte del nombre (`pg_trgm`): no hace falta con cientos de clientas.
6. **Tintorería: vuelve solo con "Volvió" (10/12/2026, propuesto por Ale; resuelve las dos preguntas de la revisión):**
   - Los días de tintorería se siguen usando para planificar (el bloqueo va hasta la devolución + 2 días inclusive: un día de margen).
   - La prenda **no vuelve a estar disponible sola**: queda "En tintorería" hasta que María o Nazarena tocan **"Volvió: disponible"**. Si pasó el día, en lugar de "Vuelve…" dice **"Debió haber vuelto el …"**, con la misma letra en rojo (Hoy › Tintorería, Buscar prenda, Inventario y la línea de la prenda en Retiros o Trastienda).
   - Se puede **apartar** mientras está en tintorería, pero solo para **retirar desde el día en que vuelve** ("Está en tintorería: vuelve el …"). Si está atrasada, la pantalla avisa al agregarla.
   - Al tocar "Volvió" (o al recibir una devolución sin tintorería), si ya está apartada para otro alquiler va a **En trastienda**, no a Disponible.
   - **No se entrega** un alquiler si alguna prenda no está en el local (en tintorería o con otra clienta): Retiros muestra "No se puede entregar todavía" en lugar de los botones, y la base lo rechaza (`entregar_alquiler`).
   - "Prenda lista" y "No vino a retirar" esperan a que todas las prendas estén en el local.
   - Base: `003_revision.sql` parte F (`prenda_apartada`, `prendas_en_el_local`, `volver_de_tintoreria`, `registrar_devolucion`, `entregar_alquiler`, `sumar_prenda` y la vista `avisos_de_hoy`).
7. **Mostrar en la web de clientes (10/12/2026):** casilla en el alta de **Inventario** y en cada tarjeta ("En la web"), y filtro "En la web". **Solo con foto** (sin foto la casilla está deshabilitada y dice "necesita foto"; la base lo controla con `prendas_web_con_foto`). No se pide en el alta durante la prueba, para no cargar ese momento. En la base es `prendas.publicacion = 'publicada'` (`003_revision.sql` parte G). La casilla "Accesorio genérico" ya existía: aparece solo cuando el área es Accesorio.
8. Pruebas: 76 anteriores + 48 de la revisión en la base; en el navegador, 99 + 23 de fotos + 32 de tintorería y web. Todas bien.

## Citas de Cal.com que llegan solas (10/12/2026) — `supabase/004_cal_webhook.sql` y `supabase/functions/cal-webhook`
1. **Cómo llega:** Cal.com avisa a la Edge Function `cal-webhook` cuando se reserva, reprograma o cancela una "Prueba de vestuario". La función comprueba la firma con el secreto (en los secretos de Supabase, nunca en el código) y llama a `cal_reserva`, que solo puede usar el servidor.
2. **Una fila por persona:** el turno tiene 2 lugares y las dos personas comparten la misma reserva de Cal.com. Cada fila se reconoce por el lugar de la persona (`cal_asiento`) o, si no viene, por la reserva y la clienta. Reservar, reprogramar o cancelar a una no toca a la otra.
3. **Sin duplicados:** si Cal.com manda dos veces el mismo aviso, o llega tarde uno viejo, no se cambia nada (`cal_evento_en`).
4. **Cancelar** deja la prueba en `cancelada` (no la borra). Si ya se marcó "Vino" o "No vino", eso se respeta.
5. **Clienta:** el celular se pasa a `+598…`; se busca por celular y después por correo. Si no existe, se crea con nombre, apellido y celular.
6. Pasos para instalarlo y probarlo: `docs/guia-supabase.md`, sección 7. Pruebas: 44 de punta a punta (firma, 2 personas por turno, reenvíos, reprogramar, cancelar, celulares) y las 76 + 48 anteriores con `004`.

## Celular y confirmación por WhatsApp (11/12/2026) — `supabase/005_celular_y_confirmacion.sql`
1. **Celular `099123456`:** 9 cifras que empiezan con `09`. Se lee igual en la base que en la pantalla (`099 123 456`). La base rechaza cualquier otro formato y normaliza lo que se escriba (`+598 99 123 456` → `099123456`). Para abrir WhatsApp la pantalla agrega `598` sin el 0 (`Taya.celularWhatsApp`).
2. **Reservas de Cal.com con un número que no es uruguayo:** quedan en Cal.com pero no entran a la base (el registro de la función dice "celular válido"). Se anotan a mano.
3. **Confirmación de prueba:** Cal.com confirma solo por correo. Si la clienta reservó por Cal.com **sin correo**, aparece este mensaje en "Mensajes para mandar". Si reprograma después de confirmada, vuelve a aparecer con la hora nueva. Si la prueba es el próximo día que abre, no aparece: ese día va el recordatorio. Al conectar la pantalla, registrar una segunda confirmación del mismo día actualizando la fila de `avisos` (no admite dos del mismo tipo, prueba y día).
4. **Recordatorio de prueba:** a todas, con o sin correo (Cal.com no manda recordatorios, confirmado por Ale el 11/12/2026).
5. Pruebas: 40 de `005` en la base (incluye el webhook con el formato nuevo y que `005` se detiene sin cambiar nada si hay un celular imposible de pasar), las 76 + 48 anteriores con `005`, y en el navegador 99 + 23 + 32 + 2 + 19 de la confirmación y el celular.

## Conexión con Supabase (11/12/2026) — `supabase/006_conexion.sql`, `backoffice/js/base.js`, `backoffice/entrar.html`
1. **Inicio de sesión:** `entrar.html` (correo y contraseña de Supabase Auth). Sin sesión, "Hoy" e "Inventario" mandan ahí y después vuelven. Arriba se ve quién entró y "Salir". El nombre del perfil firma los mensajes (ya no está el selector "Te llamás"). Una cuenta sin ficha en `perfiles` ve "Tu usuaria no está habilitada" y la base no le da datos.
2. **Lectura:** `base.js` lee las tablas y arma los datos con la misma forma que el prototipo. Los mensajes del día salen de la vista `avisos_de_hoy` (las reglas están en un solo lugar). Las pruebas se leen desde 60 días atrás; los mensajes registrados, los de hoy.
3. **Escritura:** cada botón llama a su función de la base y después se vuelve a leer todo. Si la base dice que no (por ejemplo, "La prenda 1 000 006 ya está alquilada en esas fechas"), se muestra su mensaje; con una hoja abierta, dentro de la hoja. La pantalla sigue controlando antes, para avisar rápido.
   | Botón | Función |
|---|---|
   | Vino / No vino | `update pruebas` |
| Anotar prueba | `anotar_prueba` |
| Guardar alquiler / Agregar al alquiler | `crear_alquiler` / `agregar_prendas` |
   | Marcar ajuste hecho | `marcar_ajuste` |
| Cobré y entregué / Entregar sin cobrar / Deshacer | `entregar_alquiler` / `deshacer_entrega` |
   | Retira hoy / Volver a esa fecha | `adelantar_retiro` / `volver_retiro` (columna `retiro_agendado`) |
   | Recibida / Deshacer | `registrar_devolucion` (guarda `destino_devolucion`) / `deshacer_devolucion` |
   | Volvió / Deshacer | `volver_de_tintoreria` (guarda `volvio_en`) / `deshacer_volvio` |
   | Abrir WhatsApp (¿ya lo mandó otra?) | `estado_aviso` (007) |
   | Sí, mandado / No mandar / Deshacer | `registrar_aviso` / `deshacer_aviso` |
   | Regalo o cortesía | `update alquileres` |
| Alta de prenda / En la web / Foto | `alta_prenda` / `update prendas` |
4. **Los "Deshacer"** solo valen para lo de hoy. Los que borran filas (cobro, mensaje) corren como `security definer` y controlan que quien llama atienda a las clientas.
5. **Fotos:** se suben a Storage (carpeta `prendas`, pública para leer) en dos tamaños: `<código>/<fecha>.jpg` (lado mayor 1600 px, para el catálogo) y `-mini.jpg` (600 px, para las listas). `foto_url` guarda la grande.
6. **Modo demostración** (`configuracion.modo_demo`, prendido): "Cargar demostración para hoy" (solo administración) borra la demostración (hasta el 015, todo; ver "Demostración sin borrar lo real") y carga los datos de `datos-prueba.js` con fechas alrededor de ese día (`cargar_demo`). WhatsApp se abre sin número. Se apaga al abrir con datos reales.
7. **Dos personas a la vez:** al volver a la pestaña (o cada 2 minutos, si no está escribiendo) se vuelve a leer.
8. **Textos de mensajes editados:** quedan en ese navegador hasta mandarlos (no van a la base).
9. Pruebas (11/12/2026): 51 controles de punta a punta en Chrome sobre una copia local de la base con 001 a 006 y sus reglas de acceso (entrar, cargar la demostración, cada botón de Hoy, errores de la base en la hoja, Inventario, Salir, cuenta sin perfil), más las 76 y 48 de la base con 006. Las pruebas en la plataforma real las hacen Ale, María y Nazarena.

## Qué avisar cada día (vista `avisos_de_hoy`)
| Mensaje | Cuándo aparece |
|---|---|
| Devolución atrasada | La devolución venció y la prenda no volvió. Puede repetirse otro día |
| No vino a retirar | El alquiler está listo y el día de retiro ya pasó. Puede repetirse otro día |
| Prenda lista para retirar | Los ajustes del alquiler están hechos y todavía no se avisó |
| Recordatorio de devolución | La devolución es el próximo día que abre el local |
| Confirmación de prueba | Reservó por Cal.com sin correo y todavía no se le confirmó (o reprogramó). No aparece si la prueba es el próximo día que abre |
| Recordatorio de prueba | La prueba es el próximo día que abre el local (a todas) |
| Gracias por elegirnos | La clienta devolvió hoy |

"Próximo día que abre" quiere decir que un sábado se recuerdan las pruebas y devoluciones del lunes, y que se saltean los feriados.

## Pantalla "Hoy"
1. **Buscar** (ampliado el 11/12/2026): un solo campo que reconoce qué se escribió. Desde cualquier parte de la pantalla, tocar el título "Hoy" baja a Buscar y lo marca un momento (26/12/2026; no abre el teclado).
   - 7 números que empiezan con 1 a 5 → la ficha de la prenda: estado, quién la tiene o para quién está apartada, ajustes, foto y "Alquileres en los últimos 6 meses" (veces que se alquiló).
   - Otros números (desde 3) → clientas con esos números en el celular.
   - Letras → clientas por nombre o apellido (sin importar tildes) y prendas por nombre o descripción (hasta 5 de cada uno; si hay más, pide escribir más).
   - De cada clienta: celular (tocarlo llama), lo que tiene en curso (mensajes para mandar hoy, prueba, Trastienda, Retiros con saldo, la tiene y cuándo devuelve) con un enlace "Ver en …" que baja a su tarjeta y la marca un momento (26/12/2026: se sumaron los **mensajes para mandar**, con "Ver en Mensajes", tomados de la misma lista que la sección Mensajes, sin los ya mandados o descartados; y "Ver en Pruebas" ahora baja al lugar de la clienta en su turno, antes solo saltaba al comienzo de la sección), y "Alquileres en los últimos 6 meses" (alquileres no cancelados con retiro desde hace 6 meses, incluye los apartados).
   - Una cruz dentro del campo borra lo escrito y el último resultado.
2. **Mensajes para mandar:** los más urgentes primero. Cada mensaje trae el texto editable y el botón **Abrir WhatsApp**. Al volver, la pantalla pregunta "¿Lo mandaste?" y lo registra con el nombre de quien lo mandó; "Deshacer" lo devuelve a la lista.
   **Que no se mande dos veces (19/12/2026, `supabase/007_aviso_ya_mandado.sql`):** con dos personas conectadas, la lista se refresca al volver a la pestaña o cada 2 minutos, y en ese rato las dos podían abrir el mismo mensaje. Ahora:
   - Al tocar **Abrir WhatsApp** se consulta a la base (`estado_aviso`). Si otra persona ya lo marcó como mandado hoy, **no se abre WhatsApp**: aparece "Ya lo mandó María a las 15:40" y la lista se vuelve a leer (el mensaje pasa a "Mandados"). Mientras consulta, el botón dice "Revisando…".
   - Si nadie lo mandó, se abre WhatsApp como antes. **Por qué así:** después de esperar la respuesta, el navegador solo deja abrir una ventana si todavía cuenta el toque (Chrome de Android, unos 5 s; Safari de iPhone, alrededor de 1 s). Abrir una ventana vacía en el toque y llevarla a WhatsApp después tiene dos problemas: en iPhone una dirección cambiada por código no abre la app de WhatsApp (queda la página de wa.me), y si ya estaba mandado aparece y se cierra una pestaña. Por eso: si el toque todavía vale, se abre; si no, aparece "Nadie lo mandó todavía. Tocá otra vez "Abrir WhatsApp"" y el segundo toque abre el enlace común (es un toque de verdad, así que el celular abre la app), sin volver a consultar durante un minuto.
   - **Sin conexión** o si la base tarda más de 3 segundos: se abre igual, para no trabar el trabajo; la base controla de todos modos al marcar.
   - **"Sí, mandado"** cuando la otra ya lo marcó: la base lo rechaza (no pisa el registro de la primera), se ve su mensaje "Ya lo mandó María a las 15:40" y la lista se recarga. Si es la misma persona, o el anterior era "No mandar", se actualiza como antes. "Deshacer" no cambia.
   - **"¿Lo mandaste?" sigue abierta al volver de WhatsApp** (corregido el 19/12/2026; el problema venía de antes): al volver a la pestaña la lista se refresca y la pregunta se cerraba, así que había que tocar "Abrir WhatsApp" otra vez. Ahora la pantalla recuerda qué mensajes tenían la pregunta abierta y la vuelve a mostrar; si mientras tanto la otra persona lo marcó, el mensaje ya no está y la pregunta tampoco.
   - En modo demostración funciona igual. Sin Realtime por ahora. Los textos editados siguen guardados en cada navegador.
   - Probado el 19/12/2026 con 44 controles en Chrome (María en computadora y Nazarena en celular 390 × 844, en navegadores separados) sobre una copia local de la base con 001 a 007, y 17 controles de la base.
3. **Pruebas:** los turnos del día con sus 2 lugares cada uno, con "Vino" y "No vino".
4. **Retiros** (perchero de lo que está pronto): arriba lo que se retira hoy, con el saldo a cobrar y "Entregar"; abajo, la lista plegada **"Retiros en los próximos días"** (26/12/2026; antes "Próximos días", siempre abierta), con "Retira hoy".
5. **Trastienda** (perchero de los ajustes pendientes): cada alquiler con sus ajustes para marcar; los urgentes y atrasados, avisados. Cada prenda dice si ya está pronta (11/12/2026): "Prenda 1/2 · Pronta, sin ajustes" en menta, "Prenda 2/2 · Ajustes sin terminar" en bordó, "Ajustes hechos" al marcarlos. Sirve sobre todo cuando se agrega una prenda con ajuste a un alquiler que estaba en Retiros: el alquiler entero pasa a la Trastienda (un alquiler en un solo lugar) y vuelve a Retiros al terminar el último ajuste.
6. **Devoluciones:** las atrasadas primero. Abajo, la lista plegada **"Devuelven en los próximos días"** (26/12/2026): lo que tienen las clientas y devuelven más adelante, con los mismos botones "Recibida: a tintorería" / "Recibida: queda disponible", por si alguna la trae antes. Al recibirla deja de bloquear sus fechas, el "Recordatorio de devolución" ya no sale y el "Gracias por elegirnos" sale ese día. Las listas plegadas arrancan cerradas, quedan abiertas si se abren y el buscador las abre cuando lleva a una tarjeta de adentro ("La tiene · devuelve el lunes 28" → "Ver en Devoluciones").
7. **Tintorería:** cuándo vuelve cada prenda y "Volvió: disponible".

La barra de arriba (Mensajes, Pruebas, Retiros…) queda siempre a la vista y **marca en oscuro la sección donde está parada** (09/12/2026), para no perderse con listas largas en el celular. Al tocar un botón queda marcado; al desplazarse, la marca sigue la posición. En el celular la barra se corre sola para que el botón marcado se vea entero.

En modo prueba WhatsApp se abre **sin número**, para no escribirle por error a un número real.

**Avisos flotantes** (11/12/2026): quedan a la vista hasta que se tocan (en cualquier parte o en la ×), para leerlos con calma aunque estén atendiendo a varias personas. Un aviso nuevo reemplaza al anterior. Vale para Hoy e Inventario (`comun.js`). **Dos tipos (27/12/2026):** información en celeste teal con franja e ícono "i" (`avisar(texto)`); error en terracota clara con "!" (`avisarError(texto)`): lo que la base rechaza (todo lo que pasa por `accion`), una foto que no se pudo leer, una prenda que no está en el local, "Retira hoy" con problema y "En la web" sin foto. Los errores de un campo dentro de una hoja siguen como estaban (texto terracota sobre el botón).

**Tablero y "Claros con acento", desde el 30/12/2026:** una columna por sección (`css/tablero.css`, `js/tablero.js`), cada una con su propio desplazamiento, Buscar en la barra de arriba, y colores nuevos en todo el back-office: fondos grises claros, tarjetas blancas y el color solo en la línea de arriba de cada sección, su atajo y su número. Detalle en CLAUDE.md. Lo que sigue es la historia de las versiones anteriores.

**Versión de colores, elegida el 17/12/2026:** `hoy.html` tiene un fondo claro por sección, tarjetas blancas con sombra y el mismo color en cada atajo de la barra (`css/backoffice-colores.css`, que se carga después de `backoffice.css`). **Desde el 26/12/2026, Paleta_Diseño2** (teal, terracota, arena y oliva): Mensajes arena, Pruebas terracota, Retiros oliva, Devoluciones teal, Trastienda ocre, Tintorería verde agua (antes: durazno, rosa, menta, celeste, mostaza y lila).

**Inventario** (11/12/2026): después de dar de alta una prenda se ve el catálogo completo (antes quedaba filtrado por el código nuevo y parecía que faltaban prendas).

## Pruebas hechas
- El esquema se ejecutó en Postgres (PGlite) imitando Supabase y pasó 76 controles: códigos por área, días hábiles, avisos, saldo, reglas de acceso y el flujo completo (anotar con cumpleaños, alquilar con alta nueva por número de grifa y quién la usa, código repetido, regalo, agregar prendas antes y después de la entrega, choque de fechas, ajuste, entrega, devolución, agradecimiento, tintorería) y el cálculo del cumpleaños (cambio de año, 29 de febrero, fechas imposibles).
- El prototipo se recorrió entero en Chrome (99 controles en Hoy e Inventario, más 23 de fotos con imágenes reales: cámara, archivo, quitar, agregar después, recargar y el aviso de calidad para el catálogo; sin errores de JavaScript) y se revisó a 320, 375 y 1366 px.

## Próximos pasos
1. Mostrarles el prototipo a María y Nazarena y ajustar los textos de los mensajes. (Respuestas del 06/12 y 08/12 aplicadas; falta la revisión de la versión conectada.)
2. Crear el proyecto de Supabase (plan gratis), ejecutar el esquema y crear sus usuarias. **Hecho el 10/12/2026.**
2b. Dar de alta al equipo con `supabase/002_equipo.sql` y aplicar `supabase/003_revision.sql` (guía: `docs/guia-supabase.md`). **Hecho el 10/12/2026**; Nazarena, el 19/12/2026.
3. Conectar "Hoy" a la base: inicio de sesión y lectura y escritura de datos. **Hecho el 11/12/2026** (`006`, `base.js`, `entrar.html`); ejecutado y probado por Ale en la plataforma real el mismo día.
4. Pasar las reservas de Cal.com a la tabla `pruebas` con un webhook. **Hecho el 10/12/2026** (`004` y la función `cal-webhook`), instalado y probado por Ale. El celular es obligatorio en el formulario de Cal.com.
5. Ajustes de uso tras la primera prueba real (11/12/2026): **hechos** (buscador ampliado, avisos que quedan, notas por prenda en la Trastienda, Inventario después del alta, versión de colores para evaluar).
6. Antes de la pausa de fiestas (21/12): revisión con María y Nazarena (practicar con la demostración). Colores elegidos el 17/12 y Nazarena dada de alta el 19/12.
7. Pantallas siguientes: Configuración (probadores, duración del turno, horarios, días de bloqueo), Preguntas frecuentes, Ficha de prenda y Agenda de otros días (ver el mapa).

## Respuestas de María y Nazarena (06/12/2026)
- **Reservar una prenda que hoy está alquilada para una fecha más adelante:** sí. El sistema lo permite si las fechas no se pisan (contando los días de tintorería).
- **Fechas:** el retiro generalmente es antes de la fiesta, pero puede haber excepciones; por eso el formulario propone el día hábil anterior y la fecha se puede cambiar a mano. La devolución es el lunes siguiente a la fiesta.
- **Seña:** es obligatoria para apartar la prenda. La pantalla no deja guardar el alquiler sin precio ni seña, y la base de datos (`crear_alquiler`) lo rechaza también.

- **Monto de la seña:** libre. María o Nazarena lo escriben en cada alquiler; el sistema no propone ninguno.

## Auditoría: quién cargó y quién cambió cada registro (19/12/2026)
`supabase/008_auditoria.sql`. Sin cambios visibles en la pantalla por ahora.

- **Tablas:** clientas, prendas, pruebas, alquileres, alquiler_prendas, pagos, dias_cerrados, configuracion y plantillas.
- **Columnas:** `creado_por` y `modificado_por` (referencias a `perfiles`, `on delete set null`), `creado_en` (obligatoria) y `modificado_en` (vacía = nunca se cambió). clientas, pruebas y alquileres ya tenían `creado_en`; en prendas se completó con `alta_en` y en alquiler_prendas con la fecha del alquiler; en las demás, las filas que ya existían quedaron con la hora en que se corrió el script. Todas las filas anteriores quedan con `creado_por` vacío.
- **Las completa la base, no la pantalla:** un solo trigger `auditoria` (antes de insertar o cambiar, search_path vacío).
  - Al insertar: `creado_por` = quien inició sesión (`auth.uid()`), `creado_en` = ahora; lo que venga escrito se ignora.
  - Al cambiar: `creado_por` y `creado_en` vuelven a su valor; si cambió algún dato, `modificado_por` = quien inició sesión y `modificado_en` = ahora. Tocar solo columnas de auditoría, o guardar el mismo valor, no cuenta. En alquiler_prendas tampoco cuenta `bloqueo` (lo recalcula la base al cambiar el alquiler).
  - Única excepción: si se borra a alguien del equipo, la base vacía sus marcas (`on delete set null`) sin contarlo como modificación.
- **Vacío quiere decir "sin usuaria":** lo que llega por el webhook de Cal.com (clave de servidor) queda con `creado_por` vacío = vino de la web (está en el comentario de la columna). Si la web reprograma o cancela, `modificado_en` tiene fecha y `modificado_por` queda vacío. Lo que se carga desde el SQL Editor también queda vacío.
- **Funciones y reglas de acceso: no hubo que cambiar ninguna.** `auth.uid()` sale de la sesión de quien llama, así que dentro de las funciones "security definer" (`cargar_demo`, `crear_alquiler`, `entregar_alquiler`, los "Deshacer"…) el trigger toma igual a la usuaria que inició sesión. Las reglas de acceso se controlan después del trigger, sobre la fila ya completada. `base.js` no manda estas columnas: las altas van por funciones y los cambios directos son puntuales (estado de la prueba, regalo, publicación, foto).
- **Índices:** `creado_por` de clientas, pruebas y alquileres (para filtrar por usuaria). Las demás columnas de persona no llevan índice, como `registrado_por` y `enviado_por`: casi no se usan para buscar.
- **Sin función de limpieza:** los datos de prueba se borran a mano en el SQL Editor. Para ver qué cargó cada una: consulta de ejemplo en `docs/guia-supabase.md`, sección 11.
- **Dar de baja a alguien del equipo:** conviene desactivarla (`perfiles.activo = false`) en lugar de borrarla. Borrarla vacía sus marcas de auditoría, pero `pagos.registrado_por` y `avisos.enviado_por` (de antes del 008) no tienen `on delete`: si registró pagos o mandó mensajes, la base no deja borrarla.
- **Probado el 19/12/2026** sobre una copia local de la base con 001 a 008 y María y Nazarena en dos navegadores: 46 controles de auditoría (altas desde la pantalla, cambios, intentos desde la consola, webhook de Cal.com, demostración, baja de alguien del equipo, filas que ya existían y correr el script dos veces), más las pruebas anteriores sin cambios (76, 47, 40, 34, 17 y 44 controles, y volver de WhatsApp).

## Cambiar la grifa de una prenda (19/12/2026) — `supabase/009_cambiar_grifa.sql`
Es algo poco habitual: la grifa se perdió o se deterioró y se le cose otra. Se hace desde la ficha de una prenda puntual, no desde la lista.

- **Dónde:** botón discreto "Cambiar grifa" en cada tarjeta de Inventario, **solo ahí** (decidido el 19/12/2026: en "Hoy" no aparece, ni en el buscador ni en ninguna otra parte). Abre una hoja con el código actual, el código nuevo (mismo campo, formato y controles que el alta: `1 000 001`), el motivo (se perdió / está deteriorada / otro) y una nota opcional. Antes de guardar pregunta "Vas a cambiar 1 000 001 por 1 000 245. ¿Seguro?".
- **Al terminar:** aviso "Grifa cambiada: ahora es 1 000 245". Si la prenda está en un alquiler en curso, ofrece imprimir la etiqueta adhesiva de ese alquiler, que ya sale con el código nuevo. Si no está en ninguno, avisa que no hay etiqueta para reimprimir.
- **Cualquier estado:** también si está alquilada, en la trastienda o en tintorería. Los alquileres, pagos y mensajes apuntan a la prenda (`prenda_id`), no al código, así que en todas las pantallas aparece sola con el código nuevo.
- **El área no cambia** aunque la grifa nueva sea de otra bolsa (igual que en el alta). La hoja lo avisa en bordó ("Es una grifa de la bolsa de Hombre. La prenda sigue en Mujer."), pero no lo impide.
- **Un código que fue de una prenda no se vuelve a usar:** una grifa perdida puede aparecer, y no queremos dos prendas con el mismo número. Lo rechazan el cambio de grifa, el alta (Inventario y prenda nueva dentro de un alquiler) y la base, con mensajes claros:
  - "El código 1 000 123 ya es de «Vestido largo verde»"
  - "El código 1 000 123 fue de «Vestido largo negro» (grifa reemplazada el 19/12)"
- **Buscar por un código viejo** (en "Hoy" y en Inventario) encuentra la prenda y muestra "Grifa reemplazada: ahora es 1 000 245". En "Agregar prenda" de un alquiler, el código viejo avisa cuál es el nuevo.
- **En la ficha**, si tuvo códigos anteriores, van chiquitos: "Antes: 1 000 001, perdida, 19/12 (nota)", del más viejo al más nuevo.
- **La foto no se renombra:** aunque el archivo tenga el código viejo en el nombre, sigue funcionando igual.
- **No se mezcla con `codigo_viejo`:** esa columna es la referencia vieja de la web (VM-02…) y queda como estaba.
- **Etiqueta:** la vista previa y la impresión pasaron de `hoy.js` a `comun.js` (la hoja la arma la página), para reimprimirla también desde Inventario. En "Hoy" funciona igual que antes.

**En la base:**
- Tabla `prenda_codigos_anteriores`: `prenda_id`, `codigo` (único: un código aparece una sola vez), `motivo` (`perdida`, `deteriorada` u `otro`), `nota`, `reemplazado_por` (perfil) y `reemplazado_en`, más las 4 columnas de auditoría del 008 con su mismo trigger. El equipo la lee. **Nadie la escribe desde la pantalla:** solo la función, y borrar solo administración. Si se borra la prenda (por ejemplo, al cargar la demostración) se borran sus códigos anteriores.
- `cambiar_codigo_prenda(p_prenda, p_codigo_nuevo, p_motivo, p_nota)`: controla el permiso (`puede_atender`), valida con `codigo_valido` y que el código no sea de otra prenda ni anterior de ninguna. Después guarda el actual como anterior y pone el nuevo, todo en un solo paso (si algo falla, no cambia nada). Es "security definer" con search_path vacío, porque la tabla de anteriores no se puede escribir desde la pantalla.
- `alta_prenda` también rechaza un código anterior. Además se le vació el search_path (nombres completos); lo demás sigue igual.
- **Agregado a lo pedido:** un trigger en `prendas` (`prendas_codigo`). Antes, el código de una prenda se podía cambiar desde la consola del navegador con un cambio directo, porque la regla "equipo cambia" de prendas lo permite, y así se salteaba el historial. Ahora el código solo cambia con `cambiar_codigo_prenda`. El trigger también rechaza un código anterior en cualquier alta, venga de donde venga.
- Para correrlo hace falta el 008 (usa su trigger de auditoría): si falta, el 009 se frena con un aviso y no aplica nada.
- `base.js` lee la tabla nueva solo si existe: la pantalla nueva funciona aunque el 009 todavía no se haya corrido (sin códigos anteriores y sin poder cambiar la grifa).

**Probado el 19/12/2026** sobre una copia local de la base (001 a 009), con María en computadora y Nazarena en celular (390 × 844): 67 controles (con los de los accesorios genéricos).
- a) Cambiar la grifa de una prenda disponible, una alquilada y una en la trastienda: alquileres, pagos y mensajes siguen con la misma prenda y "Hoy" y Clientas muestran el código nuevo. La etiqueta sale con el código nuevo. En "Hoy" no aparece "Cambiar grifa" en ninguna parte.
- b) Código de otra prenda, código anterior de otra, el mismo código, sin motivo: error claro en la pantalla y en la base, y no cambia nada. Cambio directo desde la consola y escritura en la tabla de anteriores: rechazados. Solo con el rol de arreglos, o sin sesión: no puede.
- c) Alta con un código anterior, desde Inventario, desde un alquiler y desde la consola: rechazada.
- d) Buscar por el código viejo, en Hoy y en Inventario: la encuentra con el aviso.
- e) Dos cambios a la misma prenda: quedan los dos anteriores.
- Además: la página no queda más ancha que la pantalla del celular, la demostración se carga bien y el 009 se puede correr dos veces.
- f) Las pruebas anteriores dan lo mismo que sin el 009: 17, 44, 46, 3, 76, 44 y 40 controles, y volver de WhatsApp. En la revisión del 003 sigue la falla que ya venía de antes (cuenta 3 funciones "security definer"; hay más desde el 006); `reemplazado_por` queda sin índice, igual que `registrado_por`.

## Barra de acciones rápidas (elegida el 20/12/2026) — `css/barra-acciones.css` y `js/barra-acciones.js`

**Cómo se eligió:** el 19/12/2026 Ale pidió 8 formas de ordenar las acciones de las tarjetas, solo lo visual. Se publicaron para comparar en una copia de "Hoy" (`hoy-opciones.html`): 1 menú ⋮ + botón principal, 2 barra de acciones rápidas, 3 «Gestionar pedido» con panel desde abajo, 4 toque directo, 5 paso a paso, 6 botón dividido, 7 tarjeta que se despliega y 8 deslizar la prenda. El 20/12/2026 Ale eligió la **2** para todo el sistema; la copia y las otras 7 se borraron.

- **Qué es:** al pie de cada tarjeta, una fila de botones con ícono y texto corto. La **acción principal** va primero y oscura: un ajuste sin terminar, «Cobré y entregué» (o «Entregado»), «A tintorería», «Volvió», «Eligió prenda» o «Enviar» (verde WhatsApp); en Próximos días, «Retira hoy». Si la tarjeta tiene varias prendas, el código de la prenda va debajo del texto (por ejemplo, «Etiqueta 2 000 002»).
- **Dónde:** "Hoy" (Mensajes, Pruebas, Retiros, Devoluciones, Trastienda, Tintorería y la ficha del buscador) e Inventario (cada prenda: Sacar foto / Elegir archivo o Cambiar foto, En la web y Cambiar grifa). En el celular, las tarjetas de Inventario van de a dos por fila, así que su barra es de dos columnas. Las tarjetas que no tienen nada para hacer no llevan barra.
- **Íconos en todos los botones** (dibujos propios): WhatsApp en «Enviar», ✕ en «No mandar» y «No vino», ✓ en «Sí, mandado» y «Vino», reloj en «Todavía no», tijera en el ajuste (✓ cuando está hecho), impresora en la etiqueta, + para agregar, regalo para la cortesía, billetes en «Cobré y entregué», bolsa en «Sin cobrar», gota en tintorería, percha en «Eligió prenda» y «Queda disponible», cámara e imagen para las fotos, etiqueta en «Cambiar grifa», lupa en Buscar.
- **«Abrir WhatsApp» pasó a llamarse «Enviar»** (también en la ayuda y en «Nadie lo mandó todavía. Tocá otra vez "Enviar"»).
- **Cortesía:** se marca con «Cortesía» en la barra; al marcarla aparece la casilla de siempre con «¿Qué se le regaló?». «Ya recibió antes» se sigue viendo siempre.
- **Cómo está hecho:** `barra-acciones.js` toma las tarjetas que arman `hoy.js` e `inventario.js` y **mueve los mismos botones** a la barra, sin crear acciones: cada toque llega al mismo manejador de siempre. La única pieza nueva es el botón «Cortesía», que marca la misma casilla. Mira la página entera, así que vuelve a acomodar cada vez que una lista se redibuja. Los colores de las secciones no cambiaron.
- **Probado** (copia local, demostración, celular 390 × 844 y computadora 1280 × 900): 32 controles nuevos. Todos los botones de acción quedan en la barra, no hay desbordes a lo ancho y las acciones hacen lo mismo: ajuste, etiqueta, cortesía, prenda, entregar, tintorería, volvió, «Enviar» con «¿Lo mandaste?», foto en la ficha, En la web y Cambiar grifa. Las pruebas anteriores siguen bien: grifa 67, auditoría 46, base 17, volver de WhatsApp, y de punta a punta 43 de 44. La que falla, «Deshacer de un mandado», falla igual con la versión anterior: pasa porque las pruebas corrieron un domingo, cuando "Hoy" muestra el lunes y la base solo deja deshacer mensajes del día real. No tiene que ver con la barra.

## Comentario del accesorio genérico (20/12/2026) — `supabase/010_comentario_generico.sql`

Pedido de Ale: al agregar un genérico a un alquiler, además de "Ajustes", un segundo texto "Comentario" para que María y Nazarena aclaren cuál se llevó (sandalias negras, de tacón, corbata a rayas rojas, pañuelo rojo).

- **Dónde se escribe:** en la hoja del alquiler (nuevo o "Agregar prenda"), debajo de "Ajustes", **solo en las prendas genéricas**. Igual que "Ajustes": un campo de texto corto, opcional; hasta 60 letras.
- **Dónde se ve:** pegado al nombre, entre paréntesis: «Zapatos (sandalias negras)». En Retiros, Trastienda y Devoluciones, en los mensajes de WhatsApp ("…retires tu vestido largo verde, zapatos (sandalias negras) y collar (perlas)"), en la etiqueta adhesiva, en el buscador (lo que la clienta tiene en curso y la ficha del genérico), y en Inventario (tarjeta del genérico y alquileres de cada clienta).
- **En la base:** `alquiler_prendas.comentario`, del alquiler y no de la prenda: el mismo genérico puede llevar otro comentario en otro alquiler. `sumar_prenda` lo guarda sin espacios de más, solo si la prenda es genérica (en una común lo ignora), y rechaza más de 60 letras. Un comentario vacío queda sin comentario.
- **Por ahora no se puede cambiar después de guardar** (como "Ajustes"). Si hace falta, se puede agregar más adelante.
- **Demostración:** los datos de demostración no traen comentarios. Para verlo, agregá un genérico (5 000 009 Collar, 5 000 010 Anillos, 5 000 011 Zapatos) a un alquiler.
- **Probado** en la copia local: 23 controles.
  - El orden de los scripts (sin el 008 se frena) y correrlo dos veces.
  - Guarda en genéricos, ignora en prendas comunes, el vacío queda sin comentario y rechaza más de 60 letras.
  - De punta a punta en el celular: el campo aparece solo en los genéricos y en la base queda «sandalias negras» y «perlas».
  - Se ve en Retiros, en el mensaje «Prenda lista», en la etiqueta (antes y después de guardar), en el buscador por clienta, en la ficha de 5 000 011 y en Inventario (tarjeta y Clientas).
  - Sin errores y sin desbordes.

## Menú del nombre y pantalla "Agenda" (20/12/2026)

Pedido de Ale, para ordenar: el nombre de arriba a la derecha ("Nazarena") abre un menú desplegable.

- **Opciones:** Hoy, Inventario (prendas y clientas), Agenda y Salir. Cada una con su ícono; la pantalla en la que estás queda marcada. Se cierra al tocar afuera, al elegir o con Escape. Está igual en las tres pantallas (lo arma `js/comun.js`).
- **Agenda** (`agenda.html` + `js/agenda.js`): igual que "Pruebas" en "Hoy", pero para **cualquier día**.
  - Cada turno de 30 minutos con sus 2 lugares: quién viene (nombre, celular, nota, "Debe", cumpleaños, "Anotada en el local", "Extra") y los lugares libres ("Turno libre · 2 lugares", "1 lugar libre"). Arriba, el resumen: "2 pruebas · 20 lugares libres".
  - **Está conectada a la misma agenda:** lee las pruebas de la base, que son las reservas de Cal.com (llegan solas por el webhook) más las anotadas en el local. Las canceladas no ocupan lugar. Se actualiza sola al volver a la pestaña o cada 2 minutos.
  - **Anotar (agregado el mismo 20/12/2026, a pedido de Ale):** cada lugar libre tiene "Turno libre · Anotar" o "1 lugar libre · Anotar", igual que en "Hoy", en días abiertos y en turnos que todavía no pasaron (un turno pasado dice "Sin reserva"). Abre la misma hoja "Anotar prueba" de "Hoy", que pasó a `js/comun.js` y ahora dice arriba para qué día se anota ("Miércoles 30 de diciembre"). La prueba queda anotada en el local (`anotar_prueba`) y aparece enseguida, marcada. No tiene el botón grande "Anotar una prueba en el local" (pedido de Ale). "Vino" / "Eligió prenda" se marcan en "Hoy" (en el día de hoy lo recuerda con un enlace a Hoy › Pruebas).
  - **Importante: lo anotado en el back-office no llega a Cal.com ni al Google Calendar del local** (pasa lo mismo con "Hoy"). Las reservas viajan en un solo sentido, Cal.com → Supabase. La web puede seguir ofreciendo ese lugar: mientras no haya sincronización, conviene reservarlo también en Cal.com a mano. La sincronización está en evaluación.
  - **Elegir el día:** calendario, flechas ‹ › (saltan domingos y feriados) y "Volver a hoy". El día queda en la dirección (`agenda.html#dia-2026-12-23`): al recargar, o al volver a entrar después de iniciar sesión, se ve el mismo día.
  - Un día cerrado avisa "Ese día el local está cerrado" (si alguien anotó una prueba igual, se muestra para que no se pierda). Un día pasado muestra quién vino o alquiló, y lo vacío como "Sin reserva". Se puede ir hasta 60 días atrás (lo que lee la pantalla).
- **Turnos compartidos:** el horario (10 a 12 y 16 a 19:30), los turnos de 30 minutos y los 2 lugares pasaron de `hoy.js` a `comun.js`, así "Hoy" y "Agenda" no pueden diferir. Tienen que coincidir con la disponibilidad del evento en Cal.com.
- **Probado** en la copia local: 58 controles (44 + 14 de "Anotar", en Agenda y en Hoy).
  - El menú en las tres pantallas, en celular y computadora: arranca cerrado, tiene las 4 opciones con su ícono, no se sale de la pantalla y se cierra al tocar afuera o con Escape. Navegar entre pantallas y Salir.
  - El día de hoy en Agenda coincide con Hoy › Pruebas: mismas personas y mismos lugares libres.
  - Una reserva nueva de Cal.com aparece en su día con su nota, y la cancelada no ocupa lugar.
  - Las flechas saltan el domingo. Un domingo avisa que el local está cerrado. Un día pasado muestra lo libre como "Sin reserva".
  - El límite de 60 días, recargar en el mismo día, sin desbordes y sin errores.

## Últimos cambios (26 y 27/12/2026)
Resumen de lo publicado esos días; cada punto tiene su detalle en CLAUDE.md ("Decisiones tomadas") y, si tocó la base, en `docs/guia-supabase.md`.

| Fecha | Cambio | Commit | Base |
|---|---|---|---|
| 26/12 | **Colores Paleta_Diseño2** en todo el back-office (solo colores) | `3a9d47c` | — |
| 26/12 | **Buscador de Hoy:** muestra los mensajes para mandar hoy de la clienta, y "Ver en Pruebas" baja a su lugar y lo marca | `d187753` | — |
| 26/12 | **La prenda, corta, en los mensajes** («tu vestido y los accesorios», variable `{tu_prenda}`) | `404181a` | `011` (guía, sección 14) |
| 26/12 | **Devolución antes de la fecha** ("Devuelven en los próximos días") y listas plegadas de próximos días | `978e1af` | — |
| 26/12 | **El título "Hoy" lleva a Buscar**; la **etiqueta impresa queda en verde** | `7e85988`, `db6bec5` | — |
| 26/12 | **Al volver de imprimir**, la pantalla queda donde estaba | `8690075` | — |
| 27/12 | **Pago/Entrega** en Inventario → Clientas: cobrar una deuda en partes | `7d13bb3` | `012` (guía, sección 15) |
| 27/12 | **Aviso flotante en dos tipos:** información (teal, "i") y error (terracota, "!") | `3cd34c7` | — |
| 27/12 | **Página de pruebas de la impresora** (`prueba-bluetooth.html`, 7 pruebas) | `3576a59` … `737f38b` | — |
| 27/12 | **"Imprimir por Bluetooth"** en la hoja de la etiqueta (Marklife X4) | `9396937` | — |

## Imprimir por Bluetooth (27/12/2026) — `js/impresora.js`
- **Dónde:** en la hoja de la etiqueta (botón "Etiqueta" de cada prenda, en Hoy e Inventario), solo si el navegador tiene Web Serial (Chrome para Android 148+, Chrome o Edge en computadora). En iPhone la hoja queda como antes.
- **Qué se ve:** la vista previa pasa a ser la imagen exacta que sale en la X4 (80 × 50 desde el 29/12/2026, blanco y negro); arriba del botón, el estado de la impresora; **"Imprimir por Bluetooth"** como botón principal y "Imprimir desde el navegador" como segunda opción; "Ajustes de la impresora" plegado (medida, dar vuelta 180°, elegir otra impresora).
- **Automático:** la primera vez se elige la impresora en la lista de Chrome; después se conecta sola al abrir la hoja (para avisar enseguida) y la suelta al cerrarla (la X4 atiende de a un equipo).
- **Avisos:** no conectada, tapa abierta, sin etiquetas (y rollo por terminarse, sin ver todavía). Si hay un problema no imprime y muestra el aviso de error.
- **Al imprimir:** "Etiqueta mandada a la impresora", la hoja se cierra y la etiqueta queda en verde, igual que con el navegador.
- **Probado** con una impresora simulada y datos de la demostración (primera vez, siguientes, tapa abierta, sin rollo, apagada, que suelte la conexión, ajustes guardados, pantalla de celular 390 × 844). Falta probarlo con la impresora real.
- Guía de uso, detalle técnico, pruebas, iPhone y Windows: `docs/impresora.md`.

## Demostración sin borrar lo real (28/12/2026) — `supabase/015_datos_demo.sql`
- **Por qué:** "Cargar demostración para hoy" borraba todas las clientas, prendas, pruebas, alquileres, pagos y mensajes. Desde que hay datos reales (prendas catalogadas, reservas por la web) eso no puede pasar.
- **Cómo:** columna `es_demo` (true = demostración) en `clientas`, `prendas`, `pruebas`, `alquileres`, `pagos` y `avisos`. `cargar_demo` marca todo lo que carga; `borrar_datos_demo` borra solo lo marcado y lo que depende de eso. Lo que crean la pantalla, la reserva web o Cal.com queda en false, salvo lo que se crea sobre una clienta de demostración (una prueba anotada, un alquiler y sus pagos, un mensaje), que hereda la marca: así se borra con ella.
- **La marca no se toca desde la pantalla:** un trigger (`marcar_demo`) la deja en false al crear (salvo herencia) y sin cambios al modificar cuando quien escribe es el equipo con sesión. Solo `cargar_demo` y el SQL Editor la cambian.
- **Prendas reales mezcladas con la demostración:** si una prenda real quedó en un alquiler de demostración, al borrar vuelve a "disponible" (si no tiene otro alquiler en curso). Si el código de una prenda de la demostración ya es (o fue) de una prenda real, la demostración usa otro de la misma área desde arriba (1 999 999, 1 999 998…) y el mensaje lo dice.
- **En la pantalla:** marca **DEMO** (borde punteado, letra tinta) en las tarjetas de datos de demostración: mensajes, lugares de las pruebas (Hoy y Agenda), filas de retiros, devoluciones y trastienda, tintorería, el buscador (clientas y prendas), la ficha de una prenda y las tarjetas de Inventario. El aviso "Modo demostración" dice que lo que tiene la marca es de prueba y lo demás es real. Función `marcaDemo` en `js/comun.js`; `base.js` lee `es_demo` como `demo`.
- **Datos ya cargados:** el 015 marca una sola vez la última demostración (todas sus filas tienen la hora de creación de las clientas 099 000 101 a 114) y muestra cuántas filas quedaron de demostración y reales en cada tabla.
- **Probado** en una copia local de la base (001 a 014 + 015) con la demostración real de `datos-prueba.js`: con prendas catalogadas, una clienta real con alquiler y seña y una reserva web de 2 personas, se corrió el 015 dos veces y se cargó la demostración dos veces; lo real quedó idéntico (comparado fila por fila). También: la pantalla no puede marcar ni desmarcar, una prueba anotada para una clienta de demostración se borra con ella, una prenda real de un alquiler de demostración vuelve a disponible, códigos que chocan (1 000 005 real y 2 000 001 que fue de una real) pasan a 1 999 999 y 2 999 999, solo administración y solo en modo demostración. Pantalla revisada en el celular (390 × 844) con datos reales y de demostración mezclados.

## Elegir la clienta de los contactos del celular (28/12/2026)
- **Dónde:** en la hoja **Anotar prueba** (Hoy y Agenda), que hoy es el único lugar donde se da de alta una clienta. Al lado del campo Celular, en la misma fila (como el botón de Buscar), aparece **"Elegir de mis contactos"**, con el ícono arriba y el texto abajo como los botones de la barra de las tarjetas, y de la misma altura que el campo (corregido el 28/12/2026 a pedido de Ale: debajo quedaba descolgado). Sin el botón, el campo ocupa todo el ancho.
- **Solo Chrome para Android:** usa la Contact Picker API del navegador (`navigator.contacts.select(['name', 'tel'], { multiple: false })`). El botón aparece solo si el navegador la tiene (`'contacts' in navigator && 'ContactsManager' in window`); en iPhone, en la computadora y en otros navegadores no aparece y se escribe a mano como siempre.
- **Qué hace:** abre la lista de contactos del teléfono, se elige una persona y se llena el formulario:
  - **Nombre y apellido:** la primera palabra va a Nombre y el resto a Apellido ("Laura Beatriz González" → Laura / Beatriz González). Se pueden corregir antes de anotar.
  - **Celular:** queda como 099 123 456: se sacan +598, espacios y guiones. Si el contacto tiene varios números, se usa el primero que sea un celular de Uruguay. Si no tiene ninguno, el campo queda vacío y avisa "Ese contacto no tiene un celular de Uruguay (09X XXX XXX). Escribilo a mano".
  - Después corre la **misma revisión que al escribir el celular**: si ya es clienta, muestra "Ya es clienta: …" y pone el nombre que tiene guardado.
  - Si se cancela la lista, no cambia nada. Si el teléfono no deja abrirla, avisa y se escribe a mano.
- **Privacidad:** el back-office no lee ni guarda la agenda del teléfono: el sistema le muestra a la persona su lista y solo pasa el contacto que ella elige (nombre y teléfonos). Lo único que se guarda es lo que queda en el formulario al tocar **Anotar**.
- **Para otras altas de clientas en el futuro:** la función `elegirContacto({ celular, nombre, apellido, error })` de `js/comun.js` recibe los ids de los campos, así se puede sumar el mismo botón en otro formulario.
- **Probado** en Chrome con una lista de contactos simulada (nombre con segundo nombre y +598, clienta que ya existe, varios números con un fijo primero, cancelar, solo fijo, sin teléfono, error al abrir, sin nombre) y sin soporte (el botón no aparece). Falta probarlo en un celular Android real.

## Acompañantes con su propia ficha (30/12/2026) — `supabase/017_acompanante_cliente.sql`
- **Por qué:** en una reserva web de varias personas, el alquiler de un acompañante quedaba a nombre de quien reservó.
- **Dónde:** Hoy › Pruebas. Con "Vino" marcado, el acompañante tiene "Eligió prenda" y, al lado, **"Crear como cliente"** (celular, nombre ya puesto, apellido y cumpleaños opcionales). En Agenda no hay botones: ahí tampoco se marca "Vino".
- **Qué hace:** `acompanante_a_clienta` busca la clienta por celular (o la crea), le pone la prueba a su nombre y vacía `acompanante`. El `grupo` queda, y con él "Vino con …" (`vinoCon` en `js/comun.js`; quien reservó es la fila del grupo con `consentimiento_en`).
- **No deja:** si no está marcado "Vino", si ya tiene un alquiler o si el celular es el de quien reservó.
- **Menores:** sin ficha. "Eligió prenda" abre la hoja con "Lo usa otra persona" ya completo.
- **Probado** con la pantalla real contra una copia local de la base (001 a 017), a 390 × 844: grupo de 4 (quien reservó, una adulta nueva, una que ya era clienta y un menor) hasta Retiros.

## Talle, largo y color de la prenda (30/12/2026) — `supabase/018_talle_largo_color.sql`
- **Dónde:** en las dos altas: Inventario → "Dar de alta una prenda" y Hoy → "Eligió prenda" → "Es una prenda nueva". Son opcionales.
- **Valores:** talle (niño/a, chico, medio, grande), largo (corto, midi, largo) y 25 colores. La base rechaza cualquier otro.
- **Se ve** en la tarjeta de Inventario y en la ficha del buscador de Hoy: «Talle medio · Largo midi · ● Negro».
- **Editar:** botón en cada tarjeta de Inventario (solo ahí). Reutiliza la hoja del alta con los datos que ya tiene la prenda, para completar lo que faltó al crearla durante una prueba. El código queda fijo (se cambia con "Cambiar grifa"). Manda a la base solo lo que cambió. No necesita otro script: usa lo del 018.
- **Pendiente de decidir:** filtrar por estos datos.

## Mejorar foto (30/12/2026, etapa 8, primera parte) — `supabase/019_foto_mejorada.sql`, `js/mejorar-foto.js`, `js/mejorar-foto.worker.js`
- **Dónde:** en cada tarjeta de Inventario con foto, y en las dos altas con la foto recién elegida. En la hoja se ven "Antes" y "Después"; se elige "Usar la mejorada" o "Dejar la original". Cerrar la hoja es dejar la original.
- **Pasos:** ubica la prenda → vuelve a mirar solo esa zona, más fino → acomoda el borde a lo que se ve en la foto → borra restos sueltos (un gancho en la pared) y la pared que asoma entre la percha y el escote → ajuste suave de luz → 1200 × 1600 sobre `#F3EDE2` → WebP 0,82 y miniatura de 450 × 600. Pesa entre 40 y 90 KB. En Safari, que no sabe guardar WebP, sale JPEG.
- **Guardado:** `foto_url` es siempre la que se muestra. `foto_original_url` tiene la original solo cuando la que se muestra es la mejorada; "Volver a la original" la devuelve. Poner una foto nueva la vacía. No se borra ningún archivo. Queda en la auditoría quién y cuándo. Si la otra persona cambió la foto mientras tanto, avisa y no la pisa.
- **Si algo falla:** no se distingue la prenda, sin conexión, navegador viejo, o más de 60 segundos (se cuentan aparte la descarga y el recorte): lo dice en lenguaje simple y la foto queda como estaba.

**Qué se comparó** (4 fotos reales del local y un vestido negro de encaje, ilustrativo):

| Opción | Licencia | Peso del modelo | Resultado |
|---|---|---|---|
| `@imgly/background-removal` 1.7.0 | AGPL-3.0 | 44 a 88 MB (sin medir) | descartada por licencia y peso |
| ISNet | Apache 2.0 | 176 MB (46 achicado) | bordes muy buenos; achicado deja manchas; unas 8 veces más lento |
| BiRefNet lite | MIT | 114 MB | no terminó las 5 fotos en 100 segundos |
| ormbg | Apache 2.0 | 44 MB | vuelve transparente la falda del 1 000 186 |
| silueta | sin confirmar | 44 MB | bien, pero pierde la percha del 1 000 026 |
| **U²-Net "p"** | **Apache 2.0** | **4,6 MB** | **bien; la pared del escote se corrige aparte. Elegida** |

**Tiempos:** 4 a 6 s en la PC de Ale, unos 8 la primera vez. Celular: 25 s con el procesador frenado 4 veces y 41 s frenado 6 veces. Es una estimación; falta medirlo en un celular real.

**Quitar percha y retocar con el dedo** (30/12/2026):
- **Quitar percha:** busca, en el 30 % de arriba, las partes finas que asoman de la prenda. Compara su color con el de la tela y borra solo las que no lo tienen; hacia adentro de la prenda entra poco. Tocar de nuevo la devuelve. Si no distingue una percha, el botón no aparece.
- **Retocar con el dedo:** Borrar, Recuperar (muestra apenas lo borrado, para saber por dónde pasar) y Mover; pincel fino, medio o grueso, que con zoom trabaja más fino; Deshacer hasta 12 pasos. Un dedo retoca, dos dedos acercan y mueven. "Listo", Escape o "atrás" vuelven a "Antes / Después" sin perder lo hecho.
- Probado con 6 fotos: en el rojo, el de flores y el negro de encaje sale la percha y quedan los breteles; en el amarillo y el verde queda un resto; en el saco no sale la parte del cuello y falta un poco de camisa.

**Limitaciones:** lo que la percha tapa no se reconstruye. "Recuperar" devuelve lo que se borró, no lo que el recorte automático dejó afuera. Si alguien sostiene la prenda, los restos del brazo o de los pies (se ve en la 1 000 026) se borran con el dedo: conviene colgarla sola, entera, sobre una pared lisa y en una percha de otro color. No endereza la prenda.
