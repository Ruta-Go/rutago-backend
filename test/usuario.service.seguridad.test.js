require("./setup-env");
const test = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");

const estado = {
  guardado: null,
  actualizado: null,
  tokenGuardado: null,
  tokenUsuario: null,
  usuario: null,
  rolCambiado: null,
  perfilesCreados: [],
  viajeActivo: { conductor: null, pasajero: null },
};

const TRANSACCION = { id: "tx" };

const simularModulo = (ruta, exports) => {
  const resolved = require.resolve(ruta);
  require.cache[resolved] = {
    id: resolved,
    filename: resolved,
    loaded: true,
    exports,
  };
};

simularModulo("../src/repositories/usuario.repository", {
  enTransaccion: (trabajo) => trabajo(TRANSACCION),
  buscarPorCorreo: async (correo) =>
    estado.usuario && estado.usuario.correo === correo ? estado.usuario : null,
  buscarPorId: async () => estado.usuario,
  guardarUsuario: async (datos) => {
    estado.guardado = datos;
    return { id: 10, ...datos };
  },
  actualizarDatos: async (id, datos) => {
    estado.actualizado = { id, datos };
    return { id, ...datos };
  },
  actualizarRol: async (id, rolId, opciones = {}) => {
    estado.rolCambiado = { id, rolId, transaction: opciones.transaction };
    return { id, rolId };
  },
  actualizarTokenRecuperacion: async (id, token, expira) => {
    estado.tokenGuardado = { id, token, expira };
  },
  buscarPorToken: async () => estado.tokenUsuario,
  actualizarContrasena: async () => true,
});

simularModulo("../src/repositories/rol.repository", {
  obtenerPorId: async (id) => ({ id }),
});

const crearPerfil = (tipo) => async (datos, opciones = {}) => {
  estado.perfilesCreados.push({ tipo, ...datos, transaction: opciones.transaction });
  return { id: 1, ...datos };
};

simularModulo("../src/repositories/pasajero.repository", { crear: crearPerfil("pasajero") });
simularModulo("../src/repositories/conductor.repository", { crear: crearPerfil("conductor") });
simularModulo("../src/repositories/entidad.repository", { crearEntidad: crearPerfil("entidad") });
simularModulo("../src/repositories/viaje.repository", {
  obtenerActivoPorConductor: async () => estado.viajeActivo.conductor,
  obtenerActivoPorPasajero: async () => estado.viajeActivo.pasajero,
});

simularModulo("../src/services/correo.service", {
  enviarRecuperacion: async () => ({ modo: "consola" }),
});

const service = require("../src/services/usuario.service");
const { ROLES } = require("../src/config/roles");

test("crearUsuario fuerza el rol pasajero aunque reciba rolId de administrador", async () => {
  await service.crearUsuario({
    nombres: "Ana",
    apellidos: "Perez",
    correo: "ana@ejemplo.com",
    contrasena: "Segura123",
    rolId: ROLES.ADMIN,
  });
  assert.equal(estado.guardado.rolId, ROLES.PASAJERO);
  assert.equal("activo" in estado.guardado, false);
});

test("actualizarDatos descarta campos no permitidos", async () => {
  await service.actualizarDatos(10, {
    nombres: "Ana Maria",
    rolId: ROLES.ADMIN,
    contrasena: "Otra1234",
    activo: false,
    resetPasswordToken: "abc",
  });
  assert.deepEqual(estado.actualizado.datos, { nombres: "Ana Maria" });
});

test("el administrador puede cambiar activo pero no rol ni contraseña", async () => {
  await service.actualizarDatos(
    10,
    { activo: false, rolId: ROLES.CONDUCTOR, contrasena: "Otra1234" },
    true,
  );
  assert.deepEqual(estado.actualizado.datos, { activo: false });
});

test("el token de recuperación se guarda hasheado", async () => {
  estado.usuario = { id: 10, correo: "ana@ejemplo.com" };
  await service.solicitarRecuperacion("ana@ejemplo.com");
  assert.notEqual(estado.tokenGuardado.token.length, 40);
  assert.equal(estado.tokenGuardado.token.length, 64);
  assert.match(estado.tokenGuardado.token, /^[a-f0-9]{64}$/);
});

