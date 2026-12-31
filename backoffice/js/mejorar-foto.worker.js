/* Sastrería Taya — "Mejorar foto": el trabajo pesado, en un hilo aparte para no trabar la pantalla (30/12/2026).
   Lo arranca js/mejorar-foto.js recién al tocar el botón. Todo pasa en este equipo: la foto no se manda a ningún servicio.
   · onnxruntime-web 1.31.1 (licencia MIT), desde jsDelivr con versión fija: corre modelos de IA en el navegador.
   · Modelo U²-Net "p" (4,6 MB, Apache 2.0, https://github.com/xuebinqin/U-2-Net): dice, punto por punto, qué es la
     prenda y qué es el fondo. Está en este repositorio: backoffice/modelos/u2netp.onnx.
   Pasos: ubicar la prenda → recortar más fino en esa zona → afinar el borde con la foto → sacar restos sueltos →
   ajuste suave de luz → buscar la percha. Devuelve los colores y dos recortes (con y sin percha): la composición 3:4,
   el retoque con el dedo y los archivos se hacen en mejorar-foto.js, que es donde se elige. */
"use strict";
const ORT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/";
const MODELO = new URL("../modelos/u2netp.onnx", self.location.href).href;
const N = 320;                     // el modelo mira siempre 320 × 320 puntos

let sesion = null;
function cargar() {
  if (!sesion) sesion = (async () => {
    importScripts(ORT + "ort.wasm.min.js");
    ort.env.wasm.wasmPaths = ORT;
    ort.env.wasm.numThreads = 1;   // GitHub Pages no permite más de un hilo
    ort.env.logLevel = "error";
    const r = await fetch(MODELO);
    if (!r.ok) throw new Error("modelo " + r.status);
    return ort.InferenceSession.create(new Uint8Array(await r.arrayBuffer()), { executionProviders: ["wasm"] });
  })();
  return sesion;
}

const lienzo = (w, h) => {
  const c = new OffscreenCanvas(w, h);
  return [c, c.getContext("2d", { willReadFrequently: true })];
};

