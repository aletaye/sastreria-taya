# Impresora de etiquetas: Marklife X4

Todo lo que se sabe de la impresora de etiquetas, cómo se usa desde el back-office y cómo se llegó a esa solución (pruebas del 27/12/2026).

## En pocas palabras

- Desde **Chrome para Android** (y Chrome o Edge en la computadora) el back-office imprime la etiqueta **directo en la Marklife X4 por Bluetooth**, sin la app de Marklife.
- La primera vez se elige la impresora. Después **se conecta sola** al abrir una etiqueta y **avisa** si no está conectada, si tiene la tapa abierta o si se quedó sin etiquetas.
- En **iPhone** no se puede imprimir directo desde la web (ningún navegador de iPhone lo permite). Ahí queda "Imprimir etiqueta" del navegador; el camino estándar a evaluar es compartir la imagen de la etiqueta a la app Marklife.

## La impresora

| Dato | Valor |
|---|---|
| Modelo | Marklife X4 (térmica directa: no usa tinta ni cinta, imprime solo en negro) |
| Nombre por Bluetooth | `X4_3183` |
| Firmware | V2.0.2 (lo contesta la consulta `1F 1B 1A 1D 03`) |
| Resolución | 203 dpi = 8 puntos por mm; ancho máximo de impresión 800 puntos (100 mm) |
| Rollo en uso | Etiquetas de **80 × 50 mm** con separación entre etiquetas (definitivas, 29/12/2026; las pruebas 1 a 7 fueron con 100 × 150) |
| Bluetooth | Doble: clásico (puerto serie, el que sirve) y LE (no sirve, ver más abajo) |
| Sensor | Detecta la separación entre etiquetas: después de imprimir avanza sola hasta el comienzo de la próxima, aunque la medida que se le mande sea otra |

**Atiende una conexión a la vez.** Si la tiene tomada un celular, la app Marklife o la computadora, los demás no pueden conectarse hasta que la suelte.

## Qué navegadores pueden imprimir directo

La X4 se usa como un **puerto serie por Bluetooth** (perfil SPP). En la web eso se hace con **Web Serial**:

| Equipo | ¿Imprime directo? |
|---|---|
| Android con Chrome 148 o más nuevo | **Sí** (probado en Android 10 con Chrome 159) |
| Computadora con Chrome o Edge 117 o más nuevo | Sí, en teoría (sin probar todavía) |
| iPhone o iPad (Safari, Chrome o cualquier otro) | **No**: todos usan el motor de Apple, sin Web Serial ni Web Bluetooth |
| Firefox (cualquier equipo) | No |

Si el navegador no puede, la hoja de la etiqueta muestra solo "Imprimir etiqueta" (con el diálogo del navegador), como antes.

## Guía de uso (para María y Nazarena)

### Una sola vez, en cada celular
1. Prender la impresora y emparejarla en **Ajustes → Bluetooth** del celular (se llama `X4_3183`). Si pide clave, probar `0000` o `1234`.
2. **Cerrar la app Marklife** (si está abierta, se queda con la impresora). Si hace falta: Ajustes → Aplicaciones → Marklife → Forzar detención.

### Imprimir una etiqueta
1. Tocar **"Etiqueta"** en la prenda del alquiler (en Hoy o en Inventario).
2. Se abre la hoja con la etiqueta **tal como va a salir** (blanco y negro, 80 × 50).
3. Arriba del botón aparece el estado de la impresora. Si dice **"Lista para imprimir."**, tocar **"Imprimir por Bluetooth"**.
4. La primera vez, Chrome muestra una lista: elegir la impresora. Las veces siguientes no la pide más.
5. Al terminar aparece "Etiqueta mandada a la impresora", la hoja se cierra y el botón "Etiqueta" de esa prenda queda en verde.

### Avisos y qué hacer

