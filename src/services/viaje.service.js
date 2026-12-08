const viajeRepository = require("../repositories/viaje.repository");
const horarioRepository = require("../repositories/horario.repository");
const conductorRepository = require("../repositories/conductor.repository");
const pasajeroRepository = require("../repositories/pasajero.repository");
const vehiculoRepository = require("../repositories/vehiculo.repository");
const { ROLES } = require("../config/roles");
const {
  formatearRespuestaPaginada,
  calcularOffset,
} = require("../helpers/paginacion.helper");
const {
  ESTADOS_VIAJE,
  ESTADOS_CONDUCTOR,
  ESTADOS_VEHICULO,
  TRANSICIONES_VIAJE,
} = require("../config/estados");

const ESTADOS_VALIDOS = Object.values(ESTADOS_VIAJE);

const MAPA_VEHICULO = {
  [ESTADOS_VIAJE.BUSCANDO]: ESTADOS_VEHICULO.EN_TERMINAL,
  [ESTADOS_VIAJE.ACEPTADO]: ESTADOS_VEHICULO.PROXIMO,
  [ESTADOS_VIAJE.EN_CURSO]: ESTADOS_VEHICULO.EN_RUTA,
  [ESTADOS_VIAJE.FINALIZADO]: ESTADOS_VEHICULO.EN_TERMINAL,
  [ESTADOS_VIAJE.CANCELADO]: ESTADOS_VEHICULO.EN_TERMINAL,
};

const esTerminal = (estadoId) =>
  estadoId === ESTADOS_VIAJE.FINALIZADO || estadoId === ESTADOS_VIAJE.CANCELADO;

const admiteCambioDePasajeros = (estadoId) =>
  estadoId === ESTADOS_VIAJE.BUSCANDO || estadoId === ESTADOS_VIAJE.ACEPTADO;

const esPasajeroDe = (viaje, pasajeroId) =>
  (viaje.pasajeros || []).some((vp) => vp.pasajeroId === pasajeroId);

const obtenerPasajeroOFallar = async (usuarioId) => {
  const pasajero = await pasajeroRepository.obtenerPorUsuario(usuarioId);
  if (!pasajero) throw new Error("PASAJERO_SIN_PERFIL");
  return pasajero;
};

const obtenerConductorOFallar = async (usuarioId) => {
  const conductor = await conductorRepository.obtenerPorUsuario(usuarioId);
  if (!conductor) throw new Error("CONDUCTOR_SIN_PERFIL");
  return conductor;
};

const obtenerViajeOFallar = async (id, { simple = false } = {}) => {
  const viaje = simple
    ? await viajeRepository.obtenerPorIdSimple(id)
    : await viajeRepository.obtenerPorId(id);
  if (!viaje) throw new Error("VIAJE_NO_ENCONTRADO");
  return viaje;
};

const validarHorario = async (horarioId) => {
  if (!horarioId) return;
  const horario = await horarioRepository.obtenerPorId(horarioId);
  if (!horario) throw new Error("HORARIO_NO_ENCONTRADO");
};

const validarConductorLibreEnHorario = async (conductorId, viaje) => {
  if (!viaje.horarioId) return;
  const existente = await viajeRepository.obtenerPorConductorYHorario(
    conductorId,
    viaje.horarioId,
    viaje.id,
  );
  if (existente) throw new Error("CONDUCTOR_OCUPADO_EN_HORARIO");
};

const actualizarEstadoVehiculo = async (vehiculoId, nuevoEstadoViaje) => {
  const estadoVehiculo = MAPA_VEHICULO[nuevoEstadoViaje];
  if (!vehiculoId || !estadoVehiculo) return;
  await vehiculoRepository.actualizarVehiculo(vehiculoId, {
    estadoId: estadoVehiculo,
  });
};

/** Vuelve a disponible solo si el conductor no tiene otro viaje activo. */
const liberarConductor = async (conductorId, viajeId) => {
  if (!conductorId) return;
  if (await viajeRepository.obtenerActivoPorConductor(conductorId, viajeId)) return;
  const conductor = await conductorRepository.obtenerPorId(conductorId);
  if (conductor) {
    await conductorRepository.actualizarEstado(
      conductor.id,
      ESTADOS_CONDUCTOR.DISPONIBLE,
    );
  }
};

