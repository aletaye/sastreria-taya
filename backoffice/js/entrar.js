/* Sastrería Taya — inicio de sesión del back-office (11/12/2026).
   Con la sesión iniciada vuelve a la pantalla de donde vino (?volver=hoy.html). Supabase guarda la sesión en este
   navegador y la renueva sola; "Salir" (arriba en cada pantalla) la cierra. */
(function () {
  "use strict";
  const URL_SUPABASE = "https://conbiihwunqawrwuwunw.supabase.co";
  const CLAVE_PUBLICABLE = "sb_publishable_wP2HzcaD2BSsm2zxL-iaqw_BK7pFBAV";
  const sb = window.supabase.createClient(URL_SUPABASE, CLAVE_PUBLICABLE);
  const $ = (id) => document.getElementById(id);

  // Solo se vuelve a una página de esta carpeta (nunca a otro sitio).
  const pedido = new URLSearchParams(location.search).get("volver") || "";
  const volver = /^[a-z-]+\.html(#[a-z0-9-]*)?$/.test(pedido) ? pedido : "hoy.html";

  sb.auth.getSession().then(({ data }) => { if (data.session) location.replace(volver); });
  $("correo").focus();

  $("form-entrar").addEventListener("submit", async (e) => {
    e.preventDefault();
    const correo = $("correo").value.trim(), clave = $("clave").value;
    const error = (msg, foco) => { $("entrar-error").textContent = msg; $(foco).focus(); };
    if (!correo) return error("Escribí tu correo.", "correo");
    if (!clave) return error("Escribí tu contraseña.", "clave");
    $("entrar-boton").disabled = true;
    $("entrar-boton").textContent = "Entrando…";
    const { error: fallo } = await sb.auth.signInWithPassword({ email: correo, password: clave });
    if (!fallo) return location.replace(volver);
    $("entrar-boton").disabled = false;
    $("entrar-boton").textContent = "Entrar";
    const m = fallo.message || "";
    if (/Invalid login credentials/i.test(m)) return error("El correo o la contraseña no coinciden.", "clave");
    if (/Email not confirmed/i.test(m)) return error("Esa cuenta todavía no está confirmada. Pedile a Ale que la confirme en Supabase.", "correo");
    if (/fetch|network/i.test(m)) return error("No hay conexión. Revisá internet y probá de nuevo.", "correo");
    if (/rate|too many/i.test(m)) return error("Demasiados intentos. Esperá un minuto y probá de nuevo.", "clave");
    error("No se pudo entrar: " + m, "correo");
  });
})();
