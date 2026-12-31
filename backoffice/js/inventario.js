/* Sastrería Taya — pantalla "Inventario", conectada a Supabase (11/12/2026).
   Lista de prendas (con filtro por área y estado) y de clientas, y alta de prendas con el código de la grifa
   (función alta_prenda de la base; la foto se sube a Storage). Cada tarjeta tiene "Cambiar grifa" (19/12/2026, 009;
   la hoja está en comun.js) y el buscador encuentra también por un código anterior. */
window.TayaDatos.listo.then(function () {
  "use strict";
  const T = window.Taya;
  const D = window.TayaDatos;
  const $ = (id) => document.getElementById(id);
  const esc = T.esc;
  const B = D.base;
  const { datos, accion, clienta, prendaPorCodigo, nombreCompleto, compromisos, enAlquileres, fecha, DIA, NOMBRE_ESTADO, avisar, avisarError, fotoHtml,
    tintoreriaAtrasada, textoTintoreria, avisoDebe, marcaDemo, debeAlquiler, debeClienta, verDebe,
    problemaCodigoAnterior, anterioresHtml, avisoReemplazadaHtml, botonCambiarGrifa } = D;

  // ── Prendas vs. clientas (la elección queda en la dirección: #prendas o #clientas) ──
  function mostrarVista() {
    const vista = location.hash === "#clientas" ? "clientas" : "prendas";
    $("prendas").hidden = vista !== "prendas";
    $("clientas").hidden = vista !== "clientas";
    document.querySelectorAll("[data-vista]").forEach((a) => {
      if (a.dataset.vista === vista) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
  }
  window.addEventListener("hashchange", mostrarVista);

  // ══════════════ Prendas ══════════════
  const AREAS = [["", "Todas"], ["mujer", "Mujer"], ["hombre", "Hombre"], ["nina", "Niñas"], ["nino", "Niños"], ["accesorio", "Accesorios"]];
  let area = "";

  // Qué pasa con la prenda ahora: quién la tiene o para quién está apartada.
  // Genérico (corregido el 19/12/2026): se entrega y se devuelve con cada alquiler; no se controla el stock,
  // así que puede estar en varios alquileres a la vez: se cuentan todos y se nombra el más próximo.
  function situacion(p) {
    if (p.generico) {
      const en = enAlquileres(p).sort((x, y) => x.retiro.localeCompare(y.retiro));
      if (!en.length) return "Genérico: sin control de stock";
      const a = en[0];
      // Con el comentario de ese alquiler (supabase/010): «lo tiene Lucía Fernández (sandalias negras)».
      const com = a.items.find((i) => i.prenda === p.id)?.comentario;
      const c = nombreCompleto(clienta(a.clienta)) + (com ? " (" + com + ")" : "");
      return "Genérico, en " + en.length + (en.length === 1 ? " alquiler" : " alquileres") + " · "
        + (a.estado === "retirado" ? "lo tiene " + c + " · devuelve " + T.cuando(fecha(a.devolucion), DIA)
          : "apartado para " + c + " · retira " + T.cuando(fecha(a.retiro), DIA))
        + (en.length > 1 ? " · y " + (en.length - 1) + " más" : "");
    }
    const partes = [];
    if (p.estado === "tintoreria") partes.push(textoTintoreria(p));
    const a = compromisos(p).sort((x, y) => x.retiro.localeCompare(y.retiro))[0];
    if (a) {
      const c = nombreCompleto(clienta(a.clienta));
      partes.push(a.estado === "retirado" ? "La tiene " + c + " · devuelve " + T.cuando(fecha(a.devolucion), DIA)
        : "Apartada para " + c + " · retira " + T.cuando(fecha(a.retiro), DIA));
    }
    return partes.join(" · ");
  }

  function pintarPrendas() {
    const texto = $("buscar-prenda").value.trim().toLowerCase();
    const digitos = texto.replace(/\D/g, "");
    const estado = $("filtro-estado").value;
    // Un código anterior (grifa reemplazada, 009) también encuentra la prenda; la tarjeta lo avisa.
    const porAnterior = (p) => digitos.length >= 2 && !p.codigo.includes(digitos) && (p.anteriores || []).some((a) => a.codigo.includes(digitos));
    const pasaTexto = (p) => !texto || p.nombre.toLowerCase().includes(texto) || (digitos.length >= 2 && p.codigo.includes(digitos)) || porAnterior(p);
    const pasaEstado = (p) => !estado || (estado === "sin_foto" ? !p.foto : estado === "en_web" ? p.web : p.estado === estado);
    const base = datos.prendas.filter((p) => pasaTexto(p) && pasaEstado(p));
    const lista = base.filter((p) => !area || p.area === area).sort((x, y) => x.codigo.localeCompare(y.codigo));

    $("filtro-area").innerHTML = AREAS.map(([v, nombre]) => {
      const n = base.filter((p) => !v || p.area === v).length;
      return `<button type="button" data-area="${v}" aria-pressed="${v === area}">${nombre} <span class="cuenta-chica">${n}</span></button>`;
    }).join("");
    $("lista-prendas").innerHTML = lista.map((p) => {
      const sit = situacion(p);
      return `<li class="inv-prenda">
        ${fotoHtml(p, "inv-prenda__foto")}
        <div class="inv-prenda__texto">
          ${porAnterior(p) ? avisoReemplazadaHtml(p) : ""}
          <p class="codigo">${T.verCodigo(p.codigo)}</p>
          ${anterioresHtml(p)}
          <p class="inv-prenda__nombre">${esc(p.nombre)}</p>
          ${D.detallesHtml(p)}
          <p><span class="estado estado--${p.estado}">${NOMBRE_ESTADO[p.estado]}</span>${p.generico ? ' <span class="marca">Genérico</span>' : ""}${marcaDemo(p)}</p>
          ${sit ? `<p class="inv-prenda__sit${tintoreriaAtrasada(p) ? " cuando--atrasado" : ""}">${esc(sit)}</p>` : ""}
          <label class="inv-web"><input type="checkbox" data-web="${p.id}"${p.web ? " checked" : ""}${p.foto ? "" : " disabled"}> En la web${p.foto ? "" : ' <span class="opcional">(necesita foto)</span>'}</label>
          <div class="foto-elegir__botones" data-foto-prenda="${p.id}">${p.foto ? D.botonesFoto("Cambiar foto") : D.botonesFoto()}</div>
          <button type="button" class="boton boton--texto" data-editar-prenda="${p.id}" aria-label="Editar ${esc(p.nombre)}">Editar</button>
          ${!datos.conMejorada || !p.foto ? "" : p.fotoOriginal
            ? `<button type="button" class="boton boton--texto" data-volver-original="${p.id}" aria-label="Volver a la foto original de ${esc(p.nombre)}">Volver a la original</button>`
            : `<button type="button" class="boton boton--texto" data-mejorar-prenda="${p.id}" aria-label="Mejorar la foto de ${esc(p.nombre)}">Mejorar foto</button>`}
          ${botonCambiarGrifa(p)}
        </div>
      </li>`;
    }).join("");
    $("prendas-vacio").hidden = lista.length > 0;
    $("prendas-resumen").textContent = lista.length + (lista.length === 1 ? " prenda" : " prendas");
    $("n-prendas").textContent = datos.prendas.length;
  }
  D.fotoDePrendaEn($("lista-prendas"), pintarPrendas);
  // ── "Mejorar foto" y "Volver a la original" (30/12/2026, supabase/019; la hoja está en mejorar-foto.js) ──
  // La mejorada se sube como otro archivo y pasa a ser la foto de la prenda; la original queda en foto_original_url.
  const enTarjeta = (id) => document.querySelector(`[data-mejorar-prenda="${id}"], [data-volver-original="${id}"]`)?.focus({ preventScroll: true });
  $("lista-prendas").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-mejorar-prenda], [data-volver-original]");
    if (!b) return;
    const id = b.dataset.mejorarPrenda || b.dataset.volverOriginal;
    const p = { ...D.prenda(id) };
    const que = T.verCodigo(p.codigo) + " · " + p.nombre + ".";
    // Antes de guardar se mira la base: si la otra persona cambió la foto mientras tanto, no se pisa.
    const sigueIgual = async () => {
      await B.recargar();
      const hoy = D.prenda(id);
      if (!hoy || hoy.fotoGrande !== p.fotoGrande || hoy.fotoOriginal !== p.fotoOriginal)
        throw new Error("La foto de esta prenda cambió mientras tanto. Fijate cómo quedó y probá de nuevo.");
    };
    if (b.dataset.volverOriginal) {
      await accion(async () => { await sigueIgual(); await B.actualizar("prendas", id, { foto_url: p.fotoOriginal, foto_original_url: null }); },
        "Volvió la foto original: " + que);
      return enTarjeta(id);
    }
    const m = await window.TayaMejorar.abrir(p.fotoGrande);
    if (!m) return enTarjeta(id);
    avisar("Subiendo la foto mejorada…");
    await accion(async () => {
      await sigueIgual();
      await B.actualizar("prendas", id, { foto_url: await B.subirFoto(p.codigo, { ...m, mejorada: true }), foto_original_url: p.fotoGrande });
    }, "Foto mejorada guardada: " + que);
    enTarjeta(id);
  });
  // "Mostrar en la web de clientes" (10/12/2026): solo con foto (en la base, prendas.publicacion = 'publicada').
  $("lista-prendas").addEventListener("change", (e) => {
    const c = e.target.closest("[data-web]");
    if (!c) return;
    const p = D.prenda(c.dataset.web);
    if (!p.foto) { c.checked = false; return avisarError("Para mostrarla en la web necesita foto."); }
    const web = c.checked;
    accion(() => B.actualizar("prendas", p.id, { publicacion: web ? "publicada" : "sin_publicar" }),
      T.verCodigo(p.codigo) + (web ? " se va a mostrar en la web de clientes." : " ya no se muestra en la web."));
  });
  $("buscar-prenda").addEventListener("input", pintarPrendas);
  $("filtro-estado").addEventListener("change", pintarPrendas);
  $("filtro-area").addEventListener("click", (e) => {
    const b = e.target.closest("[data-area]");
    if (!b) return;
    area = b.dataset.area;
    pintarPrendas();
    $("filtro-area").querySelector(`[data-area="${area}"]`).focus();
  });

  // ── Alta de prenda con el código de la grifa, y "Editar" con la misma hoja (30/12/2026) ──
  // Editar completa lo que no se cargó en el momento (por ejemplo, al darla de alta durante una prueba): nombre, para quién,
  // talle, largo, color, foto y "En la web". El código no se toca acá: para eso está "Cambiar grifa".
  const dlg = $("dlg-alta");
  let editando = null; // la prenda como estaba al abrir la hoja, o null si es un alta
  function abrirPrenda(p) {
    editando = p ? { ...p } : null;
    $("form-alta").reset();
    $("dlg-alta-titulo").textContent = p ? "Editar prenda" : "Dar de alta una prenda";
    $("alta-guardar").textContent = p ? "Guardar cambios" : "Dar de alta";
    $("alta-ayuda").hidden = !!p;
    $("alta-codigo-ayuda").hidden = !p;
    $("alta-codigo").readOnly = !!p;
    $("alta-area").disabled = !!(p && p.generico); // un genérico siempre es accesorio
    $("alta-error").textContent = "";
    D.limpiarFoto($("alta-foto"), p && p.foto);
    D.limpiarDetalles($("alta-detalles"), p);
    if (p) {
      $("alta-codigo").value = T.verCodigo(p.codigo);
      $("alta-nombre").value = p.nombre;
      $("alta-area").value = p.area;
      $("alta-web").checked = p.web;
    } else if (area) $("alta-area").value = area;
    mostrarGenerico();
    dlg.showModal();
    // Al editar, el foco va al título: en el celular no abre el teclado, porque casi siempre se viene a elegir talle, color o foto.
    $(p ? "dlg-alta-titulo" : "alta-codigo").focus();
  }
  $("alta-abrir").addEventListener("click", () => abrirPrenda(null));
  $("lista-prendas").addEventListener("click", (e) => {
    const b = e.target.closest("[data-editar-prenda]");
    if (b) abrirPrenda(D.prenda(b.dataset.editarPrenda));
  });
  function guardarCambios(nombre) {
    const antes = editando;
    const f = D.fotoDe($("alta-foto"));
    const nueva = f && !f.actual ? f : null;
    // Solo se manda lo que cambió, para no pisar algo que la otra haya cambiado mientras tanto.
    const cambios = {};
    const valores = { nombre, area: $("alta-area").value, ...D.detallesDe($("alta-detalles")) };
    for (const [k, v] of Object.entries(valores)) if ((v || null) !== (antes[k] || null)) cambios[k] = v || null;
    if ($("alta-web").checked !== antes.web) cambios.publicacion = $("alta-web").checked ? "publicada" : "sin_publicar";
    if (!nueva && !Object.keys(cambios).length) { dlg.close(); return avisar("No cambiaste nada."); }
    accion(async () => {
      if (nueva) Object.assign(cambios, await B.guardarFoto(antes.codigo, nueva));
      await B.actualizar("prendas", antes.id, cambios);
    }, () => { dlg.close(); return "Cambios guardados: " + T.verCodigo(antes.codigo) + " · " + nombre + "."; },
    (msg) => { $("alta-error").textContent = msg; })
      .then(() => { if (!dlg.open) document.querySelector(`[data-editar-prenda="${antes.id}"]`)?.focus({ preventScroll: true }); });
  }
  // La primera cifra propone el área (se puede cambiar: a veces se usa una grifa de otra bolsa).
  $("alta-codigo").addEventListener("input", (e) => {
    if (editando) return;
    const a = T.areaDeCodigo(e.target.value.replace(/\D/g, ""));
    if (a) $("alta-area").value = a;
    mostrarGenerico();
  });
  // La casilla "genérico" solo tiene sentido para accesorios.
  function mostrarGenerico() {
    const es = $("alta-area").value === "accesorio" && !editando;
    $("alta-generico-campo").hidden = !es;
    if (!es) $("alta-generico").checked = false;
  }
  $("alta-area").addEventListener("change", mostrarGenerico);
  $("form-alta").addEventListener("submit", (e) => {
    e.preventDefault();
    const mal = (msg, foco) => { $("alta-error").textContent = msg; $(foco).focus(); };
    const webSinFoto = () => $("alta-web").checked && !D.fotoDe($("alta-foto"));
    if (editando) {
      const nombre = $("alta-nombre").value.trim();
      if (!nombre) return mal("Escribí el nombre de la prenda.", "alta-nombre");
      if (webSinFoto()) return mal("Para mostrarla en la web necesita foto: sacala o desmarcá la casilla.", "alta-web");
      return guardarCambios(nombre);
    }
    const r = T.revisarCodigo($("alta-codigo").value);
    if (!r.ok) return mal(T.problemaCodigo(r), "alta-codigo");
    const existe = prendaPorCodigo(r.codigo);
    if (existe) return mal("El código " + T.verCodigo(r.codigo) + " ya es de «" + existe.nombre + "». Sacá otra grifa de la bolsa.", "alta-codigo");
    if (problemaCodigoAnterior(r.codigo)) return mal(problemaCodigoAnterior(r.codigo), "alta-codigo");
    const nombre = $("alta-nombre").value.trim();
    if (!nombre) return mal("Escribí el nombre de la prenda.", "alta-nombre");
    if (webSinFoto()) return mal("Para mostrarla en la web necesita foto: sacala o desmarcá la casilla.", "alta-web");
    const areaAlta = $("alta-area").value;
    const foto = D.fotoDe($("alta-foto"));
    const web = $("alta-web").checked;
    const { talle, largo, color } = D.detallesDe($("alta-detalles"));
    accion(async () => {
      const { foto_url = null, foto_original_url = null } = foto ? await B.guardarFoto(r.codigo, foto) : {};
      const id = await B.rpc("alta_prenda", { p_codigo: r.codigo, p_nombre: nombre, p_area: areaAlta, p_foto_url: foto_url,
        p_estado: "disponible", p_generico: areaAlta === "accesorio" && $("alta-generico").checked,
        p_talle: talle, p_largo: largo, p_color: color });
      const despues = { ...(web && { publicacion: "publicada" }), ...(foto_original_url && { foto_original_url }) };
      if (Object.keys(despues).length) await B.actualizar("prendas", id, despues);
    }, () => {
      dlg.close();
      // Después del alta se ve el catálogo completo (antes se buscaba solo la prenda nueva y parecía que faltaban las demás).
      area = ""; $("buscar-prenda").value = ""; $("filtro-estado").value = "";
      pintarPrendas();
      return "Dada de alta: " + T.verCodigo(r.codigo) + " · " + nombre + ".";
    }, (msg) => { $("alta-error").textContent = msg; });
  });

  // ══════════════ Clientas ══════════════
  const ESTADO_ALQUILER = { reservado: "esperando ajustes", listo: "lista para retirar", retirado: "la tiene", devuelto: "devuelto", cancelado: "cancelado" };
  function pintarClientas() {
    const texto = $("buscar-clienta").value.trim().toLowerCase();
    const digitos = texto.replace(/\D/g, "");
    const lista = datos.clientas
      .filter((c) => !texto || nombreCompleto(c).toLowerCase().includes(texto) || (digitos.length >= 3 && c.celular.includes(digitos)))
      .sort((x, y) => nombreCompleto(x).localeCompare(nombreCompleto(y), "es"));
    $("lista-clientas").innerHTML = lista.map((c) => {
      const alqs = datos.alquileres.filter((a) => a.clienta === c.id).sort((x, y) => y.retiro.localeCompare(x.retiro));
      const regalos = alqs.filter((a) => a.regalo).map((a) => a.regaloDetalle || "sin detalle");
      const detalle = alqs.map((a) => `<li>${esc(T.diaCorto.format(fecha(a.retiro)))} · ${esc(ESTADO_ALQUILER[a.estado])} · ${a.items.map((i) => T.verCodigo(D.prenda(i.prenda).codigo) + (i.comentario ? " (" + esc(i.comentario) + ")" : "")).join(", ")}${a.usaNombre ? " · lo usa " + esc(a.usaNombre) : ""}${debeAlquiler(a) > 0 ? ` · <span class="debe debe--linea">${verDebe(debeAlquiler(a))}</span>` : ""}</li>`).join("");
      // Si debe algo, "Pago/Entrega" (27/12/2026): anota lo que trae, todo o una parte (hoja de más abajo).
      const debe = debeClienta(c) > 0;
      return `<li class="fila${debe ? " fila--debe" : ""}">
        <div class="fila__cabeza"><p><strong>${esc(nombreCompleto(c))}</strong> <span class="tel">${esc(T.celularLocal(c.celular))}</span>${marcaDemo(c)}${c.cumpleDia ? ` <span class="marca">Cumple ${D.verCumple(c)}</span>` : ""}${avisoDebe(c)}</p>
          <span class="ayuda ayuda--chica">${alqs.length ? alqs.length + (alqs.length === 1 ? " alquiler" : " alquileres") : "Sin alquileres"}</span></div>
        ${detalle ? `<ul class="inv-alquileres" role="list">${detalle}</ul>` : ""}
        ${regalos.length ? `<p class="regalo__antes">Regalos: ${esc(regalos.join("; "))}</p>` : ""}
        ${debe ? `<div class="fila__acciones"><button type="button" class="boton boton--oscuro" data-pago-deuda="${c.id}">Pago/Entrega</button></div>` : ""}
      </li>`;
    }).join("") || '<li class="vacio">No hay clientas con esa búsqueda.</li>';
    $("clientas-resumen").textContent = lista.length + (lista.length === 1 ? " clienta" : " clientas");
    $("n-clientas").textContent = datos.clientas.length;
  }
  $("buscar-clienta").addEventListener("input", pintarClientas);

  // ── Pago/Entrega: lo que paga después una clienta que debe (27/12/2026, supabase/012) ──
  // Puede traer todo o una parte; se anota cada vez hasta completar. La base (pagar_deuda) lo reparte entre los
  // alquileres que deben, del más viejo al más nuevo, y no deja pagar de más. Al completar, el "Debe" desaparece
  // de todo el back-office (se calcula con los pagos). Quedan como pagos de tipo "deuda", con fecha, medio y quién.
  const dlgPago = $("dlg-pago");
  let pagoDe = null; // id de la clienta de la hoja abierta
  const leerMonto = () => parseInt($("pago-monto").value.replace(/\D/g, ""), 10) || 0;
  function mostrarQueda() {
    const d = debeClienta(clienta(pagoDe));
    const m = leerMonto();
    $("pago-queda").textContent = !m ? "" : m > d ? "Es más de lo que debe (" + T.pesos.format(d) + ")."
      : m === d ? "Con esto completa la deuda." : "Queda debiendo " + T.pesos.format(d - m) + ".";
  }
  function abrirPago(id) {
    const c = clienta(id);
    const d = debeClienta(c);
    if (!c || d <= 0) return;
    pagoDe = c.id;
    $("form-pago").reset();
    $("pago-error").textContent = "";
    $("pago-queda").textContent = "";
    $("pago-clienta").innerHTML = `<strong>${esc(nombreCompleto(c))}</strong> <span class="debe">${verDebe(d)}</span>`;
    const deben = datos.alquileres.filter((a) => a.clienta === c.id && debeAlquiler(a) > 0).sort((x, y) => x.retiro.localeCompare(y.retiro));
    $("pago-alquileres").innerHTML = deben.length > 1
      ? deben.map((a) => `<li>Retiró ${esc(T.diaCorto.format(fecha(a.retiro)))} · ${a.items.map((i) => T.verCodigo(D.prenda(i.prenda).codigo)).join(", ")} · <span class="debe debe--linea">${verDebe(debeAlquiler(a))}</span></li>`).join("")
      : "";
    $("pago-varios").hidden = deben.length < 2;
    $("pago-todo").textContent = "Paga todo (" + T.pesos.format(d) + ")";
    dlgPago.showModal();
    $("pago-monto").focus();
  }
  $("lista-clientas").addEventListener("click", (e) => {
    const b = e.target.closest("[data-pago-deuda]");
    if (b) abrirPago(b.dataset.pagoDeuda);
  });
  $("pago-monto").addEventListener("input", mostrarQueda);
  $("pago-todo").addEventListener("click", () => {
    $("pago-monto").value = String(debeClienta(clienta(pagoDe)));
    mostrarQueda();
    $("pago-monto").focus();
  });
  $("form-pago").addEventListener("submit", (e) => {
    e.preventDefault();
    const c = clienta(pagoDe);
    const d = debeClienta(c);
    const m = leerMonto();
    const mal = (msg) => { $("pago-error").textContent = msg; $("pago-monto").focus(); };
    if (!m) return mal("Escribí cuánto entrega.");
    if (m > d) return mal("Es más de lo que debe: la deuda es de " + T.pesos.format(d) + ".");
    const medio = $("form-pago").elements["pago-medio"].value || "efectivo";
    accion(() => B.rpc("pagar_deuda", { p_clienta: c.id, p_monto: m, p_medio: medio }), (queda) => {
      dlgPago.close();
      return queda > 0
        ? "Pago de " + T.pesos.format(m) + " anotado. " + c.nombre + " queda debiendo " + T.pesos.format(queda) + "."
        : "Pago de " + T.pesos.format(m) + " anotado. " + c.nombre + " completó la deuda.";
    }, (msg) => { $("pago-error").textContent = msg; });
  });

  // ── Créditos de las fotos ──
  $("lista-creditos").innerHTML = (window.CREDITOS_FOTOS || []).map(([codigo, titulo, autor, licencia, fuente]) =>
    `<li><span class="codigo">${T.verCodigo(codigo)}</span> «${esc(titulo)}», ${esc(autor)}, ${esc(licencia)} · <a href="${esc(fuente)}" target="_blank" rel="noopener">fuente</a></li>`).join("");

  D.pantalla.pintar = () => { pintarPrendas(); pintarClientas(); };
  pintarPrendas();
  pintarClientas();
  mostrarVista();
});
