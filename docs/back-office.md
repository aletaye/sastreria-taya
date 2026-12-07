# Back-office de Sastrería Taya — diseño (etapa 4)

Estado: **borrador del 06/12/2026**, a revisar con María y Nazarena.
Archivos: `supabase/001_esquema.sql` (base de datos), `backoffice/hoy.html` (prototipo de la pantalla "Hoy" con datos de prueba) y `backoffice/mapa.html` (mapa del recorrido, de los estados y de las pantallas por etapa).

## Decisiones de partida (06/12/2026)
- Las prendas se identifican con un **código numérico de 7 cifras** que se escribe con el teclado. Sin QR por ahora.
- **No habrá un teléfono del local por ahora.** Los mensajes salen del WhatsApp personal de María o de Nazarena, **a mano**: ellas quieren un trato personal con cada clienta.
- El sistema **asiste**: calcula a quién hay que escribirle hoy, prepara el texto firmado por quien lo manda y abre WhatsApp con el texto ya escrito. La persona lo lee, lo cambia si quiere y lo manda.
- Automatizar los avisos (API de Meta) queda para una segunda etapa, cuando haya número del local.

## Correcciones de la primera revisión (06/12/2026)
1. **En tintorería:** la prenda ya tenía ese estado. Ahora "Hoy" tiene una sección Tintorería que muestra cuándo vuelve cada prenda y un botón "Volvió: disponible".
2. **Código como `1 000 017`:** se muestra y se escribe así; el campo agrupa los números solo. La ficha de la prenda muestra la foto, o "Foto pendiente" si no tiene.
3. **Anotar pruebas en el local:** en Pruebas, el botón "Anotar una prueba en el local" o tocando un turno libre. Pide celular (si ya es clienta la reconoce), nombre y turno. Si el turno está lleno, entra como "Extra". Función `anotar_prueba`.
4. **De la prueba a la trastienda:** "Vino" y después "Eligió prenda" abren el alquiler: el código de cada prenda (o el alta de una prenda nueva, con foto y su código para la grifa), los ajustes, las fechas (se completan con el día de la fiesta y se pueden cambiar), el precio y la seña, que es obligatoria. Las prendas pasan al estado **En trastienda** (antes se llamaba "en depósito"). La sección Trastienda tiene "Marcar ajuste hecho"; cuando no queda ninguno, aparece el mensaje "Prenda lista". Funciones `crear_alquiler` y `marcar_ajuste`.
5. **Dos caminos al devolver:** "Recibida: a tintorería" o "Recibida: queda disponible". Función `registrar_devolucion`.

Además: en Retiros, "Cobré y entregué" o "Entregar sin cobrar" (`entregar_alquiler`), y cada acción se puede deshacer en el día.

## El código de prenda
- Son 6 cifras correlativas (100001, 100002…) más un **dígito de control** (algoritmo de Luhn): `100001` lleva el `7`, entonces el código es `1000017`.
- Sirve para que un error de tipeo no encuentre otra prenda: si se cambia un número o se invierten dos vecinos, el código deja de ser válido y la pantalla avisa "revisá los números".
- La base de datos rechaza un código inválido y entrega el próximo con `siguiente_codigo()`.
- La grifa cosida lleva este número. Si el proveedor las numera, hay que pasarle la lista ya con el dígito de control.

## Tablas
| Tabla | Para qué |
|---|---|
| `perfiles`, `perfil_roles` | El equipo. Cada persona puede tener varios roles: administración, atención, arreglos |
| `configuracion` | Duración de la prueba (30 min), probadores (2), días de tintorería (2), horario y días abiertos |
| `dias_cerrados` | Feriados y cierres (25/12, 1/1…) |
| `clientas` | Nombre, celular (+598…), correo opcional, CI y dirección solo al alquilar, cumpleaños sin año, consentimiento de promociones |
| `prendas` | Código, nombre, área, tipo, talle, color, foto, estado (disponible, en trastienda, alquilada, tintorería, en reparación, de baja) y publicación (sin publicar → propuesta lista → publicada) |
| `pruebas` | Citas: vienen de Cal.com o se anotan en el local; estado agendada / vino / no vino / cancelada |
| `alquileres` + `alquiler_prendas` | Fechas de retiro y devolución, estado (reservado → listo → retirado → devuelto), arreglos de cada prenda |
| `pagos` | Seña, saldo u otro, con medio y quién lo registró. La vista `alquileres_saldo` calcula lo que falta cobrar |
| `plantillas` | Textos base de los 4 mensajes, con variables `{nombre}`, `{quien}`, `{dia}`, `{hora}`, `{prenda}`, `{retiro}` |
| `avisos` | Registro de cada mensaje: quién lo mandó, cuándo y con qué texto, o si se decidió no mandarlo |

