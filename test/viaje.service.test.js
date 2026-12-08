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

const STATE = {};

function reiniciar() {
  STATE.viajes = {};
  STATE.pasajeros = { 90: { id: 100 } };
  STATE.conductores = { 50: { id: 5 }, 60: { id: 6 } };
  STATE.vehiculos = { 30: { id: 30 } };
  STATE.horarios = { 8: { id: 8 } };
  STATE.ocupado = null;
  STATE.enCurso = null;
  STATE.vehiculoEnViaje = {};
  STATE.otroViajeDelConductor = null;
  STATE.inscritos = 0;
  STATE.llamadas = [];
}

const registrar = (nombre, ...args) => STATE.llamadas.push([nombre, ...args]);
const llamadas = (nombre) => STATE.llamadas.filter(([n]) => n === nombre).map(([, ...a]) => a);

injectar("../src/repositories/pasajero.repository", {
  obtenerPorUsuario: async (usuarioId) => STATE.pasajeros[usuarioId] ?? null,
});

injectar("../src/repositories/conductor.repository", {
  obtenerPorUsuario: async (usuarioId) => STATE.conductores[usuarioId] ?? null,
  obtenerPorId: async (id) =>
    Object.values(STATE.conductores).find((c) => c.id === id) ?? null,
  actualizarEstado: async (id, estadoId) => registrar("conductorEstado", id, estadoId),
});

injectar("../src/repositories/vehiculo.repository", {
  obtenerPorId: async (id) => STATE.vehiculos[id] ?? null,
  actualizarVehiculo: async (id, datos) => registrar("vehiculo", id, datos.estadoId),
});

injectar("../src/repositories/horario.repository", {
  obtenerPorId: async (id) => STATE.horarios[id] ?? null,
});

injectar("../src/repositories/ruta.repository", {});

injectar("../src/repositories/viaje.repository", {
  obtenerPorId: async (id) => {
    registrar("leerCompleto", id);
    return STATE.viajes[id] ?? null;
  },
  obtenerPorIdSimple: async (id) => STATE.viajes[id] ?? null,
  obtenerEnCursoPorPasajero: async () => STATE.enCurso,
  obtenerPorConductorYHorario: async () => STATE.ocupado,
  contarPasajeros: async () => STATE.inscritos,
  obtenerActivoPorConductor: async (conductorId, exceptoViajeId) => {
    registrar("otroViaje", conductorId, exceptoViajeId);
    return STATE.otroViajeDelConductor;
  },
  obtenerActivoPorVehiculo: async (vehiculoId) => STATE.vehiculoEnViaje[vehiculoId] ?? null,
  agregarPasajero: async (viajeId, pasajeroId) => registrar("agregar", viajeId, pasajeroId),
  eliminarPasajero: async (viajeId, pasajeroId) => registrar("eliminar", viajeId, pasajeroId),
  crearViaje: async (datos) => {
    registrar("crear", { ...datos });
    STATE.viajes[200] = { id: 200, ...datos };
    return STATE.viajes[200];
  },
  actualizarViaje: async (id, datos) => {
    registrar("actualizar", id, { ...datos });
    return { ...STATE.viajes[id], ...datos };
  },
});

const viajeService = require("../src/services/viaje.service");
const {
  ESTADOS_VIAJE,
  ESTADOS_VEHICULO,
  ESTADOS_CONDUCTOR,
} = require("../src/config/estados");

function viaje(datos = {}) {
  const v = {
    id: 1,
    estadoId: ESTADOS_VIAJE.BUSCANDO,
    conductorId: null,
    vehiculoId: null,
    horarioId: null,
    vehiculo: { capacidadPasajeros: 4 },
    pasajeros: [],
    ...datos,
  };
  STATE.viajes[v.id] = v;
  return v;
}

test.beforeEach(reiniciar);

test("unirse exige perfil de pasajero", async () => {
  viaje();
  await assert.rejects(() => viajeService.unirseAViaje(1, 999), /PASAJERO_SIN_PERFIL/);
});

test("unirse a un viaje inexistente falla", async () => {
  await assert.rejects(() => viajeService.unirseAViaje(1, 90), /VIAJE_NO_ENCONTRADO/);
});

test("unirse solo se permite en viajes aceptados", async () => {
  for (const estado of ["BUSCANDO", "EN_CURSO"]) {
    viaje({ estadoId: ESTADOS_VIAJE[estado] });
    await assert.rejects(() => viajeService.unirseAViaje(1, 90), /VIAJE_NO_DISPONIBLE/);
  }
});

