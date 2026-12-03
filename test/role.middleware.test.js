require("./setup-env");
const test = require("node:test");
const assert = require("node:assert/strict");

const roles = require("../src/middlewares/role.middleware");
const { ROLES } = require("../src/config/roles");

function ejecutar(middleware, usuario) {
  const resultado = { siguio: false, status: null, cuerpo: null };
  const res = {
    status(codigo) {
      resultado.status = codigo;
      return this;
    },
    json(cuerpo) {
      resultado.cuerpo = cuerpo;
      return this;
    },
  };
  middleware({ usuario }, res, () => {
    resultado.siguio = true;
  });
  return resultado;
}

test("deja pasar a un rol permitido", () => {
  const r = ejecutar(roles.esConductorOAdmin, { rolId: ROLES.ADMIN });
  assert.equal(r.siguio, true);
  assert.equal(r.status, null);
});

test("rechaza con 403 a un rol no permitido", () => {
  const r = ejecutar(roles.esConductorOAdmin, { rolId: ROLES.PASAJERO });
  assert.equal(r.siguio, false);
  assert.equal(r.status, 403);
  assert.deepEqual(r.cuerpo, {
    success: false,
    message: "Requiere permisos de conductor o administrador.",
    statusCode: 403,
    error: "Forbidden",
  });
});

test("rechaza una petición sin usuario autenticado", () => {
  const r = ejecutar(roles.esAdministrador, undefined);
  assert.equal(r.status, 403);
  assert.equal(r.cuerpo.message, "Requiere permisos de administrador.");
});

test("arma el mensaje con varios roles en el orden indicado", () => {
  const r = ejecutar(roles.esAdminOEntidadOConductor, { rolId: ROLES.PASAJERO });
  assert.equal(
    r.cuerpo.message,
    "Requiere permisos de administrador, entidad externa o conductor.",
  );
});

test("cada atajo acepta exactamente sus roles", () => {
  const esperados = {
    esAdministrador: [ROLES.ADMIN],
    esConductor: [ROLES.CONDUCTOR],
    esPasajero: [ROLES.PASAJERO],
    esEntidad: [ROLES.ENTIDAD],
    esConductorOAdmin: [ROLES.CONDUCTOR, ROLES.ADMIN],
    esAdminOEntidad: [ROLES.ADMIN, ROLES.ENTIDAD],
    esPasajeroOAdmin: [ROLES.PASAJERO, ROLES.ADMIN],
    esAdminOEntidadOConductor: [ROLES.ADMIN, ROLES.ENTIDAD, ROLES.CONDUCTOR],
    esPasajeroOConductorOAdmin: [ROLES.PASAJERO, ROLES.CONDUCTOR, ROLES.ADMIN],
  };
  for (const [nombre, permitidos] of Object.entries(esperados)) {
    for (const rolId of Object.values(ROLES)) {
      const r = ejecutar(roles[nombre], { rolId });
      assert.equal(r.siguio, permitidos.includes(rolId), `${nombre} con rol ${rolId}`);
    }
  }
});
