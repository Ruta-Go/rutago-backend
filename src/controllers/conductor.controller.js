const conductorService = require("../services/conductor.service");
const conductorDto = require("../dtos/conductor.dto");
const { conContexto } = require("../middlewares/error.middleware");


exports.obtenerTodos = async (req, res) => {
  const { paginaActual, registrosPorPagina, q, sortBy, sortOrder } =
    req.query;
  const resultado = await conductorService.obtenerTodos(
    paginaActual,
    registrosPorPagina,
    q,
    sortBy,
    sortOrder,
  );
  res.json({
    success: true,
    data: resultado.data.map(conductorDto.RespuestaConductoresDto),
    paginacion: resultado.paginacion,
  });
};

exports.obtenerPorId = async (req, res) => {
  const conductor = await conductorService.obtenerPorId(req.params.id);
  res.json({
    success: true,
    data: conductorDto.RespuestaConductoresDto(conductor),
  });
};

exports.obtenerMiPerfil = async (req, res) => {
  try {
    const conductor = await conductorService.obtenerPorUsuario(req.usuario.id);
    res.json({
      success: true,
      data: conductorDto.RespuestaConductoresDto(conductor),
    });
  } catch (error) {
    throw conContexto(error, {
      CONDUCTOR_NO_ENCONTRADO: [404, "No tienes perfil de conductor"],
    });
  }
};

exports.crear = async (req, res) => {
  const datos = req.body;
  const conductor = await conductorService.crear(datos);
  res.status(201).json({
    success: true,
    message: "Conductor creado",
    data: conductorDto.RespuestaConductoresDto(conductor),
  });
};

exports.actualizar = async (req, res) => {
  const datos = req.body;
  const conductor = await conductorService.actualizar(req.params.id, datos);
  res.json({
    success: true,
    message: "Conductor actualizado",
    data: conductorDto.RespuestaConductoresDto(conductor),
  });
};

exports.actualizarMiPerfil = async (req, res) => {
  const datos = req.body;
  const conductor = await conductorService.actualizarMiPerfil(
    req.usuario.id,
    datos,
  );
  res.json({
    success: true,
    message: "Conductor actualizado",
    data: conductorDto.RespuestaConductoresDto(conductor),
  });
};

exports.cambiarEstado = async (req, res) => {
  const { estadoId } = req.body;
  const conductor = await conductorService.actualizarEstado(
    req.params.id,
    estadoId,
  );
  res.json({ success: true, message: "Estado actualizado", data: conductor });
};

exports.crearConUsuario = async (req, res) => {
  const resultado = await conductorService.crearConUsuario(req.body);
  res.status(201).json({
    success: true,
    message: "Conductor creado exitosamente",
    data: conductorDto.RespuestaConductoresDto(resultado.conductor),
  });
};

exports.eliminar = async (req, res) => {
  await conductorService.eliminar(req.params.id);
  res.json({ success: true, message: "Conductor eliminado" });
};