test("unirse dos veces al mismo viaje falla", async () => {
  viaje({ estadoId: ESTADOS_VIAJE.ACEPTADO, pasajeros: [{ pasajeroId: 100 }] });
  await assert.rejects(() => viajeService.unirseAViaje(1, 90), /YA_ES_PASAJERO/);
});

test("un pasajero con un viaje en curso no puede unirse a otro", async () => {
  viaje({ estadoId: ESTADOS_VIAJE.ACEPTADO });
  STATE.enCurso = { id: 9 };
  await assert.rejects(() => viajeService.unirseAViaje(1, 90), /PASAJERO_EN_VIAJE/);
  assert.equal(llamadas("agregar").length, 0);
});

test("bajarse de un viaje donde no se es pasajero falla", async () => {
  viaje();
  await assert.rejects(() => viajeService.bajarseDeViaje(1, 90), /NO_ES_PASAJERO/);
});

test("bajarse elimina al pasajero del viaje", async () => {
  viaje({ pasajeros: [{ pasajeroId: 100 }] });
  await viajeService.bajarseDeViaje(1, 90);
  assert.deepEqual(llamadas("eliminar"), [[1, 100]]);
});

for (const estado of ["EN_CURSO", "FINALIZADO", "CANCELADO"]) {
  test(`no se puede bajar de un viaje ${estado.toLowerCase()}`, async () => {
    viaje({ estadoId: ESTADOS_VIAJE[estado], pasajeros: [{ pasajeroId: 100 }] });
    await assert.rejects(() => viajeService.bajarseDeViaje(1, 90), /VIAJE_NO_PERMITE_BAJARSE/);
    assert.equal(llamadas("eliminar").length, 0);
  });
}

test("bajarse de un viaje aceptado libera el cupo", async () => {
  viaje({ estadoId: ESTADOS_VIAJE.ACEPTADO, pasajeros: [{ pasajeroId: 100 }] });
  await viajeService.bajarseDeViaje(1, 90);
  assert.deepEqual(llamadas("eliminar"), [[1, 100]]);
});

test("crear un viaje rechaza un precio negativo", async () => {
  await assert.rejects(
    () => viajeService.crearViaje({ rutaId: 1, precioEstimado: -5 }),
    /PRECIO_INVALIDO/,
  );
});

test("crear un viaje rechaza un horario inexistente", async () => {
  await assert.rejects(
    () => viajeService.crearViaje({ rutaId: 1, horarioId: 77 }),
    /HORARIO_NO_ENCONTRADO/,
  );
});

test("crear un viaje inscribe al pasajero que lo solicita", async () => {
  await viajeService.crearViaje({ rutaId: 1, horarioId: 8, precioEstimado: "8500", pasajeroId: 90 });
  const [[datos]] = llamadas("crear");
  assert.equal(datos.precioEstimado, 8500);
  assert.equal("pasajeroId" in datos, false);
  assert.deepEqual(llamadas("agregar"), [[200, 100]]);
});

test("editar un viaje finalizado lo reabre buscando conductor", async () => {
  viaje({ estadoId: ESTADOS_VIAJE.FINALIZADO, conductorId: 5, vehiculoId: 30 });
  await viajeService.actualizarViaje(1, { precioEstimado: 9000 });
  const [[, datos]] = llamadas("actualizar");
  assert.equal(datos.estadoId, ESTADOS_VIAJE.BUSCANDO);
  assert.equal(datos.conductorId, null);
  assert.deepEqual(llamadas("vehiculo"), [[30, ESTADOS_VEHICULO.EN_TERMINAL]]);
});

test("asignar otro conductor acepta el viaje y libera al anterior", async () => {
  viaje({ conductorId: 5, vehiculoId: 30, horarioId: 8 });
  await viajeService.actualizarViaje(1, { conductorId: 60 });
  const [[, datos]] = llamadas("actualizar");
  assert.equal(datos.conductorId, 6);
  assert.equal(datos.estadoId, ESTADOS_VIAJE.ACEPTADO);
  assert.deepEqual(llamadas("vehiculo"), [[30, ESTADOS_VEHICULO.PROXIMO]]);
  assert.deepEqual(llamadas("conductorEstado"), [[5, ESTADOS_CONDUCTOR.DISPONIBLE]]);
});

