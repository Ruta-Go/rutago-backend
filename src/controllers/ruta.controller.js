const rutaService = require("../services/ruta.service");
const geoService = require("../services/geo.service");
const rutaDto = require("../dtos/ruta.dto");


exports.obtenerTodas = async (req, res) => {
  const { paginaActual, registrosPorPagina, q, sortBy, sortOrder } =
    req.query;
  const resultado = await rutaService.obtenerTodas(
    paginaActual,
    registrosPorPagina,
    q,
    sortBy,
    sortOrder,
  );
  res.json({
    success: true,
    data: resultado.data.map(rutaDto.RespuestaRutasDto),
    paginacion: resultado.paginacion,
  });
};

exports.obtenerCercanas = async (req, res) => {
  const resultado = await geoService.obtenerRutasCercanas(req.body);
  res.json({
    success: true,
    motor: resultado.motor,
    data: resultado.rutas,
  });
};

exports.obtenerPorId = async (req, res) => {
  const ruta = await rutaService.obtenerPorId(req.params.id);
  res.json({ success: true, data: rutaDto.RespuestaRutasDto(ruta) });
};

exports.crearRuta = async (req, res) => {
  const datos = req.body;
  const ruta = await rutaService.crearRuta(datos);
  res.status(201).json({
    success: true,
    message: "Ruta creada",
    data: rutaDto.RespuestaRutasDto(ruta),
  });
};

exports.actualizarRuta = async (req, res) => {
  const datos = req.body;
  const ruta = await rutaService.actualizarRuta(req.params.id, datos);
  res.json({
    success: true,
    message: "Ruta actualizada",
    data: rutaDto.RespuestaRutasDto(ruta),
  });
};

exports.buscarPorDestino = async (req, res) => {
  const rutas = await rutaService.buscarPorDestino(req.params.destino);
  res.json({ success: true, data: rutas.map(rutaDto.RespuestaRutasDto) });
};

exports.buscarPorParadas = async (req, res) => {
  const rutas = await rutaService.buscarPorParadas(
    req.query.origen,
    req.query.destino,
  );
  res.json({ success: true, data: rutas });
};

exports.eliminarRuta = async (req, res) => {
  await rutaService.eliminarRuta(req.params.id);
  res.json({ success: true, message: "Ruta eliminada" });
};
