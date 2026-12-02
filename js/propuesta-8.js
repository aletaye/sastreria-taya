// Sastrería Taya — Propuesta 8: puertas por persona que abren una hoja con sus prendas.
const RESERVA = "https://cal.com/sastreria-taya/pruebadevestuario?attendeePhoneNumber=%2B598";

const AREAS = {
  mujer: { titulo: "Mujer", prendas: [
    ["VM-02", "Esmeralda de lentejuelas", "img/catalogo/VM-02.webp", "Vestido largo verde esmeralda de lentejuelas con tajo"],
    ["VM-01", "Negro de encaje", "img/catalogo/VM-01.webp", "Vestido largo negro de encaje con tirantes"],
    ["VM-04", "Negro drapeado", "img/catalogo/VM-04.webp", "Vestido largo negro de escote drapeado"],
    ["VM-03", "Negro con brillo", "img/catalogo/VM-03.webp", "Vestido largo negro con brillo y tirantes finos"],
    ["VM-05", "Negro halter", "img/catalogo/VM-05.webp", "Vestido largo negro con cuello halter"],
  ] },
  hombre: { titulo: "Hombre", prendas: [
    ["VH-01", "Saco bordó", "img/catalogo/VH-01.webp", "Saco de traje bordó con camisa blanca"],
    ["VH-02", "Saco azul", "img/catalogo/VH-02.webp", "Saco de traje azul con camisa blanca"],
  ] },
  nina: { titulo: "Niña", prendas: [] },
  nino: { titulo: "Niño", prendas: [] },
};

// la entrada del afiche: una vez, al cargar (el CSS la omite si la persona pidió menos movimiento)
document.documentElement.classList.add("js");
requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add("entro")));
setTimeout(() => document.documentElement.classList.add("entro"), 300); // por si la pestaña abrió en segundo plano

const aviso = () => {
  const s = document.createElement("span");
  s.textContent = " (se abre en una pestaña nueva)";
  s.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
  return s;
};
const aLaAgenda = (a, nota) => {
  a.href = nota ? `${RESERVA}&notes=${encodeURIComponent(nota)}` : RESERVA;
  a.target = "_blank";
  a.rel = "noopener";
  if (!a.dataset.avisado) { a.append(aviso()); a.dataset.avisado = "1"; }
};
document.querySelectorAll("[data-reserva]").forEach((a) => aLaAgenda(a));

// la hoja
const hoja = document.getElementById("hoja");
const titulo = document.getElementById("hoja-titulo");
const lista = document.getElementById("hoja-lista");
const vacio = document.getElementById("hoja-vacio");
const reservar = document.getElementById("hoja-reservar");

document.querySelectorAll("[data-area]").forEach((puerta) => {
  puerta.addEventListener("click", () => {
    const area = AREAS[puerta.dataset.area];
    titulo.textContent = area.titulo;
    lista.replaceChildren(...area.prendas.map(([codigo, nombre, foto, alt]) => {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.innerHTML = `<img src="${foto}" width="720" height="964" alt="${alt}" loading="lazy"><strong>${nombre}</strong><span>Quiero probármelo</span>`;
      aLaAgenda(a, `Quiero probarme ${codigo} (${nombre})`);
      li.append(a);
      return li;
    }));
    vacio.hidden = area.prendas.length > 0;
    aLaAgenda(reservar, `Para: ${area.titulo.toLowerCase()}`);
    hoja.showModal();
  });
});
hoja.querySelector("[data-cerrar]").addEventListener("click", () => hoja.close());
// tocar el fondo oscuro también cierra
hoja.addEventListener("click", (e) => {
  if (e.target !== hoja) return;
  const r = hoja.getBoundingClientRect();
  const afuera = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  if (afuera) hoja.close();
});
