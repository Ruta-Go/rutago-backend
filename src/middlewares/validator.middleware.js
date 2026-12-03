const { responderError } = require("./error.middleware");

const validarSchema = (schema, source = "body") => (req, res, next) => {
  try {
    req[source] = schema.parse(req[source]);
    next();
  } catch (error) {
    const issues = error.issues || error.errors || [];
    return responderError(res, 400, "Error de validación", {
      errors: issues.map((e) => ({
        campo: (e.path || []).join("."),
        mensaje: e.message,
      })),
    });
  }
};

module.exports = { validarSchema };
