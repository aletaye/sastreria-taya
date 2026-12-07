/* Sastrería Taya — back-office: utilidades compartidas.
   El código de prenda y el cálculo de avisos son IGUALES a los de supabase/001_esquema.sql:
   si se cambia uno, hay que cambiar el otro. */
(function () {
  "use strict";

  // ── Código de prenda: 6 cifras + dígito de control (Luhn) ──
  function digitoControl(base) {
    let suma = 0;
    for (let i = 0; i < base.length; i++) {
      let d = Number(base[base.length - 1 - i]);
      if (i % 2 === 0) { d *= 2; if (d > 9) d -= 9; }
      suma += d;
    }
    return (10 - (suma % 10)) % 10;
  }
  function crearCodigo(numero) {
    const base = String(numero);
    return base + digitoControl(base);
  }
  // Devuelve { ok, codigo, problema } para lo que se escribió en el teclado.
  function revisarCodigo(texto) {
    const codigo = String(texto).replace(/\D/g, "");
    if (codigo.length === 0) return { ok: false, codigo, problema: "vacio" };
    if (codigo.length < 7) return { ok: false, codigo, problema: "corto" };
    if (codigo.length > 7) return { ok: false, codigo, problema: "largo" };
    if (digitoControl(codigo.slice(0, 6)) !== Number(codigo[6])) return { ok: false, codigo, problema: "control" };
    return { ok: true, codigo, problema: null };
  }

  // 1000017 → "1 000 017" (más fácil de leer y de dictar)
  function verCodigo(codigo) {
    const c = String(codigo).replace(/\D/g, "");
    return [c.slice(0, 1), c.slice(1, 4), c.slice(4, 7)].filter(Boolean).join(" ");
  }

  // ── Fechas (hora local del navegador = Uruguay) ──
  const DIAS_ABIERTOS = [1, 2, 3, 4, 5, 6]; // lunes a sábado
  const DIAS_CERRADOS = ["2026-12-25", "2027-01-01"];
  const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const sumarDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const estaAbierto = (d) => DIAS_ABIERTOS.includes(d.getDay()) && !DIAS_CERRADOS.includes(iso(d));
  function siguienteDiaAbierto(d) {
    let x = sumarDias(d, 1);
    while (!estaAbierto(x)) x = sumarDias(x, 1);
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
  // +59899000101 → 099 000 101
  function celularLocal(e164) {
    const local = e164.startsWith("+598") ? "0" + e164.slice(4) : e164;
    return local.length === 9 ? local.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3") : local;
  }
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
    digitoControl, crearCodigo, revisarCodigo, verCodigo,
    iso, sumarDias, estaAbierto, siguienteDiaAbierto, diaLargo, diaCorto, mismaFecha, cuando, diasEntre,
    pesos, celularLocal, esc, listaPrendas, rellenar,
  };
})();
