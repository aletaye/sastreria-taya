// Sastrería Taya — agenda compartida por las propuestas 5 a 8.
// Los enlaces con data-reserva abren la reserva propia (reservar.html) en otra pestaña; los que además tienen
// data-prenda="VM-02 (Esmeralda de lentejuelas)" la abren con esa prenda escrita en las notas de la reserva.
// Desde el 01/01/2027 no se usa más Cal.com (apagado).
(() => {
  const RESERVA = "../reservar.html";

  function abrirEnAgenda(a, enlace) {
    a.href = enlace;
    a.target = "_blank";
    a.rel = "noopener";
    if (a.querySelector(".solo-lector, .sr-only")) return;
    const aviso = document.createElement("span");
    aviso.className = "sr-only solo-lector";
    aviso.textContent = " (se abre en una pestaña nueva)";
    aviso.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
    a.append(aviso);
    // el aviso va "absoluto": su enlace lo contiene, así no se escapa de una fila que se desliza y ensancha la página
    if (getComputedStyle(a).position === "static") a.style.position = "relative";
  }

  document.querySelectorAll("[data-reserva], [data-prenda]").forEach((a) => {
    const prenda = a.getAttribute("data-prenda");
    const enlace = prenda ? `${RESERVA}?nota=${encodeURIComponent(`Quiero probarme ${prenda}`)}` : RESERVA;
    abrirEnAgenda(a, enlace);
  });
})();
