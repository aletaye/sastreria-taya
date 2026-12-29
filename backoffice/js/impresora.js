/* Sastrería Taya — back-office: imprimir la etiqueta por Bluetooth (27/12/2026, Ale).
   Impresora Marklife X4 (etiquetas de 80 × 50 mm desde el 29/12/2026; las pruebas fueron con el rollo de 100 × 150). Probado en backoffice/prueba-bluetooth.html (pruebas 5 a 7):
   - La X4 habla por Bluetooth clásico como un puerto serie (perfil SPP). Chrome lo permite con Web Serial
     (en Android desde Chrome 148, en computadora desde Chrome 117). En iPhone no existe: ahí sigue el botón
     "Imprimir etiqueta" del navegador.
   - Entiende TSPL: la etiqueta se dibuja como imagen en blanco y negro (8 puntos por mm) y se manda con BITMAP.
   - Contesta las consultas de estado de ESC/POS: DLE EOT 1 (0x08 = fuera de línea), DLE EOT 2 (0x04 = tapa
     abierta, 0x20 = sin papel) y DLE EOT 4 (0x60 = sin papel). Todo normal = 0x12.
   - Tiene sensor de separación: aunque la medida no coincida, avanza hasta el comienzo de la etiqueta siguiente.
   Automático: la primera vez se elige la impresora en la lista de Chrome; después Chrome la recuerda y se usa sola.
   La conexión se abre al mostrar la etiqueta (así avisa enseguida si no está) y se cierra al cerrarla, para que la
   impresora quede libre para otro celular o la computadora (el Bluetooth de la X4 atiende de a uno). */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const D = window.TayaDatos;
  if (!$("dlg-etiqueta")) return;
  if (!("serial" in navigator)) return; // iPhone, Firefox, Chrome viejo: queda solo "Imprimir etiqueta"

  const SPP = "00001101-0000-1000-8000-00805f9b34fb";
  const CLAVE = "taya-impresora";
  // Medida definitiva (29/12/2026): 80 × 50 mm. Lo guardado antes (100 × 150, sin "v": 2) se reemplaza una vez;
  // "dar vuelta" se conserva.
  let ajustes = { ancho: 80, alto: 50, vuelta: false, v: 2 };
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE)) || {};
    if (guardado.v === 2) Object.assign(ajustes, guardado);
    else ajustes.vuelta = !!guardado.vuelta;
  } catch (e) { /* valores por defecto */ }
  const guardarAjustes = () => { try { localStorage.setItem(CLAVE, JSON.stringify(ajustes)); } catch (e) { /* sin almacenamiento */ } };
  guardarAjustes();

  // ── Botones y estado dentro de la hoja de la etiqueta ──
  const caja = $("etiqueta-bt");
  caja.hidden = false;
  caja.innerHTML = `
    <p class="impresora-estado" id="impresora-estado" role="status">Impresora Bluetooth: buscando…</p>
    <button type="button" class="boton boton--oscuro boton--ancho" id="etiqueta-bluetooth">Imprimir por Bluetooth</button>
    <details class="impresora-ajustes">
      <summary>Ajustes de la impresora</summary>
      <div class="impresora-ajustes__campos">
        <label>Ancho (mm)<input type="number" id="impresora-ancho" min="20" max="104" inputmode="numeric"></label>
        <label>Alto (mm)<input type="number" id="impresora-alto" min="10" max="300" inputmode="numeric"></label>
      </div>
      <label class="impresora-ajustes__check"><input type="checkbox" id="impresora-vuelta"> Dar vuelta 180° (si sale al revés)</label>
      <button type="button" class="boton boton--texto" id="impresora-otra">Elegir otra impresora</button>
    </details>`;
  const imprimirNavegador = $("etiqueta-imprimir");
  imprimirNavegador.classList.replace("boton--oscuro", "boton--borde");
  imprimirNavegador.textContent = "Imprimir desde el navegador";
  // Vista previa de lo que sale por Bluetooth: la imagen exacta, punto por punto.
  const lienzo = document.createElement("canvas");
  lienzo.className = "etiqueta-lienzo";
  lienzo.setAttribute("aria-label", "Vista previa de la etiqueta tal como sale en la impresora");
  $("etiqueta-vista").after(lienzo);
  $("etiqueta-vista").classList.add("etiqueta-vista--bt");
  const ayuda = document.querySelector("#dlg-etiqueta .hoja__cabeza .ayuda");
  const ponerAyuda = () => { if (ayuda) ayuda.textContent = "Así sale en la impresora Bluetooth (" + ajustes.ancho + " × " + ajustes.alto + " mm)."; };

  $("impresora-ancho").value = ajustes.ancho;
  $("impresora-alto").value = ajustes.alto;
  $("impresora-vuelta").checked = ajustes.vuelta;
  ponerAyuda();
  ["impresora-ancho", "impresora-alto", "impresora-vuelta"].forEach((id) => $(id).addEventListener("change", () => {
    ajustes.ancho = Math.min(104, Math.max(20, +$("impresora-ancho").value || 80));
    ajustes.alto = Math.min(300, Math.max(10, +$("impresora-alto").value || 50));
    ajustes.vuelta = $("impresora-vuelta").checked;
    guardarAjustes(); ponerAyuda();
    if (actual) dibujar(actual);
  }));

  function estado(texto, tipo) {
    const p = $("impresora-estado");
    p.textContent = texto;
    p.className = "impresora-estado" + (tipo ? " impresora-estado--" + tipo : "");
  }

  // ── Conexión ──
  let puerto = null, escritor = null, lector = null, recibido = [], ocupado = false, actual = null;
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));

  async function recordada() {
    const ps = await navigator.serial.getPorts();
    return ps.find((p) => (p.getInfo?.().bluetoothServiceClassId || "") === SPP) || ps[0] || null;
  }
  // Junta lo que contesta la impresora mientras la conexión está abierta. Termina al cerrar (cancel → done)
  // o si el canal falla (en ese caso Chrome da un canal nuevo en puerto.readable y se sigue leyendo).
  async function leer() {
    const p = puerto;
    while (puerto === p && p.readable) {
      lector = p.readable.getReader();
      try {
        for (;;) {
          const { value, done } = await lector.read();
          if (done) return;
          if (value) recibido.push(...value);
        }
      } catch (e) { /* error del canal: se reintenta con el nuevo */ }
      finally { try { lector.releaseLock(); } catch (e) { /* ya liberado */ } lector = null; }
    }
  }
  async function abrir(p) {
    if (escritor) return true;
    try {
      await p.open({ baudRate: 115200 });
    } catch (e) {
      // "InvalidStateError" = ya estaba abierto por esta página (se reutiliza).
      if (e.name !== "InvalidStateError") throw e;
    }
    puerto = p;
    escritor = p.writable.getWriter();
    leer();
    return true;
  }
  async function cerrar() {
    const p = puerto;
    puerto = null;
    try { await lector?.cancel(); } catch (e) { /* nada */ }
    try { escritor?.releaseLock(); } catch (e) { /* nada */ }
    escritor = null;
    try { await p?.close(); } catch (e) { /* nada */ }
  }
  navigator.serial.addEventListener("disconnect", (e) => {
    if (e.target === puerto) { puerto = null; escritor = null; estado("La impresora se desconectó. Revisá que esté prendida y cerca.", "mal"); }
  });

  // Pregunta un byte de estado; null si no contesta a tiempo (1,5 s salvo que se pida otro plazo).
  async function preguntar(bytes, plazo = 1500) {
    recibido = [];
    await escritor.write(Uint8Array.from(bytes));
    const t0 = Date.now();
    while (!recibido.length && Date.now() - t0 < plazo) await espera(40);
    return recibido.length ? recibido[recibido.length - 1] : null;
  }
  // { ok, texto }: lo que se le dice a quien imprime.
  async function revisar() {
    const e1 = await preguntar([0x10, 0x04, 0x01]);
    if (e1 === null) return { ok: false, texto: "La impresora no contesta. Apagala y prendela, y probá de nuevo." };
    const e2 = await preguntar([0x10, 0x04, 0x02]);
    const e4 = await preguntar([0x10, 0x04, 0x04]);
    // Con la tapa abierta el sensor tampoco ve papel: primero la tapa.
    if (e2 !== null && e2 & 0x04) return { ok: false, texto: "La tapa de la impresora está abierta: cerrala y probá de nuevo." };
    if ((e2 !== null && e2 & 0x20) || (e4 !== null && e4 & 0x60)) return { ok: false, texto: "La impresora no tiene etiquetas: poné un rollo nuevo." };
    if (e1 & 0x08) return { ok: false, texto: "La impresora no está lista. Revisá la tapa y el rollo, y probá de nuevo." };
    if (e4 !== null && e4 & 0x0c) return { ok: true, texto: "Lista para imprimir. Ojo: el rollo se está terminando." };
    return { ok: true, texto: "Lista para imprimir." };
  }
  const NO_CONECTA = "La impresora no está conectada: revisá que esté prendida y cerca, y que la app Marklife esté cerrada.";
  // Conecta con la impresora recordada (o pide elegirla si se puede) y revisa su estado.
  async function conectar(pedirSiFalta) {
    let p = puerto || await recordada();
    if (!p) {
      if (!pedirSiFalta) { estado("Primera vez: tocá «Imprimir por Bluetooth» y elegí la impresora en la lista (antes, emparejala en Ajustes → Bluetooth)."); return null; }
      p = await navigator.serial.requestPort({ allowedBluetoothServiceClassIds: [SPP], filters: [{ bluetoothServiceClassId: SPP }] });
    }
    estado("Conectando con la impresora…");
    try { await abrir(p); } catch (e) { await cerrar(); estado(NO_CONECTA, "mal"); return null; }
    const r = await revisar();
    estado(r.texto, r.ok ? "bien" : "mal");
    return r;
  }

  // Al abrir la hoja: dibuja y se conecta solo (si ya hay impresora recordada) para avisar enseguida.
  async function alAbrir(e) {
    actual = e;
    dibujar(e);
    if (ocupado) return;
    ocupado = true;
    try { await conectar(false); } catch (err) { estado(NO_CONECTA, "mal"); }
    ocupado = false;
    if (!$("dlg-etiqueta").open) cerrar(); // la cerraron mientras se conectaba
  }
  // Al cerrar la hoja se suelta la impresora (queda libre para otro celular o la computadora).
  // (Se mira el atributo "open" de la hoja: el evento "close" a veces no llega si se cerró y se volvió a abrir.)
  new MutationObserver(() => { if (!$("dlg-etiqueta").open && !ocupado) cerrar(); })
    .observe($("dlg-etiqueta"), { attributes: true, attributeFilter: ["open"] });

  $("etiqueta-bluetooth").addEventListener("click", async () => {
    if (ocupado || !actual) return;
    const b = $("etiqueta-bluetooth");
    ocupado = true; b.disabled = true;
    try {
      const r = await conectar(true);
      if (!r) { if (!puerto) D.avisarError(NO_CONECTA); return; }
      if (!r.ok) { D.avisarError(r.texto); return; }
      estado("Imprimiendo…");
      const datos = tspl(dibujar(actual));
      // Trozos de 180 bytes, como la página de pruebas (probado en la X4).
      for (let i = 0; i < datos.length; i += 180) await escritor.write(datos.slice(i, i + 180));
      // 28/12/2026 (Ale: decía "mandada" pero no imprimía): que write() termine solo quiere decir que Chrome tomó
      // los datos, no que llegaron (120 KB tardan unos 3,5 s por Bluetooth). Al cerrar enseguida se cortaba el envío.
      // La impresora contesta en orden: si responde una consulta de estado mandada después de la etiqueta, ya la
      // recibió entera. Recién ahí se da por mandada y se suelta la conexión.
      const fin = await preguntar([0x10, 0x04, 0x01], 30000);
      if (fin === null) { estado("La impresora no confirmó que recibió la etiqueta.", "mal"); D.avisarError("La impresora no confirmó que recibió la etiqueta. Fijate si salió; si no, apagala y prendela, y probá de nuevo."); return; }
      await espera(300);
      D.marcarEtiquetaImpresa();
      estado("Listo: etiqueta mandada a la impresora.", "bien");
      D.avisar("Etiqueta mandada a la impresora.");
      $("dlg-etiqueta").close();
    } catch (err) {
      if (err.name === "NotFoundError") estado("No se eligió ninguna impresora. Si no aparece en la lista, emparejala primero en Ajustes → Bluetooth.", "mal");
      else { estado(NO_CONECTA, "mal"); D.avisarError("No se pudo imprimir: " + NO_CONECTA); await cerrar(); }
    } finally {
      ocupado = false; b.disabled = false;
      if (!$("dlg-etiqueta").open) cerrar();
    }
  });
  $("impresora-otra").addEventListener("click", async () => {
    if (ocupado) return;
    await cerrar();
    const p = await recordada();
    try { await p?.forget?.(); } catch (e) { /* nada */ }
    ocupado = true;
    try { await conectar(true); }
    catch (e) { estado(e.name === "NotFoundError" ? "No se eligió ninguna impresora." : NO_CONECTA, "mal"); }
    ocupado = false;
  });

  // ── Dibujo de la etiqueta (mismo contenido y orden que etiquetaHtml de comun.js) ──
  // 8 puntos por mm (203 dpi). Las letras se achican hasta que todo entra. Una columna si la etiqueta es parada;
  // si es apaisada (como la de 80 × 50), la cabecera va arriba a lo ancho y debajo dos columnas, igual que etiquetaHtml.
  const PT = 203 / 72;
  const FUENTE = 'Roboto, system-ui, "Segoe UI", sans-serif';
  function partir(ctx, texto, ancho) {
    const lineas = [];
    for (const parrafo of String(texto).split(/\n/)) {
      let linea = "";
      for (const palabra of parrafo.split(/\s+/).filter(Boolean)) {
        const prueba = linea ? linea + " " + palabra : palabra;
        if (ctx.measureText(prueba).width <= ancho) { linea = prueba; continue; }
        if (linea) lineas.push(linea);
        let resto = palabra;
        while (ctx.measureText(resto).width > ancho && resto.length > 1) {
          let n = resto.length - 1;
          while (n > 1 && ctx.measureText(resto.slice(0, n)).width > ancho) n--;
          lineas.push(resto.slice(0, n)); resto = resto.slice(n);
        }
        linea = resto;
      }
      lineas.push(linea);
    }
    return lineas;
  }
  function pieza(ctx, it, x, y, w, k, pintar) {
    const fuente = (pt, peso) => { const px = Math.round(pt * PT * k); ctx.font = `${peso} ${px}px ${FUENTE}`; return px; };
    const raya = Math.max(2, Math.round(3 * k));
    const texto = (lineas, px, x0, y0) => { if (pintar) lineas.forEach((l, i) => ctx.fillText(l, x0, y0 + i * px * 1.15)); return lineas.length * px * 1.15; };
    if (it.t === "cabeza") {
      const px = fuente(7, 700);
      if (pintar) {
        ctx.fillText("SASTRERÍA TAYA", x, y);
        if (it.der) { ctx.textAlign = "right"; ctx.fillText(it.der.toUpperCase(), x + w, y); ctx.textAlign = "left"; }
        ctx.fillRect(x, y + px * 1.25, w, raya);
      }
      return px * 1.25 + raya;
    }
    if (it.t === "texto") {
      const px = fuente(it.s, it.w);
      // "entero": un solo renglón (el día de retiro); si no entra a lo ancho, que achique la letra.
      if (it.entero) return !pintar && ctx.measureText(it.txt).width > w ? Infinity : texto([it.txt], px, x, y);
      return texto(partir(ctx, it.txt, w), px, x, y);
    }
    if (it.t === "parte") {
      const px = fuente(it.s, 700), pad = Math.round(6 * k), tw = Math.min(w, ctx.measureText(it.txt).width + pad * 2), h = px * 1.15 + pad;
      if (pintar) { ctx.fillRect(x, y, tw, h); ctx.fillStyle = "#fff"; ctx.fillText(it.txt, x + pad, y + pad / 2); ctx.fillStyle = "#000"; }
      return h;
    }
    if (it.t === "ajustes") {
      const borde = Math.max(3, Math.round(5 * k)), pad = Math.round(10 * k), adentro = w - 2 * (borde + pad);
      const h1 = fuente(8, 800) * 1.2;
      if (pintar) ctx.fillText("AJUSTES", x + borde + pad, y + borde + pad);
      const px2 = fuente(it.s, 700);
      const h = borde * 2 + pad * 2 + h1 + texto(partir(ctx, it.txt, adentro), px2, x + borde + pad, y + borde + pad + h1);
      if (pintar) { ctx.fillRect(x, y, w, borde); ctx.fillRect(x, y + h - borde, w, borde); ctx.fillRect(x, y, borde, h); ctx.fillRect(x + w - borde, y, borde, h); }
      return h;
    }
    if (it.t === "prenda") {
      const linea = Math.max(2, Math.round(2 * k)), sep = Math.round(6 * k);
      if (pintar) ctx.fillRect(x, y, w, linea);
      const px1 = fuente(14, 700);
      if (!pintar && ctx.measureText(it.codigo).width > w) return Infinity; // el código no se parte: que achique la letra
      if (pintar) ctx.fillText(it.codigo, x, y + linea + sep);
      const px2 = fuente(8, 500);
      return linea + sep + px1 * 1.2 + texto(partir(ctx, it.prenda, w), px2, x, y + linea + sep + px1 * 1.2);
    }
    return 0;
  }
  function columna(ctx, items, x, y, w, k, pintar) {
    const hueco = Math.round(10 * k);
    let h = 0;
    items.forEach((it, i) => { h += pieza(ctx, it, x, y + h, w, k, pintar) + (i < items.length - 1 ? hueco : 0); });
    return h;
  }
  function dibujar(e) {
    const W = Math.min(Math.round(ajustes.ancho * 8), 832), H = Math.round(ajustes.alto * 8), m = 24;
    lienzo.width = W; lienzo.height = H;
    const ctx = lienzo.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H); ctx.fillStyle = "#000"; ctx.textBaseline = "top"; ctx.textAlign = "left";
    const cab = { t: "cabeza", der: e.evento };
    const a = [{ t: "texto", s: 14, w: 700, txt: e.nombre || " " }];
    if (e.usa) a.push({ t: "texto", s: 9, w: 600, txt: "Lo usa: " + e.usa });
    a.push({ t: "texto", s: 7, w: 700, txt: "RETIRA" }, { t: "texto", s: 20, w: 800, txt: e.retira, entero: true });
    if (e.total > 1) a.push({ t: "parte", s: 11, txt: "Prenda " + e.numero + " de " + e.total });
    const b = [e.ajustes ? { t: "ajustes", s: 10, txt: e.ajustes } : { t: "texto", s: 8, w: 500, txt: "Sin ajustes" }, { t: "prenda", codigo: e.codigo, prenda: e.prenda }];
    const dos = W > H * 1.2, alto = H - 2 * m, gap = 24;
    const wCol = dos ? Math.floor((W - 2 * m - gap) / 2) : W - 2 * m;
    const arriba = (k) => pieza(ctx, cab, 0, 0, W - 2 * m, k, false) + Math.round(10 * k);   // cabecera + hueco
    const entra = (k) => dos
      ? arriba(k) + Math.max(columna(ctx, a, 0, 0, wCol, k, false), columna(ctx, b, 0, 0, wCol, k, false)) <= alto
      : columna(ctx, [cab, ...a, ...b], 0, 0, wCol, k, false) <= alto;
    let k = 2.2;
    while (k > 0.4 && !entra(k)) k -= 0.05;
    if (dos) {
      const y = m + arriba(k);
      pieza(ctx, cab, m, m, W - 2 * m, k, true);
      columna(ctx, a, m, y, wCol, k, true); columna(ctx, b, m + wCol + gap, y, wCol, k, true);
    } else columna(ctx, [cab, ...a, ...b], m, m, wCol, k, true);
    // Blanco y negro puro, como sale en la impresora.
    const img = ctx.getImageData(0, 0, W, H), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const v = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11 < 150 ? 0 : 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
    ctx.putImageData(img, 0, 0);
    return { W, H, d };
  }
  // TSPL: SIZE, GAP, DIRECTION, CLS, BITMAP (bit en 1 = blanco), PRINT.
  function tspl({ W, H, d }) {
    const porFila = Math.ceil(W / 8);
    const bits = new Uint8Array(porFila * H).fill(255);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4] < 128) bits[y * porFila + (x >> 3)] &= ~(0x80 >> (x & 7));
    const enc = new TextEncoder();
    const cabeza = enc.encode(`SIZE ${ajustes.ancho} mm,${ajustes.alto} mm\r\nGAP 2 mm,0 mm\r\nDIRECTION ${ajustes.vuelta ? 0 : 1}\r\nCLS\r\nBITMAP 0,0,${porFila},${H},0,`);
    const pie = enc.encode("\r\nPRINT 1\r\n");
    const todo = new Uint8Array(cabeza.length + bits.length + pie.length);
    todo.set(cabeza); todo.set(bits, cabeza.length); todo.set(pie, cabeza.length + bits.length);
    return todo;
  }

  window.TayaImpresora = { abrir: alAbrir };
})();
