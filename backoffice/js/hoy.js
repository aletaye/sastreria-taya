/* Sastrería Taya — pantalla "Hoy" (prototipo con datos de prueba).
   Cada acción imita una función de supabase/001_esquema.sql:
     anotar prueba → anotar_prueba · alquilar → crear_alquiler · agregar prenda → agregar_prendas
     ajuste hecho → marcar_ajuste · entregar → entregar_alquiler · recibir → registrar_devolucion
     volvió → volver_de_tintoreria
   Los mensajes siguen las reglas de la vista avisos_de_hoy. Los datos y utilidades comunes están en comun.js. */
(function () {
  "use strict";
  const T = window.Taya;
  const D = window.TayaDatos;
  const $ = (id) => document.getElementById(id);
  const { ahora, DIA, HOY, PROXIMO, esHoyReal, notaCerrado, datos, guardar, fecha, clienta, prenda, prendaPorCodigo,
    nombreCompleto, compromisos, chocaFechas, regalosDe, cambiarEstado, NOMBRE_ESTADO, avisar, fotoHtml,
    tintoreriaAtrasada, textoTintoreria, apartadaPara, fueraDelLocal,
    avisoCumple, llenarCumple, leerCumple } = D;

  // En modo prueba, WhatsApp se abre SIN número: así nunca le escribimos a un desconocido.
  const MODO_PRUEBA = true;
  const LUGARES_POR_TURNO = 2;
  const HORARIO = [["10:00", "12:00"], ["16:00", "19:30"]];
  const DURACION = 30;
  const DIAS_TINTORERIA = D.DIAS_TINTORERIA;
  const horaAhora = () => new Date().toTimeString().slice(0, 5);
  let quien = "María";
  try { quien = localStorage.getItem("taya-hoy:quien") || quien; } catch (e) { /* nada */ }

  const pagado = (a) => a.pagos.reduce((s, p) => s + p.monto, 0);
  const saldo = (a) => a.precio - pagado(a);
  const nuevoId = (letra) => letra + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const esc = T.esc;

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
  $("reiniciar").addEventListener("click", D.reiniciar);

  // ══════════════ Mensajes ══════════════
  function calcularAvisos() {
    const registrado = (tipo, ref, soloHoy) => datos.avisos.some((r) => r.tipo === tipo && r.referencia === ref && (!soloHoy || r.paraDia === HOY));
    const lista = [];
    for (const t of datos.pruebas) {
      if (t.estado === "agendada" && t.fecha === T.iso(PROXIMO) && !registrado("recordatorio_prueba", t.id))
        lista.push({ tipo: "recordatorio_prueba", ref: t.id, clienta: t.clienta, fecha: t.fecha, hora: t.hora });
      // Confirmación (10/12/2026): reservó por Cal.com sin correo, así que Cal.com no le confirmó nada.
      // Si la prueba es el próximo día que abre, alcanza con el recordatorio.
      if (t.estado === "agendada" && t.origen === "cal_com" && !clienta(t.clienta).correo && t.fecha > HOY && t.fecha !== T.iso(PROXIMO)
          && !registrado("confirmacion_prueba", t.id))
        lista.push({ tipo: "confirmacion_prueba", ref: t.id, clienta: t.clienta, fecha: t.fecha, hora: t.hora });
    }
    for (const a of datos.alquileres) {
      const items = a.items.map((i) => prenda(i.prenda).nombre);
      // "Prenda lista" y "No vino a retirar" esperan a que todas las prendas estén en el local (10/12/2026).
      const enLocal = !fueraDelLocal(a).length;
      if (a.estado === "listo" && enLocal && !registrado("prenda_lista", a.id))
        lista.push({ tipo: "prenda_lista", ref: a.id, clienta: a.clienta, fecha: a.retiro, items });
      if (a.estado === "retirado" && a.devolucion === T.iso(PROXIMO) && !registrado("recordatorio_devolucion", a.id))
        lista.push({ tipo: "recordatorio_devolucion", ref: a.id, clienta: a.clienta, fecha: a.devolucion, items });
      if (a.estado === "retirado" && a.devolucion < HOY && !registrado("devolucion_atrasada", a.id, true))
        lista.push({ tipo: "devolucion_atrasada", ref: a.id, clienta: a.clienta, fecha: a.devolucion, items });
      // No vino a retirar: listo y el día de retiro ya pasó. Se puede volver a avisar otro día.
      if (a.estado === "listo" && enLocal && a.retiro < HOY && !registrado("retiro_atrasado", a.id, true))
        lista.push({ tipo: "retiro_atrasado", ref: a.id, clienta: a.clienta, fecha: a.retiro, items });
      // Agradecimiento: el mismo día en que devuelve.
      if (a.devueltoHoy && !registrado("agradecimiento", a.id))
        lista.push({ tipo: "agradecimiento", ref: a.id, clienta: a.clienta, fecha: HOY, items });
    }
    // Lo más urgente primero.
    const orden = ["devolucion_atrasada", "retiro_atrasado", "prenda_lista", "recordatorio_devolucion", "confirmacion_prueba", "recordatorio_prueba", "agradecimiento"];
    lista.sort((a, b) => orden.indexOf(a.tipo) - orden.indexOf(b.tipo));
    return lista.map((v) => Object.assign(v, { clave: v.tipo + ":" + v.ref }));
  }

  function textoBase(v) {
    const f = fecha(v.fecha);
    return T.rellenar(datos.plantillas[v.tipo].texto, {
      nombre: clienta(v.clienta).nombre, quien, hora: v.hora || "",
      prenda: v.items ? T.listaPrendas(v.items) : "",
      dia: ["devolucion_atrasada", "retiro_atrasado"].includes(v.tipo) ? "el " + T.diaCorto.format(f) : T.cuando(f, DIA),
      retiro: T.cuando(f, DIA),
    });
  }
  const textoDe = (v) => datos.textos[v.clave] ?? textoBase(v);
  const enlaceWhatsApp = (v, texto) =>
    "https://wa.me/" + (MODO_PRUEBA ? "" : T.celularWhatsApp(clienta(v.clienta).celular)) + "?text=" + encodeURIComponent(texto);

  function detalle(v) {
    const f = fecha(v.fecha);
    if (v.tipo === "recordatorio_prueba") return "Prueba " + T.cuando(f, DIA) + " a las " + v.hora;
    if (v.tipo === "confirmacion_prueba") return "Reservó por Cal.com sin correo · prueba " + T.cuando(f, DIA) + " a las " + v.hora;
    if (v.tipo === "prenda_lista") return "Retira " + T.cuando(f, DIA) + " · " + v.items.join(", ");
    if (v.tipo === "recordatorio_devolucion") return "Devuelve " + T.cuando(f, DIA) + " · " + v.items.join(", ");
    if (v.tipo === "agradecimiento") return "Devolvió hoy · " + v.items.join(", ");
    if (v.tipo === "retiro_atrasado") {
      const n = T.diasEntre(f, DIA);
      return "Tenía que retirar el " + T.diaCorto.format(f) + " (" + n + (n === 1 ? " día" : " días") + ") · " + v.items.join(", ");
    }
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
        // Cumpleaños cerca: para ofrecerle una atención o un descuento.
        const cumple = avisoCumple(c, t.fecha);
        let acciones;
        if (alq) {
          acciones = `<p class="lugar__hecho">Alquiló · ${alq.items.length === 1 ? "1 prenda" : alq.items.length + " prendas"}${alq.estado === "retirado" ? " · ya retiró" : alq.estado === "listo" ? (fueraDelLocal(alq).length ? " · en Retiros, falta que vuelva una prenda" : " · pronto en Retiros") : " · en la trastienda (ajustes)"}</p>`;
          if (["reservado", "listo"].includes(alq.estado)) acciones += `<button type="button" class="boton boton--borde boton--chico" data-agregar="${alq.id}">Agregar prenda</button>`;
        }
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
            ${cumple ? `<span class="cumple-aviso">${esc(cumple)} · ofrecé una atención</span>` : ""}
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
    if (n.startsWith("00598")) n = n.slice(5);
    else if (n.startsWith("598") && n.length >= 11) n = n.slice(3);
    if (n.startsWith("0")) n = n.slice(1);
    return /^9\d{7}$/.test(n) ? "0" + n : null; // celulares de Uruguay, se guardan como 099123456 (igual que la base, 005)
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
    llenarCumple("ap-cumple-dia", "ap-cumple-mes", null);
    dlgPrueba.showModal();
    $("ap-celular").focus();
  });
  $("ap-celular").addEventListener("input", (e) => {
    const cel = normalizarCelular(e.target.value);
    const c = cel && datos.clientas.find((x) => x.celular === cel);
    $("ap-existe").textContent = c ? "Ya es clienta: " + nombreCompleto(c) + "." : "";
    if (c) { $("ap-nombre").value = c.nombre; $("ap-apellido").value = c.apellido || ""; }
    if (c && c.cumpleDia) llenarCumple("ap-cumple-dia", "ap-cumple-mes", c);
  });
  $("form-prueba").addEventListener("submit", (e) => {
    e.preventDefault();
    const cel = normalizarCelular($("ap-celular").value);
    const nombre = $("ap-nombre").value.trim();
    if (!cel) { $("ap-error").textContent = "Revisá el celular: tiene que ser como 099 123 456."; $("ap-celular").focus(); return; }
    if (!nombre) { $("ap-error").textContent = "Falta el nombre."; $("ap-nombre").focus(); return; }
    const cu = leerCumple("ap-cumple-dia", "ap-cumple-mes");
    if (cu.error) { $("ap-error").textContent = cu.error; $(cu.foco).focus(); return; }
    let c = datos.clientas.find((x) => x.celular === cel);
    if (!c) {
      c = { id: nuevoId("c"), nombre, apellido: $("ap-apellido").value.trim() || null, celular: cel, cumpleDia: cu.dia, cumpleMes: cu.mes };
      datos.clientas.push(c);
    } else if (cu.dia) Object.assign(c, { cumpleDia: cu.dia, cumpleMes: cu.mes });
    const t = { id: nuevoId("t"), clienta: c.id, fecha: HOY, hora: $("ap-hora").value, estado: "agendada", origen: "local", notas: $("ap-notas").value.trim() };
    datos.pruebas.push(t);
    guardar(); dlgPrueba.close(); pintarTodo();
    avisar("Anotada: " + nombreCompleto(c) + " a las " + t.hora + ".");
    $("turnos").querySelector(`[data-id="${t.id}"] button`)?.focus();
  });

  // ══════════════ Hoja de alquiler: crear (al terminar la prueba) o agregar prendas (hasta la entrega) ══════════════
  const dlgAlq = $("dlg-alquiler");
  // { modo: "nuevo" | "agregar", prueba, alquiler, clienta, items: [{ prenda | nueva: {codigo, nombre, area, foto}, arreglos }] }
  let borrador = null;

  function abrirHoja(b) {
    borrador = b;
    const nuevo = b.modo === "nuevo";
    $("form-alquiler").reset();
    $("dlg-alquiler-titulo").textContent = nuevo ? "Nuevo alquiler" : "Agregar al alquiler";
    $("al-clienta").textContent = nombreCompleto(clienta(b.clienta)) + (nuevo ? "" : " · retira " + T.cuando(fecha(b.alquiler.retiro), DIA));
    for (const id of ["al-fechas", "al-dinero", "al-persona", "al-regalo"]) $(id).hidden = !nuevo;
    const cl = clienta(b.clienta);
    llenarCumple("al-cumple-dia", "al-cumple-mes", cl);
    $("al-cumple-titulo").firstChild.textContent = "Cumpleaños de " + cl.nombre + " ";
    $("al-suma").hidden = nuevo;
    $("al-guardar").textContent = nuevo ? "Guardar alquiler" : "Agregar al alquiler";
    $("al-codigo-error").textContent = "";
    $("al-error").textContent = "";
    $("al-nueva").hidden = true;
    $("al-nueva-abrir").setAttribute("aria-expanded", "false");
    $("al-regalo-detalle").hidden = true;
    mostrarGenerico("al-nueva");
    const antes = regalosDe(b.clienta, b.alquiler && b.alquiler.id);
    $("al-regalos-antes").textContent = antes.length ? "Ya recibió antes: " + antes.join("; ") + "." : "";
    if (nuevo) {
      // La ocasión, si vino escrita en la reserva ("Ocasión: Casamiento").
      const ocasion = /Ocasión: ([^.]+)/.exec(b.prueba.notas || "");
      if (ocasion) $("al-evento").value = [...$("al-evento").options].some((o) => o.value === ocasion[1]) ? ocasion[1] : "";
    }
    pintarBorrador();
    dlgAlq.showModal();
    $("al-codigo").focus();
  }
  function abrirAlquiler(pruebaId) {
    const t = datos.pruebas.find((x) => x.id === pruebaId);
    abrirHoja({ modo: "nuevo", prueba: t, clienta: t.clienta, items: [] });
  }
  function abrirAgregar(alquilerId) {
    const a = datos.alquileres.find((x) => x.id === alquilerId);
    abrirHoja({ modo: "agregar", alquiler: a, clienta: a.clienta, items: [] });
  }
  // Desde Pruebas, Retiros o Trastienda: "Agregar prenda" (un accesorio, zapatos, un abrigo…).
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-agregar]");
    if (b) abrirAgregar(b.dataset.agregar);
  });

  // Fechas del borrador: las del formulario (alquiler nuevo) o las del alquiler al que se agrega.
  const fechasBorrador = () => borrador.modo === "nuevo"
    ? { retiro: $("al-retiro").value, devolucion: $("al-devolucion").value }
    : { retiro: borrador.alquiler.retiro, devolucion: borrador.alquiler.devolucion };
  const datosDeItem = (it) => (it.prenda ? prenda(it.prenda) : it.nueva);

  function pintarBorrador() {
    const exceptoId = borrador.alquiler && borrador.alquiler.id;
    $("al-prendas").innerHTML = borrador.items.map((it, i) => {
      const p = datosDeItem(it);
      const ocupada = it.prenda ? compromisos(p).filter((a) => a.id !== exceptoId) : [];
      const nota = ocupada.length
        ? `<span class="al-prenda__nota">Ojo: ${ocupada.map((a) => (a.estado === "retirado" ? "afuera hasta " : "reservada del ") + T.diaCorto.format(fecha(a.estado === "retirado" ? a.devolucion : a.retiro))).join("; ")}. Se controla al guardar.</span>`
        : "";
      return `<li class="al-prenda" data-i="${i}">
        ${fotoHtml(p, "al-prenda__foto")}
        <div class="al-prenda__datos">
          <p><span class="codigo">${T.verCodigo(p.codigo)}</span>${it.nueva ? ' <span class="marca">Alta nueva</span>' : ""}${p.generico ? ' <span class="marca">Genérico</span>' : ""}</p>
          <p>${esc(p.nombre)}</p>
          ${nota}
          <label class="sr" for="al-aj-${i}">Ajustes para ${esc(p.nombre)}</label>
          <input id="al-aj-${i}" type="text" class="al-prenda__ajuste" placeholder="Ajustes (si hace falta)" value="${esc(it.arreglos)}" autocomplete="off">
          <div class="al-prenda__botones">
            <button type="button" class="boton boton--borde boton--chico" data-etiqueta-borrador>Imprimir etiqueta</button>
            <button type="button" class="boton boton--texto" data-quitar>Quitar</button>
          </div>
        </div>
      </li>`;
    }).join("");
  }

  // ¿El código ya está en el catálogo, en este borrador o en el alquiler al que se agrega?
  const enBorrador = (codigo) => borrador.items.some((i) => datosDeItem(i).codigo === codigo);

  $("al-agregar").addEventListener("click", agregarPorCodigo);
  $("al-codigo").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); agregarPorCodigo(); } });
  function agregarPorCodigo() {
    const r = T.revisarCodigo($("al-codigo").value);
    const err = $("al-codigo-error");
    const mal = (msg) => { err.textContent = msg; $("al-codigo").setAttribute("aria-invalid", "true"); };
    if (!r.ok) return mal(T.problemaCodigo(r));
    const p = prendaPorCodigo(r.codigo);
    if (!p) return mal("No hay ninguna prenda con el código " + T.verCodigo(r.codigo) + ". Si es nueva, usá «Es una prenda nueva».");
    if (enBorrador(r.codigo)) return mal("Esa prenda ya está en la lista.");
    if (borrador.alquiler && borrador.alquiler.items.some((i) => i.prenda === p.id)) return mal("Esa prenda ya es parte de este alquiler.");
    if (p.estado === "baja" || p.estado === "arreglo") return mal("Esa prenda no se puede alquilar ahora (" + NOMBRE_ESTADO[p.estado].toLowerCase() + ").");
    if (tintoreriaAtrasada(p)) avisar("Ojo: " + T.verCodigo(p.codigo) + " sigue en tintorería. " + textoTintoreria(p) + ".");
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
    const li = e.target.closest(".al-prenda");
    if (!li) return;
    const it = borrador.items[Number(li.dataset.i)];
    if (e.target.closest("[data-quitar]")) {
      borrador.items.splice(Number(li.dataset.i), 1);
      pintarBorrador();
      $("al-codigo").focus();
    }
    if (e.target.closest("[data-etiqueta-borrador]")) {
      const { retiro } = fechasBorrador();
      // Numeración: al agregar, las prendas nuevas siguen a las que ya tiene el alquiler.
      const yaTiene = borrador.modo === "nuevo" ? 0 : borrador.alquiler.items.length;
      mostrarEtiqueta({ clienta: clienta(borrador.clienta), retiro, prenda: datosDeItem(it), arreglos: it.arreglos,
        numero: yaTiene + Number(li.dataset.i) + 1, total: yaTiene + borrador.items.length,
        evento: borrador.modo === "nuevo" ? $("al-evento").value : borrador.alquiler.evento,
        usa: borrador.modo === "nuevo" ? $("al-usa").value.trim() : borrador.alquiler.usaNombre });
    }
  });

  // ── Alta de una prenda nueva: se escribe el número de la grifa que se le va a coser ──
  $("al-nueva-abrir").addEventListener("click", (e) => {
    const abrir = $("al-nueva").hidden;
    $("al-nueva").hidden = !abrir;
    e.target.setAttribute("aria-expanded", String(abrir));
    if (abrir) $("al-nueva-codigo").focus();
  });
  // La primera cifra propone el área (se puede cambiar: a veces se usa una grifa de otra bolsa).
  $("al-nueva-codigo").addEventListener("input", (e) => {
    const area = T.areaDeCodigo(e.target.value.replace(/\D/g, ""));
    if (area) $("al-nueva-area").value = area;
    mostrarGenerico("al-nueva");
  });
  $("al-nueva-area").addEventListener("change", () => mostrarGenerico("al-nueva"));
  // La casilla "genérico" solo tiene sentido para accesorios.
  function mostrarGenerico(prefijo) {
    const es = $(prefijo + "-area").value === "accesorio";
    $(prefijo + "-generico-campo").hidden = !es;
    if (!es) $(prefijo + "-generico").checked = false;
  }
  $("al-nueva-agregar").addEventListener("click", () => {
    const err = $("al-codigo-error");
    const mal = (msg, foco) => { err.textContent = msg; $(foco).focus(); };
    const r = T.revisarCodigo($("al-nueva-codigo").value);
    if (!r.ok) return mal(T.problemaCodigo(r) + " (código de la grifa)", "al-nueva-codigo");
    const existe = prendaPorCodigo(r.codigo);
    if (existe) return mal("El código " + T.verCodigo(r.codigo) + " ya es de «" + existe.nombre + "». Sacá otra grifa de la bolsa.", "al-nueva-codigo");
    if (enBorrador(r.codigo)) return mal("Ese código ya está en la lista.", "al-nueva-codigo");
    const nombre = $("al-nueva-nombre").value.trim();
    if (!nombre) return mal("Escribí el nombre de la prenda nueva.", "al-nueva-nombre");
    const area = $("al-nueva-area").value;
    borrador.items.push({
      nueva: { codigo: r.codigo, nombre, area, foto: D.fotoDe($("al-nueva-foto")),
        generico: area === "accesorio" && $("al-nueva-generico").checked },
      arreglos: "",
    });
    for (const id of ["al-nueva-codigo", "al-nueva-nombre"]) $(id).value = "";
    D.limpiarFoto($("al-nueva-foto"));
    $("al-nueva-generico").checked = false;
    $("al-nueva").hidden = true; $("al-nueva-abrir").setAttribute("aria-expanded", "false");
    err.textContent = "";
    pintarBorrador();
  });

  // ── Regalo o cortesía (opcional) ──
  $("al-regalo-si").addEventListener("change", (e) => {
    $("al-regalo-detalle").hidden = !e.target.checked;
    if (e.target.checked) $("al-regalo-detalle").focus();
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

  // Igual que la base (sumar_prenda): da de alta las nuevas y pasa las elegidas a la trastienda.
  function guardarItems() {
    return borrador.items.map((it) => {
      let id = it.prenda;
      if (it.nueva) {
        id = nuevoId("p");
        const generico = !!it.nueva.generico;
        datos.prendas.push({ id, codigo: it.nueva.codigo, nombre: it.nueva.nombre, area: it.nueva.area, foto: it.nueva.foto,
          codigoViejo: null, generico, estado: generico ? "disponible" : "en_trastienda", disponibleDesde: null });
      } else {
        const p = prenda(id);
        // En tintorería (o con otra clienta) queda como está: vuelve a la trastienda con "Volvió" o al recibirla.
        if (p.estado === "disponible") cambiarEstado(p, { estado: "en_trastienda", disponibleDesde: null });
      }
      return { prenda: id, arreglos: it.arreglos.trim(), hechos: false };
    });
  }

  const leerPesos = (id) => Number($(id).value.replace(/\D/g, "") || 0);
  $("form-alquiler").addEventListener("submit", (e) => {
    e.preventDefault();
    const error = (msg, foco) => { $("al-error").textContent = msg; if (foco) $(foco).focus(); };
    const nuevo = borrador.modo === "nuevo";
    const { retiro, devolucion } = fechasBorrador();
    if (!borrador.items.length) return error("Agregá al menos una prenda.", "al-codigo");
    if (nuevo) {
      if (!retiro || !devolucion) return error("Faltan las fechas de retiro y devolución.", retiro ? "al-devolucion" : "al-retiro");
      if (devolucion < retiro) return error("La devolución no puede ser antes del retiro.", "al-devolucion");
    }
    // Igual que la base: la prenda no puede estar comprometida en fechas que se pisan (contando tintorería).
    for (const it of borrador.items.filter((i) => i.prenda)) {
      const p = prenda(it.prenda);
      const choca = chocaFechas(p, retiro, devolucion, borrador.alquiler && borrador.alquiler.id);
      if (choca) return error("La prenda " + T.verCodigo(p.codigo) + " ya está alquilada a " + nombreCompleto(clienta(choca.clienta)) + " en esas fechas.");
      // En tintorería se puede apartar, pero solo para retirar desde el día en que vuelve (igual que sumar_prenda).
      if (p.estado === "tintoreria" && p.disponibleDesde && retiro < p.disponibleDesde)
        return error("La prenda " + T.verCodigo(p.codigo) + " está en tintorería: vuelve el " + T.diaCorto.format(fecha(p.disponibleDesde)) + ". El retiro tiene que ser desde ese día.");
    }

    if (nuevo) {
      const precio = leerPesos("al-precio"), sena = leerPesos("al-sena");
      if (!precio) return error("Falta el precio total.", "al-precio");
      if (!sena) return error("Falta la seña: es obligatoria para apartar la prenda.", "al-sena");
      if (sena > precio) return error("La seña no puede ser mayor que el precio.", "al-sena");
      const t = borrador.prueba;
      const items = guardarItems();
      const conAjustes = items.some((i) => i.arreglos);
      const cu = leerCumple("al-cumple-dia", "al-cumple-mes");
      if (cu.error) return error(cu.error, cu.foco);
      const regalo = $("al-regalo-si").checked;
      const a = { id: nuevoId("a"), clienta: t.clienta, prueba: t.id, items, estado: conAjustes ? "reservado" : "listo",
        retiro, devolucion, precio, evento: $("al-evento").value || null,
        regalo, regaloDetalle: regalo ? $("al-regalo-detalle").value.trim() : "", usaNombre: $("al-usa").value.trim(),
        pagos: [{ monto: sena, tipo: "sena", medio: $("al-medio").value }] };
      datos.alquileres.push(a);
      if (cu.dia) Object.assign(clienta(t.clienta), { cumpleDia: cu.dia, cumpleMes: cu.mes });
      t.estado = "vino";
      if (!conAjustes) datos.avisos.push({ tipo: "prenda_lista", referencia: a.id, clienta: a.clienta, paraDia: "", quien, hora: horaAhora(), estado: "omitido", texto: "Sin ajustes" });
      guardar(); dlgAlq.close(); pintarTodo();
      avisar(conAjustes ? "Alquiler guardado. Las prendas están en la trastienda para los ajustes."
        : fueraDelLocal(a).length ? "Alquiler guardado. Sin ajustes: queda en Retiros, pero se entrega cuando vuelva la prenda " + T.verCodigo(fueraDelLocal(a)[0].codigo) + "."
        : "Alquiler guardado. Sin ajustes: está pronto en Retiros.");
    } else {
      // Igual que agregar_prendas: suma las prendas y, si alguna trae ajustes, el alquiler vuelve a "esperando ajustes".
      const a = borrador.alquiler;
      const items = guardarItems();
      a.items.push(...items);
      a.precio += leerPesos("al-suma-precio");
      if (items.some((i) => i.arreglos)) a.estado = "reservado";
      guardar(); dlgAlq.close(); pintarTodo();
      // Las etiquetas que ya estaban dicen "de N" con el total anterior: hay que reimprimirlas.
      avisar((items.length === 1 ? "Prenda agregada" : items.length + " prendas agregadas") + " al alquiler de " + clienta(a.clienta).nombre + "."
        + " Ahora son " + a.items.length + ": reimprimí las etiquetas desde la Trastienda.");
    }
  });

  // ══════════════ Etiqueta adhesiva (vista previa hasta que esté la impresora) ══════════════
  // Rollo continuo de 62 mm (Brother DK-22251, negro y rojo): nombre, día de retiro grande, AJUSTES en rojo y el código.
  const diaEtiqueta = (iso) => {
    if (!iso) return "A definir";
    const f = fecha(iso);
    const sem = new Intl.DateTimeFormat("es-UY", { weekday: "short" }).format(f).replace(".", "");
    const mes = new Intl.DateTimeFormat("es-UY", { month: "short" }).format(f).replace(".", "");
    return (sem + " " + f.getDate() + " " + mes).toUpperCase();
  };
  function etiquetaHtml(e) {
    return `<div class="etq">
      <div class="etq__cabeza"><span>Sastrería Taya</span><span>${esc(e.evento || "")}</span></div>
      <p class="etq__nombre">${esc(nombreCompleto(e.clienta))}</p>
      ${e.usa ? `<p class="etq__usa">Lo usa: ${esc(e.usa)}</p>` : ""}
      <p class="etq__retira"><span>Retira</span> ${esc(diaEtiqueta(e.retiro))}</p>
      ${e.total > 1 ? `<p class="etq__parte">Prenda ${e.numero} de ${e.total}</p>` : ""}
      ${e.arreglos && e.arreglos.trim()
        ? `<div class="etq__ajustes"><b>Ajustes</b> ${esc(e.arreglos.trim())}</div>`
        : '<p class="etq__sin">Sin ajustes</p>'}
      <p class="etq__prenda"><span class="etq__codigo">${T.verCodigo(e.prenda.codigo)}</span> ${esc(e.prenda.nombre)}</p>
    </div>`;
  }
  const dlgEtq = $("dlg-etiqueta");
  function mostrarEtiqueta(e) {
    $("etiqueta-vista").innerHTML = etiquetaHtml(e);
    $("etiqueta-falta").textContent = e.retiro ? "" : "Todavía no está el día de retiro: completalo antes de imprimir.";
    dlgEtq.showModal();
  }
  $("etiqueta-imprimir").addEventListener("click", () => {
    // Se imprime solo la etiqueta: se copia a una zona aparte y el resto de la página se oculta al imprimir.
    $("zona-impresion").innerHTML = $("etiqueta-vista").innerHTML;
    document.documentElement.classList.add("imprimiendo");
    window.print();
  });
  window.addEventListener("afterprint", () => {
    document.documentElement.classList.remove("imprimiendo");
    $("zona-impresion").innerHTML = "";
  });
  // Etiquetas de prendas que ya están en la trastienda (para reimprimir).
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-etiqueta]");
    if (!b) return;
    const [aId, pId] = b.dataset.etiqueta.split("|");
    const a = datos.alquileres.find((x) => x.id === aId);
    const it = a.items.find((i) => i.prenda === pId);
    mostrarEtiqueta({ clienta: clienta(a.clienta), retiro: a.retiro, prenda: prenda(pId), arreglos: it.arreglos, evento: a.evento, usa: a.usaNombre,
      numero: a.items.indexOf(it) + 1, total: a.items.length });
  });

  // ══════════════ Retiros, devoluciones, trastienda y tintorería ══════════════
  // Regalo o cortesía del alquiler (opcional), con los que ya recibió antes para no repetir.
  const regaloHtml = (a) => {
    const antes = regalosDe(a.clienta, a.id);
    return `<div class="regalo">
      <label class="regalo__check"><input type="checkbox" data-regalo${a.regalo ? " checked" : ""}> Recibió regalo o cortesía</label>
      <input type="text" class="regalo__detalle" data-regalo-detalle aria-label="Qué se le regaló a ${esc(clienta(a.clienta).nombre)}"
             placeholder="¿Qué se le regaló? (opcional)" value="${esc(a.regaloDetalle || "")}" autocomplete="off"${a.regalo ? "" : " hidden"}>
      ${antes.length ? `<p class="regalo__antes">Ya recibió antes: ${esc(antes.join("; "))}</p>` : ""}
    </div>`;
  };
  // Los cambios del regalo se guardan sin volver a pintar la lista (así no se pierde el foco al escribir).
  for (const lista of ["lista-retiros", "lista-trastienda"]) {
    $(lista).addEventListener("change", (e) => {
      if (!e.target.matches("[data-regalo]")) return;
      const a = datos.alquileres.find((x) => x.id === e.target.closest(".fila").dataset.id);
      a.regalo = e.target.checked;
      const det = e.target.closest(".regalo").querySelector("[data-regalo-detalle]");
      det.hidden = !a.regalo;
      if (a.regalo) det.focus();
      guardar();
    });
    $(lista).addEventListener("input", (e) => {
      if (!e.target.matches("[data-regalo-detalle]")) return;
      datos.alquileres.find((x) => x.id === e.target.closest(".fila").dataset.id).regaloDetalle = e.target.value;
      guardar();
    });
  }
  const botonAgregar = (a) => `<button type="button" class="boton boton--borde boton--chico" data-agregar="${a.id}">Agregar prenda</button>`;

  // Antes de la entrega: avisa si la prenda todavía no está en el local (en tintorería o con otra clienta).
  function fueraHtml(a, p) {
    if (!["reservado", "listo"].includes(a.estado) || p.generico) return "";
    if (p.estado === "tintoreria")
      return `<span class="fuera${tintoreriaAtrasada(p) ? " fuera--atrasada" : ""}">En tintorería · ${esc(textoTintoreria(p))}</span>`;
    if (p.estado === "alquilada") {
      const otra = compromisos(p).find((x) => x.estado === "retirado");
      return `<span class="fuera">La tiene otra clienta${otra ? " · devuelve " + esc(T.cuando(fecha(otra.devolucion), DIA)) : ""}</span>`;
    }
    return "";
  }
  const lineasPrendas = (a, conAjustes, conBotones) => a.items.map((it) => {
    const p = prenda(it.prenda);
    let ajuste = "";
    if (conAjustes && it.arreglos) {
      ajuste = `<span class="ajuste ${it.hechos ? "ajuste--hecho" : "ajuste--pendiente"}"><b>Ajustes</b> ${esc(it.arreglos)}${conBotones ? "" : it.hechos ? " · hechos" : " · sin terminar"}</span>`;
      if (conBotones) ajuste += `<button type="button" class="boton boton--borde boton--chico" data-ajuste="${it.prenda}" aria-pressed="${it.hechos}">${it.hechos ? "Ajuste hecho" : "Marcar ajuste hecho"}</button>`;
    }
    const etiqueta = conBotones ? `<button type="button" class="boton boton--texto boton--chico" data-etiqueta="${a.id}|${it.prenda}">Imprimir etiqueta</button>` : "";
    return `<li class="linea-prenda">${fotoHtml(p, "mini")}<div><span class="codigo">${T.verCodigo(p.codigo)}</span> ${esc(p.nombre)}${fueraHtml(a, p)}${ajuste}${etiqueta}</div></li>`;
  }).join("");

  // Cabecera de cada fila: la clienta (o el adulto responsable) y, si la usa otra persona, quién.
  const cabezaFila = (c, extra, a) => `<div class="fila__cabeza">
      <p><strong>${esc(nombreCompleto(c))}</strong> <span class="tel">${esc(T.celularLocal(c.celular))}</span></p>${extra || ""}
    </div>${a && a.usaNombre ? `<p class="fila__usa">Lo usa: ${esc(a.usaNombre)}</p>` : ""}`;

  // Retiros = el perchero de lo que está pronto (sin ajustes pendientes): primero lo de hoy, después los próximos días.
  // Lo que tiene ajustes pendientes está en la Trastienda, aunque se retire hoy.
  function filaRetiroHoy(a) {
    const c = clienta(a.clienta);
    if (a.retiradoHoy) {
      return `<li class="fila fila--hecha" data-id="${a.id}">${cabezaFila(c, "", a)}
        <ul class="fila__prendas" role="list">${lineasPrendas(a, false)}</ul>
        <div class="fila__pie"><p>Entregado a las ${a.retiradoHoy.hora}${a.retiradoHoy.cobro ? " · cobrado " + T.pesos.format(a.retiradoHoy.cobro) : ""}</p>
        <button type="button" class="boton boton--texto" data-deshacer-retiro>Deshacer</button></div></li>`;
    }
    const s = saldo(a);
    const faltan = fueraDelLocal(a);
    const botones = faltan.length
      ? `<p class="fila__bloqueo">No se puede entregar todavía: ${faltan.length === 1 ? "falta la prenda " + T.verCodigo(faltan[0].codigo) : "faltan " + faltan.length + " prendas"}.</p>`
      : s > 0
      ? `<button type="button" class="boton boton--oscuro" data-entregar="cobrar">Cobré y entregué</button>
         <button type="button" class="boton boton--borde" data-entregar="sin">Entregar sin cobrar</button>`
      : `<button type="button" class="boton boton--oscuro" data-entregar="sin">Entregado</button>`;
    return `<li class="fila" data-id="${a.id}">${cabezaFila(c, a.retiro < HOY ? `<span class="alerta alerta--fuerte">No vino a retirar (era ${esc(T.diaCorto.format(fecha(a.retiro)))})</span>` : "", a)}
      <ul class="fila__prendas" role="list">${lineasPrendas(a, true, true)}</ul>
      ${a.retiroAgendado ? `<div class="fila__pie"><p class="fila__cuando">Adelantado: era ${esc(T.cuando(fecha(a.retiroAgendado), DIA))}</p>
        <button type="button" class="boton boton--texto" data-volver-fecha>Volver a esa fecha</button></div>` : ""}
      <div class="fila__pie"><p class="saldo">${s > 0 ? "Saldo a cobrar: <b>" + T.pesos.format(s) + "</b>" : "Pagado"}</p>${botonAgregar(a)}</div>
      ${regaloHtml(a)}
      <div class="fila__acciones">${botones}</div></li>`;
  }
  function filaRetiroProximo(a) {
    return `<li class="fila" data-id="${a.id}">${cabezaFila(clienta(a.clienta), '<span class="estado estado--listo">Lista para retirar</span>', a)}
      <p class="fila__cuando">Retira ${esc(T.cuando(fecha(a.retiro), DIA))}${a.evento ? " · " + esc(a.evento) : ""}</p>
      <ul class="fila__prendas" role="list">${lineasPrendas(a, true, true)}</ul>
      ${regaloHtml(a)}
      <div class="fila__pie">${botonAgregar(a)}<button type="button" class="boton boton--oscuro boton--chico" data-adelantar>Retira hoy</button></div></li>`;
  }
  function pintarRetiros() {
    const hoy = datos.alquileres.filter((a) => (a.estado === "listo" && a.retiro <= HOY) || a.retiradoHoy)
      .sort((x, y) => x.retiro.localeCompare(y.retiro));
    const proximos = datos.alquileres.filter((a) => a.estado === "listo" && a.retiro > HOY && !a.retiradoHoy)
      .sort((x, y) => x.retiro.localeCompare(y.retiro));
    $("lista-retiros").innerHTML = (hoy.length ? hoy.map(filaRetiroHoy).join("") : '<li class="vacio">No hay retiros para hoy.</li>')
      + (proximos.length ? `<li class="filas__sub"><h3>Próximos días</h3><p class="ayuda ayuda--chica">Ya están prontas. Si viene antes, tocá «Retira hoy».</p></li>`
        + proximos.map(filaRetiroProximo).join("") : "");
    $("n-retiros").textContent = hoy.filter((a) => !a.retiradoHoy).length || "";
  }
  $("lista-retiros").addEventListener("click", (e) => {
    const fila = e.target.closest(".fila");
    if (!fila) return;
    const a = datos.alquileres.find((x) => x.id === fila.dataset.id);
    const b = e.target.closest("[data-entregar]");
    if (b && fueraDelLocal(a).length) return avisar("La prenda " + T.verCodigo(fueraDelLocal(a)[0].codigo) + " todavía no está en el local.");
    if (b) {
      const cobro = b.dataset.entregar === "cobrar" ? saldo(a) : 0;
      if (cobro) a.pagos.push({ monto: cobro, tipo: "saldo", medio: "efectivo", hoy: true });
      a.retiradoHoy = { hora: horaAhora(), cobro, estadoAntes: a.estado };
      a.estado = "retirado";
      a.items.forEach((i) => cambiarEstado(prenda(i.prenda), { estado: "alquilada" }));
      guardar(); pintarTodo(); avisar("Entregado a " + clienta(a.clienta).nombre + ".");
    }
    if (e.target.closest("[data-volver-fecha]")) {
      a.retiro = a.retiroAgendado;
      delete a.retiroAgendado;
      guardar(); pintarTodo();
      avisar("Vuelve a retirar " + T.cuando(fecha(a.retiro), DIA) + ": pasó a Próximos días.");
    }
    if (e.target.closest("[data-deshacer-retiro]")) {
      a.pagos = a.pagos.filter((p) => !p.hoy);
      a.estado = a.retiradoHoy.estadoAntes;
      delete a.retiradoHoy;
      a.items.forEach((i) => cambiarEstado(prenda(i.prenda), { estado: "en_trastienda" }));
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
        return `<li class="fila fila--hecha" data-id="${a.id}">${cabezaFila(c, "", a)}
          <ul class="fila__prendas" role="list">${lineasPrendas(a, false)}</ul>
          <div class="fila__pie"><p>Recibida a las ${a.devueltoHoy.hora} · ${destino}</p>
          <button type="button" class="boton boton--texto" data-deshacer-devolucion>Deshacer</button></div></li>`;
      }
      const dias = T.diasEntre(fecha(a.devolucion), DIA);
      return `<li class="fila" data-id="${a.id}">${cabezaFila(c, dias > 0 ? `<span class="alerta alerta--fuerte">Atrasada ${dias} ${dias === 1 ? "día" : "días"}</span>` : "", a)}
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
      a.items.forEach((i) => cambiarEstado(prenda(i.prenda), {
        // Recibida sin tintorería y ya apartada para otro alquiler: va a la trastienda (igual que registrar_devolucion).
        estado: destino === "disponible" && apartadaPara(prenda(i.prenda), a.id) ? "en_trastienda" : destino,
        disponibleDesde: destino === "tintoreria" ? T.iso(T.sumarDias(DIA, DIAS_TINTORERIA)) : null,
      }));
      guardar(); pintarTodo();
      avisar((destino === "tintoreria" ? "Recibida. Las prendas pasan a Tintorería." : "Recibida. Las prendas quedan disponibles.")
        + " Tenés un mensaje para agradecerle a " + clienta(a.clienta).nombre + ".");
    }
    if (e.target.closest("[data-deshacer-devolucion]")) {
      a.estado = "retirado";
      delete a.devueltoHoy;
      a.items.forEach((i) => cambiarEstado(prenda(i.prenda), { estado: "alquilada", disponibleDesde: null }));
      guardar(); pintarTodo();
    }
  });

  function pintarTrastienda() {
    // Trastienda = el perchero de los ajustes pendientes (cualquier fecha). Al terminar los ajustes, pasa a Retiros.
    const lista = datos.alquileres.filter((a) => a.estado === "reservado").sort((x, y) => x.retiro.localeCompare(y.retiro));
    $("lista-trastienda").innerHTML = lista.length ? lista.map((a) => {
      const c = clienta(a.clienta);
      // Lo urgente se marca: retira hoy, o ya tendría que haber retirado.
      const urgencia = a.retiro < HOY ? `<span class="alerta alerta--fuerte">Atrasado: era para el ${esc(T.diaCorto.format(fecha(a.retiro)))}</span>`
        : a.retiro === HOY ? '<span class="alerta alerta--fuerte">Urgente: retira hoy</span>' : "";
      return `<li class="fila" data-id="${a.id}">${cabezaFila(c, urgencia, a)}
        <p class="fila__cuando">Retira ${esc(T.cuando(fecha(a.retiro), DIA))}${a.evento ? " · " + esc(a.evento) : ""}</p>
        <ul class="fila__prendas" role="list">${lineasPrendas(a, true, true)}</ul>
        ${regaloHtml(a)}
        <div class="fila__pie">${botonAgregar(a)}</div></li>`;
    }).join("") : '<li class="vacio">No hay prendas con ajustes pendientes.</li>';
    $("n-trastienda").textContent = lista.length || "";
  }
  // "Retira hoy": la clienta viene antes de lo agendado. Igual que cambiar_retiro: las prendas tienen que estar
  // en el local y no chocar con otro alquiler en las fechas nuevas.
  function adelantarRetiro(a) {
    if (a.estado !== "listo") return "Todavía tiene ajustes pendientes: está en la Trastienda.";
    for (const i of a.items) {
      const p = prenda(i.prenda);
      if (p.generico) continue;
      if (["alquilada", "tintoreria"].includes(p.estado)) return "La prenda " + T.verCodigo(p.codigo) + " todavía no está en el local (" + NOMBRE_ESTADO[p.estado].toLowerCase() + ").";
      const choca = chocaFechas(p, HOY, a.devolucion, a.id);
      if (choca) return "La prenda " + T.verCodigo(p.codigo) + " está apartada para " + nombreCompleto(clienta(choca.clienta)) + " en esas fechas.";
    }
    a.retiroAgendado = a.retiro;
    a.retiro = HOY;
    return "";
  }
  $("lista-retiros").addEventListener("click", (e) => {
    if (e.target.closest("[data-adelantar]")) {
      const a = datos.alquileres.find((x) => x.id === e.target.closest(".fila").dataset.id);
      const problema = adelantarRetiro(a);
      if (problema) return avisar(problema);
      guardar(); pintarTodo();
      avisar(clienta(a.clienta).nombre + " retira hoy: pasó arriba, a los retiros de hoy.");
      $("lista-retiros").querySelector(`[data-id="${a.id}"] button`)?.focus();
      return;
    }
  });
  // "Ajuste hecho": en la Trastienda. Con el último ajuste el alquiler pasa a Retiros (y desmarcarlo en Retiros lo devuelve).
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ajuste]");
    if (!b) return;
    const a = datos.alquileres.find((x) => x.id === b.closest(".fila").dataset.id);
    const it = a.items.find((i) => i.prenda === b.dataset.ajuste);
    it.hechos = !it.hechos;
    // Igual que marcar_ajuste: sin ajustes pendientes, el alquiler queda listo.
    const antes = a.estado;
    a.estado = a.items.some((i) => i.arreglos && !i.hechos) ? "reservado" : "listo";
    guardar(); pintarTodo();
    document.querySelector(`.fila[data-id="${a.id}"] [data-ajuste="${it.prenda}"]`)?.focus();
    if (antes === "reservado" && a.estado === "listo") avisar("Todo listo: pasó a Retiros. Tenés un mensaje para avisarle a " + clienta(a.clienta).nombre + ".");
    if (antes === "listo" && a.estado === "reservado") avisar("Volvió a la Trastienda: tiene un ajuste pendiente.");
  });

  function pintarTintoreria() {
    const lista = datos.prendas.filter((p) => p.estado === "tintoreria" || p.volvioHoy)
      .sort((x, y) => (x.disponibleDesde || "").localeCompare(y.disponibleDesde || ""));
    $("lista-tintoreria").innerHTML = lista.length ? lista.map((p) => {
      if (p.volvioHoy) {
        return `<li class="fila fila--hecha" data-id="${p.id}"><ul class="fila__prendas" role="list"><li class="linea-prenda">${fotoHtml(p, "mini")}<div><span class="codigo">${T.verCodigo(p.codigo)}</span> ${esc(p.nombre)}</div></li></ul>
          <div class="fila__pie"><p>Volvió a las ${p.volvioHoy} · ${p.estado === "en_trastienda" ? "a la Trastienda (apartada)" : "disponible"}</p><button type="button" class="boton boton--texto" data-deshacer-tintoreria>Deshacer</button></div></li>`;
      }
      // Si se atrasa: "Debió haber vuelto el …", con la misma letra pero en rojo. Sigue acá hasta que toquen "Volvió".
      const ap = apartadaPara(p);
      const cuando = `<span class="${tintoreriaAtrasada(p) ? "cuando--atrasado" : ""}">${esc(textoTintoreria(p))}</span>`
        + (ap ? " · apartada para " + esc(nombreCompleto(clienta(ap.clienta))) + ", retira " + esc(T.cuando(fecha(ap.retiro), DIA)) : "");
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
      // Si ya está apartada para un alquiler, vuelve a la trastienda (igual que volver_de_tintoreria).
      Object.assign(p, { estado: apartadaPara(p) ? "en_trastienda" : "disponible", disponibleDesde: null });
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

    if (!r.ok) return error(T.problemaCodigo(r));
    const p = prendaPorCodigo(r.codigo);
    if (!p) return error("No hay ninguna prenda con el código " + T.verCodigo(r.codigo) + ".");

    const situaciones = compromisos(p).sort((x, y) => x.retiro.localeCompare(y.retiro)).map((a) => {
      const c = esc(nombreCompleto(clienta(a.clienta)));
      const it = a.items.find((i) => i.prenda === p.id);
      const aj = it.arreglos ? ` Ajustes: ${esc(it.arreglos)}${it.hechos ? " (hechos)" : " (sin terminar)"}.` : "";
      return a.estado === "retirado"
        ? `La tiene ${c}. Devuelve ${esc(T.cuando(fecha(a.devolucion), DIA))}.`
        : `Apartada para ${c}. Retira ${esc(T.cuando(fecha(a.retiro), DIA))}.${aj}`;
    });
    if (p.generico) situaciones.push("Accesorio genérico: se presta sin controlar si está en otro alquiler.");
    if (p.estado === "tintoreria") situaciones.unshift(`<span class="${tintoreriaAtrasada(p) ? "cuando--atrasado" : ""}">En tintorería · ${esc(textoTintoreria(p))}.</span>`);

    salida.innerHTML = `<div class="ficha">
      ${fotoHtml(p, "ficha__foto")}
      <div class="ficha__texto">
        <p class="ficha__codigo"><span class="codigo">${T.verCodigo(p.codigo)}</span>${p.codigoViejo ? ` <span class="ficha__viejo">antes ${esc(p.codigoViejo)}</span>` : ""}</p>
        <p class="ficha__nombre">${esc(p.nombre)}</p>
        <p class="ficha__datos"><span class="estado estado--${p.estado}">${NOMBRE_ESTADO[p.estado]}</span> ${T.NOMBRE_AREA[p.area]}</p>
        ${situaciones.map((s) => `<p class="ficha__situacion">${s}</p>`).join("")}
        <div class="foto-elegir__botones" data-foto-prenda="${p.id}">${p.foto ? D.botonesFoto("Cambiar foto") : D.botonesFoto()}</div>
      </div>
    </div>`;
  });

  // Foto agregada desde la ficha: se vuelve a mostrar la ficha (y las listas, que también muestran las fotos).
  D.fotoDePrendaEn($("resultado"), () => { $("form-buscar").requestSubmit(); pintarTodo(); });

  function pintarTodo() {
    pintarMensajes();
    pintarPruebas();
    pintarRetiros();
    pintarDevoluciones();
    pintarTrastienda();
    pintarTintoreria();
  }
  pintarTodo();

  // ══════════════ Barra de secciones: marca dónde está parada ══════════════
  // Con listas largas en el celular, la sección actual queda resaltada en la barra de arriba (que siempre está a la vista).
  const barra = document.querySelector(".barra");
  const atajos = [...document.querySelectorAll(".atajos a")];
  const secciones = atajos.map((a) => document.getElementById(a.hash.slice(1)));
  // Al tocar un atajo, esa sección queda marcada hasta que la persona se mueve por la página
  // (la última sección no siempre puede subir hasta la barra, porque la página se termina).
  let forzada = null;
  function marcarSeccion(i) {
    atajos.forEach((a, j) => { if (j === i) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current"); });
    // Si la barra está corrida (celular), se desliza para que el botón marcado se vea entero.
    const nav = atajos[i].parentElement, b = atajos[i];
    if (b.offsetLeft < nav.scrollLeft || b.offsetLeft + b.offsetWidth > nav.scrollLeft + nav.clientWidth) {
      nav.scrollLeft = b.offsetLeft - (nav.clientWidth - b.offsetWidth) / 2;
    }
  }
  function seccionActual() {
    if (forzada !== null) return forzada;
    const linea = barra.getBoundingClientRect().bottom + 24;
    const tops = secciones.map((s) => s.getBoundingClientRect().top);
    // Al final de la página: la última sección que se ve (la de más abajo).
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) {
      let mejor = 0;
      tops.forEach((t, i) => { if (t < innerHeight && t > tops[mejor]) mejor = i; });
      return mejor;
    }
    // Si no, la sección cuyo comienzo pasó la barra más recientemente (sirve también con dos columnas en la compu).
    let actual = 0, mejorTop = -Infinity;
    tops.forEach((t, i) => { if (t <= linea && t > mejorTop) { mejorTop = t; actual = i; } });
    return actual;
  }
  let pendiente = false;
  const actualizar = () => { pendiente = false; marcarSeccion(seccionActual()); };
  const pedir = () => { if (!pendiente) { pendiente = true; requestAnimationFrame(actualizar); } };
  addEventListener("scroll", pedir, { passive: true });
  addEventListener("resize", pedir);
  const soltar = () => { if (forzada !== null) { forzada = null; pedir(); } };
  // Se suelta al desplazarse a mano: rueda del mouse, arrastrar el dedo o teclas de desplazamiento (no al tocar un botón ni al escribir).
  for (const ev of ["wheel", "touchmove"]) addEventListener(ev, soltar, { passive: true });
  addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea, select")) return;
    if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(e.key)) soltar();
  });
  atajos.forEach((a, i) => a.addEventListener("click", () => { forzada = i; marcarSeccion(i); }));
  actualizar();
})();
