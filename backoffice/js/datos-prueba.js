/* Sastrería Taya — DATOS DE PRUEBA para el back-office (Hoy e Inventario).
   Clientas inventadas: nombres comunes y celulares 099 000 xxx que no se usan para escribir a nadie
   (en modo prueba, WhatsApp se abre sin número y pide elegir el contacto).
   Catálogo: códigos por área, correlativos solo para ubicarlos fácil en las pruebas
   (1 000 001… mujer, 2 000 001… hombre, 3 000 001… niñas, 4 000 001… niños, 5 000 001… accesorios).
   Las grifas reales no tienen por qué ser correlativas.
   Fotos: las de la web (img/catalogo, ilustrativas de Canva) y fotos con licencia libre (img/prueba),
   con su crédito en CREDITOS. Algunas prendas no tienen foto a propósito ("Foto pendiente").
   Las fechas se arman alrededor del día que muestra la pantalla, así siempre hay movimiento.
   Desde el 11/12/2026 se usan para la DEMOSTRACIÓN sobre la base: "Cargar demostración para hoy" los manda a
   cargar_demo() (supabase/006_conexion.sql; base.js los convierte). Se borran cuando María y Nazarena den el OK.
   Desde el 015 (28/12/2026) se cargan con es_demo = true: "Cargar demostración" borra solo esas filas, nunca los datos reales. */
