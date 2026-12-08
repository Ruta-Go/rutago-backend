"use strict";

const notificacionRepository = require("../repositories/notificacion.repository");
const notificacionDto = require("../dtos/notificacion.dto");
const tiempoReal = require("../services/tiempo-real.service");
const pushTokenService = require("../services/pushToken.service");
const { ESTADOS_VIAJE } = require("../config/estados");
const {
  calcularOffset,
  formatearRespuestaPaginada,
} = require("../helpers/paginacion.helper");

const MENSAJES_ESTADO = {
  [ESTADOS_VIAJE.BUSCANDO]: "El viaje vuelve a estar disponible.",
  [ESTADOS_VIAJE.ACEPTADO]: "Un conductor aceptó el viaje.",
  [ESTADOS_VIAJE.EN_CURSO]: "El viaje está en curso.",
  [ESTADOS_VIAJE.FINALIZADO]: "El viaje finalizó correctamente.",
  [ESTADOS_VIAJE.CANCELADO]: "El viaje fue cancelado.",
};

const difundir = (usuarioId, tipo, payload) => {
  try {
    tiempoReal.publicarAUsuario(usuarioId, tipo, payload);
  } catch (error) {
    console.warn("[notificaciones] no se pudo difundir por WebSocket:", error.message);
  }
};

// No se espera a Expo: la respuesta al cliente no depende del envío push.
const enviarPush = (dto) => {
  pushTokenService
    .enviarAUsuario(dto.usuarioId, {
      titulo: dto.titulo,
      mensaje: dto.mensaje,
      datos: { notificacionId: dto.id, viajeId: dto.viajeId, tipo: dto.tipo },
    })
    .catch((error) => {
      console.warn("[notificaciones] no se pudo enviar el push:", error.message);
    });
};

const serializarDatos = (datos) =>
  datos === undefined || datos === null ? null : JSON.stringify(datos);

exports.crear = async (datos) => {
  const notificacion = await notificacionRepository.crear({
    usuarioId: Number(datos.usuarioId),
    viajeId: datos.viajeId ? Number(datos.viajeId) : null,
    tipo: datos.tipo,
    titulo: datos.titulo,
    mensaje: datos.mensaje,
    datos: serializarDatos(datos.datos),
    leida: false,
  });
  const dto = notificacionDto.RespuestaNotificacionDto(notificacion);
  difundir(notificacion.usuarioId, "notificacion", dto);
  enviarPush(dto);
  return dto;
};

exports.listar = async (usuarioId, soloNoLeidas = false) => {
  const notificaciones = await notificacionRepository.listarPorUsuario(
    usuarioId,
    soloNoLeidas,
  );
  return notificaciones.map(notificacionDto.RespuestaNotificacionDto);
};

exports.listarPaginado = async (
  usuarioId,
  soloNoLeidas,
  paginaActual = 1,
  registrosPorPagina = 20,
) => {
  const limite = Math.max(1, parseInt(registrosPorPagina, 10) || 20);
  const { count, rows } = await notificacionRepository.listarPorUsuarioPaginado(
    usuarioId,
    soloNoLeidas,
    limite,
    calcularOffset(paginaActual, limite),
  );
  return formatearRespuestaPaginada(
    rows.map(notificacionDto.RespuestaNotificacionDto),
    count,
    paginaActual,
    limite,
  );
};

exports.contarNoLeidas = async (usuarioId) =>
  await notificacionRepository.contarNoLeidas(usuarioId);

exports.marcarLeida = async (id, usuarioId) => {
  const notificacion = await notificacionRepository.marcarLeida(id, usuarioId);
  if (!notificacion) throw new Error("NOTIFICACION_NO_ENCONTRADA");
  const dto = notificacionDto.RespuestaNotificacionDto(notificacion);
  difundir(usuarioId, "notificacion_leida", { id: dto.id });
  return dto;
};

const destinatariosDelViaje = (viaje) => {
  const ids = new Set();
  const delConductor =
    viaje?.conductor?.usuarioId ??
    viaje?.conductor?.usuario?.id ??
    viaje?.conductor?.usuario?.usuarioId;
  if (delConductor) ids.add(Number(delConductor));

  for (const inscripcion of viaje?.pasajeros || []) {
    const delPasajero =
      inscripcion?.pasajero?.usuarioId ??
      inscripcion?.pasajero?.usuario?.id ??
      inscripcion?.pasajero?.usuario?.usuarioId ??
      inscripcion?.usuarioId ??
      inscripcion?.usuario?.id;
    if (delPasajero) ids.add(Number(delPasajero));
  }
  return [...ids];
};

/**
 * Notifica a los participantes reales del viaje. Quien ejecuta la acción
 * queda excluido: no se auto-notifica de su propio cambio.
 */
exports.notificarCambioEstadoViaje = async (
  viaje,
  estadoId,
  actorUsuarioId = null,
  viajeAnterior = null,
) => {
  const mensaje = MENSAJES_ESTADO[Number(estadoId)];
  if (!mensaje || !viaje?.id) return [];

  // El viaje anterior trae a quien deja de participar (p. ej. el conductor al finalizar).
  const destinatarios = new Set([
    ...destinatariosDelViaje(viajeAnterior),
    ...destinatariosDelViaje(viaje),
  ]);

  const creadas = [];
  for (const usuarioId of destinatarios) {
    if (actorUsuarioId && usuarioId === Number(actorUsuarioId)) continue;
    creadas.push(
      await exports.crear({
        usuarioId,
        viajeId: viaje.id,
        tipo: "viaje_estado",
        titulo: "Actualización de tu viaje",
        mensaje,
        datos: { estadoId: Number(estadoId), viajeId: viaje.id },
      }),
    );
  }
  return creadas;
};

/** Avisa al conductor cuando un pasajero se une a su viaje. */
exports.notificarNuevoPasajero = async (viaje, actorUsuarioId) => {
  const conductorId =
    viaje?.conductor?.usuarioId ??
    viaje?.conductor?.usuario?.id ??
    viaje?.conductor?.usuario?.usuarioId;
  if (!conductorId || Number(conductorId) === Number(actorUsuarioId)) return [];

  return [
    await exports.crear({
      usuarioId: Number(conductorId),
      viajeId: viaje.id,
      tipo: "viaje_pasajero",
      titulo: "Nuevo pasajero en tu viaje",
      mensaje: "Un pasajero se unió a tu viaje.",
      datos: { viajeId: viaje.id },
    }),
  ];
};
