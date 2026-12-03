const comunaService = require("../services/comuna.service");
const comunaDto = require("../dtos/comuna.dto");


exports.obtenerTodas = async (req, res) => {
  const { paginaActual, registrosPorPagina, q, sortBy, sortOrder } =
    req.query;
  const resultado = await comunaService.obtenerTodas(
    paginaActual,
    registrosPorPagina,
    q,
    sortBy,
    sortOrder,
  );
  res.json({ success: true, ...resultado });
};

exports.obtenerPorId = async (req, res) => {
  const comuna = await comunaService.obtenerPorId(req.params.id);
  res.json({ success: true, data: comunaDto.RespuestaComunasDto(comuna) });
};

exports.crearComuna = async (req, res) => {
  const datos = req.body;
  const comuna = await comunaService.crearComuna(datos);
  res.status(201).json({
    success: true,
    message: "Comuna creada",
    data: comunaDto.RespuestaComunasDto(comuna),
  });
};

exports.actualizarComuna = async (req, res) => {
  const datos = req.body;
  const comuna = await comunaService.actualizarComuna(req.params.id, datos);
  res.json({
    success: true,
    message: "Comuna actualizada",
    data: comunaDto.RespuestaComunasDto(comuna),
  });
};

exports.eliminarComuna = async (req, res) => {
  await comunaService.eliminarComuna(req.params.id);
  res.json({ success: true, message: "Comuna eliminada" });
};
