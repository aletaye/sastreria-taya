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
  const CLAVE = "taya-prueba:v7:" + HOY;
  let datos = null;
  try { datos = JSON.parse(localStorage.getItem(CLAVE)); } catch (e) { /* sin almacenamiento */ }
  if (!datos || datos.version !== 7) datos = window.crearDatosDePrueba(DIA);
  // Devuelve false si no se pudo guardar (por ejemplo, el navegador se quedó sin lugar por las fotos).
  const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(datos)); return true; } catch (e) { return false; } };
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
  // Igual que en la base: ¿la prenda está comprometida en fechas que se pisan? Cada alquiler bloquea del retiro
  // a la devolución más los días de tintorería, el que ya estaba Y el nuevo (corregido el 09/12/2026, 003_revision.sql:
  // antes no se contaba la tintorería del nuevo, y un alquiler que devolvía el 19 pasaba aunque otro retirara el 20).
  const masTintoreria = (iso) => T.iso(T.sumarDias(fecha(iso), DIAS_TINTORERIA));
  const chocaFechas = (p, retiro, devolucion, exceptoId) => compromisos(p).find((a) => a.id !== exceptoId
    && retiro <= masTintoreria(a.devolucion) && a.retiro <= masTintoreria(devolucion));
  // Regalos o cortesías que ya recibió la clienta (para no repetir).
  const regalosDe = (clientaId, exceptoId) => datos.alquileres
    .filter((a) => a.clienta === clientaId && a.id !== exceptoId && a.regalo)
    .map((a) => (a.regaloDetalle || "sin detalle") + " (" + T.diaCorto.format(fecha(a.retiro)) + ")");

  // Tintorería (10/12/2026): la prenda vuelve solo cuando alguien toca "Volvió". Si pasó el día, está atrasada.
  const tintoreriaAtrasada = (p) => p.estado === "tintoreria" && !!p.disponibleDesde && p.disponibleDesde < HOY;
  const textoTintoreria = (p) => !p.disponibleDesde ? "En tintorería"
    : tintoreriaAtrasada(p) ? "Debió haber vuelto el " + T.diaCorto.format(fecha(p.disponibleDesde))
    : "Vuelve " + T.cuando(fecha(p.disponibleDesde), DIA);
  // ¿Está apartada para un alquiler que todavía no se entregó? (igual que prenda_apartada en la base)
  const apartadaPara = (p, exceptoId) => compromisos(p).find((a) => a.id !== exceptoId && ["reservado", "listo"].includes(a.estado));
  // Prendas del alquiler que todavía no están en el local: en tintorería o con otra clienta (prendas_en_el_local).
  const fueraDelLocal = (a) => a.items.map((i) => prenda(i.prenda)).filter((p) => !p.generico && ["tintoreria", "alquilada"].includes(p.estado));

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
  // ── Foto de la prenda: "Sacar foto" abre la cámara del celular; "Elegir archivo", la galería o una carpeta.
  // Nunca es obligatoria. Pensada para el catálogo de la web (carrusel): vertical 3:4 y al menos 1200 × 1600 px
  // (ver docs/back-office.md, "Fotos para el catálogo"). Con Supabase se subirán dos tamaños a Storage:
  // catálogo (1200 × 1600) y miniatura (450 × 600). En el prototipo solo se guarda la miniatura en este navegador,
  // porque el almacenamiento del navegador es chico; la calidad se controla con la foto original.
  const FOTO_MIN = { ancho: 1200, alto: 1600 };
  // Aviso si la foto original no sirve bien para el carrusel ("" si está bien).
  function revisarFoto(ancho, alto) {
    if (ancho > alto) return "Está horizontal: para el catálogo conviene vertical, con la prenda entera.";
    if (ancho < FOTO_MIN.ancho || alto < FOTO_MIN.alto) return "Es chica (" + ancho + " × " + alto + " px): en el catálogo de la web puede verse borrosa. Conviene sacarla con la cámara.";
    return "";
  }
  const botonesFoto = (texto) => texto
    ? `<label class="boton boton--texto boton--chico foto-boton">${texto}<input type="file" accept="image/*" class="sr"></label>`
    : `<label class="boton boton--borde boton--chico foto-boton foto-boton--camara">Sacar foto<input type="file" accept="image/*" capture="environment" class="sr"></label>`
      + `<label class="boton boton--borde boton--chico foto-boton">Elegir archivo<input type="file" accept="image/*" class="sr"></label>`;
  function leerFoto(archivo) {
    return new Promise((resolver, fallar) => {
      if (!archivo || !archivo.type.startsWith("image/")) return fallar(new Error("no es imagen"));
      const img = new Image();
      const url = URL.createObjectURL(archivo);
      img.onload = () => {
        const escala = Math.min(1, 600 / Math.max(img.naturalWidth, img.naturalHeight)); // miniatura del prototipo
        const lienzo = document.createElement("canvas");
        lienzo.width = Math.round(img.naturalWidth * escala);
        lienzo.height = Math.round(img.naturalHeight * escala);
        lienzo.getContext("2d").drawImage(img, 0, 0, lienzo.width, lienzo.height);
        URL.revokeObjectURL(url);
        resolver({ foto: lienzo.toDataURL("image/jpeg", 0.78), aviso: revisarFoto(img.naturalWidth, img.naturalHeight) });
      };
      img.onerror = () => { URL.revokeObjectURL(url); fallar(new Error("no se pudo leer")); };
      img.src = url;
    });
  }
  // Selector de foto de un formulario (<div data-foto-elegir>): vista previa, los dos botones y "Quitar".
  const fotos = new WeakMap();
  function pintarSelectorFoto(el) {
    const f = fotos.get(el);
    el.innerHTML = (f ? `<img class="foto-elegir__vista" src="${f.foto}" alt="Foto elegida">` : "")
      + `<div class="foto-elegir__botones">${f ? botonesFoto("Cambiar foto") + '<button type="button" class="boton boton--texto boton--chico" data-quitar-foto>Quitar</button>' : botonesFoto()}</div>`
      + (f && f.aviso ? `<p class="foto-elegir__aviso" role="status">${f.aviso}</p>`
        : f ? "" : '<p class="ayuda ayuda--chica foto-elegir__consejo">Vertical, con la prenda entera y fondo liso: así se verá bien en el catálogo de la web.</p>');
  }
  const fotoDe = (el) => (fotos.get(el) || {}).foto || null;
  const limpiarFoto = (el) => { fotos.delete(el); pintarSelectorFoto(el); };
  document.querySelectorAll("[data-foto-elegir]").forEach(pintarSelectorFoto);
  document.addEventListener("change", (e) => {
    const el = e.target.closest("[data-foto-elegir]");
    if (!el || e.target.type !== "file") return;
    leerFoto(e.target.files[0])
      .then((f) => { fotos.set(el, f); pintarSelectorFoto(el); el.querySelector("[data-quitar-foto]").focus(); })
      .catch(() => avisar("No se pudo leer esa foto. Probá con otra."));
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-quitar-foto]");
    if (b) { const el = b.closest("[data-foto-elegir]"); limpiarFoto(el); el.querySelector("input").focus(); }
  });
  // Agregar o cambiar la foto de una prenda ya dada de alta (<div data-foto-prenda="id"> con botonesFoto dentro).
  function fotoDePrendaEn(contenedor, alTerminar) {
    contenedor.addEventListener("change", (e) => {
      const caja = e.target.closest("[data-foto-prenda]");
      if (!caja || e.target.type !== "file") return;
      const p = prenda(caja.dataset.fotoPrenda);
      leerFoto(e.target.files[0]).then((f) => {
        const antes = p.foto;
        p.foto = f.foto;
        if (!guardar()) { p.foto = antes; return avisar("No hay más lugar en este navegador para fotos de prueba. Tocá \"Empezar de nuevo\"."); }
        alTerminar(p);
        avisar("Foto guardada: " + T.verCodigo(p.codigo) + " · " + p.nombre + "." + (f.aviso ? " " + f.aviso : ""));
      }).catch(() => avisar("No se pudo leer esa foto. Probá con otra."));
    });
  }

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
    tintoreriaAtrasada, textoTintoreria, apartadaPara, fueraDelLocal, NOMBRE_ESTADO, avisar, fotoHtml, botonesFoto, fotoDe, revisarFoto, limpiarFoto, fotoDePrendaEn, verCumple, avisoCumple, llenarCumple, leerCumple,
  };
})();
