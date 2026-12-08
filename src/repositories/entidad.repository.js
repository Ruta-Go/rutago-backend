const { Op } = require("sequelize");
const { Entidad, Usuario } = require("../models");
const { includeUsuario } = require("./usuario.repository");
const { columnaDeOrden } = require("../helpers/paginacion.helper");

exports.obtenerPorId = async (id) => {
  const entidad = await Entidad.findByPk(id, {
    include: [includeUsuario],
  });
  if (!entidad) throw new Error("ENTIDAD_NO_ENCONTRADA");
  return entidad;
};

exports.obtenerPorUsuario = async (usuarioId) => {
  return await Entidad.findOne({
    where: { usuarioId },
    include: [includeUsuario],
  });
};

exports.crearEntidad = async (datos, opciones = {}) => {
  return await Entidad.create(datos, opciones);
};

exports.actualizarEntidad = async (id, datos) => {
  const entidad = await Entidad.findByPk(id);
  if (!entidad) throw new Error("ENTIDAD_NO_ENCONTRADA");
  return await entidad.update(datos);
};

exports.eliminar = async (id) => {
  const entidad = await Entidad.findByPk(id);
  if (!entidad) throw new Error("ENTIDAD_NO_ENCONTRADA");
  await entidad.destroy();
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
      { razonSocial: { [Op.iLike]: `%${q}%` } },
      { nit: { [Op.iLike]: `%${q}%` } },
      { telefonoContacto: { [Op.iLike]: `%${q}%` } },
      { "$usuario.nombres$": { [Op.iLike]: `%${q}%` } },
      { "$usuario.correo$": { [Op.iLike]: `%${q}%` } },
    ];
  }
  return await Entidad.findAndCountAll({
    where,
    include: [includeUsuario],
    limit,
    offset,
    order: [[columnaDeOrden(Entidad, sortBy), sortOrder]],
    distinct: true,
  });
};

exports.obtenerUsuarioPorId = async (id) => {
  return await Usuario.findByPk(id, {
    include: [{ association: "rol" }],
  });
};
