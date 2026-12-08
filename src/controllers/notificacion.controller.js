"use strict";

const notificacionService = require("../services/notificacion.service");
const pushTokenService = require("../services/pushToken.service");

exports.listar = async (req, res) => {
  const { paginaActual, registrosPorPagina } = req.query;
  const soloNoLeidas = String(req.query.soloNoLeidas) === "true";
  if (!paginaActual) {
    const data = await notificacionService.listar(req.usuario.id, soloNoLeidas);
    return res.json({ success: true, data });
  }
  const resultado = await notificacionService.listarPaginado(
    req.usuario.id,
    soloNoLeidas,
    paginaActual,
    registrosPorPagina,
  );
  res.json({ success: true, data: resultado.data, paginacion: resultado.paginacion });
};

exports.contarNoLeidas = async (req, res) => {
  const total = await notificacionService.contarNoLeidas(req.usuario.id);
  res.json({ success: true, data: { total } });
};

exports.marcarLeida = async (req, res) => {
  const data = await notificacionService.marcarLeida(
    req.params.id,
    req.usuario.id,
  );
  res.json({ success: true, message: "Notificación marcada como leída", data });
};

/** Creación real por administrador; no genera datos de ejemplo automáticos. */
exports.crear = async (req, res) => {
  const data = await notificacionService.crear(req.body);
  res.status(201).json({
    success: true,
    message: "Notificación creada",
    data,
  });
};

/** Registro del token Expo del dispositivo del usuario autenticado. */
exports.registrarPushToken = async (req, res) => {
  const data = await pushTokenService.registrar(req.usuario.id, req.body);
  res.status(201).json({
    success: true,
    message: "Token push registrado",
    data,
  });
};
