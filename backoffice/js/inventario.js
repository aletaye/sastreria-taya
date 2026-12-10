/* Sastrería Taya — pantalla "Inventario" (prototipo con datos de prueba).
   Lista de prendas (con filtro por área y estado) y de clientas, y alta de prendas con el código de la grifa.
   El alta imita la función alta_prenda de supabase/001_esquema.sql. */
(function () {
  "use strict";
  const T = window.Taya;
  const D = window.TayaDatos;
  const $ = (id) => document.getElementById(id);
  const esc = T.esc;
  const { datos, guardar, clienta, prendaPorCodigo, nombreCompleto, compromisos, fecha, DIA, NOMBRE_ESTADO, avisar, fotoHtml,
    tintoreriaAtrasada, textoTintoreria } = D;

  $("reiniciar").addEventListener("click", D.reiniciar);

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
  function situacion(p) {
    if (p.generico) return "Genérico: se presta sin controlar fechas";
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
    const pasaTexto = (p) => !texto || p.nombre.toLowerCase().includes(texto) || (digitos.length >= 2 && p.codigo.includes(digitos));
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
          <p class="codigo">${T.verCodigo(p.codigo)}</p>
          <p class="inv-prenda__nombre">${esc(p.nombre)}</p>
          <p><span class="estado estado--${p.estado}">${NOMBRE_ESTADO[p.estado]}</span>${p.generico ? ' <span class="marca">Genérico</span>' : ""}</p>
          ${sit ? `<p class="inv-prenda__sit${tintoreriaAtrasada(p) ? " cuando--atrasado" : ""}">${esc(sit)}</p>` : ""}
          <label class="inv-web"><input type="checkbox" data-web="${p.id}"${p.web ? " checked" : ""}${p.foto ? "" : " disabled"}> En la web${p.foto ? "" : ' <span class="opcional">(necesita foto)</span>'}</label>
          <div class="foto-elegir__botones" data-foto-prenda="${p.id}">${p.foto ? D.botonesFoto("Cambiar foto") : D.botonesFoto()}</div>
        </div>
      </li>`;
    }).join("");
    $("prendas-vacio").hidden = lista.length > 0;
    $("prendas-resumen").textContent = lista.length + (lista.length === 1 ? " prenda" : " prendas");
    $("n-prendas").textContent = datos.prendas.length;
  }
  D.fotoDePrendaEn($("lista-prendas"), pintarPrendas);
  // "Mostrar en la web de clientes" (10/12/2026): solo con foto (en la base, prendas.publicacion = 'publicada').
  $("lista-prendas").addEventListener("change", (e) => {
    const c = e.target.closest("[data-web]");
    if (!c) return;
    const p = D.prenda(c.dataset.web);
    if (!p.foto) { c.checked = false; return avisar("Para mostrarla en la web necesita foto."); }
    p.web = c.checked;
    guardar();
    avisar(T.verCodigo(p.codigo) + (p.web ? " se va a mostrar en la web de clientes." : " ya no se muestra en la web."));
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

  // ── Alta de prenda con el código de la grifa ──
  const dlg = $("dlg-alta");
  $("alta-abrir").addEventListener("click", () => {
    $("form-alta").reset();
    D.limpiarFoto($("alta-foto"));
    $("alta-error").textContent = "";
    if (area) $("alta-area").value = area;
    mostrarGenerico();
    dlg.showModal();
    $("alta-codigo").focus();
  });
  // La primera cifra propone el área (se puede cambiar: a veces se usa una grifa de otra bolsa).
  $("alta-codigo").addEventListener("input", (e) => {
    const a = T.areaDeCodigo(e.target.value.replace(/\D/g, ""));
    if (a) $("alta-area").value = a;
    mostrarGenerico();
  });
  // La casilla "genérico" solo tiene sentido para accesorios.
  function mostrarGenerico() {
    const es = $("alta-area").value === "accesorio";
    $("alta-generico-campo").hidden = !es;
    if (!es) $("alta-generico").checked = false;
  }
  $("alta-area").addEventListener("change", mostrarGenerico);
  $("form-alta").addEventListener("submit", (e) => {
    e.preventDefault();
    const mal = (msg, foco) => { $("alta-error").textContent = msg; $(foco).focus(); };
    const r = T.revisarCodigo($("alta-codigo").value);
    if (!r.ok) return mal(T.problemaCodigo(r), "alta-codigo");
    const existe = prendaPorCodigo(r.codigo);
    if (existe) return mal("El código " + T.verCodigo(r.codigo) + " ya es de «" + existe.nombre + "». Sacá otra grifa de la bolsa.", "alta-codigo");
    const nombre = $("alta-nombre").value.trim();
    if (!nombre) return mal("Escribí el nombre de la prenda.", "alta-nombre");
    if ($("alta-web").checked && !D.fotoDe($("alta-foto"))) return mal("Para mostrarla en la web necesita foto: sacala o desmarcá la casilla.", "alta-web");
    const areaAlta = $("alta-area").value;
    datos.prendas.push({ id: "p" + Date.now().toString(36), codigo: r.codigo, nombre, area: areaAlta,
      generico: areaAlta === "accesorio" && $("alta-generico").checked,
      foto: D.fotoDe($("alta-foto")), web: $("alta-web").checked, codigoViejo: null, estado: "disponible", disponibleDesde: null });
    if (!guardar()) avisar("No hay más lugar en este navegador para fotos de prueba: la prenda se ve, pero se pierde al recargar.");
    dlg.close();
    area = ""; $("buscar-prenda").value = T.verCodigo(r.codigo); $("filtro-estado").value = "";
    pintarPrendas();
    avisar("Dada de alta: " + T.verCodigo(r.codigo) + " · " + nombre + ".");
  });

  // ══════════════ Clientas ══════════════
  const ESTADO_ALQUILER = { reservado: "esperando ajustes", listo: "lista para retirar", retirado: "la tiene", devuelto: "devuelto", cancelado: "cancelado" };
  function pintarClientas() {
    const texto = $("buscar-clienta").value.trim().toLowerCase();
    const digitos = texto.replace(/\D/g, "");
    const lista = datos.clientas
      .filter((c) => !texto || nombreCompleto(c).toLowerCase().includes(texto) || (digitos.length >= 3 && ("0" + c.celular.slice(4)).includes(digitos)))
      .sort((x, y) => nombreCompleto(x).localeCompare(nombreCompleto(y), "es"));
    $("lista-clientas").innerHTML = lista.map((c) => {
      const alqs = datos.alquileres.filter((a) => a.clienta === c.id).sort((x, y) => y.retiro.localeCompare(x.retiro));
      const regalos = alqs.filter((a) => a.regalo).map((a) => a.regaloDetalle || "sin detalle");
      const detalle = alqs.map((a) => `<li>${esc(T.diaCorto.format(fecha(a.retiro)))} · ${esc(ESTADO_ALQUILER[a.estado])} · ${a.items.map((i) => T.verCodigo(D.prenda(i.prenda).codigo)).join(", ")}${a.usaNombre ? " · lo usa " + esc(a.usaNombre) : ""}</li>`).join("");
      return `<li class="fila">
        <div class="fila__cabeza"><p><strong>${esc(nombreCompleto(c))}</strong> <span class="tel">${esc(T.celularLocal(c.celular))}</span>${c.cumpleDia ? ` <span class="marca">Cumple ${D.verCumple(c)}</span>` : ""}</p>
          <span class="ayuda ayuda--chica">${alqs.length ? alqs.length + (alqs.length === 1 ? " alquiler" : " alquileres") : "Sin alquileres"}</span></div>
        ${detalle ? `<ul class="inv-alquileres" role="list">${detalle}</ul>` : ""}
        ${regalos.length ? `<p class="regalo__antes">Regalos: ${esc(regalos.join("; "))}</p>` : ""}
      </li>`;
    }).join("") || '<li class="vacio">No hay clientas con esa búsqueda.</li>';
    $("clientas-resumen").textContent = lista.length + (lista.length === 1 ? " clienta" : " clientas");
    $("n-clientas").textContent = datos.clientas.length;
  }
  $("buscar-clienta").addEventListener("input", pintarClientas);

  // ── Créditos de las fotos ──
  $("lista-creditos").innerHTML = (window.CREDITOS_FOTOS || []).map(([codigo, titulo, autor, licencia, fuente]) =>
    `<li><span class="codigo">${T.verCodigo(codigo)}</span> «${esc(titulo)}», ${esc(autor)}, ${esc(licencia)} · <a href="${esc(fuente)}" target="_blank" rel="noopener">fuente</a></li>`).join("");

  pintarPrendas();
  pintarClientas();
  mostrarVista();
})();