| Aviso | Qué hacer |
|---|---|
| La impresora no está conectada… | Prenderla, acercarla y cerrar la app Marklife. Si sigue, apagarla y prenderla. Si otro celular o la computadora tienen la etiqueta abierta, esperar o cerrarla ahí. |
| La tapa de la impresora está abierta… | Cerrar la tapa y volver a tocar "Imprimir por Bluetooth". |
| La impresora no tiene etiquetas… | Poner un rollo nuevo. |
| La impresora no contesta… | Apagarla y prenderla. |
| Lista para imprimir. Ojo: el rollo se está terminando. | Imprime igual; tener un rollo a mano (este aviso todavía no se vio en la impresora real). |

### Consejos
- **Cortar las etiquetas impresas antes de abrir la tapa.** Al cerrarla, la impresora retrocede para buscar el comienzo de la etiqueta y, si quedó una impresa adentro, imprime encima.
- Al cambiar el rollo, si la primera sale corrida, dejar pasar una etiqueta en blanco.
- **Ajustes de la impresora** (plegado, debajo del botón): medida de la etiqueta (80 × 50 por defecto), **"Dar vuelta 180°"** si sale al revés, y **"Elegir otra impresora"**. Se guardan en cada celular.
- "Imprimir desde el navegador" sigue disponible como segunda opción (por ejemplo, para otra impresora).

## Cómo funciona por dentro

Código: `backoffice/js/impresora.js`, cargado en `hoy.html` e `inventario.html` después de `js/comun.js`. Si el navegador no tiene Web Serial, el archivo no hace nada.

### Conexión
- Se pide con `navigator.serial.requestPort({ allowedBluetoothServiceClassIds: [SPP], filters: [{ bluetoothServiceClassId: SPP }] })`, donde SPP = `00001101-0000-1000-8000-00805f9b34fb` (servicio "puerto serie"). Necesita un toque (por eso la primera vez es al tocar el botón).
- Chrome recuerda el permiso: las veces siguientes se usa `navigator.serial.getPorts()` sin preguntar.
- Se abre (`open({ baudRate: 115200 })`; por Bluetooth la velocidad no importa) **al abrir la hoja de la etiqueta**, para avisar enseguida si hay un problema, y se **cierra al cerrar la hoja**, para dejar la impresora libre. El cierre se detecta mirando el atributo `open` de la hoja (el evento `close` a veces no llega si la hoja se cerró y se volvió a abrir).

### Estado (antes de cada impresión)
Consultas estándar de ESC/POS; la impresora contesta un byte a cada una (espera hasta 1,5 s):

| Consulta | Bytes | Todo normal | Tapa abierta | Sin rollo |
|---|---|---|---|---|
| DLE EOT 1 · estado general | `10 04 01` | `12` | `1a` (bit `08` = fuera de línea) | `1a` |
| DLE EOT 2 · motivo | `10 04 02` | `12` | `36` (bit `04` = tapa abierta, `20` = sin papel) | `32` (`20` = sin papel) |
| DLE EOT 3 · errores | `10 04 03` | `12` | `12` | `12` |
| DLE EOT 4 · papel | `10 04 04` | `12` | `72` (bits `60` = sin papel) | `72` |
| GS r 1 · papel | `1d 72 01` | `60` | `6c` | `6c` |
| TSPL `ESC ! ?` | `1b 21 3f` | no contesta | no contesta | no contesta |

Con la tapa abierta el sensor tampoco ve papel: por eso se mira **primero la tapa** y después el papel. El back-office usa DLE EOT 1, 2 y 4. "Rollo por terminarse" (bits `0c` de DLE EOT 4) y los errores de DLE EOT 3 están previstos según el estándar, pero no se vieron todavía en la impresora real.

### La etiqueta
- Mismo contenido y orden que la etiqueta del navegador (`etiquetaHtml` en `comun.js`): Sastrería Taya y el evento, nombre, "Lo usa", RETIRA con el día grande, "Prenda N de M" en negro, recuadro AJUSTES (o "Sin ajustes"), código de grifa y prenda. `comun.js` se la pasa en texto con `etiquetaTexto`.
- Se dibuja en un lienzo (`canvas`) del tamaño de la etiqueta a 8 puntos por mm (80 × 50 mm = 640 × 400 puntos), en blanco y negro puro. Una columna si la etiqueta es parada; si es apaisada, como la de 80 × 50, la cabecera va arriba a lo ancho y debajo dos columnas. Las letras se achican hasta que todo entra (nombres largos, muchos ajustes). La letra es la del celular (Roboto en Android). El rojo de AJUSTES sale negro.
- La vista previa de la hoja es ese mismo lienzo: lo que se ve es lo que sale.

