require("./setup-env");
const test = require("node:test");
const assert = require("node:assert/strict");

const injectar = (ruta, exports) => {
  const absolute = require.resolve(ruta);
  require.cache[absolute] = {
    id: absolute,
    filename: absolute,
    loaded: true,
    exports,
  };
};

const publicaciones = [];
const guardadas = [];
const pushes = [];
let pushFalla = false;

injectar("../src/services/pushToken.service", {
  enviarAUsuario: async (usuarioId, contenido) => {
    pushes.push({ usuarioId, contenido });
    if (pushFalla) throw new Error("EXPO_PUSH_HTTP_500");
    return { enviados: 1, desactivados: 0 };
  },
});

injectar("../src/services/tiempo-real.service", {
  publicarAUsuario: (usuarioId, tipo, payload) => {
    publicaciones.push({ usuarioId, tipo, payload });
    return 1;
  },
});

injectar("../src/repositories/notificacion.repository", {
  crear: async (datos) => {
    const fecha = new Date("2026-11-18T12:00:00.000Z");
    const notificacion = {
      id: guardadas.length + 1,
      leida: false,
      createdAt: fecha,
      updatedAt: fecha,
      ...datos,
    };
    guardadas.push(notificacion);
    return notificacion;
  },
  listarPorUsuarioPaginado: async (usuarioId, soloNoLeidas, limit, offset) => {
    const propias = guardadas.filter(
      (n) => n.usuarioId === Number(usuarioId) && (!soloNoLeidas || !n.leida),
    );
    return { count: propias.length, rows: propias.slice(offset, offset + limit) };
  },
  listarPorUsuario: async (usuarioId, soloNoLeidas) =>
    guardadas.filter(
      (n) => n.usuarioId === Number(usuarioId) && (!soloNoLeidas || !n.leida),
    ),
  contarNoLeidas: async (usuarioId) =>
    guardadas.filter((n) => n.usuarioId === Number(usuarioId) && !n.leida).length,
  marcarLeida: async (id, usuarioId) => {
    const notificacion = guardadas.find(
      (n) => n.id === Number(id) && n.usuarioId === Number(usuarioId),
    );
    if (!notificacion) return null;
    notificacion.leida = true;
    return notificacion;
  },
});

const notificacionService = require("../src/services/notificacion.service");

test("crear persiste la notificación y la difunde al usuario correcto", async () => {
  const creada = await notificacionService.crear({
    usuarioId: 7,
    viajeId: 12,
    tipo: "viaje_estado",
    titulo: "Actualización de tu viaje",
    mensaje: "El viaje está en curso.",
    datos: { estadoId: 3 },
  });

  assert.equal(creada.usuarioId, 7);
  assert.deepEqual(creada.datos, { estadoId: 3 });
  assert.equal(creada.leida, false);
  assert.equal(publicaciones.at(-1).usuarioId, 7);
  assert.equal(publicaciones.at(-1).tipo, "notificacion");
});

test("listar convierte datos serializados y respeta el filtro de no leídas", async () => {
  await notificacionService.crear({
    usuarioId: 8,
    tipo: "viaje_estado",
    titulo: "Aviso",
    mensaje: "Mensaje de prueba",
    datos: { origen: "backend" },
  });

  const todas = await notificacionService.listar(8);
  assert.ok(todas.length >= 1);
  assert.deepEqual(todas.at(-1).datos, { origen: "backend" });

  const noLeidas = await notificacionService.listar(8, true);
  assert.equal(noLeidas.length, todas.filter((n) => !n.leida).length);
});

test("marcarLeida no permite modificar una notificación de otro usuario", async () => {
  const propia = await notificacionService.crear({
    usuarioId: 9,
    tipo: "viaje_estado",
    titulo: "Aviso",
    mensaje: "Sólo para el usuario 9",
  });

  await assert.rejects(
    () => notificacionService.marcarLeida(propia.id, 10),
    /NOTIFICACION_NO_ENCONTRADA/,
  );

  const marcada = await notificacionService.marcarLeida(propia.id, 9);
  assert.equal(marcada.leida, true);
});

