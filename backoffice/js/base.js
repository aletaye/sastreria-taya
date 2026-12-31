/* Sastrería Taya — back-office: conexión con Supabase (11/12/2026).
   · Inicio de sesión: sin sesión, manda a entrar.html. La clave publicable es pública a propósito (va en la página):
     lo que protege los datos son las reglas de la base (RLS) y el inicio de sesión. Nunca poner acá la clave secreta.
   · recargar(): lee las tablas y arma los datos con la misma forma que usaba el prototipo, así las pantallas
     siguen igual. Las acciones llaman a las funciones de la base (supabase/001 a 009) y después se vuelve a leer.
   · Datos de demostración: aDemo() convierte los datos del prototipo (datos-prueba.js) para cargar_demo().
     Desde el 015 (28/12/2026) cada fila trae es_demo: las pantallas lo leen como "demo" y muestran la marca "Demo". */
(function () {
  "use strict";
  const T = window.Taya;

  const URL_SUPABASE = "https://conbiihwunqawrwuwunw.supabase.co";
  const CLAVE_PUBLICABLE = "sb_publishable_wP2HzcaD2BSsm2zxL-iaqw_BK7pFBAV";
  const sb = window.supabase.createClient(URL_SUPABASE, CLAVE_PUBLICABLE);
  const CARPETA_FOTOS = "prendas";

  // ── Fechas y horas en Uruguay (la base guarda los momentos en UTC) ──
  const formato = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Montevideo", year: "numeric", month: "2-digit",
    day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  function enUruguay(momento) {
    const o = {};
    for (const p of formato.formatToParts(new Date(momento))) o[p.type] = p.value;
    return { fecha: o.year + "-" + o.month + "-" + o.day, hora: o.hour + ":" + o.minute };
  }
  const hoyReal = () => enUruguay(Date.now()).fecha;
  // Uruguay no tiene horario de verano desde 2015: siempre UTC−3.
  const momento = (fecha, hora) => fecha + "T" + hora + ":00-03:00";

  // Los datos que usan las pantallas (se reemplazan en cada recargar, el objeto es siempre el mismo).
  const datos = { clientas: [], prendas: [], pruebas: [], alquileres: [], avisos: [], avisosDeHoy: [], plantillas: {},
    textos: {}, yo: null, modoDemo: true, esAdmin: false, config: null, diasCerrados: [], bloqueos: [] };

  const fallo = (error) => {
    const m = error && (error.message || String(error));
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return new Error("No hay conexión con la base. Revisá internet y probá de nuevo.");
    if (/JWT|not authenticated|401/i.test(m)) { location.replace(paginaEntrar()); }
    return new Error(m || "Algo salió mal. Probá de nuevo.");
  };
  async function leer(tabla, filtro) {
    let q = sb.from(tabla).select("*");
    if (filtro) q = filtro(q);
    const { data, error } = await q;
    if (error) throw fallo(error);
    return data;
  }
  // Para tablas que agrega un script nuevo: si todavía no se corrió en Supabase, la pantalla sigue andando sin ellas.
  async function leerSiHay(tabla) {
    try { return await leer(tabla); } catch (e) { return []; }
  }
  async function rpc(funcion, args) {
    const { data, error } = await sb.rpc(funcion, args || {});
    if (error) throw fallo(error);
    return data;
  }
  async function actualizar(tabla, id, cambios) {
    const { error } = await sb.from(tabla).update(cambios).eq("id", id);
    if (error) throw fallo(error);
  }

  // ── Fotos: dos tamaños en Storage. foto_url guarda la grande; la miniatura tiene el mismo nombre con "-mini". ──
  // La mejorada (019) es otro archivo, con "-mejorada" (WebP; JPEG si el navegador no sabe hacer WebP): nada se pisa ni se borra.
  async function subirFoto(codigo, foto) {
    const base = codigo + "/" + Date.now().toString(36) + (foto.mejorada ? "-mejorada" : "");
    const ext = foto.grande.type === "image/webp" ? ".webp" : ".jpg";
    for (const [nombre, blob] of [[base + ext, foto.grande], [base + "-mini" + ext, foto.mini]]) {
      const { error } = await sb.storage.from(CARPETA_FOTOS).upload(nombre, blob, { contentType: blob.type || "image/jpeg", upsert: false });
      if (error) throw fallo(error);
    }
    return sb.storage.from(CARPETA_FOTOS).getPublicUrl(base + ext).data.publicUrl;
  }
  // Lo que se guarda en la prenda para una foto nueva. Si se mejoró antes de guardar, suben las dos: la original y la mejorada.
  // Sin el 019 la columna no existe: no se manda (y la pantalla no ofrece "Mejorar foto").
  async function guardarFoto(codigo, foto) {
    const original = foto.original ? await subirFoto(codigo, foto.original) : null;
    const cambios = { foto_url: await subirFoto(codigo, foto) };
    if (datos.conMejorada) cambios.foto_original_url = original;
    return cambios;
  }
  const miniDe = (url) => (url && /\/storage\/v1\/object\/public\/prendas\/.+\.(jpg|webp)$/.test(url) ? url.replace(/\.(jpg|webp)$/, "-mini.$1") : url);

  // ── Configuración de la agenda (supabase/013, pantalla "Configuración") ──
  // Si el 013 todavía no se corrió, horario_semana no existe: se arma con "horario" y "dias_abiertos" de siempre.
  const HORARIO_INICIAL = [{ desde: "10:00", hasta: "12:00" }, { desde: "16:00", hasta: "19:30" }];
  function leerConfig(c) {
    c = c || {};
    const abiertosViejos = c.dias_abiertos || [1, 2, 3, 4, 5, 6];
    const semana = {};
    for (let d = 0; d < 7; d++) {
      const h = c.horario_semana ? c.horario_semana[String(d)] : abiertosViejos.includes(d) ? (c.horario || HORARIO_INICIAL) : [];
      semana[d] = (h || []).map((f) => ({ desde: f.desde, hasta: f.hasta }));
    }
    return {
      conTabla013: !!c.horario_semana,
      semana, abiertos: Object.keys(semana).map(Number).filter((d) => semana[d].length),
      probadores: c.probadores || 2, duracion: c.duracion_prueba_min || 30,
      reservaDiasMax: c.reserva_dias_max ?? 21, reservaDiasMin: c.reserva_dias_min ?? 1,
      reservaPersonasMax: c.reserva_personas_max ?? 4, reservaAvisoDias: c.reserva_aviso_dias ?? 15,
    };
  }

  // ── Leer todo y armarlo como lo usan las pantallas ──
  async function recargar() {
    const hoy = hoyReal();
    const hace60 = T.iso(T.sumarDias(new Date(hoy + "T00:00:00"), -60));
    const [clientas, prendas, pruebas, alquileres, items, pagos, avisos, avisosDeHoy, plantillas, perfiles, roles, config, anteriores,
      cerrados, bloqueos] = await Promise.all([
      leer("clientas"), leer("prendas"),
      leer("pruebas", (q) => q.gte("inicio", hace60 + "T00:00:00-03:00")),
      leer("alquileres"), leer("alquiler_prendas"), leer("pagos"),
      leer("avisos", (q) => q.eq("para_dia", hoy)),
      leer("avisos_de_hoy"), leer("plantillas"), leer("perfiles"), leer("perfil_roles"), leer("configuracion"),
      leerSiHay("prenda_codigos_anteriores"), // 009: grifas reemplazadas
      leer("dias_cerrados", (q) => q.gte("fecha", hace60)),
      leerSiHay("horarios_bloqueados"), // 013: horas bloqueadas de un día
    ]);
    const nombreDe = Object.fromEntries(perfiles.map((p) => [p.id, p.nombre]));
    // Orden fijo de las prendas de un alquiler (26/12/2026): la base las devuelve sin orden y, al cambiar una fila
    // (por ejemplo "Ajuste hecho"), esa prenda podía pasar al final y cambiar el "Prenda 1 de 2" de la etiqueta.
    // Primero las que se cargaron antes (creado_en, del 008: las agregadas después van al final); dentro de una
    // misma carga, por código de grifa. La hoja del alquiler numera igual (hoy.js, etiqueta del borrador).
    const codigoDe = Object.fromEntries(prendas.map((p) => [p.id, p.codigo]));
    const enOrden = (x, y) => String(x.creado_en || "").localeCompare(String(y.creado_en || "")) || String(codigoDe[x.prenda_id] || "").localeCompare(String(codigoDe[y.prenda_id] || ""));

    datos.yo = perfiles.find((p) => p.id === datos.usuaria) || null;
    datos.esAdmin = roles.some((r) => r.perfil_id === datos.usuaria && r.rol === "administracion");
    datos.modoDemo = config[0] ? config[0].modo_demo !== false : true;
    datos.config = leerConfig(config[0]);
    datos.diasCerrados = cerrados.map((d) => ({ fecha: d.fecha, motivo: d.motivo })).sort((x, y) => x.fecha.localeCompare(y.fecha));
    datos.bloqueos = bloqueos.filter((b) => b.fecha >= hace60)
      .map((b) => ({ id: b.id, fecha: b.fecha, desde: b.desde.slice(0, 5), hasta: b.hasta.slice(0, 5), motivo: b.motivo || "" }))
      .sort((x, y) => (x.fecha + x.desde).localeCompare(y.fecha + y.desde));
    T.configurarAgenda(datos.config.abiertos, datos.diasCerrados.map((d) => d.fecha));
    datos.plantillas = Object.fromEntries(plantillas.map((p) => [p.tipo, { titulo: p.titulo, texto: p.texto }]));

    datos.clientas = clientas.map((c) => ({ id: c.id, demo: !!c.es_demo, nombre: c.nombre, apellido: c.apellido, celular: c.celular, correo: c.correo,
      cumpleDia: c.cumple_dia, cumpleMes: c.cumple_mes }));
    datos.conMejorada = prendas.length > 0 && "foto_original_url" in prendas[0]; // 019: "Mejorar foto"
    datos.prendas = prendas.map((p) => ({ id: p.id, demo: !!p.es_demo, codigo: p.codigo, nombre: p.nombre, area: p.area, codigoViejo: p.codigo_viejo,
      foto: miniDe(p.foto_url), fotoGrande: p.foto_url, fotoOriginal: p.foto_original_url || null, generico: p.generico, estado: p.estado, disponibleDesde: p.disponible_desde,
      web: p.publicacion === "publicada", tipo: p.tipo, talle: p.talle, largo: p.largo, color: p.color, descripcion: p.descripcion,
      volvioHoy: p.volvio_en && enUruguay(p.volvio_en).fecha === hoy && p.estado !== "tintoreria" ? enUruguay(p.volvio_en).hora : null,
      // Códigos de grifa que tuvo antes (009), del más viejo al más nuevo.
      anteriores: anteriores.filter((x) => x.prenda_id === p.id).sort((x, y) => x.reemplazado_en.localeCompare(y.reemplazado_en))
        .map((x) => ({ codigo: x.codigo, motivo: x.motivo, nota: x.nota || "", fecha: enUruguay(x.reemplazado_en).fecha })) }));
    datos.pruebas = pruebas.map((t) => ({ id: t.id, demo: !!t.es_demo, clienta: t.clienta_id, ...enUruguay(t.inicio), estado: t.estado, origen: t.origen, notas: t.notas || "",
      grupo: t.grupo || null, acompanante: t.acompanante || null,
      reservo: !!t.consentimiento_en })); // reservo: en un grupo de la web, la fila de quien hizo la reserva
    datos.alquileres = alquileres.map((a) => {
      const suyos = pagos.filter((p) => p.alquiler_id === a.id);
      const x = { id: a.id, demo: !!a.es_demo, clienta: a.clienta_id, prueba: a.prueba_id, estado: a.estado, retiro: a.fecha_retiro, devolucion: a.fecha_devolucion,
        precio: a.precio, evento: a.tipo_evento, usaNombre: a.usa_nombre || "", regalo: a.regalo, regaloDetalle: a.regalo_detalle || "",
        retiroAgendado: a.retiro_agendado || null, creado: a.creado_en,
        items: items.filter((i) => i.alquiler_id === a.id).sort(enOrden).map((i) => ({ prenda: i.prenda_id, arreglos: i.arreglos || "", hechos: i.arreglos_hechos, comentario: i.comentario || "" })),
        pagos: suyos.map((p) => ({ monto: p.monto, tipo: p.tipo, medio: p.medio, fecha: p.fecha })) };
      if (a.estado === "retirado" && a.retirado_en && enUruguay(a.retirado_en).fecha === hoy)
        x.retiradoHoy = { hora: enUruguay(a.retirado_en).hora, cobro: suyos.filter((p) => p.tipo === "saldo" && p.fecha === hoy).reduce((s, p) => s + p.monto, 0) };
      if (a.estado === "devuelto" && a.devuelto_en && enUruguay(a.devuelto_en).fecha === hoy)
        x.devueltoHoy = { hora: enUruguay(a.devuelto_en).hora, destino: a.destino_devolucion || "disponible" };
      return x;
    });
    // El orden de los ítems: como se cargaron (para "Prenda 2 de 3" en las etiquetas).
    datos.avisos = avisos.map((v) => ({ id: v.id, tipo: v.tipo, referencia: v.referencia, clienta: v.clienta_id, paraDia: v.para_dia,
      estado: v.estado, texto: v.texto, quien: nombreDe[v.enviado_por] || "alguien del equipo", hora: enUruguay(v.enviado_en).hora }));
    datos.avisosDeHoy = avisosDeHoy.map((v) => ({ tipo: v.tipo, ref: v.referencia, clienta: v.clienta_id, fecha: v.fecha, hora: v.hora || "" }));
    return datos;
  }

  // ── Sesión ──
  const paginaEntrar = () => "entrar.html?volver=" + encodeURIComponent((location.pathname.split("/").pop() || "hoy.html") + location.hash);
  async function iniciar() {
    const { data } = await sb.auth.getSession();
    if (!data.session) { location.replace(paginaEntrar()); return new Promise(() => {}); }
    datos.usuaria = data.session.user.id;
    datos.correo = data.session.user.email;
    await recargar();
    if (!datos.yo) {
      document.body.innerHTML = '<main class="caja" style="padding:2rem 1rem"><h1>Tu usuaria no está habilitada</h1>'
        + "<p>Iniciaste sesión, pero no estás en el equipo del back-office. Pedile a Ale que te agregue (supabase/002_equipo.sql).</p>"
        + '<p><a href="entrar.html" id="otra">Entrar con otra cuenta</a></p></main>';
      document.getElementById("otra").addEventListener("click", async (e) => { e.preventDefault(); await sb.auth.signOut(); location.replace("entrar.html"); });
      return new Promise(() => {});
    }
    return datos;
  }
  async function salir() {
    await sb.auth.signOut();
    location.replace("entrar.html");
  }

  // ── Demostración: los datos del prototipo, en la forma que espera cargar_demo() ──
  function aDemo(dia) {
    const p = window.crearDatosDePrueba(dia);
    const hoy = T.iso(dia);
    const antes = (iso, dias) => { const f = T.iso(T.sumarDias(new Date(iso + "T00:00:00"), -dias)); return f < hoy ? f : hoy; };
    return {
      clientas: p.clientas.map((c) => ({ k: c.id, nombre: c.nombre, apellido: c.apellido, celular: c.celular, correo: c.correo,
        cumple_dia: c.cumpleDia, cumple_mes: c.cumpleMes })),
      prendas: p.prendas.map((x) => ({ k: x.id, codigo: x.codigo, nombre: x.nombre, area: x.area, codigo_viejo: x.codigoViejo,
        foto_url: x.foto, generico: x.generico, estado: x.estado, disponible_desde: x.disponibleDesde, publicada: !!(x.web && x.foto) })),
      pruebas: p.pruebas.map((t) => ({ k: t.id, clienta: t.clienta, inicio: momento(t.fecha, t.hora), estado: t.estado, origen: t.origen, notas: t.notas })),
      alquileres: p.alquileres.map((a) => ({ k: a.id, clienta: a.clienta, prueba: a.prueba || null, tipo_evento: a.evento, fecha_retiro: a.retiro,
        fecha_devolucion: a.devolucion, estado: a.estado, precio: a.precio, regalo: a.regalo, regalo_detalle: a.regaloDetalle, usa_nombre: a.usaNombre,
        retirado_en: ["retirado", "devuelto"].includes(a.estado) ? momento(a.retiro, "11:00") : null,
        devuelto_en: a.estado === "devuelto" ? momento(a.devolucion, "11:00") : null,
        items: a.items.map((i) => ({ prenda: i.prenda, arreglos: i.arreglos, hechos: i.hechos })),
        pagos: a.pagos.map((x) => ({ monto: x.monto, tipo: x.tipo, medio: x.medio || "efectivo", fecha: x.tipo === "sena" ? antes(a.retiro, 10) : a.retiro < hoy ? a.retiro : hoy })) })),
      avisos: p.avisos.map((v) => ({ tipo: v.tipo, referencia: v.referencia, clienta: p.alquileres.find((a) => a.id === v.referencia).clienta,
        para_dia: v.paraDia, estado: v.estado, texto: v.texto })),
    };
  }

  window.TayaBase = { sb, datos, listo: iniciar(), recargar, rpc, actualizar, subirFoto, guardarFoto, salir, aDemo, enUruguay, hoyReal, momento };
})();
