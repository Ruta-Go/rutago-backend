const pasajeroService = require("../services/pasajero.service");
const pasajeroDto = require("../dtos/pasajero.dto");
const { conContexto } = require("../middlewares/error.middleware");


exports.obtenerTodos = async (req, res) => {
  const { paginaActual, registrosPorPagina, q, sortBy, sortOrder } =
    req.query;
  const resultado = await pasajeroService.obtenerTodos(
    paginaActual,
    registrosPorPagina,
    q,
    sortBy,
    sortOrder,
  );
  res.json({
    success: true,
    data: resultado.data.map(pasajeroDto.RespuestaPasajerosDto),
    paginacion: resultado.paginacion,
  });
};

exports.obtenerPorId = async (req, res) => {
  const pasajero = await pasajeroService.obtenerPorId(req.params.id);
  res.json({
    success: true,
    data: pasajeroDto.RespuestaPasajerosDto(pasajero),
  });
};

exports.obtenerPorUsuarioId = async (req, res) => {
  try {
    const pasajero = await pasajeroService.obtenerPorUsuario(
      req.params.usuarioId,
    );
    res.json({
      success: true,
      data: pasajeroDto.RespuestaPasajerosDto(pasajero),
    });
  } catch (error) {
    throw conContexto(error, {
      PASAJERO_NO_ENCONTRADO: [404, "Perfil de pasajero no encontrado"],
    });
  }
};

exports.obtenerMiPerfil = async (req, res) => {
  try {
    const pasajero = await pasajeroService.obtenerPorUsuario(req.usuario.id);
    res.json({
      success: true,
      data: pasajeroDto.RespuestaPasajerosDto(pasajero),
    });
  } catch (error) {
    throw conContexto(error, {
      PASAJERO_NO_ENCONTRADO: [404, "No tienes perfil de pasajero"],
    });
  }
};

exports.crear = async (req, res) => {
  const datos = req.body;
  const pasajero = await pasajeroService.crear(datos);
  res.status(201).json({
    success: true,
    message: "Pasajero creado",
    data: pasajeroDto.RespuestaPasajerosDto(pasajero),
  });
};

exports.actualizar = async (req, res) => {
  const datos = req.body;
  const pasajero = await pasajeroService.actualizar(req.params.id, datos);
  res.json({
    success: true,
    message: "Pasajero actualizado",
    data: pasajeroDto.RespuestaPasajerosDto(pasajero),
  });
};

exports.actualizarMiPerfil = async (req, res) => {
  const datos = req.body;
  const pasajero = await pasajeroService.actualizarMiPerfil(
    req.usuario.id,
    datos,
  );
  res.json({
    success: true,
    message: "Pasajero actualizado",
    data: pasajeroDto.RespuestaPasajerosDto(pasajero),
  });
};

exports.crearConUsuario = async (req, res) => {
  const resultado = await pasajeroService.crearConUsuario(req.body);
  res.status(201).json({
    success: true,
    message: "Pasajero creado exitosamente",
    data: pasajeroDto.RespuestaPasajerosDto(resultado.pasajero),
  });
};

exports.eliminar = async (req, res) => {
  await pasajeroService.eliminar(req.params.id);
  res.json({ success: true, message: "Pasajero eliminado" });
};
