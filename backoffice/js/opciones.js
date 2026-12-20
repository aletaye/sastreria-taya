// Opciones de rediseño de "Hoy" (19/12/2026), en hoy-opciones.html. Solo cambia lo visual: hoy.html y hoy.js no se tocan.
// Este archivo toma las tarjetas que dibuja hoy.js y reordena SUS MISMOS botones (no crea acciones nuevas): cada toque
// llega al mismo manejador de siempre, así que todo hace exactamente lo mismo que en hoy.html. Les pone además un ícono
// a todos los botones. Cada vez que hoy.js vuelve a dibujar una lista, se vuelve a acomodar (MutationObserver).
// Las 8 opciones salen del pedido de Ale (19/12/2026). La 6 (botón dividido) es la que eligió Ale entre las tres primeras.
(() => {
  const D = window.TayaDatos;
  const OPCIONES = {
    1: ["Menú de tres puntos", "Un solo botón grande abajo con la acción principal; las demás, en el menú ⋮ de arriba a la derecha."],
    2: ["Barra de acciones rápidas", "Una fila de botones con ícono y texto corto al pie de cada tarjeta."],
    3: ["Botón «Gestionar»", "Las marcas solo informan; un botón ancho al pie abre un panel desde abajo con todas las opciones."],
    4: ["Toque directo", "Tocar la píldora de ajustes la marca hecha, ícono de imprimir junto a cada prenda y barra dividida al pie."],
    5: ["Paso a paso", "Un botón que cambia según lo que falta hacer, y «Más opciones» para el resto."],
    6: ["Botón dividido", "Un botón ancho: la izquierda hace la acción principal y la flecha ▾ abre un menú corto con el resto."],
    7: ["Tarjeta que se despliega", "Sin botones a la vista: se tocan «Acciones ⌄» y aparece un cajón con todos, en cuadrícula."],
    8: ["Deslizar + íconos arriba", "Prenda hacia la derecha: ajuste hecho; hacia la izquierda: etiqueta. Lo general, como íconos arriba."],
  };
  const pedido = Number(new URLSearchParams(location.search).get("op") || localStorage.getItem("taya.opcion"));
  let op = pedido >= 1 && pedido <= 8 ? pedido : 6;
  document.documentElement.dataset.op = op;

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
    puntos: '<circle cx="12" cy="5.5" r="1.3" fill="black"/><circle cx="12" cy="12" r="1.3" fill="black"/><circle cx="12" cy="18.5" r="1.3" fill="black"/>',
    abajo: '<path d="M6 9.5l6 6 6-6"/>',
    lista: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.8" cy="6.5" r="1" fill="black"/><circle cx="4.8" cy="12" r="1" fill="black"/><circle cx="4.8" cy="17.5" r="1" fill="black"/>',
  };
  const urlIcono = (trazo) => 'url("data:image/svg+xml,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${trazo}</svg>`) + '")';
  const hoja = document.createElement("style");
  hoja.textContent = Object.entries(ICONOS).map(([n, t]) => `[data-ic="${n}"]::before{-webkit-mask-image:${urlIcono(t)};mask-image:${urlIcono(t)}}`).join("\n")
    + `\n[data-ic="tijera"][aria-pressed="true"]::before{-webkit-mask-image:${urlIcono(ICONOS.check)};mask-image:${urlIcono(ICONOS.check)}}`;
  document.head.append(hoja);

  // Qué ícono lleva cada botón de hoy.js (por sus atributos, que son los que usan los manejadores).
  const ICONO_DE = [
    ['[data-accion="abrir"]', "wa"], ['[data-accion="omitir"]', "cruz"], ['[data-accion="enviado"]', "check"],
    ['[data-accion="todavia"]', "reloj"], ['[data-accion="original"]', "deshacer"], ['[data-accion="deshacer"]', "deshacer"],
    ["[data-deshacer-retiro], [data-deshacer-devolucion], [data-deshacer-tintoreria]", "deshacer"],
    ['[data-marca="vino"]', "check"], ['[data-marca="no_vino"]', "cruz"], ["[data-alquilar]", "percha"],
    ["[data-agregar]", "mas"], ["[data-ajuste]", "tijera"], ["[data-etiqueta]", "impresora"],
    ['[data-entregar="cobrar"]', "plata"], ['[data-entregar="sin"]', "bolsa"], ["[data-adelantar]", "flecha"],
    ["[data-volver-fecha]", "calendario"], ['[data-recibir="tintoreria"]', "gota"], ['[data-recibir="disponible"]', "percha"],
    ["[data-volvio]", "check"], ["[data-anotar]", "mas"], ['#form-buscar [type="submit"]', "lupa"],
  ];
  // Texto corto (para la barra de la opción 2 y los íconos de la 8).
  const CORTO = [
    ['[data-accion="abrir"]', "Enviar"], ['[data-accion="omitir"]', "No mandar"], ['[data-accion="original"]', "Original"],
    ["[data-alquilar]", "Eligió"], ["[data-agregar]", "Prenda"], ['[data-ajuste][aria-pressed="false"]', "Ajuste"],
    ['[data-ajuste][aria-pressed="true"]', "Ajuste hecho"], ["[data-etiqueta]", "Etiqueta"], ['[data-entregar="cobrar"]', "Cobré y entregué"],
    ['[data-entregar="sin"]', "Sin cobrar"], ["[data-adelantar]", "Retira hoy"], ["[data-volver-fecha]", "Otra fecha"],
    ['[data-recibir="tintoreria"]', "A tintorería"], ['[data-recibir="disponible"]', "Queda disponible"], ["[data-volvio]", "Volvió"],
    ["[data-cortesia]", "Cortesía"],
  ];
  const buscar = (lista, el) => (lista.find(([s]) => el.matches(s)) || [])[1];
  function ponerIconos(raiz) {
    for (const [s, ic] of ICONO_DE) raiz.querySelectorAll(s).forEach((el) => { el.dataset.ic = ic; });
    // "Abrir WhatsApp" → [WP Enviar]. hoy.js guarda y repone este texto al consultar la base ("Revisando…").
    raiz.querySelectorAll('[data-accion="abrir"]').forEach((el) => { if (el.textContent === "Abrir WhatsApp") el.textContent = "Enviar"; });
    raiz.querySelectorAll('[data-accion="original"]').forEach((el) => { el.textContent = "Texto original"; });
  }

  // ══════════════ Las acciones de una tarjeta ══════════════
  // Prioridad: la más baja es la principal (si llega a 2). Los ajustes sin hacer van primero: es lo que traba el alquiler.
  const PRIORIDAD = [
    ['[data-ajuste][aria-pressed="false"]', 0], ['[data-entregar="cobrar"]', 1], ['[data-recibir="tintoreria"]', 1],
    ["[data-volvio]", 1], ["[data-alquilar]", 1], ['[data-accion="abrir"]', 1], ['[data-entregar="sin"]', 1.5],
    ["[data-adelantar]", 2], ['[data-recibir="disponible"]', 3], ["[data-etiqueta]", 4], ["[data-agregar]", 5],
    ["[data-cortesia]", 5.5], ["[data-volver-fecha]", 6], ['[data-accion="omitir"]', 6], ['[data-ajuste][aria-pressed="true"]', 7],
    ['[data-accion="original"]', 8],
  ];
  const ACCIONES = '[data-ajuste], [data-etiqueta], [data-entregar], [data-recibir], [data-volvio], [data-alquilar], [data-agregar], [data-adelantar], [data-volver-fecha], [data-accion="abrir"], [data-accion="omitir"], [data-accion="original"]';

  function modelo(card) {
    const prendas = card.querySelectorAll(".linea-prenda");
    const varias = prendas.length > 1;
    const lista = [...card.querySelectorAll(ACCIONES)].filter((el) => !el.closest(".msj__confirmar"));
    // Regalo o cortesía: un botón que marca la misma casilla de siempre (el cambio lo guarda hoy.js, como antes).
    const casilla = card.querySelector("[data-regalo]");
    if (casilla) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "boton boton--borde boton--chico";
      b.dataset.cortesia = "";
      b.dataset.ic = "regalo";
      b.setAttribute("aria-pressed", String(casilla.checked));
      b.textContent = "Recibió cortesía";
      b.addEventListener("click", () => {
        cerrarTodo(card);
        casilla.click();
        b.setAttribute("aria-pressed", String(casilla.checked));
      });
      casilla.addEventListener("change", () => b.setAttribute("aria-pressed", String(casilla.checked)));
      lista.push(b);
    }
    const acciones = lista.map((el) => {
      const linea = el.closest(".linea-prenda");
      const codigo = varias && linea ? linea.querySelector(".codigo")?.textContent : "";
      return { el, prioridad: buscar(PRIORIDAD, el) ?? 9, prenda: !!linea, linea, codigo, corto: el.textContent.trim() === "Entregado" ? "Entregado" : buscar(CORTO, el) || el.textContent.trim() };
    }).sort((x, y) => x.prioridad - y.prioridad);
    const principal = acciones[0] && acciones[0].prioridad <= 2 ? acciones[0] : null;
    return { prendas, varias, acciones, principal, resto: acciones.filter((a) => a !== principal) };
  }
  // Texto del botón al moverlo: si la tarjeta tiene varias prendas, se agrega el código de la prenda.
  function rotular(a, corto) {
    const texto = corto ? a.corto : a.el.matches('[data-ajuste][aria-pressed="false"]') ? "Marcar ajuste hecho" : a.el.textContent.trim();
    a.el.textContent = texto;
    if (a.codigo) {
      // Texto y código en un solo bloque (si no, el botón flexible los pone en dos columnas).
      const r = document.createElement("span");
      r.className = "op-rotulo";
      r.textContent = texto;
      const s = document.createElement("small");
      s.className = "op-codigo";
      s.textContent = (corto ? "" : " · ") + a.codigo;
      r.append(s);
      a.el.replaceChildren(r);
    }
  }

  // Menús y paneles: se cierran al tocar una acción (antes de que la acción corra), afuera o con Escape.
  const abiertos = new Set(); // claves de tarjetas con el cajón o "Más opciones" abiertos (sobreviven al redibujo)
  const claveDe = (card) => card.dataset.id || card.dataset.clave || "";
  function cerrarTodo(card) {
    (card || document).querySelectorAll(".op-menu:not([hidden])").forEach((m) => {
      m.hidden = true;
      document.querySelector(`[aria-controls="${m.id}"]`)?.setAttribute("aria-expanded", "false");
    });
    (card || document).querySelectorAll("dialog.op-hoja[open]").forEach((d) => d.close());
  }
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".op-menu, .op-hoja, [data-op-abre]")) cerrarTodo();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const m = document.querySelector(".op-menu:not([hidden])");
    if (m) { const b = document.querySelector(`[aria-controls="${m.id}"]`); cerrarTodo(); b?.focus(); }
  });
  let nMenus = 0;
  function menu(acciones, clase) {
    const m = document.createElement("div");
    m.className = "op-menu " + (clase || "");
    m.id = "op-menu-" + ++nMenus;
    m.hidden = true;
    for (const a of acciones) { rotular(a); m.append(a.el); }
    // Al tocar una acción, el menú se cierra primero (la acción sigue su camino hasta el manejador de hoy.js).
    m.addEventListener("click", (e) => { if (e.target.closest("button, a")) m.hidden = true; }, true);
    return m;
  }
  function botonQueAbre(m, texto, ic, clase) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = clase;
    b.dataset.ic = ic;
    b.dataset.opAbre = "";
    b.setAttribute("aria-expanded", "false");
    b.setAttribute("aria-controls", m.id);
    if (texto) b.innerHTML = texto;
    b.addEventListener("click", () => {
      const abrir = m.hidden;
      cerrarTodo();
      m.hidden = !abrir;
      b.setAttribute("aria-expanded", String(abrir));
      if (abrir) m.querySelector("button, a")?.focus();
    });
    return b;
  }
  const crear = (tag, clase, html) => { const el = document.createElement(tag); el.className = clase; if (html) el.innerHTML = html; return el; };
  // Dónde va el pie: en Pruebas, dentro del lugar; en Mensajes, donde estaban sus botones (antes de "¿Lo mandaste?");
  // en las demás, al final de la tarjeta.
  const pieDe = (card) => card.querySelector(".lugar__acciones, .msj__acciones") || card;
  // Los contenedores que quedaron vacíos al mover los botones se esconden.
  function limpiar(card) {
    card.querySelectorAll(".fila__acciones, .fila__pie, .msj__acciones, .lugar__acciones").forEach((c) => {
      if (!c.querySelector("*:not(.op-vacio)") && !c.textContent.trim()) c.hidden = true;
    });
  }
  const principalVisible = (a) => { rotular(a); a.el.classList.add("op-principal"); return a.el; };

  // ══════════════ Las 8 formas de acomodar ══════════════
  const ARMAR = {
    // 1. Menú ⋮ arriba a la derecha + un solo botón grande abajo.
    1(card, m) {
      if (m.resto.length) {
        const me = menu(m.resto, "op-menu--arriba");
        const caja = crear("div", "op-kebab");
        caja.append(botonQueAbre(me, '<span class="sr">Más acciones</span>', "puntos", "op-icono"), me);
        card.classList.add("op-con-kebab");
        card.prepend(caja);
      }
      if (m.principal) {
        const pie = crear("div", "op-pie");
        pie.append(principalVisible(m.principal));
        pieDe(card).append(pie);
      }
    },
    // 2. Barra de acciones rápidas al pie.
    2(card, m) {
      if (!m.acciones.length) return;
      const barra = crear("div", "op-barra");
      for (const a of m.acciones) { rotular(a, true); a.el.classList.add("op-barra__boton"); if (a === m.principal) a.el.classList.add("op-barra__boton--principal"); barra.append(a.el); }
      pieDe(card).append(barra);
    },
    // 3. Un botón ancho «Gestionar» que abre un panel desde abajo con todas las opciones.
    3(card, m) {
      if (!m.acciones.length) return;
      const d = crear("dialog", "op-hoja");
      const nombre = card.querySelector("strong")?.textContent || "";
      d.setAttribute("aria-label", "Opciones" + (nombre ? " de " + nombre : ""));
      const cabeza = crear("div", "op-hoja__cabeza", `<p><strong></strong></p><button type="button" class="cerrar" aria-label="Cerrar">&times;</button>`);
      cabeza.querySelector("strong").textContent = nombre;
      cabeza.querySelector("button").addEventListener("click", () => d.close());
      const cuerpo = crear("div", "op-hoja__cuerpo");
      for (const a of m.acciones) { rotular(a); if (a === m.principal) a.el.classList.add("op-principal"); cuerpo.append(a.el); }
      d.append(cabeza, cuerpo);
      d.addEventListener("click", (e) => { if (e.target === d) d.close(); else if (e.target.closest(".op-hoja__cuerpo button, .op-hoja__cuerpo a")) d.close(); }, true);
      const quien = card.classList.contains("msj") ? "mensaje" : card.classList.contains("lugar") ? "prueba" : card.closest("#lista-tintoreria") ? "prenda" : "pedido";
      const b = crear("button", "boton op-gestionar", "Gestionar " + quien);
      b.type = "button";
      b.dataset.ic = "lista";
      b.dataset.opAbre = "";
      b.addEventListener("click", () => d.showModal());
      pieDe(card).append(b, d);
    },
    // 4. Toque directo: la píldora de ajustes se toca, impresora junto a cada prenda, barra dividida al pie.
    4(card, m) {
      const barra = [];
      const sueltos = [];
      for (const a of m.acciones) {
        if (a.el.matches("[data-ajuste]")) {
          const hecho = a.el.getAttribute("aria-pressed") === "true";
          a.el.className = "op-pildora" + (hecho ? " op-pildora--hecha" : "");
          a.el.innerHTML = '<span class="op-rotulo">' + (hecho ? "Ajustes hechos" : "Ajustes sin terminar") + '<small> · tocá para cambiar</small></span>';
          a.linea.querySelector(".nota-prenda")?.classList.add("op-oculto");
          a.linea.querySelector(".ajuste")?.after(a.el);
        } else if (a.el.matches("[data-etiqueta]")) {
          a.el.className = "op-icono op-icono--prenda";
          a.el.innerHTML = `<span class="sr">Imprimir etiqueta de ${a.linea.querySelector(".codigo")?.textContent || "la prenda"}</span>`;
          a.linea.classList.add("op-con-icono");
          a.linea.append(a.el);
        } else if (a.el.matches("[data-agregar], [data-cortesia]")) barra.push(a);
        else sueltos.push(a);
      }
      // Sin "Agregar prenda" ni cortesía (mensajes, devoluciones): la barra dividida lleva las acciones secundarias.
      if (!barra.length) barra.push(...sueltos.filter((a) => a !== m.principal).splice(0, 2));
      const pie = pieDe(card);
      for (const a of sueltos.filter((x) => !barra.includes(x))) { rotular(a); if (a === m.principal) a.el.classList.add("op-principal"); pie.append(a.el); }
      if (barra.length) {
        const b = crear("div", "op-dividida");
        for (const a of barra) { rotular(a, true); a.el.className = "op-dividida__boton"; b.append(a.el); }
        pie.append(b);
      }
    },
    // 5. Paso a paso: un botón con el próximo paso y «Más opciones».
    5(card, m) {
      const pie = crear("div", "op-pie");
      if (m.principal) {
        const paso = crear("p", "op-paso");
        const pendientes = card.querySelectorAll('[data-ajuste][aria-pressed="false"]').length;
        paso.textContent = "Próximo paso" + (pendientes > 1 ? " · faltan " + pendientes + " ajustes" : "");
        pie.append(paso, principalVisible(m.principal));
      }
      if (m.resto.length) {
        const clave = claveDe(card) + "|mas";
        const caja = crear("div", "op-mas-lista");
        caja.id = "op-mas-" + ++nMenus;
        for (const a of m.resto) { rotular(a); caja.append(a.el); }
        const b = crear("button", "boton boton--texto op-mas", "Más opciones");
        b.type = "button";
        b.setAttribute("aria-controls", caja.id);
        const poner = (abierto) => { caja.hidden = !abierto; b.setAttribute("aria-expanded", String(abierto)); abierto ? abiertos.add(clave) : abiertos.delete(clave); };
        poner(abiertos.has(clave));
        b.addEventListener("click", () => poner(caja.hidden));
        pie.append(b, caja);
      }
      pieDe(card).append(pie);
    },
    // 6. Botón dividido: izquierda = acción principal; flecha ▾ = menú corto con el resto.
    6(card, m) {
      if (!m.acciones.length) return;
      const caja = crear("div", "op-split");
      if (m.principal) caja.append(principalVisible(m.principal));
      if (m.resto.length) {
        const me = menu(m.resto, "op-menu--sube");
        caja.append(botonQueAbre(me, m.principal ? '<span class="sr">Más acciones</span>' : "Opciones", "abajo", "op-split__flecha" + (m.principal ? "" : " op-split__flecha--sola")), me);
      }
      pieDe(card).append(caja);
    },
    // 7. Tarjeta que se despliega: sin botones a la vista; «Acciones ⌄» abre el cajón con todos.
    7(card, m) {
      if (!m.acciones.length) return;
      const clave = claveDe(card) + "|cajon";
      const cajon = crear("div", "op-cajon");
      cajon.id = "op-cajon-" + ++nMenus;
      for (const a of m.acciones) { rotular(a); if (a === m.principal) a.el.classList.add("op-principal"); cajon.append(a.el); }
      // La casilla de cortesía va adentro, tal cual (con el detalle de qué se regaló).
      const regalo = card.querySelector(".regalo");
      if (regalo) { cajon.querySelector("[data-cortesia]")?.remove(); cajon.append(regalo); regalo.classList.add("op-regalo-abierto"); }
      const b = crear("button", "op-cajon__boton", "Acciones");
      b.type = "button";
      b.dataset.ic = "abajo";
      b.setAttribute("aria-controls", cajon.id);
      const poner = (abierto) => { cajon.hidden = !abierto; b.setAttribute("aria-expanded", String(abierto)); abierto ? abiertos.add(clave) : abiertos.delete(clave); };
      poner(abiertos.has(clave));
      b.addEventListener("click", () => poner(cajon.hidden));
      pieDe(card).append(b, cajon);
    },
    // 8. Deslizar la prenda (→ ajuste hecho, ← etiqueta) + lo general como íconos arriba.
    8(card, m) {
      const iconos = crear("div", "op-iconos");
      const pie = pieDe(card);
      let hayGesto = false;
      for (const a of m.acciones) {
        if (a.prenda) { a.el.classList.add("op-oculto-foco"); hayGesto = true; continue; } // siguen ahí para el teclado
        if (a === m.principal) { rotular(a); a.el.classList.add("op-principal"); pie.append(a.el); continue; }
        rotular(a, true);
        a.el.className = "op-icono op-icono--texto";
        iconos.append(a.el);
      }
      if (iconos.children.length) {
        const donde = card.querySelector(".fila__cuando") || card.querySelector(".msj__detalle") || card.querySelector(".fila__cabeza, .lugar__datos");
        const fila = crear("div", "op-linea-iconos");
        donde.before(fila);
        fila.append(donde, iconos);
      }
      if (hayGesto) {
        m.prendas.forEach(prepararGesto);
        const ayuda = crear("p", "op-gesto-ayuda", "Deslizá la prenda: <b>→</b> ajuste hecho · <b>←</b> etiqueta");
        card.querySelector(".fila__prendas")?.after(ayuda);
      }
    },
  };

  // Gesto de deslizar (opción 8). Solo horizontal: el desplazamiento vertical de la página sigue igual.
  function prepararGesto(linea) {
    const ajuste = linea.querySelector("[data-ajuste]");
    const etiqueta = linea.querySelector("[data-etiqueta]");
    linea.classList.add("op-desliza");
    const fondo = crear("div", "op-desliza__fondo",
      `<span class="op-desliza__der">${ajuste ? (ajuste.getAttribute("aria-pressed") === "true" ? "Desmarcar ajuste" : "Ajuste hecho") : ""}</span><span class="op-desliza__izq">${etiqueta ? "Etiqueta" : ""}</span>`);
    const cara = crear("div", "op-desliza__cara");
    cara.append(...linea.childNodes);
    linea.append(fondo, cara);
    let x0 = null, y0 = 0, dx = 0, horizontal = null;
    const mover = (v, animado) => { cara.style.transition = animado ? "transform .2s cubic-bezier(.2,.8,.2,1)" : "none"; cara.style.transform = v ? `translateX(${v}px)` : ""; };
    linea.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button, a, input") && !e.target.closest(".op-oculto-foco")) return;
      x0 = e.clientX; y0 = e.clientY; dx = 0; horizontal = null;
    });
    linea.addEventListener("pointermove", (e) => {
      if (x0 === null) return;
      const ddx = e.clientX - x0, ddy = e.clientY - y0;
      if (horizontal === null && Math.abs(ddx) + Math.abs(ddy) > 8) {
        horizontal = Math.abs(ddx) > Math.abs(ddy);
        if (horizontal) linea.setPointerCapture(e.pointerId);
      }
      if (!horizontal) return;
      dx =Math.max(etiqueta ? -140 : 0, Math.min(ajuste ? 140 : 0, ddx));
      linea.dataset.lado = dx > 0 ? "der" : dx < 0 ? "izq" : "";
      linea.classList.toggle("op-desliza--listo", Math.abs(dx) >= 80);
      mover(dx);
    });
    const soltar = () => {
      if (x0 === null) return;
      x0 = null;
      const hacer = dx >= 80 ? ajuste : dx <= -80 ? etiqueta : null;
      linea.classList.remove("op-desliza--listo");
      mover(0, true);
      setTimeout(() => { if (x0 === null) linea.dataset.lado = ""; }, 220);
      if (hacer) { navigator.vibrate?.(15); hacer.click(); }
    };
    linea.addEventListener("pointerup", soltar);
    linea.addEventListener("pointercancel", () => { dx = 0; soltar(); });
  }

  // ══════════════ Acomodar cada lista cuando hoy.js la dibuja ══════════════
  const TARJETAS = "#lista-mensajes > .msj, #turnos .lugar[data-id], #lista-retiros > .fila:not(.fila--hecha), #lista-devoluciones > .fila:not(.fila--hecha), #lista-trastienda > .fila, #lista-tintoreria > .fila:not(.fila--hecha)";
  function acomodar() {
    ponerIconos(document.body);
    document.querySelectorAll(TARJETAS).forEach((card) => {
      if (card.dataset.opHecha) return;
      card.dataset.opHecha = "1";
      card.classList.add("op-tarjeta");
      const m = modelo(card);
      ARMAR[op](card, m);
      limpiar(card);
    });
  }
  const mirar = new MutationObserver(acomodar);
  for (const id of ["lista-mensajes", "turnos", "lista-retiros", "lista-devoluciones", "lista-trastienda", "lista-tintoreria", "resultado", "lista-mandados"]) {
    const el = document.getElementById(id);
    if (el) mirar.observe(el, { childList: true });
  }
  acomodar();

  // ══════════════ Selector de opción ══════════════
  const sel = document.getElementById("op-selector");
  if (sel) {
    sel.innerHTML = `<p class="op-selector__titulo"><strong>Rediseño de botones</strong> · elegí una opción para comparar. Las acciones son las mismas de siempre. <a href="hoy.html">Volver a la versión actual</a></p>
      <div class="op-selector__botones" role="group" aria-label="Opción de rediseño">${Object.keys(OPCIONES).map((n) =>
        `<button type="button" data-op="${n}" aria-pressed="${Number(n) === op}" title="${OPCIONES[n][0]}">${n}</button>`).join("")}</div>
      <p class="op-selector__desc" aria-live="polite"></p>`;
    const desc = sel.querySelector(".op-selector__desc");
    const describir = () => { desc.innerHTML = `<b>Opción ${op}: ${OPCIONES[op][0]}.</b> ${OPCIONES[op][1]}`; };
    describir();
    sel.addEventListener("click", (e) => {
      const b = e.target.closest("[data-op]");
      if (!b) return;
      op = Number(b.dataset.op);
      localStorage.setItem("taya.opcion", String(op));
      history.replaceState(null, "", "?op=" + op + location.hash);
      document.documentElement.dataset.op = op;
      sel.querySelectorAll("[data-op]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      describir();
      // Se vuelve a dibujar todo con los datos que ya están (no se lee la base de nuevo).
      D.pantalla.pintar();
    });
  }
})();
