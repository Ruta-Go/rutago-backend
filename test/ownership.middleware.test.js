require("./setup-env");
const test = require("node:test");
const assert = require("node:assert/strict");
const { ROLES } = require("../src/config/roles");
const { ESTADOS_VIAJE } = require("../src/config/estados");

const datos = {
  conductor: { id: 3, usuarioId: 7 },
  entidad: { id: 5, usuarioId: 9 },
  vehiculo: { id: 11, entidadId: 5 },
  viaje: { id: 21, conductorId: 3, estadoId: 2 },
  hayInscripcion: true,
};

const falsoModelo = (valor) => ({
  findOne: async () => valor,
  findByPk: async () => valor,
});

const rutaModelos = require.resolve("../src/models");
require.cache[rutaModelos] = {
  id: rutaModelos,
  filename: rutaModelos,
  loaded: true,
  exports: {
    Conductor: {
      findOne: async (opciones) => {
        const usuarioId = opciones?.where?.usuarioId;
        return Number(usuarioId) === datos.conductor.usuarioId
          ? datos.conductor
          : null;
      },
      findByPk: async () => datos.conductor,
    },
    Entidad: falsoModelo(datos.entidad),
    Pasajero: falsoModelo({ id: 4, usuarioId: 7 }),
    Viaje: { findOne: async () => datos.viaje, findByPk: async () => datos.viaje },
    ViajePasajero: { findOne: async () => datos.hayInscripcion },
    Vehiculo: falsoModelo(datos.vehiculo),
  },
};

const ownership = require("../src/middlewares/ownership.middleware");

const crearContexto = (req) => {
  const resultado = { codigo: 200, cuerpo: null, siguiente: false };
  const res = {
    status(codigo) {
      resultado.codigo = codigo;
      return this;
    },
    json(cuerpo) {
      resultado.cuerpo = cuerpo;
      return this;
    },
  };
  return {
    resultado,
    req,
    res,
    next: () => {
      resultado.siguiente = true;
    },
  };
};

test("un conductor no puede cambiar el estado de otro conductor", async () => {
  const ctx = crearContexto({
    params: { id: "99" },
    usuario: { id: 7, rolId: ROLES.CONDUCTOR },
  });
  await ownership.conductorPropio(ctx.req, ctx.res, ctx.next);
  assert.equal(ctx.resultado.codigo, 403);
  assert.equal(ctx.resultado.siguiente, false);
});

test("un conductor sí puede cambiar su propio estado", async () => {
  const ctx = crearContexto({
    params: { id: "3" },
    usuario: { id: 7, rolId: ROLES.CONDUCTOR },
  });
  await ownership.conductorPropio(ctx.req, ctx.res, ctx.next);
  assert.equal(ctx.resultado.siguiente, true);
});

test("el administrador no está limitado por propiedad", async () => {
  const ctx = crearContexto({
    params: { id: "99" },
    usuario: { id: 1, rolId: ROLES.ADMIN },
  });
  await ownership.conductorPropio(ctx.req, ctx.res, ctx.next);
  assert.equal(ctx.resultado.siguiente, true);
});

test("una entidad no puede crear vehículos para otra entidad", async () => {
  const ctx = crearContexto({
    body: { entidadId: 999, placa: "ABC123" },
    usuario: { id: 9, rolId: ROLES.ENTIDAD },
  });
  await ownership.vehiculoEntidadCreacion(ctx.req, ctx.res, ctx.next);
  assert.equal(ctx.resultado.siguiente, true);
  assert.equal(ctx.req.body.entidadId, 5);
});

test("un pasajero no puede consultar el perfil de otro usuario", async () => {
  const ctx = crearContexto({
    params: { usuarioId: "8" },
    usuario: { id: 7, rolId: ROLES.PASAJERO },
  });
  await ownership.pasajeroPropio(ctx.req, ctx.res, ctx.next);
  assert.equal(ctx.resultado.codigo, 403);
});

