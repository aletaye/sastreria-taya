/* Sastrería Taya — "Mejorar foto" (etapa 8, primera parte, 30/12/2026; supabase/019).
   La hoja con "Antes" y "Después". El recorte lo hace js/mejorar-foto.worker.js en un hilo aparte: este archivo es
   chico y se carga siempre; la librería y el modelo (unos 7 MB, una sola vez) se bajan recién al tocar el botón.
   Lo usan comun.js (la foto recién elegida en un alta) e inventario.js (la tarjeta de una prenda).
   TayaMejorar.abrir(foto) recibe la dirección de la foto o el archivo, y devuelve { grande, mini, vista } si se eligió
   "Usar la mejorada", o null si se dejó la original. Acá no se guarda nada: eso lo hace quien la llama. */
(() => {
  "use strict";
  const VERSION = new URL(document.currentScript.src).search; // el mismo ?v= de la página, para no mezclar versiones
  const TRABAJO = new URL("mejorar-foto.worker.js" + VERSION, document.currentScript.src).href;
  const LIMITE = 60000; // para bajar lo necesario (la primera vez) y, aparte, para el recorte

  const dlg = document.createElement("dialog");
  dlg.className = "hoja hoja--mejorar";
  dlg.id = "dlg-mejorar";
  dlg.setAttribute("aria-labelledby", "dlg-mejorar-titulo");
  dlg.innerHTML = `
    <div class="hoja__cabeza"><h2 id="dlg-mejorar-titulo" tabindex="-1">Mejorar foto</h2>
      <button type="button" class="cerrar" data-cerrar aria-label="Cerrar">&times;</button></div>
    <div class="hoja__cuerpo">
      <div class="mejorar">
        <figure><figcaption>Antes</figcaption><img id="mejorar-antes" alt="La foto como está ahora"></figure>
        <figure><figcaption>Después</figcaption><div class="mejorar__despues" id="mejorar-despues"></div></figure>
      </div>
      <p class="mejorar__estado" id="mejorar-estado" role="status"></p>
    </div>
    <div class="hoja__pie mejorar__pie">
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

  function abrir(foto) {
    return new Promise((resolver) => {
      const t = actual = { resolver, urls: [], elegida: null, resultado: null };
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
        t.hilo.onmessage = async ({ data }) => {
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
          const vista = url(data.grande);
          const img = new Image();
          img.alt = "La foto mejorada, con fondo liso";
          img.src = vista;
          $("mejorar-despues").replaceChildren(img);
          t.resultado = { grande: data.grande, mini: data.mini };
          $("mejorar-estado").textContent = "Mirá bien los bordes y los breteles antes de elegir. La original se guarda siempre.";
          $("mejorar-usar").disabled = false;
        };
        t.hilo.postMessage(imagen, [imagen]);
      })().catch(() => falla("No se pudo leer la foto. Revisá la conexión y probá de nuevo."));
    });
  }
  $("mejorar-usar").addEventListener("click", () => {
    if (!actual || !actual.resultado) return;
    actual.elegida = actual.resultado;
    dlg.close();
  });
  // Cerrar de cualquier manera (la cruz, Escape, "Dejar la original") deja todo como estaba.
  dlg.addEventListener("close", () => {
    const t = actual;
    if (!t) return;
    actual = null;
    terminar(t);
    t.urls.forEach((u) => URL.revokeObjectURL(u));
    $("mejorar-antes").removeAttribute("src");
    $("mejorar-despues").replaceChildren();
    t.resolver(t.elegida ? { ...t.elegida, vista: URL.createObjectURL(t.elegida.mini) } : null);
  });

  window.TayaMejorar = { abrir };
})();
