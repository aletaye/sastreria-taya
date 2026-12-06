/* Sastrería Taya — DATOS DE PRUEBA para el prototipo de "Hoy".
   Inventados: nombres comunes y celulares 099 000 xxx que no se usan para escribir a nadie
   (en modo prueba, WhatsApp se abre sin número y pide elegir el contacto).
   Las fechas se arman alrededor del día que muestra la pantalla, así el prototipo siempre tiene movimiento.
   Cuando exista Supabase, este archivo se reemplaza por las consultas a la base. */
(function () {
  "use strict";
  const T = window.Taya;

  window.crearDatosDePrueba = function (dia) {
    const prox = T.siguienteDiaAbierto(dia);
    const d = (n) => T.iso(T.sumarDias(dia, n));
    const p = T.iso(prox);

    const clientas = [
      ["c1", "Lucía", "Fernández"], ["c2", "Sofía", "Pereira"], ["c3", "María Florencia", "Rodríguez Etchegaray"],
      ["c4", "Martín", "Silva"], ["c5", "Valentina", "Acosta"], ["c6", "Rosa", "Méndez"], ["c7", "Joaquín", "Da Silva"],
      ["c8", "Camila", "Núñez"], ["c9", "Ana Laura", "Cabrera"], ["c10", "Bruno", "Olivera"], ["c11", "Florencia", "Gómez"],
      ["c12", "Agustina", "Ruiz"], ["c13", "Paula", "Benítez"],
    ].map(([id, nombre, apellido], i) => ({ id, nombre, apellido, celular: "+59899000" + String(101 + i) }));

    const prendas = [
      ["p1", "Vestido largo verde esmeralda", "mujer", "VM-02"],
      ["p2", "Vestido corto rosa viejo", "mujer", null],
      ["p3", "Mono negro de crepé", "mujer", null],
      ["p4", "Traje azul marino entallado", "hombre", null],
      ["p5", "Corbata bordó de seda", "accesorio", null],
      ["p6", "Vestido de niña blanco con tul", "nina", null],
      ["p7", "Traje gris de niño con chaleco", "nino", null],
      ["p8", "Vestido largo bordó con espalda descubierta", "mujer", null],
      ["p9", "Smoking negro", "hombre", null],
      ["p10", "Moño negro", "accesorio", null],
      ["p11", "Vestido largo azul noche con lentejuelas", "mujer", null],
      ["p12", "Vestido midi mostaza", "mujer", null],
      ["p13", "Saco blanco de lino", "hombre", null],
    ].map(([id, nombre, area, codigoViejo], i) => ({
      id, nombre, area, codigoViejo, codigo: T.crearCodigo(100001 + i), estado: "disponible", disponibleDesde: null,
    }));
    const prenda = (id) => prendas.find((x) => x.id === id);
    prenda("p13").estado = "tintoreria";
    prenda("p13").disponibleDesde = p;

    const prueba = (id, clienta, fecha, hora, notas) => ({ id, clienta, fecha, hora, estado: "agendada", notas });
    const pruebas = [
      prueba("t1", "c5", d(0), "10:00", "Quiero probarme Vestido largo verde esmeralda"),
      prueba("t2", "c11", d(0), "10:00", "Ocasión: Casamiento"),
      prueba("t3", "c6", d(0), "10:30", "Para el casamiento de mi nieta"),
      prueba("t4", "c10", d(0), "11:30", "Traje para mi hijo de 8 años"),
      prueba("t5", "c12", d(0), "16:00", ""),
      prueba("t6", "c9", d(0), "16:00", "Ocasión: Quince"),
      prueba("t7", "c8", d(0), "17:00", "Ocasión: Graduación"),
      prueba("t8", "c7", d(0), "18:30", ""),
      prueba("t9", "c1", p, "10:00", "Ocasión: Fiesta de fin de año"),
      prueba("t10", "c3", p, "16:30", "Segunda prueba del vestido"),
      prueba("t11", "c4", p, "18:00", ""),
    ];

    const alquiler = (id, clienta, items, estado, retiro, devolucion, precio, pagos, evento) =>
      ({ id, clienta, items, estado, retiro, devolucion, precio, pagos, evento });
    const alquileres = [
      alquiler("a1", "c2", [{ prenda: "p8", arreglos: "Entallar la cintura", hechos: true }], "listo", d(0), d(3), 2800, [1000], "Casamiento"),
      alquiler("a2", "c3", [{ prenda: "p1", arreglos: "Subir el ruedo 3 cm", hechos: true }], "listo", d(2), d(5), 3200, [1200], "Casamiento"),
      alquiler("a3", "c4", [{ prenda: "p4", arreglos: "Acortar las mangas 1 cm", hechos: false }, { prenda: "p5", arreglos: "", hechos: false }], "reservado", d(0), d(3), 3500, [1500], "Graduación"),
      alquiler("a4", "c9", [{ prenda: "p11", arreglos: "", hechos: false }], "retirado", d(-3), p, 3000, [1000, 2000], "Quince"),
      alquiler("a5", "c13", [{ prenda: "p3", arreglos: "", hechos: false }], "retirado", d(-6), d(-2), 2500, [1000, 1500], "Cumpleaños"),
      alquiler("a6", "c10", [{ prenda: "p7", arreglos: "Subir el ruedo del pantalón", hechos: true }], "retirado", d(-2), d(0), 1800, [800], "Comunión"),
      alquiler("a7", "c7", [{ prenda: "p9", arreglos: "", hechos: false }, { prenda: "p10", arreglos: "", hechos: false }], "retirado", d(-1), p, 3600, [1500, 2100], "Casamiento"),
    ];
    // El estado de cada prenda sale de su alquiler.
    for (const a of alquileres) {
      for (const it of a.items) prenda(it.prenda).estado = a.estado === "retirado" ? "alquilada" : "en_deposito";
    }

    // Avisos que ya se mandaron otro día (no vuelven a aparecer).
    const avisosAnteriores = [{ tipo: "prenda_lista", referencia: "a1" }];

    const plantillas = {
      recordatorio_prueba: { titulo: "Recordatorio de prueba", texto: "Hola {nombre}, ¿cómo estás? Te escribe {quien}, de Sastrería Taya. Te recuerdo que {dia} a las {hora} te esperamos para tu prueba en calle Rivera. Si no podés venir, avisame por acá y lo cambiamos." },
      prenda_lista: { titulo: "Prenda lista para retirar", texto: "Hola {nombre}, te escribe {quien}, de Sastrería Taya. Ya está todo pronto para que retires tu {prenda}, con los ajustes hechos. Tenemos agendado el retiro para {retiro}. Te esperamos de lunes a sábado, de 10 a 12 y de 16 a 19:30." },
      recordatorio_devolucion: { titulo: "Recordatorio de devolución", texto: "Hola {nombre}, ¿cómo estuvo la fiesta? Te escribe {quien}, de Sastrería Taya. Te recuerdo que {dia} es el día para devolver tu {prenda}. Cualquier cosa, escribime." },
      devolucion_atrasada: { titulo: "Devolución atrasada", texto: "Hola {nombre}, te escribe {quien}, de Sastrería Taya. Todavía no recibimos tu {prenda}, que era para devolver {dia}. ¿Cuándo te queda bien traerla?" },
    };

    return { clientas, prendas, pruebas, alquileres, avisosAnteriores, plantillas };
  };
})();
