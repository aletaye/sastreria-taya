/* Sastrería Taya — demo de letras: el selector de arriba. La elección queda en la dirección (?letra=playfair) para mandar
   el enlace ya elegido. Se carga en el <head> para que la página no aparezca primero con otra letra. */
(() => {
  "use strict";
  const LETRAS = ["actual", "playfair", "cormorant", "cinzel", "bodoni"];
  const raiz = document.documentElement;
  const poner = (l) => {
    if (l === "actual") delete raiz.dataset.tipoLetra; else raiz.dataset.tipoLetra = l;
    document.querySelectorAll("[data-ver-letra]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.verLetra === l)));
  };
  const pedida = new URLSearchParams(location.search).get("letra");
  const inicial = LETRAS.includes(pedida) ? pedida : "playfair"; // empieza por la recomendada
  poner(inicial);
  document.addEventListener("DOMContentLoaded", () => {
    poner(inicial);
    document.querySelector(".selector").addEventListener("click", (e) => {
      const b = e.target.closest("[data-ver-letra]");
      if (!b) return;
      poner(b.dataset.verLetra);
      b.scrollIntoView({ block: "nearest", inline: "center" });
      history.replaceState(null, "", "?letra=" + b.dataset.verLetra + location.hash);
    });
  });
})();
