const { EstadoViaje } = require("../models");

exports.obtenerTodos = async (req, res) => {
  const estados = await EstadoViaje.findAll({ order: [["id", "ASC"]] });
  return res.status(200).json({ success: true, data: estados });
};