// Qué tan "prenda" es cada punto de un rectángulo de la foto (0 a 1), en una grilla de N × N.
async function mirar(s, foto, x, y, w, h) {
  const [, g] = lienzo(N, N);
  g.imageSmoothingQuality = "high";
  g.drawImage(foto, x, y, w, h, 0, 0, N, N);
  const d = g.getImageData(0, 0, N, N).data;
  let max = 1;
  for (let i = 0; i < d.length; i += 4) max = Math.max(max, d[i], d[i + 1], d[i + 2]);
  const e = new Float32Array(3 * N * N), media = [0.485, 0.456, 0.406], desvio = [0.229, 0.224, 0.225];
  for (let i = 0; i < N * N; i++) for (let c = 0; c < 3; c++) e[c * N * N + i] = (d[i * 4 + c] / max - media[c]) / desvio[c];
  const r = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", e, [1, 3, N, N]) });
  return Float32Array.from(r[s.outputNames[0]].data);
}
// Lleva el resultado a 0…1. Si ni el punto más seguro lo es, no hay prenda.
function estirar(m) {
  let lo = 1, hi = 0;
  for (const v of m) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (hi < 0.5) throw new Error("sin prenda");
  for (let i = 0; i < m.length; i++) m[i] = (m[i] - lo) / (hi - lo);
  return m;
}
// Deja la parte principal y borra las sueltas (un gancho en la pared, una mancha): las de menos del 4 % de la mayor.
function soloLaPrenda(m, w, h) {
  const marca = new Int32Array(w * h), tam = [0], pila = [];
  for (let i = 0; i < w * h; i++) {
    if (marca[i] || m[i] < 0.35) continue;
    const id = tam.length; let n = 0;
    marca[i] = id; pila.push(i);
    while (pila.length) {
      const p = pila.pop(), x = p % w; n++;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w])
        if (q >= 0 && q < w * h && !marca[q] && m[q] >= 0.35) { marca[q] = id; pila.push(q); }
    }
    tam.push(n);
  }
  const mayor = Math.max(...tam);
  const quedan = tam.map((n) => n >= mayor * 0.04);
  // Los puntos dudosos (menos de 0,35) se conservan solo si tocan una parte que queda: son el borde y las transparencias.
  const cerca = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (marca[y * w + x] && quedan[marca[y * w + x]])
    for (let b = Math.max(0, y - 3); b <= Math.min(h - 1, y + 3); b++) for (let a = Math.max(0, x - 3); a <= Math.min(w - 1, x + 3); a++) cerca[b * w + a] = 1;
  let area = 0;
  for (let i = 0; i < w * h; i++) { if (!cerca[i] || (marca[i] && !quedan[marca[i]])) m[i] = 0; if (m[i] > 0.5) area++; }
  return area / (w * h);
}
function caja(m, w, h, umbral) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x] > umbral) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
// Promedio de cada punto con sus vecinos (en cuadrado de radio r).
function promedio(o, w, h, r) {
  const t = new Float32Array(w * h), s = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let a = 0; const f = y * w;
    for (let x = -r; x < w; x++) { if (x + r < w) a += o[f + x + r]; if (x - r - 1 >= 0) a -= o[f + x - r - 1]; if (x >= 0) t[f + x] = a / (Math.min(w - 1, x + r) - Math.max(0, x - r) + 1); }
  }
  const a = new Float32Array(w);
  for (let y = -r; y < h; y++) {
    if (y + r < h) for (let x = 0; x < w; x++) a[x] += t[(y + r) * w + x];
    if (y - r - 1 >= 0) for (let x = 0; x < w; x++) a[x] -= t[(y - r - 1) * w + x];
    if (y >= 0) { const n = Math.min(h - 1, y + r) - Math.max(0, y - r) + 1; for (let x = 0; x < w; x++) s[y * w + x] = a[x] / n; }
  }
  return s;
}
// Cambia de tamaño una grilla de números, suavizando.
function escalar(o, w, h, W, H) {
  const s = new Float32Array(W * H);
  for (let Y = 0; Y < H; Y++) {
    const fy = Math.min(h - 1, Math.max(0, (Y + 0.5) * h / H - 0.5)), y = Math.min(h - 2, Math.floor(fy)), ty = fy - y;
    for (let X = 0; X < W; X++) {
      const fx = Math.min(w - 1, Math.max(0, (X + 0.5) * w / W - 0.5)), x = Math.min(w - 2, Math.floor(fx)), tx = fx - x, i = y * w + x;
      s[Y * W + X] = (o[i] * (1 - tx) + o[i + 1] * tx) * (1 - ty) + (o[i + w] * (1 - tx) + o[i + w + 1] * tx) * ty;
    }
  }
  return s;
}
// "Filtro guiado": acomoda el borde del recorte (que viene en 320 puntos) a los bordes reales que se ven en la foto.
function afinar(m, gris, w, h, r, eps) {
  const n = w * h, por = (a, b) => { const s = new Float32Array(n); for (let i = 0; i < n; i++) s[i] = a[i] * b[i]; return s; };
  const mg = promedio(gris, w, h, r), mm = promedio(m, w, h, r), gm = promedio(por(gris, m), w, h, r), gg = promedio(por(gris, gris), w, h, r);
  const a = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < n; i++) { a[i] = (gm[i] - mg[i] * mm[i]) / (gg[i] - mg[i] * mg[i] + eps); b[i] = mm[i] - a[i] * mg[i]; }
  const A = promedio(a, w, h, r), B = promedio(b, w, h, r), s = new Float32Array(n);
  for (let i = 0; i < n; i++) s[i] = Math.min(1, Math.max(0, (A[i] * gris[i] + B[i] - 0.12) / 0.76));
  return s;
}

