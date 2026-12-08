const { STATUS_CODES } = require("http");

/** Códigos que lanzan los services: status HTTP y mensaje para el usuario. */
const CATALOGO = {
  USUARIO_NO_ENCONTRADO: [404, "Usuario no encontrado"],
  ROL_NO_ENCONTRADO: [404, "Rol no encontrado"],
  COMUNA_NO_ENCONTRADA: [404, "Comuna no encontrada"],
  BARRIO_NO_ENCONTRADO: [404, "Barrio no encontrado"],
  ENTIDAD_NO_ENCONTRADA: [404, "Entidad no encontrada"],
  CONDUCTOR_NO_ENCONTRADO: [404, "Conductor no encontrado"],
  PASAJERO_NO_ENCONTRADO: [404, "Pasajero no encontrado"],
  VEHICULO_NO_ENCONTRADO: [404, "Vehículo no encontrado"],
  RUTA_NO_ENCONTRADA: [404, "Ruta no encontrada"],
  HORARIO_NO_ENCONTRADO: [404, "Horario no encontrado"],
  VIAJE_NO_ENCONTRADO: [404, "Viaje no encontrado"],
  NOTIFICACION_NO_ENCONTRADA: [404, "Notificación no encontrada"],

  CREDENCIALES_INVALIDAS: [401, "Correo o contraseña incorrectos."],
  REFRESH_INVALIDO: [401, "Refresh token inválido o expirado"],
  TOKEN_INVALIDO_O_EXPIRADO: [400, "Token inválido o expirado"],
  CONTRASENA_ACTUAL_INCORRECTA: [400, "La contraseña actual es incorrecta"],

  EL_CORREO_YA_EXISTE: [400, "El correo electrónico ya está registrado."],
  ROL_NO_EXISTE: [400, "El rol seleccionado no existe."],
  NO_HAY_CAMBIOS_VALIDOS: [400, "No hay cambios válidos para guardar"],
  EL_USUARIO_NO_ES_CONDUCTOR: [400, "El usuario no tiene rol de conductor"],
  EL_USUARIO_NO_ES_PASAJERO: [400, "El usuario no tiene rol de pasajero"],
  EL_USUARIO_NO_ES_ENTIDAD: [400, "El usuario no tiene rol de entidad"],
  EL_CONDUCTOR_YA_TIENE_PERFIL: [400, "El usuario ya tiene perfil de conductor"],
  EL_PASAJERO_YA_TIENE_PERFIL: [400, "El usuario ya tiene perfil de pasajero"],
  LA_ENTIDAD_YA_TIENE_PERFIL: [400, "El usuario ya tiene perfil de entidad"],
  USUARIO_Y_RAZON_SOCIAL_SON_OBLIGATORIOS: [400, "El usuario y la razón social son obligatorios"],

  ESTADO_CONDUCTOR_INVALIDO: [400, "El estado del conductor no es válido"],
  CONDUCTOR_TIENE_VIAJE_ACTIVO: [
    400,
    "El conductor tiene un viaje activo. Finaliza o cancela el viaje antes de cambiar su estado.",
  ],
  CONDUCTOR_SIN_PERFIL: [400, "El conductor no tiene perfil"],
  CONDUCTOR_OCUPADO_EN_HORARIO: [400, "Ya tienes un viaje asignado en ese horario"],
  VEHICULO_OCUPADO: [400, "Este vehículo ya está en otro viaje"],
  VEHICULO_SIN_PUESTOS: [400, "El vehículo no tiene puestos para todos los pasajeros del viaje"],
  ORDEN_NO_VALIDO: [400, "No se puede ordenar por ese campo"],
  USUARIO_EN_VIAJE_ACTIVO: [400, "No se puede cambiar el rol de un usuario con un viaje activo"],

  ESTADO_VEHICULO_INVALIDO: [400, "El estado del vehículo no es válido"],

  NOMBRE_ORIGEN_Y_DESTINO_SON_OBLIGATORIOS: [400, "El nombre, el origen y el destino son obligatorios"],
  COMUNA_ORIGEN_NO_ENCONTRADA: [400, "La comuna de origen no existe"],
  COMUNA_DESTINO_NO_ENCONTRADA: [400, "La comuna de destino no existe"],
  ORIGEN_Y_DESTINO_SON_OBLIGATORIOS: [400, "El origen y el destino son obligatorios"],
  ORIGEN_Y_DESTINO_NO_PUEDEN_SER_IGUALES: [400, "El origen y el destino no pueden ser iguales"],
  LATITUD_INVALIDA: [400, "La latitud no es válida"],
  LONGITUD_INVALIDA: [400, "La longitud no es válida"],
  RADIO_INVALIDO: [400, "El radio de búsqueda no es válido"],
  LIMITE_INVALIDO: [400, "El límite de resultados no es válido"],
  RUTA_Y_HORA_SON_OBLIGATORIOS: [400, "La ruta y la hora son obligatorias"],

  PRECIO_INVALIDO: [400, "El precio estimado no es válido"],
  ESTADO_NO_VALIDO: [400, "El estado no es válido"],
  TRANSICION_ESTADO_NO_VALIDA: [400, "El viaje no puede pasar a ese estado"],
  SE_REQUIERE_CONDUCTOR: [400, "Se requiere un conductor para aceptar el viaje"],
  PASAJERO_SIN_PERFIL: [400, "No tienes perfil de pasajero"],
  PASAJERO_EN_VIAJE: [400, "Ya tienes un viaje en curso"],
  VIAJE_NO_DISPONIBLE: [400, "El viaje no está disponible para unirse"],
  YA_ES_PASAJERO: [400, "Ya eres pasajero de este viaje"],
  NO_ES_PASAJERO: [400, "No eres pasajero de este viaje"],
  VIAJE_NO_PERMITE_BAJARSE: [400, "Ya no puedes bajarte de este viaje"],
  VIAJE_SIN_CUPO: [400, "El viaje no tiene cupos disponibles"],

  TOKEN_PUSH_OBLIGATORIO: [400, "El token de notificaciones es obligatorio"],
};