exports.obtenerTodos = async (
  paginaActual = 1,
  registrosPorPagina = 10,
  q,
  sortBy = "createdAt",
  sortOrder = "DESC",
  estadoId,
) => {
  const offset = calcularOffset(paginaActual, registrosPorPagina);
  const limit = parseInt(registrosPorPagina);

  const { count, rows } = await viajeRepository.obtenerTodosConPaginacion(
    limit,
    offset,
    q,
    sortBy,
    sortOrder,
    estadoId,
  );

  return formatearRespuestaPaginada(
    rows,
    count,
    paginaActual,
    registrosPorPagina,
  );
};

exports.obtenerDisponibles = async () => {
  return await viajeRepository.obtenerDisponibles();
};

exports.obtenerDisponiblesPasajero = async (usuarioId) => {
  const pasajero = await pasajeroRepository.obtenerPorUsuario(usuarioId);
  if (!pasajero) return [];
  return await viajeRepository.obtenerDisponiblesPasajero(pasajero.id);
};

exports.unirseAViaje = async (viajeId, usuarioId) => {
  const { id: pasajeroId } = await obtenerPasajeroOFallar(usuarioId);
  const viaje = await obtenerViajeOFallar(viajeId);

  if (viaje.estadoId !== ESTADOS_VIAJE.ACEPTADO || !viaje.vehiculo) {
    throw new Error("VIAJE_NO_DISPONIBLE");
  }
  if (esPasajeroDe(viaje, pasajeroId)) throw new Error("YA_ES_PASAJERO");

  const enCurso = await viajeRepository.obtenerEnCursoPorPasajero(pasajeroId);
  if (enCurso) throw new Error("PASAJERO_EN_VIAJE");

  const capacidad = viaje.vehiculo.capacidadPasajeros || 0;
  const ocupados = (viaje.pasajeros || []).length;
  if (ocupados >= capacidad) throw new Error("VIAJE_SIN_CUPO");

  await viajeRepository.agregarPasajero(viajeId, pasajeroId);
  return await viajeRepository.obtenerPorId(viajeId);
};

exports.bajarseDeViaje = async (viajeId, usuarioId) => {
  const { id: pasajeroId } = await obtenerPasajeroOFallar(usuarioId);
  const viaje = await obtenerViajeOFallar(viajeId);

  if (!esPasajeroDe(viaje, pasajeroId)) throw new Error("NO_ES_PASAJERO");
  // Bajarse borra la inscripción: una vez iniciado el viaje, eso borraría el historial.
  if (!admiteCambioDePasajeros(viaje.estadoId)) throw new Error("VIAJE_NO_PERMITE_BAJARSE");

  await viajeRepository.eliminarPasajero(viajeId, pasajeroId);

  const quedaVacia =
    viaje.estadoId === ESTADOS_VIAJE.BUSCANDO &&
    !viaje.conductorId &&
    (viaje.pasajeros || []).length <= 1;
  if (quedaVacia) {
    return await exports.actualizarEstado(viajeId, ESTADOS_VIAJE.CANCELADO);
  }

  return await viajeRepository.obtenerPorId(viajeId);
};

exports.obtenerPorId = async (id) => {
  return await viajeRepository.obtenerPorId(id);
};

exports.obtenerMisViajes = async (usuarioId, rolId) => {
  const esConductor = rolId === ROLES.CONDUCTOR;
  return await viajeRepository.obtenerMisViajes(usuarioId, esConductor);
};

exports.crearViaje = async ({ pasajeroId: usuarioIdPasajero, ...datos }) => {
  let pasajeroId = null;
  if (usuarioIdPasajero) {
    const pasajero = await pasajeroRepository.obtenerPorUsuario(usuarioIdPasajero);
    pasajeroId = pasajero ? pasajero.id : null;
  }

  if (datos.precioEstimado !== undefined && datos.precioEstimado !== null) {
    const precio = parseFloat(datos.precioEstimado);
    if (isNaN(precio) || precio < 0) throw new Error("PRECIO_INVALIDO");
    datos.precioEstimado = precio;
  }

  await validarHorario(datos.horarioId);

  const viaje = await viajeRepository.crearViaje(datos);
  if (pasajeroId) await viajeRepository.agregarPasajero(viaje.id, pasajeroId);

  return await viajeRepository.obtenerPorId(viaje.id);
};

