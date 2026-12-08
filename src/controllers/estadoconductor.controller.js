const { EstadoConductor } = require("../models");

exports.obtenerTodos = async (req, res) => {
  const estados = await EstadoConductor.findAll({ order: [["id", "ASC"]] });
  return res.status(200).json({ success: true, data: estados });
};
