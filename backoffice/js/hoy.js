/* Sastrería Taya — pantalla "Hoy" (prototipo con datos de prueba).
   Cada acción imita una función de supabase/001_esquema.sql:
     anotar prueba → anotar_prueba · alquilar → crear_alquiler · ajuste hecho → marcar_ajuste
     entregar → entregar_alquiler · recibir → registrar_devolucion · volvió → volver_de_tintoreria
   Los mensajes siguen las reglas de la vista avisos_de_hoy. */
(function () {
  "use strict";
  const T = window.Taya;
  const $ = (id) => document.getElementById(id);

  // En modo prueba, WhatsApp se abre SIN número: así nunca le escribimos a un desconocido.
  const MODO_PRUEBA = true;
  const LUGARES_POR_TURNO = 2;
  const HORARIO = [["10:00", "12:00"], ["16:00", "19:30"]];
  const DURACION = 30;
  const DIAS_TINTORERIA = 2;

  // ── El día que se muestra: hoy, o el próximo día abierto si hoy el local cierra ──
  const ahora = new Date();
  let DIA = new Date(ahora); DIA.setHours(0, 0, 0, 0);
  let notaCerrado = "";
  if (!T.estaAbierto(DIA)) {
    const cerrado = DIA;
    DIA = T.siguienteDiaAbierto(DIA);
    notaCerrado = "Hoy " + T.diaCorto.format(cerrado) + " el local está cerrado. Te mostramos el " + T.diaCorto.format(DIA) + ".";
  }
  const esHoyReal = T.mismaFecha(DIA, ahora);
  const PROXIMO = T.siguienteDiaAbierto(DIA);
  const HOY = T.iso(DIA);
  const fecha = (s) => new Date(s + "T00:00:00");
  const horaAhora = () => new Date().toTimeString().slice(0, 5);

  // ── Datos: se guardan enteros en este navegador (try/catch: puede no haber almacenamiento) ──
  const CLAVE = "taya-hoy:v2:" + HOY;
  let datos = null;
  try { datos = JSON.parse(localStorage.getItem(CLAVE)); } catch (e) { /* sin almacenamiento */ }
  if (!datos || datos.version !== 2) datos = window.crearDatosDePrueba(DIA);
  const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(datos)); } catch (e) { /* nada */ } };
  let quien = "María";
  try { quien = localStorage.getItem("taya-hoy:quien") || quien; } catch (e) { /* nada */ }

  const clienta = (id) => datos.clientas.find((c) => c.id === id);
  const prenda = (id) => datos.prendas.find((p) => p.id === id);
  const nombreCompleto = (c) => c.nombre + (c.apellido ? " " + c.apellido : "");
  const pagado = (a) => a.pagos.reduce((s, p) => s + p.monto, 0);
  const saldo = (a) => a.precio - pagado(a);
  const nuevoId = (letra) => letra + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const esc = T.esc;

  // ── Utilidades de pantalla ──
  let temporizador = 0;
  function avisar(texto) {
    const f = $("flotante");
    f.textContent = texto;
    f.classList.add("visible");
    clearTimeout(temporizador);
    temporizador = setTimeout(() => f.classList.remove("visible"), 3500);
  }
  const fotoHtml = (p, clase) => p.foto
    ? `<img class="${clase}" src="${esc(p.foto)}" alt="" loading="lazy" data-foto>`
    : `<span class="${clase} foto--falta">${clase === "mini" ? "Sin foto" : "Foto pendiente"}</span>`;
  // Si una foto no carga (por ejemplo, una sacada en otra sesión), se muestra "Foto pendiente".
  document.addEventListener("error", (e) => {
    const img = e.target;
    if (img.tagName === "IMG" && "foto" in img.dataset) {
      const s = document.createElement("span");
      s.className = img.className + " foto--falta";
      s.textContent = img.classList.contains("mini") ? "Sin foto" : "Foto pendiente";
      img.replaceWith(s);
    }
  }, true);
  // Los campos de código se escriben solos con el formato 1 000 017.
  document.addEventListener("input", (e) => {
    if (!e.target.classList.contains("campo-codigo")) return;
    const solo = e.target.value.replace(/\D/g, "").slice(0, 7);
    e.target.value = T.verCodigo(solo);
  });

  // ── Cabecera ──
  const tituloDia = T.diaLargo.format(DIA).replace(",", "");
  $("fecha").textContent = tituloDia.charAt(0).toUpperCase() + tituloDia.slice(1);
  if (notaCerrado) { $("cerrado").textContent = notaCerrado; $("cerrado").hidden = false; }
  $("quien").value = quien;
  $("quien").addEventListener("change", (e) => {
    quien = e.target.value;
    try { localStorage.setItem("taya-hoy:quien", quien); } catch (err) { /* nada */ }
    pintarMensajes();
  });
  $("reiniciar").addEventListener("click", () => {
    try { localStorage.removeItem(CLAVE); } catch (e) { /* nada */ }
    location.reload();
  });

  // ══════════════ Mensajes ══════════════
  function calcularAvisos() {
    const registrado = (tipo, ref, soloHoy) => datos.avisos.some((r) => r.tipo === tipo && r.referencia === ref && (!soloHoy || r.paraDia === HOY));
    const lista = [];
    for (const t of datos.pruebas) {
      if (t.estado === "agendada" && t.fecha === T.iso(PROXIMO) && !registrado("recordatorio_prueba", t.id))
        lista.push({ tipo: "recordatorio_prueba", ref: t.id, clienta: t.clienta, fecha: t.fecha, hora: t.hora });
    }
    for (const a of datos.alquileres) {
      const items = a.items.map((i) => prenda(i.prenda).nombre);
      if (a.estado === "listo" && !registrado("prenda_lista", a.id))
        lista.push({ tipo: "prenda_lista", ref: a.id, clienta: a.clienta, fecha: a.retiro, items });
      if (a.estado === "retirado" && a.devolucion === T.iso(PROXIMO) && !registrado("recordatorio_devolucion", a.id))
        lista.push({ tipo: "recordatorio_devolucion", ref: a.id, clienta: a.clienta, fecha: a.devolucion, items });
      if (a.estado === "retirado" && a.devolucion < HOY && !registrado("devolucion_atrasada", a.id, true))
        lista.push({ tipo: "devolucion_atrasada", ref: a.id, clienta: a.clienta, fecha: a.devolucion, items });
    }
    // Lo más urgente primero.
    const orden = ["devolucion_atrasada", "prenda_lista", "recordatorio_devolucion", "recordatorio_prueba"];
    lista.sort((a, b) => orden.indexOf(a.tipo) - orden.indexOf(b.tipo));
    return lista.map((v) => Object.assign(v, { clave: v.tipo + ":" + v.ref }));
  }

  function textoBase(v) {
    const f = fecha(v.fecha);
    return T.rellenar(datos.plantillas[v.tipo].texto, {
      nombre: clienta(v.clienta).nombre, quien, hora: v.hora || "",
      prenda: v.items ? T.listaPrendas(v.items) : "",
      dia: v.tipo === "devolucion_atrasada" ? "el " + T.diaCorto.format(f) : T.cuando(f, DIA),
      retiro: T.cuando(f, DIA),
    });
  }
  const textoDe = (v) => datos.textos[v.clave] ?? textoBase(v);
  const enlaceWhatsApp = (v, texto) =>
    "https://wa.me/" + (MODO_PRUEBA ? "" : clienta(v.clienta).celular.replace(/\D/g, "")) + "?text=" + encodeURIComponent(texto);

  function detalle(v) {
    const f = fecha(v.fecha);
    if (v.tipo === "recordatorio_prueba") return "Prueba " + T.cuando(f, DIA) + " a las " + v.hora;
    if (v.tipo === "prenda_lista") return "Retira " + T.cuando(f, DIA) + " · " + v.items.join(", ");
    if (v.tipo === "recordatorio_devolucion") return "Devuelve " + T.cuando(f, DIA) + " · " + v.items.join(", ");
    const dias = T.diasEntre(f, DIA);
    return "Era para el " + T.diaCorto.format(f) + " (" + dias + (dias === 1 ? " día" : " días") + " de atraso) · " + v.items.join(", ");
  }

  function pintarMensajes(enfocarSiguiente) {
    const pendientes = calcularAvisos();
    const resueltos = datos.avisos.filter((r) => r.paraDia === HOY);
    const enviados = resueltos.filter((r) => r.estado === "enviado").length;

    $("lista-mensajes").innerHTML = pendientes.map((v) => {
      const c = clienta(v.clienta);
      const texto = textoDe(v);
      return `<li class="msj" data-clave="${esc(v.clave)}" tabindex="-1">
        <span class="etiqueta etiqueta--${v.tipo}">${esc(datos.plantillas[v.tipo].titulo)}</span>
        <p class="msj__persona"><strong>${esc(nombreCompleto(c))}</strong> <span class="tel">${esc(T.celularLocal(c.celular))}</span></p>
        <p class="msj__detalle">${esc(detalle(v))}</p>
        <label class="sr" for="txt-${esc(v.clave)}">Mensaje para ${esc(c.nombre)}</label>
        <textarea id="txt-${esc(v.clave)}" class="msj__texto" rows="5">${esc(texto)}</textarea>
        <div class="msj__acciones">
          <a class="boton boton--wa" data-accion="abrir" href="${esc(enlaceWhatsApp(v, texto))}" target="_blank" rel="noopener">Abrir WhatsApp</a>
          ${v.clave in datos.textos ? '<button type="button" class="boton boton--texto" data-accion="original">Volver al texto original</button>' : ""}
          <button type="button" class="boton boton--texto" data-accion="omitir">No mandar</button>
        </div>
        <div class="msj__confirmar" hidden>
          <p>¿Lo mandaste?</p>
          <button type="button" class="boton boton--oscuro" data-accion="enviado">Sí, mandado</button>
          <button type="button" class="boton boton--borde" data-accion="todavia">Todavía no</button>
        </div>
      </li>`;
    }).join("");

    $("mensajes-vacio").hidden = pendientes.length > 0;
    const total = pendientes.length + resueltos.length;
    $("progreso").textContent = total ? enviados + " de " + total + " mandados" : "";
    $("n-mensajes").textContent = pendientes.length || "";
    $("mandados").hidden = resueltos.length === 0;
    $("n-mandados").textContent = "(" + resueltos.length + ")";
    $("lista-mandados").innerHTML = resueltos.map((r, i) => {
      const que = r.estado === "enviado" ? "mandado por " + r.quien + " a las " + r.hora : "no se mandó (" + r.quien + ")";
      return `<li data-i="${datos.avisos.indexOf(r)}">
        <span><strong>${esc(nombreCompleto(clienta(r.clienta)))}</strong> · ${esc(datos.plantillas[r.tipo].titulo)} · ${esc(que)}</span>
        <button type="button" class="boton boton--texto" data-accion="deshacer">Deshacer</button>
      </li>`;
    }).join("");

    if (enfocarSiguiente) ($("lista-mensajes").querySelector(".msj") || $("mensajes-titulo")).focus();
  }

  const avisoPorClave = (clave) => calcularAvisos().find((v) => v.clave === clave);
  $("lista-mensajes").addEventListener("input", (e) => {
    if (!e.target.matches("textarea")) return;
    const li = e.target.closest(".msj");
    const v = avisoPorClave(li.dataset.clave);
    datos.textos[v.clave] = e.target.value;
    guardar();
    li.querySelector('[data-accion="abrir"]').href = enlaceWhatsApp(v, e.target.value);
  });
  $("lista-mensajes").addEventListener("click", (e) => {
    const control = e.target.closest("[data-accion]");
    if (!control) return;
    const li = control.closest(".msj");
    const v = avisoPorClave(li.dataset.clave);
    const confirmar = li.querySelector(".msj__confirmar");
    switch (control.dataset.accion) {
      case "abrir": confirmar.hidden = false; break; // al volver de WhatsApp, preguntamos si se mandó
      case "todavia": confirmar.hidden = true; li.querySelector('[data-accion="abrir"]').focus(); break;
      case "enviado":
      case "omitir":
        datos.avisos.push({ tipo: v.tipo, referencia: v.ref, clienta: v.clienta, paraDia: HOY, quien, hora: horaAhora(),
          estado: control.dataset.accion === "enviado" ? "enviado" : "omitido", texto: textoDe(v) });
        guardar(); pintarMensajes(true); break;
      case "original":
        delete datos.textos[v.clave]; guardar(); pintarMensajes(); break;
    }
  });
  $("lista-mandados").addEventListener("click", (e) => {
    if (!e.target.closest('[data-accion="deshacer"]')) return;
    datos.avisos.splice(Number(e.target.closest("li").dataset.i), 1);
    guardar(); pintarMensajes(); $("mensajes-titulo").focus();
  });

  // ══════════════ Pruebas por turno ══════════════
  function turnosDelDia() {
    const lista = [];
    const aMin = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
    const aHora = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
    for (const [desde, hasta] of HORARIO) {
      for (let m = aMin(desde); m + DURACION <= aMin(hasta); m += DURACION) lista.push({ hora: aHora(m), inicio: m, fin: m + DURACION });
    }
    return lista;
  }
  const pruebasDeHoy = () => datos.pruebas.filter((t) => t.fecha === HOY && t.estado !== "cancelada");
  const alquilerDePrueba = (t) => datos.alquileres.find((a) => a.prueba === t.id);

  function pintarPruebas() {
    const deHoy = pruebasDeHoy();
    const minutosAhora = ahora.getHours() * 60 + ahora.getMinutes();
    let libres = 0;
    $("turnos").innerHTML = turnosDelDia().map((tu) => {
      const gente = deHoy.filter((t) => t.hora === tu.hora);
      const vacios = Math.max(0, LUGARES_POR_TURNO - gente.length);
      libres += vacios;
      const clase = !esHoyReal ? "" : tu.fin <= minutosAhora ? " turno--pasado" : tu.inicio <= minutosAhora ? " turno--ahora" : "";
      const lugares = gente.map((t, i) => {
        const c = clienta(t.clienta);
        const alq = alquilerDePrueba(t);
        const marcas = [
          i >= LUGARES_POR_TURNO ? '<span class="marca">Extra</span>' : "",
          t.origen === "local" ? '<span class="marca">Anotada en el local</span>' : "",
        ].join("");
        let acciones;
        if (alq) acciones = `<p class="lugar__hecho">Alquiló · ${alq.items.length === 1 ? "1 prenda" : alq.items.length + " prendas"} en la trastienda</p>`;
        else acciones = `<div class="segmento" role="group" aria-label="¿Vino ${esc(c.nombre)}?">
            <button type="button" data-marca="vino" aria-pressed="${t.estado === "vino"}">Vino</button>
            <button type="button" data-marca="no_vino" aria-pressed="${t.estado === "no_vino"}">No vino</button>
          </div>
          ${t.estado === "vino" ? '<button type="button" class="boton boton--oscuro boton--chico" data-alquilar>Eligió prenda</button>' : ""}`;
        return `<li class="lugar" data-id="${t.id}">
          <div class="lugar__datos">
            <strong>${esc(nombreCompleto(c))}</strong>
            <span class="tel">${esc(T.celularLocal(c.celular))}</span>
            ${t.notas ? `<span class="lugar__nota">${esc(t.notas)}</span>` : ""}
            ${marcas ? `<span class="lugar__marcas">${marcas}</span>` : ""}
          </div>
          <div class="lugar__acciones">${acciones}</div>
        </li>`;
      }).join("");
      const libre = vacios
        ? `<li class="lugar lugar--libre"><button type="button" data-anotar="${tu.hora}">${vacios === LUGARES_POR_TURNO ? "Turno libre" : "1 lugar libre"} · <span>Anotar</span></button></li>`
        : "";
      return `<li class="turno${clase}">
        <span class="turno__hora">${tu.hora}${clase.includes("ahora") ? ' <span class="turno__ahora">ahora</span>' : ""}</span>
        <ul class="turno__lugares" role="list">${lugares}${libre}</ul>
      </li>`;
    }).join("");
    $("pruebas-resumen").textContent = deHoy.length + (deHoy.length === 1 ? " agendada" : " agendadas") + " · " + libres + (libres === 1 ? " lugar libre" : " lugares libres");
    $("n-pruebas").textContent = deHoy.length || "";
  }

  $("turnos").addEventListener("click", (e) => {
    const lugar = e.target.closest(".lugar[data-id]");
    const marca = e.target.closest("[data-marca]");
    if (marca) {
      const t = datos.pruebas.find((x) => x.id === lugar.dataset.id);
      t.estado = t.estado === marca.dataset.marca ? "agendada" : marca.dataset.marca;
      guardar(); pintarPruebas();
      $("turnos").querySelector(`[data-id="${t.id}"] [data-marca="${marca.dataset.marca}"]`)?.focus();
      if (t.estado === "vino") avisar("Si eligió una prenda, tocá «Eligió prenda».");
    }
    if (e.target.closest("[data-alquilar]")) abrirAlquiler(lugar.dataset.id);
  });

  // ── Anotar una prueba en el local ──
  function normalizarCelular(texto) {
    let n = String(texto).replace(/\D/g, "");
    if (n.startsWith("598")) n = n.slice(3);
    if (n.startsWith("0")) n = n.slice(1);
    return /^9\d{7}$/.test(n) ? "+598" + n : null; // celulares de Uruguay: 09X XXX XXX
  }
  const dlgPrueba = $("dlg-prueba");
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-anotar]");
    if (!b) return;
    const deHoy = pruebasDeHoy();
    const turnos = turnosDelDia();
    const minutosAhora = ahora.getHours() * 60 + ahora.getMinutes();
    const sugerido = b.dataset.anotar || (esHoyReal ? (turnos.find((t) => t.fin > minutosAhora) || turnos[0]).hora : turnos[0].hora);
    $("ap-hora").innerHTML = turnos.map((tu) => {
      const ocupados = deHoy.filter((t) => t.hora === tu.hora).length;
      const libres = LUGARES_POR_TURNO - ocupados;
      const texto = libres > 0 ? (libres === 1 ? "1 lugar libre" : libres + " lugares libres") : "lleno, entra como extra";
      return `<option value="${tu.hora}"${tu.hora === sugerido ? " selected" : ""}>${tu.hora} · ${texto}</option>`;
    }).join("");
    $("form-prueba").reset();
    $("ap-hora").value = sugerido;
    $("ap-existe").textContent = "";
    $("ap-error").textContent = "";
    dlgPrueba.showModal();
    $("ap-celular").focus();
  });
  $("ap-celular").addEventListener("input", (e) => {
    const cel = normalizarCelular(e.target.value);
    const c = cel && datos.clientas.find((x) => x.celular === cel);
    $("ap-existe").textContent = c ? "Ya es clienta: " + nombreCompleto(c) + "." : "";
    if (c) { $("ap-nombre").value = c.nombre; $("ap-apellido").value = c.apellido || ""; }
  });
  $("form-prueba").addEventListener("submit", (e) => {
    e.preventDefault();
    const cel = normalizarCelular($("ap-celular").value);
    const nombre = $("ap-nombre").value.trim();
    if (!cel) { $("ap-error").textContent = "Revisá el celular: tiene que ser como 099 123 456."; $("ap-celular").focus(); return; }
    if (!nombre) { $("ap-error").textContent = "Falta el nombre."; $("ap-nombre").focus(); return; }
    let c = datos.clientas.find((x) => x.celular === cel);
    if (!c) {
      c = { id: nuevoId("c"), nombre, apellido: $("ap-apellido").value.trim() || null, celular: cel };
      datos.clientas.push(c);
    }
    const t = { id: nuevoId("t"), clienta: c.id, fecha: HOY, hora: $("ap-hora").value, estado: "agendada", origen: "local", notas: $("ap-notas").value.trim() };
    datos.pruebas.push(t);
    guardar(); dlgPrueba.close(); pintarTodo();
    avisar("Anotada: " + nombreCompleto(c) + " a las " + t.hora + ".");
    $("turnos").querySelector(`[data-id="${t.id}"] button`)?.focus();
  });

  // ══════════════ Alquiler al terminar la prueba ══════════════
  const dlgAlq = $("dlg-alquiler");
  let borrador = null; // { prueba, items: [{ prenda | nueva, arreglos }] }

  function abrirAlquiler(pruebaId) {
    const t = datos.pruebas.find((x) => x.id === pruebaId);
    borrador = { prueba: t, items: [] };
    $("form-alquiler").reset();
    $("al-clienta").textContent = nombreCompleto(clienta(t.clienta));
    $("al-codigo-error").textContent = "";
    $("al-error").textContent = "";
    $("al-nueva").hidden = true;
    $("al-nueva-abrir").setAttribute("aria-expanded", "false");
    // La ocasión, si vino escrita en la reserva ("Ocasión: Casamiento").
    const ocasion = /Ocasión: ([^.]+)/.exec(t.notas || "");
    if (ocasion) $("al-evento").value = [...$("al-evento").options].some((o) => o.value === ocasion[1]) ? ocasion[1] : "";
    pintarBorrador();
    dlgAlq.showModal();
    $("al-codigo").focus();
  }

  // ¿La prenda ya está comprometida? (alquileres activos que la incluyen)
  const compromisos = (p) => datos.alquileres.filter((a) => ["reservado", "listo", "retirado"].includes(a.estado) && a.items.some((i) => i.prenda === p.id));

  function pintarBorrador() {
    $("al-prendas").innerHTML = borrador.items.map((it, i) => {
      const p = it.prenda ? prenda(it.prenda) : it.nueva;
      const ocupada = it.prenda ? compromisos(p) : [];
      const nota = ocupada.length
        ? `<span class="al-prenda__nota">Ojo: ${ocupada.map((a) => (a.estado === "retirado" ? "afuera hasta " : "reservada del ") + T.diaCorto.format(fecha(a.estado === "retirado" ? a.devolucion : a.retiro))).join("; ")}. Se controla al guardar.</span>`
        : "";
      return `<li class="al-prenda" data-i="${i}">
        ${fotoHtml(p, "al-prenda__foto")}
        <div class="al-prenda__datos">
          <p><span class="codigo">${it.prenda ? T.verCodigo(p.codigo) : "Código nuevo " + T.verCodigo(it.nueva.codigo)}</span>${it.nueva ? ' <span class="marca">Alta nueva</span>' : ""}</p>
          <p>${esc(p.nombre)}</p>
          ${nota}
          <label class="sr" for="al-aj-${i}">Ajustes para ${esc(p.nombre)}</label>
          <input id="al-aj-${i}" type="text" class="al-prenda__ajuste" placeholder="Ajustes (si hace falta)" value="${esc(it.arreglos)}" autocomplete="off">
        </div>
        <button type="button" class="boton boton--texto" data-quitar>Quitar</button>
      </li>`;
    }).join("");
  }

  $("al-agregar").addEventListener("click", agregarPorCodigo);
  $("al-codigo").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); agregarPorCodigo(); } });
  function agregarPorCodigo() {
    const r = T.revisarCodigo($("al-codigo").value);
    const err = $("al-codigo-error");
    if (!r.ok) {
      err.textContent = r.problema === "control" ? "Ese código no existe: revisá los números." : "El código tiene 7 números.";
      $("al-codigo").setAttribute("aria-invalid", "true");
      return;
    }
    const p = datos.prendas.find((x) => x.codigo === r.codigo);
    if (!p) { err.textContent = "No hay ninguna prenda con ese código. Si es nueva, usá «Es una prenda nueva»."; return; }
    if (borrador.items.some((i) => i.prenda === p.id)) { err.textContent = "Esa prenda ya está en la lista."; return; }
    if (p.estado === "baja" || p.estado === "arreglo") { err.textContent = "Esa prenda no se puede alquilar ahora (" + NOMBRE_ESTADO[p.estado].toLowerCase() + ")."; return; }
    err.textContent = "";
    $("al-codigo").removeAttribute("aria-invalid");
    $("al-codigo").value = "";
    borrador.items.push({ prenda: p.id, arreglos: "" });
    pintarBorrador();
    $("al-prendas").querySelector(`[data-i="${borrador.items.length - 1}"] input`).focus();
  }
  $("al-prendas").addEventListener("input", (e) => {
    const li = e.target.closest(".al-prenda");
    if (li) borrador.items[Number(li.dataset.i)].arreglos = e.target.value;
  });
  $("al-prendas").addEventListener("click", (e) => {
    if (!e.target.closest("[data-quitar]")) return;
    borrador.items.splice(Number(e.target.closest(".al-prenda").dataset.i), 1);
    pintarBorrador();
    $("al-codigo").focus();
  });
  $("al-nueva-abrir").addEventListener("click", (e) => {
    const abierto = $("al-nueva").hidden;
    $("al-nueva").hidden = !abierto;
    e.target.setAttribute("aria-expanded", String(abierto));
    if (abierto) $("al-nueva-nombre").focus();
  });
  $("al-nueva-agregar").addEventListener("click", () => {
    const nombre = $("al-nueva-nombre").value.trim();
    if (!nombre) { $("al-nueva-nombre").focus(); $("al-codigo-error").textContent = "Escribí el nombre de la prenda nueva."; return; }
    const archivo = $("al-nueva-foto").files[0];
    // El código se reserva al guardar; acá mostramos el que le va a tocar.
    const yaNuevas = borrador.items.filter((i) => i.nueva).length;
    borrador.items.push({
      nueva: { nombre, area: $("al-nueva-area").value, foto: archivo ? URL.createObjectURL(archivo) : null, codigo: T.crearCodigo(datos.siguienteNumero + yaNuevas) },
      arreglos: "",
    });
    $("al-nueva-nombre").value = ""; $("al-nueva-foto").value = "";
    $("al-nueva").hidden = true; $("al-nueva-abrir").setAttribute("aria-expanded", "false");
    $("al-codigo-error").textContent = "";
    pintarBorrador();
  });

  // Con el día de la fiesta: retira el día hábil anterior (nunca antes de hoy) y devuelve el lunes siguiente.
  $("al-fecha-evento").addEventListener("change", (e) => {
    if (!e.target.value) return;
    const ev = fecha(e.target.value);
    let retiro = T.sumarDias(ev, -1);
    while (!T.estaAbierto(retiro)) retiro = T.sumarDias(retiro, -1);
    if (retiro < DIA) retiro = DIA;
    let devolucion = T.sumarDias(ev, ((8 - ev.getDay()) % 7) || 7);
    if (!T.estaAbierto(devolucion)) devolucion = T.siguienteDiaAbierto(devolucion);
    $("al-retiro").value = T.iso(retiro);
    $("al-devolucion").value = T.iso(devolucion);
  });

  const leerPesos = (id) => Number($(id).value.replace(/\D/g, "") || 0);
  $("form-alquiler").addEventListener("submit", (e) => {
    e.preventDefault();
    const error = (msg, foco) => { $("al-error").textContent = msg; if (foco) $(foco).focus(); };
    const retiro = $("al-retiro").value, devolucion = $("al-devolucion").value;
    const precio = leerPesos("al-precio"), sena = leerPesos("al-sena");
    if (!borrador.items.length) return error("Agregá al menos una prenda.", "al-codigo");
    if (!retiro || !devolucion) return error("Faltan las fechas de retiro y devolución.", retiro ? "al-devolucion" : "al-retiro");
    if (devolucion < retiro) return error("La devolución no puede ser antes del retiro.", "al-devolucion");
    // Igual que crear_alquiler: la prenda no puede estar comprometida en fechas que se pisan (contando tintorería).
    for (const it of borrador.items.filter((i) => i.prenda)) {
      const p = prenda(it.prenda);
      const choca = compromisos(p).find((a) => retiro <= T.iso(T.sumarDias(fecha(a.devolucion), DIAS_TINTORERIA)) && a.retiro <= devolucion);
      if (choca) return error("La prenda " + T.verCodigo(p.codigo) + " ya está alquilada a " + nombreCompleto(clienta(choca.clienta)) + " en esas fechas.");
    }
    if (!precio) return error("Falta el precio total.", "al-precio");
    if (!sena) return error("Falta la seña: es obligatoria para apartar la prenda.", "al-sena");
    if (sena > precio) return error("La seña no puede ser mayor que el precio.", "al-sena");

    const t = borrador.prueba;
    const items = borrador.items.map((it) => {
      let id = it.prenda;
      if (it.nueva) {
        id = nuevoId("p");
        datos.prendas.push({ id, nombre: it.nueva.nombre, area: it.nueva.area, foto: it.nueva.foto, codigoViejo: null,
          codigo: T.crearCodigo(datos.siguienteNumero++), estado: "en_trastienda", disponibleDesde: null });
      } else {
        const p = prenda(id);
        if (p.estado === "disponible" || p.estado === "tintoreria") Object.assign(p, { estado: "en_trastienda", disponibleDesde: null });
      }
      return { prenda: id, arreglos: it.arreglos.trim(), hechos: false };
    });
    const conAjustes = items.some((i) => i.arreglos);
    const a = { id: nuevoId("a"), clienta: t.clienta, prueba: t.id, items, estado: conAjustes ? "reservado" : "listo",
      retiro, devolucion, precio, evento: $("al-evento").value || null, pagos: [{ monto: sena, tipo: "sena", medio: $("al-medio").value }] };
    datos.alquileres.push(a);
    t.estado = "vino";
    if (!conAjustes) datos.avisos.push({ tipo: "prenda_lista", referencia: a.id, clienta: a.clienta, paraDia: "", quien, hora: horaAhora(), estado: "omitido", texto: "Sin ajustes" });
    guardar(); dlgAlq.close(); pintarTodo();
    const nuevas = items.filter((i) => borrador.items[items.indexOf(i)].nueva).map((i) => T.verCodigo(prenda(i.prenda).codigo));
    avisar("Alquiler guardado." + (nuevas.length ? " Código para la grifa: " + nuevas.join(", ") + "." : "") + " Está en la trastienda.");
  });

  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-cerrar]")) e.target.closest("dialog").close();
  });

  // ══════════════ Retiros, devoluciones, trastienda y tintorería ══════════════
  const NOMBRE_ESTADO = { disponible: "Disponible", en_trastienda: "En trastienda", alquilada: "Alquilada", tintoreria: "En tintorería", arreglo: "En reparación", baja: "De baja" };
  const NOMBRE_AREA = { mujer: "Mujer", hombre: "Hombre", nina: "Niña", nino: "Niño", accesorio: "Accesorio" };

  const lineasPrendas = (a, conAjustes, conBotones) => a.items.map((it) => {
    const p = prenda(it.prenda);
    let ajuste = "";
    if (conAjustes && it.arreglos) {
      ajuste = `<span class="ajuste ${it.hechos ? "ajuste--hecho" : "ajuste--pendiente"}"><b>Ajustes</b> ${esc(it.arreglos)}${conBotones ? "" : it.hechos ? " · hechos" : " · sin terminar"}</span>`;
      if (conBotones) ajuste += `<button type="button" class="boton boton--borde boton--chico" data-ajuste="${it.prenda}" aria-pressed="${it.hechos}">${it.hechos ? "Ajuste hecho" : "Marcar ajuste hecho"}</button>`;
    }
    return `<li class="linea-prenda">${fotoHtml(p, "mini")}<div><span class="codigo">${T.verCodigo(p.codigo)}</span> ${esc(p.nombre)}${ajuste}</div></li>`;
  }).join("");

  const cabezaFila = (c, extra) => `<div class="fila__cabeza">
      <p><strong>${esc(nombreCompleto(c))}</strong> <span class="tel">${esc(T.celularLocal(c.celular))}</span></p>${extra || ""}
    </div>`;

  function pintarRetiros() {
    const lista = datos.alquileres.filter((a) => a.retiro === HOY && (["reservado", "listo"].includes(a.estado) || a.retiradoHoy));
    $("lista-retiros").innerHTML = lista.length ? lista.map((a) => {
      const c = clienta(a.clienta);
      if (a.retiradoHoy) {
        return `<li class="fila fila--hecha" data-id="${a.id}">${cabezaFila(c)}
          <ul class="fila__prendas" role="list">${lineasPrendas(a, false)}</ul>
          <div class="fila__pie"><p>Entregado a las ${a.retiradoHoy.hora}${a.retiradoHoy.cobro ? " · cobrado " + T.pesos.format(a.retiradoHoy.cobro) : ""}</p>
          <button type="button" class="boton boton--texto" data-deshacer-retiro>Deshacer</button></div></li>`;
      }
      const s = saldo(a);
      const botones = s > 0
        ? `<button type="button" class="boton boton--oscuro" data-entregar="cobrar">Cobré y entregué</button>
           <button type="button" class="boton boton--borde" data-entregar="sin">Entregar sin cobrar</button>`
        : `<button type="button" class="boton boton--oscuro" data-entregar="sin">Entregado</button>`;
      return `<li class="fila" data-id="${a.id}">${cabezaFila(c, a.estado === "reservado" ? '<span class="alerta">Ajustes sin terminar</span>' : "")}
        <ul class="fila__prendas" role="list">${lineasPrendas(a, true)}</ul>
        <p class="saldo">${s > 0 ? "Saldo a cobrar: <b>" + T.pesos.format(s) + "</b>" : "Pagado"}</p>
        <div class="fila__acciones">${botones}</div></li>`;
    }).join("") : '<li class="vacio">No hay retiros para hoy.</li>';
    $("n-retiros").textContent = lista.filter((a) => !a.retiradoHoy).length || "";
  }
  $("lista-retiros").addEventListener("click", (e) => {
    const fila = e.target.closest(".fila");
    if (!fila) return;
    const a = datos.alquileres.find((x) => x.id === fila.dataset.id);
    const b = e.target.closest("[data-entregar]");
    if (b) {
      const cobro = b.dataset.entregar === "cobrar" ? saldo(a) : 0;
      if (cobro) a.pagos.push({ monto: cobro, tipo: "saldo", medio: "efectivo", hoy: true });
      a.retiradoHoy = { hora: horaAhora(), cobro, estadoAntes: a.estado };
      a.estado = "retirado";
      a.items.forEach((i) => { prenda(i.prenda).estado = "alquilada"; });
      guardar(); pintarTodo(); avisar("Entregado a " + clienta(a.clienta).nombre + ".");
    }
    if (e.target.closest("[data-deshacer-retiro]")) {
      a.pagos = a.pagos.filter((p) => !p.hoy);
      a.estado = a.retiradoHoy.estadoAntes;
      delete a.retiradoHoy;
      a.items.forEach((i) => { prenda(i.prenda).estado = "en_trastienda"; });
      guardar(); pintarTodo();
    }
  });

  function pintarDevoluciones() {
    const lista = datos.alquileres
      .filter((a) => (a.estado === "retirado" && a.devolucion <= HOY) || a.devueltoHoy)
      .sort((x, y) => x.devolucion.localeCompare(y.devolucion));
    $("lista-devoluciones").innerHTML = lista.length ? lista.map((a) => {
      const c = clienta(a.clienta);
      if (a.devueltoHoy) {
        const destino = a.devueltoHoy.destino === "tintoreria" ? "a tintorería" : "quedó disponible";
        return `<li class="fila fila--hecha" data-id="${a.id}">${cabezaFila(c)}
          <ul class="fila__prendas" role="list">${lineasPrendas(a, false)}</ul>
          <div class="fila__pie"><p>Recibida a las ${a.devueltoHoy.hora} · ${destino}</p>
          <button type="button" class="boton boton--texto" data-deshacer-devolucion>Deshacer</button></div></li>`;
      }
      const dias = T.diasEntre(fecha(a.devolucion), DIA);
      return `<li class="fila" data-id="${a.id}">${cabezaFila(c, dias > 0 ? `<span class="alerta alerta--fuerte">Atrasada ${dias} ${dias === 1 ? "día" : "días"}</span>` : "")}
        <ul class="fila__prendas" role="list">${lineasPrendas(a, false)}</ul>
        <p class="fila__pregunta">Cuando la traiga, ¿a dónde va?</p>
        <div class="fila__acciones">
          <button type="button" class="boton boton--oscuro" data-recibir="tintoreria">Recibida: a tintorería</button>
          <button type="button" class="boton boton--borde" data-recibir="disponible">Recibida: queda disponible</button>
        </div></li>`;
    }).join("") : '<li class="vacio">No hay devoluciones para hoy.</li>';
    $("n-devoluciones").textContent = lista.filter((a) => !a.devueltoHoy).length || "";
  }
  $("lista-devoluciones").addEventListener("click", (e) => {
    const fila = e.target.closest(".fila");
    if (!fila) return;
    const a = datos.alquileres.find((x) => x.id === fila.dataset.id);
    const b = e.target.closest("[data-recibir]");
    if (b) {
      const destino = b.dataset.recibir;
      a.estado = "devuelto";
      a.devueltoHoy = { hora: horaAhora(), destino };
      a.items.forEach((i) => Object.assign(prenda(i.prenda), {
        estado: destino, disponibleDesde: destino === "tintoreria" ? T.iso(T.sumarDias(DIA, DIAS_TINTORERIA)) : null,
      }));
      guardar(); pintarTodo();
      avisar(destino === "tintoreria" ? "Recibida. Las prendas pasan a Tintorería." : "Recibida. Las prendas quedan disponibles.");
    }
    if (e.target.closest("[data-deshacer-devolucion]")) {
      a.estado = "retirado";
      delete a.devueltoHoy;
      a.items.forEach((i) => Object.assign(prenda(i.prenda), { estado: "alquilada", disponibleDesde: null }));
      guardar(); pintarTodo();
    }
  });

  function pintarTrastienda() {
    const lista = datos.alquileres.filter((a) => ["reservado", "listo"].includes(a.estado)).sort((x, y) => x.retiro.localeCompare(y.retiro));
    $("lista-trastienda").innerHTML = lista.length ? lista.map((a) => {
      const c = clienta(a.clienta);
      const estado = a.estado === "listo" ? '<span class="estado estado--listo">Lista para retirar</span>' : '<span class="alerta">Esperando ajustes</span>';
      return `<li class="fila" data-id="${a.id}">${cabezaFila(c, estado)}
        <p class="fila__cuando">Retira ${esc(T.cuando(fecha(a.retiro), DIA))}${a.evento ? " · " + esc(a.evento) : ""}</p>
        <ul class="fila__prendas" role="list">${lineasPrendas(a, true, true)}</ul></li>`;
    }).join("") : '<li class="vacio">No hay prendas en la trastienda.</li>';
    $("n-trastienda").textContent = lista.length || "";
  }
  $("lista-trastienda").addEventListener("click", (e) => {
    const b = e.target.closest("[data-ajuste]");
    if (!b) return;
    const a = datos.alquileres.find((x) => x.id === b.closest(".fila").dataset.id);
    const it = a.items.find((i) => i.prenda === b.dataset.ajuste);
    it.hechos = !it.hechos;
    // Igual que marcar_ajuste: sin ajustes pendientes, el alquiler queda listo.
    const antes = a.estado;
    a.estado = a.items.some((i) => i.arreglos && !i.hechos) ? "reservado" : "listo";
    guardar(); pintarTodo();
    $("lista-trastienda").querySelector(`[data-id="${a.id}"] [data-ajuste="${it.prenda}"]`)?.focus();
    if (antes === "reservado" && a.estado === "listo") avisar("Todo listo. Tenés un mensaje para avisarle a " + clienta(a.clienta).nombre + ".");
  });

  function pintarTintoreria() {
    const lista = datos.prendas.filter((p) => p.estado === "tintoreria" || p.volvioHoy)
      .sort((x, y) => (x.disponibleDesde || "").localeCompare(y.disponibleDesde || ""));
    $("lista-tintoreria").innerHTML = lista.length ? lista.map((p) => {
      if (p.volvioHoy) {
        return `<li class="fila fila--hecha" data-id="${p.id}"><ul class="fila__prendas" role="list"><li class="linea-prenda">${fotoHtml(p, "mini")}<div><span class="codigo">${T.verCodigo(p.codigo)}</span> ${esc(p.nombre)}</div></li></ul>
          <div class="fila__pie"><p>Volvió a las ${p.volvioHoy} · disponible</p><button type="button" class="boton boton--texto" data-deshacer-tintoreria>Deshacer</button></div></li>`;
      }
      const cuando = p.disponibleDesde
        ? (p.disponibleDesde < HOY ? '<span class="alerta">Tenía que volver el ' + esc(T.diaCorto.format(fecha(p.disponibleDesde))) + "</span>"
          : "Vuelve " + esc(T.cuando(fecha(p.disponibleDesde), DIA)))
        : "";
      return `<li class="fila" data-id="${p.id}"><ul class="fila__prendas" role="list"><li class="linea-prenda">${fotoHtml(p, "mini")}<div><span class="codigo">${T.verCodigo(p.codigo)}</span> ${esc(p.nombre)}</div></li></ul>
        <div class="fila__pie"><p class="fila__cuando">${cuando}</p><button type="button" class="boton boton--borde" data-volvio>Volvió: disponible</button></div></li>`;
    }).join("") : '<li class="vacio">No hay prendas en tintorería.</li>';
    $("n-tintoreria").textContent = lista.filter((p) => !p.volvioHoy).length || "";
  }
  $("lista-tintoreria").addEventListener("click", (e) => {
    const fila = e.target.closest(".fila");
    if (!fila) return;
    const p = prenda(fila.dataset.id);
    if (e.target.closest("[data-volvio]")) {
      p.volvioHoy = horaAhora(); p.antesDesde = p.disponibleDesde;
      Object.assign(p, { estado: "disponible", disponibleDesde: null });
      guardar(); pintarTodo();
    }
    if (e.target.closest("[data-deshacer-tintoreria]")) {
      Object.assign(p, { estado: "tintoreria", disponibleDesde: p.antesDesde });
      delete p.volvioHoy; delete p.antesDesde;
      guardar(); pintarTodo();
    }
  });

  // ══════════════ Buscar prenda por código ══════════════
  $("form-buscar").addEventListener("submit", (e) => {
    e.preventDefault();
    const entrada = $("codigo");
    const r = T.revisarCodigo(entrada.value);
    const salida = $("resultado");
    const error = (msg) => { entrada.setAttribute("aria-invalid", "true"); salida.innerHTML = `<p class="resultado__error">${msg}</p>`; };
    entrada.removeAttribute("aria-invalid");

    if (r.problema === "vacio") return error("Escribí el código de 7 números.");
    if (r.problema === "corto") return error("Faltan números: escribiste " + r.codigo.length + " y el código tiene 7.");
    if (r.problema === "largo") return error("Sobran números: el código tiene 7.");
    if (r.problema === "control") return error("Ese código no existe. Revisá los números: puede haber uno cambiado o dos dados vuelta.");
    const p = datos.prendas.find((x) => x.codigo === r.codigo);
    if (!p) return error("No hay ninguna prenda con el código " + T.verCodigo(r.codigo) + ".");

    const situaciones = compromisos(p).sort((x, y) => x.retiro.localeCompare(y.retiro)).map((a) => {
      const c = esc(nombreCompleto(clienta(a.clienta)));
      const it = a.items.find((i) => i.prenda === p.id);
      const aj = it.arreglos ? ` Ajustes: ${esc(it.arreglos)}${it.hechos ? " (hechos)" : " (sin terminar)"}.` : "";
      return a.estado === "retirado"
        ? `La tiene ${c}. Devuelve ${esc(T.cuando(fecha(a.devolucion), DIA))}.`
        : `Apartada para ${c}. Retira ${esc(T.cuando(fecha(a.retiro), DIA))}.${aj}`;
    });
    if (p.estado === "tintoreria" && p.disponibleDesde) situaciones.unshift("Vuelve de tintorería " + esc(T.cuando(fecha(p.disponibleDesde), DIA)) + ".");

    salida.innerHTML = `<div class="ficha">
      ${fotoHtml(p, "ficha__foto")}
      <div class="ficha__texto">
        <p class="ficha__codigo"><span class="codigo">${T.verCodigo(p.codigo)}</span>${p.codigoViejo ? ` <span class="ficha__viejo">antes ${esc(p.codigoViejo)}</span>` : ""}</p>
        <p class="ficha__nombre">${esc(p.nombre)}</p>
        <p class="ficha__datos"><span class="estado estado--${p.estado}">${NOMBRE_ESTADO[p.estado]}</span> ${NOMBRE_AREA[p.area]}</p>
        ${situaciones.map((s) => `<p class="ficha__situacion">${s}</p>`).join("")}
      </div>
    </div>`;
  });

  function pintarTodo() {
    pintarMensajes();
    pintarPruebas();
    pintarRetiros();
    pintarDevoluciones();
    pintarTrastienda();
    pintarTintoreria();
  }
  pintarTodo();
})();
