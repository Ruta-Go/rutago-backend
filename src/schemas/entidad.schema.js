const { z } = require("zod");
const { conUsuario } = require("./usuario.schema");

const crear = z.object({
  usuarioId: z.coerce
    .number({ required_error: "El usuario es obligatorio" })
    .int()
    .positive("El usuario debe ser un número entero positivo"),
  razonSocial: z
    .string({ required_error: "La razón social es obligatoria" })
    .trim()
    .min(3, "La razón social debe tener entre 3 y 200 caracteres")
    .max(200, "La razón social debe tener entre 3 y 200 caracteres"),
  nit: z
    .string()
    .trim()
    .max(50, "El NIT no debe exceder 50 caracteres")
    .optional(),
  telefonoContacto: z
    .string()
    .trim()
    .max(30, "El teléfono no debe exceder 30 caracteres")
    .optional(),
});

const actualizar = z.object({
  razonSocial: z.string().trim().min(3).max(200).optional(),
  nit: z.string().trim().max(50).optional(),
  telefonoContacto: z.string().trim().max(30).optional(),
});

const crearConUsuario = conUsuario({
  razonSocial: z
    .string({ required_error: "La razón social es obligatoria" })
    .trim()
    .min(3, "La razón social debe tener entre 3 y 200 caracteres")
    .max(200, "La razón social debe tener entre 3 y 200 caracteres"),
  nit: z.string().trim().max(50).optional(),
  telefonoContacto: z.string().trim().max(30).optional(),
});

module.exports = { crear, actualizar, crearConUsuario };
