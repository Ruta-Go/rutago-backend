const { Op } = require("sequelize");
const {
  Viaje,
  ViajePasajero,
  Ruta,
  Horario,
  Vehiculo,
  Usuario,
  Rol,
  EstadoViaje,
  Comuna,
  Conductor,
  Pasajero,
} = require("../models");
const { ESTADOS_VIAJE } = require("../config/estados");
const { columnaDeOrden } = require("../helpers/paginacion.helper");

const conductorAttr = {
  model: Conductor,
  as: "conductor",
  attributes: ["id", "usuarioId"],
  include: [{
    model: Usuario,
    as: "usuario",
    attributes: ["id", "nombres", "apellidos", "correo", "rolId", "createdAt", "updatedAt"],
    include: [{ model: Rol, as: "rol", attributes: ["id", "nombreRol"] }],
  }],
};

const pasajeroAttr = {
  model: Pasajero,
  as: "pasajero",
  attributes: ["id", "usuarioId"],
  include: [{
    model: Usuario,
    as: "usuario",
    attributes: ["id", "nombres", "apellidos", "correo", "rolId", "createdAt", "updatedAt"],
    include: [{ model: Rol, as: "rol", attributes: ["id", "nombreRol"] }],
  }],
};

const includeDefault = [
  { model: ViajePasajero, as: "pasajeros", include: [pasajeroAttr] },
  conductorAttr,
  {
    model: Horario,
    as: "horario",
    attributes: ["id", "horaSalida", "frecuenciaMinutos"],
    include: [
      {
        model: Ruta,
        as: "ruta",
        attributes: ["id", "nombre", "distanciaKm", "tiempoEstimadoMinutos", "rutaGeometria"],
        include: [
          { model: Comuna, as: "origen", attributes: ["id", "nombre"] },
          { model: Comuna, as: "destino", attributes: ["id", "nombre"] },
        ],
      },
    ],
  },
  {
    model: Vehiculo,
    as: "vehiculo",
    attributes: ["id", "placa", "capacidadPasajeros"],
  },
  { model: EstadoViaje, as: "estadoViaje", attributes: ["id", "nombre"] },
];

// Función y no objeto: Sequelize modifica el include al usarlo y no se puede compartir.
const usuarioSinCampos = () => ({ model: Usuario, as: "usuario", attributes: [] });

/**
 * La paginación con pasajeros (hasMany) arma una subconsulta que no ve las
 * tablas unidas; por eso la búsqueda va aparte y la página filtra por id.
 */
const idsQueCoinciden = async (q) => {
  const filas = await Viaje.findAll({
    attributes: ["id"],
    where: {
      [Op.or]: [
        { "$pasajeros.pasajero.usuario.nombres$": { [Op.iLike]: `%${q}%` } },
        { "$pasajeros.pasajero.usuario.apellidos$": { [Op.iLike]: `%${q}%` } },
        { "$conductor.usuario.nombres$": { [Op.iLike]: `%${q}%` } },
        { "$conductor.usuario.apellidos$": { [Op.iLike]: `%${q}%` } },
        { "$horario.ruta.nombre$": { [Op.iLike]: `%${q}%` } },
      ],
    },
    include: [
      {
        model: ViajePasajero,
        as: "pasajeros",
        attributes: [],
        include: [{ model: Pasajero, as: "pasajero", attributes: [], include: [usuarioSinCampos()] }],
      },
      { model: Conductor, as: "conductor", attributes: [], include: [usuarioSinCampos()] },
      { model: Horario, as: "horario", attributes: [], include: [{ model: Ruta, as: "ruta", attributes: [] }] },
    ],
    raw: true,
  });
  return [...new Set(filas.map((fila) => fila.id))];
};

exports.obtenerTodosConPaginacion = async (
  limit,
  offset,
  q,
  sortBy = "createdAt",
  sortOrder = "DESC",
  estadoId,
) => {
  const where = {};
  if (q) where.id = { [Op.in]: await idsQueCoinciden(q) };
  if (estadoId) {
    where.estadoId = { [Op.in]: String(estadoId).split(",").map(Number) };
  }
  return await Viaje.findAndCountAll({
    where,
    include: includeDefault,
    limit,
    offset,
    order: [[columnaDeOrden(Viaje, sortBy), sortOrder]],
    distinct: true,
  });
};

exports.obtenerPorId = async (id) => {
  const viaje = await Viaje.findByPk(id, {
    include: includeDefault,
  });
  if (!viaje) throw new Error("VIAJE_NO_ENCONTRADO");
  return viaje;
};

