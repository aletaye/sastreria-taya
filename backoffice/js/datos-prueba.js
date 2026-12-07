/* Sastrería Taya — DATOS DE PRUEBA para el prototipo de "Hoy".
   Inventados: nombres comunes y celulares 099 000 xxx que no se usan para escribir a nadie
   (en modo prueba, WhatsApp se abre sin número y pide elegir el contacto).
   Las fechas se arman alrededor del día que muestra la pantalla, así el prototipo siempre tiene movimiento.
   Las fotos son las del catálogo de la web; las prendas sin foto muestran "Foto pendiente".
   Cuando exista Supabase, este archivo se reemplaza por las consultas a la base. */
(function () {
  "use strict";
  const T = window.Taya;

  window.crearDatosDePrueba = function (dia) {
    const prox = T.siguienteDiaAbierto(dia);
    const d = (n) => T.iso(T.sumarDias(dia, n));
    const p = T.iso(prox);
    const foto = (f) => "../img/catalogo/" + f + ".webp";

    const clientas = [
      ["c1", "Lucía", "Fernández"], ["c2", "Sofía", "Pereira"], ["c3", "María Florencia", "Rodríguez Etchegaray"],
      ["c4", "Martín", "Silva"], ["c5", "Valentina", "Acosta"], ["c6", "Rosa", "Méndez"], ["c7", "Joaquín", "Da Silva"],
      ["c8", "Camila", "Núñez"], ["c9", "Ana Laura", "Cabrera"], ["c10", "Bruno", "Olivera"], ["c11", "Florencia", "Gómez"],
      ["c12", "Agustina", "Ruiz"], ["c13", "Paula", "Benítez"], ["c14", "Micaela", "Sosa"],
    ].map(([id, nombre, apellido], i) => ({ id, nombre, apellido, celular: "+59899000" + String(101 + i) }));

    const prendas = [
      ["p1", "Vestido largo verde esmeralda de lentejuelas", "mujer", "VM-02", foto("VM-02")],
      ["p2", "Vestido corto rosa viejo", "mujer", null, null],
      ["p3", "Vestido largo negro de escote drapeado", "mujer", "VM-04", foto("VM-04")],
      ["p4", "Traje azul con camisa blanca", "hombre", "VH-02", foto("VH-02")],
      ["p5", "Corbata bordó de seda", "accesorio", null, null],
      ["p6", "Vestido de niña blanco con tul", "nina", null, null],
      ["p7", "Traje gris de niño con chaleco", "nino", null, null],
      ["p8", "Vestido largo negro con cuello halter", "mujer", "VM-05", foto("VM-05")],
      ["p9", "Traje bordó con camisa blanca", "hombre", "VH-01", foto("VH-01")],
      ["p10", "Moño negro", "accesorio", null, null],
      ["p11", "Vestido largo negro con brillo", "mujer", "VM-03", foto("VM-03")],
      ["p12", "Vestido largo negro de encaje", "mujer", "VM-01", foto("VM-01")],
      ["p13", "Saco blanco de lino", "hombre", null, null],
    ].map(([id, nombre, area, codigoViejo, fotoUrl], i) => ({
      id, nombre, area, codigoViejo, foto: fotoUrl, codigo: T.crearCodigo(100001 + i), estado: "disponible", disponibleDesde: null,
    }));
    const prenda = (id) => prendas.find((x) => x.id === id);
    // Dos en tintorería: una vuelve hoy y otra el próximo día abierto.
    Object.assign(prenda("p2"), { estado: "tintoreria", disponibleDesde: d(0) });
    Object.assign(prenda("p13"), { estado: "tintoreria", disponibleDesde: p });

    const prueba = (id, clienta, fecha, hora, notas) => ({ id, clienta, fecha, hora, estado: "agendada", origen: "cal_com", notas });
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
      ({ id, clienta, items, estado, retiro, devolucion, precio, evento, pagos: pagos.map((monto, i) => ({ monto, tipo: i === 0 ? "sena" : "saldo" })) });
    const alquileres = [
      alquiler("a1", "c2", [{ prenda: "p8", arreglos: "Entallar la cintura", hechos: true }], "listo", d(0), d(3), 2800, [1000], "Casamiento"),
      alquiler("a2", "c3", [{ prenda: "p1", arreglos: "Subir el ruedo 3 cm", hechos: true }], "listo", d(2), d(5), 3200, [1200], "Casamiento"),
      alquiler("a3", "c4", [{ prenda: "p4", arreglos: "Acortar las mangas 1 cm", hechos: false }, { prenda: "p5", arreglos: "", hechos: false }], "reservado", d(0), d(3), 3500, [1500], "Graduación"),
      alquiler("a4", "c9", [{ prenda: "p11", arreglos: "", hechos: false }], "retirado", d(-3), p, 3000, [1000, 2000], "Quince"),
      alquiler("a5", "c13", [{ prenda: "p3", arreglos: "", hechos: false }], "retirado", d(-6), d(-2), 2500, [1000, 1500], "Cumpleaños"),
      alquiler("a6", "c10", [{ prenda: "p7", arreglos: "Subir el ruedo del pantalón", hechos: true }], "retirado", d(-2), d(0), 1800, [800], "Comunión"),
      alquiler("a7", "c7", [{ prenda: "p9", arreglos: "", hechos: false }, { prenda: "p10", arreglos: "", hechos: false }], "retirado", d(-1), p, 3600, [1500, 2100], "Casamiento"),
      alquiler("a8", "c14", [{ prenda: "p6", arreglos: "Subir el ruedo y ajustar los breteles", hechos: false }], "reservado", d(4), d(7), 1500, [500], "Comunión"),
    ];
    // El estado de cada prenda sale de su alquiler.
    for (const a of alquileres) {
      for (const it of a.items) prenda(it.prenda).estado = a.estado === "retirado" ? "alquilada" : "en_trastienda";
    }

    // Registro de avisos (como la tabla avisos): este se mandó ayer.
    const avisos = [{ tipo: "prenda_lista", referencia: "a1", paraDia: d(-1), estado: "enviado", quien: "Nazarena", hora: "17:05", texto: "" }];

    const plantillas = {
      recordatorio_prueba: { titulo: "Recordatorio de prueba", texto: "Hola {nombre}, ¿cómo estás? Te escribe {quien}, de Sastrería Taya. Te recuerdo que {dia} a las {hora} te esperamos para tu prueba en calle Rivera. Si no podés venir, avisame por acá y lo cambiamos." },
      prenda_lista: { titulo: "Prenda lista para retirar", texto: "Hola {nombre}, te escribe {quien}, de Sastrería Taya. Ya está todo pronto para que retires tu {prenda}, con los ajustes hechos. Tenemos agendado el retiro para {retiro}. Te esperamos de lunes a sábado, de 10 a 12 y de 16 a 19:30." },
      recordatorio_devolucion: { titulo: "Recordatorio de devolución", texto: "Hola {nombre}, ¿cómo estuvo la fiesta? Te escribe {quien}, de Sastrería Taya. Te recuerdo que {dia} es el día para devolver tu {prenda}. Cualquier cosa, escribime." },
      devolucion_atrasada: { titulo: "Devolución atrasada", texto: "Hola {nombre}, te escribe {quien}, de Sastrería Taya. Todavía no recibimos tu {prenda}, que era para devolver {dia}. ¿Cuándo te queda bien traerla?" },
    };

    return { version: 2, clientas, prendas, pruebas, alquileres, avisos, textos: {}, plantillas, siguienteNumero: 100001 + prendas.length };
  };
})();
