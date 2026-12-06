/* Sastrería Taya — pantalla "Hoy" (prototipo con datos de prueba).
   Muestra, para el día: los mensajes que hay que mandar a mano por WhatsApp, las pruebas por turno,
   los retiros y las devoluciones, y un buscador de prendas por código numérico.
   Las reglas de qué avisar son las mismas que la vista avisos_de_hoy de supabase/001_esquema.sql. */
(function () {
  "use strict";
  const T = window.Taya;
  const $ = (id) => document.getElementById(id);

  // En modo prueba, WhatsApp se abre SIN número: así nunca le escribimos a un desconocido.
  const MODO_PRUEBA = true;
  const LUGARES_POR_TURNO = 2;
  const HORARIO = [["10:00", "12:00"], ["16:00", "19:30"]];
  const DURACION = 30;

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

  const datos = window.crearDatosDePrueba(DIA);
  const clienta = (id) => datos.clientas.find((c) => c.id === id);
  const prenda = (id) => datos.prendas.find((p) => p.id === id);
  const nombreCompleto = (c) => c.nombre + (c.apellido ? " " + c.apellido : "");
  const fecha = (s) => new Date(s + "T00:00:00");

  // ── Lo que se marca queda en este navegador (try/catch: puede no haber almacenamiento) ──
  const CLAVE = "taya-hoy:" + HOY;
  let estado = { avisos: {}, textos: {}, pruebas: {}, retiros: {}, devoluciones: {} };
  try { estado = Object.assign(estado, JSON.parse(localStorage.getItem(CLAVE)) || {}); } catch (e) { /* sin almacenamiento */ }
  const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(estado)); } catch (e) { /* nada */ } };
  let quien = "María";
  try { quien = localStorage.getItem("taya-hoy:quien") || quien; } catch (e) { /* nada */ }
  const horaAhora = () => new Date().toTimeString().slice(0, 5);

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

  // ══════════════ Mensajes ══════════════
  function calcularAvisos() {
    const yaAvisado = (tipo, ref) => datos.avisosAnteriores.some((a) => a.tipo === tipo && a.referencia === ref);
    const lista = [];
    for (const t of datos.pruebas) {
      if (t.estado === "agendada" && t.fecha === T.iso(PROXIMO)) lista.push({ tipo: "recordatorio_prueba", ref: t.id, clienta: t.clienta, fecha: t.fecha, hora: t.hora });
    }
    for (const a of datos.alquileres) {
      const items = a.items.map((i) => prenda(i.prenda).nombre);
      if (a.estado === "listo" && !yaAvisado("prenda_lista", a.id)) lista.push({ tipo: "prenda_lista", ref: a.id, clienta: a.clienta, fecha: a.retiro, items });
      if (a.estado === "retirado" && a.devolucion === T.iso(PROXIMO)) lista.push({ tipo: "recordatorio_devolucion", ref: a.id, clienta: a.clienta, fecha: a.devolucion, items });
      if (a.estado === "retirado" && a.devolucion < HOY) lista.push({ tipo: "devolucion_atrasada", ref: a.id, clienta: a.clienta, fecha: a.devolucion, items });
    }
    // Lo más urgente primero: atrasadas, prendas listas, devoluciones de mañana, recordatorios de prueba.
    const orden = ["devolucion_atrasada", "prenda_lista", "recordatorio_devolucion", "recordatorio_prueba"];
    lista.sort((a, b) => orden.indexOf(a.tipo) - orden.indexOf(b.tipo));
    return lista.map((v) => Object.assign(v, { clave: v.tipo + ":" + v.ref }));
  }

  function textoBase(v) {
    const c = clienta(v.clienta);
    const f = fecha(v.fecha);
    const valores = { nombre: c.nombre, quien, hora: v.hora || "", prenda: v.items ? T.listaPrendas(v.items) : "" };
    if (v.tipo === "devolucion_atrasada") valores.dia = "el " + T.diaCorto.format(f);
    else valores.dia = T.cuando(f, DIA);
    valores.retiro = T.cuando(f, DIA);
    return T.rellenar(datos.plantillas[v.tipo].texto, valores);
  }
  const textoDe = (v) => estado.textos[v.clave] ?? textoBase(v);

  function enlaceWhatsApp(v, texto) {
    const numero = MODO_PRUEBA ? "" : clienta(v.clienta).celular.replace(/\D/g, "");
    return "https://wa.me/" + numero + "?text=" + encodeURIComponent(texto);
  }

  function detalle(v) {
    const f = fecha(v.fecha);
    if (v.tipo === "recordatorio_prueba") return "Prueba " + T.cuando(f, DIA) + " a las " + v.hora;
    if (v.tipo === "prenda_lista") return "Retira " + T.cuando(f, DIA) + " · " + v.items.join(", ");
    if (v.tipo === "recordatorio_devolucion") return "Devuelve " + T.cuando(f, DIA) + " · " + v.items.join(", ");
    const dias = T.diasEntre(f, DIA);
    return "Era para el " + T.diaCorto.format(f) + " (" + dias + (dias === 1 ? " día" : " días") + " de atraso) · " + v.items.join(", ");
  }

  function pintarMensajes(focoDespues) {
    const avisos = calcularAvisos();
    const pendientes = avisos.filter((v) => !estado.avisos[v.clave]);
    const hechos = avisos.filter((v) => estado.avisos[v.clave]);

    $("lista-mensajes").innerHTML = pendientes.map((v) => {
      const c = clienta(v.clienta);
      const texto = textoDe(v);
      const editado = v.clave in estado.textos;
      return `<li class="msj" data-clave="${T.esc(v.clave)}" tabindex="-1">
        <div class="msj__cabeza">
          <span class="etiqueta etiqueta--${v.tipo}">${T.esc(datos.plantillas[v.tipo].titulo)}</span>
        </div>
        <p class="msj__persona"><strong>${T.esc(nombreCompleto(c))}</strong> <span class="tel">${T.esc(T.celularLocal(c.celular))}</span></p>
        <p class="msj__detalle">${T.esc(detalle(v))}</p>
        <label class="sr" for="txt-${T.esc(v.clave)}">Mensaje para ${T.esc(c.nombre)}</label>
        <textarea id="txt-${T.esc(v.clave)}" class="msj__texto" rows="5" spellcheck="true">${T.esc(texto)}</textarea>
        <div class="msj__acciones">
          <a class="boton boton--wa" data-accion="abrir" href="${T.esc(enlaceWhatsApp(v, texto))}" target="_blank" rel="noopener">Abrir WhatsApp</a>
          ${editado ? '<button type="button" class="boton boton--texto" data-accion="original">Volver al texto original</button>' : ""}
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
    $("progreso").textContent = avisos.length
      ? hechos.filter((v) => estado.avisos[v.clave].estado === "enviado").length + " de " + avisos.length + " mandados"
      : "";
    $("n-mensajes").textContent = pendientes.length || "";

    $("mandados").hidden = hechos.length === 0;
    $("n-mandados").textContent = "(" + hechos.length + ")";
    $("lista-mandados").innerHTML = hechos.map((v) => {
      const r = estado.avisos[v.clave];
      const que = r.estado === "enviado" ? "mandado por " + r.quien + " a las " + r.hora : "no se mandó (" + r.quien + ")";
      return `<li data-clave="${T.esc(v.clave)}">
        <span><strong>${T.esc(nombreCompleto(clienta(v.clienta)))}</strong> · ${T.esc(datos.plantillas[v.tipo].titulo)} · ${T.esc(que)}</span>
        <button type="button" class="boton boton--texto" data-accion="deshacer">Deshacer</button>
      </li>`;
    }).join("");

    if (focoDespues) {
      const siguiente = $("lista-mensajes").querySelector(".msj");
      (siguiente || $("mensajes-titulo")).focus?.();
    }
  }

  const avisoPorClave = (clave) => calcularAvisos().find((v) => v.clave === clave);

  $("lista-mensajes").addEventListener("input", (e) => {
    if (!e.target.matches("textarea")) return;
    const li = e.target.closest(".msj");
    const v = avisoPorClave(li.dataset.clave);
    estado.textos[v.clave] = e.target.value;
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
      case "abrir":
        // El enlace abre WhatsApp en otra pestaña o en la app; al volver, preguntamos si se mandó.
        confirmar.hidden = false;
        break;
      case "todavia":
        confirmar.hidden = true;
        li.querySelector('[data-accion="abrir"]').focus();
        break;
      case "enviado":
      case "omitir":
        estado.avisos[v.clave] = { estado: control.dataset.accion === "enviado" ? "enviado" : "omitido", quien, hora: horaAhora(), texto: textoDe(v) };
        guardar();
        pintarMensajes(true);
        break;
      case "original":
        delete estado.textos[v.clave];
        guardar();
        pintarMensajes();
        break;
    }
  });

  $("lista-mandados").addEventListener("click", (e) => {
    const boton = e.target.closest('[data-accion="deshacer"]');
    if (!boton) return;
    delete estado.avisos[boton.closest("li").dataset.clave];
    guardar();
    pintarMensajes();
    $("mensajes-titulo").focus();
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

  function pintarPruebas() {
    const deHoy = datos.pruebas.filter((t) => t.fecha === HOY && t.estado !== "cancelada");
    const minutosAhora = ahora.getHours() * 60 + ahora.getMinutes();
    const turnos = turnosDelDia();
    let libres = 0;
    $("turnos").innerHTML = turnos.map((tu) => {
      const gente = deHoy.filter((t) => t.hora === tu.hora);
      const vacios = Math.max(0, LUGARES_POR_TURNO - gente.length);
      libres += vacios;
      const clase = !esHoyReal ? "" : tu.fin <= minutosAhora ? " turno--pasado" : tu.inicio <= minutosAhora ? " turno--ahora" : "";
      const lugares = gente.map((t) => {
        const c = clienta(t.clienta);
        const marca = estado.pruebas[t.id];
        return `<li class="lugar" data-id="${t.id}">
          <div class="lugar__datos">
            <strong>${T.esc(nombreCompleto(c))}</strong>
            <span class="tel">${T.esc(T.celularLocal(c.celular))}</span>
            ${t.notas ? `<span class="lugar__nota">${T.esc(t.notas)}</span>` : ""}
          </div>
          <div class="segmento" role="group" aria-label="¿Vino ${T.esc(c.nombre)}?">
            <button type="button" data-marca="vino" aria-pressed="${marca === "vino"}">Vino</button>
            <button type="button" data-marca="no_vino" aria-pressed="${marca === "no_vino"}">No vino</button>
          </div>
        </li>`;
      }).join("") + `<li class="lugar lugar--libre">${vacios === LUGARES_POR_TURNO ? "Turno libre" : vacios === 1 ? "1 lugar libre" : ""}</li>`.repeat(vacios ? 1 : 0);
      return `<li class="turno${clase}">
        <span class="turno__hora">${tu.hora}${clase.includes("ahora") ? ' <span class="turno__ahora">ahora</span>' : ""}</span>
        <ul class="turno__lugares" role="list">${lugares}</ul>
      </li>`;
    }).join("");
    $("pruebas-resumen").textContent = deHoy.length + (deHoy.length === 1 ? " agendada" : " agendadas") + " · " + libres + (libres === 1 ? " lugar libre" : " lugares libres");
    $("n-pruebas").textContent = deHoy.length || "";
  }

  $("turnos").addEventListener("click", (e) => {
    const b = e.target.closest("[data-marca]");
    if (!b) return;
    const id = b.closest(".lugar").dataset.id;
    estado.pruebas[id] = estado.pruebas[id] === b.dataset.marca ? undefined : b.dataset.marca;
    guardar();
    b.closest(".segmento").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(estado.pruebas[id] === x.dataset.marca)));
  });

  // ══════════════ Retiros y devoluciones ══════════════
  const saldo = (a) => a.precio - a.pagos.reduce((s, m) => s + m, 0);
  const lineasPrendas = (a, conArreglos) => a.items.map((it) => {
    const p = prenda(it.prenda);
    const ajuste = conArreglos && it.arreglos
      ? `<span class="ajuste ${it.hechos ? "ajuste--hecho" : "ajuste--pendiente"}"><b>Ajustes</b> ${T.esc(it.arreglos)}${it.hechos ? " · hechos" : " · sin terminar"}</span>`
      : "";
    return `<li><span class="codigo">${p.codigo}</span> ${T.esc(p.nombre)}${ajuste}</li>`;
  }).join("");

  function fila(a, extra, accion, marcado) {
    const c = clienta(a.clienta);
    return `<li class="fila${marcado ? " fila--hecha" : ""}" data-id="${a.id}">
      <div class="fila__cabeza">
        <p><strong>${T.esc(nombreCompleto(c))}</strong> <span class="tel">${T.esc(T.celularLocal(c.celular))}</span></p>
        ${extra}
      </div>
      <ul class="fila__prendas" role="list">${lineasPrendas(a, accion === "Entregado")}</ul>
      <div class="fila__pie">
        ${accion === "Entregado" ? `<p class="saldo">${saldo(a) > 0 ? "Cobrar al entregar: <b>" + T.pesos.format(saldo(a)) + "</b>" : "Pagado"}</p>` : "<span></span>"}
        <button type="button" class="boton boton--borde" aria-pressed="${!!marcado}">${marcado ? accion + " · " + marcado : accion}</button>
      </div>
    </li>`;
  }

  function pintarRetiros() {
    const lista = datos.alquileres.filter((a) => a.retiro === HOY && (a.estado === "listo" || a.estado === "reservado"));
    $("lista-retiros").innerHTML = lista.length
      ? lista.map((a) => fila(a, a.estado === "reservado" ? '<span class="alerta">Ajustes sin terminar</span>' : "", "Entregado", estado.retiros[a.id])).join("")
      : '<li class="vacio">No hay retiros para hoy.</li>';
    $("n-retiros").textContent = lista.length || "";
  }

  function pintarDevoluciones() {
    const lista = datos.alquileres
      .filter((a) => a.estado === "retirado" && a.devolucion <= HOY)
      .sort((x, y) => x.devolucion.localeCompare(y.devolucion));
    $("lista-devoluciones").innerHTML = lista.length
      ? lista.map((a) => {
          const dias = T.diasEntre(fecha(a.devolucion), DIA);
          const extra = dias > 0 ? `<span class="alerta alerta--fuerte">Atrasada ${dias} ${dias === 1 ? "día" : "días"}</span>` : "";
          return fila(a, extra, "Recibida", estado.devoluciones[a.id]);
        }).join("")
      : '<li class="vacio">No hay devoluciones para hoy.</li>';
    $("n-devoluciones").textContent = lista.length || "";
  }

  function alternar(lista, cual) {
    lista.addEventListener("click", (e) => {
      const b = e.target.closest(".fila__pie button");
      if (!b) return;
      const id = b.closest(".fila").dataset.id;
      estado[cual][id] = estado[cual][id] ? undefined : horaAhora();
      guardar();
      cual === "retiros" ? pintarRetiros() : pintarDevoluciones();
      lista.querySelector(`[data-id="${id}"] .fila__pie button`).focus();
    });
  }
  alternar($("lista-retiros"), "retiros");
  alternar($("lista-devoluciones"), "devoluciones");

  // ══════════════ Buscar prenda por código ══════════════
  const NOMBRE_ESTADO = { disponible: "Disponible", en_deposito: "En depósito", alquilada: "Alquilada", tintoreria: "Tintorería", arreglo: "En reparación", baja: "De baja" };
  const NOMBRE_AREA = { mujer: "Mujer", hombre: "Hombre", nina: "Niña", nino: "Niño", accesorio: "Accesorio" };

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
    if (!p) return error("No hay ninguna prenda con el código " + r.codigo + ".");

    const a = datos.alquileres.find((x) => x.items.some((i) => i.prenda === p.id) && ["reservado", "listo", "retirado"].includes(x.estado));
    let situacion = "";
    if (a) {
      const c = nombreCompleto(clienta(a.clienta));
      situacion = a.estado === "retirado"
        ? `La tiene ${T.esc(c)}. Devuelve ${T.esc(T.cuando(fecha(a.devolucion), DIA))}.`
        : `Apartada para ${T.esc(c)}. Retira ${T.esc(T.cuando(fecha(a.retiro), DIA))}.`;
      const it = a.items.find((i) => i.prenda === p.id);
      if (it.arreglos) situacion += ` Ajustes: ${T.esc(it.arreglos)}${it.hechos ? " (hechos)" : " (sin terminar)"}.`;
    } else if (p.estado === "tintoreria" && p.disponibleDesde) {
      situacion = "Vuelve a estar disponible " + T.esc(T.cuando(fecha(p.disponibleDesde), DIA)) + ".";
    }
    salida.innerHTML = `<div class="ficha">
      <p class="ficha__codigo"><span class="codigo">${p.codigo}</span>${p.codigoViejo ? ` <span class="ficha__viejo">antes ${T.esc(p.codigoViejo)}</span>` : ""}</p>
      <p class="ficha__nombre">${T.esc(p.nombre)}</p>
      <p class="ficha__datos"><span class="estado estado--${p.estado}">${NOMBRE_ESTADO[p.estado]}</span> ${NOMBRE_AREA[p.area]}</p>
      ${situacion ? `<p class="ficha__situacion">${situacion}</p>` : ""}
    </div>`;
  });

  pintarMensajes();
  pintarPruebas();
  pintarRetiros();
  pintarDevoluciones();
})();
