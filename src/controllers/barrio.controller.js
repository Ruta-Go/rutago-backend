const barrioService = require("../services/barrio.service");
const barrioDto = require("../dtos/barrio.dto");


exports.obtenerTodos = async (req, res) => {
  const { paginaActual, registrosPorPagina, q, comunaId, sortBy, sortOrder } =
    req.query;
  const resultado = await barrioService.obtenerTodos(
    paginaActual,
    registrosPorPagina,
    { comunaId, q },
    sortBy,
    sortOrder,
  );
  res.json({
    success: true,
    data: resultado.data.map(barrioDto.RespuestaBarriosDto),
    paginacion: resultado.paginacion,
  });
};

exports.obtenerPorId = async (req, res) => {
  const barrio = await barrioService.obtenerPorId(req.params.id);
  res.json({ success: true, data: barrioDto.RespuestaBarriosDto(barrio) });
};

exports.obtenerPorComuna = async (req, res) => {
  const barrios = await barrioService.obtenerPorComuna(req.params.comunaId);
  res.json({
    success: true,
    data: barrios.map(barrioDto.RespuestaBarriosDto),
  });
};

exports.crearBarrio = async (req, res) => {
  const datos = req.body;
  const barrio = await barrioService.crearBarrio(datos);
  res.status(201).json({
    success: true,
    message: "Barrio creado",
    data: barrioDto.RespuestaBarriosDto(barrio),
  });
};

exports.actualizarBarrio = async (req, res) => {
  const datos = req.body;
  const barrio = await barrioService.actualizarBarrio(req.params.id, datos);
  res.json({
    success: true,
    message: "Barrio actualizado",
    data: barrioDto.RespuestaBarriosDto(barrio),
  });
};

exports.eliminarBarrio = async (req, res) => {
  await barrioService.eliminarBarrio(req.params.id);
  res.json({ success: true, message: "Barrio eliminado" });
};