// Entre la percha y el escote suele quedar un pedazo de pared. Se reconoce por el color: es común en el fondo y casi no
// aparece en el resto de la prenda. Si la prenda es del color de la pared (un vestido blanco), no se toca nada.
function sacarPared(alfa, d, w, h, b) {
  const alto = b.y + Math.round(b.h * 0.35), L = 32, casa = (i) => (d[i * 4] >> 3) * L * L + (d[i * 4 + 1] >> 3) * L + (d[i * 4 + 2] >> 3);
  const fondo = new Float32Array(L * L * L), tela = new Float32Array(L * L * L); let nf = 0, nt = 0;
  const sumar = (t, i) => { // el color y sus vecinos, para no depender del ruido de la foto
    const r = d[i * 4] >> 3, v = d[i * 4 + 1] >> 3, z = d[i * 4 + 2] >> 3;
    for (let a = Math.max(0, r - 1); a <= Math.min(L - 1, r + 1); a++) for (let e = Math.max(0, v - 1); e <= Math.min(L - 1, v + 1); e++) for (let c = Math.max(0, z - 1); c <= Math.min(L - 1, z + 1); c++) t[(a * L + e) * L + c]++;
  };
  for (let y = 0; y < h; y += 3) for (let x = 0; x < w; x += 3) {
    const i = y * w + x;
    if (alfa[i] < 0.03 && y < alto) { sumar(fondo, i); nf++; } else if (alfa[i] > 0.97 && y > alto) { sumar(tela, i); nt++; }
  }
  if (!nf || !nt) return;
  const pared = new Float32Array(w * h);
  for (let y = b.y; y < alto; y++) for (let x = b.x; x < b.x + b.w; x++) {
    const i = y * w + x; if (alfa[i] < 0.03) continue;
    const k = casa(i), pf = fondo[k] / nf, pt = tela[k] / nt;
    if (pf > 0.01 && pf > pt * 12) pared[i] = 1;
  }
  // Solo zonas parejas y de cierto tamaño: un brillo o un strass suelto no cuenta.
  const lisa = promedio(pared, w, h, 3), marca = new Uint8Array(w * h), pila = [], minimo = b.w * b.h * 0.0008;
  for (let i = 0; i < w * h; i++) {
    if (marca[i] || lisa[i] < 0.85) continue;
    const zona = []; marca[i] = 1; pila.push(i);
    while (pila.length) { const p = pila.pop(); zona.push(p); for (const q of [p - 1, p + 1, p - w, p + w]) if (q >= 0 && q < w * h && !marca[q] && lisa[q] >= 0.85) { marca[q] = 1; pila.push(q); } }
    if (zona.length < minimo) for (const p of zona) lisa[p] = 0;
  }
  const sacar = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) if (lisa[i] >= 0.85) sacar[i] = 1;
  const cerca = promedio(sacar, w, h, 4); // vuelve a crecer hasta el borde de la percha y de la tela
  for (let i = 0; i < w * h; i++) if (sacar[i] || (cerca[i] > 0 && pared[i])) sacar[i] = 1;
  const borde = promedio(sacar, w, h, 1);
  for (let i = 0; i < w * h; i++) if (borde[i] > 0) alfa[i] *= 1 - borde[i];
}

