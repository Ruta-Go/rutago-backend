require("./setup-env");
const test = require("node:test");
const assert = require("node:assert/strict");

let captura = null;
const injectar = (ruta, exports) => {
  const absolute = require.resolve(ruta);
  require.cache[absolute] = {
    id: absolute,
    filename: absolute,
    loaded: true,
    exports,
  };
};

injectar("../src/repositories/vehiculo.repository", {
  actualizarVehiculo: async (id, datos) => {
    captura = { id, datos };
    return { id, ...datos };
  },
});

let difusiones = [];
let viajeActivo = { id: 21 };
let fallarDifusion = false;
injectar("../src/repositories/viaje.repository", {
  obtenerActivoPorVehiculo: async () => viajeActivo,
});
injectar("../src/services/tiempo-real.service", {
  publicarUbicacion: (vehiculoId, ubicacion, viajeId) => {
    if (fallarDifusion) throw new Error("ws caído");
    difusiones.push({ vehiculoId, ubicacion, viajeId });
  },
});

const vehiculoService = require("../src/services/vehiculo.service");

test.beforeEach(() => {
  difusiones = [];
  viajeActivo = { id: 21 };
  fallarDifusion = false;
});

test("actualizarUbicacion persiste velocidad y marca la hora real del reporte", async () => {
  const antes = Date.now();
  const resultado = await vehiculoService.actualizarUbicacion(9, {
    latitud: -12.0464,
    longitud: -77.0428,
    estadoId: 2,
    velocidadActual: 35.5,
  });

  assert.equal(resultado.id, 9);
  assert.equal(captura.datos.velocidadActual, 35.5);
  assert.equal(captura.datos.estadoId, 2);
  assert.ok(captura.datos.ultimaActualizacion.getTime() >= antes);
});

test("actualizarUbicacion avisa a los pasajeros del viaje activo", async () => {
  await vehiculoService.actualizarUbicacion(9, { latitud: "3.88", longitud: "-77.03", estadoId: 2 });
  assert.equal(difusiones.length, 1);
  assert.equal(difusiones[0].vehiculoId, 9);
  assert.equal(difusiones[0].viajeId, 21);
  assert.equal(difusiones[0].ubicacion.latitud, 3.88);
  assert.equal(difusiones[0].ubicacion.velocidadActual, null);
});

test("sin viaje activo la ubicación se difunde sin sala de viaje", async () => {
  viajeActivo = null;
  await vehiculoService.actualizarUbicacion(9, { latitud: 1, longitud: 2, estadoId: 1 });
  assert.equal(difusiones[0].viajeId, null);
});

test("si la difusión falla la ubicación igual queda guardada", async () => {
  fallarDifusion = true;
  const aviso = console.warn;
  console.warn = () => {};
  try {
    const resultado = await vehiculoService.actualizarUbicacion(9, { latitud: 1, longitud: 2, estadoId: 1 });
    assert.equal(resultado.id, 9);
  } finally {
    console.warn = aviso;
  }
});
