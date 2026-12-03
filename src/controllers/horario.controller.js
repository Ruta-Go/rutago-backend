const horarioService = require("../services/horario.service");
const horarioDto = require("../dtos/horario.dto");


exports.obtenerTodos = async (req, res) => {
  const { paginaActual, registrosPorPagina, q, sortBy, sortOrder } =
    req.query;
  const resultado = await horarioService.obtenerTodos(
    paginaActual,
    registrosPorPagina,
    q,
    sortBy,
    sortOrder,
  );
  res.json({
    success: true,
    data: resultado.data.map(horarioDto.RespuestaHorariosDto),
    paginacion: resultado.paginacion,
  });
};

exports.obtenerPorRuta = async (req, res) => {
  const horarios = await horarioService.obtenerPorRuta(req.params.rutaId);
  res.json({
    success: true,
    data: horarios.map(horarioDto.RespuestaHorariosDto),
  });
};

exports.obtenerPorId = async (req, res) => {
  const horario = await horarioService.obtenerPorId(req.params.id);
  res.json({ success: true, data: horarioDto.RespuestaHorariosDto(horario) });
};

exports.crearHorario = async (req, res) => {
  const datos = req.body;
  const horario = await horarioService.crearHorario(datos);
  res.status(201).json({
    success: true,
    message: "Horario creado",
    data: horarioDto.RespuestaHorariosDto(horario),
  });
};

exports.actualizarHorario = async (req, res) => {
  const datos = req.body;
  const horario = await horarioService.actualizarHorario(
    req.params.id,
    datos,
  );
  res.json({
    success: true,
    message: "Horario actualizado",
    data: horarioDto.RespuestaHorariosDto(horario),
  });
};

exports.eliminarHorario = async (req, res) => {
  await horarioService.eliminarHorario(req.params.id);
  res.json({ success: true, message: "Horario eliminado" });
};