(function () {
  "use strict";
  const T = window.Taya;

  // Créditos de las fotos de img/prueba (las licencias CC BY y CC BY-SA piden nombrar al autor).
  window.CREDITOS_FOTOS = [
    ["1000006", "1959 blue satin strapless cocktail dress", "Peloponnesian Folklore Foundation", "CC BY-SA 4.0", "https://commons.wikimedia.org/w/index.php?curid=38245914"],
    ["1000007", "Black cocktail dress", "iluvrhinestones", "CC BY-SA 2.0", "https://commons.wikimedia.org/w/index.php?curid=3178884"],
    ["1000008", "Vintage Prom Dress", "Sherry's Rose Cottage", "CC BY 2.0", "https://www.flickr.com/photos/24749556@N08/2672085641"],
    ["1000009", "Aqua Vintage Prom Dress", "Sherry's Rose Cottage", "CC BY 2.0", "https://www.flickr.com/photos/24749556@N08/2735514610"],
    ["1000010", "India Rose Prom dress", "whiper", "CC BY-SA 2.0", "https://www.flickr.com/photos/34413323@N00/9201848479"],
    ["1000011", "Jacquard Print High Waist Lace Dress", "AgathaGarcia", "CC BY-SA 2.0", "https://www.flickr.com/photos/61470346@N04/6259911046"],
    ["2000003", "Black Burberry Suit", "Menswear Market", "CC BY 2.0", "https://www.flickr.com/photos/85546319@N04/13972948504"],
    ["2000004", "2011-04-02 13.28.35", "adamquirm", "CC BY 2.0", "https://www.flickr.com/photos/60916455@N00/5874152080"],
    ["2000005", "Bow tie", "José Morcillo Valenciano", "CC BY 2.0", "https://www.flickr.com/photos/53620105@N06/7538238238"],
    ["2000006", "Man's Tailcoat, LACMA M.2007.211.958", "Fæ", "CC BY 2.0", "https://www.flickr.com/photos/50398299@N08/16227581018"],
    ["3000001", "Vintage Flower Girl Dress", "YourCastlesDecor", "CC BY 2.0", "https://www.flickr.com/photos/101592688@N07/12449461575"],
    ["3000002", "Vintage Flower Girl Dress", "YourCastlesDecor", "CC BY 2.0", "https://www.flickr.com/photos/101592688@N07/12449499205"],
    ["3000003", "Flower Girl's Dress", "Paul Schultz", "CC BY 2.0", "https://www.flickr.com/photos/26011645@N00/4161522498"],
    ["4000001", "Page boy's suit", "David Ring", "CC0", "https://commons.wikimedia.org/w/index.php?curid=46897167"],
    ["4000002", "The End", "ladynottingham", "CC BY 2.0", "https://www.flickr.com/photos/75617776@N00/346010681"],
    ["5000001", "Evening purse", "Wikimedia Commons", "CC BY 4.0", "https://commons.wikimedia.org/w/index.php?curid=83127487"],
    ["5000002", "High Heel Shoe", "Jean-Philippe Mondon", "CC BY-SA 3.0", "https://commons.wikimedia.org/w/index.php?curid=2618674"],
    ["5000003", "Necktie", "MichaelDiederich (Wikipedia en alemán)", "CC BY-SA 3.0", "https://commons.wikimedia.org/w/index.php?curid=61781"],
    ["5000004", "My Necktie.", "bjohnson", "CC BY-SA 2.0", "https://www.flickr.com/photos/37996631033@N01/5323977598"],
    ["5000005", "Rare Vintage Briolette Drop Earrings", "Naomi King", "CC BY 2.0", "https://www.flickr.com/photos/22141297@N06/7605381912"],
    ["5000006", "Starlite Jewelry Designs", "Naomi King", "CC BY 2.0", "https://www.flickr.com/photos/22141297@N06/5968813279"],
    ["5000007", "Nuno felt grey silver silk chiffon scarf", "Marian Elizabeth May", "CC BY 2.0", "https://www.flickr.com/photos/24232165@N03/29795320026"],
  ];

  window.crearDatosDePrueba = function (dia) {
    const prox = T.siguienteDiaAbierto(dia);
    const d = (n) => T.iso(T.sumarDias(dia, n));
    const p = T.iso(prox);
    const web = (f) => "../img/catalogo/" + f + ".webp";
    const libre = (codigo) => "img/prueba/" + codigo + ".webp";

    const clientas = [
      ["c1", "Lucía", "Fernández"], ["c2", "Sofía", "Pereira"], ["c3", "María Florencia", "Rodríguez Etchegaray"],
      ["c4", "Martín", "Silva"], ["c5", "Valentina", "Acosta"], ["c6", "Rosa", "Méndez"], ["c7", "Joaquín", "Da Silva"],
      ["c8", "Camila", "Núñez"], ["c9", "Ana Laura", "Cabrera"], ["c10", "Bruno", "Olivera"], ["c11", "Florencia", "Gómez"],
      ["c12", "Agustina", "Ruiz"], ["c13", "Paula", "Benítez"], ["c14", "Micaela", "Sosa"],
    ].map(([id, nombre, apellido], i) => ({ id, nombre, apellido, celular: "099000" + String(101 + i), cumpleDia: null, cumpleMes: null,
      // Casi todas dejaron correo al reservar; Paula y Micaela no (a ellas Cal.com no les confirma: se les manda WhatsApp).
      correo: ["c13", "c14"].includes(id) ? null : "clienta" + (i + 1) + "@ejemplo.com" }));
    // Cumpleaños de prueba (día y mes), alrededor del día que se muestra: tres pruebas de hoy tienen aviso.
    const cumple = (id, n) => { const f = T.sumarDias(dia, n); Object.assign(clientas.find((c) => c.id === id), { cumpleDia: f.getDate(), cumpleMes: f.getMonth() + 1 }); };
    cumple("c5", 5);     // Valentina: cumple en 5 días
    cumple("c9", -3);    // Ana Laura: cumplió hace 3 días
    cumple("c12", 0);    // Agustina: cumple hoy
    cumple("c1", 120);   // Lucía: lejos, sin aviso

    // [id, código de la grifa, nombre, código viejo de la web, foto]
    const prendas = [
      // Mujer (1…)
      ["p12", "1000001", "Vestido largo negro de encaje", "VM-01", web("VM-01")],
      ["p1", "1000002", "Vestido largo verde esmeralda de lentejuelas", "VM-02", web("VM-02")],
      ["p11", "1000003", "Vestido largo negro con brillo", "VM-03", web("VM-03")],
      ["p3", "1000004", "Vestido largo negro de escote drapeado", "VM-04", web("VM-04")],
      ["p8", "1000005", "Vestido largo negro con cuello halter", "VM-05", web("VM-05")],
      ["p14", "1000006", "Vestido corto de raso verde agua", null, libre("1000006")],
      ["p15", "1000007", "Vestido corto negro bordado", null, libre("1000007")],
      ["p16", "1000008", "Vestido largo celeste con volados de encaje", null, libre("1000008")],
      ["p17", "1000009", "Vestido largo blanco y celeste de tul", null, libre("1000009")],
      ["p18", "1000010", "Vestido largo verde menta de tul", null, libre("1000010")],
      ["p19", "1000011", "Vestido corto negro de encaje con mangas", null, libre("1000011")],
      ["p2", "1000012", "Vestido corto rosa viejo", null, null],
      // Hombre (2…)
      ["p9", "2000001", "Traje bordó con camisa blanca", "VH-01", web("VH-01")],
      ["p4", "2000002", "Traje azul con camisa blanca", "VH-02", web("VH-02")],
      ["p20", "2000003", "Traje cruzado negro", null, libre("2000003")],
      ["p21", "2000004", "Traje gris con corbata azul", null, libre("2000004")],
      ["p22", "2000005", "Smoking negro con moño", null, libre("2000005")],
      ["p23", "2000006", "Frac marrón con chaleco", null, libre("2000006")],
      ["p13", "2000007", "Saco blanco de lino", null, null],
      // Niñas (3…)
      ["p6", "3000001", "Vestido de niña blanco con faja negra", null, libre("3000001")],
      ["p24", "3000002", "Vestido de niña blanco de raso con volado", null, libre("3000002")],
      ["p25", "3000003", "Vestido de niña blanco de comunión", null, libre("3000003")],
      // Niños (4…)
      ["p26", "4000001", "Traje de niño a cuadros con chaleco", null, libre("4000001")],
      ["p27", "4000002", "Traje negro de niño", null, libre("4000002")],
      ["p7", "4000003", "Traje gris de niño con chaleco", null, null],
      // Accesorios (5…): carteras, zapatos, corbatas, moños, bijouterie, chales
      ["p28", "5000001", "Cartera de fiesta perlada", null, libre("5000001")],
      ["p29", "5000002", "Zapatos de taco negros de charol", null, libre("5000002")],
      ["p30", "5000003", "Corbata azul a rayas", null, libre("5000003")],
      ["p10", "5000004", "Moño bordó estampado", null, libre("5000004")],
      ["p31", "5000005", "Aros de cristal con perla", null, libre("5000005")],
      ["p32", "5000006", "Collar y aros celestes", null, libre("5000006")],
      ["p33", "5000007", "Chal de seda gris", null, libre("5000007")],
      ["p5", "5000008", "Corbata bordó de seda", null, null],
      // Accesorios GENÉRICOS: un código por tipo, sin etiquetar cada pieza. Se entregan y se devuelven con el alquiler; no se controla el stock (ni fechas ni estado).
      ["g1", "5000009", "Collar", null, null, true],
      ["g2", "5000010", "Anillos", null, null, true],
      ["g3", "5000011", "Zapatos", null, null, true],
    ].map(([id, codigo, nombre, codigoViejo, foto, generico]) => ({
      id, codigo, nombre, area: T.areaDeCodigo(codigo), codigoViejo, foto, generico: !!generico, estado: "disponible", disponibleDesde: null,
      web: false,   // "Mostrar en la web de clientes" (10/12/2026): solo con foto
    }));
    const prenda = (id) => prendas.find((x) => x.id === id);
    // Las de la web ya se muestran a las clientas.
    ["p12", "p1", "p11", "p3", "p8"].forEach((id) => { prenda(id).web = true; });
    // Dos en tintorería: una atrasada (debió volver ayer) y otra que vuelve el próximo día abierto.
    Object.assign(prenda("p2"), { estado: "tintoreria", disponibleDesde: d(-1) });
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
      prueba("t12", "c13", d(6), "11:00", "Ocasión: Casamiento"),  // sin correo → "Confirmación de prueba"
      prueba("t13", "c2", d(6), "11:00", ""),                      // con correo → Cal.com ya le confirmó
    ];

    const alquiler = (id, clienta, items, estado, retiro, devolucion, precio, pagos, evento, regaloDetalle, usaNombre) => ({
      id, clienta, items, estado, retiro, devolucion, precio, evento, usaNombre: usaNombre || "",
      regalo: !!regaloDetalle, regaloDetalle: regaloDetalle || "",
      pagos: pagos.map((monto, i) => ({ monto, tipo: i === 0 ? "sena" : "saldo" })),
    });
    const it = (prenda, arreglos, hechos) => ({ prenda, arreglos: arreglos || "", hechos: !!hechos });
    const alquileres = [
      alquiler("a1", "c2", [it("p8", "Entallar la cintura", true), it("p28"), it("g2")], "listo", d(0), d(3), 3300, [1000], "Casamiento"),
      alquiler("a2", "c3", [it("p1", "Subir el ruedo 3 cm", true)], "listo", d(2), d(5), 3200, [1200], "Casamiento"),
      alquiler("a3", "c4", [it("p4", "Acortar las mangas 1 cm"), it("p5")], "reservado", d(0), d(3), 3500, [1500], "Graduación"),
      alquiler("a4", "c9", [it("p11"), it("p31"), it("g2")], "retirado", d(-3), p, 3300, [1000, 2300], "Quince", "Muestra de perfume"),
      alquiler("a5", "c13", [it("p3")], "retirado", d(-6), d(-2), 2500, [1000, 1500], "Cumpleaños"),
      alquiler("a6", "c10", [it("p7", "Subir el ruedo del pantalón", true)], "retirado", d(-2), d(0), 1800, [800], "Comunión", "Caramelos para los chicos", "Tomás (8 años)"),
      alquiler("a7", "c7", [it("p9"), it("p10")], "retirado", d(-1), p, 3600, [1500, 2100], "Casamiento"),
      alquiler("a8", "c14", [it("p6", "Subir el ruedo y ajustar los breteles")], "reservado", d(4), d(7), 1500, [500], "Comunión", null, "Julieta (9 años)"),
      // Alquiler anterior de Valentina (ya devuelto): recibió un regalo, para ver el aviso de "regalos anteriores".
      alquiler("a9", "c5", [it("p16")], "devuelto", d(-60), d(-56), 2800, [1000, 1800], "Casamiento", "Muestra de perfume"),
      // Lucía no vino a retirar ayer: su vestido está pronto en la trastienda (mensaje "No vino a retirar").
      alquiler("a10", "c1", [it("p17", "Ajustar los breteles", true)], "listo", d(-1), d(4), 2600, [800], "Cumpleaños"),
    ];
    // El estado de cada prenda sale de su alquiler activo.
    for (const a of alquileres) {
      if (!["reservado", "listo", "retirado"].includes(a.estado)) continue;
      for (const i of a.items) if (!prenda(i.prenda).generico) prenda(i.prenda).estado = a.estado === "retirado" ? "alquilada" : "en_trastienda";
    }

    // Registro de avisos (como la tabla avisos): este se mandó ayer.
    const avisos = [{ tipo: "prenda_lista", referencia: "a1", paraDia: d(-1), estado: "enviado", quien: "Nazarena", hora: "17:05", texto: "" },
      { tipo: "prenda_lista", referencia: "a10", paraDia: d(-3), estado: "enviado", quien: "María", hora: "11:20", texto: "" }];

    const plantillas = {
      confirmacion_prueba: { titulo: "Confirmación de prueba", texto: "Hola {nombre}, te escribe {quien}, de Sastrería Taya. Te confirmo tu prueba de vestuario {dia} a las {hora}, en calle Rivera. Si no podés venir, avisame por acá y la cambiamos." },
      recordatorio_prueba: { titulo: "Recordatorio de prueba", texto: "Hola {nombre}, ¿cómo estás? Te escribe {quien}, de Sastrería Taya. Te recuerdo que {dia} a las {hora} te esperamos para tu prueba en calle Rivera. Si no podés venir, avisame por acá y lo cambiamos." },
      prenda_lista: { titulo: "Prenda lista para retirar", texto: "Hola {nombre}, te escribe {quien}, de Sastrería Taya. Ya está todo pronto para que retires {tu_prenda}, con los ajustes hechos. Tenemos agendado el retiro para {retiro}. Te esperamos de lunes a sábado, de 10 a 12 y de 16 a 19:30." },
      recordatorio_devolucion: { titulo: "Recordatorio de devolución", texto: "Hola {nombre}, ¿cómo estuvo la fiesta? Te escribe {quien}, de Sastrería Taya. Te recuerdo que {dia} es el día para devolver {tu_prenda}. Cualquier cosa, escribime." },
      devolucion_atrasada: { titulo: "Devolución atrasada", texto: "Hola {nombre}, te escribe {quien}, de Sastrería Taya. Todavía no recibimos {tu_prenda}. La devolución era {dia}. ¿Cuándo te queda bien pasar por el local?" },
      retiro_atrasado: { titulo: "No vino a retirar", texto: "Hola {nombre}, te escribe {quien}, de Sastrería Taya. Ya está todo pronto para que retires {tu_prenda}: tenías el retiro agendado para {dia}. ¿Cuándo te queda bien pasar? Te esperamos de lunes a sábado, de 10 a 12 y de 16 a 19:30." },
      agradecimiento: { titulo: "Gracias por elegirnos", texto: "Hola {nombre}, te escribe {quien}, de Sastrería Taya. Gracias por elegirnos para vestirte en un gran momento. Esperamos que lo hayas disfrutado. ¡Te esperamos cuando quieras!" },
    };

    return { version: 7, clientas, prendas, pruebas, alquileres, avisos, textos: {}, plantillas };
  };
})();
