const { Op, where: condicion, cast, col } = require("sequelize");
const { Horario, Ruta } = require("../models");
const { columnaDeOrden } = require("../helpers/paginacion.helper");

exports.obtenerTodosConPaginacion = async (
  limit,
  offset,
  q,
  sortBy = "id",
  sortOrder = "ASC",
) => {
  const where = {};
  if (q) {
    where[Op.or] = [
      condicion(cast(col("Horario.horaSalida"), "text"), { [Op.iLike]: `%${q}%` }),
      { "$ruta.nombre$": { [Op.iLike]: `%${q}%` } },
    ];
  }
  return await Horario.findAndCountAll({
    where,
    include: [
      { model: Ruta, as: "ruta" },
    ],
    limit,
    offset,
    order: [[columnaDeOrden(Horario, sortBy), sortOrder]],
    distinct: true,
  });
};

exports.obtenerPorId = async (id) => {
  const horario = await Horario.findByPk(id, {
    include: [
      { model: Ruta, as: "ruta" },
    ],
  });
  if (!horario) throw new Error("HORARIO_NO_ENCONTRADO");
  return horario;
};

exports.obtenerPorRuta = async (rutaId) => {
  return await Horario.findAll({
    where: { rutaId },
    include: [
      { model: Ruta, as: "ruta" },
    ],
  });
};

exports.crearHorario = async (datos) => {
  return await Horario.create(datos);
};

exports.actualizarHorario = async (id, datos) => {
  const horario = await Horario.findByPk(id);
  if (!horario) throw new Error("HORARIO_NO_ENCONTRADO");
  return await horario.update(datos);
};

exports.eliminarHorario = async (id) => {
  const horario = await Horario.findByPk(id);
  if (!horario) throw new Error("HORARIO_NO_ENCONTRADO");
  await horario.destroy();
  return true;
};