test("un cambio de estado avisa a participantes, nunca al actor", async () => {
  const antes = guardadas.length;
  const viaje = {
    id: 12,
    conductor: { usuario: { id: 2 } },
    pasajeros: [
      { pasajero: { usuario: { id: 7 } } },
      { pasajero: { usuario: { id: 8 } } },
    ],
  };

  const creadas = await notificacionService.notificarCambioEstadoViaje(
    viaje,
    3,
    7,
  );

  assert.equal(creadas.length, 2);
  assert.deepEqual(
    creadas.map((n) => n.usuarioId).sort(),
    [2, 8],
  );
  assert.equal(guardadas.length, antes + 2);
  assert.ok(creadas.every((n) => n.viajeId === 12 && n.tipo === "viaje_estado"));
});

test("un pasajero nuevo avisa únicamente al conductor del viaje", async () => {
  const viaje = {
    id: 13,
    conductor: { usuario: { id: 2 } },
    pasajeros: [{ pasajero: { usuario: { id: 7 } } }],
  };

  const creadas = await notificacionService.notificarNuevoPasajero(viaje, 7);
  assert.equal(creadas.length, 1);
  assert.equal(creadas[0].usuarioId, 2);
  assert.equal(creadas[0].tipo, "viaje_pasajero");
});

test("con el viaje anterior también avisa a quien dejó de participar", async () => {
  const anterior = {
    id: 12,
    conductor: { usuario: { id: 2 } },
    pasajeros: [{ pasajero: { usuario: { id: 7 } } }],
  };
  const actual = { id: 12, conductor: null, pasajeros: anterior.pasajeros };

  const creadas = await notificacionService.notificarCambioEstadoViaje(actual, 5, 99, anterior);

  assert.deepEqual(creadas.map((n) => n.usuarioId).sort(), [2, 7]);
});

test("crear envía el push con el viaje para que el celular abra su detalle", async () => {
  pushes.length = 0;

  const creada = await notificacionService.crear({
    usuarioId: 8,
    viajeId: 15,
    tipo: "viaje_pasajero",
    titulo: "Nuevo pasajero en tu viaje",
    mensaje: "Un pasajero se unió a tu viaje.",
  });

  assert.deepEqual(pushes, [
    {
      usuarioId: 8,
      contenido: {
        titulo: "Nuevo pasajero en tu viaje",
        mensaje: "Un pasajero se unió a tu viaje.",
        datos: { notificacionId: creada.id, viajeId: 15, tipo: "viaje_pasajero" },
      },
    },
  ]);
});

test("crear guarda la notificación aunque falle el envío push", async () => {
  pushes.length = 0;
  pushFalla = true;
  const avisos = [];
  const avisoOriginal = console.warn;
  console.warn = (...args) => avisos.push(args.join(" "));

  try {
    const creada = await notificacionService.crear({
      usuarioId: 9,
      tipo: "general",
      titulo: "Aviso",
      mensaje: "Mensaje de prueba.",
    });
    await new Promise((resolver) => setImmediate(resolver));

    assert.equal(creada.usuarioId, 9);
    assert.equal(pushes.length, 1);
    assert.ok(avisos.some((aviso) => aviso.includes("no se pudo enviar el push")));
  } finally {
    console.warn = avisoOriginal;
    pushFalla = false;
  }
});

test("las notificaciones se pueden pedir por páginas", async () => {
  const usuarioId = 9090;
  for (let i = 0; i < 3; i += 1) {
    await notificacionService.crear({ usuarioId, tipo: "general", titulo: `Aviso ${i}`, mensaje: "Mensaje" });
  }

  const primera = await notificacionService.listarPaginado(usuarioId, false, 1, "2");
  assert.equal(primera.data.length, 2);
  assert.equal(primera.paginacion.totalRegistros, 3);
  assert.equal(primera.paginacion.tienePaginaSiguiente, true);

  const segunda = await notificacionService.listarPaginado(usuarioId, false, 2, "2");
  assert.equal(segunda.data.length, 1);
  assert.equal(segunda.paginacion.tienePaginaSiguiente, false);
});
