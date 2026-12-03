const {
  sequelize,
  Usuario,
  Rol,
  Conductor,
  Entidad,
  Pasajero,
} = require("../models");
const { Op } = require("sequelize");
const { columnaDeOrden } = require("../helpers/paginacion.helper");

/** Datos públicos del usuario para incluir dentro de su perfil (conductor, pasajero o entidad). */
exports.includeUsuario = {
  model: Usuario,
  as: "usuario",
  attributes: [
    "id",
    "nombres",
    "apellidos",
    "correo",
    "rolId",
    "createdAt",
    "updatedAt",
  ],
  include: [{ model: Rol, as: "rol", attributes: ["id", "nombreRol"] }],
};

/** Ejecuta `trabajo(transaction)`: si algo falla dentro, no se guarda nada. */
exports.enTransaccion = (trabajo) => sequelize.transaction(trabajo);

exports.buscarPorCorreo = async (correo, opciones = {}) => {
  return await Usuario.findOne({ where: { correo }, ...opciones });
};

exports.buscarPorId = async (id) => {
  return await Usuario.findByPk(id, {
    include: [
      { model: Rol, as: "rol" },
      { model: Conductor, as: "conductor" },
      { model: Entidad, as: "entidad" },
      { model: Pasajero, as: "pasajero" },
    ],
  });
};

exports.buscarTodosConPaginacion = async (
  limit,
  offset,
  filtros = {},
  sortBy = "id",
  sortOrder = "ASC",
) => {
  const where = {};

  if (filtros.rolId) {
    where.rolId = Number(filtros.rolId);
  }

  if (filtros.correo) {
    where.correo = { [Op.iLike]: `%${filtros.correo}%` };
  }

  if (filtros.q) {
    where[Op.or] = [
      { nombres: { [Op.iLike]: `%${filtros.q}%` } },
      { apellidos: { [Op.iLike]: `%${filtros.q}%` } },
      { correo: { [Op.iLike]: `%${filtros.q}%` } },
    ];
  }

  return await Usuario.findAndCountAll({
    where,
    include: [
      { model: Rol, as: "rol" },
      { model: Conductor, as: "conductor" },
      { model: Entidad, as: "entidad" },
      { model: Pasajero, as: "pasajero" },
    ],
    limit,
    offset,
    order: [[columnaDeOrden(Usuario, sortBy), sortOrder]],
    distinct: true,
  });
};

exports.guardarUsuario = async (datosUsuario, opciones = {}) => {
  return await Usuario.create(datosUsuario, opciones);
};

const CAMPOS_ACTUALIZABLES = new Set([
  "nombres",
  "apellidos",
  "correo",
  "activo",
]);

exports.actualizarDatos = async (id, datos) => {
  const usuario = await Usuario.findByPk(id);
  if (!usuario) throw new Error("USUARIO_NO_ENCONTRADO");

  const cambios = Object.fromEntries(
    Object.entries(datos || {}).filter(([campo]) =>
      CAMPOS_ACTUALIZABLES.has(campo),
    ),
  );
  return await usuario.update(cambios);
};

exports.actualizarRol = async (id, rolId, opciones = {}) => {
  const usuario = await Usuario.findByPk(id, opciones);
  if (!usuario) throw new Error("USUARIO_NO_ENCONTRADO");
  return await usuario.update({ rolId }, opciones);
};

exports.eliminarUsuario = async (id) => {
  const usuario = await Usuario.findByPk(id);
  if (!usuario) throw new Error("USUARIO_NO_ENCONTRADO");
  await usuario.destroy();
  return true;
};

exports.actualizarTokenRecuperacion = async (id, token, expira) => {
  return await Usuario.update(
    { resetPasswordToken: token, resetPasswordExpires: expira },
    { where: { id } },
  );
};

exports.buscarPorToken = async (token) => {
  return await Usuario.findOne({ where: { resetPasswordToken: token } });
};

exports.actualizarContrasena = async (id, nuevaContrasena) => {
  return await Usuario.update(
    {
      contrasena: nuevaContrasena,
      resetPasswordToken: null,
      resetPasswordExpires: null,
    },
    { where: { id } },
  );
};
