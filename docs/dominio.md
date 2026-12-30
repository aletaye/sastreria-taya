# Dominio propio: sastreriataya.com.uy

**Estado al 30/12/2026: contratado en Antel (informado por Ale), sin conectar al sitio.** El sitio y el back-office siguen en `https://aletaye.github.io/sastreria-taya/`. No se cambió nada en GitHub, Antel, Supabase ni en el código.

## Qué hay hoy (consulta pública de DNS del 30/12/2026)
| Dato | Valor |
|---|---|
| Servidores de nombres (NS) | `ns1.anteldata.com.uy` y `ns2.anteldata.com.uy` (Antel) |
| `sastreriataya.com.uy` | sin dirección (sin registro A) |
| `www.sastreriataya.com.uy` | `190.64.98.104`, una dirección de Antel que no es la de nuestro sitio; no mostró ninguna página |
| Correo (MX) | sin configurar: no existen casillas `@sastreriataya.com.uy` |
| CAA | sin registros (no traba el certificado de HTTPS) |

## En pocas palabras
- **Dominio:** el nombre. Se le paga a Antel y hay que renovarlo.
- **DNS:** la agenda que dice a qué servidor lleva ese nombre. Hoy la maneja Antel.
- **Alojamiento:** dónde están los archivos. Sigue siendo GitHub Pages, gratis: **no hace falta contratar hosting**.

## Para decidir antes de conectarlo
1. **Cuándo.** Conectar el dominio no es difundir: las páginas siguen con `noindex`. Pero la dirección pasa a ser fácil de adivinar. Decidido el 28/11/2026: no se difunde hasta terminar el back-office o hasta el OK de María y Nazarena.
2. **Qué se ve en la entrada.** El dominio abre `index.html`, que hoy es la **primera portada**, no el modelo elegido (`propuesta-3.html`). Antes de conectar, hay que hacer que la entrada sea el modelo elegido.
3. **Con o sin `www`.** Recomendado: `www.sastreriataya.com.uy` como principal (es lo que aconseja GitHub). Con los dos configurados, el que se escribe sin `www` lleva solo al otro.
4. **Dónde se maneja el DNS.** Falta mirar si el panel de Antel deja crear registros **A, CNAME y TXT**. Si no deja, se cambian los servidores de nombres a un servicio de DNS gratuito, por ejemplo Cloudflare (la misma cuenta que ya hace falta para Turnstile). El dominio sigue siendo de Antel.

## Pasos para conectarlo (pendientes)
El orden importa: **primero GitHub, después el DNS**. Al revés, otra persona podría publicar un sitio con nuestro dominio.

1. **Preparar la entrada:** `index.html` pasa a mostrar el modelo elegido (lo hace Claude, commit y push).
2. **Permitir las reservas desde el dominio nuevo.** Supabase → Edge Functions → Secrets → agregar `ORIGENES_EXTRA` con este valor, en un solo renglón:
   ```
   https://www.sastreriataya.com.uy,https://sastreriataya.com.uy
   ```
   Sin esto, la página de reserva abre pero no deja reservar. Si `ORIGENES_EXTRA` ya existe, se suman a lo que tenga.
3. **Turnstile:** si ya están las claves reales, agregar `sastreriataya.com.uy` a los dominios del widget en Cloudflare (guía de Supabase, 17.5). Con las claves de prueba no hace falta.
4. **Verificar el dominio en GitHub.** Foto de perfil → Settings → Pages → Add a domain → `sastreriataya.com.uy`. GitHub muestra un registro **TXT** (nombre `_github-pages-challenge-aletaye`): se crea en el DNS y se toca Verify. Ese registro **queda para siempre**: impide que otro use el dominio.
5. **Ponerlo en el repositorio.** `sastreria-taya` → Settings → Pages → Custom domain → `www.sastreriataya.com.uy` → Save. GitHub agrega solo un archivo `CNAME`; después, en la computadora, `git pull` para traerlo. **No borrar ese archivo.** Hasta terminar el paso 6, la dirección vieja puede dejar de abrir: hacerlo con el local cerrado.
6. **Crear los registros en el DNS.** Antes, borrar el registro que hoy tiene `www` (`190.64.98.104`).

   | Tipo | Nombre | Valor |
   |---|---|---|
   | CNAME | `www` | `aletaye.github.io` (sin el nombre del repositorio) |
   | A | `@` (el dominio solo) | `185.199.108.153` |
   | A | `@` | `185.199.109.153` |
   | A | `@` | `185.199.110.153` |
   | A | `@` | `185.199.111.153` |

   Opcionales (IPv6), tipo AAAA, nombre `@`: `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153`. No crear registros comodín (`*`).
7. **Esperar.** El cambio puede tardar hasta 24 horas. Para mirarlo, en PowerShell:
   ```
   Resolve-DnsName www.sastreriataya.com.uy
   ```
   Tiene que nombrar `aletaye.github.io`.
8. **HTTPS (el candado).** En Settings → Pages, marcar **Enforce HTTPS** cuando se habilite (puede tardar hasta 24 horas). Hasta entonces no usar el back-office ni reservar en la dirección nueva.

## Qué cambia al conectarlo
- La dirección pierde `/sastreria-taya/`: `https://www.sastreriataya.com.uy/reservar.html`, `https://www.sastreriataya.com.uy/backoffice/entrar.html`. Los enlaces internos son relativos, así que no hay que tocarlos.
- **Para el navegador es un sitio nuevo**, en cada celular y computadora:
  - hay que volver a iniciar sesión en el back-office;
  - hay que volver a elegir la impresora Bluetooth y sus ajustes;
  - los botones "Etiqueta" en verde y los textos de mensajes editados arrancan de cero.

  La base de datos no cambia: clientas, prendas, alquileres y fotos quedan igual.
- Hay que guardar de nuevo los favoritos y accesos directos.
- La dirección vieja de GitHub debería llevar sola a la nueva; se comprueba ese día.

## Para comprobar ese día
- Con y sin `www`, y con `http://`, siempre termina en `https://www.sastreriataya.com.uy` con candado.
- La entrada muestra el modelo elegido, con fotos y letras.
- Una reserva de prueba desde el celular llega a la Agenda.
- Entrar al back-office, ver una foto de Inventario e imprimir una etiqueta por Bluetooth.
- La dirección vieja `https://aletaye.github.io/sastreria-taya/` lleva a la nueva.

## Correo con el dominio (sin decidir)
Contratar el dominio no crea casillas. Una como `hola@sastreriataya.com.uy` necesita un servicio de correo y registros MX. Mientras tanto se sigue con el Gmail del local.

## Datos para completar (Ale)
- Fecha de vencimiento y costo de renovación. Conviene ponerlo en el calendario: si vence, el sitio deja de abrir.
- A nombre de quién quedó (Ale, María o Nazarena).
- La usuaria y la contraseña del panel de Antel **no se escriben acá**: este repositorio es público.

## Fuentes (GitHub, consultadas el 30/12/2026)
- [Configurar un dominio propio](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site)
- [Verificar el dominio](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/verifying-your-custom-domain-for-github-pages)
- [Sobre los dominios propios](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/about-custom-domains-and-github-pages)
- [Problemas frecuentes](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/troubleshooting-custom-domains-and-github-pages)