test("sólo el conductor asignado puede iniciar un viaje", async () => {
  const ctx = crearContexto({
    params: { id: "21" },
    usuario: { id: 8, rolId: ROLES.CONDUCTOR },
  });
  await ownership.viajeDelConductor(ctx.req, ctx.res, ctx.next);
  assert.equal(ctx.resultado.codigo, 403);
});

test("un pasajero no puede cancelar un viaje, aunque esté inscrito", async () => {
  const ctx = crearContexto({
    params: { id: "21" },
    usuario: { id: 7, rolId: ROLES.PASAJERO },
  });
  await ownership.viajeCancelable(ctx.req, ctx.res, ctx.next);
  assert.equal(ctx.resultado.codigo, 403);
  assert.equal(ctx.resultado.siguiente, false);
});

test("el conductor asignado sí puede cancelar su viaje", async () => {
  const ctx = crearContexto({
    params: { id: "21" },
    usuario: { id: 7, rolId: ROLES.CONDUCTOR },
  });
  await ownership.viajeCancelable(ctx.req, ctx.res, ctx.next);
  assert.equal(ctx.resultado.siguiente, true);
});

const verDetalle = async (usuario, viaje, hayInscripcion = false) => {
  const antes = { viaje: datos.viaje, hayInscripcion: datos.hayInscripcion };
  datos.viaje = viaje;
  datos.hayInscripcion = hayInscripcion;
  try {
    const ctx = crearContexto({ params: { id: "21" }, usuario });
    await ownership.viajeVisible(ctx.req, ctx.res, ctx.next);
    return ctx.resultado;
  } finally {
    Object.assign(datos, antes);
  }
};

const conductor = { id: 7, rolId: ROLES.CONDUCTOR };
const otroConductor = { id: 8, rolId: ROLES.CONDUCTOR };
const pasajero = { id: 7, rolId: ROLES.PASAJERO };
const viajeEnCurso = { id: 21, conductorId: 3, estadoId: ESTADOS_VIAJE.EN_CURSO };

test("el detalle de viaje: el administrador ve cualquiera", async () => {
  const r = await verDetalle({ id: 1, rolId: ROLES.ADMIN }, viajeEnCurso);
  assert.equal(r.siguiente, true);
});

test("el detalle de viaje: el conductor asignado lo ve y otro conductor no", async () => {
  assert.equal((await verDetalle(conductor, viajeEnCurso)).siguiente, true);
  const r = await verDetalle(otroConductor, viajeEnCurso);
  assert.equal(r.siguiente, false);
  assert.equal(r.codigo, 404);
});

test("el detalle de viaje: un conductor ve los viajes buscando conductor", async () => {
  const buscando = { id: 21, conductorId: null, estadoId: ESTADOS_VIAJE.BUSCANDO };
  assert.equal((await verDetalle(otroConductor, buscando)).siguiente, true);
});

test("el detalle de viaje: el pasajero inscrito lo ve y uno ajeno no", async () => {
  assert.equal((await verDetalle(pasajero, viajeEnCurso, true)).siguiente, true);
  const r = await verDetalle(pasajero, viajeEnCurso, false);
  assert.equal(r.siguiente, false);
  assert.equal(r.codigo, 404);
});

test("el detalle de viaje: un pasajero ve los viajes a los que aún puede unirse", async () => {
  for (const estadoId of [ESTADOS_VIAJE.BUSCANDO, ESTADOS_VIAJE.ACEPTADO]) {
    const r = await verDetalle(pasajero, { id: 21, conductorId: 3, estadoId });
    assert.equal(r.siguiente, true, `estado ${estadoId}`);
  }
});

test("el detalle de viaje: una entidad o un viaje inexistente responden 404", async () => {
  assert.equal((await verDetalle({ id: 9, rolId: ROLES.ENTIDAD }, viajeEnCurso)).codigo, 404);
  assert.equal((await verDetalle(conductor, null)).codigo, 404);
});
