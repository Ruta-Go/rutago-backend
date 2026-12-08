const { TipoDocumento } = require("../models");

exports.obtenerTodos = async (req, res) => {
  const tipos = await TipoDocumento.findAll({ order: [["id", "ASC"]] });
  return res.status(200).json({ success: true, data: tipos });
};
