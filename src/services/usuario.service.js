const usuarioRepository = require("../repositories/usuario.repository");
const rolRepository = require("../repositories/rol.repository");
const pasajeroRepository = require("../repositories/pasajero.repository");
const conductorRepository = require("../repositories/conductor.repository");
const entidadRepository = require("../repositories/entidad.repository");
const viajeRepository = require("../repositories/viaje.repository");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const { ROLES } = require("../config/roles");
const correoService = require("./correo.service");
const { encriptar } = require("../helpers/encriptarPassword");
const {
  formatearRespuestaPaginada,
  calcularOffset,
} = require("../helpers/paginacion.helper");

const CAMPOS_PERFIL = ["nombres", "apellidos", "correo"];
const CAMPOS_ADMINISTRADOR = [...CAMPOS_PERFIL, "activo"];

// Defensa en profundidad: aunque un controlador pase req.body completo,
// sólo estos campos llegan al modelo.
const soloCamposPermitidos = (datos, permitidos) =>
  Object.fromEntries(
    permitidos
      .filter((campo) => Object.prototype.hasOwnProperty.call(datos, campo))
      .map((campo) => [campo, datos[campo]]),
  );

const hashTokenRecuperacion = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

/**
 * Crea el usuario con el rol indicado; los services de cada perfil lo usan
 * dentro de su transacción (`opciones.transaction`) antes de crear el perfil.
 */
exports.crearConRol = async ({ nombres, apellidos, correo, contrasena }, rolId, opciones = {}) => {
  const usuarioExiste = await usuarioRepository.buscarPorCorreo(correo, opciones);
  if (usuarioExiste) throw new Error("EL_CORREO_YA_EXISTE");

  return await usuarioRepository.guardarUsuario(
    {
      nombres,
      apellidos,
      correo,
      contrasena: await encriptar(contrasena),
      rolId,
    },
    opciones,
  );
};

/** Registro público: siempre crea un pasajero con su perfil, o nada si algo falla. */
exports.crearUsuario = async (datos) => {
  const rolId = ROLES.PASAJERO;

  const usuarioExiste = await usuarioRepository.buscarPorCorreo(datos.correo);
  if (usuarioExiste) throw new Error("EL_CORREO_YA_EXISTE");

  const rolExiste = await rolRepository.obtenerPorId(rolId);
  if (!rolExiste) throw new Error("ROL_NO_EXISTE");

  return await usuarioRepository.enTransaccion(async (transaction) => {
    const usuario = await exports.crearConRol(datos, rolId, { transaction });
    await pasajeroRepository.crear(
      {
        usuarioId: usuario.id,
        telefono: datos.telefono,
        direccion: datos.direccion,
        tipoDocumentoId: datos.tipoDocumentoId,
        numeroDocumento: datos.numeroDocumento,
        fechaNacimiento: datos.fechaNacimiento,
      },
      { transaction },
    );
    return usuario;
  });
};

exports.obtenerTodos = async (
  paginaActual = 1,
  registrosPorPagina = 10,
  filtros = {},
  sortBy = "id",
  sortOrder = "ASC",
) => {
  const offset = calcularOffset(paginaActual, registrosPorPagina);
  const limit = parseInt(registrosPorPagina);

  const { count, rows } = await usuarioRepository.buscarTodosConPaginacion(
    limit,
    offset,
    filtros,
    sortBy,
    sortOrder,
  );

  return formatearRespuestaPaginada(
    rows,
    count,
    paginaActual,
    registrosPorPagina,
  );
};

exports.obtenerPorId = async (id) => {
  return await usuarioRepository.buscarPorId(id);
};

exports.obtenerMiPerfil = async (id) => {
  return await usuarioRepository.buscarPorId(id);
};

exports.actualizarDatos = async (id, datos, esAdministrador = false) => {
  const permitidos = esAdministrador
    ? CAMPOS_ADMINISTRADOR
    : CAMPOS_PERFIL;
  const cambios = soloCamposPermitidos(datos || {}, permitidos);

  if (Object.keys(cambios).length === 0) {
    throw new Error("NO_HAY_CAMBIOS_VALIDOS");
  }

  if (cambios.correo) {
    const otro = await usuarioRepository.buscarPorCorreo(cambios.correo);
    if (otro && Number(otro.id) !== Number(id)) {
      throw new Error("EL_CORREO_YA_EXISTE");
    }
  }

  return await usuarioRepository.actualizarDatos(id, cambios);
};