exports.actualizarViaje = async (id, datos) => {
  const viaje = await obtenerViajeOFallar(id, { simple: true });
  await validarHorario(datos.horarioId);

  if (esTerminal(viaje.estadoId)) {
    datos.estadoId = ESTADOS_VIAJE.BUSCANDO;
    datos.conductorId = null;
    await actualizarEstadoVehiculo(viaje.vehiculoId, ESTADOS_VIAJE.BUSCANDO);
    await viajeRepository.actualizarViaje(id, datos);
    return await viajeRepository.obtenerPorId(id);
  }

  if ("conductorId" in datos) {
    const nuevoCondUsuarioId = datos.conductorId;
    delete datos.conductorId;
    const nuevoCondId = nuevoCondUsuarioId
      ? (await obtenerConductorOFallar(nuevoCondUsuarioId)).id
      : null;
    const viejoCondId = viaje.conductorId;

    if (nuevoCondId && nuevoCondId !== viejoCondId) {
      await validarConductorLibreEnHorario(nuevoCondId, viaje);
      datos.conductorId = nuevoCondId;
      datos.estadoId = ESTADOS_VIAJE.ACEPTADO;
      await actualizarEstadoVehiculo(viaje.vehiculoId, ESTADOS_VIAJE.ACEPTADO);
    } else if (!nuevoCondId && viejoCondId) {
      datos.conductorId = null;
      datos.estadoId = ESTADOS_VIAJE.BUSCANDO;
      await actualizarEstadoVehiculo(viaje.vehiculoId, ESTADOS_VIAJE.BUSCANDO);
    }

    if (viejoCondId && viejoCondId !== nuevoCondId) {
      await liberarConductor(viejoCondId, viaje.id);
    }
  }

  await viajeRepository.actualizarViaje(id, datos);
  return await viajeRepository.obtenerPorId(id);
};

const aceptarViaje = async (viaje, usuarioConductorId, vehiculoId) => {
  if (!usuarioConductorId) throw new Error("SE_REQUIERE_CONDUCTOR");
  const conductor = await obtenerConductorOFallar(usuarioConductorId);
  await validarConductorLibreEnHorario(conductor.id, viaje);

  const datosActualizar = {
    estadoId: ESTADOS_VIAJE.ACEPTADO,
    conductorId: conductor.id,
  };

  const idVehiculo = vehiculoId || viaje.vehiculoId;
  const vehiculo = idVehiculo ? await vehiculoRepository.obtenerPorId(idVehiculo) : null;
  if (vehiculoId && !vehiculo) throw new Error("VEHICULO_NO_ENCONTRADO");

  if (vehiculo) {
    if (await viajeRepository.obtenerActivoPorVehiculo(vehiculo.id)) {
      throw new Error("VEHICULO_OCUPADO");
    }
    const inscritos = await viajeRepository.contarPasajeros(viaje.id);
    if (inscritos > (vehiculo.capacidadPasajeros || 0)) {
      throw new Error("VEHICULO_SIN_PUESTOS");
    }
    datosActualizar.vehiculoId = vehiculo.id;
  }

  await actualizarEstadoVehiculo(vehiculo?.id, ESTADOS_VIAJE.ACEPTADO);
  await viajeRepository.actualizarViaje(viaje.id, datosActualizar);
  return await viajeRepository.obtenerPorId(viaje.id);
};

exports.actualizarEstado = async (
  id,
  nuevoEstadoId,
  conductorId = null,
  vehiculoId = null,
) => {
  const viaje = await obtenerViajeOFallar(id, { simple: true });

  nuevoEstadoId = Number(nuevoEstadoId);
  if (!ESTADOS_VALIDOS.includes(nuevoEstadoId)) {
    throw new Error("ESTADO_NO_VALIDO");
  }

  const transicionesPermitidas = TRANSICIONES_VIAJE[viaje.estadoId] || [];
  if (!transicionesPermitidas.includes(nuevoEstadoId)) {
    throw new Error("TRANSICION_ESTADO_NO_VALIDA");
  }

  if (nuevoEstadoId === ESTADOS_VIAJE.ACEPTADO) {
    return await aceptarViaje(viaje, conductorId, vehiculoId);
  }

  const datosActualizar = { estadoId: nuevoEstadoId };
  if (esTerminal(nuevoEstadoId)) datosActualizar.conductorId = null;

  await viajeRepository.actualizarViaje(id, datosActualizar);
  await actualizarEstadoVehiculo(viaje.vehiculoId, nuevoEstadoId);
  if (esTerminal(nuevoEstadoId)) await liberarConductor(viaje.conductorId, viaje.id);

  return await viajeRepository.obtenerPorId(id);
};

exports.eliminarViaje = async (id) => {
  return await viajeRepository.eliminarViaje(id);
};
