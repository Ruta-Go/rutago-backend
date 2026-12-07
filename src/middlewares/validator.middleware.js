const { responderError } = require("./error.middleware");

const validarSchema = (schema, source = "body") => (req, res, next) => {
  try {
    const datos = schema.parse(req[source]);
    Object.defineProperty(req, source, {
      value: datos,
      writable: true,
      enumerable: true,
      configurable: true,
    });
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
