# Back-office de Sastrería Taya — diseño (etapa 4)

Estado: **borrador del 06/12/2026**, a revisar con María y Nazarena.
Archivos: `supabase/001_esquema.sql` (base de datos) y `backoffice/hoy.html` (prototipo de la pantalla "Hoy" con datos de prueba).

## Decisiones de partida (06/12/2026)
- Las prendas se identifican con un **código numérico de 7 cifras** que se escribe con el teclado. Sin QR por ahora.
- **No habrá un teléfono del local por ahora.** Los mensajes salen del WhatsApp personal de María o de Nazarena, **a mano**: ellas quieren un trato personal con cada clienta.
- El sistema **asiste**: calcula a quién hay que escribirle hoy, prepara el texto firmado por quien lo manda y abre WhatsApp con el texto ya escrito. La persona lo lee, lo cambia si quiere y lo manda.
- Automatizar los avisos (API de Meta) queda para una segunda etapa, cuando haya número del local.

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
| `prendas` | Código, nombre, área, tipo, talle, color, foto, estado (disponible, en depósito, alquilada, tintorería, en reparación, de baja) y publicación (sin publicar → propuesta lista → publicada) |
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
- El esquema se ejecutó en Postgres (PGlite) imitando Supabase y pasó 21 controles: códigos, días hábiles, avisos, saldo y reglas de acceso.
- El prototipo se revisó a 320, 375 y 1366 px.

## Próximos pasos
1. Mostrarles el prototipo a María y Nazarena y ajustar los textos de los mensajes.
2. Crear el proyecto de Supabase (plan gratis), ejecutar el esquema y crear sus usuarias.
3. Conectar "Hoy" a la base: inicio de sesión y lectura y escritura de datos.
4. Pasar las reservas de Cal.com a la tabla `pruebas` con un webhook. Hay que confirmar si el plan gratis lo permite.
5. Pantallas siguientes: alta de prenda (foto + código) y nuevo alquiler.
