const { ROLES, NOMBRES_ROL } = require("../config/roles");
const { responderError } = require("./error.middleware");

const enumerar = (nombres) =>
  nombres.length > 1
    ? `${nombres.slice(0, -1).join(", ")} o ${nombres.at(-1)}`
    : nombres[0];

/** Deja pasar solo a los roles indicados; el mensaje se arma en el mismo orden. */
const permitirRoles = (...roles) => {
  const mensaje = `Requiere permisos de ${enumerar(
    roles.map((rol) => NOMBRES_ROL[rol].toLowerCase()),
  )}.`;

  return (req, res, next) => {
    if (req.usuario && roles.includes(req.usuario.rolId)) return next();
    return responderError(res, 403, mensaje);
  };
};

exports.permitirRoles = permitirRoles;
exports.esAdministrador = permitirRoles(ROLES.ADMIN);
exports.esConductor = permitirRoles(ROLES.CONDUCTOR);
exports.esPasajero = permitirRoles(ROLES.PASAJERO);
exports.esEntidad = permitirRoles(ROLES.ENTIDAD);
exports.esConductorOAdmin = permitirRoles(ROLES.CONDUCTOR, ROLES.ADMIN);
exports.esAdminOEntidad = permitirRoles(ROLES.ADMIN, ROLES.ENTIDAD);
exports.esPasajeroOAdmin = permitirRoles(ROLES.PASAJERO, ROLES.ADMIN);
exports.esAdminOEntidadOConductor = permitirRoles(ROLES.ADMIN, ROLES.ENTIDAD, ROLES.CONDUCTOR);
exports.esPasajeroOConductorOAdmin = permitirRoles(ROLES.PASAJERO, ROLES.CONDUCTOR, ROLES.ADMIN);
