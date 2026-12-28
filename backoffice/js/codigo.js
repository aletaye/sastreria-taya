/* Sastrería Taya — back-office: utilidades compartidas.
   Las reglas del código de prenda y el cálculo de avisos son IGUALES a los de supabase/001_esquema.sql:
   si se cambia uno, hay que cambiar el otro. */
(function () {
  "use strict";

  // ── Código de prenda: 7 cifras, el número impreso en la grifa (08/12/2026) ──
  // La primera cifra dice el área: 1 mujer, 2 hombre, 3 niñas, 4 niños, 5 accesorios.
  // Las grifas vienen impresas en bolsas (una por área) con números que no se repiten: no son correlativos
  // y no tienen dígito de control. La única regla es que el código no exista ya en el catálogo.
  const AREAS = { 1: "mujer", 2: "hombre", 3: "nina", 4: "nino", 5: "accesorio" };
  const NOMBRE_AREA = { mujer: "Mujer", hombre: "Hombre", nina: "Niña", nino: "Niño", accesorio: "Accesorio" };
  const areaDeCodigo = (codigo) => AREAS[String(codigo).charAt(0)] || null;
  // Devuelve { ok, codigo, problema } para lo que se escribió en el teclado.
  function revisarCodigo(texto) {
    const codigo = String(texto).replace(/\D/g, "");
    if (codigo.length === 0) return { ok: false, codigo, problema: "vacio" };
    if (codigo.length < 7) return { ok: false, codigo, problema: "corto" };
    if (codigo.length > 7) return { ok: false, codigo, problema: "largo" };
    if (!areaDeCodigo(codigo)) return { ok: false, codigo, problema: "area" };
    return { ok: true, codigo, problema: null };
  }
  // Mensaje para cada problema (iguales en todas las pantallas).
  function problemaCodigo(r) {
    return {
      vacio: "Escribí el código de 7 números.",
      corto: "Faltan números: escribiste " + r.codigo.length + " y el código tiene 7.",
      largo: "Sobran números: el código tiene 7.",
      area: "El código empieza con 1, 2, 3, 4 o 5 (el área). Revisá el primer número.",
    }[r.problema];
  }

  // 1000017 → "1 000 017" (más fácil de leer y de dictar)
  function verCodigo(codigo) {
    const c = String(codigo).replace(/\D/g, "");
    return [c.slice(0, 1), c.slice(1, 4), c.slice(4, 7)].filter(Boolean).join(" ");
  }

  // ── Fechas (hora local del navegador = Uruguay) ──
  // Días abiertos y cerrados: desde el 28/12/2026 (supabase/013) salen de la pantalla "Configuración".
  // base.js los lee de la base en cada recarga (configurarAgenda) y los guarda en el navegador, para que al abrir
  // la página ya se sepa qué día mostrar antes de que llegue la base. Lo de acá abajo es solo la primera vez.
  const agenda = { abiertos: [1, 2, 3, 4, 5, 6], cerrados: ["2026-12-25", "2027-01-01"] };
  const CLAVE_AGENDA = "taya-agenda";
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE_AGENDA));
    if (g && Array.isArray(g.abiertos) && g.abiertos.length && Array.isArray(g.cerrados)) Object.assign(agenda, g);
  } catch (e) { /* sin almacenamiento: quedan los de arriba */ }
  function configurarAgenda(abiertos, cerrados) {
    if (!abiertos.length) return; // sin ningún día abierto, siguienteDiaAbierto no terminaría nunca
    agenda.abiertos = abiertos;
    agenda.cerrados = cerrados;
    try { localStorage.setItem(CLAVE_AGENDA, JSON.stringify(agenda)); } catch (e) { /* nada */ }
  }
  const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const sumarDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const estaAbierto = (d) => agenda.abiertos.includes(d.getDay()) && !agenda.cerrados.includes(iso(d));
  function siguienteDiaAbierto(d) {
    let x = sumarDias(d, 1);
    for (let i = 0; i < 400 && !estaAbierto(x); i++) x = sumarDias(x, 1);
    return x;
  }
  const diaLargo = new Intl.DateTimeFormat("es-UY", { weekday: "long", day: "numeric", month: "long" });
  const diaCorto = new Intl.DateTimeFormat("es-UY", { weekday: "long", day: "numeric" });
  const mismaFecha = (a, b) => iso(a) === iso(b);
  // "hoy", "mañana lunes 7", "el martes 8"
  function cuando(d, hoy) {
    if (mismaFecha(d, hoy)) return "hoy";
    if (mismaFecha(d, sumarDias(hoy, 1))) return "mañana " + diaCorto.format(d);
    return "el " + diaCorto.format(d);
  }
  function diasEntre(a, b) { return Math.round((new Date(iso(b)) - new Date(iso(a))) / 86400000); }

  // ── Formatos ──
  const pesos = new Intl.NumberFormat("es-UY", { style: "currency", currency: "UYU", maximumFractionDigits: 0 });
  // El celular se guarda como 099000101 (10/12/2026) y se muestra 099 000 101.
  function celularLocal(cel) {
    const local = cel.startsWith("+598") ? "0" + cel.slice(4) : cel; // por si quedó alguno en el formato anterior
    return local.length === 9 ? local.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3") : local;
  }
  // WhatsApp necesita el código del país: 099000101 → 59899000101 (solo para armar el enlace).
  const celularWhatsApp = (cel) => "598" + String(cel).replace(/\D/g, "").replace(/^(598)?0?/, "");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const minuscula = (s) => s.charAt(0).toLowerCase() + s.slice(1);
  // ["Smoking negro", "Moño negro"] → "smoking negro y moño negro"
  function listaPrendas(nombres) {
    const n = nombres.map(minuscula);
    return n.length < 2 ? n.join("") : n.slice(0, -1).join(", ") + " y " + n[n.length - 1];
  }
  function rellenar(plantilla, valores) {
    return plantilla.replace(/\{(\w+)\}/g, (m, k) => (k in valores ? valores[k] : m));
  }

  window.Taya = {
    AREAS, NOMBRE_AREA, areaDeCodigo, revisarCodigo, problemaCodigo, verCodigo,
    iso, sumarDias, estaAbierto, siguienteDiaAbierto, configurarAgenda, diaLargo, diaCorto, mismaFecha, cuando, diasEntre,
    pesos, celularLocal, celularWhatsApp, esc, listaPrendas, rellenar,
  };
})();
