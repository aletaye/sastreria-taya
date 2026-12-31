// Barra de acciones rápidas (elegida por Ale el 20/12/2026 entre 8 opciones de rediseño: la opción 2).
// Solo cambia lo visual. Cada tarjeta lleva al pie una fila de botones con ícono y texto corto; la acción principal
// (la que destraba el trabajo) va primero y oscura. Este archivo toma las tarjetas que dibujan hoy.js e inventario.js y
// MUEVE sus mismos botones a la barra: no crea acciones, así que cada toque llega al mismo manejador de siempre.
// Además pone un ícono a todos los botones del back-office. Cada vez que una lista se vuelve a dibujar, se acomoda sola.
// Se carga al final de hoy.html e inventario.html (después de hoy.js / inventario.js), con css/barra-acciones.css.
(() => {
  // ══════════════ Íconos (dibujos propios, trazo de 24 × 24) ══════════════
  const ICONOS = {
    wa: '<path d="M3.5 20.5l1.3-4A8.5 8.5 0 1 1 8 19.3z"/><path d="M9 8.5c0 3.3 3.2 6.5 6.5 6.5l1-1.6-2-1-1 .9a4.6 4.6 0 0 1-2.3-2.3l.9-1-1-2z" stroke-width="1.6"/>',
    cruz: '<path d="M6 6l12 12M18 6L6 18"/>',
    check: '<path d="M4.5 12.5l5 5L19.5 7"/>',
    reloj: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    deshacer: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    percha: '<path d="M12 8.5a2.2 2.2 0 1 1 2.2-2.2c0 1.3-2.2 1.6-2.2 3.2"/><path d="M12 9.5l-8.5 6.5a1.4 1.4 0 0 0 .9 2.5h15.2a1.4 1.4 0 0 0 .9-2.5z"/>',
    mas: '<path d="M12 5v14M5 12h14"/>',
    tijera: '<circle cx="6.5" cy="6.5" r="2.5"/><circle cx="6.5" cy="17.5" r="2.5"/><path d="M8.6 8L20 18M8.6 16L20 6"/>',
    impresora: '<path d="M7 9V3.5h10V9"/><rect x="3.5" y="9" width="17" height="8" rx="1.5"/><path d="M7 14h10v6.5H7z"/>',
    plata: '<rect x="2.5" y="6.5" width="19" height="11" rx="1.5"/><circle cx="12" cy="12" r="2.6"/><path d="M6 10v4M18 10v4"/>',
    bolsa: '<path d="M5 8h14l-1 12.5H6z"/><path d="M9 10V6.5a3 3 0 0 1 6 0V10"/>',
    flecha: '<path d="M4 12h15M13 6l6 6-6 6"/>',
    calendario: '<rect x="3.5" y="5" width="17" height="15.5" rx="1.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    gota: '<path d="M12 3.5s6 6.6 6 10.8a6 6 0 0 1-12 0C6 10.1 12 3.5 12 3.5z"/>',
    lupa: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20.5 20.5"/>',
    regalo: '<rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5 12.5v8h14v-8M12 8.5v12"/><path d="M12 8.5C10.5 5 7 4.5 7 6.8c0 1.4 2.4 1.7 5 1.7 2.6 0 5-.3 5-1.7 0-2.3-3.5-1.8-5 1.7"/>',
    camara: '<path d="M3.5 8.5a1.5 1.5 0 0 1 1.5-1.5h2.5L9 4.5h6L16.5 7H19a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5z"/><circle cx="12" cy="13" r="3.5"/>',
    imagen: '<rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><circle cx="9" cy="9.5" r="1.6"/><path d="M20.5 15.5l-5-5-9 9"/>',
    grifa: '<path d="M3.5 12.5V5a1.5 1.5 0 0 1 1.5-1.5h7.5l8 8a1.5 1.5 0 0 1 0 2.1l-6.4 6.4a1.5 1.5 0 0 1-2.1 0z"/><circle cx="8" cy="8" r="1.4"/>',
    sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    salir: '<path d="M10 4.5H5.5A1.5 1.5 0 0 0 4 6v12a1.5 1.5 0 0 0 1.5 1.5H10"/><path d="M15 8l4 4-4 4M19 12H9"/>',
    ajustes: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    contacto: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',
    lapiz: '<path d="M4 20l1-4.5L16 4.5a1.8 1.8 0 0 1 2.5 0l1 1a1.8 1.8 0 0 1 0 2.5L8.5 19z"/><path d="M14 6.5l3.5 3.5"/>',
    brillo: '<path d="M10 4l1.8 5.2L17 11l-5.2 1.8L10 18l-1.8-5.2L3 11l5.2-1.8z"/><path d="M18.5 3.5v4M16.5 5.5h4M18.5 16.5v4M16.5 18.5h4"/>',
    web: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.4 3.5 5.3 3.5 8.5s-1.1 6.1-3.5 8.5c-2.4-2.4-3.5-5.3-3.5-8.5s1.1-6.1 3.5-8.5z"/>',
  };
  const urlIcono = (trazo) => 'url("data:image/svg+xml,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${trazo}</svg>`) + '")';
  const hoja = document.createElement("style");
  hoja.textContent = Object.entries(ICONOS).map(([n, t]) => `[data-ic="${n}"]::before{-webkit-mask-image:${urlIcono(t)};mask-image:${urlIcono(t)}}`).join("\n")
    + `\n[data-ic="tijera"][aria-pressed="true"]::before{-webkit-mask-image:${urlIcono(ICONOS.check)};mask-image:${urlIcono(ICONOS.check)}}`;
  document.head.append(hoja);

  // Qué ícono lleva cada botón (por sus atributos, que son los mismos que usan los manejadores).
  const ICONO_DE = [
    ['[data-accion="abrir"]', "wa"], ['[data-accion="omitir"]', "cruz"], ['[data-accion="enviado"]', "check"],
    ['[data-accion="todavia"]', "reloj"], ['[data-accion="original"]', "deshacer"], ['[data-accion="deshacer"]', "deshacer"],
    ["[data-deshacer-retiro], [data-deshacer-devolucion], [data-deshacer-tintoreria]", "deshacer"],
    ['[data-marca="vino"]', "check"], ['[data-marca="no_vino"]', "cruz"], ["[data-alquilar]", "percha"], ["[data-crear-cliente]", "contacto"],
    ["[data-agregar]", "mas"], ["[data-ajuste]", "tijera"], ["[data-etiqueta], #etiqueta-imprimir, #etiqueta-bluetooth", "impresora"],
    ['[data-entregar="cobrar"], [data-pago-deuda]', "plata"], ['[data-entregar="sin"]', "bolsa"], ["[data-adelantar]", "flecha"],
    ["[data-volver-fecha]", "calendario"], ['[data-recibir="tintoreria"]', "gota"], ['[data-recibir="disponible"]', "percha"],
    ["[data-volvio]", "check"], ["[data-anotar], #alta-abrir, #al-agregar, #al-nueva-agregar", "mas"],
    ['#form-buscar [type="submit"]', "lupa"], ["[data-cambiar-grifa], #grifa-guardar", "grifa"], ["[data-editar-prenda]", "lapiz"],
    ["[data-mejorar-prenda], [data-foto-mejorar]", "brillo"], ["[data-volver-original], [data-foto-original]", "deshacer"],
    [".foto-boton--camara", "camara"], [".foto-boton", "imagen"], ["[data-quitar-foto]", "cruz"],
    ['#al-guardar, #form-prueba [type="submit"], #form-cliente [type="submit"], #form-alta [type="submit"], #form-pago [type="submit"]', "check"],
  ];
  // Texto corto en la barra (la acción es la misma; el texto completo sigue en los avisos).
  const CORTO = [
    ['[data-accion="omitir"]', "No mandar"], ['[data-accion="original"]', "Original"],
    ["[data-alquilar]", "Eligió prenda"], ["[data-agregar]", "Prenda"], ['[data-ajuste][aria-pressed="false"]', "Ajuste"],
    ['[data-ajuste][aria-pressed="true"]', "Ajuste hecho"], ["[data-etiqueta]", "Etiqueta"], ['[data-entregar="cobrar"]', "Cobré y entregué"],
    ['[data-entregar="sin"]', "Sin cobrar"], ["[data-adelantar]", "Retira hoy"], ["[data-volver-fecha]", "Otra fecha"],
    ['[data-recibir="tintoreria"]', "A tintorería"], ['[data-recibir="disponible"]', "Queda disponible"], ["[data-volvio]", "Volvió"],
    ["[data-cortesia]", "Cortesía"], ["[data-cambiar-grifa]", "Cambiar grifa"],
  ];
  const buscar = (lista, el) => (lista.find(([s]) => el.matches(s)) || [])[1];
  function ponerIconos(raiz) {
    for (const [s, ic] of ICONO_DE) raiz.querySelectorAll(s).forEach((el) => { if (!el.dataset.ic) el.dataset.ic = ic; });
  }

  // ══════════════ Las acciones de una tarjeta ══════════════
  // Prioridad: la más baja es la principal (si llega a 2). Los ajustes sin hacer van primero: es lo que traba el alquiler.
  const PRIORIDAD = [
    ['[data-ajuste][aria-pressed="false"]', 0], ['[data-entregar="cobrar"]', 1], ['[data-recibir="tintoreria"]', 1],
    ["[data-volvio]", 1], ["[data-alquilar]", 1], ["[data-crear-cliente]", 3], ["[data-pago-deuda]", 1], ['[data-accion="abrir"]', 1], ['[data-entregar="sin"]', 1.5],
    ["[data-adelantar]", 2], ['[data-recibir="disponible"]', 3], ["[data-etiqueta]", 4], ["[data-agregar]", 5],
    ["[data-cortesia]", 5.5], ["[data-volver-fecha]", 6], ['[data-accion="omitir"]', 6], ['[data-ajuste][aria-pressed="true"]', 7],
    ['[data-accion="original"]', 8],
  ];
  const ACCIONES = '[data-pago-deuda], [data-ajuste], [data-etiqueta], [data-entregar], [data-recibir], [data-volvio], [data-alquilar], [data-crear-cliente], [data-agregar], [data-adelantar], [data-volver-fecha], [data-accion="abrir"], [data-accion="omitir"], [data-accion="original"]';

  function acciones(card) {
    const varias = card.querySelectorAll(".linea-prenda").length > 1;
    const lista = [...card.querySelectorAll(ACCIONES)].filter((el) => !el.closest(".msj__confirmar"));
    // Regalo o cortesía: un botón que marca la misma casilla de siempre (el cambio lo guarda hoy.js, como antes).
    // La casilla se ve, con el detalle de qué se regaló, cuando está marcada.
    const casilla = card.querySelector("[data-regalo]");
    if (casilla) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "barra-acciones__boton";
      b.dataset.cortesia = "";
      b.dataset.ic = "regalo";
      b.setAttribute("aria-pressed", String(casilla.checked));
      b.addEventListener("click", () => { casilla.click(); b.setAttribute("aria-pressed", String(casilla.checked)); });
      casilla.addEventListener("change", () => b.setAttribute("aria-pressed", String(casilla.checked)));
      lista.push(b);
    }
    const todas = lista.map((el) => {
      const linea = el.closest(".linea-prenda");
      return { el, prioridad: buscar(PRIORIDAD, el) ?? 9, codigo: varias && linea ? linea.querySelector(".codigo")?.textContent : "" };
    }).sort((x, y) => x.prioridad - y.prioridad);
    if (todas[0] && todas[0].prioridad <= 2) todas[0].principal = true;
    return todas;
  }
  // Texto corto; si la tarjeta tiene varias prendas, el código de la prenda va debajo, en chico.
  function rotular(a) {
    const el = a.el;
    const texto = el.textContent.trim() === "Entregado" ? "Entregado" : buscar(CORTO, el) || el.textContent.trim();
    const r = document.createElement("span");
    r.className = "barra-acciones__texto";
    r.textContent = texto;
    if (a.codigo) {
      const s = document.createElement("small");
      s.className = "barra-acciones__codigo";
      s.textContent = a.codigo;
      r.append(s);
    }
    el.replaceChildren(r);
  }
  // Dónde va la barra: en Pruebas, dentro del lugar; en Mensajes, donde estaban sus botones (antes de "¿Lo mandaste?");
  // en las demás, al final de la tarjeta.
  const pieDe = (card) => card.querySelector(".lugar__acciones, .msj__acciones") || card;
  const nueva = () => { const b = document.createElement("div"); b.className = "barra-acciones"; return b; };

  function armarTarjeta(card) {
    const todas = acciones(card);
    if (!todas.length) return;
    const barra = nueva();
    for (const a of todas) {
      // "Enviar" es un enlace: hoy.js le cambia el texto mientras consulta la base ("Revisando…"), así que no se toca.
      if (!a.el.matches('[data-accion="abrir"]')) rotular(a);
      a.el.classList.add("barra-acciones__boton");
      if (a.principal) a.el.classList.add("barra-acciones__boton--principal");
      barra.append(a.el);
    }
    pieDe(card).append(barra);
    // Los contenedores que quedaron vacíos al mover los botones se esconden.
    card.querySelectorAll(".fila__acciones, .fila__pie").forEach((c) => { if (!c.children.length && !c.textContent.trim()) c.hidden = true; });
  }

  // Inventario y la ficha del buscador de "Hoy": foto (sacar, elegir o cambiar), "En la web" y "Cambiar grifa".
  // La caja de las fotos se mueve entera (comun.js busca la prenda en ella) y se ve como parte de la barra.
  function armarPrenda(card) {
    const barra = nueva();
    const fotos = card.querySelector("[data-foto-prenda]");
    if (fotos) { fotos.classList.add("barra-acciones__grupo"); fotos.querySelectorAll(".foto-boton").forEach((l) => l.classList.add("barra-acciones__boton")); barra.append(fotos); }
    const mejorar = card.querySelector("[data-mejorar-prenda], [data-volver-original]"); // solo en Inventario (019)
    if (mejorar) { rotular({ el: mejorar }); mejorar.className = "barra-acciones__boton"; barra.append(mejorar); }
    const web = card.querySelector(".inv-web");
    if (web) { web.classList.add("barra-acciones__boton", "barra-acciones__casilla"); barra.append(web); }
    const editar = card.querySelector("[data-editar-prenda]"); // solo en Inventario (30/12/2026)
    if (editar) { rotular({ el: editar }); editar.className = "barra-acciones__boton"; barra.prepend(editar); }
    const grifa = card.querySelector("[data-cambiar-grifa]");
    if (grifa) { rotular({ el: grifa }); grifa.className = "barra-acciones__boton"; barra.append(grifa); }
    if (barra.children.length) (card.querySelector(".inv-prenda__texto, .ficha__texto") || card).append(barra);
  }

  // ══════════════ Acomodar cuando se dibuja algo ══════════════
  const TARJETAS = "#lista-mensajes > .msj, #turnos .lugar[data-id], #lista-retiros .fila:not(.fila--hecha), #lista-devoluciones .fila:not(.fila--hecha), #lista-trastienda > .fila, #lista-tintoreria > .fila:not(.fila--hecha), #lista-clientas > .fila--debe";
  const PRENDAS = "#lista-prendas > .inv-prenda, #resultado .ficha";
  function acomodar() {
    ponerIconos(document.body);
    document.querySelectorAll(TARJETAS).forEach((card) => {
      if (card.dataset.barra) return;
      card.dataset.barra = "1";
      card.classList.add("con-barra");
      armarTarjeta(card);
    });
    document.querySelectorAll(PRENDAS).forEach((card) => {
      if (card.dataset.barra) return;
      card.dataset.barra = "1";
      armarPrenda(card);
    });
  }
  // Se mira toda la página: las listas, el buscador y las hojas que arman botones al abrirse (por ejemplo, "Cambiar grifa").
  new MutationObserver(acomodar).observe(document.body, { childList: true, subtree: true });
  acomodar();
})();