// Borra las partes sueltas de m más chicas que una parte de la mayor (parte = 1 deja solo la mayor).
function dejarGrandes(m, w, h, parte) {
  const marca = new Int32Array(w * h), tam = [0], pila = [];
  for (let i = 0; i < w * h; i++) {
    if (!m[i] || marca[i]) continue;
    const id = tam.length; let n = 0;
    marca[i] = id; pila.push(i);
    while (pila.length) {
      const p = pila.pop(), x = p % w; n++;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < w * h && m[q] && !marca[q]) { marca[q] = id; pila.push(q); }
    }
    tam.push(n);
  }
  let mayor = 0; for (const t of tam) if (t > mayor) mayor = t;
  for (let i = 0; i < w * h; i++) if (m[i] && tam[marca[i]] < mayor * parte) m[i] = 0;
}
// La percha: partes finas que asoman arriba, de un color que casi no está en la tela. Un bretel también es fino, pero es del
// color de la tela, y por eso queda. Si la percha y la tela son del mismo color, no se toca nada: para eso está el retoque.
function quitarPercha(alfa, d, w, h, b) {
  const n = w * h, hasta = b.y + Math.round(b.h * 0.3), M = new Float32Array(n);
  for (let i = 0; i < n; i++) M[i] = alfa[i] > 0.5 ? 1 : 0;
  // El cuerpo de la prenda: lo que queda al borrar todo lo fino.
  const r = Math.max(5, Math.round(b.h * 0.012)), lleno = promedio(M, w, h, r), E = new Float32Array(n);
  for (let i = 0; i < n; i++) E[i] = lleno[i] > 0.999 ? 1 : 0;
  const abierto = promedio(E, w, h, r + 1), cuerpo = new Uint8Array(n);
  for (let i = 0; i < n; i++) cuerpo[i] = M[i] && abierto[i] > 1e-6 ? 1 : 0;
  dejarGrandes(cuerpo, w, h, 1);
  // Color parejo (promedio con los vecinos): una lentejuela suelta no cuenta.
  const peso = promedio(M, w, h, 2), color = [0, 1, 2].map((k) => {
    const t = new Float32Array(n);
    for (let i = 0; i < n; i++) t[i] = d[i * 4 + k] * M[i];
    return promedio(t, w, h, 2);
  });
  const L = 18, casa = (i, k) => Math.min(L - 1, Math.floor(color[k][i] / Math.max(peso[i], 1e-3) / 15));
  const tela = new Float32Array(L * L * L), fino = new Float32Array(L * L * L); let nt = 0, nf = 0;
  const sumar = (t, i) => {
    const c = [casa(i, 0), casa(i, 1), casa(i, 2)];
    for (let x = Math.max(0, c[0] - 1); x <= Math.min(L - 1, c[0] + 1); x++) for (let y = Math.max(0, c[1] - 1); y <= Math.min(L - 1, c[1] + 1); y++)
      for (let z = Math.max(0, c[2] - 1); z <= Math.min(L - 1, c[2] + 1); z++) t[(x * L + y) * L + z]++;
  };
  for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
    const i = y * w + x;
    if (cuerpo[i]) { if (y > hasta && lleno[i] > 0.999 && (x + y) % 3 === 0) { sumar(tela, i); nt++; } } else if (M[i] && y < hasta) { sumar(fino, i); nf++; }
  }
  if (!nt || !nf) return null;
  // El color de la percha: el que más se repite en lo fino sin ser de la tela. Un strass o una camisa clara no llegan a tanto.
  let mayor = 0;
  for (let k = 0; k < fino.length; k++) if (fino[k] / nf > (tela[k] / nt) * 5 && fino[k] > mayor) mayor = fino[k];
  const ajeno = (i) => { const k = (casa(i, 0) * L + casa(i, 1)) * L + casa(i, 2); return fino[k] > nf * 0.04 && fino[k] >= mayor * 0.3 && fino[k] / nf > (tela[k] / nt) * 5; };
  // Hacia adentro de la prenda se entra poco: lo justo para la percha que apoya sobre la tela.
  const F = new Float32Array(n);
  for (let i = 0; i < n; i++) F[i] = M[i] && !cuerpo[i] ? 1 : 0;
  const orilla = promedio(F, w, h, r * 2);
  // Se empieza por lo que asoma y se sigue hacia adentro solo por lo que está unido y es del mismo color.
  const sacar = new Float32Array(n), es = new Uint8Array(n), pila = [];
  for (let y = b.y; y < hasta; y++) for (let x = b.x; x < b.x + b.w; x++) { const i = y * w + x; if (M[i] && orilla[i] > 1e-6 && ajeno(i)) { es[i] = 1; if (!cuerpo[i]) { sacar[i] = 1; pila.push(i); } } }
  while (pila.length) { const p = pila.pop(); for (const q of [p - 1, p + 1, p - w, p + w]) if (q >= 0 && q < n && es[q] && !sacar[q]) { sacar[q] = 1; pila.push(q); } }
  dejarGrandes(sacar, w, h, 0.02);
  let cuanto = 0, todo = 0;
  for (let i = 0; i < n; i++) { cuanto += sacar[i]; todo += M[i]; }
  if (cuanto < todo * 0.0015 || cuanto > todo * 0.2) return null;
  // El borde de la percha (mezclado con la pared) también se va; el de la tela, no.
  const cerca = promedio(sacar, w, h, 3), sin = Float32Array.from(alfa);
  for (let i = 0; i < n; i++) {
    if (sacar[i]) sin[i] = 0;
    else if (cerca[i] > 0 && (!cuerpo[i] || alfa[i] < 0.9)) {
      const k = (casa(i, 0) * L + casa(i, 1)) * L + casa(i, 2);
      if (alfa[i] < 0.9 || tela[k] / nt < 0.02) sin[i] = 0;
    }
  }
  // Lo que quedó en el aire al sacar la percha.
  const V = new Float32Array(n);
  for (let i = 0; i < n; i++) V[i] = sin[i] > 0.3 ? 1 : 0;
  dejarGrandes(V, w, h, 0.01);
  const queda = promedio(V, w, h, 2);
  for (let y = 0; y < hasta; y++) for (let x = 0; x < w; x++) if (queda[y * w + x] < 1e-6) sin[y * w + x] = 0;
  return sin;
}

