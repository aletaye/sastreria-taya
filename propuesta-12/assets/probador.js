// Sastrería Taya — Propuesta 12: "Mi probador". Las prendas elegidas se guardan en este celular (localStorage)
// y viajan en la nota de la reserva de Cal.com. Si el navegador no deja guardar, funciona igual mientras la página esté abierta.
(() => {
  const RESERVA = "https://cal.com/sastreria-taya/pruebadevestuario?attendeePhoneNumber=%2B598";
  const PRENDAS = [
    { codigo: "VM-02", nombre: "Esmeralda de lentejuelas", area: "mujer", alt: "Vestido largo verde esmeralda de lentejuelas con tajo" },
    { codigo: "VM-01", nombre: "Negro de encaje", area: "mujer", alt: "Vestido largo negro de encaje con tirantes" },
    { codigo: "VM-04", nombre: "Negro drapeado", area: "mujer", alt: "Vestido largo negro de escote drapeado" },
    { codigo: "VM-03", nombre: "Negro con brillo", area: "mujer", alt: "Vestido largo negro con brillo y tirantes finos" },
    { codigo: "VM-05", nombre: "Negro halter", area: "mujer", alt: "Vestido largo negro con cuello halter" },
    { codigo: "VH-01", nombre: "Saco bordó", area: "hombre", alt: "Saco de traje bordó con camisa blanca" },
    { codigo: "VH-02", nombre: "Saco azul", area: "hombre", alt: "Saco de traje azul con camisa blanca" },
  ];
  const CLAVE = "taya-probador";
  const leer = () => { try { return new Set(JSON.parse(localStorage.getItem(CLAVE) || "[]")); } catch { return new Set(); } };
  const guardar = (s) => { try { localStorage.setItem(CLAVE, JSON.stringify([...s])); } catch { /* sin guardado: sigue en memoria */ } };

  const elegidas = leer();
  let area = "mujer";
  const lista = document.getElementById("prendas");
  const vacio = document.getElementById("vacio");
  const contador = document.getElementById("contador");
  const reservar = document.getElementById("reservar");

  function actualizar() {
    const n = elegidas.size;
    contador.textContent = n === 0 ? "Tu probador está vacío." : n === 1 ? "1 prenda en tu probador." : `${n} prendas en tu probador.`;
    const texto = [...elegidas].map((c) => { const p = PRENDAS.find((x) => x.codigo === c); return p ? `${c} (${p.nombre})` : c; }).join(", ");
    reservar.href = n ? `${RESERVA}&notes=${encodeURIComponent(`Mi probador: ${texto}`)}` : RESERVA;
    reservar.target = "_blank";
    reservar.rel = "noopener";
  }

  function pintar() {
    document.querySelectorAll("[data-area]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.area === area)));
    const delArea = PRENDAS.filter((p) => p.area === area);
    lista.replaceChildren(...delArea.map((p) => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      const marcada = elegidas.has(p.codigo);
      b.setAttribute("aria-pressed", String(marcada));
      b.innerHTML = `<span class="foto"><img src="img/${p.codigo}.webp" width="720" height="964" alt="${p.alt}" loading="lazy"></span><span class="nombre">${p.nombre}</span><span class="estado">${marcada ? "En tu probador" : "Sumar al probador"}</span>`;
      b.addEventListener("click", () => {
        elegidas.has(p.codigo) ? elegidas.delete(p.codigo) : elegidas.add(p.codigo);
        guardar(elegidas);
        pintar();
      });
      li.append(b);
      return li;
    }));
    vacio.hidden = delArea.length > 0;
    document.getElementById("vacio-img").src = `img/${area === "nino" ? "nino" : "nina"}.svg`;
    actualizar();
  }

  document.querySelectorAll("[data-area]").forEach((b) => b.addEventListener("click", () => { area = b.dataset.area; pintar(); }));
  const aviso = document.createElement("span");
  aviso.textContent = " (se abre en una pestaña nueva)";
  aviso.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
  reservar.style.position = "relative";
  reservar.append(aviso);
  pintar();
})();
