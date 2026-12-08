const entidadService = require("../services/entidad.service");
const entidadDto = require("../dtos/entidad.dto");
const { conContexto } = require("../middlewares/error.middleware");


exports.obtenerTodos = async (req, res) => {
  const { paginaActual, registrosPorPagina, q, sortBy, sortOrder } =
    req.query;
  const resultado = await entidadService.obtenerTodos(
    paginaActual,
    registrosPorPagina,
    q,
    sortBy,
    sortOrder,
  );
  res.json({
    success: true,
    data: resultado.data.map(entidadDto.RespuestaEntidadesDto),
    paginacion: resultado.paginacion,
  });
};

exports.obtenerPorId = async (req, res) => {
  const entidad = await entidadService.obtenerPorId(req.params.id);
  res.json({
    success: true,
    data: entidadDto.RespuestaEntidadesDto(entidad),
  });
};

exports.obtenerMiEntidad = async (req, res) => {
  try {
    const entidad = await entidadService.obtenerPorUsuario(req.usuario.id);
    res.json({
      success: true,
      data: entidadDto.RespuestaEntidadesDto(entidad),
    });
  } catch (error) {
    throw conContexto(error, {
      ENTIDAD_NO_ENCONTRADA: [404, "No tienes perfil de entidad"],
    });
  }
};

exports.crearEntidad = async (req, res) => {
  const datos = req.body;
  const entidad = await entidadService.crearEntidad(datos);
  res.status(201).json({
    success: true,
    message: "Entidad creada",
    data: entidadDto.RespuestaEntidadesDto(entidad),
  });
};

exports.actualizarEntidad = async (req, res) => {
  const datos = req.body;
  const entidad = await entidadService.actualizarEntidad(
    req.params.id,
    datos,
  );
  res.json({
    success: true,
    message: "Entidad actualizada",
    data: entidadDto.RespuestaEntidadesDto(entidad),
  });
};

exports.actualizarMiEntidad = async (req, res) => {
  const datos = req.body;
  const entidad = await entidadService.actualizarMiEntidad(
    req.usuario.id,
    datos,
  );
  res.json({
    success: true,
    message: "Entidad actualizada",
    data: entidadDto.RespuestaEntidadesDto(entidad),
  });
};

exports.crearConUsuario = async (req, res) => {
  const resultado = await entidadService.crearConUsuario(req.body);
  res.status(201).json({
    success: true,
    message: "Entidad creada exitosamente",
    data: entidadDto.RespuestaEntidadesDto(resultado.entidad),
  });
};

exports.eliminar = async (req, res) => {
  await entidadService.eliminar(req.params.id);
  res.json({ success: true, message: "Entidad eliminada" });
};