/** Forma única de toda respuesta de error (formato tomado de citas-medicas). */
const responderError = (res, statusCode, message, extra = {}) =>
  res.status(statusCode).json({
    success: false,
    message,
    statusCode,
    error: STATUS_CODES[statusCode],
    ...extra,
  });

const ERRORES_DE_DATOS = {
  SequelizeUniqueConstraintError: "Ya existe un registro con esos datos",
  SequelizeForeignKeyConstraintError: "El registro está relacionado con otros datos",
  SequelizeValidationError: "Los datos enviados no son válidos",
};

/**
 * Cambia el status o el mensaje de un código solo para un endpoint,
 * p. ej. un recurso que viene en el body y no existe es 400, no 404.
 */
const conContexto = (error, contexto) => {
  const respuesta = contexto[error?.message];
  if (respuesta) error.respuesta = respuesta;
  return error;
};

const resolver = (err) => {
  if (err.respuesta) return err.respuesta;
  if (CATALOGO[err.message]) return CATALOGO[err.message];
  if (ERRORES_DE_DATOS[err.name]) return [400, ERRORES_DE_DATOS[err.name]];
  if (err.status >= 400 && err.status < 500) return [err.status, "La solicitud no es válida"];
  if (/_NO_ENCONTRAD[OA]$/.test(err.message ?? "")) return [404, "Recurso no encontrado"];
  if (/^[A-Z][A-Z_]+$/.test(err.message ?? "")) return [400, err.message];
  return null;
};

const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  const respuesta = resolver(err);
  if (!respuesta) {
    console.error(`[${req.method} ${req.originalUrl}]`, err);
    return responderError(res, 500, "Error interno del servidor");
  }

  const [status, message] = respuesta;
  if (!CATALOGO[err.message] && !err.respuesta) {
    console.warn(`[${req.method} ${req.originalUrl}] código sin catálogo:`, err.name, err.message);
  }
  responderError(res, status, message);
};

module.exports = errorHandler;
module.exports.conContexto = conContexto;
module.exports.responderError = responderError;
module.exports.CATALOGO = CATALOGO;