async function mejorar(foto) {
  const s = await cargar();
  self.postMessage({ listo: true }); // desde acá cuenta el tiempo del recorte
  const W = foto.width, H = foto.height;
  // 1. ¿Dónde está la prenda?
  let m = estirar(await mirar(s, foto, 0, 0, W, H));
  let area = soloLaPrenda(m, N, N);
  const c = caja(m, N, N, 0.5);
  if (!c || area < 0.02 || area > 0.9) throw new Error("sin prenda");
  const aire = 0.07, x0 = Math.max(0, Math.floor((c.x / N - aire) * W)), y0 = Math.max(0, Math.floor((c.y / N - aire) * H));
  const w = Math.min(W, Math.ceil(((c.x + c.w) / N + aire) * W)) - x0, h = Math.min(H, Math.ceil(((c.y + c.h) / N + aire) * H)) - y0;
  // 2. De nuevo, solo en esa zona: los 320 puntos rinden más.
  m = estirar(await mirar(s, foto, x0, y0, w, h));
  area = soloLaPrenda(m, N, N);
  if (area < 0.05) throw new Error("sin prenda");
  // 3. Borde fino, con la foto como guía.
  const [, g] = lienzo(w, h);
  g.drawImage(foto, x0, y0, w, h, 0, 0, w, h);
  const imagen = g.getImageData(0, 0, w, h), d = imagen.data, n = w * h;
  const gris = new Float32Array(n);
  for (let i = 0; i < n; i++) gris[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;
  const alfa = afinar(escalar(m, N, N, w, h), gris, w, h, Math.max(3, Math.round(Math.max(w, h) / 260)), 1e-4);
  const b0 = caja(alfa, w, h, 0.3);
  if (!b0) throw new Error("sin prenda");
  sacarPared(alfa, d, w, h, b0);
  const original = d.slice(); // los colores sin corregir: con esos se busca la percha
  // 4. El borde toma el color de adentro de la prenda, así no queda una línea del color de la pared.
  const dentro = new Float32Array(n);
  for (let i = 0; i < n; i++) dentro[i] = alfa[i] > 0.97 ? 1 : 0;
  const R = 4, peso = promedio(dentro, w, h, R), color = [0, 1, 2].map((k) => {
    const t = new Float32Array(n);
    for (let i = 0; i < n; i++) t[i] = d[i * 4 + k] * dentro[i];
    return promedio(t, w, h, R);
  });
  // 5. Luz: lleva lo más claro de la prenda cerca del blanco, sin quemarla ni cambiarle el color. Como mucho, 25 % más.
  const cuenta = new Uint32Array(256); let total = 0;
  for (let i = 0; i < n; i++) if (dentro[i]) { cuenta[Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2])]++; total++; }
  let claro = 255; for (let q = 0; claro > 0 && q < total * 0.02; claro--) q += cuenta[claro];
  const luz = Math.min(1.25, Math.max(1, 238 / Math.max(1, claro)));
  const tono = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) { const t = Math.min(1, v * luz / 255); tono[v] = 255 * (t + 0.035 * Math.sin(2 * Math.PI * (t - 0.5))); } // y apenas más contraste
  for (let i = 0; i < n; i++) {
    const a = alfa[i], p = i * 4;
    for (let k = 0; k < 3; k++) {
      let v = d[p + k];
      if (a < 0.97 && a > 0 && peso[i] > 0.02) v = v * a + (color[k][i] / peso[i]) * (1 - a);
      d[p + k] = tono[Math.round(Math.min(255, v))];
    }
    d[p + 3] = 255;
  }
  // 6. El mismo recorte, sin la percha (null si no se encontró). Lo aplica el botón "Quitar percha".
  const octeto = (m) => { const o = new Uint8ClampedArray(n); for (let i = 0; i < n; i++) o[i] = m[i] * 255; return o; };
  const sin = quitarPercha(alfa, original, w, h, b0);
  return { w, h, color: d, base: octeto(alfa), sin: sin && octeto(sin) };
}

self.onmessage = async (e) => {
  try {
    const r = await mejorar(e.data);
    self.postMessage({ ok: true, ...r }, [r.color.buffer, r.base.buffer, ...(r.sin ? [r.sin.buffer] : [])]);
  }
  catch (err) { self.postMessage({ ok: false, motivo: String(err && err.message || err) }); }
};
