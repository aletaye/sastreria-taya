// Sastrería Taya — Edge Function "cal-webhook" (10/12/2026)
// Recibe los avisos (webhooks) de Cal.com del evento "Prueba de vestuario" y los guarda en la tabla "pruebas".
//
//   Cal.com ──(aviso firmado)──▶ esta función ──(clave secreta del servidor)──▶ public.cal_reserva()  [004_cal_webhook.sql]
//
// · Verifica la firma: Cal.com manda X-Cal-Signature-256 = HMAC-SHA256 del cuerpo, en hexadecimal, con el secreto
//   que se escribe al crear el webhook. El secreto va en los secretos de Supabase (CAL_WEBHOOK_SECRET), nunca acá.
// · Avisos: BOOKING_CREATED, BOOKING_RESCHEDULED y BOOKING_CANCELLED. Los demás se ignoran (respuesta 200).
// · Solo el evento "Prueba de vestuario" (CAL_EVENTO, por defecto "pruebadevestuario").
// · Sin dependencias externas: solo fetch y crypto, que vienen con Deno.
// · No guarda en los registros (logs) nombres ni celulares: solo el tipo de aviso, la reserva y el resultado.
//
// Se publica desde el panel de Supabase (Edge Functions → Deploy a new function → Via Editor) con
// "Verify JWT" APAGADO, porque Cal.com no manda la sesión de Supabase: lo que protege la función es la firma.
// Pasos en docs/guia-supabase.md.

type Entorno = { secreto: string; url: string; clave: string; evento: string };
type Llamar = (url: string, init: RequestInit) => Promise<Response>;

const AVISOS = ["BOOKING_CREATED", "BOOKING_RESCHEDULED", "BOOKING_CANCELLED"];

// ── Firma ──
async function hmacHex(secreto: string, cuerpo: string): Promise<string> {
  const clave = await crypto.subtle.importKey("raw", new TextEncoder().encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const firma = await crypto.subtle.sign("HMAC", clave, new TextEncoder().encode(cuerpo));
  return [...new Uint8Array(firma)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
// Compara sin cortar en la primera diferencia (no da pistas por el tiempo de respuesta).
function iguales(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}
export async function firmaValida(cuerpo: string, firma: string | null, secreto: string): Promise<boolean> {
  if (!firma || !secreto) return false;
  return iguales(await hmacHex(secreto, cuerpo), firma.trim().toLowerCase());
}

// ── Del aviso de Cal.com a los datos de cada persona ──
// Las respuestas del formulario llegan como { label, value } (o, en algunas versiones, el valor directo).
const valor = (r: unknown): unknown => (r && typeof r === "object" && "value" in (r as Record<string, unknown>) ? (r as { value: unknown }).value : r);
const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

export function personas(aviso: any): Record<string, string | null>[] {
  const p = aviso?.payload ?? {};
  const r = p.responses ?? {};
  const asistentes: any[] = Array.isArray(p.attendees) && p.attendees.length ? p.attendees : [{}];
  const una = asistentes.length === 1;
  const nombreResp = valor(r.name);
  return asistentes.map((a) => ({
    evento: aviso.triggerEvent ?? null,
    uid: texto(p.uid),
    uid_anterior: texto(p.rescheduleUid),
    // Con 2 lugares por turno, cada aviso trae una sola persona y su lugar. Si vinieran varias, se identifica a cada una por su celular o correo.
    asiento: una ? texto(p.attendeeSeatId) : null,
    inicio: texto(p.startTime),
    nombre: texto(a.name) ?? (una ? texto(typeof nombreResp === "object" && nombreResp ? `${(nombreResp as any).firstName ?? ""} ${(nombreResp as any).lastName ?? ""}` : nombreResp) : null),
    correo: texto(a.email) ?? (una ? texto(valor(r.email)) : null),
    celular: texto(a.phoneNumber) ?? (una ? texto(valor(r.attendeePhoneNumber)) ?? texto(p.smsReminderNumber) : null),
    notas: una ? texto(p.additionalNotes) ?? texto(valor(r.notes)) : null,
    enviado_en: texto(aviso.createdAt),
  }));
}

// ¿Es del evento "Prueba de vestuario"? (por el nombre corto del evento en Cal.com, o por el título)
export function esDelEvento(aviso: any, evento: string): boolean {
  const p = aviso?.payload ?? {};
  const corto = String(p.type ?? p.eventTypeSlug ?? "").toLowerCase();
  const titulo = String(p.eventTitle ?? p.title ?? "").toLowerCase();
  return corto === evento.toLowerCase() || titulo.startsWith("prueba de vestuario");
}

// ── La función ──
const responder = (estado: number, datos: unknown) =>
  new Response(JSON.stringify(datos), { status: estado, headers: { "Content-Type": "application/json" } });

export async function atender(req: Request, env: Entorno, llamar: Llamar = fetch): Promise<Response> {
  if (req.method !== "POST") return responder(405, { error: "Solo POST" });
  if (!env.secreto || !env.url || !env.clave) return responder(500, { error: "Falta configurar la función (secreto o clave)" });

  const cuerpo = await req.text();
  if (!(await firmaValida(cuerpo, req.headers.get("x-cal-signature-256"), env.secreto))) {
    console.warn("cal-webhook: firma inválida");
    return responder(401, { error: "Firma inválida" });
  }
  let aviso: any;
  try { aviso = JSON.parse(cuerpo); } catch { return responder(400, { error: "El cuerpo no es JSON" }); }

  const tipo = aviso?.triggerEvent;
  if (tipo === "PING") return responder(200, { resultado: "pong" });
  if (!AVISOS.includes(tipo)) return responder(200, { resultado: "ignorado: " + tipo });
  if (!esDelEvento(aviso, env.evento)) return responder(200, { resultado: "ignorado: otro evento" });

  const resultados: string[] = [];
  for (const datos of personas(aviso)) {
    const r = await llamar(env.url.replace(/\/$/, "") + "/rest/v1/rpc/cal_reserva", {
      method: "POST",
      headers: {
        apikey: env.clave,
        // Las claves secretas nuevas (sb_secret_…) van solo en apikey; la service_role vieja es un JWT y va también acá.
        ...(env.clave.startsWith("eyJ") ? { Authorization: "Bearer " + env.clave } : {}),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p: datos }),
    });
    const respuesta = await r.text();
    if (!r.ok) {
      console.error("cal-webhook:", tipo, datos.uid, "error", r.status, respuesta);
      return responder(500, { error: "No se pudo guardar la reserva", detalle: respuesta });
    }
    resultados.push(JSON.parse(respuesta));
  }
  console.log("cal-webhook:", tipo, aviso?.payload?.uid, resultados.join(", "));
  return responder(200, { resultado: resultados });
}

// En Supabase (Deno): lee la configuración y atiende cada aviso.
const deno = (globalThis as any).Deno;
if (deno?.serve) {
  const secretas = JSON.parse(deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
  const env: Entorno = {
    secreto: deno.env.get("CAL_WEBHOOK_SECRET") ?? "",
    url: deno.env.get("SUPABASE_URL") ?? "",
    clave: secretas.default ?? deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    evento: deno.env.get("CAL_EVENTO") ?? "pruebadevestuario",
  };
  deno.serve((req: Request) => atender(req, env));
}
