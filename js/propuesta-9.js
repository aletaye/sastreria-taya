// Sastrería Taya — Propuesta 9: un solo catálogo; el área (Mujer, Hombre, Niñas, Niños) elige qué se ve.
// Se puede entrar desde la cabecera, desde las tarjetas ilustradas o desde los filtros. La URL guarda el área (#catalogo?area=…).
const RESERVA = "https://cal.com/sastreria-taya/pruebadevestuario?attendeePhoneNumber=%2B598";

const PRENDAS = [
  { codigo: "VM-02", nombre: "Esmeralda de lentejuelas", area: "mujer", alt: "Vestido largo verde esmeralda de lentejuelas con tajo" },
  { codigo: "VM-01", nombre: "Negro de encaje", area: "mujer", alt: "Vestido largo negro de encaje con tirantes" },
  { codigo: "VH-01", nombre: "Saco bordó", area: "hombre", alt: "Saco de traje bordó con camisa blanca" },
  { codigo: "VM-04", nombre: "Negro drapeado", area: "mujer", alt: "Vestido largo negro de escote drapeado" },
  { codigo: "VM-03", nombre: "Negro con brillo", area: "mujer", alt: "Vestido largo negro con brillo y tirantes finos" },
  { codigo: "VH-02", nombre: "Saco azul", area: "hombre", alt: "Saco de traje azul con camisa blanca" },
  { codigo: "VM-05", nombre: "Negro halter", area: "mujer", alt: "Vestido largo negro con cuello halter" },
];
const NOMBRE = { todas: "todas las áreas", mujer: "Mujer", hombre: "Hombre", nina: "Niñas", nino: "Niños" };

const perchero = document.getElementById("perchero");
const vacio = document.getElementById("vacio");
const resultado = document.getElementById("resultado");
const filtros = [...document.querySelectorAll(".filtros button")];

const cuenta = (a) => PRENDAS.filter((p) => p.area === a).length;
document.querySelectorAll("[data-cuenta]").forEach((s) => {
  const n = cuenta(s.dataset.cuenta);
  s.textContent = n === 0 ? "En el local" : n === 1 ? "1 prenda" : `${n} prendas`;
});

function enlaceAgenda(a, nota) {
  a.href = `${RESERVA}&notes=${encodeURIComponent(nota)}`;
  a.target = "_blank";
  a.rel = "noopener";
  a.style.position = "relative";
  const s = document.createElement("span");
  s.textContent = " (se abre en una pestaña nueva)";
  s.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
  a.append(s);
}

function mostrar(area, guardar = true) {
  const lista = area === "todas" ? PRENDAS : PRENDAS.filter((p) => p.area === area);
  filtros.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.area === area)));
  perchero.replaceChildren(...lista.map((p) => {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.className = "prenda";
    a.innerHTML = `<span class="prenda__foto"><img src="img/catalogo/${p.codigo}.webp" width="720" height="964" alt="${p.alt}" loading="lazy"></span>
      <span class="prenda__codigo">${p.codigo}</span><span class="prenda__nombre">${p.nombre}</span><span class="prenda__accion">Quiero probármelo</span>`;
    enlaceAgenda(a, `Quiero probarme ${p.codigo} (${p.nombre})`);
    li.append(a);
    return li;
  }));
  vacio.hidden = lista.length > 0;
  resultado.textContent = lista.length ? `${lista.length} ${lista.length === 1 ? "prenda" : "prendas"} en ${NOMBRE[area]}` : "";
  if (guardar) history.replaceState(null, "", area === "todas" ? "#catalogo" : `#catalogo?area=${area}`);
}

filtros.forEach((b) => b.addEventListener("click", () => mostrar(b.dataset.area)));
document.querySelectorAll("[data-ir-area]").forEach((a) => a.addEventListener("click", () => mostrar(a.dataset.irArea)));

const inicial = new URLSearchParams(location.hash.split("?")[1] || "").get("area");
mostrar(NOMBRE[inicial] ? inicial : "todas", false);
