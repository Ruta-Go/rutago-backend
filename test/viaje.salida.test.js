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

const STATE = {
  viajes: {},
  eliminados: [],
};

injectar("../src/repositories/pasajero.repository", {
  obtenerPorUsuario: async (usuarioId) => ({ id: Number(usuarioId) + 10 }),
});

injectar("../src/repositories/viaje.repository", {
  obtenerPorId: async (viajeId) => STATE.viajes[viajeId] ?? null,
  eliminarPasajero: async (viajeId, pasajeroId) => {
    STATE.eliminados.push({ viajeId, pasajeroId });
  },
});

const viajeService = require("../src/services/viaje.service");
const { ESTADOS_VIAJE } = require("../src/config/estados");

const cancelaciones = [];
viajeService.actualizarEstado = async (viajeId, estadoId) => {
  cancelaciones.push({ viajeId, estadoId });
  return { id: viajeId, estadoId };
};

function viaje({ estadoId, conductorId = null, pasajeros }) {
  return {
    id: 7,
    estadoId,
    conductorId,
    pasajeros: pasajeros.map((pasajeroId) => ({ pasajeroId })),
  };
}

function reiniciar(datosViaje) {
  STATE.viajes[7] = viaje(datosViaje);
  STATE.eliminados = [];
  cancelaciones.length = 0;
}

test("el único pasajero que sale de una solicitud sin conductor la cancela", async () => {
  reiniciar({ estadoId: ESTADOS_VIAJE.BUSCANDO, pasajeros: [100] });

  const resultado = await viajeService.bajarseDeViaje(7, 90);

  assert.deepEqual(STATE.eliminados, [{ viajeId: 7, pasajeroId: 100 }]);
  assert.deepEqual(cancelaciones, [{ viajeId: 7, estadoId: ESTADOS_VIAJE.CANCELADO }]);
  assert.equal(resultado.estadoId, ESTADOS_VIAJE.CANCELADO);
});

test("si hay otros pasajeros, salir no cancela la solicitud", async () => {
  reiniciar({ estadoId: ESTADOS_VIAJE.BUSCANDO, pasajeros: [100, 101] });

  await viajeService.bajarseDeViaje(7, 90);

  assert.equal(STATE.eliminados.length, 1);
  assert.equal(cancelaciones.length, 0);
});

test("salir de un viaje con conductor no lo cancela aunque quede sin pasajeros", async () => {
  reiniciar({ estadoId: ESTADOS_VIAJE.ACEPTADO, conductorId: 3, pasajeros: [100] });

  await viajeService.bajarseDeViaje(7, 90);

  assert.equal(STATE.eliminados.length, 1);
  assert.equal(cancelaciones.length, 0);
});

test("no se puede salir de un viaje en curso", async () => {
  reiniciar({ estadoId: ESTADOS_VIAJE.EN_CURSO, conductorId: 3, pasajeros: [100] });

  await assert.rejects(
    () => viajeService.bajarseDeViaje(7, 90),
    /VIAJE_NO_PERMITE_BAJARSE/,
  );
  assert.equal(STATE.eliminados.length, 0);
});
