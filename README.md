# Sastrería Taya — sitio web y back-office

Alquiler de vestidos, trajes y accesorios de fiesta en Santa Lucía, Canelones (Uruguay).
El proyecto tiene dos partes sobre la misma base de datos:

- **Web pública:** presenta el local y lleva a reservar la prueba de vestuario (agenda en Cal.com).
- **Back-office:** la herramienta de trabajo de María y Nazarena: pruebas del día, alquileres, ajustes,
  retiros, devoluciones, tintorería, inventario y los mensajes de WhatsApp para mandar.

Todavía no se difunde: el sitio y el back-office tienen `noindex` hasta que María y Nazarena den el OK.

## Estructura

```
propuesta-3.html        web pública: modelo elegido (el que lleva a la agenda)
index.html              primera portada; propuesta-2 a propuesta-12: alternativas de diseño para comparar
css/, js/, img/         estilos, comportamiento e imágenes de la web pública
backoffice/             back-office: entrar.html (inicio de sesión), hoy.html, inventario.html, mapa.html
supabase/               base de datos: 001 a 006 se ejecutan en orden en el SQL Editor de Supabase
supabase/functions/     cal-webhook: recibe las reservas de Cal.com
docs/                   diseño del back-office, guías de Cal.com y Supabase, manual de marca
assets/banners/         pruebas de publicaciones para Instagram
```

## Cómo verlo

- **Publicado:** GitHub Pages, desde la rama `main` (carpeta raíz).
- **En la computadora:** abrir `propuesta-3.html` en el navegador. El back-office pide iniciar sesión con una usuaria de Supabase.

## Tecnología

HTML, CSS y JavaScript sin frameworks ni compilación. Supabase (plan gratis) para la base de datos,
el inicio de sesión y las fotos. Cal.com (plan gratis) para la agenda de pruebas.
La clave secreta de Supabase nunca va en el código: las tablas se protegen con Row Level Security.

## Estado y decisiones

El estado por etapas, las decisiones del negocio y del sistema, y los pendientes están en `CLAUDE.md`.
El diseño del back-office, en `docs/back-office.md`.
