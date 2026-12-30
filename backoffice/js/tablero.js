// "Hoy" como tablero de columnas (30/12/2026, elegido por Ale). Solo en hoy.html, después de hoy.js.
// No guarda nada ni cambia ninguna acción: mueve la pantalla y marca la columna.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const tablero = $("tablero"), nav = document.querySelector(".atajos"), buscar = $("buscar");
  const atajos = [...nav.querySelectorAll("a")];
  const columnas = atajos.map((a) => $(a.hash.slice(1)));
  const suave = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

  // El aviso de demostración y el resultado de la búsqueda flotan sobre el tablero: se cierran al tocar afuera o con Escape.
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
  let yendo = 0;
  nav.addEventListener("click", (e) => {
    const i = atajos.indexOf(e.target.closest("a"));
    if (i < 0) return;
    e.preventDefault();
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
  });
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

  // ── Imprimir la etiqueta esconde el tablero un momento: después, cada columna vuelve adonde estaba ──
  let lugares = null;
  const conLugar = () => [tablero, ...tablero.querySelectorAll(".col__cuerpo")];
  addEventListener("beforeprint", () => { lugares = conLugar().map((el) => [el, el.scrollLeft, el.scrollTop]); });
  addEventListener("afterprint", () => requestAnimationFrame(() => {
    (lugares || []).forEach(([el, x, y]) => el.scrollTo({ left: x, top: y, behavior: "instant" })); lugares = null;
  }));

  // Si se llega con un enlace a una sección (desde Agenda, "Hoy › Pruebas"), se abre en esa columna.
  window.TayaDatos.listo.then(() => {
    const i = Math.max(0, atajos.findIndex((a) => a.hash === location.hash));
    if (i) { yendo = Date.now(); columnas[i].scrollIntoView({ behavior: "instant", block: "nearest", inline: "start" }); }
    marcar(i);
  });
})();
