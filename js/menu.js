// Sastrería Taya — menú del celular, compartido por las propuestas 6 a 8 (el mismo de propuesta-4.js).
(() => {
  const boton = document.getElementById("menu-boton");
  const menu = document.getElementById("menu");
  if (!boton || !menu) return;
  const escritorio = window.matchMedia("(min-width: 1024px)");
  const ajustar = () => {
    menu.hidden = escritorio.matches ? false : boton.getAttribute("aria-expanded") !== "true";
  };
  boton.addEventListener("click", () => {
    const abierto = boton.getAttribute("aria-expanded") === "true";
    boton.setAttribute("aria-expanded", String(!abierto));
    boton.textContent = abierto ? "Menú" : "Cerrar";
    ajustar();
  });
  menu.addEventListener("click", (e) => {
    if (e.target.closest("a") && !escritorio.matches) {
      boton.setAttribute("aria-expanded", "false");
      boton.textContent = "Menú";
      ajustar();
    }
  });
  escritorio.addEventListener("change", ajustar);
  ajustar();
})();
