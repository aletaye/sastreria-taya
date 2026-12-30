/* Sastrería Taya — pantalla "Agenda" (20/12/2026, pedida por Ale).
   Las pruebas de cualquier día, igual que "Pruebas" en "Hoy": cada turno con sus lugares (Configuración, 013), quién viene
   y cuántos lugares quedan libres. Las pruebas son las mismas de la base: las reservas de Cal.com (llegan solas por el
   webhook, supabase/004) y las anotadas en el local. Los turnos salen de comun.js (los mismos que usa "Hoy").
   En cada lugar libre (de hoy en adelante) se puede "Anotar", con la misma hoja que "Hoy" (comun.js, anotar_prueba).
   "Vino" / "Eligió prenda" se marcan en "Hoy". Lo anotado queda en la base, no en Cal.com.
   El día elegido queda en la dirección (agenda.html#dia-2026-12-23): al recargar se ve el mismo día. */
window.TayaDatos.listo.then(function () {
  "use strict";
  const T = window.Taya;
  const D = window.TayaDatos;
  const $ = (id) => document.getElementById(id);
  const { ahora, DIA, datos, fecha, clienta, nombreCompleto, avisoCumple, avisoDebe, marcaDemo, fueraDelLocal, LUGARES_POR_TURNO } = D;
  const esc = T.esc;

  // La base manda las pruebas desde hace 60 días (base.js): antes de eso no hay datos para mostrar.
  const HOY_REAL = T.iso(ahora);
  const DESDE = T.iso(T.sumarDias(fecha(HOY_REAL), -60));
  const campo = $("agenda-fecha");
  campo.min = DESDE;

  const desdeDireccion = () => {
    const m = /^#dia-(\d{4}-\d{2}-\d{2})$/.exec(location.hash);
    return m && m[1] >= DESDE && !isNaN(fecha(m[1])) ? m[1] : null;
  };
  // Al abrir: el día de la dirección o, si no, el mismo que muestra "Hoy" (hoy, o el próximo día abierto).
  let elegido = desdeDireccion() || T.iso(DIA);

  // Días abiertos hacia atrás o adelante (las flechas saltan domingos y feriados).
  function otroDiaAbierto(iso, paso) {
    let d = T.sumarDias(fecha(iso), paso);
    for (let i = 0; i < 14 && !T.estaAbierto(d); i++) d = T.sumarDias(d, paso);
    return T.iso(d);
  }

  function lugarHtml(t, i) {
    const c = clienta(t.clienta);
    if (!c) return "";
    const alq = datos.alquileres.find((a) => a.prueba === t.id);
    const marcas = [
      i >= LUGARES_POR_TURNO ? '<span class="marca">Extra</span>' : "",
      t.origen === "local" ? '<span class="marca">Anotada en el local</span>' : "",
      t.demo || c.demo ? '<span class="marca marca--demo">Demo</span>' : "",
      t.origen === "web" ? '<span class="marca">Reserva web</span>' : "",
    ].join("");
    const cumple = avisoCumple(c, t.fecha);
    let estado = "";
    if (alq) estado = "Alquiló · " + (alq.items.length === 1 ? "1 prenda" : alq.items.length + " prendas")
      + (alq.estado === "retirado" ? " · ya retiró" : alq.estado === "devuelto" ? " · ya devolvió" : alq.estado === "listo"
        ? (fueraDelLocal(alq).length ? " · en Retiros, falta que vuelva una prenda" : " · pronto en Retiros") : alq.estado === "cancelado" ? " · cancelado" : " · en la trastienda (ajustes)");
    else if (t.estado === "vino") estado = "Vino";
    else if (t.estado === "no_vino") estado = "No vino";
    return `<li class="lugar lugar--agenda" data-prueba="${t.id}">
      <div class="lugar__datos">
        <strong>${esc(t.acompanante || nombreCompleto(c))}</strong>
        ${D.vinoCon(t) ? `<span class="lugar__nota">${t.estado === "vino" ? "Vino" : "Viene"} con ${esc(D.vinoCon(t))}</span>` : ""}
        <span class="tel">${esc(T.celularLocal(c.celular))}</span>
        ${avisoDebe(c)}
        ${t.notas ? `<span class="lugar__nota">${esc(t.notas)}</span>` : ""}
        ${marcas ? `<span class="lugar__marcas">${marcas}</span>` : ""}
        ${cumple ? `<span class="cumple-aviso">${esc(cumple)} · ofrecé una atención</span>` : ""}
      </div>
      ${estado ? `<p class="lugar__hecho${t.estado === "no_vino" && !alq ? " lugar__hecho--no" : ""}">${esc(estado)}</p>` : ""}
    </li>`;
  }

  function pintar() {
    const iso = elegido;
    const dia = fecha(iso);
    const titulo = T.diaLargo.format(dia).replace(",", "");
    $("agenda-titulo").textContent = titulo.charAt(0).toUpperCase() + titulo.slice(1) + (iso === HOY_REAL ? " · hoy" : "");
    campo.value = iso;
    $("agenda-antes").disabled = otroDiaAbierto(iso, -1) < DESDE;
    $("agenda-ir-hoy").hidden = iso === T.iso(DIA);
    $("agenda-en-hoy").hidden = iso !== T.iso(DIA);

    const pruebas = D.pruebasDelDia(iso);
    const abierto = T.estaAbierto(dia);
    // Un día cerrado: no hay turnos, salvo que alguien haya anotado una prueba igual (se muestra, para no perderla).
    $("agenda-cerrado").hidden = abierto;
    $("agenda-cerrado").textContent = abierto ? "" : "Ese día el local está cerrado: no se toman pruebas."
      + (pruebas.length ? " Igual hay " + (pruebas.length === 1 ? "1 prueba anotada" : pruebas.length + " pruebas anotadas") + ":" : "");
    const turnos = abierto ? D.turnosDelDia(iso) : D.turnosDelDia(iso).filter((tu) => pruebas.some((t) => t.hora === tu.hora));

    const pasado = iso < HOY_REAL;
    const esHoy = iso === HOY_REAL;
    const minutosAhora = ahora.getHours() * 60 + ahora.getMinutes();
    let libres = 0;
    $("agenda-turnos").innerHTML = turnos.map((tu) => {
      const gente = pruebas.filter((t) => t.hora === tu.hora);
      const vacios = tu.bloqueado !== null ? 0 : Math.max(0, LUGARES_POR_TURNO - gente.length);
      const yaPaso = pasado || (esHoy && tu.fin <= minutosAhora);
      if (!yaPaso) libres += vacios;
      const clase = yaPaso ? " turno--pasado" : esHoy && tu.inicio <= minutosAhora ? " turno--ahora" : "";
      // Lugar libre: se puede anotar (igual que en "Hoy") si el turno todavía no pasó; si pasó, "Sin reserva".
      const textoLibre = vacios === LUGARES_POR_TURNO ? "Turno libre" : vacios === 1 ? "1 lugar libre" : vacios + " lugares libres";
      const libre = tu.bloqueado !== null && abierto ? `<li class="lugar lugar--libre lugar--bloqueado"><span>${esc(D.textoBloqueo(tu.bloqueado))}</span></li>`
        : !vacios || !abierto ? ""
        : yaPaso ? '<li class="lugar lugar--libre lugar--libre-agenda"><span>Sin reserva</span></li>'
        : `<li class="lugar lugar--libre"><button type="button" data-anotar="${tu.hora}">${textoLibre} · <span>Anotar</span></button></li>`;
      return `<li class="turno${clase}">
        <span class="turno__hora">${tu.hora}${clase.includes("ahora") ? ' <span class="turno__ahora">ahora</span>' : ""}</span>
        <ul class="turno__lugares" role="list">${gente.map(lugarHtml).join("")}${libre}</ul>
      </li>`;
    }).join("");

    const n = pruebas.length;
    $("agenda-resumen").textContent = (n === 0 ? "Sin pruebas" : n === 1 ? "1 prueba" : n + " pruebas")
      + (abierto && !pasado ? " · " + (libres === 1 ? "1 lugar libre" : libres + " lugares libres") : "");
  }

  function ir(iso, conFoco) {
    if (!iso || iso < DESDE || isNaN(fecha(iso))) { campo.value = elegido; return; }
    elegido = iso;
    history.replaceState(null, "", "#dia-" + iso);
    pintar();
    if (conFoco) $("agenda-titulo").focus();
  }
  $("agenda-turnos").addEventListener("click", (e) => {
    const b = e.target.closest("[data-anotar]");
    if (!b) return;
    const dia = elegido;
    D.abrirAnotar(dia, b.dataset.anotar, (id) => {
      if (elegido !== dia) return;
      const nuevo = $("agenda-turnos").querySelector(`[data-prueba="${id}"]`);
      if (nuevo) { nuevo.scrollIntoView({ block: "center" }); nuevo.classList.add("lugar--nuevo"); }
    });
  });
  $("agenda-antes").addEventListener("click", () => ir(otroDiaAbierto(elegido, -1)));
  $("agenda-despues").addEventListener("click", () => ir(otroDiaAbierto(elegido, 1)));
  $("agenda-hoy").addEventListener("click", () => ir(T.iso(DIA), true));
  campo.addEventListener("change", () => { if (campo.value) ir(campo.value); });
  window.addEventListener("hashchange", () => { const d = desdeDireccion(); if (d && d !== elegido) { elegido = d; pintar(); } });

  // Al volver a la pestaña (o cada 2 minutos) comun.js lee de nuevo la base y llama a esto: entran las reservas nuevas de Cal.com.
  D.pantalla.pintar = pintar;
  pintar();
});
