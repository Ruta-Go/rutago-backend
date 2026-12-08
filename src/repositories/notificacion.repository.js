"use strict";

const { Op } = require("sequelize");
const { Notificacion } = require("../models");

exports.crear = async (datos) => Notificacion.create(datos);

exports.obtenerPorId = async (id) => Notificacion.findByPk(id);

const ORDEN = [
  ["leida", "ASC"],
  ["createdAt", "DESC"],
  ["id", "DESC"],
];

const filtroDeUsuario = (usuarioId, soloNoLeidas) => {
  const where = { usuarioId: Number(usuarioId) };
  if (soloNoLeidas) where.leida = false;
  return where;
};

exports.listarPorUsuario = async (usuarioId, soloNoLeidas = false) =>
  await Notificacion.findAll({ where: filtroDeUsuario(usuarioId, soloNoLeidas), order: ORDEN });

exports.listarPorUsuarioPaginado = async (usuarioId, soloNoLeidas, limit, offset) =>
  await Notificacion.findAndCountAll({
    where: filtroDeUsuario(usuarioId, soloNoLeidas),
    order: ORDEN,
    limit,
    offset,
  });

exports.contarNoLeidas = async (usuarioId) =>
  await Notificacion.count({
    where: { usuarioId: Number(usuarioId), leida: false },
  });

/** El filtro por usuario va en el UPDATE: nadie puede marcar la de otro. */
exports.marcarLeida = async (id, usuarioId) => {
  const [afectadas] = await Notificacion.update(
    { leida: true },
    { where: { id: Number(id), usuarioId: Number(usuarioId) } },
  );
  if (!afectadas) return null;
  return await Notificacion.findByPk(id);
};
