const { Op } = require("sequelize");
const {
  Vehiculo,
  Entidad,
  EstadoVehiculo,
  Usuario,
  Rol,
} = require("../models");
const { columnaDeOrden } = require("../helpers/paginacion.helper");
const includeEntidad = {
  model: Entidad,
  as: "entidad",
  include: [
    {
      model: Usuario,
      as: "usuario",
      attributes: ["id", "nombres", "apellidos", "correo", "rolId"],
      include: [{ model: Rol, as: "rol", attributes: ["id", "nombreRol"] }],
    },
  ],
};
const includeVehiculo = [
  includeEntidad,
  { model: EstadoVehiculo, as: "estadoVehiculo" },
];

exports.obtenerTodosConPaginacion = async (
  limit,
  offset,
  q,
  estadoId,
  sortBy = "id",
  sortOrder = "ASC",
) => {
  const where = {};
  if (q) {
    where[Op.or] = [
      { placa: { [Op.iLike]: `%${q}%` } },
      { marca: { [Op.iLike]: `%${q}%` } },
      { modelo: { [Op.iLike]: `%${q}%` } },
      { color: { [Op.iLike]: `%${q}%` } },
    ];
  }
  if (estadoId) {
    where.estadoId = estadoId;
  }
  return await Vehiculo.findAndCountAll({
    include: includeVehiculo,
    where,
    limit,
    offset,
    order: [[columnaDeOrden(Vehiculo, sortBy), sortOrder]],
    distinct: true,
  });
};

exports.obtenerPorId = async (id) => {
  const vehiculo = await Vehiculo.findByPk(id, {
    include: includeVehiculo,
  });
  if (!vehiculo) throw new Error("VEHICULO_NO_ENCONTRADO");
  return vehiculo;
};

exports.crearVehiculo = async (datos) => {
  return await Vehiculo.create(datos);
};

exports.actualizarVehiculo = async (id, datos) => {
  const vehiculo = await Vehiculo.findByPk(id);
  if (!vehiculo) throw new Error("VEHICULO_NO_ENCONTRADO");
  return await vehiculo.update(datos);
};

exports.eliminarVehiculo = async (id) => {
  const vehiculo = await Vehiculo.findByPk(id);
  if (!vehiculo) throw new Error("VEHICULO_NO_ENCONTRADO");
  await vehiculo.destroy();
  return true;
};

exports.obtenerEntidadPorId = async (id) => {
  return await Entidad.findByPk(id);
};
