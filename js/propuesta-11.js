// Sastrería Taya — Propuesta 11: la ocasión es la entrada; la persona filtra adentro; la reserva lleva las dos.
const RESERVA = "https://cal.com/sastreria-taya/pruebadevestuario?attendeePhoneNumber=%2B598";

// Todas las prendas sirven para cualquier ocasión: la ocasión no esconde prendas, ordena la conversación de la prueba.
const PRENDAS = [
  { codigo: "VM-02", nombre: "Esmeralda de lentejuelas", persona: "mujer", alt: "Vestido largo verde esmeralda de lentejuelas con tajo" },
  { codigo: "VH-02", nombre: "Saco azul", persona: "hombre", alt: "Saco de traje azul con camisa blanca" },
  { codigo: "VM-01", nombre: "Negro de encaje", persona: "mujer", alt: "Vestido largo negro de encaje con tirantes" },
  { codigo: "VH-01", nombre: "Saco bordó", persona: "hombre", alt: "Saco de traje bordó con camisa blanca" },
  { codigo: "VM-04", nombre: "Negro drapeado", persona: "mujer", alt: "Vestido largo negro de escote drapeado" },
  { codigo: "VM-03", nombre: "Negro con brillo", persona: "mujer", alt: "Vestido largo negro con brillo y tirantes finos" },
  { codigo: "VM-05", nombre: "Negro halter", persona: "mujer", alt: "Vestido largo negro con cuello halter" },
];
const PARA = { "Casamiento": "tu casamiento", "Quince": "tus quince", "Graduación": "tu graduación", "Fiesta de fin de año": "tu fiesta de fin de año", "Comunión o ceremonia": "tu ceremonia" };
const DE = { "Casamiento": "el casamiento", "Quince": "los quince", "Graduación": "la graduación", "Fiesta de fin de año": "la fiesta de fin de año", "Comunión o ceremonia": "la ceremonia" };
const NOMBRE = { mujer: "mujer", hombre: "hombre", nina: "niña", nino: "niño" };

const estado = { ocasion: "Casamiento", persona: "todas" };
const lista = document.getElementById("lista");
const vacio = document.getElementById("vacio");
const reservar = document.getElementById("reservar-ocasion");
const titulo = document.getElementById("sug-titulo");

// la única entrada de la página
document.documentElement.classList.add("js");
requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add("entro")));
setTimeout(() => document.documentElement.classList.add("entro"), 300);

const aviso = () => {
  const s = document.createElement("span");
  s.textContent = " (se abre en una pestaña nueva)";
  s.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
  return s;
};
const nota = (extra) => [`Ocasión: ${estado.ocasion}`, estado.persona !== "todas" ? `Para: ${NOMBRE[estado.persona]}` : "", extra].filter(Boolean).join(". ");

function pintar() {
  document.querySelectorAll("[data-ocasion]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.ocasion === estado.ocasion)));
  document.querySelectorAll("[data-persona]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.persona === estado.persona)));
  titulo.textContent = `Para ${PARA[estado.ocasion]}`;
  const elegidas = estado.persona === "todas" ? PRENDAS : PRENDAS.filter((p) => p.persona === estado.persona);
  lista.replaceChildren(...elegidas.map((p) => {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.className = "sugerencia";
    a.style.position = "relative";
    a.href = `${RESERVA}&notes=${encodeURIComponent(nota(`Quiero probarme ${p.codigo} (${p.nombre})`))}`;
    a.target = "_blank";
    a.rel = "noopener";
    a.innerHTML = `<span class="sugerencia__foto"><img src="img/catalogo/${p.codigo}.webp" width="720" height="964" alt="${p.alt}" loading="lazy"></span><strong>${p.nombre}</strong><span>Quiero probármelo</span>`;
    a.append(aviso());
    li.append(a);
    return li;
  }));
  vacio.hidden = elegidas.length > 0;
  reservar.href = `${RESERVA}&notes=${encodeURIComponent(nota(""))}`;
  reservar.firstChild.textContent = `Reservá tu prueba para ${DE[estado.ocasion]}`;
}

document.querySelectorAll("[data-ocasion]").forEach((b) => b.addEventListener("click", () => {
  estado.ocasion = b.dataset.ocasion;
  pintar();
  document.querySelector(".sugerencias").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
}));
document.querySelectorAll("[data-persona]").forEach((b) => b.addEventListener("click", () => { estado.persona = b.dataset.persona; pintar(); }));
reservar.style.position = "relative";
reservar.append(aviso());
pintar();
