const { z } = require("zod");
const { conUsuario } = require("./usuario.schema");

const crear = z.object({
  usuarioId: z.coerce
    .number({ required_error: "El usuario es obligatorio" })
    .int()
    .positive("El usuario debe ser un número entero positivo"),
  licenciaConducir: z
    .string()
    .trim()
    .max(50, "La licencia no debe exceder 50 caracteres")
    .optional(),
  estadoId: z.coerce.number().int().positive().optional(),
});

const actualizar = z.object({
  licenciaConducir: z.string().trim().max(50).optional(),
  estadoId: z.coerce.number().int().positive().optional(),
});

// El conductor sólo edita su licencia desde /me/perfil. El estado se cambia
// por /:id/estado, que valida reglas de negocio (viajes activos).
const actualizarPerfilConductor = z.object({
  licenciaConducir: z.string().trim().max(50).optional(),
});

const crearConUsuario = conUsuario({
  licenciaConducir: z.string().trim().max(50).optional(),
  estadoId: z.coerce.number().int().positive().optional(),
});

const cambiarEstado = z.object({
  estadoId: z.coerce
    .number({ required_error: "El estado es obligatorio" })
    .int()
    .positive("El estado debe ser un número entero positivo"),
});

module.exports = {
  crear,
  actualizar,
  actualizarPerfilConductor,
  crearConUsuario,
  cambiarEstado,
};
