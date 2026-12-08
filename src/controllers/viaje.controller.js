const viajeService = require("../services/viaje.service");
const notificacionService = require("../services/notificacion.service");
const viajeDto = require("../dtos/viaje.dto");
const { ESTADOS_VIAJE } = require("../config/estados");
const { conContexto } = require("../middlewares/error.middleware");

/** La notificación es secundaria al cambio principal: nunca lo deshace. */
const avisar = async (fn, etiqueta) => {
  try {
    await fn();
  } catch (error) {
    console.warn(`[notificaciones] ${etiqueta}:`, error.message);
  }
};

/**
 * Lee el viaje antes del cambio para avisar también a quien deja de
 * participar (al finalizar o cancelar se quita el conductor).
 */
const cambiarYAvisar = async (req, etiqueta, cambiar, estadoDe) => {
  const anterior = await viajeService.obtenerPorId(req.params.id);
  const viaje = await cambiar();
  await avisar(
    () =>
      notificacionService.notificarCambioEstadoViaje(
        viaje,
        estadoDe(viaje),
        req.usuario.id,
        anterior,
      ),
    etiqueta,
  );
  return viaje;
};


exports.obtenerTodos = async (req, res) => {
  const { paginaActual, registrosPorPagina, q, sortBy, sortOrder, estadoId } =
    req.query;
  const resultado = await viajeService.obtenerTodos(
    paginaActual,
    registrosPorPagina,
    q,
    sortBy,
    sortOrder,
    estadoId,
  );
  res.json({
    success: true,
    data: resultado.data.map(viajeDto.RespuestaViajesDto),
    paginacion: resultado.paginacion,
  });
};

exports.obtenerDisponibles = async (req, res) => {
  const viajes = await viajeService.obtenerDisponibles(req.usuario.id);
  res.json({ success: true, data: viajes.map(viajeDto.RespuestaViajesDto) });
};

exports.obtenerPorId = async (req, res) => {
  const viaje = await viajeService.obtenerPorId(req.params.id);
  res.json({ success: true, data: viajeDto.RespuestaViajesDto(viaje) });
};

exports.obtenerMisViajes = async (req, res) => {
  const viajes = await viajeService.obtenerMisViajes(
    req.usuario.id,
    req.usuario.rolId,
  );
  res.json({ success: true, data: viajes.map(viajeDto.RespuestaViajesDto) });
};

exports.crearViaje = async (req, res) => {
  try {
    const viaje = await viajeService.crearViaje({ ...req.body, pasajeroId: req.usuario.id });
    await avisar(
      () => notificacionService.notificarNuevoPasajero(viaje, req.usuario.id),
      "viaje creado",
    );
    res
      .status(201)
      .json({
        success: true,
        message: "Viaje solicitado",
        data: viajeDto.RespuestaViajesDto(viaje),
      });
  } catch (error) {
    throw conContexto(error, {
      HORARIO_NO_ENCONTRADO: [400, "El horario seleccionado no existe"],
    });
  }
};

exports.actualizarViaje = async (req, res) => {
  try {
    const datos = req.body;
    const actualizar = () => viajeService.actualizarViaje(req.params.id, datos);
    const viaje = Object.prototype.hasOwnProperty.call(datos, "conductorId")
      ? await cambiarYAvisar(req, "viaje actualizado", actualizar, (v) => v.estadoId)
      : await actualizar();
    res.json({
      success: true,
      message: "Viaje actualizado",
      data: viajeDto.RespuestaViajesDto(viaje),
    });
  } catch (error) {
    throw conContexto(error, {
      HORARIO_NO_ENCONTRADO: [400, "El horario no existe"],
    });
  }
};

exports.aceptarViaje = async (req, res) => {
  try {
    const viaje = await cambiarYAvisar(
      req,
      "viaje aceptado",
      () =>
        viajeService.actualizarEstado(
          req.params.id,
          ESTADOS_VIAJE.ACEPTADO,
          req.usuario.id,
          req.body?.vehiculoId,
        ),
      () => ESTADOS_VIAJE.ACEPTADO,
    );
    res.json({
      success: true,
      message: "Viaje aceptado",
      data: viajeDto.RespuestaViajesDto(viaje),
    });
  } catch (error) {
    throw conContexto(error, {
      VEHICULO_NO_ENCONTRADO: [400, "El vehículo seleccionado no existe"],
    });
  }
};

exports.iniciarViaje = async (req, res) => {
  const viaje = await cambiarYAvisar(
    req,
    "viaje iniciado",
    () => viajeService.actualizarEstado(req.params.id, ESTADOS_VIAJE.EN_CURSO),
    () => ESTADOS_VIAJE.EN_CURSO,
  );
  res.json({
    success: true,
    message: "Viaje iniciado",
    data: viajeDto.RespuestaViajesDto(viaje),
  });
};

exports.finalizarViaje = async (req, res) => {
  const viaje = await cambiarYAvisar(
    req,
    "viaje finalizado",
    () => viajeService.actualizarEstado(req.params.id, ESTADOS_VIAJE.FINALIZADO),
    () => ESTADOS_VIAJE.FINALIZADO,
  );
  res.json({
    success: true,
    message: "Viaje finalizado",
    data: viajeDto.RespuestaViajesDto(viaje),
  });
};

exports.cancelarViaje = async (req, res) => {
  const viaje = await cambiarYAvisar(
    req,
    "viaje cancelado",
    () => viajeService.actualizarEstado(req.params.id, ESTADOS_VIAJE.CANCELADO),
    () => ESTADOS_VIAJE.CANCELADO,
  );
  res.json({
    success: true,
    message: "Viaje cancelado",
    data: viajeDto.RespuestaViajesDto(viaje),
  });
};

exports.obtenerDisponiblesPasajero = async (req, res) => {
  const viajes = await viajeService.obtenerDisponiblesPasajero(
    req.usuario.id,
  );
  res.json({ success: true, data: viajes.map(viajeDto.RespuestaViajesDto) });
};

exports.unirseAViaje = async (req, res) => {
  const viaje = await viajeService.unirseAViaje(
    req.params.id,
    req.usuario.id,
  );
  await avisar(
    () => notificacionService.notificarNuevoPasajero(viaje, req.usuario.id),
    "pasajero unido",
  );
  res.json({
    success: true,
    message: "Te has unido al viaje",
    data: viajeDto.RespuestaViajesDto(viaje),
  });
};

exports.bajarseDeViaje = async (req, res) => {
  const viaje = await viajeService.bajarseDeViaje(
    req.params.id,
    req.usuario.id,
  );
  res.json({
    success: true,
    message: "Te has retirado del viaje",
    data: viajeDto.RespuestaViajesDto(viaje),
  });
};

exports.eliminarViaje = async (req, res) => {
  await viajeService.eliminarViaje(req.params.id);
  res.json({ success: true, message: "Viaje eliminado permanentemente" });
};