### Lo que se manda (TSPL)
```
SIZE 80 mm,50 mm
GAP 2 mm,0 mm
DIRECTION 1            (0 si está marcado "Dar vuelta 180°")
CLS
BITMAP 0,0,80,400,0,<los puntos: 1 bit por punto, bit en 1 = blanco>
PRINT 1
```
Son unos 32 KB por etiqueta de 80 × 50 (con la de 100 × 150 eran 120 KB, unos 3,5 segundos), mandados en trozos de 180 bytes.

**Confirmación de llegada (corregido el 28/12/2026):** que `write()` termine solo quiere decir que Chrome tomó los datos, no que llegaron a la impresora. La primera versión cerraba la conexión enseguida y el envío se cortaba: decía "Etiqueta mandada a la impresora" y no imprimía nada (lo vio Ale probando desde Retiros; la página de pruebas sí imprimía porque deja la conexión abierta). Ahora, después de la etiqueta se manda una consulta de estado (DLE EOT 1) y se espera la respuesta, hasta 30 s. Como la impresora contesta en orden, si responde es porque ya recibió la etiqueta entera. Recién entonces se marca como impresa (en verde, con `marcarEtiquetaImpresa` de `comun.js`), aparece el aviso y se suelta la conexión. Si no contesta: "La impresora no confirmó que recibió la etiqueta". La impresora no avisa cuándo terminó de imprimir en TSPL.

### Lo que se guarda en el navegador
- `taya-impresora`: medida y "dar vuelta" (`{"ancho":80,"alto":50,"vuelta":false,"v":2}`; sin `"v":2` es la medida vieja y se reemplaza por 80 × 50 una vez).
- El permiso de usar la impresora lo guarda Chrome ("Elegir otra impresora" lo borra con `port.forget()`).
- Las etiquetas impresas (en verde) siguen en `taya-etiquetas-impresas`, igual que al imprimir desde el navegador.

## Cómo se llegó a esto (pruebas del 27/12/2026)

Todas con `backoffice/prueba-bluetooth.html` (página de pruebas, sin enlace en el menú) en el celular de Ale (Android 10, Chrome 159). Los registros y las fotos quedaron en `Z_Web/impresora`, fuera del repositorio.

| Prueba | Qué se probó | Resultado |
|---|---|---|
| 1 y 2 (commits `3576a59`, `7a6baa6`) | Web Bluetooth (BLE): servicios, texto TSPL y ESC/POS, imágenes, créditos de `0xff03` | La X4 aparece con 4 canales BLE; solo `0xff02` contesta (créditos `01 nn`, máximo de trozo 182). No imprime nada |
| 3 y 4 (`3994576`) | Créditos solo en `0xff02`, corte si se traba | Nada impreso; la conexión BLE se cuelga al leer el primer canal. **Ojo:** después se supo que el rollo estaba al revés, así que esa conclusión quedó anulada |
| Grabación Bluetooth (btsnoop) | Qué hace la app Marklife | **La app no usa BLE: usa Bluetooth clásico (puerto serie)**. Manda una consulta de versión, comandos de preparación y la imagen comprimida con un método propio de Marklife; al terminar la impresora contesta `aa` |
| 5 (`9d4cca0`) | Puerto serie con Web Serial | **TSPL imagen y TSPL texto imprimieron bien.** ESC/POS imagen imprimió a medias; ESC/POS texto y la copia exacta de la app avanzaron en blanco |
| 6 (`72a4d81`) | Etiqueta real con datos de ejemplo, 100 × 50 | Impresa nítida, 3 veces igual. Con un rollo de 100 × 150 la impresora avanzó sola hasta la separación real (sensor) |
| 7 (`737f38b`) | Etiqueta de 100 × 150 y consultas de estado | Etiqueta bien. Estado: respuestas distintas para normal, tapa abierta y sin rollo (tabla de arriba) |
| Back-office (`9396937`) | Botón "Imprimir por Bluetooth" | Probado con una impresora simulada y después con la impresora real (confirmado por Ale el 28/12/2026) |
| Back-office, primera prueba real (28/12) | Imprimir desde Retiros | Decía "Etiqueta mandada" pero no imprimía: se cerraba la conexión antes de que llegaran los datos. **Corregido** (confirmación de llegada, ver arriba) |
| Back-office con la corrección (`a9ea86f`, 28/12) | Imprimir desde Retiros | **Funciona**: la etiqueta sale bien |

