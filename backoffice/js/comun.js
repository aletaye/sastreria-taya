/* Sastrería Taya — back-office: lo que comparten las pantallas (Hoy, Inventario).
   Los datos vienen de Supabase (base.js, desde el 11/12/2026). Cada acción llama a una función de la base
   y después se vuelve a leer todo (accion()). Los textos de mensajes editados quedan en este navegador. */
(function () {
  "use strict";
  const T = window.Taya;
  const B = window.TayaBase;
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

  // ── Datos: los de la base (el objeto es siempre el mismo; base.js lo vuelve a llenar en cada lectura) ──
  const datos = B.datos;
  // Textos de mensajes que se editaron antes de mandarlos: quedan en este navegador, uno por día
  // (try/catch: puede no haber almacenamiento, por ejemplo en una ventana privada).
  const CLAVE_TEXTOS = "taya-textos:" + HOY;
  try { datos.textos = JSON.parse(localStorage.getItem(CLAVE_TEXTOS)) || {}; } catch (e) { datos.textos = {}; }
  const guardarTextos = () => { try { localStorage.setItem(CLAVE_TEXTOS, JSON.stringify(datos.textos)); } catch (e) { /* nada */ } };

  // ── Acciones: llaman a la base, vuelven a leer y repintan. Si la base dice que no, se muestra su mensaje. ──
  let ocupado = false;
  const pantalla = { pintar: () => {} };
  // enError (opcional): recibe el mensaje en vez del aviso flotante (por ejemplo, para mostrarlo dentro de una hoja abierta).
  async function accion(hacer, exito, enError) {
    if (ocupado) return false;
    ocupado = true;
    document.documentElement.classList.add("ocupado");
    let ok = true, resultado;
    try { resultado = await hacer(); }
    catch (e) { ok = false; (enError || avisarError)(e.message); }
    try { await B.recargar(); } catch (e) { if (ok) avisarError(e.message); }
    ocupado = false;
    document.documentElement.classList.remove("ocupado");
    pantalla.pintar();
    if (ok && exito) avisar(typeof exito === "function" ? exito(resultado) : exito);
    return ok;
  }
  // Al volver a la pestaña (o cada 2 minutos), se lee de nuevo: así se ve lo que hizo la otra persona.
  async function refrescar() {
    if (ocupado || document.hidden || document.querySelector("dialog[open]")) return;
    const activo = document.activeElement;
    if (activo && activo.matches("input, textarea, select")) return;
    try { await B.recargar(); pantalla.pintar(); } catch (e) { /* sin conexión: se intenta la próxima vez */ }
  }
  document.addEventListener("visibilitychange", refrescar);
  setInterval(refrescar, 120000);

  // ── Turnos de prueba. Los usan "Hoy" (Pruebas), "Agenda" y la hoja "Anotar".
  // Desde el 28/12/2026 (supabase/013) salen de la pantalla "Configuración": el horario de ese día de la semana,
  // la duración del turno y los probadores (= lugares por turno). Un turno que se pisa con un horario bloqueado
  // lleva bloqueado = motivo ("" si no tiene): no se ofrece para anotar, pero se muestra si alguien ya estaba anotada.
  const config = () => datos.config || { semana: {}, probadores: 2, duracion: 30 };
  const pruebasDelDia = (iso) => datos.pruebas.filter((t) => t.fecha === iso && t.estado !== "cancelada");
  const aMin = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const aHora = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  function bloqueoDe(iso, inicio, fin) {
    const b = (datos.bloqueos || []).find((x) => x.fecha === iso && aMin(x.desde) < fin && aMin(x.hasta) > inicio);
    return b ? b.motivo : null;
  }
  function turnosDelDia(iso) {
    const { semana, duracion } = config();
    const lista = [];
    for (const f of semana[fecha(iso).getDay()] || []) {
      for (let m = aMin(f.desde); m + duracion <= aMin(f.hasta); m += duracion) lista.push({ hora: aHora(m), inicio: m, fin: m + duracion });
    }
    // Una prueba a una hora que no está en la grilla (por ejemplo, si cambió el horario) igual se muestra.
    for (const t of pruebasDelDia(iso)) {
      if (!lista.some((tu) => tu.hora === t.hora)) lista.push({ hora: t.hora, inicio: aMin(t.hora), fin: aMin(t.hora) + duracion });
    }
    for (const tu of lista) tu.bloqueado = bloqueoDe(iso, tu.inicio, tu.fin);
    return lista.sort((x, y) => x.inicio - y.inicio);
  }
  const textoBloqueo = (motivo) => "Horario bloqueado" + (motivo ? " · " + motivo : "");

  const clienta = (id) => datos.clientas.find((c) => c.id === id);
  const prenda = (id) => datos.prendas.find((p) => p.id === id);
  const prendaPorCodigo = (codigo) => datos.prendas.find((p) => p.codigo === codigo);
  const nombreCompleto = (c) => c.nombre + (c.apellido ? " " + c.apellido : "");
  // Nombre de una prenda dentro de un alquiler: el accesorio genérico suma el comentario de ese alquiler,
  // «Zapatos (sandalias negras)» (20/12/2026, supabase/010). Se usa en Hoy, Inventario, mensajes y etiqueta.
  const nombreEnAlquiler = (p, it) => p.nombre + (it && it.comentario ? " (" + it.comentario + ")" : "");
  const ACTIVOS = ["reservado", "listo", "retirado"];
  // Alquileres activos que incluyen la prenda. Un accesorio GENÉRICO (un código para "Collar", "Anillos"…,
  // sin etiquetar cada pieza) no bloquea fechas: puede estar en varios alquileres a la vez.
  // Corregido el 19/12/2026: el genérico SÍ se entrega y se devuelve con cada alquiler, como cualquier prenda;
  // lo único que no se controla es el stock (no se catalogan todas las corbatas). Por eso:
  //   enAlquileres(p): los alquileres en curso donde está (también los genéricos) → para mostrar quién lo tiene.
  //   compromisos(p):  los que bloquean fechas (los genéricos no bloquean) → para controlar choques.
  const enAlquileres = (p) => datos.alquileres.filter((a) => ACTIVOS.includes(a.estado) && a.items.some((i) => i.prenda === p.id));
  const compromisos = (p) => p.generico ? [] : enAlquileres(p);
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

  // ── Deuda (17/12/2026, solo informativa) ──
  // La deuda es de cada alquiler YA ENTREGADO (la tiene o devuelto) que no se pagó entero: precio total − lo pagado,
  // igual que la vista alquileres_saldo de la base. Lo que falta pagar de un alquiler reservado o listo NO es deuda
  // (es su saldo, que se cobra al entregar). Es solo informativo: no traba alquileres, reservas ni nada del sistema;
  // María y Nazarena deciden si vuelven a alquilar. Se cerrará desde la administración contable (etapa futura).
  const ENTREGADOS = ["retirado", "devuelto"];
  const debeAlquiler = (a) => ENTREGADOS.includes(a.estado) ? Math.max(a.precio - a.pagos.reduce((s, p) => s + p.monto, 0), 0) : 0;
  const debeClienta = (c) => datos.alquileres.filter((a) => a.clienta === c.id).reduce((s, a) => s + debeAlquiler(a), 0);
  const verDebe = (monto) => "Debe " + T.pesos.format(monto);
  // Aviso chico debajo del nombre; vacío si no debe nada.
  const avisoDebe = (c) => { const d = debeClienta(c); return d > 0 ? `<span class="debe">${verDebe(d)}</span>` : ""; };
  // Marca "Demo" (015, 28/12/2026): en las tarjetas de datos de demostración, para no confundirlos con los reales.
  const marcaDemo = (x) => (x && x.demo ? ' <span class="marca marca--demo">Demo</span>' : "");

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
  // Aviso flotante: queda a la vista hasta que lo tocan (en cualquier parte del aviso o en la ×), para que se pueda
  // leer con calma aunque estén atendiendo a varias personas. Un aviso nuevo reemplaza al anterior. 11/12/2026.
  // Dos tipos (27/12/2026, Ale, opción 4): información en celeste teal con "i"; error (lo que la base rechaza o no se
  // puede hacer) en terracota con "!". Los dos se ven en backoffice.css (.flotante y .flotante--error).
  function avisar(texto, tipo) {
    const f = $("flotante");
    f.classList.toggle("flotante--error", tipo === "error");
    f.innerHTML = `<span class="flotante__texto">${T.esc(texto)}</span><button type="button" class="flotante__cerrar" aria-label="Cerrar aviso">&times;</button>`;
    f.classList.add("visible");
  }
  const avisarError = (texto) => avisar(texto, "error");
  document.addEventListener("click", (e) => {
    const f = e.target.closest("#flotante");
    if (f) f.classList.remove("visible");
  });
  const textoSinFoto = (clase) => (clase === "mini" ? "Sin foto" : "Foto pendiente");
  // Las listas usan la miniatura; la ficha de la prenda, la foto grande.
  const fotoHtml = (p, clase) => (p.foto || p.vista)
    ? `<img class="${clase}" src="${T.esc(p.vista || (clase === "ficha__foto" && p.fotoGrande) || p.foto)}" alt="" loading="lazy" data-foto>`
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
  // (ver docs/back-office.md, "Fotos para el catálogo"). Se suben dos tamaños a Supabase Storage:
  // catálogo (lado mayor 1600 px) y miniatura (lado mayor 600 px). La calidad se controla con la foto original.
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
      // Achica la foto a un lado mayor de "lado" px y la devuelve como JPEG.
      const achicar = (lado, calidad) => new Promise((listo) => {
        const escala = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
        const lienzo = document.createElement("canvas");
        lienzo.width = Math.round(img.naturalWidth * escala);
        lienzo.height = Math.round(img.naturalHeight * escala);
        lienzo.getContext("2d").drawImage(img, 0, 0, lienzo.width, lienzo.height);
        lienzo.toBlob(listo, "image/jpeg", calidad);
      });
      img.onload = async () => {
        const [grande, mini] = [await achicar(1600, 0.85), await achicar(600, 0.78)];
        URL.revokeObjectURL(url);
        if (!grande || !mini) return fallar(new Error("no se pudo achicar"));
        resolver({ vista: URL.createObjectURL(mini), grande, mini, aviso: revisarFoto(img.naturalWidth, img.naturalHeight) });
      };
      img.onerror = () => { URL.revokeObjectURL(url); fallar(new Error("no se pudo leer")); };
      img.src = url;
    });
  }
  // Selector de foto de un formulario (<div data-foto-elegir>): vista previa, los dos botones y "Quitar".
  const fotos = new WeakMap();
  const fotosActuales = new WeakMap(); // al editar una prenda (30/12/2026): la foto que ya tiene, { vista, actual: true }
  function pintarSelectorFoto(el) {
    const f = fotos.get(el);
    // "Mejorar foto" (019) vale para la recién elegida; la que la prenda ya tenía se mejora desde su tarjeta de Inventario.
    const mejorar = !f || f.actual || !datos.conMejorada ? "" : f.original
      ? '<button type="button" class="boton boton--texto boton--chico" data-foto-original>Volver a la original</button>'
      : '<button type="button" class="boton boton--borde boton--chico" data-foto-mejorar>Mejorar foto</button>';
    el.innerHTML = (f ? `<img class="foto-elegir__vista" src="${f.vista}" alt="${f.original ? "Foto mejorada" : "Foto elegida"}">` : "")
      + `<div class="foto-elegir__botones">${mejorar}${f && f.actual ? botonesFoto("Cambiar foto") : f ? botonesFoto("Cambiar foto") + '<button type="button" class="boton boton--texto boton--chico" data-quitar-foto>Quitar</button>' : botonesFoto()}</div>`
      + (f && f.aviso ? `<p class="foto-elegir__aviso" role="status">${f.aviso}</p>`
        : f ? "" : '<p class="ayuda ayuda--chica foto-elegir__consejo">Vertical, con la prenda entera y fondo liso: así se verá bien en el catálogo de la web.</p>');
  }
  // La foto elegida en un formulario: { vista, grande, mini, aviso } o null. Se sube al guardar.
  const fotoDe = (el) => fotos.get(el) || null;
  // Con "url" (la prenda que se edita) queda a la vista su foto; "Quitar" descarta solo la recién elegida y vuelve a esa.
  const limpiarFoto = (el, url) => {
    if (url) { fotosActuales.set(el, { vista: url, actual: true }); fotos.set(el, fotosActuales.get(el)); }
    else { fotosActuales.delete(el); fotos.delete(el); }
    pintarSelectorFoto(el);
  };
  document.querySelectorAll("[data-foto-elegir]").forEach(pintarSelectorFoto);
  document.addEventListener("change", (e) => {
    const el = e.target.closest("[data-foto-elegir]");
    if (!el || e.target.type !== "file") return;
    leerFoto(e.target.files[0])
      .then((f) => { fotos.set(el, f); pintarSelectorFoto(el); el.querySelector("[data-quitar-foto]").focus(); })
      .catch(() => avisarError("No se pudo leer esa foto. Probá con otra."));
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-quitar-foto]");
    if (b) { const el = b.closest("[data-foto-elegir]"); limpiarFoto(el, (fotosActuales.get(el) || {}).vista); el.querySelector("input").focus(); }
  });
  // Mejorar la foto recién elegida, antes de guardar la prenda: queda la mejorada con su original adentro.
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-foto-mejorar], [data-foto-original]");
    if (!b) return;
    const el = b.closest("[data-foto-elegir]");
    const f = fotos.get(el);
    if ("fotoOriginal" in b.dataset) fotos.set(el, f.original);
    else {
      const m = await window.TayaMejorar.abrir(f.grande);
      if (!m || fotos.get(el) !== f) return el.querySelector("[data-foto-mejorar]")?.focus();
      fotos.set(el, { ...m, mejorada: true, original: f, aviso: "" });
    }
    pintarSelectorFoto(el);
    el.querySelector("[data-foto-original], [data-foto-mejorar]").focus();
  });
  // Agregar o cambiar la foto de una prenda ya dada de alta (<div data-foto-prenda="id"> con botonesFoto dentro):
  // se sube a Storage y se guarda en prendas.foto_url.
  function fotoDePrendaEn(contenedor, alTerminar) {
    contenedor.addEventListener("change", async (e) => {
      const caja = e.target.closest("[data-foto-prenda]");
      if (!caja || e.target.type !== "file") return;
      const p = prenda(caja.dataset.fotoPrenda);
      let f;
      try { f = await leerFoto(e.target.files[0]); } catch (err) { return avisarError("No se pudo leer esa foto. Probá con otra."); }
      avisar("Subiendo la foto…");
      const ok = await accion(async () => B.actualizar("prendas", p.id, await B.guardarFoto(p.codigo, f)),
        "Foto guardada: " + T.verCodigo(p.codigo) + " · " + p.nombre + "." + (f.aviso ? " " + f.aviso : ""));
      if (ok) alTerminar(prenda(p.id));
    });
  }

  // ══════════════ Talle, largo y color de una prenda (30/12/2026, supabase/018) ══════════════
  // Opcionales. Los valores son los mismos que acepta la base; los puntos de color están en css/backoffice.css (.punto--…).
  const DETALLES = {
    talle: ["Talle", [["nino", "Niño/a"], ["chico", "Chico"], ["medio", "Medio"], ["grande", "Grande"]]],
    largo: ["Largo", [["corto", "Corto"], ["midi", "Midi"], ["largo", "Largo"]]],
    color: ["Color", [
      ["negro", "Negro"], ["azul", "Azul"], ["plateado", "Plateado"], ["verde", "Verde"], ["marron", "Marrón"], ["rojo", "Rojo"],
      ["dorado", "Dorado"], ["rosa", "Rosa"], ["bordo", "Bordó"], ["celeste", "Celeste"], ["crudo", "Crudo"], ["beige", "Beige"],
      ["gris", "Gris"], ["amarillo", "Amarillo"], ["violeta", "Violeta"], ["lila", "Lila"], ["fucsia", "Fucsia"], ["naranja", "Naranja"],
      ["coral", "Coral"], ["multi", "Multi"], ["blanco", "Blanco"], ["animal_print", "Animal print"], ["mostaza", "Mostaza"], ["terracota", "Terracota"],
      ["bronce", "Bronce"]]],
  };
  const punto = (v) => `<span class="punto punto--${v}" aria-hidden="true"></span>`;
  const nombreDetalle = (que, v) => (DETALLES[que][1].find(([x]) => x === v) || [])[1] || "";
  // Selector de un formulario (<div data-detalles>): tocar elige; tocar de nuevo lo elegido lo quita.
  // Con "valores" (la prenda que se edita) aparece ya elegido lo que tiene cargado.
  function limpiarDetalles(el, valores) {
    const opciones = (que) => DETALLES[que][1].map(([v, t]) =>
      `<button type="button" class="opcion" data-detalle="${que}" data-valor="${v}" aria-pressed="false">${que === "color" ? punto(v) : ""}<span>${t}</span></button>`).join("");
    el.innerHTML = ["talle", "largo"].map((que) => `<div class="campo"><p class="campo__titulo">${DETALLES[que][0]} <span class="opcional">(opcional)</span></p>
        <div class="opciones" role="group" aria-label="${DETALLES[que][0]}">${opciones(que)}</div></div>`).join("")
      + `<div class="campo"><p class="campo__titulo">Color <span class="opcional">(opcional)</span></p>
        <details class="colores"><summary><span data-color-elegido>Elegir color</span></summary>
          <div class="opciones opciones--color" role="group" aria-label="Color">${opciones("color")}</div></details></div>`;
    for (const que of Object.keys(DETALLES)) {
      const b = valores && valores[que] && el.querySelector(`[data-detalle="${que}"][data-valor="${valores[que]}"]`);
      if (b) b.setAttribute("aria-pressed", "true");
    }
    mostrarColor(el);
  }
  function mostrarColor(el) {
    const v = detallesDe(el).color;
    el.querySelector("[data-color-elegido]").innerHTML = v ? punto(v) + nombreDetalle("color", v) : "Elegir color";
  }
  const detallesDe = (el) => Object.fromEntries(Object.keys(DETALLES).map((que) =>
    [que, (el.querySelector(`[data-detalle="${que}"][aria-pressed="true"]`) || { dataset: {} }).dataset.valor || null]));
  // En la tarjeta: «Medio · Largo · ● Negro» (el "Largo" con su palabra, para que no se confunda con el talle).
  function detallesHtml(p) {
    const t = nombreDetalle("talle", p.talle), l = nombreDetalle("largo", p.largo), co = nombreDetalle("color", p.color);
    const partes = [t && "Talle " + t.toLowerCase(), l && (p.largo === "largo" ? "Largo" : "Largo " + l.toLowerCase()), co && `<span class="prenda-color">${punto(p.color)}${co}</span>`].filter(Boolean);
    return partes.length ? `<p class="prenda-detalles">${partes.join(" · ")}</p>` : "";
  }
  document.querySelectorAll("[data-detalles]").forEach(limpiarDetalles);
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-detalle]");
    if (!b) return;
    const poner = b.getAttribute("aria-pressed") !== "true";
    b.parentElement.querySelectorAll("[data-detalle]").forEach((x) => x.setAttribute("aria-pressed", String(x === b && poner)));
    if (b.dataset.detalle !== "color") return;
    const caja = b.closest(".colores");
    mostrarColor(b.closest("[data-detalles]"));
    if (poner) { caja.open = false; caja.querySelector("summary").focus(); }
  });

  // ══════════════ Grifa reemplazada (19/12/2026, supabase/009_cambiar_grifa.sql) ══════════════
  // Si la grifa se pierde o se deteriora, se le cose otra: el código actual queda como "anterior" y no se vuelve a usar.
  const MOTIVO_GRIFA = { perdida: "perdida", deteriorada: "deteriorada", otro: "otro motivo" };
  const diaMes = (iso) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
  // ¿Ese código fue de alguna prenda? → { prenda, anterior }
  function prendaPorCodigoAnterior(codigo) {
    for (const p of datos.prendas) {
      const a = (p.anteriores || []).find((x) => x.codigo === codigo);
      if (a) return { prenda: p, anterior: a };
    }
    return null;
  }
  // Para el alta: el mismo mensaje que da la base.
  function problemaCodigoAnterior(codigo) {
    const r = prendaPorCodigoAnterior(codigo);
    return r ? "El código " + T.verCodigo(codigo) + " fue de «" + r.prenda.nombre + "» (grifa reemplazada el " + diaMes(r.anterior.fecha) + "). Sacá otra grifa de la bolsa." : "";
  }
  // "Antes: 1 000 001, perdida, 19/12" (chiquito, en la ficha)
  const anterioresHtml = (p) => (p.anteriores || []).length
    ? `<p class="grifa-antes">Antes: ${p.anteriores.map((a) => `<span class="grifa-antes__codigo">${T.verCodigo(a.codigo)}</span>, ${MOTIVO_GRIFA[a.motivo]}, ${diaMes(a.fecha)}${a.nota ? " (" + T.esc(a.nota) + ")" : ""}`).join(" · ")}</p>` : "";
  const avisoReemplazadaHtml = (p) => `<p class="grifa-aviso" role="status">Grifa reemplazada: ahora es <span class="codigo">${T.verCodigo(p.codigo)}</span></p>`;
  const botonCambiarGrifa = (p) => `<button type="button" class="boton boton--texto boton--chico grifa-cambiar" data-cambiar-grifa="${p.id}">Cambiar grifa</button>`;

  // ══════════════ Etiqueta adhesiva ══════════════
  // Nombre, día de retiro grande, AJUSTES y el código. Esta hoja imprime con el diálogo del navegador; desde el 27/12/2026,
  // en Chrome para Android, js/impresora.js le suma "Imprimir por Bluetooth" a la Marklife X4 (solo negro).
  // Medida: etiqueta de 80 × 50 mm, apaisada (definitiva, 29/12/2026; antes 62 mm y 100 × 150). Ver docs/impresora.md.
  // (Estaba en hoy.js; desde el 19/12/2026 está acá para reimprimirla también después de cambiar una grifa en Inventario.)
  document.body.insertAdjacentHTML("beforeend", `
<dialog class="hoja hoja--chica" id="dlg-etiqueta" aria-labelledby="dlg-etiqueta-titulo">
  <div class="hoja__cabeza">
    <div>
      <h2 id="dlg-etiqueta-titulo">Etiqueta adhesiva</h2>
      <p class="ayuda ayuda--chica">Vista previa en tamaño real aproximado (etiqueta de 80 × 50 mm).</p>
    </div>
    <button type="button" class="cerrar" data-cerrar aria-label="Cerrar">&times;</button>
  </div>
  <div class="hoja__cuerpo">
    <div id="etiqueta-vista" class="etiqueta-vista"></div>
    <p class="hoja__error" id="etiqueta-falta"></p>
  </div>
  <div class="hoja__pie">
    <div id="etiqueta-bt" class="etiqueta-bt" hidden></div>
    <button type="button" class="boton boton--oscuro boton--ancho" id="etiqueta-imprimir">Imprimir etiqueta</button>
  </div>
</dialog>
<div id="zona-impresion" class="zona-impresion" aria-hidden="true"></div>`);
  const diaEtiqueta = (iso) => {
    if (!iso) return "A definir";
    const f = fecha(iso);
    const sem = new Intl.DateTimeFormat("es-UY", { weekday: "short" }).format(f).replace(".", "");
    const mes = new Intl.DateTimeFormat("es-UY", { month: "short" }).format(f).replace(".", "");
    return (sem + " " + f.getDate() + " " + mes).toUpperCase();
  };
  function etiquetaHtml(e) {
    const esc = T.esc;
    // 80 × 50 apaisada: la cabecera arriba, a lo ancho; a la izquierda quién y cuándo, a la derecha qué hacer y qué prenda.
    return `<div class="etq">
      <div class="etq__cabeza"><span>Sastrería Taya</span><span>${esc(e.evento || "")}</span></div>
      <div class="etq__col">
        <p class="etq__nombre">${esc(nombreCompleto(e.clienta))}</p>
        ${e.usa ? `<p class="etq__usa">Lo usa: ${esc(e.usa)}</p>` : ""}
        <p class="etq__retira"><span>Retira</span> ${esc(diaEtiqueta(e.retiro))}</p>
        ${e.total > 1 ? `<p class="etq__parte">Prenda ${e.numero} de ${e.total}</p>` : ""}
      </div>
      <div class="etq__col">
        ${e.arreglos && e.arreglos.trim()
          ? `<div class="etq__ajustes"><b>Ajustes</b> ${esc(e.arreglos.trim())}</div>`
          : '<p class="etq__sin">Sin ajustes</p>'}
        <p class="etq__prenda"><span class="etq__codigo">${T.verCodigo(e.prenda.codigo)}</span> ${esc(nombreEnAlquiler(e.prenda, e))}</p>
      </div>
    </div>`;
  }
  // Tamaño de letra (--k), igual que la de Bluetooth: arranca grande para aprovechar la etiqueta y se achica de a poco
  // hasta que todo entra (nombre largo, muchos ajustes). Se mide con la etiqueta a la vista; el tamaño queda escrito
  // en ella y viaja a la impresión.
  function encajarEtiqueta(caja) {
    const etq = caja.querySelector(".etq");
    if (!etq) return;
    const sobra = () => [...etq.querySelectorAll(".etq__col")].some((c) => c.scrollHeight > c.clientHeight + 1 || c.scrollWidth > c.clientWidth + 1);
    let k = 1.5;
    etq.style.setProperty("--k", k);
    while (k > 0.5 && sobra()) { k = Math.round((k - 0.05) * 100) / 100; etq.style.setProperty("--k", k); }
  }
  // ── Etiquetas ya impresas (26/12/2026, Ale): el botón "Etiqueta" queda en verde, como "Cortesía" o "Ajuste hecho",
  // para ver en un alquiler con varias prendas cuáles ya se imprimieron. Se guarda en este navegador, por prenda de
  // cada alquiler, junto con una "firma" del contenido: si después cambia algo de lo que dice la etiqueta (ajustes,
  // día de retiro, cantidad de prendas, grifa…), deja de estar en verde porque hay que reimprimirla.
  // Se marca al tocar "Imprimir etiqueta" (el navegador no avisa si después se canceló la impresión).
  const CLAVE_IMPRESAS = "taya-etiquetas-impresas";
  let impresas = {};
  try { impresas = JSON.parse(localStorage.getItem(CLAVE_IMPRESAS)) || {}; } catch (e) { impresas = {}; }
  const firma = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  // Lo que va en la etiqueta de una prenda de un alquiler ya cargado.
  const datosEtiqueta = (a, it) => ({ clienta: clienta(a.clienta), retiro: a.retiro, prenda: prenda(it.prenda), arreglos: it.arreglos,
    comentario: it.comentario, evento: a.evento, usa: a.usaNombre, numero: a.items.indexOf(it) + 1, total: a.items.length, clave: a.id + "|" + it.prenda });
  // Una etiqueta impresa desde la hoja del alquiler, antes de guardarlo, todavía no tiene alquiler: se guarda por
  // código de grifa ("hoja|1000005") y cuenta si, ya guardado, la etiqueta dice exactamente lo mismo.
  const etiquetaImpresa = (a, it) => {
    const f = firma(etiquetaHtml(datosEtiqueta(a, it)));
    const p = prenda(it.prenda);
    return impresas[a.id + "|" + it.prenda] === f || (!!p && impresas["hoja|" + p.codigo] === f);
  };
  let etiquetaAbierta = null;   // la clave y la firma de la que está en la vista previa

  // Dónde estaba la pantalla al abrir la vista previa (26/12/2026): al imprimir, el navegador arma una página que
  // tiene solo la etiqueta y, en el celular, al volver quedaba arriba de todo (en Buscar). Se vuelve ahí.
  let lugarAntes = null;
  function volverAlLugar() {
    if (!lugarAntes) return;
    const { y, origen } = lugarAntes;
    requestAnimationFrame(() => {
      window.scrollTo(0, y);
      // El botón que abrió la vista previa, si sigue en la pantalla, recupera el foco sin mover la pantalla.
      if (origen && origen.isConnected && !$("dlg-etiqueta").open) origen.focus({ preventScroll: true });
    });
  }

  function mostrarEtiqueta(e) {
    lugarAntes = { y: window.scrollY, origen: document.activeElement };
    etiquetaAbierta = { clave: e.clave || "hoja|" + e.prenda.codigo, firma: firma(etiquetaHtml(e)) };
    $("etiqueta-vista").innerHTML = etiquetaHtml(e);
    $("etiqueta-falta").textContent = e.retiro ? "" : "Todavía no está el día de retiro: completalo antes de imprimir.";
    $("dlg-etiqueta").showModal();
    encajarEtiqueta($("etiqueta-vista"));
    // Impresora Bluetooth (js/impresora.js, 27/12/2026): dibuja la misma etiqueta para mandarla directo.
    if (window.TayaImpresora) window.TayaImpresora.abrir(etiquetaTexto(e));
  }
  // Lo que dice la etiqueta, en texto (para dibujarla en la impresora Bluetooth; mismo contenido que etiquetaHtml).
  const etiquetaTexto = (e) => ({
    nombre: nombreCompleto(e.clienta), usa: e.usa || "", retira: diaEtiqueta(e.retiro).toUpperCase(), evento: e.evento || "",
    numero: e.numero || 1, total: e.total || 1, ajustes: (e.arreglos || "").trim(), codigo: T.verCodigo(e.prenda.codigo),
    prenda: nombreEnAlquiler(e.prenda, e),
  });
  // Marca en verde el botón "Etiqueta" de la que está abierta (al imprimir por el navegador o por Bluetooth).
  function marcarEtiquetaImpresa() {
    if (!etiquetaAbierta) return;
    impresas[etiquetaAbierta.clave] = etiquetaAbierta.firma;
    try { localStorage.setItem(CLAVE_IMPRESAS, JSON.stringify(impresas)); } catch (err) { /* sin almacenamiento: no queda marcada */ }
    document.querySelectorAll(`[data-etiqueta="${etiquetaAbierta.clave}"]`).forEach((b) => b.setAttribute("aria-pressed", "true"));
  }
  $("etiqueta-imprimir").addEventListener("click", () => {
    // Se imprime solo la etiqueta: se copia a una zona aparte y el resto de la página se oculta al imprimir.
    $("zona-impresion").innerHTML = $("etiqueta-vista").innerHTML;
    marcarEtiquetaImpresa();
    document.documentElement.classList.add("imprimiendo");
    window.print();
  });
  window.addEventListener("afterprint", () => {
    document.documentElement.classList.remove("imprimiendo");
    $("zona-impresion").innerHTML = "";
    volverAlLugar();
  });
  // Al cerrar la vista previa también (algunos celulares no avisan cuándo terminó la impresión).
  $("dlg-etiqueta").addEventListener("close", volverAlLugar);
  // Etiquetas de prendas de un alquiler ya cargado (para reimprimir): data-etiqueta="alquiler|prenda".
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-etiqueta]");
    if (!b) return;
    const [aId, pId] = b.dataset.etiqueta.split("|");
    const a = datos.alquileres.find((x) => x.id === aId);
    const it = a && a.items.find((i) => i.prenda === pId);
    if (!it) return;
    const abierta = b.closest("dialog[open]");
    if (abierta) abierta.close();
    mostrarEtiqueta(datosEtiqueta(a, it));
  });

  // ── Hoja "Cambiar grifa": solo en Inventario (decidido el 19/12/2026; en "Hoy" no aparece) ──
  if ($("lista-prendas")) {
    document.body.insertAdjacentHTML("beforeend", `
<dialog class="hoja" id="dlg-grifa" aria-labelledby="dlg-grifa-titulo">
  <form id="form-grifa" novalidate>
    <div class="hoja__cabeza">
      <h2 id="dlg-grifa-titulo">Cambiar grifa</h2>
      <button type="button" class="cerrar" data-cerrar aria-label="Cerrar">&times;</button>
    </div>
    <div class="hoja__cuerpo" id="grifa-pedir">
      <p class="ayuda">Para cuando la grifa se perdió o se deterioró. La prenda sigue siendo la misma, con sus alquileres; el código actual queda guardado y no se vuelve a usar.</p>
      <p class="grifa-prenda" id="grifa-prenda"></p>
      <div class="campo">
        <p class="campo__titulo">Código actual</p>
        <p class="codigo grifa-actual" id="grifa-actual"></p>
      </div>
      <div class="campo">
        <label for="grifa-codigo">Código nuevo <span class="opcional">(el de la grifa que le vas a coser)</span></label>
        <input id="grifa-codigo" type="text" inputmode="numeric" autocomplete="off" maxlength="9" placeholder="1 000 001" class="campo-codigo inv-codigo">
        <p class="ayuda ayuda--chica grifa-area" id="grifa-area" aria-live="polite"></p>
      </div>
      <fieldset class="grupo grifa-motivo">
        <legend>Motivo</legend>
        <label class="regalo__check"><input type="radio" name="grifa-motivo" value="perdida"> Se perdió</label>
        <label class="regalo__check"><input type="radio" name="grifa-motivo" value="deteriorada"> Está deteriorada</label>
        <label class="regalo__check"><input type="radio" name="grifa-motivo" value="otro"> Otro</label>
      </fieldset>
      <div class="campo">
        <label for="grifa-nota">Nota <span class="opcional">(opcional)</span></label>
        <input id="grifa-nota" type="text" autocomplete="off" placeholder="Por ejemplo: se descosió en la tintorería">
      </div>
      <p class="hoja__error" id="grifa-error" role="alert"></p>
    </div>
    <div class="hoja__cuerpo" id="grifa-listo" hidden>
      <p class="grifa-listo" id="grifa-listo-texto" tabindex="-1"></p>
      <div class="grifa-etiquetas" id="grifa-etiquetas"></div>
    </div>
    <div class="hoja__pie">
      <button type="submit" class="boton boton--oscuro boton--ancho" id="grifa-guardar">Cambiar grifa</button>
      <button type="button" class="boton boton--borde boton--ancho" id="grifa-cerrar" data-cerrar hidden>Listo</button>
    </div>
  </form>
</dialog>`);
    let grifaDe = null; // id de la prenda de la hoja abierta
    function abrirCambiarGrifa(id) {
      const p = prenda(id);
      if (!p) return;
      grifaDe = p.id;
      $("form-grifa").reset();
      $("grifa-pedir").hidden = false; $("grifa-listo").hidden = true;
      $("grifa-guardar").hidden = false; $("grifa-cerrar").hidden = true;
      $("grifa-prenda").innerHTML = `Prenda: <strong>${T.esc(p.nombre)}</strong>`;
      $("grifa-actual").textContent = T.verCodigo(p.codigo);
      $("grifa-error").textContent = ""; $("grifa-area").textContent = "";
      $("dlg-grifa").showModal();
      $("grifa-codigo").focus();
    }
    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-cambiar-grifa]");
      if (b) abrirCambiarGrifa(b.dataset.cambiarGrifa);
    });
    // Si la grifa nueva es de otra bolsa, se avisa pero no se impide (el área de la prenda no cambia, igual que en el alta).
    $("grifa-codigo").addEventListener("input", () => {
      const p = prenda(grifaDe);
      const a = T.areaDeCodigo($("grifa-codigo").value.replace(/\D/g, ""));
      $("grifa-area").textContent = p && a && a !== p.area && $("grifa-codigo").value.replace(/\D/g, "").length === 7
        ? "Es una grifa de la bolsa de " + T.NOMBRE_AREA[a] + ". La prenda sigue en " + T.NOMBRE_AREA[p.area] + "." : "";
    });
    $("form-grifa").addEventListener("submit", (e) => {
      e.preventDefault();
      const p = prenda(grifaDe);
      if (!p) return;
      const mal = (msg, foco) => { $("grifa-error").textContent = msg; if (foco) foco.focus(); };
      const r = T.revisarCodigo($("grifa-codigo").value);
      if (!r.ok) return mal(T.problemaCodigo(r), $("grifa-codigo"));
      if (r.codigo === p.codigo) return mal("Es el mismo código que ya tiene. Escribí el de la grifa nueva.", $("grifa-codigo"));
      const otra = prendaPorCodigo(r.codigo);
      if (otra) return mal("El código " + T.verCodigo(r.codigo) + " ya es de «" + otra.nombre + "». Usá otra grifa.", $("grifa-codigo"));
      const fue = prendaPorCodigoAnterior(r.codigo);
      if (fue) return mal("El código " + T.verCodigo(r.codigo) + " fue de «" + fue.prenda.nombre + "» (grifa reemplazada el " + diaMes(fue.anterior.fecha) + "). Usá otra grifa.", $("grifa-codigo"));
      const motivo = ($("form-grifa").querySelector('[name="grifa-motivo"]:checked') || {}).value;
      if (!motivo) return mal("Elegí el motivo.", $("form-grifa").querySelector('[name="grifa-motivo"]'));
      if (!confirm("Vas a cambiar " + T.verCodigo(p.codigo) + " por " + T.verCodigo(r.codigo) + ". ¿Seguro?")) return;
      $("grifa-error").textContent = "";
      accion(() => B.rpc("cambiar_codigo_prenda", { p_prenda: p.id, p_codigo_nuevo: r.codigo, p_motivo: motivo, p_nota: $("grifa-nota").value.trim() || null }),
        () => {
          const ahora = prenda(p.id);
          $("grifa-pedir").hidden = true; $("grifa-listo").hidden = false;
          $("grifa-guardar").hidden = true; $("grifa-cerrar").hidden = false;
          $("grifa-listo-texto").innerHTML = `Grifa cambiada: ahora es <span class="codigo">${T.verCodigo(ahora.codigo)}</span>. Cosele la grifa nueva a «${T.esc(ahora.nombre)}».`;
          // La etiqueta adhesiva es de cada alquiler: se ofrece reimprimir la de los que están en curso, ya con el código nuevo.
          const enCurso = compromisos(ahora).sort((x, y) => x.retiro.localeCompare(y.retiro));
          $("grifa-etiquetas").innerHTML = enCurso.length
            ? `<p class="ayuda ayuda--chica">Imprimí la etiqueta nueva del alquiler:</p>` + enCurso.map((a) =>
              `<button type="button" class="boton boton--borde boton--ancho" data-etiqueta="${a.id}|${ahora.id}">Imprimir etiqueta · ${T.esc(nombreCompleto(clienta(a.clienta)))} (retira ${T.diaCorto.format(fecha(a.retiro))})</button>`).join("")
            : `<p class="ayuda ayuda--chica">No está en ningún alquiler en curso: no hay etiqueta para reimprimir. Las próximas ya salen con el código nuevo.</p>`;
          $("grifa-listo-texto").focus();
          return "Grifa cambiada: ahora es " + T.verCodigo(ahora.codigo) + ".";
        },
        (msg) => { $("grifa-error").textContent = msg; });
    });
  }

  // ── Hoja "Anotar prueba" (clienta extra, que llamó por teléfono o que pide turno para otro día). La usan
  // Hoy › Pruebas (el día de hoy) y Agenda (cualquier día de hoy en adelante; 20/12/2026). Llama a anotar_prueba. ──
  function normalizarCelular(texto) {
    let n = String(texto).replace(/\D/g, "");
    if (n.startsWith("00598")) n = n.slice(5);
    else if (n.startsWith("598") && n.length >= 11) n = n.slice(3);
    if (n.startsWith("0")) n = n.slice(1);
    return /^9\d{7}$/.test(n) ? "0" + n : null; // celulares de Uruguay, se guardan como 099123456 (igual que la base, 005)
  }
  let anotar = null; // { dia, listo }
  function abrirAnotar(dia, sugerida, listo) {
    if (!$("dlg-prueba")) document.body.insertAdjacentHTML("beforeend", `
<dialog class="hoja" id="dlg-prueba" aria-labelledby="dlg-prueba-titulo">
  <form id="form-prueba" novalidate>
    <div class="hoja__cabeza">
      <div>
        <h2 id="dlg-prueba-titulo">Anotar prueba</h2>
        <p class="ayuda" id="ap-dia"></p>
      </div>
      <button type="button" class="cerrar" data-cerrar aria-label="Cerrar">&times;</button>
    </div>
    <div class="hoja__cuerpo">
      <div class="campo">
        <label for="ap-celular">Celular</label>
        <div class="campo__fila">
          <input id="ap-celular" type="tel" inputmode="tel" autocomplete="off" placeholder="099 123 456" aria-describedby="ap-existe">
          <button type="button" class="campo__contactos" id="ap-contactos" data-ic="contacto" hidden>Elegir de mis contactos</button>
        </div>
        <p class="campo__nota" id="ap-existe" aria-live="polite"></p>
      </div>
      <div class="campo">
        <label for="ap-nombre">Nombre</label>
        <input id="ap-nombre" type="text" autocomplete="off" autocapitalize="words">
      </div>
      <div class="campo">
        <label for="ap-apellido">Apellido <span class="opcional">(opcional)</span></label>
        <input id="ap-apellido" type="text" autocomplete="off" autocapitalize="words">
      </div>
      <fieldset class="campo cumple">
        <legend>Cumpleaños <span class="opcional">(opcional, sin año)</span></legend>
        <div class="cumple__fila">
          <label for="ap-cumple-dia" class="sr">Día del cumpleaños</label><select id="ap-cumple-dia"></select>
          <label for="ap-cumple-mes" class="sr">Mes del cumpleaños</label><select id="ap-cumple-mes"></select>
        </div>
      </fieldset>
      <div class="campo">
        <label for="ap-hora">Turno</label>
        <select id="ap-hora"></select>
      </div>
      <div class="campo">
        <label for="ap-notas">Notas <span class="opcional">(opcional)</span></label>
        <input id="ap-notas" type="text" autocomplete="off" placeholder="Ocasión, qué busca…">
      </div>
      <p class="hoja__error" id="ap-error" role="alert"></p>
    </div>
    <div class="hoja__pie">
      <button type="submit" class="boton boton--oscuro boton--ancho">Anotar</button>
    </div>
  </form>
</dialog>`);
    const deDia = pruebasDelDia(dia);
    const turnos = turnosDelDia(dia);
    $("ap-hora").innerHTML = turnos.map((tu) => {
      const libres = config().probadores - deDia.filter((t) => t.hora === tu.hora).length;
      const texto = tu.bloqueado !== null ? "bloqueado, entra como extra"
        : libres > 0 ? (libres === 1 ? "1 lugar libre" : libres + " lugares libres") : "lleno, entra como extra";
      return `<option value="${tu.hora}">${tu.hora} · ${texto}</option>`;
    }).join("");
    $("form-prueba").reset();
    if (!turnos.length) { avisarError("Ese día no hay horario de atención (ver Configuración)."); return; }
    const sinBloqueo = turnos.filter((t) => t.bloqueado === null);
    $("ap-hora").value = turnos.some((t) => t.hora === sugerida) ? sugerida : (sinBloqueo[0] || turnos[0]).hora;
    const titulo = T.diaLargo.format(fecha(dia)).replace(",", "");
    // Para qué día se anota (en la Agenda puede ser cualquiera: que se vea bien).
    $("ap-dia").textContent = dia === T.iso(ahora) ? "Hoy, " + titulo : titulo.charAt(0).toUpperCase() + titulo.slice(1);
    $("ap-existe").textContent = "";
    $("ap-error").textContent = "";
    llenarCumple("ap-cumple-dia", "ap-cumple-mes", null);
    $("ap-contactos").hidden = !hayContactos;
    anotar = { dia, listo };
    $("dlg-prueba").showModal();
    $("ap-celular").focus();
  }
  document.addEventListener("input", (e) => {
    if (e.target.id !== "ap-celular") return;
    const cel = normalizarCelular(e.target.value);
    const c = cel && datos.clientas.find((x) => x.celular === cel);
    $("ap-existe").textContent = c ? "Ya es clienta: " + nombreCompleto(c) + "." : "";
    if (c) { $("ap-nombre").value = c.nombre; $("ap-apellido").value = c.apellido || ""; }
    if (c && c.cumpleDia) llenarCumple("ap-cumple-dia", "ap-cumple-mes", c);
  });
  // ── "Elegir de mis contactos" (28/12/2026, Ale): Contact Picker API, solo Chrome para Android. En otros navegadores
  // el botón no aparece. Llena celular, nombre y apellido del formulario; no guarda nada: lo que queda es lo que se
  // confirma al tocar "Anotar". Sirve para cualquier alta de clienta: elegirContacto({ celular, nombre, apellido, error }).
  const hayContactos = "contacts" in navigator && "ContactsManager" in window;
  async function elegirContacto(campos) {
    let lista;
    try {
      lista = await navigator.contacts.select(["name", "tel"], { multiple: false });
    } catch (err) {
      $(campos.error).textContent = "No se pudo abrir la lista de contactos. Escribí el celular a mano.";
      return;
    }
    if (!lista || !lista.length) return; // canceló: no se toca nada
    const k = lista[0];
    // Nombre: primera palabra = nombre, el resto = apellido (se puede corregir en el formulario).
    const partes = String((k.name || []).find((n) => n && n.trim()) || "").trim().split(/\s+/).filter(Boolean);
    // Teléfono: el primer celular válido de Uruguay (099 123 456), sacando +598, espacios y guiones.
    const cel = (k.tel || []).map(normalizarCelular).find(Boolean);
    $(campos.error).textContent = "";
    if (partes.length) {
      $(campos.nombre).value = partes[0];
      $(campos.apellido).value = partes.slice(1).join(" ");
    }
    if (!cel) {
      $(campos.celular).value = "";
      $(campos.celular).dispatchEvent(new Event("input", { bubbles: true }));
      $(campos.error).textContent = (k.tel || []).length
        ? "Ese contacto no tiene un celular de Uruguay (09X XXX XXX). Escribilo a mano."
        : "Ese contacto no tiene teléfono. Escribí el celular a mano.";
      $(campos.celular).focus();
      return;
    }
    $(campos.celular).value = T.celularLocal(cel);
    // La misma revisión que al escribirlo a mano ("Ya es clienta: …", que además trae su nombre guardado).
    $(campos.celular).dispatchEvent(new Event("input", { bubbles: true }));
    $(campos.nombre).focus();
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("#ap-contactos")) elegirContacto({ celular: "ap-celular", nombre: "ap-nombre", apellido: "ap-apellido", error: "ap-error" });
  });
  // ── Acompañantes de una reserva web (014). Con quién vino: quien hizo la reserva. Vale para el acompañante que está a
  // nombre de esa persona y para el que ya tiene su propia ficha (017): el grupo se conserva. Vacío = no vino con nadie. ──
  function vinoCon(t) {
    if (t.acompanante) return nombreCompleto(clienta(t.clienta));
    const r = t.grupo && !t.reservo && datos.pruebas.find((x) => x.grupo === t.grupo && x.reservo);
    return r ? nombreCompleto(clienta(r.clienta)) : "";
  }

  // ── Hoja "Crear como cliente" (30/12/2026, Ale; supabase/017): el acompañante que vino pasa a tener su ficha, y su
  // alquiler y sus mensajes van a su nombre y su celular. El nombre ya viene de la reserva: solo falta el celular. ──
  let creando = null; // { prueba, listo }
  function abrirCrearCliente(pruebaId, listo) {
    const t = datos.pruebas.find((x) => x.id === pruebaId);
    if (!t || !t.acompanante) return;
    if (!$("dlg-cliente")) document.body.insertAdjacentHTML("beforeend", `
<dialog class="hoja" id="dlg-cliente" aria-labelledby="dlg-cliente-titulo">
  <form id="form-cliente" novalidate>
    <div class="hoja__cabeza">
      <div>
        <h2 id="dlg-cliente-titulo">Crear como cliente</h2>
        <p class="ayuda" id="cc-con"></p>
      </div>
      <button type="button" class="cerrar" data-cerrar aria-label="Cerrar">&times;</button>
    </div>
    <div class="hoja__cuerpo">
      <div class="campo">
        <label for="cc-celular">Celular</label>
        <div class="campo__fila">
          <input id="cc-celular" type="tel" inputmode="tel" autocomplete="off" placeholder="099 123 456" aria-describedby="cc-existe">
          <button type="button" class="campo__contactos" id="cc-contactos" data-ic="contacto" hidden>Elegir de mis contactos</button>
        </div>
        <p class="campo__nota" id="cc-existe" aria-live="polite"></p>
      </div>
      <div class="campo">
        <label for="cc-nombre">Nombre</label>
        <input id="cc-nombre" type="text" autocomplete="off" autocapitalize="words" maxlength="80">
      </div>
      <div class="campo">
        <label for="cc-apellido">Apellido <span class="opcional">(opcional)</span></label>
        <input id="cc-apellido" type="text" autocomplete="off" autocapitalize="words" maxlength="80">
      </div>
      <fieldset class="campo cumple">
        <legend>Cumpleaños <span class="opcional">(opcional, sin año)</span></legend>
        <div class="cumple__fila">
          <label for="cc-cumple-dia" class="sr">Día del cumpleaños</label><select id="cc-cumple-dia"></select>
          <label for="cc-cumple-mes" class="sr">Mes del cumpleaños</label><select id="cc-cumple-mes"></select>
        </div>
      </fieldset>
      <p class="ayuda ayuda--chica">Si es menor, no hace falta: cerrá y tocá «Eligió prenda». El alquiler queda a nombre del adulto y dice quién lo usa.</p>
      <p class="hoja__error" id="cc-error" role="alert"></p>
    </div>
    <div class="hoja__pie">
      <button type="submit" class="boton boton--oscuro boton--ancho">Crear como cliente</button>
    </div>
  </form>
</dialog>`);
    $("form-cliente").reset();
    $("cc-con").textContent = "Vino con " + vinoCon(t);
    const partes = t.acompanante.trim().split(/\s+/);
    $("cc-nombre").value = partes[0];
    $("cc-apellido").value = partes.slice(1).join(" ");
    $("cc-existe").textContent = "";
    $("cc-error").textContent = "";
    llenarCumple("cc-cumple-dia", "cc-cumple-mes", null);
    $("cc-contactos").hidden = !hayContactos;
    creando = { prueba: t, listo };
    $("dlg-cliente").showModal();
    $("cc-celular").focus();
  }
  const esDeQuienReservo = (cel) => cel === clienta(creando.prueba.clienta).celular;
  const AVISO_MENOR = "Ese celular es de quien hizo la reserva. Si es menor, cerrá y tocá «Eligió prenda».";
  document.addEventListener("input", (e) => {
    if (e.target.id !== "cc-celular") return;
    $("cc-error").textContent = "";
    const cel = normalizarCelular(e.target.value);
    const c = cel && datos.clientas.find((x) => x.celular === cel);
    if (c && esDeQuienReservo(cel)) { $("cc-existe").textContent = AVISO_MENOR; return; }
    $("cc-existe").textContent = c ? "Ya es clienta: " + nombreCompleto(c) + ". Se usa su ficha." : "";
    if (c) { $("cc-nombre").value = c.nombre; $("cc-apellido").value = c.apellido || ""; }
    if (c && c.cumpleDia) llenarCumple("cc-cumple-dia", "cc-cumple-mes", c);
  });
  document.addEventListener("click", (e) => {
    if (e.target.closest("#cc-contactos")) elegirContacto({ celular: "cc-celular", nombre: "cc-nombre", apellido: "cc-apellido", error: "cc-error" });
  });
  document.addEventListener("submit", (e) => {
    if (e.target.id !== "form-cliente") return;
    e.preventDefault();
    const error = (msg, foco) => { $("cc-error").textContent = msg; if (foco) $(foco).focus(); };
    const cel = normalizarCelular($("cc-celular").value);
    const nombre = $("cc-nombre").value.trim();
    if (!cel) return error("Revisá el celular: tiene que ser como 099 123 456.", "cc-celular");
    if (esDeQuienReservo(cel)) return error(AVISO_MENOR, "cc-celular");
    if (!nombre) return error("Falta el nombre.", "cc-nombre");
    const cu = leerCumple("cc-cumple-dia", "cc-cumple-mes");
    if (cu.error) return error(cu.error, cu.foco);
    const { prueba, listo } = creando;
    accion(() => B.rpc("acompanante_a_clienta", { p_prueba: prueba.id, p_nombre: nombre, p_celular: cel,
      p_apellido: $("cc-apellido").value.trim() || null, p_cumple_dia: cu.dia, p_cumple_mes: cu.mes }),
    (id) => {
      $("dlg-cliente").close();
      if (listo) setTimeout(() => listo(prueba.id));
      return nombreCompleto(clienta(id)) + " ya tiene su ficha. Si eligió una prenda, tocá «Eligió prenda».";
    },
    (msg) => error(msg));
  });

  document.addEventListener("submit", (e) => {
    if (e.target.id !== "form-prueba") return;
    e.preventDefault();
    const cel = normalizarCelular($("ap-celular").value);
    const nombre = $("ap-nombre").value.trim();
    if (!cel) { $("ap-error").textContent = "Revisá el celular: tiene que ser como 099 123 456."; $("ap-celular").focus(); return; }
    if (!nombre) { $("ap-error").textContent = "Falta el nombre."; $("ap-nombre").focus(); return; }
    const cu = leerCumple("ap-cumple-dia", "ap-cumple-mes");
    if (cu.error) { $("ap-error").textContent = cu.error; $(cu.foco).focus(); return; }
    const hora = $("ap-hora").value;
    const { dia, listo } = anotar;
    accion(() => B.rpc("anotar_prueba", { p_nombre: nombre, p_celular: cel, p_inicio: B.momento(dia, hora),
      p_apellido: $("ap-apellido").value.trim() || null, p_notas: $("ap-notas").value.trim() || null, p_cumple_dia: cu.dia, p_cumple_mes: cu.mes }),
    (id) => {
      $("dlg-prueba").close();
      if (listo) setTimeout(() => listo(id));
      return "Anotada: " + nombre + (dia === T.iso(ahora) ? "" : " el " + T.diaCorto.format(fecha(dia))) + " a las " + hora + ".";
    },
    (msg) => { $("ap-error").textContent = msg; });
  });

  // Los campos de código se escriben solos con el formato 1 000 017.
  document.addEventListener("input", (e) => {
    if (!e.target.classList.contains("campo-codigo")) return;
    e.target.value = T.verCodigo(e.target.value.replace(/\D/g, "").slice(0, 7));
  });
  // Cualquier botón con data-cerrar cierra su hoja.
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-cerrar]")) e.target.closest("dialog").close();
  });

  // ── Cabecera: el nombre de quien inició sesión abre el menú (Hoy, Inventario, Agenda y Salir; 20/12/2026; Configuración, 28/12/2026)
  // y, en modo demostración, el aviso y "Cargar demostración para hoy" ──
  const PAGINAS = [["hoy.html", "Hoy", "sol"], ["inventario.html", "Inventario", "percha"], ["agenda.html", "Agenda", "calendario"],
    ["configuracion.html", "Configuración", "ajustes"]];
  function pintarCabecera() {
    const yo = $("yo");
    const actual = location.pathname.split("/").pop() || "hoy.html";
    if (yo) yo.innerHTML = `<div class="menu-yo">
      <button type="button" class="menu-yo__boton" id="menu-yo-boton" aria-expanded="false" aria-controls="menu-yo">
        <span class="yo__nombre">${T.esc(datos.yo.nombre)}</span><span class="menu-yo__flecha" aria-hidden="true"></span>
      </button>
      <nav class="menu-yo__lista" id="menu-yo" aria-label="Pantallas" hidden>
        ${PAGINAS.map(([href, texto, ic]) => `<a href="${href}" data-ic="${ic}"${href === actual ? ' aria-current="page"' : ""}>${texto}</a>`).join("")}
        <button type="button" id="salir" data-ic="salir">Salir</button>
      </nav>
    </div>`;
    const nota = $("nota-demo");
    if (nota) nota.hidden = !datos.modoDemo;
    const cargar = $("cargar-demo");
    if (cargar) cargar.hidden = !(datos.modoDemo && datos.esAdmin);
  }
  // El menú se abre y se cierra con el nombre; se cierra también al tocar afuera o con Escape.
  function abrirMenu(abrir) {
    const boton = $("menu-yo-boton");
    if (!boton) return;
    boton.setAttribute("aria-expanded", String(abrir));
    $("menu-yo").hidden = !abrir;
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("#menu-yo-boton")) abrirMenu($("menu-yo").hidden);
    else if (!e.target.closest("#menu-yo")) abrirMenu(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !$("menu-yo") || $("menu-yo").hidden) return;
    abrirMenu(false);
    $("menu-yo-boton").focus();
  });
  document.addEventListener("click", (e) => {
    if (e.target.closest("#salir")) B.salir();
    if (e.target.closest("#cargar-demo")) {
      if (!confirm("Se borran los datos de demostración (los que tienen la marca «Demo») y se vuelven a cargar, con fechas alrededor de hoy. Los datos reales no se tocan. ¿Seguimos?")) return;
      accion(() => B.rpc("cargar_demo", { p: B.aDemo(DIA) }), (r) => r + ".");
    }
  });

  // Las pantallas esperan a tener los datos: TayaDatos.listo.then(() => { … }).
  const listo = B.listo.then(() => { pintarCabecera(); });

  window.TayaDatos = {
    ahora, DIA, HOY, notaCerrado, esHoyReal: T.mismaFecha(DIA, ahora), PROXIMO: T.siguienteDiaAbierto(DIA), DIAS_TINTORERIA,
    datos, listo, accion, pantalla, guardarTextos, base: B, fecha, clienta, prenda, prendaPorCodigo, nombreCompleto, compromisos, enAlquileres, chocaFechas, regalosDe, cambiarEstado,
    tintoreriaAtrasada, textoTintoreria, apartadaPara, fueraDelLocal, NOMBRE_ESTADO, avisar, avisarError, fotoHtml, botonesFoto, fotoDe, revisarFoto, limpiarFoto, limpiarDetalles, detallesDe, detallesHtml, fotoDePrendaEn, verCumple, avisoCumple, llenarCumple, leerCumple,
    debeAlquiler, debeClienta, verDebe, avisoDebe, marcaDemo, nombreEnAlquiler, get LUGARES_POR_TURNO() { return config().probadores; }, pruebasDelDia, turnosDelDia, textoBloqueo, abrirAnotar, abrirCrearCliente, vinoCon,
    prendaPorCodigoAnterior, problemaCodigoAnterior, anterioresHtml, avisoReemplazadaHtml, botonCambiarGrifa, mostrarEtiqueta, etiquetaImpresa,
    marcarEtiquetaImpresa,
  };
})();