**Seguridad:** todas las tablas usan Row Level Security. Sin sesión iniciada del equipo no se ve nada. Borrar datos y cambiar plantillas o configuración es solo para el rol administración.

## Qué avisar cada día (vista `avisos_de_hoy`)
| Mensaje | Cuándo aparece |
|---|---|
| Devolución atrasada | La devolución venció y la prenda no volvió. Puede repetirse otro día |
| Prenda lista para retirar | Los ajustes del alquiler están hechos y todavía no se avisó |
| Recordatorio de devolución | La devolución es el próximo día que abre el local |
| Recordatorio de prueba | La prueba es el próximo día que abre el local |

"Próximo día que abre" quiere decir que un sábado se recuerdan las pruebas y devoluciones del lunes, y que se saltean los feriados.

## Pantalla "Hoy" (prototipo)
1. **Buscar prenda:** se escribe el código y se ve el estado y quién la tiene.
2. **Mensajes para mandar:** los más urgentes primero. Cada mensaje trae el texto editable y el botón **Abrir WhatsApp**. Al volver, la pantalla pregunta "¿Lo mandaste?" y lo registra con el nombre de quien lo mandó; "Deshacer" lo devuelve a la lista.
3. **Pruebas:** los turnos del día con sus 2 lugares cada uno, con "Vino" y "No vino".
4. **Retiros:** prendas con sus ajustes (y aviso si no están terminados) y el saldo a cobrar.
5. **Devoluciones:** las atrasadas primero.

En modo prueba WhatsApp se abre **sin número**, para no escribirle por error a un número real.

## Pruebas hechas
- El esquema se ejecutó en Postgres (PGlite) imitando Supabase y pasó 39 controles: códigos, días hábiles, avisos, saldo, reglas de acceso y el flujo completo (anotar, alquilar con alta nueva, choque de fechas, ajuste, entrega, devolución, tintorería).
- El prototipo se recorrió entero en Chrome (29 controles, sin errores de JavaScript) y se revisó a 320, 375 y 1366 px.

## Próximos pasos
1. Mostrarles el prototipo a María y Nazarena y ajustar los textos de los mensajes.
2. Crear el proyecto de Supabase (plan gratis), ejecutar el esquema y crear sus usuarias.
2b. Dar de alta al equipo con `supabase/002_equipo.sql` (guía: `docs/guia-supabase.md`).
3. Conectar "Hoy" a la base: inicio de sesión y lectura y escritura de datos.
4. Pasar las reservas de Cal.com a la tabla `pruebas` con un webhook. Hay que confirmar si el plan gratis lo permite.
5. Pantallas siguientes: Ficha de prenda, Inventario y Agenda de otros días (ver el mapa).

## Respuestas de María y Nazarena (06/12/2026)
- **Reservar una prenda que hoy está alquilada para una fecha más adelante:** sí. El sistema lo permite si las fechas no se pisan (contando los días de tintorería).
- **Fechas:** el retiro generalmente es antes de la fiesta, pero puede haber excepciones; por eso el formulario propone el día hábil anterior y la fecha se puede cambiar a mano. La devolución es el lunes siguiente a la fiesta.
- **Seña:** es obligatoria para apartar la prenda. La pantalla no deja guardar el alquiler sin precio ni seña, y la base de datos (`crear_alquiler`) lo rechaza también.

- **Monto de la seña:** libre. María o Nazarena lo escriben en cada alquiler; el sistema no propone ninguno.
