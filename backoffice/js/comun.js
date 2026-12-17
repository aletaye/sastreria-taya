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
    catch (e) { ok = false; (enError || avisar)(e.message); }
    try { await B.recargar(); } catch (e) { if (ok) avisar(e.message); }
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
  function avisar(texto) {
    const f = $("flotante");
    f.innerHTML = `<span class="flotante__texto">${T.esc(texto)}</span><button type="button" class="flotante__cerrar" aria-label="Cerrar aviso">&times;</button>`;
    f.classList.add("visible");
  }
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
  function pintarSelectorFoto(el) {
    const f = fotos.get(el);
    el.innerHTML = (f ? `<img class="foto-elegir__vista" src="${f.vista}" alt="Foto elegida">` : "")
      + `<div class="foto-elegir__botones">${f ? botonesFoto("Cambiar foto") + '<button type="button" class="boton boton--texto boton--chico" data-quitar-foto>Quitar</button>' : botonesFoto()}</div>`
      + (f && f.aviso ? `<p class="foto-elegir__aviso" role="status">${f.aviso}</p>`
        : f ? "" : '<p class="ayuda ayuda--chica foto-elegir__consejo">Vertical, con la prenda entera y fondo liso: así se verá bien en el catálogo de la web.</p>');
  }
  // La foto elegida en un formulario: { vista, grande, mini, aviso } o null. Se sube al guardar.
  const fotoDe = (el) => fotos.get(el) || null;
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
  // Agregar o cambiar la foto de una prenda ya dada de alta (<div data-foto-prenda="id"> con botonesFoto dentro):
  // se sube a Storage y se guarda en prendas.foto_url.
  function fotoDePrendaEn(contenedor, alTerminar) {
    contenedor.addEventListener("change", async (e) => {
      const caja = e.target.closest("[data-foto-prenda]");
      if (!caja || e.target.type !== "file") return;
      const p = prenda(caja.dataset.fotoPrenda);
      let f;
      try { f = await leerFoto(e.target.files[0]); } catch (err) { return avisar("No se pudo leer esa foto. Probá con otra."); }
      avisar("Subiendo la foto…");
      const ok = await accion(async () => B.actualizar("prendas", p.id, { foto_url: await B.subirFoto(p.codigo, f) }),
        "Foto guardada: " + T.verCodigo(p.codigo) + " · " + p.nombre + "." + (f.aviso ? " " + f.aviso : ""));
      if (ok) alTerminar(prenda(p.id));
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

  // ── Cabecera: quién inició sesión, "Salir" y, en modo demostración, el aviso y "Cargar demostración para hoy" ──
  function pintarCabecera() {
    const yo = $("yo");
    if (yo) yo.innerHTML = `<span class="yo__nombre">${T.esc(datos.yo.nombre)}</span> <button type="button" class="boton boton--texto boton--chico" id="salir">Salir</button>`;
    const nota = $("nota-demo");
    if (nota) nota.hidden = !datos.modoDemo;
    const cargar = $("cargar-demo");
    if (cargar) cargar.hidden = !(datos.modoDemo && datos.esAdmin);
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("#salir")) B.salir();
    if (e.target.closest("#cargar-demo")) {
      if (!confirm("Se borran TODOS los datos (clientas, prendas, pruebas, alquileres y mensajes, también las reservas que llegaron de Cal.com) y se cargan los de demostración, con fechas alrededor de hoy. ¿Seguimos?")) return;
      accion(() => B.rpc("cargar_demo", { p: B.aDemo(DIA) }), (r) => r + ".");
    }
  });

  // Las pantallas esperan a tener los datos: TayaDatos.listo.then(() => { … }).
  const listo = B.listo.then(() => { pintarCabecera(); });

  window.TayaDatos = {
    ahora, DIA, HOY, notaCerrado, esHoyReal: T.mismaFecha(DIA, ahora), PROXIMO: T.siguienteDiaAbierto(DIA), DIAS_TINTORERIA,
    datos, listo, accion, pantalla, guardarTextos, base: B, fecha, clienta, prenda, prendaPorCodigo, nombreCompleto, compromisos, chocaFechas, regalosDe, cambiarEstado,
    tintoreriaAtrasada, textoTintoreria, apartadaPara, fueraDelLocal, NOMBRE_ESTADO, avisar, fotoHtml, botonesFoto, fotoDe, revisarFoto, limpiarFoto, fotoDePrendaEn, verCumple, avisoCumple, llenarCumple, leerCumple,
    debeAlquiler, debeClienta, verDebe, avisoDebe,
  };
})();
