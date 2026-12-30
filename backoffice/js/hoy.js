/* Sastrería Taya — pantalla "Hoy", conectada a Supabase (11/12/2026).
   Cada acción llama a una función de la base (supabase/001 a 009; "Cambiar grifa" está solo en Inventario):
     anotar prueba → anotar_prueba · alquilar → crear_alquiler · agregar prenda → agregar_prendas
     ajuste hecho → marcar_ajuste · entregar → entregar_alquiler · recibir → registrar_devolucion
     volvió → volver_de_tintoreria · retira hoy → adelantar_retiro · mensajes → estado_aviso (al abrir WhatsApp) y registrar_aviso
     y los "Deshacer" (deshacer_entrega, deshacer_devolucion, deshacer_volvio, deshacer_aviso).
   Los mensajes del día salen de la vista avisos_de_hoy. Los datos y utilidades comunes están en comun.js y base.js. */
window.TayaDatos.listo.then(function () {
  "use strict";
  const T = window.Taya;
  const D = window.TayaDatos;
  const $ = (id) => document.getElementById(id);
  const { ahora, DIA, HOY, PROXIMO, esHoyReal, notaCerrado, datos, guardar, fecha, clienta, prenda, prendaPorCodigo,
    nombreCompleto, nombreEnAlquiler, compromisos, chocaFechas, regalosDe, cambiarEstado, NOMBRE_ESTADO, avisar, avisarError, fotoHtml,
    tintoreriaAtrasada, textoTintoreria, apartadaPara, fueraDelLocal,
    avisoCumple, llenarCumple, leerCumple, accion, guardarTextos, avisoDebe, marcaDemo,
    prendaPorCodigoAnterior, problemaCodigoAnterior, anterioresHtml, avisoReemplazadaHtml } = D;
  const B = D.base;

  // En modo demostración, WhatsApp se abre SIN número: así nunca le escribimos a un desconocido.
  const modoPrueba = () => datos.modoDemo;
  // Turnos (horario, duración y probadores de "Configuración"): en comun.js, los mismos que usa "Agenda".
  const LUGARES_POR_TURNO = D.LUGARES_POR_TURNO;
  const DIAS_TINTORERIA = D.DIAS_TINTORERIA;
  // Quien inició sesión firma los mensajes.
  const quien = datos.yo.nombre;

  const pagado = (a) => a.pagos.reduce((s, p) => s + p.monto, 0);
  const saldo = (a) => a.precio - pagado(a);
  const esc = T.esc;

  // ── Cabecera ──
  const tituloDia = T.diaLargo.format(DIA).replace(",", "");
  $("fecha").textContent = tituloDia.charAt(0).toUpperCase() + tituloDia.slice(1);
  if (notaCerrado) { $("cerrado").textContent = notaCerrado; $("cerrado").hidden = false; }

  // ══════════════ Mensajes ══════════════
  // Los mensajes del día los calcula la base (vista avisos_de_hoy, con las reglas de 001, 003 y 005).
  // La prenda en el mensaje a la clienta, corta (26/12/2026, Ale): «tu vestido y los accesorios».
  // Sale del área de la prenda (la primera cifra de la grifa); un nombre que empieza con "Saco" es «saco».
  // Smoking y frac son «traje». Los accesorios (área 5, genéricos o no, con o sin comentario) van todos juntos
  // como «los accesorios», al final. Dos iguales: «tus 2 trajes». La primera lleva «tu», las demás «el».
  // Solo accesorios: «tus accesorios». La pantalla y la etiqueta siguen con el nombre completo.
  const PRENDA_CORTA = { mujer: "vestido", nina: "vestido de niña", hombre: "traje", nino: "traje de niño" };
  function prendaCorta(p) {
    if (/^saco\b/i.test(p.nombre)) return p.area === "nino" ? "saco de niño" : "saco";
    return PRENDA_CORTA[p.area] || "prenda";
  }
  function tuPrenda(items) {
    const ps = items.map((i) => prenda(i.prenda)).filter(Boolean);
    const grupos = [];   // [nombre corto, cuántas], en el orden en que se cargaron
    for (const p of ps.filter((x) => x.area !== "accesorio")) {
      const n = prendaCorta(p);
      const g = grupos.find((x) => x[0] === n);
      if (g) g[1]++; else grupos.push([n, 1]);
    }
    const plural = (n) => n.replace(/^(\S+)/, "$1s");   // vestido de niña → vestidos de niña
    const partes = grupos.map(([n, k], i) => (i === 0 ? (k > 1 ? `tus ${k} ${plural(n)}` : `tu ${n}`) : (k > 1 ? `los ${k} ${plural(n)}` : `el ${n}`)));
    if (ps.some((x) => x.area === "accesorio")) partes.push(partes.length ? "los accesorios" : "tus accesorios");
    return partes.length < 2 ? partes.join("") : partes.slice(0, -1).join(", ") + " y " + partes[partes.length - 1];
  }

  function calcularAvisos() {
    const lista = datos.avisosDeHoy.filter((v) => clienta(v.clienta) && datos.plantillas[v.tipo]).map((v) => {
      const a = datos.alquileres.find((x) => x.id === v.ref);
      return Object.assign({}, v, a ? { items: a.items.map((i) => nombreEnAlquiler(prenda(i.prenda), i)), tuPrenda: tuPrenda(a.items) } : {});
    });
    // Lo más urgente primero.
    const orden = ["devolucion_atrasada", "retiro_atrasado", "prenda_lista", "recordatorio_devolucion", "confirmacion_prueba", "recordatorio_prueba", "agradecimiento"];
    lista.sort((a, b) => orden.indexOf(a.tipo) - orden.indexOf(b.tipo));
    return lista.map((v) => Object.assign(v, { clave: v.tipo + ":" + v.ref }));
  }

  function textoBase(v) {
    const f = fecha(v.fecha);
    return T.rellenar(datos.plantillas[v.tipo].texto, {
      nombre: clienta(v.clienta).nombre, quien, hora: v.hora || "",
      // {prenda}: el nombre completo (plantillas anteriores al 011); {tu_prenda}: la frase corta del 011.
      prenda: v.items ? T.listaPrendas(v.items) : "", tu_prenda: v.tuPrenda || "",
      dia: ["devolucion_atrasada", "retiro_atrasado"].includes(v.tipo) ? "el " + T.diaCorto.format(f) : T.cuando(f, DIA),
      retiro: T.cuando(f, DIA),
    });
  }
  const textoDe = (v) => datos.textos[v.clave] ?? textoBase(v);
  const enlaceWhatsApp = (v, texto) =>
    "https://wa.me/" + (modoPrueba() ? "" : T.celularWhatsApp(clienta(v.clienta).celular)) + "?text=" + encodeURIComponent(texto);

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

  // Mensajes con la pregunta "¿Lo mandaste?" abierta (19/12/2026). Al volver de WhatsApp la pantalla se refresca
  // (refrescar, en comun.js) y vuelve a dibujar la lista: sin esto la pregunta se cerraba y había que tocar
  // "Enviar" otra vez para poder marcar "Sí, mandado".
  const preguntando = new Set();
  const preguntar = (li, abierta) => {
    li.querySelector(".msj__confirmar").hidden = !abierta;
    preguntando[abierta ? "add" : "delete"](li.dataset.clave);
  };

  function pintarMensajes(enfocarSiguiente) {
    const pendientes = calcularAvisos();
    // Lo que ya se resolvió hoy (sin contar el "prenda lista" que se omite solo cuando el alquiler no lleva ajustes).
    const resueltos = datos.avisos.filter((r) => !(r.estado === "omitido" && r.texto === "Sin ajustes"));
    const enviados = resueltos.filter((r) => r.estado === "enviado").length;

    $("lista-mensajes").innerHTML = pendientes.map((v) => {
      const c = clienta(v.clienta);
      const texto = textoDe(v);
      return `<li class="msj" data-clave="${esc(v.clave)}" tabindex="-1">
        <span class="etiqueta etiqueta--${v.tipo}">${esc(datos.plantillas[v.tipo].titulo)}</span>
        <p class="msj__persona"><strong>${esc(nombreCompleto(c))}</strong> <span class="tel">${esc(T.celularLocal(c.celular))}</span>${marcaDemo(c)}${avisoDebe(c)}</p>
        <p class="msj__detalle">${esc(detalle(v))}</p>
        <label class="sr" for="txt-${esc(v.clave)}">Mensaje para ${esc(c.nombre)}</label>
        <textarea id="txt-${esc(v.clave)}" class="msj__texto" rows="5">${esc(texto)}</textarea>
        <div class="msj__acciones">
          <a class="boton boton--wa" data-accion="abrir" href="${esc(enlaceWhatsApp(v, texto))}" target="_blank" rel="noopener">Enviar</a>
          ${v.clave in datos.textos ? '<button type="button" class="boton boton--texto" data-accion="original">Volver al texto original</button>' : ""}
          <button type="button" class="boton boton--texto" data-accion="omitir">No mandar</button>
        </div>
        <p class="ayuda ayuda--chica msj__listo" role="status" hidden>Nadie lo mandó todavía. Tocá otra vez "Enviar".</p>
        <div class="msj__confirmar"${preguntando.has(v.clave) ? "" : " hidden"}>
          <p>¿Lo mandaste?</p>
          <button type="button" class="boton boton--oscuro" data-accion="enviado">Sí, mandado</button>
          <button type="button" class="boton boton--borde" data-accion="todavia">Todavía no</button>
        </div>
      </li>`;
    }).join("");
    // Lo que ya no está en la lista (mandado o no mandado, por quien sea) deja de estar preguntando.
    for (const clave of preguntando) if (!pendientes.some((v) => v.clave === clave)) preguntando.delete(clave);

    $("mensajes-vacio").hidden = pendientes.length > 0;
    const total = pendientes.length + resueltos.length;
    $("progreso").textContent = total ? enviados + " de " + total + " mandados" : "";
    $("n-mensajes").textContent = pendientes.length || "";
    $("mandados").hidden = resueltos.length === 0;
    $("n-mandados").textContent = "(" + resueltos.length + ")";
    $("lista-mandados").innerHTML = resueltos.map((r, i) => {
      const que = r.estado === "enviado" ? "mandado por " + r.quien + " a las " + r.hora : "no se mandó (" + r.quien + ")";
      return `<li data-id="${r.id}">
        <span><strong>${esc(nombreCompleto(clienta(r.clienta)))}</strong> · ${esc(datos.plantillas[r.tipo].titulo)} · ${esc(que)}</span>
        <button type="button" class="boton boton--texto" data-accion="deshacer">Deshacer</button>
      </li>`;
    }).join("");

    if (enfocarSiguiente) ($("lista-mensajes").querySelector(".msj") || $("mensajes-titulo")).focus();
  }

  const avisoPorClave = (clave) => calcularAvisos().find((v) => v.clave === clave);

  // ── Que un mensaje no se mande dos veces (19/12/2026, supabase/007) ──
  // Al tocar "Enviar" (antes "Abrir WhatsApp", 20/12/2026) se pregunta a la base si alguien ya lo mandó hoy. Si lo mandó otra persona, no se abre
  // WhatsApp: se avisa quién y a qué hora y la lista se vuelve a leer (pasa a "Mandados").
  // Abrir una ventana después de esperar la respuesta: los navegadores solo lo permiten mientras todavía cuentan el
  // toque (Chrome de Android, unos 5 segundos; Safari de iPhone, alrededor de 1). Si ya no lo permiten, el mensaje
  // queda "verificado" por un minuto y el segundo toque abre el enlace común, sin preguntar de nuevo.
  // Sin conexión (o si la base tarda más de 3 segundos) se abre igual: no se traba el trabajo, y la base controla
  // de todos modos al marcar "Sí, mandado".
  const conLimite = (promesa, ms) => Promise.race([promesa, new Promise((_, no) => setTimeout(() => no(new Error("tarda")), ms))]);
  async function abrirSiNadieLoMando(enlace, li, v) {
    if (enlace.getAttribute("aria-busy") === "true") return;
    const etiqueta = enlace.textContent;
    enlace.setAttribute("aria-busy", "true");
    enlace.textContent = "Revisando…";
    let fila = null;
    try { fila = (await conLimite(B.rpc("estado_aviso", { p_tipo: v.tipo, p_referencia: v.ref }), 3000) || [])[0] || null; }
    catch (err) { fila = null; }
    enlace.removeAttribute("aria-busy");
    enlace.textContent = etiqueta;
    if (fila && fila.estado === "enviado" && !fila.mio) {
      accion(async () => { throw new Error("Ya lo mandó " + fila.quien + " a las " + fila.hora); });
      return;
    }
    const sePuede = !navigator.userActivation || navigator.userActivation.isActive;
    const ventana = sePuede ? window.open(enlace.href, "_blank") : null;
    if (ventana) {
      try { ventana.opener = null; } catch (err) { /* otra página: no hace falta */ }
      preguntar(li, true);
      return;
    }
    li.dataset.verificado = String(Date.now());
    li.querySelector(".msj__listo").hidden = false;
    enlace.focus();
  }
  $("lista-mensajes").addEventListener("input", (e) => {
    if (!e.target.matches("textarea")) return;
    const li = e.target.closest(".msj");
    const v = avisoPorClave(li.dataset.clave);
    datos.textos[v.clave] = e.target.value;
    guardarTextos();
    li.querySelector('[data-accion="abrir"]').href = enlaceWhatsApp(v, e.target.value);
  });
  $("lista-mensajes").addEventListener("click", (e) => {
    const control = e.target.closest("[data-accion]");
    if (!control) return;
    const li = control.closest(".msj");
    const v = avisoPorClave(li.dataset.clave);
    switch (control.dataset.accion) {
      case "abrir":
        // Ya se consultó hace menos de un minuto y nadie lo había mandado: el enlace se abre solo, como siempre.
        if (Date.now() - Number(li.dataset.verificado || 0) < 60000) { preguntar(li, true); break; }
        e.preventDefault();
        abrirSiNadieLoMando(control, li, v);
        break;
      case "todavia": preguntar(li, false); li.querySelector('[data-accion="abrir"]').focus(); break;
      case "enviado":
      case "omitir":
        accion(() => B.rpc("registrar_aviso", { p_tipo: v.tipo, p_referencia: v.ref, p_clienta: v.clienta,
          p_estado: control.dataset.accion === "enviado" ? "enviado" : "omitido", p_texto: textoDe(v) }))
          .then(() => ($("lista-mensajes").querySelector(".msj") || $("mensajes-titulo")).focus());
        break;
      case "original":
        delete datos.textos[v.clave]; guardarTextos(); pintarMensajes(); break;
    }
  });
  $("lista-mandados").addEventListener("click", (e) => {
    if (!e.target.closest('[data-accion="deshacer"]')) return;
    accion(() => B.rpc("deshacer_aviso", { p_aviso: e.target.closest("li").dataset.id })).then(() => $("mensajes-titulo").focus());
  });

  // ══════════════ Pruebas por turno ══════════════
  const turnosDelDia = () => D.turnosDelDia(HOY);
  const pruebasDeHoy = () => D.pruebasDelDia(HOY);
  const alquilerDePrueba = (t) => datos.alquileres.find((a) => a.prueba === t.id);

  function pintarPruebas() {
    const deHoy = pruebasDeHoy();
    const minutosAhora = ahora.getHours() * 60 + ahora.getMinutes();
    let libres = 0;
    $("turnos").innerHTML = turnosDelDia().map((tu) => {
      const gente = deHoy.filter((t) => t.hora === tu.hora);
      const vacios = tu.bloqueado !== null ? 0 : Math.max(0, LUGARES_POR_TURNO - gente.length);
      libres += vacios;
      const clase = !esHoyReal ? "" : tu.fin <= minutosAhora ? " turno--pasado" : tu.inicio <= minutosAhora ? " turno--ahora" : "";
      const lugares = gente.map((t, i) => {
        const c = clienta(t.clienta);
        const alq = alquilerDePrueba(t);
        const marcas = [
          i >= LUGARES_POR_TURNO ? '<span class="marca">Extra</span>' : "",
          t.origen === "local" ? '<span class="marca">Anotada en el local</span>' : "",
          t.demo || c.demo ? '<span class="marca marca--demo">Demo</span>' : "",
          t.origen === "web" ? '<span class="marca">Reserva web</span>' : "",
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
          ${t.estado === "vino" ? '<button type="button" class="boton boton--oscuro boton--chico" data-alquilar>Eligió prenda</button>' : ""}
          ${t.estado === "vino" && t.acompanante ? '<button type="button" class="boton boton--borde boton--chico" data-crear-cliente>Crear como cliente</button>' : ""}`;
        return `<li class="lugar" data-id="${t.id}">
          <div class="lugar__datos">
            <strong>${esc(t.acompanante || nombreCompleto(c))}</strong>
            ${D.vinoCon(t) ? `<span class="lugar__nota">${t.estado === "vino" ? "Vino" : "Viene"} con ${esc(D.vinoCon(t))}</span>` : ""}
            <span class="tel">${esc(T.celularLocal(c.celular))}</span>
            ${avisoDebe(c)}
            ${t.notas ? `<span class="lugar__nota">${esc(t.notas)}</span>` : ""}
            ${marcas ? `<span class="lugar__marcas">${marcas}</span>` : ""}
            ${cumple ? `<span class="cumple-aviso">${esc(cumple)} · ofrecé una atención</span>` : ""}
          </div>
          <div class="lugar__acciones">${acciones}</div>
        </li>`;
      }).join("");
      const libre = tu.bloqueado !== null ? `<li class="lugar lugar--libre lugar--bloqueado"><span>${esc(D.textoBloqueo(tu.bloqueado))}</span></li>`
        : vacios
        ? `<li class="lugar lugar--libre"><button type="button" data-anotar="${tu.hora}">${vacios === LUGARES_POR_TURNO ? "Turno libre" : vacios === 1 ? "1 lugar libre" : vacios + " lugares libres"} · <span>Anotar</span></button></li>`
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
      const nuevo = t.estado === marca.dataset.marca ? "agendada" : marca.dataset.marca;
      accion(() => B.actualizar("pruebas", t.id, { estado: nuevo }), nuevo !== "vino" ? null
        : t.acompanante ? "Si es un adulto, tocá «Crear como cliente» para que el alquiler quede a su nombre. Si es menor, seguí con «Eligió prenda»."
        : "Si eligió una prenda, tocá «Eligió prenda».")
        .then(() => $("turnos").querySelector(`[data-id="${t.id}"] [data-marca="${marca.dataset.marca}"]`)?.focus());
    }
    if (e.target.closest("[data-alquilar]")) abrirAlquiler(lugar.dataset.id);
    // Acompañante de una reserva web: pasa a tener su propia ficha (hoja en comun.js, supabase/017).
    if (e.target.closest("[data-crear-cliente]"))
      D.abrirCrearCliente(lugar.dataset.id, (id) => $("turnos").querySelector(`[data-id="${id}"] [data-alquilar]`)?.focus());
  });

  // ── Anotar una prueba en el local: la hoja está en comun.js (la comparte con "Agenda") ──
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-anotar]");
    if (!b) return;
    const turnos = turnosDelDia();
    const minutosAhora = ahora.getHours() * 60 + ahora.getMinutes();
    const abiertos = turnos.filter((t) => t.bloqueado === null);
    const sugerido = b.dataset.anotar || ((esHoyReal ? abiertos.find((t) => t.fin > minutosAhora) : abiertos[0]) || turnos[0] || {}).hora;
    D.abrirAnotar(HOY, sugerido, (id) => $("turnos").querySelector(`[data-id="${id}"] button`)?.focus());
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
      // Acompañante sin ficha propia (un menor): el alquiler es de quien reservó y ya queda escrito quién lo usa.
      $("al-usa").value = b.prueba.acompanante || "";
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
          ${p.generico ? `<label class="sr" for="al-com-${i}">Comentario para ${esc(p.nombre)}</label>
          <input id="al-com-${i}" type="text" class="al-prenda__ajuste al-prenda__comentario" maxlength="60" placeholder="Comentario: cuál lleva (sandalias negras…)" value="${esc(it.comentario || "")}" autocomplete="off">` : ""}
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
    const fue = !p && prendaPorCodigoAnterior(r.codigo);
    if (fue) return mal("La grifa " + T.verCodigo(r.codigo) + " se reemplazó: «" + fue.prenda.nombre + "» ahora es " + T.verCodigo(fue.prenda.codigo) + ". Escribí ese código.");
    if (!p) return mal("No hay ninguna prenda con el código " + T.verCodigo(r.codigo) + ". Si es nueva, usá «Es una prenda nueva».");
    if (enBorrador(r.codigo)) return mal("Esa prenda ya está en la lista.");
    if (borrador.alquiler && borrador.alquiler.items.some((i) => i.prenda === p.id)) return mal("Esa prenda ya es parte de este alquiler.");
    if (p.estado === "baja" || p.estado === "arreglo") return mal("Esa prenda no se puede alquilar ahora (" + NOMBRE_ESTADO[p.estado].toLowerCase() + ").");
    if (tintoreriaAtrasada(p)) avisar("Ojo: " + T.verCodigo(p.codigo) + " sigue en tintorería. " + textoTintoreria(p) + ".");
    err.textContent = "";
    $("al-codigo").removeAttribute("aria-invalid");
    $("al-codigo").value = "";
    borrador.items.push({ prenda: p.id, arreglos: "", comentario: "" });
    pintarBorrador();
    $("al-prendas").querySelector(`[data-i="${borrador.items.length - 1}"] input`).focus();
  }
  $("al-prendas").addEventListener("input", (e) => {
    const li = e.target.closest(".al-prenda");
    // Genérico (20/12/2026): el segundo campo es el comentario, que se ve pegado al nombre («Zapatos (sandalias negras)»).
    if (li) borrador.items[Number(li.dataset.i)][e.target.matches(".al-prenda__comentario") ? "comentario" : "arreglos"] = e.target.value;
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
      // Numeración: al agregar, las prendas nuevas siguen a las que ya tiene el alquiler; entre las que se cargan
      // juntas, por código de grifa (el mismo orden que usa base.js al leer el alquiler guardado).
      const yaTiene = borrador.modo === "nuevo" ? 0 : borrador.alquiler.items.length;
      const codigos = borrador.items.map((x) => String(datosDeItem(x).codigo)).sort();
      mostrarEtiqueta({ clienta: clienta(borrador.clienta), retiro, prenda: datosDeItem(it), arreglos: it.arreglos, comentario: (it.comentario || "").trim(),
        numero: yaTiene + codigos.indexOf(String(datosDeItem(it).codigo)) + 1, total: yaTiene + borrador.items.length,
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
    if (problemaCodigoAnterior(r.codigo)) return mal(problemaCodigoAnterior(r.codigo), "al-nueva-codigo");
    if (enBorrador(r.codigo)) return mal("Ese código ya está en la lista.", "al-nueva-codigo");
    const nombre = $("al-nueva-nombre").value.trim();
    if (!nombre) return mal("Escribí el nombre de la prenda nueva.", "al-nueva-nombre");
    const area = $("al-nueva-area").value;
    borrador.items.push({
      nueva: { codigo: r.codigo, nombre, area, archivo: D.fotoDe($("al-nueva-foto")), vista: (D.fotoDe($("al-nueva-foto")) || {}).vista || null,
        generico: area === "accesorio" && $("al-nueva-generico").checked },
      arreglos: "", comentario: "",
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

  // Las prendas del borrador como las espera la base (sumar_prenda). Las nuevas suben antes su foto, si tienen.
  async function prendasParaLaBase() {
    const lista = [];
    for (const it of borrador.items) {
      if (it.nueva) {
        const n = it.nueva;
        const foto_url = n.archivo ? await B.subirFoto(n.codigo, n.archivo) : null;
        lista.push({ nueva: { codigo: n.codigo, nombre: n.nombre, area: n.area, foto_url, generico: !!n.generico }, arreglos: it.arreglos.trim(), comentario: (it.comentario || "").trim() });
      } else lista.push({ prenda_id: it.prenda, arreglos: it.arreglos.trim(), comentario: (it.comentario || "").trim() });
    }
    return lista;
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
      const cu = leerCumple("al-cumple-dia", "al-cumple-mes");
      if (cu.error) return error(cu.error, cu.foco);
      const regalo = $("al-regalo-si").checked;
      accion(async () => B.rpc("crear_alquiler", { p: {
        clienta_id: t.clienta, prueba_id: t.id, tipo_evento: $("al-evento").value || null, fecha_retiro: retiro, fecha_devolucion: devolucion,
        precio, sena, medio: $("al-medio").value, regalo, regalo_detalle: regalo ? $("al-regalo-detalle").value.trim() : null,
        usa_nombre: $("al-usa").value.trim() || null, cumple_dia: cu.dia, cumple_mes: cu.mes, prendas: await prendasParaLaBase() } }),
      (id) => {
        dlgAlq.close();
        const a = datos.alquileres.find((x) => x.id === id);
        if (!a) return "Alquiler guardado.";
        const fuera = fueraDelLocal(a);
        return a.estado === "reservado" ? "Alquiler guardado. Las prendas están en la trastienda para los ajustes."
          : fuera.length ? "Alquiler guardado. Sin ajustes: queda en Retiros, pero se entrega cuando vuelva la prenda " + T.verCodigo(fuera[0].codigo) + "."
          : "Alquiler guardado. Sin ajustes: está pronto en Retiros.";
      }, (msg) => error(msg));
    } else {
      // agregar_prendas: suma las prendas y, si alguna trae ajustes, el alquiler vuelve a "esperando ajustes".
      const a = borrador.alquiler;
      const cuantas = borrador.items.length;
      accion(async () => B.rpc("agregar_prendas", { p_alquiler: a.id, p_prendas: await prendasParaLaBase(), p_suma_precio: leerPesos("al-suma-precio") }),
        () => {
          dlgAlq.close();
          const ahora = datos.alquileres.find((x) => x.id === a.id);
          // Las etiquetas que ya estaban dicen "de N" con el total anterior: hay que reimprimirlas.
          return (cuantas === 1 ? "Prenda agregada" : cuantas + " prendas agregadas") + " al alquiler de " + clienta(a.clienta).nombre + "."
            + " Ahora son " + ahora.items.length + ": reimprimí las etiquetas desde la Trastienda.";
        }, (msg) => error(msg));
    }
  });

  // ══════════════ Etiqueta adhesiva ══════════════
  // Desde el 19/12/2026 está en comun.js (mostrarEtiqueta y los botones data-etiqueta="alquiler|prenda"),
  // porque también se reimprime después de cambiar una grifa en Inventario.
  const mostrarEtiqueta = D.mostrarEtiqueta;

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
      B.actualizar("alquileres", a.id, { regalo: a.regalo, regalo_detalle: a.regalo ? a.regaloDetalle || null : null }).catch((err) => avisarError(err.message));
    });
    // El detalle se guarda al salir del campo.
    $(lista).addEventListener("change", (e) => {
      if (!e.target.matches("[data-regalo-detalle]")) return;
      const a = datos.alquileres.find((x) => x.id === e.target.closest(".fila").dataset.id);
      a.regaloDetalle = e.target.value.trim();
      B.actualizar("alquileres", a.id, { regalo_detalle: a.regaloDetalle || null }).then(() => avisar("Regalo anotado.")).catch((err) => avisarError(err.message));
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
  // En la Trastienda, cada prenda dice si ya está pronta: el alquiler entero espera ahí hasta terminar todos los ajustes
  // (por ejemplo, si se agregó una prenda con ajuste a un alquiler que ya estaba en Retiros). 11/12/2026.
  const notaTrastienda = (a, it, i) => {
    const numero = a.items.length > 1 ? `Prenda ${i + 1}/${a.items.length} · ` : "";
    const pronta = !it.arreglos || it.hechos;
    const texto = !it.arreglos ? "Pronta, sin ajustes" : it.hechos ? "Ajustes hechos" : "Ajustes sin terminar";
    return `<span class="nota-prenda nota-prenda--${pronta ? "pronta" : "falta"}">${numero}${texto}</span>`;
  };
  const lineasPrendas = (a, conAjustes, conBotones, enTrastienda) => a.items.map((it, i) => {
    const p = prenda(it.prenda);
    let ajuste = "";
    if (conAjustes && it.arreglos) {
      ajuste = `<span class="ajuste ${it.hechos ? "ajuste--hecho" : "ajuste--pendiente"}"><b>Ajustes</b> ${esc(it.arreglos)}${conBotones ? "" : it.hechos ? " · hechos" : " · sin terminar"}</span>`;
      if (conBotones) ajuste += `<button type="button" class="boton boton--borde boton--chico" data-ajuste="${it.prenda}" aria-pressed="${it.hechos}">${it.hechos ? "Ajuste hecho" : "Marcar ajuste hecho"}</button>`;
    }
    // aria-pressed: ya impresa (y no cambió nada desde entonces): queda en verde en la barra.
    const etiqueta = conBotones ? `<button type="button" class="boton boton--texto boton--chico" data-etiqueta="${a.id}|${it.prenda}" aria-pressed="${D.etiquetaImpresa(a, it)}">Imprimir etiqueta</button>` : "";
    const nota = enTrastienda ? notaTrastienda(a, it, i) : "";
    return `<li class="linea-prenda">${fotoHtml(p, "mini")}<div><span class="codigo">${T.verCodigo(p.codigo)}</span> ${esc(nombreEnAlquiler(p, it))}${nota}${fueraHtml(a, p)}${ajuste}${etiqueta}</div></li>`;
  }).join("");

  // Cabecera de cada fila: la clienta (o el adulto responsable) y, si la usa otra persona, quién.
  const cabezaFila = (c, extra, a) => `<div class="fila__cabeza">
      <p><strong>${esc(nombreCompleto(c))}</strong> <span class="tel">${esc(T.celularLocal(c.celular))}</span>${marcaDemo(a && a.demo ? a : c)}${avisoDebe(c)}</p>${extra || ""}
    </div>${a && a.usaNombre ? `<p class="fila__usa">Lo usa: ${esc(a.usaNombre)}</p>` : ""}`;

  // Lista plegada de los próximos días (26/12/2026, Ale), en Retiros y Devoluciones: va al final de la lista del día
  // y arranca cerrada para no alargar la pantalla. Si se abre, queda abierta aunque la lista se vuelva a dibujar
  // (después de agregar una prenda, de un "Deshacer"…). El buscador la abre cuando lleva a una tarjeta de adentro.
  const plegablesAbiertos = new Set();
  const plegable = (clave, titulo, ayuda, filas) => filas.length ? `<li class="filas__plegable">
      <details data-plegable="${clave}"${plegablesAbiertos.has(clave) ? " open" : ""}>
        <summary><span>${titulo}</span> <span class="cuenta">${filas.length}</span></summary>
        <p class="ayuda ayuda--chica">${ayuda}</p>
        <ul class="filas" role="list">${filas.join("")}</ul>
      </details></li>` : "";
  // "toggle" no sube por el documento: se escucha en la fase de captura.
  document.addEventListener("toggle", (e) => {
    const k = e.target.dataset && e.target.dataset.plegable;
    if (k) e.target.open ? plegablesAbiertos.add(k) : plegablesAbiertos.delete(k);
  }, true);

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
      + plegable("retiros", "Retiros en los próximos días", "Ya están prontas. Si viene antes, tocá «Retira hoy».", proximos.map(filaRetiroProximo));
    $("n-retiros").textContent = hoy.filter((a) => !a.retiradoHoy).length || "";
  }
  $("lista-retiros").addEventListener("click", (e) => {
    const fila = e.target.closest(".fila");
    if (!fila) return;
    const a = datos.alquileres.find((x) => x.id === fila.dataset.id);
    const b = e.target.closest("[data-entregar]");
    if (b && fueraDelLocal(a).length) return avisarError("La prenda " + T.verCodigo(fueraDelLocal(a)[0].codigo) + " todavía no está en el local.");
    if (b) {
      accion(() => B.rpc("entregar_alquiler", { p_alquiler: a.id, p_cobrar_saldo: b.dataset.entregar === "cobrar", p_medio: "efectivo" }),
        "Entregado a " + clienta(a.clienta).nombre + ".");
    }
    if (e.target.closest("[data-volver-fecha]")) {
      const era = a.retiroAgendado;
      accion(() => B.rpc("volver_retiro", { p_alquiler: a.id }), "Vuelve a retirar " + T.cuando(fecha(era), DIA) + ": pasó a Retiros en los próximos días.");
    }
    if (e.target.closest("[data-deshacer-retiro]")) accion(() => B.rpc("deshacer_entrega", { p_alquiler: a.id }));
  });

  // Devoluciones: las de hoy (y atrasadas) y, plegadas, las que devuelven en los próximos días: si la clienta la trae
  // antes, se recibe igual (26/12/2026; registrar_devolucion no mira la fecha). Ya devuelta, deja de bloquear sus fechas.
  const botonesRecibir = `<div class="fila__acciones">
          <button type="button" class="boton boton--oscuro" data-recibir="tintoreria">Recibida: a tintorería</button>
          <button type="button" class="boton boton--borde" data-recibir="disponible">Recibida: queda disponible</button>
        </div>`;
  function filaDevolucionProxima(a) {
    return `<li class="fila" data-id="${a.id}">${cabezaFila(clienta(a.clienta), "", a)}
      <p class="fila__cuando">Devuelve ${esc(T.cuando(fecha(a.devolucion), DIA))}${a.evento ? " · " + esc(a.evento) : ""}</p>
      <ul class="fila__prendas" role="list">${lineasPrendas(a, false)}</ul>
      <p class="fila__pregunta">Si la trae antes, ¿a dónde va?</p>
      ${botonesRecibir}</li>`;
  }
  function pintarDevoluciones() {
    const lista = datos.alquileres
      .filter((a) => (a.estado === "retirado" && a.devolucion <= HOY) || a.devueltoHoy)
      .sort((x, y) => x.devolucion.localeCompare(y.devolucion));
    const proximas = datos.alquileres.filter((a) => a.estado === "retirado" && a.devolucion > HOY && !a.devueltoHoy)
      .sort((x, y) => x.devolucion.localeCompare(y.devolucion));
    $("lista-devoluciones").innerHTML = (lista.length ? lista.map((a) => {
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
        ${botonesRecibir}</li>`;
    }).join("") : '<li class="vacio">No hay devoluciones para hoy.</li>')
      + plegable("devoluciones", "Devuelven en los próximos días", "Las tienen las clientas. Si alguna la trae antes, recibila acá.", proximas.map(filaDevolucionProxima));
    $("n-devoluciones").textContent = lista.filter((a) => !a.devueltoHoy).length || "";
  }
  $("lista-devoluciones").addEventListener("click", (e) => {
    const fila = e.target.closest(".fila");
    if (!fila) return;
    const a = datos.alquileres.find((x) => x.id === fila.dataset.id);
    const b = e.target.closest("[data-recibir]");
    if (b) {
      const destino = b.dataset.recibir;
      // Recibida sin tintorería y ya apartada para otro alquiler: va a la trastienda (lo decide registrar_devolucion).
      accion(() => B.rpc("registrar_devolucion", { p_alquiler: a.id, p_destino: destino }),
        (destino === "tintoreria" ? "Recibida. Las prendas pasan a Tintorería." : "Recibida. Las prendas quedan disponibles.")
        + " Tenés un mensaje para agradecerle a " + clienta(a.clienta).nombre + ".");
    }
    if (e.target.closest("[data-deshacer-devolucion]")) accion(() => B.rpc("deshacer_devolucion", { p_alquiler: a.id }));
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
        <ul class="fila__prendas" role="list">${lineasPrendas(a, true, true, true)}</ul>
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
    return "";
  }
  $("lista-retiros").addEventListener("click", (e) => {
    if (e.target.closest("[data-adelantar]")) {
      const a = datos.alquileres.find((x) => x.id === e.target.closest(".fila").dataset.id);
      const problema = adelantarRetiro(a);
      if (problema) return avisarError(problema);
      accion(() => B.rpc("adelantar_retiro", { p_alquiler: a.id }), clienta(a.clienta).nombre + " retira hoy: pasó arriba, a los retiros de hoy.")
        .then(() => $("lista-retiros").querySelector(`[data-id="${a.id}"] button`)?.focus());
      return;
    }
  });
  // "Ajuste hecho": en la Trastienda. Con el último ajuste el alquiler pasa a Retiros (y desmarcarlo en Retiros lo devuelve).
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ajuste]");
    if (!b) return;
    const a = datos.alquileres.find((x) => x.id === b.closest(".fila").dataset.id);
    const it = a.items.find((i) => i.prenda === b.dataset.ajuste);
    // marcar_ajuste: sin ajustes pendientes, el alquiler queda listo (y aparece "Prenda lista").
    const antes = a.estado;
    accion(() => B.rpc("marcar_ajuste", { p_alquiler: a.id, p_prenda: it.prenda, p_hecho: !it.hechos }), (estado) =>
      antes === "reservado" && estado === "listo" ? "Todo listo: pasó a Retiros. Tenés un mensaje para avisarle a " + clienta(a.clienta).nombre + "."
      : antes === "listo" && estado === "reservado" ? "Volvió a la Trastienda: tiene un ajuste pendiente." : null)
      .then(() => document.querySelector(`.fila[data-id="${a.id}"] [data-ajuste="${it.prenda}"]`)?.focus());
  });

  function pintarTintoreria() {
    const lista = datos.prendas.filter((p) => p.estado === "tintoreria" || p.volvioHoy)
      .sort((x, y) => (x.disponibleDesde || "").localeCompare(y.disponibleDesde || ""));
    $("lista-tintoreria").innerHTML = lista.length ? lista.map((p) => {
      if (p.volvioHoy) {
        return `<li class="fila fila--hecha" data-id="${p.id}"><ul class="fila__prendas" role="list"><li class="linea-prenda">${fotoHtml(p, "mini")}<div><span class="codigo">${T.verCodigo(p.codigo)}</span> ${esc(p.nombre)}${marcaDemo(p)}</div></li></ul>
          <div class="fila__pie"><p>Volvió a las ${p.volvioHoy} · ${p.estado === "en_trastienda" ? "a la Trastienda (apartada)" : "disponible"}</p><button type="button" class="boton boton--texto" data-deshacer-tintoreria>Deshacer</button></div></li>`;
      }
      // Si se atrasa: "Debió haber vuelto el …", con la misma letra pero en rojo. Sigue acá hasta que toquen "Volvió".
      const ap = apartadaPara(p);
      const cuando = `<span class="${tintoreriaAtrasada(p) ? "cuando--atrasado" : ""}">${esc(textoTintoreria(p))}</span>`
        + (ap ? " · apartada para " + esc(nombreCompleto(clienta(ap.clienta))) + ", retira " + esc(T.cuando(fecha(ap.retiro), DIA)) : "");
      return `<li class="fila" data-id="${p.id}"><ul class="fila__prendas" role="list"><li class="linea-prenda">${fotoHtml(p, "mini")}<div><span class="codigo">${T.verCodigo(p.codigo)}</span> ${esc(p.nombre)}${marcaDemo(p)}</div></li></ul>
        <div class="fila__pie"><p class="fila__cuando">${cuando}</p><button type="button" class="boton boton--borde" data-volvio>Volvió: disponible</button></div></li>`;
    }).join("") : '<li class="vacio">No hay prendas en tintorería.</li>';
    $("n-tintoreria").textContent = lista.filter((p) => !p.volvioHoy).length || "";
  }
  $("lista-tintoreria").addEventListener("click", (e) => {
    const fila = e.target.closest(".fila");
    if (!fila) return;
    const p = prenda(fila.dataset.id);
    // Si ya está apartada para un alquiler, vuelve a la trastienda (lo decide volver_de_tintoreria).
    if (e.target.closest("[data-volvio]")) accion(() => B.rpc("volver_de_tintoreria", { p_prenda: p.id }));
    if (e.target.closest("[data-deshacer-tintoreria]")) accion(() => B.rpc("deshacer_volvio", { p_prenda: p.id }));
  });

  // ══════════════ Buscar: código de prenda, nombre o celular de la clienta (11/12/2026) ══════════════
  // Un solo campo. Se reconoce solo qué se escribió:
  //   7 números que empiezan con 1 a 5 → la prenda (ficha, como antes)
  //   otros números (3 o más)          → clientas con ese celular
  //   letras                           → clientas por nombre o apellido, y prendas por su nombre
  // De cada clienta se ve lo que está en curso (mensaje para mandar, prueba, trastienda, retiro, la tiene) con un enlace a su tarjeta.
  const sinTildes = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const MAX_RESULTADOS = 5;

  // "Alquileres en los últimos 6 meses" (11/12/2026): alquileres no cancelados con retiro desde hace 6 meses
  // (incluye los apartados para más adelante). De una clienta: los que hizo. De una prenda: las veces que se alquiló.
  const HACE_6_MESES = (() => { const d = new Date(DIA); d.setMonth(d.getMonth() - 6); return T.iso(d); })();
  const recientes = (filtro) => datos.alquileres.filter((a) => a.estado !== "cancelado" && a.retiro >= HACE_6_MESES && filtro(a)).length;
  const lineaSeisMeses = (n) => `<p class="hallazgo__historial">Alquileres en los últimos 6 meses: <b>${n}</b></p>`;

  // Lo que la clienta tiene en curso, en frases cortas; "ir" lleva a la tarjeta de la sección donde está
  // (sel = la tarjeta dentro de esa sección: el mensaje, el lugar del turno o la fila del alquiler).
  function enCursoDe(c) {
    const lineas = [];
    // Mensajes para mandar hoy (26/12/2026): la misma lista que arma la sección Mensajes, así siempre coinciden.
    // Lo ya mandado o descartado hoy no sale ahí, así que tampoco acá.
    calcularAvisos().filter((v) => v.clienta === c.id)
      .forEach((v) => lineas.push({ texto: `Mensaje para mandar: <b>${esc(datos.plantillas[v.tipo].titulo)}</b> · ${esc(detalle(v))}`,
        ir: { seccion: "mensajes", sel: `.msj[data-clave="${v.clave}"]`, nombre: "Mensajes" } }));
    datos.pruebas.filter((t) => t.clienta === c.id && t.fecha >= HOY && t.estado !== "cancelada")
      .sort((x, y) => (x.fecha + x.hora).localeCompare(y.fecha + y.hora))
      .forEach((t) => lineas.push({ texto: `Prueba ${esc(T.cuando(fecha(t.fecha), DIA))} a las ${esc(t.hora)}`,
        ir: t.fecha === HOY ? { seccion: "pruebas", sel: `.lugar[data-id="${t.id}"]`, nombre: "Pruebas" } : null }));
    datos.alquileres.filter((a) => a.clienta === c.id && ["reservado", "listo", "retirado"].includes(a.estado))
      .sort((x, y) => x.retiro.localeCompare(y.retiro))
      .forEach((a) => {
        const prendas = a.items.map((i) => { const p = prenda(i.prenda); return `<span class="codigo">${T.verCodigo(p.codigo)}</span> ${esc(nombreEnAlquiler(p, i))}`; }).join(" · ");
        const s = saldo(a);
        const plata = s > 0 ? ` · saldo ${T.pesos.format(s)}` : " · pagado";
        if (a.estado === "reservado")
          lineas.push({ texto: `En la Trastienda (ajustes sin terminar) · retira ${esc(T.cuando(fecha(a.retiro), DIA))}${plata}`, prendas, ir: { seccion: "trastienda", sel: `.fila[data-id="${a.id}"]`, nombre: "Trastienda" } });
        else if (a.estado === "listo")
          lineas.push({ texto: `Pronta en Retiros · retira ${esc(T.cuando(fecha(a.retiro), DIA))}${plata}`, prendas, ir: { seccion: "retiros", sel: `.fila[data-id="${a.id}"]`, nombre: "Retiros" } });
        else
          lineas.push({ texto: `La tiene · devuelve ${esc(T.cuando(fecha(a.devolucion), DIA))}`, prendas,
            ir: { seccion: "devoluciones", sel: `.fila[data-id="${a.id}"]`, nombre: "Devoluciones" } });
      });
    return lineas;
  }
  function tarjetaClienta(c) {
    const lineas = enCursoDe(c);
    const ultimo = datos.alquileres.filter((a) => a.clienta === c.id && a.estado === "devuelto").sort((x, y) => y.devolucion.localeCompare(x.devolucion))[0];
    return `<li class="fila hallazgo">
      <p><strong>${esc(nombreCompleto(c))}</strong> <a class="tel" href="tel:${esc(c.celular)}">${esc(T.celularLocal(c.celular))}</a>${marcaDemo(c)}${avisoDebe(c)}</p>
      ${lineas.length ? lineas.map((l) => `<div class="hallazgo__linea"><p>${l.texto}</p>${l.prendas ? `<p class="hallazgo__prendas">${l.prendas}</p>` : ""}
        ${l.ir ? `<a href="#${l.ir.seccion}" data-ir="${esc(l.ir.sel)}">Ver en ${l.ir.nombre}</a>` : ""}</div>`).join("")
        : `<p class="ayuda">Nada en curso.${ultimo ? " Último alquiler: devolvió " + esc(T.diaCorto.format(fecha(ultimo.devolucion))) + "." : ""}</p>`}
      ${lineaSeisMeses(recientes((a) => a.clienta === c.id))}
    </li>`;
  }

  $("form-buscar").addEventListener("submit", (e) => {
    e.preventDefault();
    const entrada = $("codigo");
    const salida = $("resultado");
    const error = (msg) => { entrada.setAttribute("aria-invalid", "true"); salida.innerHTML = `<p class="resultado__error">${msg}</p>`; };
    entrada.removeAttribute("aria-invalid");
    const texto = entrada.value.trim();
    if (!texto) return error("Escribí un código de prenda, un nombre o un celular.");

    // Solo números: código de prenda (7 cifras, empieza con 1 a 5) o celular.
    const digitos = texto.replace(/[\s.-]/g, "");
    if (/^\d+$/.test(digitos)) {
      const r = T.revisarCodigo(digitos);
      if (!r.ok) {
        if (digitos.length < 3) return error("Escribí al menos 3 números del celular, o los 7 del código.");
        const conCelular = datos.clientas.filter((c) => String(c.celular || "").replace(/\D/g, "").includes(digitos));
        if (!conCelular.length) return error("No hay ninguna clienta con el celular " + esc(texto) + ".");
        return mostrarClientas(conCelular, []);
      }
      return fichaPrenda(r);
    }

    // Letras: clientas por nombre o apellido (todas las palabras, sin importar tildes) y prendas por su nombre.
    const palabras = sinTildes(texto).split(/\s+/).filter(Boolean);
    const pasa = (s) => palabras.every((w) => sinTildes(s).includes(w));
    const clientas = datos.clientas.filter((c) => pasa(nombreCompleto(c))).sort((x, y) => nombreCompleto(x).localeCompare(nombreCompleto(y), "es"));
    const prendas = datos.prendas.filter((p) => pasa(p.nombre + " " + (p.descripcion || ""))).sort((x, y) => x.codigo.localeCompare(y.codigo));
    if (!clientas.length && !prendas.length) return error("No encontré clientas ni prendas con «" + esc(texto) + "».");
    mostrarClientas(clientas, prendas);
  });

  function mostrarClientas(clientas, prendas) {
    const masDe = (n, que) => n > MAX_RESULTADOS ? `<p class="ayuda ayuda--chica">Hay ${n} ${que}: escribí más para achicar la lista.</p>` : "";
    $("resultado").innerHTML =
      (clientas.length ? `<ul class="filas" role="list">${clientas.slice(0, MAX_RESULTADOS).map(tarjetaClienta).join("")}</ul>${masDe(clientas.length, "clientas")}` : "")
      + (prendas.length ? `<p class="hallazgo__titulo">Prendas</p><ul class="hallazgo__prendas-lista" role="list">${prendas.slice(0, MAX_RESULTADOS).map((p) =>
          `<li><button type="button" class="boton boton--texto" data-ver-codigo="${p.codigo}"><span class="codigo">${T.verCodigo(p.codigo)}</span> ${esc(p.nombre)}</button> <span class="estado estado--${p.estado}">${NOMBRE_ESTADO[p.estado]}</span>${marcaDemo(p)}</li>`).join("")}</ul>${masDe(prendas.length, "prendas")}` : "");
  }

  $("resultado").addEventListener("click", (e) => {
    // Una prenda de la lista: abre su ficha.
    const b = e.target.closest("[data-ver-codigo]");
    if (b) { $("codigo").value = T.verCodigo(b.dataset.verCodigo); $("codigo").dispatchEvent(new Event("input")); $("form-buscar").requestSubmit(); return; }
    // "Ver en Mensajes/Pruebas/Retiros/…": baja a la tarjeta (mensaje, lugar del turno o alquiler) y la marca un momento.
    // Si la tarjeta ya no está (por ejemplo, el mensaje se mandó después de buscar), el enlace solo baja a la sección.
    const ir = e.target.closest("[data-ir]");
    if (!ir || !ir.dataset.ir) return;
    const fila = document.querySelector(`#${ir.getAttribute("href").slice(1)} ${ir.dataset.ir}`);
    if (!fila) return;
    e.preventDefault();
    // Si está en una lista plegada (próximos días), se abre primero.
    const plegada = fila.closest("details");
    if (plegada) plegada.open = true;
    irYMarcar(fila, "center");
  });
  // Baja a una tarjeta, le pasa el foco y la marca un momento (la usan los "Ver en …" y el título "Hoy").
  function irYMarcar(el, donde) {
    el.setAttribute("tabindex", "-1");
    el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: donde });
    el.focus({ preventScroll: true });
    el.classList.remove("fila--encontrada"); void el.offsetWidth; el.classList.add("fila--encontrada");
  }
  // El título "Hoy" lleva a Buscar (26/12/2026, Ale). No abre el teclado: para escribir, se toca el campo.
  $("ir-buscar").addEventListener("click", (e) => { e.preventDefault(); irYMarcar($("buscar"), "start"); });

  function fichaPrenda(r) {
    // Un código anterior (grifa reemplazada, 009) también encuentra la prenda, con el aviso arriba.
    const fue = prendaPorCodigo(r.codigo) ? null : prendaPorCodigoAnterior(r.codigo);
    const p = fue ? fue.prenda : prendaPorCodigo(r.codigo);
    if (!p) { $("codigo").setAttribute("aria-invalid", "true"); $("resultado").innerHTML = `<p class="resultado__error">No hay ninguna prenda con el código ${T.verCodigo(r.codigo)}.</p>`; return; }
    const salida = $("resultado");

    // Todos los alquileres en curso donde está, también si es genérico (se entrega y se devuelve igual).
    const situaciones = D.enAlquileres(p).sort((x, y) => x.retiro.localeCompare(y.retiro)).map((a) => {
      const c = esc(nombreCompleto(clienta(a.clienta)));
      const it = a.items.find((i) => i.prenda === p.id);
      const com = it.comentario ? ` (${esc(it.comentario)})` : "";
      const aj = it.arreglos ? ` Ajustes: ${esc(it.arreglos)}${it.hechos ? " (hechos)" : " (sin terminar)"}.` : "";
      return a.estado === "retirado"
        ? `La tiene ${c}${com}. Devuelve ${esc(T.cuando(fecha(a.devolucion), DIA))}.`
        : `Apartada para ${c}${com}. Retira ${esc(T.cuando(fecha(a.retiro), DIA))}.${aj}`;
    });
    if (p.generico) situaciones.push("Accesorio genérico: se entrega y se devuelve con cada alquiler. No se controla el stock: puede estar en varios alquileres a la vez.");
    if (p.estado === "tintoreria") situaciones.unshift(`<span class="${tintoreriaAtrasada(p) ? "cuando--atrasado" : ""}">En tintorería · ${esc(textoTintoreria(p))}.</span>`);

    salida.innerHTML = `${fue ? avisoReemplazadaHtml(p) : ""}<div class="ficha">
      ${fotoHtml(p, "ficha__foto")}
      <div class="ficha__texto">
        <p class="ficha__codigo"><span class="codigo">${T.verCodigo(p.codigo)}</span>${p.codigoViejo ? ` <span class="ficha__viejo">antes ${esc(p.codigoViejo)}</span>` : ""}</p>
        ${anterioresHtml(p)}
        <p class="ficha__nombre">${esc(p.nombre)}</p>
        <p class="ficha__datos"><span class="estado estado--${p.estado}">${NOMBRE_ESTADO[p.estado]}</span> ${T.NOMBRE_AREA[p.area]}${marcaDemo(p)}</p>
        ${situaciones.map((s) => `<p class="ficha__situacion">${s}</p>`).join("")}
        ${lineaSeisMeses(recientes((a) => a.items.some((i) => i.prenda === p.id)))}
        <div class="foto-elegir__botones" data-foto-prenda="${p.id}">${p.foto ? D.botonesFoto("Cambiar foto") : D.botonesFoto()}</div>
      </div>
    </div>`;
    // "Cambiar grifa" se hace solo desde Inventario (decidido el 19/12/2026): acá no aparece.
  }

  // La cruz del campo: borra lo escrito y el último resultado. Se ve solo cuando hay algo escrito.
  const borrarBusqueda = $("buscar-borrar");
  const mostrarCruz = () => { borrarBusqueda.hidden = !$("codigo").value; };
  $("codigo").addEventListener("input", mostrarCruz);
  borrarBusqueda.addEventListener("click", () => {
    $("codigo").value = "";
    $("codigo").removeAttribute("aria-invalid");
    $("resultado").innerHTML = "";
    mostrarCruz();
    $("codigo").focus();
  });

  // Foto agregada desde la ficha: se vuelve a mostrar la ficha (y las listas, que también muestran las fotos).
  D.fotoDePrendaEn($("resultado"), () => { $("form-buscar").requestSubmit(); });

  function pintarTodo() {
    pintarMensajes();
    pintarPruebas();
    pintarRetiros();
    pintarDevoluciones();
    pintarTrastienda();
    pintarTintoreria();
  }
  D.pantalla.pintar = pintarTodo;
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
});