exports.obtenerDisponibles = async () => {
  return await Viaje.findAll({
    where: {
      estadoId: ESTADOS_VIAJE.BUSCANDO,
      conductorId: null,
    },
    include: includeDefault,
    order: [["createdAt", "DESC"]],
  });
};

exports.obtenerDisponiblesPasajero = async (pasajeroId) => {
  const viajesConPasajero = await ViajePasajero.findAll({
    attributes: ["viajeId"],
    where: { pasajeroId },
    raw: true,
  });
  const idsConPasajero = viajesConPasajero.map((v) => v.viajeId);

  const where = {
    estadoId: ESTADOS_VIAJE.ACEPTADO,
    vehiculoId: { [Op.ne]: null },
  };
  if (idsConPasajero.length > 0) {
    where.id = { [Op.notIn]: idsConPasajero };
  }

  return await Viaje.findAll({
    where,
    include: includeDefault,
    order: [["createdAt", "DESC"]],
  });
};

exports.obtenerMisViajes = async (usuarioId, esConductor) => {
  const where = esConductor
    ? { "$conductor.usuarioId$": usuarioId }
    : { "$pasajeros.pasajero.usuarioId$": usuarioId };

  return await Viaje.findAll({
    where,
    include: includeDefault,
    order: [["createdAt", "DESC"]],
  });
};

exports.crearViaje = async (datos) => {
  return await Viaje.create({ ...datos, estadoId: ESTADOS_VIAJE.BUSCANDO });
};

exports.agregarPasajero = async (viajeId, pasajeroId) => {
  return await ViajePasajero.create({ viajeId, pasajeroId });
};

exports.eliminarPasajero = async (viajeId, pasajeroId) => {
  return await ViajePasajero.destroy({ where: { viajeId, pasajeroId } });
};

exports.obtenerPorIdSimple = async (id) => {
  return await Viaje.findByPk(id);
};

exports.obtenerEnCursoPorPasajero = async (pasajeroId) => {
  return await Viaje.findOne({
    include: [{
      model: ViajePasajero,
      as: "pasajeros",
      where: { pasajeroId },
      required: true,
      attributes: [],
    }],
    where: { estadoId: ESTADOS_VIAJE.EN_CURSO },
  });
};

exports.contarPasajeros = async (viajeId) => {
  return await ViajePasajero.count({ where: { viajeId } });
};

exports.obtenerActivoPorConductor = async (conductorId, exceptoViajeId) => {
  const where = {
    conductorId,
    estadoId: [ESTADOS_VIAJE.ACEPTADO, ESTADOS_VIAJE.EN_CURSO],
  };
  if (exceptoViajeId) where.id = { [Op.ne]: exceptoViajeId };
  return await Viaje.findOne({
    where,
    attributes: ["id"],
  });
};

exports.obtenerActivoPorPasajero = async (pasajeroId) => {
  return await Viaje.findOne({
    include: [{
      model: ViajePasajero,
      as: "pasajeros",
      where: { pasajeroId },
      required: true,
      attributes: [],
    }],
    where: {
      estadoId: [ESTADOS_VIAJE.BUSCANDO, ESTADOS_VIAJE.ACEPTADO, ESTADOS_VIAJE.EN_CURSO],
    },
    attributes: ["id"],
  });
};

exports.obtenerActivoPorVehiculo = async (vehiculoId) => {
  return await Viaje.findOne({
    where: {
      vehiculoId,
      estadoId: [ESTADOS_VIAJE.ACEPTADO, ESTADOS_VIAJE.EN_CURSO],
    },
    attributes: ["id"],
    order: [["createdAt", "DESC"]],
  });
};

exports.obtenerPorConductorYHorario = async (
  conductorId,
  horarioId,
  excludeId,
) => {
  const where = { conductorId, horarioId };
  where.estadoId = {
    [Op.notIn]: [ESTADOS_VIAJE.FINALIZADO, ESTADOS_VIAJE.CANCELADO],
  };
  if (excludeId) where.id = { [Op.ne]: excludeId };
  return await Viaje.findOne({ where });
};

exports.actualizarViaje = async (id, datos) => {
  const viaje = await Viaje.findByPk(id);
  if (!viaje) throw new Error("VIAJE_NO_ENCONTRADO");
  return await viaje.update(datos);
};

exports.eliminarViaje = async (id) => {
  const viaje = await Viaje.findByPk(id);
  if (!viaje) throw new Error("VIAJE_NO_ENCONTRADO");
  await ViajePasajero.destroy({ where: { viajeId: id } });
  return await viaje.destroy();
};
