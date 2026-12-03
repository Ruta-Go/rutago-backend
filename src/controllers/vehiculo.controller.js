const vehiculoService = require("../services/vehiculo.service");
const vehiculoDto = require("../dtos/vehiculo.dto");

exports.obtenerTodos = async (req, res) => {
  const { paginaActual, registrosPorPagina, q, estadoId, sortBy, sortOrder } =
    req.query;
  const resultado = await vehiculoService.obtenerTodos(
    paginaActual,
    registrosPorPagina,
    q,
    estadoId,
    sortBy,
    sortOrder,
  );
  res.json({
    success: true,
    data: resultado.data.map(vehiculoDto.RespuestaVehiculosDto),
    paginacion: resultado.paginacion,
  });
};

exports.obtenerPorId = async (req, res) => {
  const vehiculo = await vehiculoService.obtenerPorId(req.params.id);
  res.json({
    success: true,
    data: vehiculoDto.RespuestaVehiculosDto(vehiculo),
  });
};

exports.obtenerUbicacion = async (req, res) => {
  const ubicacion = await vehiculoService.obtenerUbicacion(req.params.id);
  res.json({ success: true, data: ubicacion });
};

exports.actualizarUbicacion = async (req, res) => {
  const vehiculo = await vehiculoService.actualizarUbicacion(
    req.params.id,
    req.body,
  );
  res.json({
    success: true,
    message: "Ubicación actualizada",
    data: vehiculo,
  });
};

exports.crearVehiculo = async (req, res) => {
  const vehiculo = await vehiculoService.crearVehiculo(req.body);
  res.status(201).json({
    success: true,
    message: "Vehículo creado",
    data: vehiculoDto.RespuestaVehiculosDto(vehiculo),
  });
};

exports.actualizarVehiculo = async (req, res) => {
  const datos = req.body;
  const vehiculo = await vehiculoService.actualizarVehiculo(
    req.params.id,
    datos,
  );
  res.json({
    success: true,
    message: "Vehículo actualizado",
    data: vehiculoDto.RespuestaVehiculosDto(vehiculo),
  });
};

exports.eliminarVehiculo = async (req, res) => {
  await vehiculoService.eliminarVehiculo(req.params.id);
  res.json({ success: true, message: "Vehículo eliminado" });
};
