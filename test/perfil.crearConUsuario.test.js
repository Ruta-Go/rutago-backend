require("./setup-env");
const test = require("node:test");
const assert = require("node:assert/strict");

const injectar = (ruta, exports) => {
  const absolute = require.resolve(ruta);
  require.cache[absolute] = { id: absolute, filename: absolute, loaded: true, exports };
};

const STATE = {};
const reiniciar = () => {
  STATE.correos = new Set(["usado@rutago.co"]);
  STATE.usuarios = [];
  STATE.perfiles = [];
  STATE.perfilFalla = false;
};

/** Simula la transacción: si el trabajo falla, se deshace lo guardado dentro. */
const enTransaccion = async (trabajo) => {
  const antes = { usuarios: [...STATE.usuarios], perfiles: [...STATE.perfiles] };
  const transaction = { id: "tx" };
  STATE.transaccion = transaction;
  try {
    return await trabajo(transaction);
  } catch (error) {
    STATE.usuarios = antes.usuarios;
    STATE.perfiles = antes.perfiles;
    throw error;
  }
};

injectar("../src/repositories/usuario.repository", {
  enTransaccion,
  buscarPorCorreo: async (correo) => (STATE.correos.has(correo) ? { id: 1 } : null),
  guardarUsuario: async (datos, opciones = {}) => {
    assert.equal(opciones.transaction, STATE.transaccion);
    const usuario = { id: 50 + STATE.usuarios.length, ...datos };
    STATE.usuarios.push(usuario);
    return usuario;
  },
});
injectar("../src/repositories/rol.repository", {
  obtenerPorId: async (id) => ({ id }),
});
const guardarPerfil = (tipo) => async (datos, opciones = {}) => {
  assert.equal(opciones.transaction, STATE.transaccion);
  if (STATE.perfilFalla) throw new Error("FALLA_AL_GUARDAR_PERFIL");
  STATE.perfiles.push({ tipo, ...datos });
  return { id: 9, ...datos };
};
injectar("../src/repositories/conductor.repository", { crear: guardarPerfil("conductor") });
injectar("../src/repositories/pasajero.repository", { crear: guardarPerfil("pasajero") });
injectar("../src/repositories/entidad.repository", { crearEntidad: guardarPerfil("entidad") });
injectar("../src/repositories/viaje.repository", {});

const conductorService = require("../src/services/conductor.service");
const pasajeroService = require("../src/services/pasajero.service");
const entidadService = require("../src/services/entidad.service");
const usuarioService = require("../src/services/usuario.service");
const conductorSchema = require("../src/schemas/conductor.schema");
const pasajeroSchema = require("../src/schemas/pasajero.schema");
const entidadSchema = require("../src/schemas/entidad.schema");
const { ROLES } = require("../src/config/roles");
const { ESTADOS_CONDUCTOR } = require("../src/config/estados");

const datosUsuario = {
  nombres: "Ana",
  apellidos: "Ríos",
  correo: "ana@rutago.co",
  contrasena: "clave1234",
};

test.beforeEach(reiniciar);

const casos = [
  ["conductor", conductorService, ROLES.CONDUCTOR, { licenciaConducir: "C2-1" }],
  ["pasajero", pasajeroService, ROLES.PASAJERO, { telefono: "300" }],
  ["entidad", entidadService, ROLES.ENTIDAD, { razonSocial: "Transportes" }],
];

for (const [tipo, servicio, rolId, datosPerfil] of casos) {
  test(`${tipo}: crea el usuario con su rol y la contraseña cifrada`, async () => {
    const resultado = await servicio.crearConUsuario({ datosUsuario, datosPerfil });
    const [usuario] = STATE.usuarios;
    assert.equal(usuario.rolId, rolId);
    assert.equal(usuario.correo, "ana@rutago.co");
    assert.notEqual(usuario.contrasena, "clave1234");
    assert.equal(STATE.perfiles[0].tipo, tipo);
    assert.equal(STATE.perfiles[0].usuarioId, usuario.id);
    assert.equal(resultado.usuario.id, usuario.id);
    assert.ok(resultado[tipo]);
  });

  test(`${tipo}: un correo repetido no crea usuario ni perfil`, async () => {
    await assert.rejects(
      () =>
        servicio.crearConUsuario({
          datosUsuario: { ...datosUsuario, correo: "usado@rutago.co" },
          datosPerfil,
        }),
      /EL_CORREO_YA_EXISTE/,
    );
    assert.equal(STATE.usuarios.length, 0);
    assert.equal(STATE.perfiles.length, 0);
  });

  test(`${tipo}: si el perfil falla, el usuario tampoco queda guardado`, async () => {
    STATE.perfilFalla = true;
    await assert.rejects(
      () => servicio.crearConUsuario({ datosUsuario, datosPerfil }),
      /FALLA_AL_GUARDAR_PERFIL/,
    );
    assert.equal(STATE.usuarios.length, 0);
    assert.equal(STATE.perfiles.length, 0);
  });
}

test("el conductor queda disponible si no se indica estado", async () => {
  await conductorService.crearConUsuario({ datosUsuario, datosPerfil: {} });
  assert.equal(STATE.perfiles[0].estadoId, ESTADOS_CONDUCTOR.DISPONIBLE);
});

test("el registro público siempre crea un pasajero con su perfil", async () => {
  await usuarioService.crearUsuario({ ...datosUsuario, rolId: ROLES.ADMIN, telefono: "300" });
  assert.equal(STATE.usuarios[0].rolId, ROLES.PASAJERO);
  assert.equal(STATE.perfiles[0].tipo, "pasajero");
  assert.equal(STATE.perfiles[0].usuarioId, STATE.usuarios[0].id);
  assert.equal(STATE.perfiles[0].telefono, "300");
});

test("el registro público no deja un usuario sin perfil si el perfil falla", async () => {
  STATE.perfilFalla = true;
  await assert.rejects(
    () => usuarioService.crearUsuario(datosUsuario),
    /FALLA_AL_GUARDAR_PERFIL/,
  );
  assert.equal(STATE.usuarios.length, 0);
});

test("los tres esquemas separan los datos de usuario y de perfil", () => {
  const entrada = { ...datosUsuario, correo: "ANA@RutaGo.co" };
  const conductor = conductorSchema.crearConUsuario.parse({ ...entrada, licenciaConducir: "C2" });
  const pasajero = pasajeroSchema.crearConUsuario.parse({ ...entrada, telefono: "300" });
  const entidad = entidadSchema.crearConUsuario.parse({ ...entrada, razonSocial: "Transportes" });

  for (const resultado of [conductor, pasajero, entidad]) {
    assert.deepEqual(resultado.datosUsuario, { ...datosUsuario, correo: "ana@rutago.co" });
  }
  assert.deepEqual(conductor.datosPerfil, { licenciaConducir: "C2" });
  assert.deepEqual(pasajero.datosPerfil, { telefono: "300" });
  assert.deepEqual(entidad.datosPerfil, { razonSocial: "Transportes" });
});

test("los tres esquemas exigen una contraseña segura", () => {
  for (const schema of [conductorSchema, pasajeroSchema, entidadSchema]) {
    const resultado = schema.crearConUsuario.safeParse({
      ...datosUsuario,
      contrasena: "corta",
      razonSocial: "Transportes",
    });
    assert.equal(resultado.success, false);
  }
});
