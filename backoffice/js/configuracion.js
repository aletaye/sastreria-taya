/* Sastrería Taya — pantalla "Configuración" (28/12/2026, etapa 1 de la reserva propia; supabase/013).
   · Horario de atención por día de la semana (cada día con 0 a 3 franjas; sin franjas = cerrado), probadores,
     duración del turno y reglas de la reserva por web: se guardan juntos con "Guardar cambios"
     (guardar_configuracion). Mientras hay cambios sin guardar, la recarga automática no pisa el formulario.
   · Días cerrados y horarios bloqueados: se agregan y se quitan al momento (agregar_dia_cerrado, quitar_dia_cerrado,
     agregar_bloqueo, quitar_bloqueo). Si ese día o ese horario ya tiene pruebas anotadas, se avisa: no se borran.
   · Solo administración puede cambiar (lo exige la base); el resto del equipo lo ve con todo deshabilitado. */
window.TayaDatos.listo.then(function () {
  "use strict";
  const T = window.Taya;
  const D = window.TayaDatos;
  const B = D.base;
  const $ = (id) => document.getElementById(id);
  const esc = T.esc;
  const { datos, accion, fecha } = D;

  const HOY = T.iso(D.ahora);
  // Lunes primero, domingo al final (las claves son las de getDay(): 0 = domingo).
  const DIAS = [[1, "Lunes"], [2, "Martes"], [3, "Miércoles"], [4, "Jueves"], [5, "Viernes"], [6, "Sábado"], [0, "Domingo"]];
  const MAX_FRANJAS = 3;
  const aMin = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const diaLindo = (iso) => { const t = T.diaLargo.format(fecha(iso)).replace(",", ""); return t.charAt(0).toUpperCase() + t.slice(1); };
  const puede = () => datos.esAdmin && datos.config.conTabla013;

  // El horario que se está editando (copia de datos.config.semana) y si hay cambios sin guardar.
  let semana = null;
  let sucio = false;

  // ══════════════ Horario, pruebas y reserva por web ══════════════
  function pintarSemana() {
    $("cf-semana").innerHTML = DIAS.map(([d, nombre]) => {
      const franjas = semana[d];
      const filas = franjas.map((f, i) => `<li class="franja">
          <label class="sr" for="cf-${d}-${i}-desde">${nombre}, horario ${i + 1}: desde</label>
          <input id="cf-${d}-${i}-desde" type="time" step="300" value="${esc(f.desde)}" data-dia="${d}" data-i="${i}" data-campo="desde">
          <span aria-hidden="true">a</span>
          <label class="sr" for="cf-${d}-${i}-hasta">${nombre}, horario ${i + 1}: hasta</label>
          <input id="cf-${d}-${i}-hasta" type="time" step="300" value="${esc(f.hasta)}" data-dia="${d}" data-i="${i}" data-campo="hasta">
          ${puede() ? "" : "<!--"}<button type="button" class="boton boton--texto franja__quitar" data-quitar-franja="${d}:${i}" aria-label="Quitar el horario ${i + 1} del ${nombre.toLowerCase()}">Quitar</button>${puede() ? "" : "-->"}
        </li>`).join("");
      return `<li class="config__dia${franjas.length ? "" : " config__dia--cerrado"}">
        <span class="config__nombre">${nombre}</span>
        <div class="config__franjas">
          ${franjas.length ? `<ul class="franjas" role="list">${filas}</ul>` : '<p class="config__cerrado">Cerrado</p>'}
          ${franjas.length < MAX_FRANJAS && puede() ? `<button type="button" class="boton boton--texto" data-agregar-franja="${d}" data-ic="mas">${franjas.length ? "Otro horario" : "Abrir este día"}</button>` : ""}
        </div>
      </li>`;
    }).join("");
  }

  function pintarFormulario() {
    const c = datos.config;
    semana = {};
    for (const [d] of DIAS) semana[d] = c.semana[d].map((f) => ({ ...f }));
    pintarSemana();
    $("cf-probadores").value = c.probadores;
    elegir("cf-duracion", c.duracion, (v) => v + " minutos");
    elegir("cf-dias-max", c.reservaDiasMax, (v) => v + " días adelante");
    elegir("cf-dias-min", c.reservaDiasMin, (v) => "Hasta " + v + " días antes");
    $("cf-personas").value = c.reservaPersonasMax;
    $("cf-aviso").value = c.reservaAvisoDias;
    marcarSucio(false);
    $("cf-error").textContent = "";
  }
  // Un valor de la base que no está en la lista (por ejemplo, cargado desde el SQL Editor) se agrega como opción.
  function elegir(id, valor, texto) {
    const sel = $(id);
    if (![...sel.options].some((o) => Number(o.value) === valor)) sel.add(new Option(texto(valor), valor));
    sel.value = String(valor);
  }

  function marcarSucio(si) {
    sucio = si;
    $("cf-sucio").textContent = si ? "Hay cambios sin guardar." : "";
    $("cf-guardar").disabled = !si || !puede();
    $("cf-guardar").textContent = si ? "Guardar cambios" : "Sin cambios para guardar";
    $("cf-guardar").parentElement.classList.toggle("config__guardar--sucio", si);
  }

  $("cf-form").addEventListener("input", (e) => {
    const t = e.target;
    if (t.dataset.dia) semana[t.dataset.dia][t.dataset.i][t.dataset.campo] = t.value;
    marcarSucio(true);
  });
  $("cf-form").addEventListener("change", () => marcarSucio(true));
  $("cf-semana").addEventListener("click", (e) => {
    const agregar = e.target.closest("[data-agregar-franja]");
    const quitar = e.target.closest("[data-quitar-franja]");
    if (!agregar && !quitar) return;
    if (agregar) {
      const d = agregar.dataset.agregarFranja;
      const ultima = semana[d][semana[d].length - 1];
      // Sugerencia: el primer día abierto (si es la primera franja) o una después de la última.
      const modelo = DIAS.map(([x]) => semana[x]).find((f) => f.length);
      semana[d].push(ultima ? { desde: ultima.hasta, hasta: ultima.hasta } : modelo ? { ...modelo[0] } : { desde: "10:00", hasta: "12:00" });
      pintarSemana();
      $(`cf-${d}-${semana[d].length - 1}-desde`).focus();
    } else {
      const [d, i] = quitar.dataset.quitarFranja.split(":");
      semana[d].splice(Number(i), 1);
      pintarSemana();
      (semana[d].length ? $(`cf-${d}-0-desde`) : $("cf-semana").querySelector(`[data-agregar-franja="${d}"]`)).focus();
    }
    marcarSucio(true);
  });

  // Revisa el horario antes de mandarlo (la base lo vuelve a revisar). Devuelve { horario } o { error, foco }.
  function revisarSemana() {
    const horario = {};
    for (const [d, nombre] of DIAS) {
      const franjas = semana[d].map((f, i) => ({ ...f, i })).sort((x, y) => (x.desde || "").localeCompare(y.desde || ""));
      for (let k = 0; k < franjas.length; k++) {
        const f = franjas[k];
        if (!/^\d{2}:\d{2}$/.test(f.desde) || !/^\d{2}:\d{2}$/.test(f.hasta))
          return { error: nombre + ": completá las dos horas de cada horario.", foco: `cf-${d}-${f.i}-desde` };
        if (aMin(f.desde) >= aMin(f.hasta))
          return { error: nombre + ": el horario de las " + f.desde + " tiene que terminar después de empezar.", foco: `cf-${d}-${f.i}-hasta` };
        if (k > 0 && aMin(f.desde) < aMin(franjas[k - 1].hasta))
          return { error: nombre + ": dos horarios se pisan (" + franjas[k - 1].desde + " a " + franjas[k - 1].hasta + " y " + f.desde + " a " + f.hasta + ").", foco: `cf-${d}-${f.i}-desde` };
      }
      horario[d] = franjas.map((f) => ({ desde: f.desde, hasta: f.hasta }));
    }
    if (!Object.values(horario).some((f) => f.length)) return { error: "Tiene que quedar al menos un día abierto.", foco: null };
    return { horario };
  }
  function revisarNumero(id, min, max, nombre) {
    const v = Number($(id).value);
    if (!Number.isInteger(v) || v < min || v > max) return { error: nombre + ": un número de " + min + " a " + max + ".", foco: id };
    return { v };
  }

  $("cf-form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!puede()) return;
    const error = (r) => { $("cf-error").textContent = r.error; if (r.foco) $(r.foco).focus(); };
    const s = revisarSemana();
    if (s.error) return error(s);
    const prob = revisarNumero("cf-probadores", 1, 10, "Probadores");
    if (prob.error) return error(prob);
    const pers = revisarNumero("cf-personas", 1, 8, "Personas por reserva");
    if (pers.error) return error(pers);
    const av = revisarNumero("cf-aviso", 0, 90, "Aviso de la prenda");
    if (av.error) return error(av);
    $("cf-error").textContent = "";
    const p = {
      horario_semana: s.horario, probadores: prob.v, duracion_prueba_min: Number($("cf-duracion").value),
      reserva_dias_max: Number($("cf-dias-max").value), reserva_dias_min: Number($("cf-dias-min").value),
      reserva_personas_max: pers.v, reserva_aviso_dias: av.v,
    };
    accion(async () => { await B.rpc("guardar_configuracion", { p }); sucio = false; },
      "Configuración guardada: Hoy y la Agenda ya usan el horario nuevo.",
      (m) => { $("cf-error").textContent = m; });
  });
  // Salir de la página con cambios sin guardar: el navegador pregunta.
  window.addEventListener("beforeunload", (e) => { if (sucio) { e.preventDefault(); e.returnValue = ""; } });

  // ══════════════ Días cerrados y horarios bloqueados ══════════════
  const pruebasEn = (iso, desde, hasta) => D.pruebasDelDia(iso).filter((t) => {
    if (!desde) return true;
    const ini = aMin(t.hora);
    return ini < aMin(hasta) && ini + datos.config.duracion > aMin(desde);
  });
  const avisoPruebas = (n, que) => n ? `<span class="config__aviso">${n === 1 ? "Hay 1 prueba anotada" : "Hay " + n + " pruebas anotadas"}: avisales y cambialas de ${que}.</span>` : "";

  function pintarListas() {
    const cerrados = datos.diasCerrados.filter((d) => d.fecha >= HOY);
    $("cf-cerrados").innerHTML = cerrados.length ? cerrados.map((d) => `<li class="config__item">
        <div class="config__dato"><strong>${esc(diaLindo(d.fecha))}</strong><span>${esc(d.motivo)}</span>${avisoPruebas(pruebasEn(d.fecha).length, "día")}</div>
        ${puede() ? `<button type="button" class="boton boton--borde boton--chico" data-quitar-cerrado="${d.fecha}" aria-label="Abrir de nuevo el ${esc(diaLindo(d.fecha))}">Quitar</button>` : ""}
      </li>`).join("") : '<li class="config__vacio">No hay días cerrados cargados de acá en adelante.</li>';

    const bloqueos = datos.bloqueos.filter((b) => b.fecha >= HOY);
    $("cf-bloqueos").innerHTML = bloqueos.length ? bloqueos.map((b) => `<li class="config__item">
        <div class="config__dato"><strong>${esc(diaLindo(b.fecha))}, de ${b.desde} a ${b.hasta}</strong>${b.motivo ? `<span>${esc(b.motivo)}</span>` : ""}${avisoPruebas(pruebasEn(b.fecha, b.desde, b.hasta).length, "horario")}</div>
        ${puede() ? `<button type="button" class="boton boton--borde boton--chico" data-quitar-bloqueo="${b.id}" aria-label="Quitar el bloqueo del ${esc(diaLindo(b.fecha))} de ${b.desde} a ${b.hasta}">Quitar</button>` : ""}
      </li>`).join("") : '<li class="config__vacio">No hay horarios bloqueados de acá en adelante.</li>';
  }

  $("cf-cerrado-fecha").min = HOY;
  $("cf-bloqueo-fecha").min = HOY;

  $("cf-form-cerrado").addEventListener("submit", (e) => {
    e.preventDefault();
    const err = $("cf-cerrado-error");
    const dia = $("cf-cerrado-fecha").value;
    const motivo = $("cf-cerrado-motivo").value.trim();
    if (!dia) { err.textContent = "Elegí el día."; $("cf-cerrado-fecha").focus(); return; }
    if (dia < HOY) { err.textContent = "Ese día ya pasó."; $("cf-cerrado-fecha").focus(); return; }
    if (!motivo) { err.textContent = "Escribí el motivo (por ejemplo, Feriado)."; $("cf-cerrado-motivo").focus(); return; }
    const n = pruebasEn(dia).length;
    if (n && !confirm(diaLindo(dia) + " hay " + (n === 1 ? "1 prueba anotada" : n + " pruebas anotadas") + ". Al cerrarlo no se borran: hay que avisarles y cambiarlas de día. ¿Lo cerramos igual?")) return;
    err.textContent = "";
    accion(() => B.rpc("agregar_dia_cerrado", { p_fecha: dia, p_motivo: motivo }),
      () => { $("cf-form-cerrado").reset(); return diaLindo(dia) + ": cerrado."; },
      (m) => { err.textContent = m; });
  });

  $("cf-form-bloqueo").addEventListener("submit", (e) => {
    e.preventDefault();
    const err = $("cf-bloqueo-error");
    const dia = $("cf-bloqueo-fecha").value;
    const desde = $("cf-bloqueo-desde").value;
    const hasta = $("cf-bloqueo-hasta").value;
    if (!dia) { err.textContent = "Elegí el día."; $("cf-bloqueo-fecha").focus(); return; }
    if (dia < HOY) { err.textContent = "Ese día ya pasó."; $("cf-bloqueo-fecha").focus(); return; }
    if (!desde || !hasta) { err.textContent = "Completá desde qué hora y hasta qué hora."; $(desde ? "cf-bloqueo-hasta" : "cf-bloqueo-desde").focus(); return; }
    if (desde >= hasta) { err.textContent = "La hora de inicio tiene que ser antes que la de fin."; $("cf-bloqueo-hasta").focus(); return; }
    const n = pruebasEn(dia, desde, hasta).length;
    if (n && !confirm("En ese horario hay " + (n === 1 ? "1 prueba anotada" : n + " pruebas anotadas") + ". Al bloquearlo no se borran: hay que avisarles y cambiarlas de horario. ¿Lo bloqueamos igual?")) return;
    err.textContent = "";
    accion(() => B.rpc("agregar_bloqueo", { p_fecha: dia, p_desde: desde, p_hasta: hasta, p_motivo: $("cf-bloqueo-motivo").value.trim() }),
      () => { $("cf-form-bloqueo").reset(); return diaLindo(dia) + ": bloqueado de " + desde + " a " + hasta + "."; },
      (m) => { err.textContent = m; });
  });

  document.addEventListener("click", (e) => {
    const qc = e.target.closest("[data-quitar-cerrado]");
    const qb = e.target.closest("[data-quitar-bloqueo]");
    if (qc) {
      const dia = qc.dataset.quitarCerrado;
      if (!confirm("¿Abrir de nuevo el " + diaLindo(dia).toLowerCase() + "? Se vuelven a ofrecer sus turnos.")) return;
      accion(() => B.rpc("quitar_dia_cerrado", { p_fecha: dia }), diaLindo(dia) + ": abierto de nuevo.").then(() => $("cf-cerrados-titulo").focus());
    }
    if (qb) {
      const b = datos.bloqueos.find((x) => x.id === qb.dataset.quitarBloqueo);
      if (!b || !confirm("¿Quitar el bloqueo del " + diaLindo(b.fecha).toLowerCase() + " de " + b.desde + " a " + b.hasta + "?")) return;
      accion(() => B.rpc("quitar_bloqueo", { p_id: b.id }), "Bloqueo quitado: esos turnos se vuelven a ofrecer.").then(() => $("cf-bloqueos-titulo").focus());
    }
  });

  // ══════════════ Pintar ══════════════
  function pintar() {
    $("cf-falta-013").hidden = datos.config.conTabla013;
    $("cf-solo-ver").hidden = !datos.config.conTabla013 || datos.esAdmin;
    // Sin permiso para cambiar: todo deshabilitado (los formularios de agregar, y los campos del horario).
    for (const el of document.querySelectorAll("main input, main select, main form button")) el.disabled = !puede();
    if (!sucio) pintarFormulario(); // con cambios sin guardar, la recarga automática no pisa lo escrito
    else $("cf-guardar").disabled = !puede();
    if (!puede()) for (const el of document.querySelectorAll("#cf-semana input, #cf-semana button")) el.disabled = true;
    pintarListas();
  }
  for (const h of ["cf-cerrados-titulo", "cf-bloqueos-titulo"]) $(h).tabIndex = -1;

  D.pantalla.pintar = pintar;
  pintar();
});
