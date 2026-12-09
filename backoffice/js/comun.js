/* Sastrería Taya — back-office: lo que comparten las pantallas (Hoy, Inventario).
   Mientras no esté Supabase, los datos de prueba viven en este navegador (localStorage), una copia por día:
   así las fechas de prueba siempre quedan alrededor del día que se muestra.
   Cuando conectemos Supabase, este archivo pasa a leer y escribir en la base. */
(function () {
  "use strict";
  const T = window.Taya;
  const $ = (id) => document.getElementById(id);

  // ── El día que se muestra: hoy, o el próximo día abierto si hoy el local cierra ──
  const ahora = new Date();
  let DIA = new Date(ahora); DIA.setHours(0, 0, 0, 0);
  let notaCerrado = "";
  if (!T.estaAbierto(DIA)) {
    const cerrado = DIA;
    DIA = T.siguienteDiaAbierto(DIA);
    notaCerrado = "Hoy " + T.diaCorto.format(cerrado) + " el local está cerrado. Te mostramos el " + T.diaCorto.format(DIA) + ".";
  }
  const HOY = T.iso(DIA);
  const fecha = (s) => new Date(s + "T00:00:00");
  const DIAS_TINTORERIA = 2;

  // ── Datos (try/catch: puede no haber almacenamiento, por ejemplo en una ventana privada) ──
  const CLAVE = "taya-prueba:v5:" + HOY;
  let datos = null;
  try { datos = JSON.parse(localStorage.getItem(CLAVE)); } catch (e) { /* sin almacenamiento */ }
  if (!datos || datos.version !== 5) datos = window.crearDatosDePrueba(DIA);
  const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(datos)); } catch (e) { /* nada */ } };
  function reiniciar() {
    try { localStorage.removeItem(CLAVE); } catch (e) { /* nada */ }
    location.reload();
  }

  const clienta = (id) => datos.clientas.find((c) => c.id === id);
  const prenda = (id) => datos.prendas.find((p) => p.id === id);
  const prendaPorCodigo = (codigo) => datos.prendas.find((p) => p.codigo === codigo);
  const nombreCompleto = (c) => c.nombre + (c.apellido ? " " + c.apellido : "");
  const ACTIVOS = ["reservado", "listo", "retirado"];
  // Alquileres activos que incluyen la prenda. Un accesorio GENÉRICO (un código para "Collar", "Anillos"…,
  // sin catalogar cada pieza) no se compromete: puede estar en varios alquileres a la vez.
  const compromisos = (p) => p.generico ? [] : datos.alquileres.filter((a) => ACTIVOS.includes(a.estado) && a.items.some((i) => i.prenda === p.id));
  // Igual que en la base: ¿la prenda está comprometida en fechas que se pisan (contando la tintorería)?
  const chocaFechas = (p, retiro, devolucion, exceptoId) => compromisos(p).find((a) => a.id !== exceptoId
    && retiro <= T.iso(T.sumarDias(fecha(a.devolucion), DIAS_TINTORERIA)) && a.retiro <= devolucion);
  // Regalos o cortesías que ya recibió la clienta (para no repetir).
  const regalosDe = (clientaId, exceptoId) => datos.alquileres
    .filter((a) => a.clienta === clientaId && a.id !== exceptoId && a.regalo)
    .map((a) => (a.regaloDetalle || "sin detalle") + " (" + T.diaCorto.format(fecha(a.retiro)) + ")");

  // Cambia el estado de una prenda; los genéricos quedan siempre disponibles (igual que en la base).
  const cambiarEstado = (p, cambios) => { if (!p.generico) Object.assign(p, cambios); };

  // ── Cumpleaños (día y mes, sin año; opcional). Igual que dias_al_cumple y cumple_cerca en la base. ──
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const DIAS_DEL_MES = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const verCumple = (c) => (c && c.cumpleDia ? c.cumpleDia + "/" + c.cumpleMes : "");
  // Días desde la fecha hasta el cumpleaños más cercano (negativo si ya pasó). Un 29/2 sin bisiesto cae el 1/3.
  function diasAlCumple(c, iso) {
    if (!c || !c.cumpleDia) return null;
    const f = fecha(iso);
    let mejor = null;
    for (const y of [f.getFullYear() - 1, f.getFullYear(), f.getFullYear() + 1]) {
      const b = new Date(y, c.cumpleMes - 1, 1);
      b.setDate(c.cumpleDia);
      const d = T.diasEntre(f, b);
      if (mejor === null || Math.abs(d) < Math.abs(mejor)) mejor = d;
    }
    return mejor;
  }
  // Aviso para la prueba: cumple en los próximos 30 días o cumplió en la última semana.
  function avisoCumple(c, iso) {
    const d = diasAlCumple(c, iso);
    if (d === null || d < -7 || d > 30) return "";
    if (d === 0) return "¡Cumple hoy!";
    if (d === 1) return "Cumple mañana";
    if (d > 0) return "Cumple el " + verCumple(c) + " (en " + d + " días)";
    return "Cumplió el " + verCumple(c);
  }
  // Las dos listas (día y mes) de un formulario, con el valor guardado marcado.
  function llenarCumple(idDia, idMes, c) {
    const opcion = (v, texto, sel) => `<option value="${v}"${sel ? " selected" : ""}>${texto}</option>`;
    document.getElementById(idDia).innerHTML = opcion("", "Día", !c || !c.cumpleDia)
      + Array.from({ length: 31 }, (_, i) => opcion(i + 1, i + 1, c && c.cumpleDia === i + 1)).join("");
    document.getElementById(idMes).innerHTML = opcion("", "Mes", !c || !c.cumpleMes)
      + MESES.map((m, i) => opcion(i + 1, m, c && c.cumpleMes === i + 1)).join("");
  }
  // Lee el cumpleaños del formulario: { dia, mes } (los dos null si no se completó) o { error }.
  function leerCumple(idDia, idMes) {
    const dia = Number(document.getElementById(idDia).value) || null;
    const mes = Number(document.getElementById(idMes).value) || null;
    if (!dia && !mes) return { dia: null, mes: null };
    if (!dia || !mes) return { error: "Para el cumpleaños completá el día y el mes (o dejá los dos vacíos).", foco: dia ? idMes : idDia };
    if (dia > DIAS_DEL_MES[mes - 1]) return { error: MESES[mes - 1].charAt(0).toUpperCase() + MESES[mes - 1].slice(1) + " no tiene " + dia + " días.", foco: idDia };
    return { dia, mes };
  }

  const NOMBRE_ESTADO = { disponible: "Disponible", en_trastienda: "En trastienda", alquilada: "Alquilada", tintoreria: "En tintorería", arreglo: "En reparación", baja: "De baja" };

  // ── Pantalla ──
  let temporizador = 0;
  function avisar(texto) {
    const f = $("flotante");
    f.textContent = texto;
    f.classList.add("visible");
    clearTimeout(temporizador);
    temporizador = setTimeout(() => f.classList.remove("visible"), 3500);
  }
  const textoSinFoto = (clase) => (clase === "mini" ? "Sin foto" : "Foto pendiente");
  const fotoHtml = (p, clase) => p.foto
    ? `<img class="${clase}" src="${T.esc(p.foto)}" alt="" loading="lazy" data-foto>`
    : `<span class="${clase} foto--falta">${textoSinFoto(clase)}</span>`;
  // Si una foto no carga (por ejemplo, una sacada en otra sesión), se muestra el aviso en su lugar.
  document.addEventListener("error", (e) => {
    const img = e.target;
    if (img.tagName === "IMG" && "foto" in img.dataset) {
      const s = document.createElement("span");
      s.className = img.className + " foto--falta";
      s.textContent = textoSinFoto(img.classList.contains("mini") ? "mini" : "");
      img.replaceWith(s);
    }
  }, true);
  // Los campos de código se escriben solos con el formato 1 000 017.
  document.addEventListener("input", (e) => {
    if (!e.target.classList.contains("campo-codigo")) return;
    e.target.value = T.verCodigo(e.target.value.replace(/\D/g, "").slice(0, 7));
  });
  // Cualquier botón con data-cerrar cierra su hoja.
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-cerrar]")) e.target.closest("dialog").close();
  });

  window.TayaDatos = {
    ahora, DIA, HOY, notaCerrado, esHoyReal: T.mismaFecha(DIA, ahora), PROXIMO: T.siguienteDiaAbierto(DIA), DIAS_TINTORERIA,
    datos, guardar, reiniciar, fecha, clienta, prenda, prendaPorCodigo, nombreCompleto, compromisos, chocaFechas, regalosDe, cambiarEstado,
    NOMBRE_ESTADO, avisar, fotoHtml, verCumple, avisoCumple, llenarCumple, leerCumple,
  };
})();
