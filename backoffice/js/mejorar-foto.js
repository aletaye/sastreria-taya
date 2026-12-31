/* Sastrería Taya — "Mejorar foto" (etapa 8, primera parte, 30/12/2026; supabase/019).
   La hoja con "Antes" y "Después". El recorte lo hace js/mejorar-foto.worker.js en un hilo aparte: este archivo es
   chico y se carga siempre; la librería y el modelo (unos 7 MB, una sola vez) se bajan recién al tocar el botón.
   Lo usan comun.js (la foto recién elegida en un alta) e inventario.js (la tarjeta de una prenda).
   TayaMejorar.abrir(foto) recibe la dirección de la foto o el archivo, y devuelve { grande, mini, vista } si se eligió
   "Usar la mejorada", o null si se dejó la original. Acá no se guarda nada: eso lo hace quien la llama.
   El hilo devuelve los colores de la foto y dos recortes, con y sin percha. "Quitar percha" cambia de uno a otro, y
   "Retocar" deja borrar o recuperar con el dedo (o el mouse), con zoom. La foto 3:4 se arma acá, con la prenda centrada. */
(() => {
  "use strict";
  const VERSION = new URL(document.currentScript.src).search; // el mismo ?v= de la página, para no mezclar versiones
  const TRABAJO = new URL("mejorar-foto.worker.js" + VERSION, document.currentScript.src).href;
  const ANCHO = 1200, ALTO = 1600, MARGEN = 0.06, CREMA = "#F3EDE2"; // 3:4, lado largo 1600, sobre el crema de la marca
  const LIMITE = 60000; // para bajar lo necesario (la primera vez) y, aparte, para el recorte

  const dlg = document.createElement("dialog");
  dlg.className = "hoja hoja--mejorar";
  dlg.id = "dlg-mejorar";
  dlg.setAttribute("aria-labelledby", "dlg-mejorar-titulo");
  dlg.innerHTML = `
    <div class="hoja__cabeza"><h2 id="dlg-mejorar-titulo" tabindex="-1">Mejorar foto</h2>
      <button type="button" class="cerrar" data-cerrar aria-label="Cerrar">&times;</button></div>
    <div class="hoja__cuerpo" id="mejorar-cuerpo">
      <div class="mejorar">
        <figure><figcaption>Antes</figcaption><img id="mejorar-antes" alt="La foto como está ahora"></figure>
        <figure><figcaption>Después</figcaption><div class="mejorar__despues" id="mejorar-despues"></div></figure>
      </div>
      <div class="mejorar__herramientas" id="mejorar-herramientas" hidden>
        <button type="button" class="opcion" id="mejorar-percha" aria-pressed="false">Quitar percha</button>
        <button type="button" class="opcion" id="mejorar-retocar">Retocar con el dedo</button>
      </div>
      <p class="mejorar__estado" id="mejorar-estado" role="status"></p>
    </div>
    <div class="hoja__cuerpo retoque" id="retoque" hidden>
      <div class="retoque__fila">
        <div class="opciones" role="group" aria-label="Qué hace el dedo">
          <button type="button" class="opcion" data-modo="borrar" aria-pressed="true">Borrar</button>
          <button type="button" class="opcion" data-modo="recuperar" aria-pressed="false">Recuperar</button>
          <button type="button" class="opcion" data-modo="mover" aria-pressed="false">Mover</button>
        </div>
        <div class="opciones" role="group" aria-label="Tamaño del pincel">
          <button type="button" class="opcion retoque__pincel" data-pincel="12" aria-pressed="false" aria-label="Pincel fino"><span></span></button>
          <button type="button" class="opcion retoque__pincel" data-pincel="26" aria-pressed="true" aria-label="Pincel medio"><span></span></button>
          <button type="button" class="opcion retoque__pincel" data-pincel="54" aria-pressed="false" aria-label="Pincel grueso"><span></span></button>
        </div>
      </div>
      <div class="retoque__mesa"><canvas id="retoque-lienzo" role="img" aria-label="La prenda recortada, para retocar"></canvas>
        <div class="retoque__zoom"><button type="button" data-zoom="1.6" aria-label="Acercar">+</button><button type="button" data-zoom="0.625" aria-label="Alejar">&minus;</button></div></div>
      <p class="ayuda ayuda--chica">Un dedo retoca; dos dedos acercan y mueven. En la computadora, la rueda acerca.</p>
    </div>
    <div class="hoja__pie mejorar__pie" id="retoque-pie" hidden>
      <button type="button" class="boton boton--oscuro" id="retoque-listo">Listo</button>
      <button type="button" class="boton boton--borde" id="retoque-deshacer">Deshacer</button>
    </div>
    <div class="hoja__pie mejorar__pie" id="mejorar-pie">
      <button type="button" class="boton boton--oscuro" id="mejorar-usar">Usar la mejorada</button>
      <button type="button" class="boton boton--borde" id="mejorar-dejar" data-cerrar>Dejar la original</button>
    </div>`;
  document.body.append(dlg);
  const $ = (id) => document.getElementById(id);

  let actual = null; // el trabajo de la hoja abierta
  function terminar(t) { // corta el hilo y suelta la memoria (en un celular pesa)
    clearTimeout(t.reloj);
    if (t.hilo) t.hilo.terminate();
    t.hilo = null;
  }

  // ══════════════ El recorte: colores (px), cuánto se ve de cada punto (el canal alfa de px) y la foto armada ══════════════
  function preparar(t, r) {
    t.w = r.w; t.h = r.h; t.base = r.base; t.sin = r.sin;
    t.imagen = new ImageData(new Uint8ClampedArray(r.color.buffer), r.w, r.h);
    t.corte = document.createElement("canvas");
    t.corte.width = r.w; t.corte.height = r.h;
    t.percha = true; // todavía con percha
    t.deshacer = [];
    for (let i = 0; i < t.base.length; i++) t.imagen.data[i * 4 + 3] = t.base[i];
    t.corte.getContext("2d").putImageData(t.imagen, 0, 0);
  }
  // Dónde está la prenda que quedó (para centrarla), o null si se borró todo.
  function caja(t) {
    const d = t.imagen.data;
    let x0 = t.w, y0 = t.h, x1 = -1, y1 = -1;
    for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) if (d[(y * t.w + x) * 4 + 3] > 76) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
  function armar(t) {
    const b = caja(t);
    const l = document.createElement("canvas");
    l.width = ANCHO; l.height = ALTO;
    const g = l.getContext("2d");
    g.fillStyle = CREMA; g.fillRect(0, 0, ANCHO, ALTO);
    if (b) {
      const e = Math.min(ANCHO * (1 - 2 * MARGEN) / b.w, ALTO * (1 - 2 * MARGEN) / b.h, 2);
      g.imageSmoothingQuality = "high";
      g.drawImage(t.corte, b.x, b.y, b.w, b.h, (ANCHO - b.w * e) / 2, (ALTO - b.h * e) / 2, b.w * e, b.h * e);
    }
    l.setAttribute("role", "img");
    l.setAttribute("aria-label", "La foto mejorada, con fondo liso");
    t.lienzo = l;
    $("mejorar-despues").replaceChildren(l);
    $("mejorar-usar").disabled = !b;
  }
  // Safari no sabe guardar WebP (devuelve PNG, muy pesado): ahí se guarda JPEG.
  async function archivo(l, calidad) {
    const a = (tipo, c) => new Promise((listo) => l.toBlob(listo, tipo, c));
    const x = await a("image/webp", calidad);
    return x && x.type === "image/webp" ? x : a("image/jpeg", 0.86);
  }
  async function exportar(t) {
    const chico = document.createElement("canvas");
    chico.width = 450; chico.height = 600;
    const g = chico.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(t.lienzo, 0, 0, 450, 600);
    return { grande: await archivo(t.lienzo, 0.82), mini: await archivo(chico, 0.8) };
  }
  // "Quitar percha": tocar de nuevo la devuelve. Lo retocado con el dedo en el resto de la prenda no se pierde.
  $("mejorar-percha").addEventListener("click", () => {
    const t = actual;
    if (!t || !t.sin) return;
    t.percha = !t.percha;
    const d = t.imagen.data;
    for (let i = 0; i < t.base.length; i++) if (t.sin[i] !== t.base[i]) d[i * 4 + 3] = t.percha ? t.base[i] : Math.min(d[i * 4 + 3], t.sin[i]);
    t.corte.getContext("2d").putImageData(t.imagen, 0, 0);
    t.deshacer = [];
    $("mejorar-percha").setAttribute("aria-pressed", String(!t.percha));
    armar(t);
    $("mejorar-estado").textContent = t.percha ? "Volvió la percha."
      : "Sin la percha. Si quedó un pedazo o falta algo de la prenda, tocá «Retocar con el dedo».";
  });

  // ══════════════ Retocar con el dedo ══════════════
  const mesa = $("retoque-lienzo");
  let modo = "borrar", pincel = 26;
  let vista = { e: 1, x: 0, y: 0 }; // zoom y lugar de la prenda en la mesa
  const dedos = new Map();
  let trazo = null, pellizco = null, puntero = null, pedido = 0;
  const marcarBotones = () => {
    dlg.querySelectorAll("[data-modo]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.modo === modo)));
    dlg.querySelectorAll("[data-pincel]").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.pincel === pincel)));
    $("retoque-deshacer").disabled = !actual || !actual.deshacer.length;
  };
  function dibujar() {
    pedido = 0;
    const t = actual;
    if (!t || $("retoque").hidden) return;
    const k = mesa.width / mesa.clientWidth, g = mesa.getContext("2d");
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = CREMA; g.fillRect(0, 0, mesa.width, mesa.height);
    g.setTransform(vista.e * k, 0, 0, vista.e * k, vista.x * k, vista.y * k);
    g.imageSmoothingQuality = "high";
    if (modo === "recuperar") { g.globalAlpha = 0.3; g.drawImage(t.fantasma, 0, 0); g.globalAlpha = 1; } // lo borrado, apenas a la vista
    g.drawImage(t.corte, 0, 0);
    if (puntero && modo !== "mover") {
      g.setTransform(k, 0, 0, k, 0, 0);
      g.beginPath(); g.arc(puntero.x, puntero.y, pincel / 2, 0, 7);
      g.lineWidth = 3; g.strokeStyle = "#fff"; g.stroke(); g.lineWidth = 1.5; g.strokeStyle = "#1b2333"; g.stroke();
    }
  }
  const redibujar = () => { if (!pedido) pedido = requestAnimationFrame(dibujar); };
  const escalaBase = () => Math.min(mesa.clientWidth / actual.w, mesa.clientHeight / actual.h) * 0.96;
  function acomodar() { // toda la prenda a la vista
    const k = Math.min(3, window.devicePixelRatio || 1);
    mesa.width = Math.round(mesa.clientWidth * k); mesa.height = Math.round(mesa.clientHeight * k);
    const e = escalaBase();
    vista = { e, x: (mesa.clientWidth - actual.w * e) / 2, y: (mesa.clientHeight - actual.h * e) / 2 };
    redibujar();
  }
  function acercar(factor, cx, cy) {
    const min = escalaBase(), e = Math.min(min * 12, Math.max(min, vista.e * factor)), f = e / vista.e;
    vista = { e, x: cx - (cx - vista.x) * f, y: cy - (cy - vista.y) * f };
    sujetar();
  }
  function sujetar() { // que la prenda no se vaya de la mesa
    const m = 60, W = mesa.clientWidth, H = mesa.clientHeight;
    vista.x = Math.min(W - m, Math.max(m - actual.w * vista.e, vista.x));
    vista.y = Math.min(H - m, Math.max(m - actual.h * vista.e, vista.y));
    redibujar();
  }
  // Pasa el pincel de un punto a otro (en puntos de la foto), con borde suave.
  function pintar(t, a, b) {
    const r = Math.max(1, pincel / 2 / vista.e), suave = Math.max(1, r * 0.25), d = t.imagen.data;
    const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x) - r)), x1 = Math.min(t.w - 1, Math.ceil(Math.max(a.x, b.x) + r));
    const y0 = Math.max(0, Math.floor(Math.min(a.y, b.y) - r)), y1 = Math.min(t.h - 1, Math.ceil(Math.max(a.y, b.y) + r));
    if (x1 < x0 || y1 < y0) return;
    const dx = b.x - a.x, dy = b.y - a.y, largo = dx * dx + dy * dy;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const s = largo ? Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / largo)) : 0;
      const q = Math.min(1, (r - Math.hypot(x - a.x - s * dx, y - a.y - s * dy)) / suave);
      if (q <= 0) continue;
      const i = y * t.w + x, p = i * 4 + 3;
      if (modo === "borrar") d[p] = Math.min(d[p], 255 * (1 - q)); else d[p] = Math.max(d[p], t.base[i] * q);
    }
    t.corte.getContext("2d").putImageData(t.imagen, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
  }
  const alfaDe = (t) => { const a = new Uint8Array(t.base.length), d = t.imagen.data; for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3]; return a; };
  function volverAtras(t) {
    const a = t.deshacer.pop();
    if (!a) return;
    for (let i = 0; i < a.length; i++) t.imagen.data[i * 4 + 3] = a[i];
    t.corte.getContext("2d").putImageData(t.imagen, 0, 0);
    marcarBotones(); redibujar();
  }
  const lugar = (e) => { const c = mesa.getBoundingClientRect(); return { x: e.clientX - c.left, y: e.clientY - c.top }; };
  const enFoto = (p) => ({ x: (p.x - vista.x) / vista.e, y: (p.y - vista.y) / vista.e });
  mesa.addEventListener("pointerdown", (e) => {
    if (!actual || e.button > 0) return;
    e.preventDefault();
    try { mesa.setPointerCapture(e.pointerId); } catch (err) { /* el dedo ya se levantó */ }
    dedos.set(e.pointerId, lugar(e));
    if (dedos.size === 2) { // con el segundo dedo deja de pintar: es para acercar o mover
      if (trazo) { trazo = null; volverAtras(actual); }
      const [a, b] = [...dedos.values()];
      pellizco = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      puntero = null; redibujar();
    } else if (dedos.size === 1 && !pellizco) {
      const p = puntero = lugar(e);
      if (modo === "mover") return;
      actual.deshacer.push(alfaDe(actual));
      if (actual.deshacer.length > 12) actual.deshacer.shift();
      trazo = enFoto(p);
      pintar(actual, trazo, trazo); marcarBotones(); redibujar();
    }
  });
  mesa.addEventListener("pointermove", (e) => {
    if (!actual) return;
    const p = lugar(e), antes = dedos.get(e.pointerId);
    if (!antes) { if (e.pointerType === "mouse") { puntero = p; redibujar(); } return; }
    dedos.set(e.pointerId, p);
    if (pellizco && dedos.size === 2) {
      const [a, b] = [...dedos.values()];
      const n = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      vista.x += n.x - pellizco.x; vista.y += n.y - pellizco.y;
      acercar(n.d / Math.max(1, pellizco.d), n.x, n.y);
      pellizco = n;
    } else if (trazo) {
      const q = enFoto(p);
      pintar(actual, trazo, q); trazo = q; puntero = p; redibujar();
    } else if (modo === "mover" && !pellizco) { vista.x += p.x - antes.x; vista.y += p.y - antes.y; sujetar(); }
  });
  const soltar = (e) => {
    dedos.delete(e.pointerId);
    trazo = null;
    if (!dedos.size) pellizco = null;
    if (e.pointerType !== "mouse" || e.type === "pointerleave") puntero = null;
    if (actual) redibujar();
  };
  ["pointerup", "pointercancel", "pointerleave"].forEach((n) => mesa.addEventListener(n, soltar));
  mesa.addEventListener("wheel", (e) => { if (!actual) return; e.preventDefault(); const p = lugar(e); acercar(e.deltaY < 0 ? 1.2 : 1 / 1.2, p.x, p.y); }, { passive: false });
  window.addEventListener("resize", () => { if (actual && !$("retoque").hidden) acomodar(); });

  function verRetoque(si) {
    $("retoque").hidden = $("retoque-pie").hidden = !si;
    $("mejorar-cuerpo").hidden = $("mejorar-pie").hidden = si;
    $("dlg-mejorar-titulo").textContent = si ? "Retocar" : "Mejorar foto";
    dedos.clear(); trazo = pellizco = puntero = null;
  }
  $("mejorar-retocar").addEventListener("click", () => {
    const t = actual;
    if (!t || !t.imagen) return;
    if (!t.fantasma) { // el recorte entero, para ver qué se puede recuperar
      t.fantasma = document.createElement("canvas");
      t.fantasma.width = t.w; t.fantasma.height = t.h;
      const c = new ImageData(new Uint8ClampedArray(t.imagen.data), t.w, t.h);
      for (let i = 0; i < t.base.length; i++) c.data[i * 4 + 3] = t.base[i];
      t.fantasma.getContext("2d").putImageData(c, 0, 0);
    }
    modo = "borrar"; pincel = 26;
    verRetoque(true); marcarBotones(); acomodar();
    $("dlg-mejorar-titulo").focus();
  });
  function terminarRetoque() {
    verRetoque(false);
    armar(actual);
    $("mejorar-estado").textContent = $("mejorar-usar").disabled ? "Se borró todo: tocá «Retocar con el dedo» y después «Recuperar»."
      : "Así queda. La original se guarda siempre.";
    $("mejorar-retocar").focus();
  }
  $("retoque-listo").addEventListener("click", terminarRetoque);
  $("retoque-deshacer").addEventListener("click", () => actual && volverAtras(actual));
  $("retoque").addEventListener("click", (e) => {
    const b = e.target.closest("[data-modo], [data-pincel], [data-zoom]");
    if (!b || !actual) return;
    if (b.dataset.modo) modo = b.dataset.modo;
    if (b.dataset.pincel) pincel = +b.dataset.pincel;
    if (b.dataset.zoom) acercar(+b.dataset.zoom, mesa.clientWidth / 2, mesa.clientHeight / 2);
    marcarBotones(); redibujar();
  });
  // Escape (o "atrás" en Android) mientras se retoca vuelve a "Antes / Después", sin perder lo hecho.
  dlg.addEventListener("cancel", (e) => { if (!$("retoque").hidden) { e.preventDefault(); terminarRetoque(); } });

  function abrir(foto) {
    return new Promise((resolver) => {
      const t = actual = { resolver, urls: [], elegida: null };
      const url = (b) => { const u = URL.createObjectURL(b); t.urls.push(u); return u; };
      const falla = (texto) => {
        if (actual !== t) return;
        terminar(t);
        $("mejorar-despues").innerHTML = '<span class="mejorar__falta">Sin cambios</span>';
        $("mejorar-estado").textContent = texto + " La foto queda como estaba.";
        $("mejorar-estado").classList.add("mejorar__estado--error");
        $("mejorar-usar").hidden = true;
      };
      $("mejorar-antes").src = typeof foto === "string" ? foto : url(foto);
      $("mejorar-despues").innerHTML = '<span class="mejorar__espera" aria-hidden="true"></span>';
      $("mejorar-estado").classList.remove("mejorar__estado--error");
      $("mejorar-estado").textContent = "Mejorando la foto… La primera vez tarda un poco más.";
      $("mejorar-usar").disabled = true;
      $("mejorar-usar").hidden = false;
      $("mejorar-herramientas").hidden = true;
      verRetoque(false);
      dlg.showModal();
      $("dlg-mejorar-titulo").focus();

      if (!window.Worker || !window.OffscreenCanvas || !window.createImageBitmap)
        return falla("Este navegador no puede mejorar fotos: probá con Chrome actualizado.");
      t.reloj = setTimeout(() => falla("Está tardando mucho en bajar lo necesario: puede ser la conexión. Probá de nuevo más tarde."), LIMITE);
      (async () => {
        let archivo = foto;
        if (typeof foto === "string") {
          const r = await fetch(foto);
          if (!r.ok) throw new Error("foto " + r.status);
          archivo = await r.blob();
        }
        const imagen = await createImageBitmap(archivo);
        if (actual !== t || !t.reloj) return;
        t.hilo = new Worker(TRABAJO);
        t.hilo.onerror = () => falla("No se pudo mejorar la foto. Revisá la conexión y probá de nuevo.");
        t.hilo.onmessage = ({ data }) => {
          if (actual !== t) return;
          if (data.listo) { // ya bajó todo: empieza a contar el recorte
            clearTimeout(t.reloj);
            t.reloj = setTimeout(() => falla("El recorte está tardando demasiado en este equipo. Probá en la computadora."), LIMITE);
            return;
          }
          if (!data.ok) return falla(data.motivo === "sin prenda"
            ? "No se distingue bien la prenda. Ayuda sacarla entera, con buena luz y sobre una pared lisa."
            : "No se pudo mejorar la foto. Revisá la conexión y probá de nuevo.");
          terminar(t);
          preparar(t, data);
          armar(t);
          $("mejorar-herramientas").hidden = false;
          $("mejorar-percha").hidden = !t.sin; // solo si se distinguió una percha
          $("mejorar-percha").setAttribute("aria-pressed", "false");
          $("mejorar-estado").textContent = "Mirá bien los bordes y los breteles antes de elegir. La original se guarda siempre.";
        };
        t.hilo.postMessage(imagen, [imagen]);
      })().catch(() => falla("No se pudo leer la foto. Revisá la conexión y probá de nuevo."));
    });
  }
  $("mejorar-usar").addEventListener("click", async () => {
    const t = actual;
    if (!t || !t.lienzo) return;
    $("mejorar-usar").disabled = true; // un segundo toque no lo hace dos veces
    const listo = await exportar(t);
    if (actual !== t) return; // se cerró mientras tanto
    t.elegida = listo;
    dlg.close();
  });
  // Cerrar de cualquier manera (la cruz, Escape, "Dejar la original") deja todo como estaba.
  dlg.addEventListener("close", () => {
    const t = actual;
    if (!t) return;
    actual = null;
    terminar(t);
    t.imagen = t.corte = t.fantasma = t.base = t.sin = t.lienzo = t.deshacer = null; // suelta la memoria
    t.urls.forEach((u) => URL.revokeObjectURL(u));
    $("mejorar-antes").removeAttribute("src");
    $("mejorar-despues").replaceChildren();
    t.resolver(t.elegida ? { ...t.elegida, vista: URL.createObjectURL(t.elegida.mini) } : null);
  });

  window.TayaMejorar = { abrir };
})();