test("asignar un conductor ocupado en el horario no toca el vehículo", async () => {
  viaje({ vehiculoId: 30, horarioId: 8 });
  STATE.ocupado = { id: 9 };
  await assert.rejects(
    () => viajeService.actualizarViaje(1, { conductorId: 60 }),
    /CONDUCTOR_OCUPADO_EN_HORARIO/,
  );
  assert.equal(llamadas("vehiculo").length, 0);
  assert.equal(llamadas("actualizar").length, 0);
});

test("quitar el conductor devuelve el viaje a buscando", async () => {
  viaje({ estadoId: ESTADOS_VIAJE.ACEPTADO, conductorId: 5, vehiculoId: 30 });
  await viajeService.actualizarViaje(1, { conductorId: null });
  const [[, datos]] = llamadas("actualizar");
  assert.equal(datos.conductorId, null);
  assert.equal(datos.estadoId, ESTADOS_VIAJE.BUSCANDO);
  assert.deepEqual(llamadas("conductorEstado"), [[5, ESTADOS_CONDUCTOR.DISPONIBLE]]);
});

test("un estado inexistente se rechaza", async () => {
  viaje();
  await assert.rejects(() => viajeService.actualizarEstado(1, 99), /ESTADO_NO_VALIDO/);
});

test("una transición fuera de la tabla se rechaza", async () => {
  viaje();
  await assert.rejects(
    () => viajeService.actualizarEstado(1, ESTADOS_VIAJE.FINALIZADO),
    /TRANSICION_ESTADO_NO_VALIDA/,
  );
});

test("aceptar exige un conductor", async () => {
  viaje();
  await assert.rejects(
    () => viajeService.actualizarEstado(1, ESTADOS_VIAJE.ACEPTADO),
    /SE_REQUIERE_CONDUCTOR/,
  );
});

test("aceptar con un vehículo inexistente falla sin cambiar nada", async () => {
  viaje();
  await assert.rejects(
    () => viajeService.actualizarEstado(1, ESTADOS_VIAJE.ACEPTADO, 50, 404),
    /VEHICULO_NO_ENCONTRADO/,
  );
  assert.equal(llamadas("actualizar").length, 0);
});

test("aceptar con vehículo asigna conductor y vehículo", async () => {
  viaje({ horarioId: 8 });
  await viajeService.actualizarEstado(1, ESTADOS_VIAJE.ACEPTADO, 50, 30);
  const [[, datos]] = llamadas("actualizar");
  assert.deepEqual(datos, {
    estadoId: ESTADOS_VIAJE.ACEPTADO,
    conductorId: 5,
    vehiculoId: 30,
  });
  assert.deepEqual(llamadas("vehiculo"), [[30, ESTADOS_VEHICULO.PROXIMO]]);
});

test("aceptar en un horario donde el conductor ya tiene viaje falla", async () => {
  viaje({ horarioId: 8 });
  STATE.ocupado = { id: 9 };
  await assert.rejects(
    () => viajeService.actualizarEstado(1, ESTADOS_VIAJE.ACEPTADO, 50, 30),
    /CONDUCTOR_OCUPADO_EN_HORARIO/,
  );
  assert.equal(llamadas("vehiculo").length, 0);
});

test("aceptar con un vehículo que ya está en otro viaje falla sin cambiar nada", async () => {
  viaje();
  STATE.vehiculoEnViaje[30] = { id: 7 };
  await assert.rejects(
    () => viajeService.actualizarEstado(1, ESTADOS_VIAJE.ACEPTADO, 50, 30),
    /VEHICULO_OCUPADO/,
  );
  assert.equal(llamadas("actualizar").length, 0);
  assert.equal(llamadas("vehiculo").length, 0);
});

test("aceptar sin elegir vehículo revisa el que ya traía el viaje", async () => {
  viaje({ vehiculoId: 30 });
  STATE.vehiculoEnViaje[30] = { id: 7 };
  await assert.rejects(
    () => viajeService.actualizarEstado(1, ESTADOS_VIAJE.ACEPTADO, 50),
    /VEHICULO_OCUPADO/,
  );
  assert.equal(llamadas("actualizar").length, 0);
});

test("iniciar pone el vehículo en ruta y conserva al conductor", async () => {
  viaje({ estadoId: ESTADOS_VIAJE.ACEPTADO, conductorId: 5, vehiculoId: 30 });
  await viajeService.actualizarEstado(1, ESTADOS_VIAJE.EN_CURSO);
  const [[, datos]] = llamadas("actualizar");
  assert.deepEqual(datos, { estadoId: ESTADOS_VIAJE.EN_CURSO });
  assert.deepEqual(llamadas("vehiculo"), [[30, ESTADOS_VEHICULO.EN_RUTA]]);
  assert.equal(llamadas("conductorEstado").length, 0);
});

