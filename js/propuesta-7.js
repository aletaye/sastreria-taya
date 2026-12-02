// Sastrería Taya — Propuesta 7: embudo de tres pasos (fiesta, persona, prendas) que arma la reserva.
const RESERVA = "https://cal.com/sastreria-taya/pruebadevestuario?attendeePhoneNumber=%2B598";

// Catálogo: una sola lista; cada prenda dice para quién es. Sumar una prenda = sumar una línea.
const PRENDAS = [
  { codigo: "VM-02", nombre: "Esmeralda de lentejuelas", persona: "mujer", foto: "img/catalogo/VM-02.webp", alt: "Vestido largo verde esmeralda de lentejuelas con tajo" },
  { codigo: "VH-01", nombre: "Saco bordó", persona: "hombre", foto: "img/catalogo/VH-01.webp", alt: "Saco de traje bordó con camisa blanca" },
  { codigo: "VM-01", nombre: "Negro de encaje", persona: "mujer", foto: "img/catalogo/VM-01.webp", alt: "Vestido largo negro de encaje con tirantes" },
  { codigo: "VM-04", nombre: "Negro drapeado", persona: "mujer", foto: "img/catalogo/VM-04.webp", alt: "Vestido largo negro de escote drapeado" },
  { codigo: "VH-02", nombre: "Saco azul", persona: "hombre", foto: "img/catalogo/VH-02.webp", alt: "Saco de traje azul con camisa blanca" },
  { codigo: "VM-03", nombre: "Negro con brillo", persona: "mujer", foto: "img/catalogo/VM-03.webp", alt: "Vestido largo negro con brillo y tirantes finos" },
  { codigo: "VM-05", nombre: "Negro halter", persona: "mujer", foto: "img/catalogo/VM-05.webp", alt: "Vestido largo negro con cuello halter" },
];
const NOMBRE_PERSONA = { todas: "", mujer: "mujer", hombre: "hombre", nina: "niña", nino: "niño" };

const estado = { fiesta: "", persona: "todas", elegidas: new Set() };
const grilla = document.getElementById("grilla");
const vacio = document.getElementById("vacio");
const resumen = document.getElementById("resumen");
const reservar = document.getElementById("reservar");

// cantidades en los filtros, para que "Niña 0" avise antes de tocar
document.querySelectorAll("[data-cuenta]").forEach((s) => {
  const p = s.dataset.cuenta;
  s.textContent = p === "todas" ? PRENDAS.length : PRENDAS.filter((x) => x.persona === p).length;
});

function pintar() {
  const lista = estado.persona === "todas" ? PRENDAS : PRENDAS.filter((p) => p.persona === estado.persona);
  grilla.replaceChildren(...lista.map((p) => {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tarjeta";
    b.setAttribute("aria-pressed", String(estado.elegidas.has(p.codigo)));
    b.innerHTML = `<img src="${p.foto}" width="720" height="964" alt="${p.alt}" loading="lazy">
      <span class="tarjeta__nombre">${p.nombre}</span>
      <span class="tarjeta__estado">${estado.elegidas.has(p.codigo) ? "En tu prueba" : "Sumar a mi prueba"}</span>`;
    b.addEventListener("click", () => {
      estado.elegidas.has(p.codigo) ? estado.elegidas.delete(p.codigo) : estado.elegidas.add(p.codigo);
      pintar();
    });
    li.append(b);
    return li;
  }));
  vacio.hidden = lista.length > 0;
  actualizarReserva();
}

function actualizarReserva() {
  const n = estado.elegidas.size;
  resumen.textContent = n === 0 ? "Tocá una prenda para sumarla a tu prueba."
    : n === 1 ? "1 prenda en tu prueba." : `${n} prendas en tu prueba.`;
  const partes = [];
  if (estado.fiesta) partes.push(`Fiesta: ${estado.fiesta}`);
  if (estado.persona !== "todas") partes.push(`Para: ${NOMBRE_PERSONA[estado.persona]}`);
  if (n) partes.push(`Quiero probarme: ${[...estado.elegidas].map((c) => `${c} (${PRENDAS.find((p) => p.codigo === c).nombre})`).join(", ")}`);
  reservar.href = partes.length ? `${RESERVA}&notes=${encodeURIComponent(partes.join(". "))}` : RESERVA;
}

// chips: botones que se marcan (aria-pressed), uno por grupo; en "fiesta" se puede volver a tocar para quitarla
document.querySelectorAll(".chips").forEach((grupo) => {
  grupo.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const clave = grupo.dataset.grupo;
    const yaElegido = b.getAttribute("aria-pressed") === "true";
    grupo.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", "false"));
    if (clave === "fiesta" && yaElegido) { estado.fiesta = ""; }
    else { b.setAttribute("aria-pressed", "true"); estado[clave] = b.dataset.valor; }
    if (clave === "persona") pintar(); else actualizarReserva();
  });
});

// aviso para lectores de pantalla en el botón de reserva
const aviso = document.createElement("span");
aviso.textContent = " (se abre en una pestaña nueva)";
aviso.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
reservar.append(aviso);

pintar();
