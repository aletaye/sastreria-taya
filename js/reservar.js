/* Sastrería Taya — página "Reservá tu prueba" (28/12/2026, etapa 2 de la reserva propia).
   Pasos: cuántas personas → día → horario → datos → "tu reserva se está procesando".
   · Los horarios los pide a la base con disponibilidad(personas) (supabase/014), con la clave publicable (pública a
     propósito: esa función es lo único que puede usar sin sesión y devuelve solo horas, nunca nombres).
   · La reserva va a la Edge Function "reservar" con la ficha de Cloudflare Turnstile (control de robots).
   · Las reglas (3 semanas, día anterior, hasta 4 personas, aviso de la prenda a más de 15 días) vienen de la base:
     se cambian en el back-office → Configuración. */
(function () {
  "use strict";

  const URL_SUPABASE = "https://conbiihwunqawrwuwunw.supabase.co";
  const CLAVE_PUBLICABLE = "sb_publishable_wP2HzcaD2BSsm2zxL-iaqw_BK7pFBAV";
  const FUNCION = URL_SUPABASE + "/functions/v1/reservar";
  // Clave del sitio de Turnstile (pública). La de abajo es la de PRUEBA de Cloudflare: siempre deja pasar.
  // Cuando esté la cuenta de Cloudflare del local, se cambia por la real (y TURNSTILE_SECRET en Supabase).
  const TURNSTILE_SITIO = "1x00000000000000000000AA";
  const WHATSAPP = ""; // número del local cuando exista (como en propuesta-3.js), por ejemplo "59899123456"

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fecha = (iso) => new Date(iso + "T00:00:00");
  const fmtDia = new Intl.DateTimeFormat("es-UY", { weekday: "short", day: "numeric" });
  const fmtMes = new Intl.DateTimeFormat("es-UY", { month: "long" });
  const fmtLargo = new Intl.DateTimeFormat("es-UY", { weekday: "long", day: "numeric", month: "long" });
  const largo = (iso) => { const t = fmtLargo.format(fecha(iso)).replace(",", ""); return t.charAt(0).toUpperCase() + t.slice(1); };
  const aMin = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const aHora = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");

  const elegido = { personas: 0, fecha: null, hora: null };
  // Prendas elegidas en la portada (propuesta-1.html): vienen en el enlace y quedan escritas en la nota, que se puede editar.
  const prendas = (new URLSearchParams(location.search).get("prendas") || "").trim();
  if (prendas) $("r-notas").value = ("Quiere probarse: " + prendas).slice(0, 300);
  let datos = null;       // la última respuesta de disponibilidad (para elegido.personas)
  let ficha = null;       // la ficha de Turnstile (se usa una sola vez)
  let robot = null;       // el widget de Turnstile
  let enviando = false;

  function problema(texto) {
    $("r-problema").hidden = !texto;
    $("r-problema").textContent = texto || "";
  }
  function mostrar(id, si) { $(id).hidden = !si; }
  function irA(id) {
    const t = $(id).querySelector("h2");
    $(id).scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    t.focus({ preventScroll: true });
  }
  const enlaceEscribinos = (texto) => WHATSAPP
    ? `<a href="https://wa.me/${WHATSAPP}?text=${encodeURIComponent("Hola, quiero reservar una prueba para más de 4 personas.")}" target="_blank" rel="noopener">${texto}</a>`
    : `<a href="propuesta-1.html#visitanos">${texto}</a>`;

  // ── La base ──
  async function pedirDisponibilidad(personas) {
    const r = await fetch(URL_SUPABASE + "/rest/v1/rpc/disponibilidad", {
      method: "POST",
      headers: { apikey: CLAVE_PUBLICABLE, "Content-Type": "application/json" },
      body: JSON.stringify({ p_personas: personas }),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error((j && j.message) || "No pudimos ver los horarios.");
    return j;
  }

  // ══════════════ Paso 1: cuántas personas ══════════════
  function pintarPersonas(max) {
    $("r-personas").innerHTML = Array.from({ length: max }, (_, i) => i + 1).map((n) =>
      `<button type="button" class="opcion" data-personas="${n}" aria-pressed="${elegido.personas === n}">
        <span class="opcion__grande">${n === 1 ? "Solo yo" : n}</span>${n > 1 ? `<span class="opcion__chica">${n === 2 ? "vos y 1 más" : "vos y " + (n - 1) + " más"}</span>` : ""}
      </button>`).join("");
    $("r-mas").innerHTML = `¿Son más de ${max}? ${enlaceEscribinos("Escribinos")} y lo organizamos.`;
  }
  $("r-personas").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-personas]");
    if (!b) return;
    elegido.personas = Number(b.dataset.personas);
    elegido.fecha = elegido.hora = null;
    for (const x of $("r-personas").querySelectorAll("[data-personas]")) x.setAttribute("aria-pressed", String(x === b));
    mostrar("paso-hora", false);
    mostrar("paso-datos", false);
    await cargarDias(true);
  });

  // ══════════════ Paso 2: el día ══════════════
  async function cargarDias(conFoco) {
    mostrar("paso-dia", true);
    $("r-dias").innerHTML = "";
    $("r-dias-cargando").textContent = "Buscando los días con lugar…";
    if (conFoco) irA("paso-dia");
    try {
      datos = await pedirDisponibilidad(elegido.personas);
      problema("");
    } catch (err) {
      $("r-dias-cargando").textContent = "";
      problema(err.message === "Failed to fetch" ? "No pudimos conectarnos. Revisá internet y probá de nuevo." : err.message);
      return;
    }
    $("r-dias-cargando").textContent = "";
    pintarDias();
  }
  function pintarDias() {
    const conLugar = datos.dias.filter((d) => d.horas.length);
    if (!conLugar.length) {
      $("r-dias").innerHTML = `<p class="paso__ayuda">No quedan horarios para ${elegido.personas === 1 ? "una persona" : elegido.personas + " personas"} en las próximas semanas. ${enlaceEscribinos("Escribinos")} y vemos cómo hacemos.</p>`;
      return;
    }
    // Agrupados por mes, para que se lea "enero" una sola vez.
    // Un día se puede tocar solo si entra todo el grupo (lo calcula la base con elegido.personas). No se dice cuántos
    // horarios quedan ni si está cerrado o completo, para que no se pueda estimar la concurrencia (Ale, 31/12/2026).
    const paraQuien = elegido.personas === 1 ? "para vos" : `para ${elegido.personas} personas juntas`;
    let mes = "";
    $("r-dias").innerHTML = `<p class="paso__ayuda dias__ayuda">Podés elegir los días con lugar ${paraQuien}. Los de línea punteada no están disponibles.</p>` + datos.dias.map((d) => {
      const m = fmtMes.format(fecha(d.fecha));
      const titulo = m !== mes ? `<p class="dias__mes">${m.charAt(0).toUpperCase() + m.slice(1)}</p>` : "";
      mes = m;
      const sin = !d.horas.length;
      return `${titulo}<button type="button" class="dia${sin ? " dia--sin" : ""}" data-fecha="${d.fecha}" aria-pressed="${elegido.fecha === d.fecha}"${sin ? " disabled" : ""}
        aria-label="${esc(largo(d.fecha))}${sin ? ": no disponible" : ""}">
        <span class="dia__fecha">${esc(fmtDia.format(fecha(d.fecha)).replace(".", ""))}</span>
      </button>`;
    }).join("");
  }
  $("r-dias").addEventListener("click", (e) => {
    const b = e.target.closest("[data-fecha]");
    if (!b || b.disabled) return;
    elegido.fecha = b.dataset.fecha;
    elegido.hora = null;
    for (const x of $("r-dias").querySelectorAll("[data-fecha]")) x.setAttribute("aria-pressed", String(x === b));
    mostrar("paso-datos", false);
    pintarHoras();
    mostrar("paso-hora", true);
    irA("paso-hora");
  });

  // ══════════════ Paso 3: el horario ══════════════
  const turnos = () => Math.ceil(elegido.personas / datos.reglas.probadores);
  const hasta = (hora) => aHora(aMin(hora) + datos.reglas.duracion * turnos());
  function pintarHoras() {
    const dia = datos.dias.find((d) => d.fecha === elegido.fecha);
    const grupos = [["Mañana", dia.horas.filter((h) => h < "13:00")], ["Tarde", dia.horas.filter((h) => h >= "13:00")]].filter((g) => g[1].length);
    const varios = turnos() > 1;
    $("r-horas").innerHTML = `<p class="paso__ayuda">${esc(largo(elegido.fecha))}.${varios ? " Son turnos seguidos: el horario es de llegada y salida." : ""}</p>`
      + grupos.map(([nombre, horas]) => `<p class="horas__grupo">${nombre}</p><div class="horas${varios ? " horas--largas" : ""}" role="group" aria-label="${nombre}">
        ${horas.map((h) => `<button type="button" class="hora" data-hora="${h}" aria-pressed="${elegido.hora === h}">${varios ? h + " a " + hasta(h) : h}</button>`).join("")}
      </div>`).join("");
  }
  $("r-horas").addEventListener("click", (e) => {
    const b = e.target.closest("[data-hora]");
    if (!b) return;
    elegido.hora = b.dataset.hora;
    for (const x of $("r-horas").querySelectorAll("[data-hora]")) x.setAttribute("aria-pressed", String(x === b));
    prepararDatos();
    mostrar("paso-datos", true);
    irA("paso-datos");
  });

  // ══════════════ Paso 4: los datos ══════════════
  function prepararDatos() {
    const n = elegido.personas - 1;
    mostrar("r-acompanan", n > 0);
    const caja = $("r-acompanan-campos");
    const antes = [...caja.querySelectorAll("input")].map((x) => x.value);
    caja.innerHTML = Array.from({ length: n }, (_, i) => `<div class="campo">
        <label for="r-acomp-${i}">Persona ${i + 2}</label>
        <input id="r-acomp-${i}" type="text" maxlength="60" autocomplete="off" value="${esc(antes[i] || "")}" required>
      </div>`).join("");
    // Aviso de la prenda: solo si la prueba es dentro de más días que los de "Configuración" (15).
    const dias = Math.round((fecha(elegido.fecha) - fecha(datos.hoy)) / 86400000);
    mostrar("r-aviso-prenda", dias > datos.reglas.aviso_dias);
    const varios = turnos() > 1;
    $("r-resumen").innerHTML = `<strong>${esc(largo(elegido.fecha))}</strong>, ${varios ? "de " + elegido.hora + " a " + hasta(elegido.hora) : "a las " + elegido.hora}`
      + ` · ${elegido.personas === 1 ? "1 persona" : elegido.personas + " personas"} <button type="button" class="cambiar" id="r-cambiar">Cambiar</button>`;
    $("r-error").textContent = "";
    ponerRobot();
  }
  document.addEventListener("click", (e) => { if (e.target.id === "r-cambiar") irA("paso-hora"); });

  // Turnstile: el widget se dibuja una vez y se reinicia después de cada intento (cada ficha sirve una sola vez).
  function ponerRobot() {
    if (robot !== null || !window.turnstile) return;
    robot = window.turnstile.render("#r-robot", {
      sitekey: TURNSTILE_SITIO, language: "es", appearance: "interaction-only",
      callback: (f) => { ficha = f; },
      "expired-callback": () => { ficha = null; },
      "error-callback": () => { ficha = null; },
    });
  }
  function reiniciarRobot() {
    ficha = null;
    if (robot !== null && window.turnstile) window.turnstile.reset(robot);
  }
  const normalCelular = (t) => {
    let n = String(t).replace(/\D/g, "");
    if (n.startsWith("00598")) n = n.slice(5); else if (n.startsWith("598") && (n.length === 11 || n.length === 12)) n = n.slice(3);
    if (/^9\d{7}$/.test(n)) n = "0" + n;
    return /^09\d{7}$/.test(n) ? n : null;
  };

  // Errores de un campo (29/12/2026, Ale): el mensaje va debajo del campo que falta, con el borde en rojo, para que se
  // vea aunque el teclado del celular tape el pie del formulario. Se borra apenas se corrige ese campo.
  function errorEnCampo(id, texto) {
    const campo = $(id);
    const caja = campo.closest(".campo, .casilla");
    let p = $(id + "-error");
    if (!p) {
      p = document.createElement("p");
      p.className = "campo__error";
      p.id = id + "-error";
      if (caja.classList.contains("casilla")) caja.after(p); else campo.after(p);
    }
    p.textContent = texto;
    campo.setAttribute("aria-invalid", "true");
    campo.setAttribute("aria-describedby", [campo.getAttribute("aria-describedby"), p.id].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(" "));
    caja.classList.add("con-error");
    campo.focus({ preventScroll: true });
    caja.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  function sacarError(campo) {
    if (campo.getAttribute("aria-invalid") !== "true") return;
    campo.removeAttribute("aria-invalid");
    const p = $(campo.id + "-error");
    if (p) p.remove();
    const resto = (campo.getAttribute("aria-describedby") || "").split(" ").filter((v) => v && v !== campo.id + "-error").join(" ");
    if (resto) campo.setAttribute("aria-describedby", resto); else campo.removeAttribute("aria-describedby");
    campo.closest(".campo, .casilla")?.classList.remove("con-error");
  }
  $("r-form").addEventListener("input", (e) => sacarError(e.target));
  $("r-form").addEventListener("change", (e) => sacarError(e.target));

  $("r-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (enviando) return;
    // Lo que no es de un campo (robots, conexión, la base) sigue abajo, junto al botón, y se lleva a la vista.
    const err = (texto, foco) => {
      if (foco) return errorEnCampo(foco, texto);
      $("r-error").textContent = texto;
      $("r-error").scrollIntoView({ block: "center", behavior: "smooth" });
    };
    $("r-error").textContent = "";
    const nombre = $("r-nombre").value.trim();
    const apellido = $("r-apellido").value.trim();
    const celular = normalCelular($("r-celular").value);
    if (!nombre) return err("Escribí tu nombre.", "r-nombre");
    if (!apellido) return err("Escribí tu apellido.", "r-apellido");
    if (!celular) return err("Revisá el celular: tiene que ser como 099 123 456.", "r-celular");
    const acompanantes = [...$("r-acompanan-campos").querySelectorAll("input")].map((x) => x.value.trim());
    const vacio = acompanantes.findIndex((x) => !x);
    if (vacio >= 0) return err("Escribí el nombre de la persona " + (vacio + 2) + ".", "r-acomp-" + vacio);
    if (!$("r-consiente").checked) return err("Para reservar, marcá que aceptás el uso de tus datos.", "r-consiente");
    if (!ficha) {
      ponerRobot(); // por si el control de robots terminó de cargar después de llegar a este paso
      if (!window.turnstile) return err("No cargó el control de robots. Recargá la página y probá de nuevo.");
      return err("Esperá un segundo: estamos comprobando que no sos un robot, y tocá Reservar de nuevo.");
    }
    enviando = true;
    $("r-reservar").disabled = true;
    $("r-reservar").textContent = "Reservando…";
    $("r-error").textContent = "";
    try {
      const r = await fetch(FUNCION, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: CLAVE_PUBLICABLE },
        body: JSON.stringify({ ficha, nombre, apellido, celular, acompanantes, fecha: elegido.fecha, hora: elegido.hora,
          notas: $("r-notas").value.trim(), consiente: true }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        err(j.error || "No pudimos guardar la reserva. Probá de nuevo en un momento.");
        // Si el horario se ocupó mientras tanto, se vuelven a pedir los horarios (sin perder lo escrito).
        if (r.status === 409 && /ocupar|pasó|cerrado|no se puede reservar/.test(j.error || "")) {
          datos = await pedirDisponibilidad(elegido.personas).catch(() => datos);
          pintarDias();
          const dia = datos.dias.find((d) => d.fecha === elegido.fecha);
          if (dia && dia.horas.length) { elegido.hora = null; pintarHoras(); mostrar("paso-datos", false); irA("paso-hora"); problema(j.error); }
          else { elegido.fecha = elegido.hora = null; mostrar("paso-hora", false); mostrar("paso-datos", false); irA("paso-dia"); problema(j.error + " Ese día ya no tiene lugar."); }
        }
        return;
      }
      listo(nombre);
    } catch (x) {
      err("No pudimos conectarnos. Revisá internet y probá de nuevo.");
    } finally {
      enviando = false;
      $("r-reservar").disabled = false;
      $("r-reservar").textContent = "Reservar";
      reiniciarRobot();
    }
  });

  // ══════════════ Listo ══════════════
  function listo(nombre) {
    const varios = turnos() > 1;
    $("r-listo-que").innerHTML = `${esc(nombre)}, tu prueba es el <strong>${esc(largo(elegido.fecha).toLowerCase())}</strong>, `
      + (varios ? `de ${elegido.hora} a ${hasta(elegido.hora)}` : `a las ${elegido.hora}`)
      + (elegido.personas > 1 ? `, para ${elegido.personas} personas` : "") + ", en Rivera 340, Santa Lucía.";
    for (const id of ["paso-personas", "paso-dia", "paso-hora", "paso-datos"]) mostrar(id, false);
    document.querySelector(".reserva__intro").hidden = true;
    problema("");
    mostrar("paso-listo", true);
    irA("paso-listo");
  }

  // ── Al abrir: el máximo de personas sale de la base (Configuración); si no responde, 4 ──
  pintarPersonas(4);
  pedirDisponibilidad(1).then((d) => { datos = d; if (d.reglas.personas_max !== 4) pintarPersonas(d.reglas.personas_max); }).catch(() => {});
})();