### Lo que se descartó y por qué
- **Web Bluetooth (BLE):** con la X4 la conexión se cuelga y deja ocupada la impresora (mientras tanto el puerto serie falla con "Failed to open serial port"). En la página de pruebas quedó plegada, por si se prueba otra impresora.
- **ESC/POS:** la X4 lo entiende a medias (imprime rayas o partes). TSPL funciona completo.
- **El protocolo y la compresión de Marklife** (lo que usa su app) y la librería `marklife-label-printer-web-kit`: la librería solo se probó con otro modelo (P50S) y su **licencia es restrictiva** (no se puede publicar ni redistribuir sin permiso escrito). No hace falta: TSPL es estándar.

## Otros equipos

### iPhone (Nazarena)
- No hay forma de imprimir directo desde la web en iPhone: Apple no habilita Web Serial ni Web Bluetooth en ningún navegador, e iOS solo deja usar Bluetooth clásico a accesorios certificados (la app Marklife para iPhone seguramente usa su protocolo propio por BLE).
- **Camino estándar propuesto (sin hacer):** un botón "Compartir para imprimir" que arma la etiqueta como imagen y abre el menú Compartir del iPhone, para elegir la app Marklife e imprimir desde ahí.
- **Antes, confirmar** que la app Marklife del iPhone recibe imágenes: en Fotos → elegir una imagen → Compartir → ¿aparece Marklife? Si no, ver si la app tiene "imprimir imagen" desde su galería.

### Computadora con Windows
- Se puede emparejar la impresora con la computadora y con los celulares a la vez; lo que no se puede es usarla desde dos equipos **al mismo tiempo**.
- Si Windows la tiene instalada por Bluetooth, su driver puede quedarse con la conexión y el celular verá "La impresora no está conectada" hasta que la suelte. **Recomendación:** en la computadora, conectarla **por cable USB** si la X4 lo tiene; así el Bluetooth queda libre para los celulares.
- Desde la computadora hay dos caminos: "Imprimir desde el navegador" con el driver de Windows, o "Imprimir por Bluetooth" (Chrome o Edge en Windows también tienen Web Serial; sin driver, con el mismo límite de una conexión a la vez). Ninguno de los dos se probó todavía.
- "Imprimir desde el navegador" arma la página de 80 × 50 mm (`@page` en `css/backoffice.css`, 29/12/2026).

## Solución de problemas

| Problema | Causa probable | Qué hacer |
|---|---|---|
| "Failed to open serial port" / "no está conectada" con la impresora prendida | La tiene otra conexión: la app Marklife, otro celular, la computadora o una conexión BLE colgada | Cerrar la app Marklife (forzar detención), cerrar la etiqueta en el otro equipo, apagar y prender la impresora |
| La impresora no aparece en la lista de Chrome | No está emparejada | Emparejarla en Ajustes → Bluetooth |
| Sale al revés | Orientación del rollo | Ajustes de la impresora → "Dar vuelta 180°" |
| Avanza en blanco | Rollo puesto al revés (la cara térmica tiene que mirar al cabezal) | Dar vuelta el rollo; probar imprimiendo desde la app Marklife |
| Imprime encima de una etiqueta ya impresa | Se cerró la tapa con una etiqueta impresa adentro | Cortar las impresas antes de abrir la tapa |
| El dibujo queda en un extremo de la etiqueta | La medida configurada es más chica que la etiqueta real | Poner la medida real en Ajustes de la impresora |