exports.cambiarContrasenaAutenticado = async (
  id,
  contrasenaActual,
  nuevaContrasena,
) => {
  const usuario = await usuarioRepository.buscarPorId(id);
  if (!usuario) throw new Error("USUARIO_NO_ENCONTRADO");

  const coincide = await bcrypt.compare(contrasenaActual, usuario.contrasena);
  if (!coincide) throw new Error("CONTRASENA_ACTUAL_INCORRECTA");

  const hash = await encriptar(nuevaContrasena);
  await usuarioRepository.actualizarContrasena(id, hash);
  return true;
};

/** Roles con perfil propio: dónde viene en el usuario y cómo crearlo vacío. */
const PERFIL_POR_ROL = {
  [ROLES.CONDUCTOR]: { campo: "conductor", crear: (datos, opciones) => conductorRepository.crear(datos, opciones) },
  [ROLES.PASAJERO]: { campo: "pasajero", crear: (datos, opciones) => pasajeroRepository.crear(datos, opciones) },
  [ROLES.ENTIDAD]: { campo: "entidad", crear: (datos, opciones) => entidadRepository.crearEntidad(datos, opciones) },
};

const validarSinViajeActivo = async (usuario) => {
  const enViaje =
    (usuario.conductor && (await viajeRepository.obtenerActivoPorConductor(usuario.conductor.id))) ||
    (usuario.pasajero && (await viajeRepository.obtenerActivoPorPasajero(usuario.pasajero.id)));
  if (enViaje) throw new Error("USUARIO_EN_VIAJE_ACTIVO");
};

/**
 * Crea el perfil del rol nuevo si no lo tiene. El perfil anterior se conserva
 * porque los viajes pasados lo referencian.
 */
exports.actualizarRol = async (id, rolId) => {
  rolId = Number(rolId);
  const rolExiste = await rolRepository.obtenerPorId(rolId);
  if (!rolExiste) throw new Error("ROL_NO_EXISTE");

  const usuario = await usuarioRepository.buscarPorId(id);
  if (!usuario) throw new Error("USUARIO_NO_ENCONTRADO");
  if (usuario.rolId !== rolId) await validarSinViajeActivo(usuario);

  const perfil = PERFIL_POR_ROL[rolId];
  await usuarioRepository.enTransaccion(async (transaction) => {
    await usuarioRepository.actualizarRol(usuario.id, rolId, { transaction });
    if (perfil && !usuario[perfil.campo]) {
      await perfil.crear({ usuarioId: usuario.id }, { transaction });
    }
  });
  return await usuarioRepository.buscarPorId(usuario.id);
};

exports.eliminarUsuario = async (id) => {
  return await usuarioRepository.eliminarUsuario(id);
};

exports.solicitarRecuperacion = async (correo) => {
  const usuario = await usuarioRepository.buscarPorCorreo(correo);
  if (!usuario) return;

  const token = crypto.randomBytes(20).toString("hex");
  const expira = new Date(Date.now() + 3600000);

  // En la BD se guarda el hash, nunca el token en claro.
  await usuarioRepository.actualizarTokenRecuperacion(
    usuario.id,
    hashTokenRecuperacion(token),
    expira,
  );

  // Si el proveedor no está configurado, el error se propaga: nunca se
  // reporta éxito cuando el correo no se envió realmente.
  return await correoService.enviarRecuperacion(usuario.correo, token);
};

/** Valida un enlace sin consumirlo, para avisar antes de pedir la contraseña. */
exports.verificarTokenRecuperacion = async (token) => {
  if (typeof token !== "string" || !token.trim()) {
    throw new Error("TOKEN_INVALIDO_O_EXPIRADO");
  }

  const usuario = await usuarioRepository.buscarPorToken(
    hashTokenRecuperacion(token.trim()),
  );
  const expira = usuario?.resetPasswordExpires
    ? new Date(usuario.resetPasswordExpires)
    : null;
  if (!usuario || !expira || Number.isNaN(expira.getTime()) || expira < new Date()) {
    throw new Error("TOKEN_INVALIDO_O_EXPIRADO");
  }

  return { valido: true, expira };
};

exports.cambiarContrasena = async (token, nuevaContrasena) => {
  const usuario = await usuarioRepository.buscarPorToken(
    hashTokenRecuperacion(token),
  );
  if (!usuario || usuario.resetPasswordExpires < new Date()) {
    throw new Error("TOKEN_INVALIDO_O_EXPIRADO");
  }

  const hash = await encriptar(nuevaContrasena);

  await usuarioRepository.actualizarContrasena(usuario.id, hash);
  return true;
};
