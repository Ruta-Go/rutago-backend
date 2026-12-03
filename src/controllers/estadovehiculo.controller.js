const { EstadoVehiculo } = require("../models");

exports.obtenerTodos = async (req, res) => {
  const estados = await EstadoVehiculo.findAll({ order: [["id", "ASC"]] });
  return res.status(200).json({ success: true, data: estados });
};