test("verificar token de recuperación acepta un enlace vigente sin consumirlo", async () => {
  estado.tokenUsuario = {
    id: 10,
    resetPasswordExpires: new Date(Date.now() + 60000),
  };
  const tokenGuardadoAntes = estado.tokenGuardado;
  const resultado = await service.verificarTokenRecuperacion("token-vigente");

  assert.equal(resultado.valido, true);
  assert.equal(estado.tokenGuardado, tokenGuardadoAntes);
});

test("verificar token de recuperación rechaza un enlace vencido", async () => {
  estado.tokenUsuario = {
    id: 10,
    resetPasswordExpires: new Date(Date.now() - 1000),
  };

  await assert.rejects(
    () => service.verificarTokenRecuperacion("token-vencido"),
    /TOKEN_INVALIDO_O_EXPIRADO/,
  );
});

test("verificar token de recuperación rechaza un token vacío", async () => {
  await assert.rejects(
    () => service.verificarTokenRecuperacion("   "),
    /TOKEN_INVALIDO_O_EXPIRADO/,
  );
});

test("cambiar contraseña rechaza la contraseña actual incorrecta", async () => {
  estado.usuario = {
    id: 10,
    contrasena: await bcrypt.hash("Correcta123", 4),
  };
  await assert.rejects(
    () =>
      service.cambiarContrasenaAutenticado(
        10,
        "Incorrecta123",
        "Nueva1234",
      ),
    /CONTRASENA_ACTUAL_INCORRECTA/,
  );
});

const prepararCambioRol = (usuario) => {
  estado.usuario = { id: 20, rolId: ROLES.PASAJERO, conductor: null, pasajero: null, entidad: null, ...usuario };
  estado.rolCambiado = null;
  estado.perfilesCreados = [];
  estado.viajeActivo = { conductor: null, pasajero: null };
};

test("cambiar a conductor crea su perfil vacío y conserva el de pasajero", async () => {
  prepararCambioRol({ pasajero: { id: 7 } });
  await service.actualizarRol(20, ROLES.CONDUCTOR);
  assert.deepEqual(estado.rolCambiado, { id: 20, rolId: ROLES.CONDUCTOR, transaction: TRANSACCION });
  assert.deepEqual(estado.perfilesCreados, [
    { tipo: "conductor", usuarioId: 20, transaction: TRANSACCION },
  ]);
});

test("cambiar a un rol cuyo perfil ya existe no crea otro", async () => {
  prepararCambioRol({ rolId: ROLES.CONDUCTOR, conductor: { id: 3 }, pasajero: { id: 7 } });
  await service.actualizarRol(20, ROLES.PASAJERO);
  assert.equal(estado.rolCambiado.rolId, ROLES.PASAJERO);
  assert.equal(estado.perfilesCreados.length, 0);
});

test("cambiar a administrador no crea perfil", async () => {
  prepararCambioRol({ pasajero: { id: 7 } });
  await service.actualizarRol(20, ROLES.ADMIN);
  assert.equal(estado.rolCambiado.rolId, ROLES.ADMIN);
  assert.equal(estado.perfilesCreados.length, 0);
});

test("no cambia el rol de un pasajero con un viaje activo", async () => {
  prepararCambioRol({ pasajero: { id: 7 } });
  estado.viajeActivo.pasajero = { id: 1 };
  await assert.rejects(() => service.actualizarRol(20, ROLES.CONDUCTOR), /USUARIO_EN_VIAJE_ACTIVO/);
  assert.equal(estado.rolCambiado, null);
  assert.equal(estado.perfilesCreados.length, 0);
});

test("no cambia el rol de un conductor con un viaje activo", async () => {
  prepararCambioRol({ rolId: ROLES.CONDUCTOR, conductor: { id: 3 } });
  estado.viajeActivo.conductor = { id: 2 };
  await assert.rejects(() => service.actualizarRol(20, ROLES.PASAJERO), /USUARIO_EN_VIAJE_ACTIVO/);
  assert.equal(estado.rolCambiado, null);
});

test("cambiar el rol de un usuario inexistente falla", async () => {
  prepararCambioRol({});
  estado.usuario = null;
  await assert.rejects(() => service.actualizarRol(99, ROLES.CONDUCTOR), /USUARIO_NO_ENCONTRADO/);
});
