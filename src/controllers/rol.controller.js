const rolService = require("../services/rol.service");


exports.obtenerTodos = async (req, res) => {
  const roles = await rolService.obtenerTodos();
  res.json({ success: true, data: roles });
};

exports.obtenerPorId = async (req, res) => {
  const rol = await rolService.obtenerPorId(req.params.id);
  res.json({ success: true, data: rol });
};
