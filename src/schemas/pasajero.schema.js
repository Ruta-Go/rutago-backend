const { z } = require("zod");
const { conUsuario } = require("./usuario.schema");

const crear = z.object({
  usuarioId: z.coerce
    .number({ required_error: "El usuario es obligatorio" })
    .int()
    .positive("El usuario debe ser un número entero positivo"),
  telefono: z
    .string()
    .trim()
    .max(30, "El teléfono no debe exceder 30 caracteres")
    .optional(),
  direccion: z
    .string()
    .trim()
    .max(300, "La dirección no debe exceder 300 caracteres")
    .optional(),
  tipoDocumentoId: z.coerce.number().int().positive().optional(),
  numeroDocumento: z
    .string()
    .trim()
    .max(50, "El número de documento no debe exceder 50 caracteres")
    .optional(),
  fechaNacimiento: z
    .string()
    .regex(
      /^\d{4}-\d{2}-\d{2}$/,
      "La fecha de nacimiento debe tener formato YYYY-MM-DD",
    )
    .optional(),
});

const actualizar = z.object({
  telefono: z.string().trim().max(30).optional(),
  direccion: z.string().trim().max(300).optional(),
  tipoDocumentoId: z.coerce.number().int().positive().optional(),
  numeroDocumento: z.string().trim().max(50).optional(),
  fechaNacimiento: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

const crearConUsuario = conUsuario({
  telefono: z.string().trim().max(30).optional(),
  direccion: z.string().trim().max(300).optional(),
  tipoDocumentoId: z.coerce.number().int().positive().optional(),
  numeroDocumento: z.string().trim().max(50).optional(),
  fechaNacimiento: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Debe tener formato YYYY-MM-DD")
    .optional(),
});

module.exports = { crear, actualizar, crearConUsuario };
