// Sastrería Taya — Propuesta 10: departamentos (primer nivel) y tipos de prenda (filtros dentro de cada uno).
const RESERVA = "https://cal.com/sastreria-taya/pruebadevestuario?attendeePhoneNumber=%2B598";

const DEPTOS = {
  mujer: { titulo: "Vestidos de fiesta para alquilar", bajada: "Largos, cortos y monos para casamientos, quinces y graduaciones. Te los probás en el local con asesoramiento.", foto: "VM-02", alt: "Vestido largo verde esmeralda de lentejuelas", figura: "mujer" },
  hombre: { titulo: "Trajes y sacos para alquilar", bajada: "Para casamientos, graduaciones y fiestas de fin de año, con los ajustes que necesites.", foto: "VH-01", alt: "Saco de traje bordó con camisa blanca", figura: "hombre" },
  nina: { titulo: "Ropa de fiesta para niñas", bajada: "Vestidos para casamientos, comuniones y fiestas. Están en el local: vení a probártelos.", foto: null, figura: "nina" },
  nino: { titulo: "Ropa de fiesta para niños", bajada: "Trajes y chalecos para casamientos y ceremonias. Están en el local: vení a probártelos.", foto: null, figura: "nino" },
};
// cada prenda: departamento y tipo (el tipo es el filtro de segundo nivel)
const PRENDAS = [
  { codigo: "VM-02", nombre: "Esmeralda de lentejuelas", depto: "mujer", tipo: "Vestido largo", alt: "Vestido largo verde esmeralda de lentejuelas con tajo" },
  { codigo: "VM-01", nombre: "Negro de encaje", depto: "mujer", tipo: "Vestido largo", alt: "Vestido largo negro de encaje con tirantes" },
  { codigo: "VM-04", nombre: "Negro drapeado", depto: "mujer", tipo: "Vestido largo", alt: "Vestido largo negro de escote drapeado" },
  { codigo: "VM-03", nombre: "Negro con brillo", depto: "mujer", tipo: "Vestido largo", alt: "Vestido largo negro con brillo y tirantes finos" },
  { codigo: "VM-05", nombre: "Negro halter", depto: "mujer", tipo: "Vestido largo", alt: "Vestido largo negro con cuello halter" },
  { codigo: "VH-01", nombre: "Saco bordó", depto: "hombre", tipo: "Saco", alt: "Saco de traje bordó con camisa blanca" },
  { codigo: "VH-02", nombre: "Saco azul", depto: "hombre", tipo: "Saco", alt: "Saco de traje azul con camisa blanca" },
];

const estado = { depto: "mujer", tipo: "Todo" };
const $ = (id) => document.getElementById(id);
const deptosBtns = [...document.querySelectorAll(".deptos button")];

function aviso() {
  const s = document.createElement("span");
  s.textContent = " (se abre en una pestaña nueva)";
  s.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
  return s;
}

function pintar() {
  const d = DEPTOS[estado.depto];
  deptosBtns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.depto === estado.depto)));
  $("depto-titulo").textContent = d.titulo;
  $("depto-bajada").textContent = d.bajada;
  const foto = $("depto-foto");
  if (d.foto) { foto.hidden = false; foto.src = `img/catalogo/${d.foto}.webp`; foto.alt = d.alt; } else { foto.hidden = true; }

  const delDepto = PRENDAS.filter((p) => p.depto === estado.depto);
  const tipos = ["Todo", ...new Set(delDepto.map((p) => p.tipo))];
  if (!tipos.includes(estado.tipo)) estado.tipo = "Todo";
  $("tipos").replaceChildren(...(delDepto.length ? tipos : []).map((t) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = t;
    b.setAttribute("aria-pressed", String(t === estado.tipo));
    b.addEventListener("click", () => { estado.tipo = t; pintar(); });
    return b;
  }));

  const lista = estado.tipo === "Todo" ? delDepto : delDepto.filter((p) => p.tipo === estado.tipo);
  $("grilla").replaceChildren(...lista.map((p) => {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.className = "prenda";
    a.style.position = "relative";
    a.href = `${RESERVA}&notes=${encodeURIComponent(`Quiero probarme ${p.codigo} (${p.nombre})`)}`;
    a.target = "_blank";
    a.rel = "noopener";
    a.innerHTML = `<span class="prenda__foto"><img src="img/catalogo/${p.codigo}.webp" width="720" height="964" alt="${p.alt}" loading="lazy"></span>
      <span class="prenda__nombre">${p.nombre}</span><span class="prenda__tipo">${p.tipo} · ${p.codigo}</span><span class="prenda__accion">Reservar para probármelo</span>`;
    a.append(aviso());
    li.append(a);
    return li;
  }));
  $("cuenta").textContent = lista.length ? `${lista.length} ${lista.length === 1 ? "prenda" : "prendas"}` : "";
  $("vacio").hidden = lista.length > 0;
  $("vacio-figura").src = `img/ilustraciones/${d.figura}.svg`;
}

deptosBtns.forEach((b) => b.addEventListener("click", () => { estado.depto = b.dataset.depto; estado.tipo = "Todo"; pintar(); }));
pintar();
