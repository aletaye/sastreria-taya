// "Hoy" como tablero de columnas (PRUEBA EN PARALELO, 30/12/2026). Solo en hoy-tablero.html, después de hoy.js y barra-acciones.js.
// No guarda nada en la base ni cambia ninguna acción: mueve la pantalla, marca la columna y pliega botones.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const raiz = document.documentElement, tablero = $("tablero"), nav = document.querySelector(".atajos"), buscar = $("buscar");
  const atajos = [...nav.querySelectorAll("a")];
  const columnas = atajos.map((a) => $(a.hash.slice(1)));
  const suave = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

  // ── Opciones de la prueba: colores y tarjetas, recordadas en este navegador ──
  document.querySelectorAll("#opciones input").forEach((i) => {
    i.checked = raiz.dataset[i.name] === i.value;
    i.addEventListener("change", () => {
      raiz.dataset[i.name] = i.value;
      try { localStorage.setItem("taya-tablero", JSON.stringify({ paleta: raiz.dataset.paleta, tarjetas: raiz.dataset.tarjetas })); } catch (e) { /* sin guardar */ }
    });
  });
  // Las tiras y el resultado de la búsqueda flotan sobre el tablero: se cierran al tocar afuera o con Escape.
  const cerrar = (menos) => {
    document.querySelectorAll(".tira[open]").forEach((d) => { if (d !== menos) d.open = false; });
    if (menos !== buscar) buscar.classList.add("plegado");
  };
  document.addEventListener("click", (e) => {
    if (e.target.closest("dialog, #flotante") || !e.target.isConnected) return;
    // "Ver en …" lleva a una tarjeta del tablero: se cierra el resultado para que se vea.
    if (e.target.closest("[data-ir]")) return cerrar();
    cerrar(e.target.closest(".tira, #buscar"));
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) cerrar(); });
  $("form-buscar").addEventListener("submit", () => buscar.classList.remove("plegado"));
  $("codigo").addEventListener("focus", () => buscar.classList.remove("plegado"));

  // ── Secciones: tocar una lleva a su columna, desde la primera tarjeta ──
  let elegida = 0;
  function marcar(i) {
    elegida = i;
    atajos.forEach((a, j) => { if (j === i) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current"); });
    const b = atajos[i];
    if (b.offsetLeft < nav.scrollLeft || b.offsetLeft + b.offsetWidth > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = b.offsetLeft - (nav.clientWidth - b.offsetWidth) / 2;
  }
  // En captura: hoy.js marca la sección según el alto de la página, que acá no se desplaza.
  let yendo = 0;
  nav.addEventListener("click", (e) => {
    const i = atajos.indexOf(e.target.closest("a"));
    if (i < 0) return;
    e.preventDefault(); e.stopPropagation();
    cerrar();
    const col = columnas[i];
    yendo = Date.now();
    marcar(i);
    col.scrollIntoView({ behavior: suave(), block: "nearest", inline: "start" });
    col.querySelector(".col__cuerpo").scrollTo({ top: 0, behavior: suave() });
    col.querySelector("h2").focus({ preventScroll: true });
    columnas.forEach((c) => c.classList.remove("elegida"));
    void col.offsetWidth;
    col.classList.add("elegida");
    setTimeout(() => col.classList.remove("elegida"), 1200);
  }, true);
  // Al pasar de columna con el dedo (celular), se marca la que quedó a la vista.
  tablero.addEventListener("scroll", () => {
    if (Date.now() - yendo < 900) return;
    const x = tablero.getBoundingClientRect().left;
    let mejor = 0, d = Infinity;
    columnas.forEach((c, i) => { const v = Math.abs(c.getBoundingClientRect().left - x - 12); if (v < d) { d = v; mejor = i; } });
    if (mejor !== elegida) marcar(mejor);
  }, { passive: true });
  addEventListener("resize", () => requestAnimationFrame(() => marcar(elegida)));

  // ── Cantidad de cada columna: la misma que calcula hoy.js para el atajo ──
  document.querySelectorAll(".col__cuenta").forEach((c) => {
    const origen = $(c.dataset.de), copiar = () => { c.textContent = origen.textContent; };
    new MutationObserver(copiar).observe(origen, { childList: true, characterData: true, subtree: true });
    copiar();
  });

  // ── Tarjetas cortas: las acciones menos usadas quedan detrás de "Más" ──
  const SIEMPRE = '.barra-acciones__boton--principal, [data-accion="abrir"], [data-ajuste][aria-pressed="false"], [data-entregar], [data-recibir], [data-crear-cliente], [data-etiqueta]';
  const abiertas = new Set();   // las listas se vuelven a dibujar después de cada acción: se recuerda cuáles estaban abiertas
  const claveDe = (t) => t.dataset.clave || t.closest(".bloque").id + "|" + t.dataset.id;
  function abrir(t, si) {
    t.classList.toggle("abierta", si);
    abiertas[si ? "add" : "delete"](claveDe(t));
    const m = t.querySelector(".mas-acciones");
    if (m) { m.setAttribute("aria-expanded", String(si)); m.querySelector("span").textContent = si ? "Menos" : "Más"; }
  }
  function acortar() {
    tablero.querySelectorAll(".con-barra:not([data-corta])").forEach((t) => {
      t.dataset.corta = "1";
      const barra = t.querySelector(".barra-acciones");
      if (!barra) return;
      const extra = [...barra.children].filter((b) => !b.matches(SIEMPRE));
      if (extra.length > 1 || t.matches(".msj")) {
        extra.forEach((b) => b.classList.add("accion-extra"));
        const m = document.createElement("button");
        m.type = "button"; m.className = "barra-acciones__boton mas-acciones"; m.dataset.ic = "mas"; m.innerHTML = "<span>Más</span>";
        m.addEventListener("click", () => abrir(t, !t.classList.contains("abierta")));
        barra.append(m);
      }
      abrir(t, abiertas.has(claveDe(t)));
    });
  }
  new MutationObserver(acortar).observe(tablero, { childList: true, subtree: true });
  // Al tocar el texto de un mensaje se ve entero, y queda abierto (si se cerrara solo, "Enviar" se correría de lugar).
  tablero.addEventListener("focusin", (e) => { if (e.target.matches(".msj__texto")) abrir(e.target.closest(".msj"), true); });

  // ── Imprimir la etiqueta esconde el tablero un momento: después, cada columna vuelve adonde estaba ──
  let lugares = null;
  const conLugar = () => [tablero, ...tablero.querySelectorAll(".col__cuerpo")];
  addEventListener("beforeprint", () => { lugares = conLugar().map((el) => [el, el.scrollLeft, el.scrollTop]); });
  addEventListener("afterprint", () => requestAnimationFrame(() => {
    (lugares || []).forEach(([el, x, y]) => el.scrollTo({ left: x, top: y, behavior: "instant" })); lugares = null;
  }));

  window.TayaDatos.listo.then(() => { acortar(); marcar(Math.max(0, atajos.findIndex((a) => a.hash === location.hash))); });
})();