## Pendientes
1. ~~Probar el botón del back-office con la impresora real.~~ **Hecho el 28/12/2026: las etiquetas salen bien desde el back-office** (después de la corrección de la confirmación de llegada).
1b. ~~Ajustar el diseño de la etiqueta al tamaño definitivo.~~ **Hecho el 29/12/2026: 80 × 50** (ver "Etiqueta definitiva de 80 × 50 mm"). Falta la primera impresión real.
2. iPhone: confirmar si la app Marklife recibe imágenes y, si sí, sumar "Compartir para imprimir".
3. ~~Pasar "Imprimir desde el navegador" a la medida de la X4.~~ Hecho (80 × 50). Falta probarlo con el driver de Windows.
4. Ver el aviso de "rollo por terminarse" cuando haya un rollo casi vacío.
5. ~~Revisar con María y Nazarena el tamaño de la etiqueta.~~ Decidido: 80 × 50 (29/12/2026).
6. Cuando ya no haga falta, borrar `backoffice/prueba-bluetooth.html`.

## Archivos
- `backoffice/js/impresora.js` — el botón "Imprimir por Bluetooth" (conexión, estado, dibujo y TSPL).
- `backoffice/js/comun.js` — la hoja de la etiqueta; `etiquetaTexto` y `marcarEtiquetaImpresa` para la impresora.
- `backoffice/css/backoffice.css` — estilos `.etiqueta-lienzo`, `.etiqueta-bt`, `.impresora-estado`, `.impresora-ajustes`.
- `backoffice/js/barra-acciones.js` — ícono de impresora en el botón.
- `backoffice/prueba-bluetooth.html` — página de pruebas: puerto serie, Bluetooth LE (plegado), pruebas de texto e imagen, copia de la app, consultar estado, etiqueta real y registro.

## Etiqueta definitiva de 80 × 50 mm (29/12/2026)
Ale consiguió las etiquetas definitivas: **80 × 50 mm**. El código quedó preparado; todavía no se imprimió con ellas.
- **Diseño apaisado:** "Sastrería Taya" y el evento arriba, a lo ancho. Debajo, a la izquierda, quién y cuándo (nombre, "Lo usa", RETIRA con el día grande, "Prenda N de M"); a la derecha, qué hacer y qué prenda (recuadro AJUSTES o "Sin ajustes", código de grifa y nombre de la prenda).
- **Las letras se adaptan:** arrancan grandes y se achican hasta que todo entra, también con un nombre largo, "Lo usa" y muchos ajustes. El código de grifa y el día de retiro nunca se parten en dos renglones.
- **Las dos maneras de imprimir quedan iguales:**
  - **Bluetooth** (`js/impresora.js`): la medida por defecto pasó a 80 × 50 (`SIZE 80 mm,50 mm`, un lienzo de 640 × 400 puntos, unos 32 KB). Lo guardado antes en cada celular (100 × 150) se cambia solo la primera vez que se abre una etiqueta; "Dar vuelta 180°" se conserva. La medida se puede seguir cambiando en "Ajustes de la impresora".
  - **Navegador** (`etiquetaHtml` en `js/comun.js`, `.etq` y `@page` en `css/backoffice.css`): pasó de 62 mm a 80 × 50 mm y de negro y rojo a solo negro. La letra se ajusta con `encajarEtiqueta` (variable `--k`).
- **Verde de "Etiqueta impresa":** como cambió el diseño, las marcas verdes anteriores se borraron una vez. Está bien: esas etiquetas igual hay que reimprimirlas en la medida nueva.
- **Para revisar en la primera impresión:**
  1. Que el dibujo quede **centrado** en la etiqueta. La X4 tiene el cabezal de 104 mm y el rollo es de 80: si el dibujo sale corrido hacia un costado, avisame y agrego un corrimiento en "Ajustes de la impresora".
  2. Que no salga al revés (si sale, "Dar vuelta 180°").
  3. Que avance justo hasta la etiqueta siguiente (lo hace el sensor de separación).
  4. Que se lea bien desde el perchero.
