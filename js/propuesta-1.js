// Sastrería Taya — Propuesta 1 "A todo color" (30/12/2026).

// ── 1. Portada: el vestido del centro le da su color a la página ──
// Cambia solo cuando alguien lo toca (o desliza, o usa las flechas): no hay cambio automático.
(() => {
  const vestidos = [...document.querySelectorAll(".vestido")];
  const portada = document.getElementById("inicio");
  const $ = (id) => document.getElementById(id);
  let actual = 0;

  function mostrar(i) {
    const n = vestidos.length;
    actual = (i + n) % n;
    vestidos.forEach((v, k) => {
      const d = (k - actual + n) % n; // 0 = centro, 1 = el que espera, último = el que se fue
      v.dataset.lugar = d === 0 ? "centro" : d === 1 ? "espera" : d === n - 1 ? "fuera" : "lejos";
    });
    const { color, nombre, letra, fuerte } = vestidos[actual].dataset;
    const raiz = document.documentElement;
    raiz.style.setProperty("--c", color);
    raiz.style.setProperty("--fuerte", fuerte || color);
    raiz.dataset.letra = letra || "clara"; // la letra cambia para que siempre contraste con el fondo
    document.querySelector('meta[name="theme-color"]').content = color;
    // La página de reserva abre con este mismo color y vestido (reservar.html lo lee).
    try { sessionStorage.setItem("taya-color", JSON.stringify({ color, fuerte: fuerte || color, letra: letra || "clara", vestido: vestidos[actual].querySelector("img").getAttribute("src") })); } catch (e) { /* sin memoria: abre en fucsia */ }
    $("cual").textContent = `Vestido ${nombre}, ${actual + 1} de ${n}`;
    $("pista").classList.add("pista--vista"); // ya entendió: la pista se va
  }

  // deslizar con el dedo o arrastrar con el mouse; si fue un deslizamiento, el "clic" que viene detrás no cuenta
  let desde = null, deslizo = false;
  portada.addEventListener("pointerdown", (e) => { desde = { x: e.clientX, y: e.clientY }; deslizo = false; });
  portada.addEventListener("pointerup", (e) => {
    if (!desde) return;
    const dx = e.clientX - desde.x, dy = e.clientY - desde.y;
    desde = null;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
    deslizo = true;
    mostrar(actual + (dx < 0 ? 1 : -1));
  });
  portada.addEventListener("pointercancel", () => { desde = null; });
  portada.addEventListener("click", (e) => { if (deslizo) { deslizo = false; e.preventDefault(); e.stopPropagation(); } }, true);
  portada.addEventListener("dragstart", (e) => e.preventDefault());

  for (const id of ["tocar", "proximo", "despues"]) $(id).addEventListener("click", () => mostrar(actual + 1));
  $("antes").addEventListener("click", () => mostrar(actual - 1));
  portada.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") mostrar(actual + 1);
    if (e.key === "ArrowLeft") mostrar(actual - 1);
  });
})();

// ── 2. Prendas: una sola lista con filtro. Sumar una prenda = sumar una línea. ──
(() => {
  // Los códigos de 7 números son de prendas reales (los de la grifa); VM y VH, imágenes ilustrativas.
  const PRENDAS = [
    { codigo: "1000022", nombre: "Rojo con strass", tipo: "mujer", alt: "Vestido largo rojo de terciopelo con strass en la cintura y breteles finos" },
    { codigo: "1000124", nombre: "Verde de lentejuelas", tipo: "mujer", alt: "Vestido largo verde de lentejuelas con hombros caídos y tajo" },
    { codigo: "1000186", nombre: "Amarillo con drapeado", tipo: "mujer", alt: "Vestido largo amarillo claro drapeado, de un solo hombro" },
    { codigo: "1000026", nombre: "Champagne con flores", tipo: "mujer", alt: "Vestido largo color champagne con flores en relieve" },
    { codigo: "VM-02", nombre: "Esmeralda de lentejuelas", tipo: "mujer", alt: "Vestido largo verde esmeralda de lentejuelas con tajo" },
    { codigo: "VH-01", nombre: "Saco bordó", tipo: "hombre", alt: "Saco de traje bordó con camisa blanca" },
    { codigo: "VM-01", nombre: "Negro de encaje", tipo: "mujer", alt: "Vestido largo negro de encaje con breteles" },
    { codigo: "VM-04", nombre: "Negro drapeado", tipo: "mujer", alt: "Vestido largo negro de escote drapeado" },
    { codigo: "VH-02", nombre: "Saco azul", tipo: "hombre", alt: "Saco de traje azul con camisa blanca" },
    { codigo: "VM-03", nombre: "Negro con brillo", tipo: "mujer", alt: "Vestido largo negro con brillo y breteles finos" },
    { codigo: "VM-05", nombre: "Negro halter", tipo: "mujer", alt: "Vestido largo negro con cuello halter" },
  ];
  const VACIO = { ninas: "la ropa de niñas", ninos: "la ropa de niños", accesorios: "los accesorios" };
  const MAS = '<path d="M12 5v14M5 12h14"/>', TILDE = '<path d="M5 13l4.5 4.5L19 7.5"/>';
  const icono = (d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const elegidas = new Set();
  const $ = (id) => document.getElementById(id);

  // Cada tarjeta se crea una sola vez; el filtro solo la muestra o la esconde.
  const tarjetas = PRENDAS.map((p) => {
    const li = document.createElement("li");
    li.innerHTML = `<button type="button" class="prenda" aria-pressed="false">
      <span class="prenda__foto"><img src="img/catalogo/${p.codigo}.webp" width="720" height="964" alt="${p.alt}" loading="lazy"><span class="prenda__marca">${icono(MAS)}</span></span>
      <span class="prenda__nombre">${p.nombre}</span></button>`;
    const b = li.firstElementChild;
    b.addEventListener("click", () => {
      const va = !elegidas.has(p.codigo);
      va ? elegidas.add(p.codigo) : elegidas.delete(p.codigo);
      b.setAttribute("aria-pressed", String(va));
      b.querySelector(".prenda__marca").innerHTML = icono(va ? TILDE : MAS);
      resumir();
    });
    $("grilla").append(li);
    return { li, tipo: p.tipo };
  });

  function resumir() {
    const n = elegidas.size;
    $("resumen").textContent = n === 0 ? "Tocá las prendas que te gusten." : n === 1 ? "1 prenda para probarte" : `${n} prendas para probarte`;
    // La elección viaja en el enlace y reservar.js la escribe en la nota de la reserva.
    const nombres = PRENDAS.filter((p) => elegidas.has(p.codigo)).map((p) => `${p.nombre} (${p.codigo})`).join(", ");
    document.querySelectorAll("[data-reservar]").forEach((a) => { a.href = n ? "reservar.html?prendas=" + encodeURIComponent(nombres) : "reservar.html"; });
  }

  $("filtros").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const tipo = b.dataset.tipo;
    $("filtros").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    let hay = 0;
    tarjetas.forEach((t) => { t.li.hidden = tipo !== "todas" && t.tipo !== tipo; if (!t.li.hidden) hay++; });
    $("grilla").hidden = !hay;
    $("vacio").hidden = hay > 0;
    if (!hay) $("vacio").textContent = `Todavía no subimos ${VACIO[tipo]}. En el local hay: reservá tu prueba y te mostramos.`;
  });
})();
