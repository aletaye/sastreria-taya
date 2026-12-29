// Sastrería Taya — Edge Function "reservar" (28/12/2026, etapa 2 de la reserva propia)
// Recibe la reserva de la página reservar.html y la guarda en la base.
//
//   reservar.html ──(datos + ficha de Turnstile)──▶ esta función ──(clave secreta del servidor)──▶ public.reservar_web()  [014]
//
// · Antes de guardar, pregunta a Cloudflare Turnstile si la ficha es válida (que quien reserva no sea un robot).
//   El secreto de Turnstile va en los secretos de Supabase (TURNSTILE_SECRET), nunca acá ni en la página.
// · Solo acepta pedidos desde la web del local (ORIGENES; por defecto GitHub Pages y, para probar, localhost).
// · reservar_web revisa todo de nuevo (días, horarios, lugares, celular). Sus mensajes ("Ese horario se acaba de
//   ocupar…") se pasan tal cual a la página; cualquier otro error se responde con un texto general.
// · Sin dependencias externas: solo fetch, que viene con Deno.
// · No guarda en los registros (logs) nombres ni celulares: solo el día, la hora, cuántas personas y el resultado.
//
// Se publica desde el panel de Supabase (Edge Functions → Deploy a new function → Via Editor), con el nombre
// "reservar" y "Verify JWT" APAGADO (la página no tiene sesión; lo que protege es Turnstile).
// Pasos en docs/guia-supabase.md, sección 17.

type Entorno = { turnstile: string; url: string; clave: string; origenes: string[] };
type Llamar = (url: string, init: RequestInit) => Promise<Response>;

const ORIGENES = ["https://aletaye.github.io", "http://localhost:8000", "http://127.0.0.1:8000"];
const GENERAL = "No pudimos guardar la reserva. Probá de nuevo en un momento o escribinos.";

function cabeceras(origen: string | null, env: Entorno): Record<string, string> {
  const ok = origen && env.origenes.includes(origen);
  return {
    "Content-Type": "application/json",
    ...(ok ? { "Access-Control-Allow-Origin": origen!, Vary: "Origin" } : {}),
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info",
  };
}

// ── Turnstile: ¿la ficha que mandó la página es válida? ──
export async function fichaValida(ficha: unknown, secreto: string, ip: string | null, llamar: Llamar): Promise<boolean> {
  if (typeof ficha !== "string" || !ficha || ficha.length > 2048) return false;
  const datos = new URLSearchParams({ secret: secreto, response: ficha });
  if (ip) datos.set("remoteip", ip);
  try {
    const r = await llamar("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: datos });
    const j = await r.json();
    return j?.success === true;
  } catch {
    return false;
  }
}

// Solo los campos que espera reservar_web, con largos máximos (lo demás se descarta).
export function limpiar(e: any) {
  const t = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
  return {
    nombre: t(e?.nombre, 60), apellido: t(e?.apellido, 60), celular: t(e?.celular, 30),
    acompanantes: Array.isArray(e?.acompanantes) ? e.acompanantes.slice(0, 10).map((x: unknown) => t(x, 60)) : [],
    fecha: t(e?.fecha, 10), hora: t(e?.hora, 5), notas: t(e?.notas, 300), consiente: e?.consiente === true,
  };
}

export async function atender(req: Request, env: Entorno, llamar: Llamar = fetch): Promise<Response> {
  const origen = req.headers.get("origin");
  const h = cabeceras(origen, env);
  const responder = (estado: number, datos: unknown) => new Response(JSON.stringify(datos), { status: estado, headers: h });

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
  if (req.method !== "POST") return responder(405, { error: "Solo POST" });
  if (!origen || !env.origenes.includes(origen)) return responder(403, { error: "Origen no permitido" });
  if (!env.turnstile || !env.url || !env.clave) return responder(500, { error: GENERAL, falta: "configuración" });

  let entrada: any;
  try { entrada = await req.json(); } catch { return responder(400, { error: "El pedido no es JSON" }); }

  const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? null;
  if (!(await fichaValida(entrada?.ficha, env.turnstile, ip, llamar))) {
    console.warn("reservar: control de robots no superado");
    return responder(400, { error: "No pudimos comprobar que no sos un robot. Recargá la página y probá de nuevo.", robot: true });
  }

  const p = limpiar(entrada);
  const r = await llamar(env.url.replace(/\/$/, "") + "/rest/v1/rpc/reservar_web", {
    method: "POST",
    headers: {
      apikey: env.clave,
      ...(env.clave.startsWith("eyJ") ? { Authorization: "Bearer " + env.clave } : {}),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p }),
  });
  const texto = await r.text();
  let j: any = null;
  try { j = JSON.parse(texto); } catch { /* nada */ }
  if (!r.ok) {
    // P0001 = "raise exception" de reservar_web: mensajes pensados para la clienta.
    const propio = j?.code === "P0001" && typeof j?.message === "string";
    console.log("reservar:", p.fecha, p.hora, 1 + p.acompanantes.length, "personas →", propio ? j.message : "error " + r.status + " " + texto);
    return responder(propio ? 409 : 500, { error: propio ? j.message : GENERAL });
  }
  console.log("reservar:", p.fecha, p.hora, 1 + p.acompanantes.length, "personas → guardada");
  return responder(200, { reserva: j });
}

// En Supabase (Deno): lee la configuración y atiende cada pedido.
const deno = (globalThis as any).Deno;
if (deno?.serve) {
  const secretas = JSON.parse(deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
  const extra = (deno.env.get("ORIGENES_EXTRA") ?? "").split(",").map((x: string) => x.trim()).filter(Boolean);
  const env: Entorno = {
    turnstile: deno.env.get("TURNSTILE_SECRET") ?? "",
    url: deno.env.get("SUPABASE_URL") ?? "",
    clave: secretas.default ?? deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    origenes: [...ORIGENES, ...extra],
  };
  deno.serve((req: Request) => atender(req, env));
}
