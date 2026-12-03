const { Op } = require("sequelize");
const { Pasajero, Usuario, TipoDocumento } = require("../models");
const { includeUsuario } = require("./usuario.repository");
const includePasajero = [
  includeUsuario,
  { model: TipoDocumento, as: "tipoDocumento" },
];

exports.obtenerPorId = async (id) => {
  const pasajero = await Pasajero.findByPk(id, {
    include: includePasajero,
  });
  if (!pasajero) throw new Error("PASAJERO_NO_ENCONTRADO");
  return pasajero;
};

exports.obtenerPorUsuario = async (usuarioId) => {
  return await Pasajero.findOne({
    where: { usuarioId },
    include: includePasajero,
  });
};

exports.crear = async (datos, opciones = {}) => {
  return await Pasajero.create(datos, opciones);
};

exports.actualizar = async (id, datos) => {
  const pasajero = await Pasajero.findByPk(id);
  if (!pasajero) throw new Error("PASAJERO_NO_ENCONTRADO");
  return await pasajero.update(datos);
};

exports.eliminar = async (id) => {
  const pasajero = await Pasajero.findByPk(id);
  if (!pasajero) throw new Error("PASAJERO_NO_ENCONTRADO");
  await pasajero.destroy();
  return true;
};

exports.obtenerTodosConPaginacion = async (
  limit,
  offset,
  q,
  sortBy = "createdAt",
  sortOrder = "DESC",
) => {
  const where = {};
  if (q) {
    where[Op.or] = [
      { numeroDocumento: { [Op.like]: `%${q}%` } },
      { telefono: { [Op.like]: `%${q}%` } },
      { "$usuario.nombres$": { [Op.like]: `%${q}%` } },
      { "$usuario.apellidos$": { [Op.like]: `%${q}%` } },
      { "$usuario.correo$": { [Op.like]: `%${q}%` } },
    ];
  }
  return await Pasajero.findAndCountAll({
    where,
    include: includePasajero,
    limit,
    offset,
    order: [[sortBy, sortOrder]],
    distinct: true,
  });
};

exports.obtenerUsuarioPorId = async (id) => {
  return await Usuario.findByPk(id);
};

exports.obtenerExistente = async (usuarioId) => {
  return await Pasajero.findOne({ where: { usuarioId } });
};
