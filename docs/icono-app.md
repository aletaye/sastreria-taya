# Ícono y aplicación del back-office (31/12/2026)

El back-office se puede agregar a la pantalla de inicio del celular o al escritorio de la computadora: queda con ícono propio, el nombre "Taya" y se abre en "Hoy", sin la barra del navegador. No pasa por ninguna tienda ni cuesta nada.

**Ícono actual:** el logo chico, "Sastrería Taya" con aguja e hilo (elegido por Ale el 31/12/2026). Si se cambia más adelante: en iPhone el ícono no se actualiza solo (hay que borrarlo y agregarlo de nuevo) y en Android puede tardar.

## Cómo se agrega
Dirección: `https://aletaye.github.io/sastreria-taya/backoffice/hoy.html`
- **Android (Chrome):** ⋮ → Agregar a la pantalla principal → Instalar.
- **iPhone (Safari):** Compartir → Agregar a inicio, con "Abrir como app web" prendido. Pide iniciar sesión una vez más, porque en iPhone la aplicación guarda sus datos aparte de Safari.
- **Windows (Chrome):** ícono de instalar al final de la barra de direcciones, o ⋮ → Guardar y compartir → Instalar página como app.

## Convive con la versión web
Es la misma página: la aplicación solo la abre en su propia ventana. Se puede tener instalada en un equipo y seguir usando la web en ese y en los demás; desinstalarla no borra nada de la base. **Las dos usan los mismos datos reales:** lo que se carga en una se ve en la otra. Un cambio publicado llega a las dos.

## Archivos
- `backoffice/app.webmanifest`: nombre, página de inicio, colores e íconos. Los atajos Agenda e Inventario aparecen al dejar apretado el ícono (Android).
- `backoffice/app/`: los íconos que se usan y `iconos.py`, que los arma desde un PNG de 1024 × 1024: `python backoffice/app/iconos.py ../iconos-taya/png/8b-icono-app.png`.
- `Z_Web/iconos-taya/` (carpeta de trabajo, fuera del repositorio): `comparacion.png`, `svg/` (dibujo original, sin pérdida a cualquier tamaño), `png/` y `dibujar.py`.

## Falta probar en los equipos reales
Enviar (WhatsApp), Imprimir por Bluetooth, imprimir desde el navegador, sacar foto y elegir contactos, con la aplicación instalada. Si algo no anda ahí, la página en el navegador sigue igual que siempre.

Al conectar `sastreriataya.com.uy` hay que volver a agregarla: cambia la dirección.