test("finalizar libera al conductor y devuelve el vehículo a la terminal", async () => {
  viaje({ estadoId: ESTADOS_VIAJE.EN_CURSO, conductorId: 5, vehiculoId: 30 });
  await viajeService.actualizarEstado(1, ESTADOS_VIAJE.FINALIZADO);
  const [[, datos]] = llamadas("actualizar");
  assert.deepEqual(datos, { estadoId: ESTADOS_VIAJE.FINALIZADO, conductorId: null });
  assert.deepEqual(llamadas("vehiculo"), [[30, ESTADOS_VEHICULO.EN_TERMINAL]]);
  assert.deepEqual(llamadas("conductorEstado"), [[5, ESTADOS_CONDUCTOR.DISPONIBLE]]);
});

test("finalizar no libera al conductor si tiene otro viaje activo", async () => {
  viaje({ estadoId: ESTADOS_VIAJE.EN_CURSO, conductorId: 5, vehiculoId: 30 });
  STATE.otroViajeDelConductor = { id: 2 };
  await viajeService.actualizarEstado(1, ESTADOS_VIAJE.FINALIZADO);
  assert.deepEqual(llamadas("otroViaje"), [[5, 1]]);
  assert.equal(llamadas("conductorEstado").length, 0);
});

test("reasignar no libera al conductor anterior si tiene otro viaje activo", async () => {
  viaje({ conductorId: 5, vehiculoId: 30, horarioId: 8 });
  STATE.otroViajeDelConductor = { id: 2 };
  await viajeService.actualizarViaje(1, { conductorId: 60 });
  assert.deepEqual(llamadas("otroViaje"), [[5, 1]]);
  assert.equal(llamadas("conductorEstado").length, 0);
});

test("cancelar un viaje sin conductor no libera a nadie", async () => {
  viaje();
  await viajeService.actualizarEstado(1, ESTADOS_VIAJE.CANCELADO);
  assert.equal(llamadas("conductorEstado").length, 0);
});

test("la lista de viajes conserva el filtro por estado", () => {
  const viajeSchema = require("../src/schemas/viaje.schema");
  const resultado = viajeSchema.listar.parse({ paginaActual: "2", estadoId: "3", otro: "x" });
  assert.deepEqual(resultado, { paginaActual: 2, estadoId: [3] });
  assert.equal(viajeSchema.listar.safeParse({ estadoId: "abc" }).success, false);
});

test("la lista de viajes acepta varios estados separados por coma", () => {
  const viajeSchema = require("../src/schemas/viaje.schema");
  assert.deepEqual(viajeSchema.listar.parse({ estadoId: "4,5" }).estadoId, [4, 5]);
  assert.equal(viajeSchema.listar.safeParse({ estadoId: "4,,5" }).success, false);
  assert.equal(viajeSchema.listar.safeParse({ estadoId: "0" }).success, false);
});

test("aceptar con un vehículo que no alcanza para los inscritos falla sin cambiar nada", async () => {
  viaje();
  STATE.vehiculos[30] = { id: 30, capacidadPasajeros: 2 };
  STATE.inscritos = 3;
  await assert.rejects(
    () => viajeService.actualizarEstado(1, ESTADOS_VIAJE.ACEPTADO, 50, 30),
    /VEHICULO_SIN_PUESTOS/,
  );
  assert.equal(llamadas("actualizar").length, 0);
  assert.equal(llamadas("vehiculo").length, 0);
});

test("aceptar con un vehículo que alcanza para los inscritos funciona", async () => {
  viaje();
  STATE.vehiculos[30] = { id: 30, capacidadPasajeros: 3 };
  STATE.inscritos = 3;
  await viajeService.actualizarEstado(1, ESTADOS_VIAJE.ACEPTADO, 50, 30);
  assert.equal(llamadas("actualizar").length, 1);
});

test("cambiar de estado devuelve el viaje completo, no solo la fila actualizada", async () => {
  viaje({ estadoId: ESTADOS_VIAJE.ACEPTADO, conductorId: 5, vehiculoId: 30 });
  await viajeService.actualizarEstado(1, ESTADOS_VIAJE.EN_CURSO);
  assert.deepEqual(llamadas("leerCompleto"), [[1]]);
});
