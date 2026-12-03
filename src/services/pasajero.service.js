const pasajeroRepository = require("../repositories/pasajero.repository");
const usuarioRepository = require("../repositories/usuario.repository");
const usuarioService = require("./usuario.service");
const { ROLES } = require("../config/roles");
const {
  formatearRespuestaPaginada,
  calcularOffset,
} = require("../helpers/paginacion.helper");

exports.obtenerTodos = async (
  paginaActual = 1,
  registrosPorPagina = 10,
  q,
  sortBy = "createdAt",
  sortOrder = "DESC",
) => {
  const offset = calcularOffset(paginaActual, registrosPorPagina);
  const limit = parseInt(registrosPorPagina);

  const { count, rows } =
    await pasajeroRepository.obtenerTodosConPaginacion(
      limit,
      offset,
      q,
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
  return await pasajeroRepository.obtenerPorId(id);
};

exports.obtenerPorUsuario = async (usuarioId) => {
  const pasajero = await pasajeroRepository.obtenerPorUsuario(usuarioId);
  if (!pasajero) throw new Error("PASAJERO_NO_ENCONTRADO");
  return pasajero;
};

exports.crear = async (datos) => {
  const { usuarioId } = datos;

  const usuario = await pasajeroRepository.obtenerUsuarioPorId(usuarioId);
  if (!usuario) throw new Error("USUARIO_NO_ENCONTRADO");
  if (usuario.rolId !== ROLES.PASAJERO)
    throw new Error("EL_USUARIO_NO_ES_PASAJERO");

  const existente = await pasajeroRepository.obtenerExistente(usuarioId);
  if (existente) throw new Error("EL_PASAJERO_YA_TIENE_PERFIL");

  const datosPermitidos = {
    usuarioId,
    telefono: datos.telefono,
    direccion: datos.direccion,
    tipoDocumentoId: datos.tipoDocumentoId,
    numeroDocumento: datos.numeroDocumento,
    fechaNacimiento: datos.fechaNacimiento,
  };

  return await pasajeroRepository.crear(datosPermitidos);
};

exports.actualizar = async (id, datos) => {
  return await pasajeroRepository.actualizarPerfil(id, datos);
};

exports.actualizarMiPerfil = async (usuarioId, datos) => {
  const pasajero = await pasajeroRepository.obtenerPorUsuario(usuarioId);
  if (!pasajero) throw new Error("PASAJERO_NO_ENCONTRADO");

  const datosPermitidos = {
    telefono: datos.telefono,
    direccion: datos.direccion,
    tipoDocumentoId: datos.tipoDocumentoId,
    numeroDocumento: datos.numeroDocumento,
    fechaNacimiento: datos.fechaNacimiento,
  };

  return await pasajeroRepository.actualizar(
    pasajero.id,
    datosPermitidos,
  );
};

exports.eliminar = async (id) => {
  return await pasajeroRepository.eliminar(id);
};

exports.crearConUsuario = async ({ datosUsuario, datosPerfil }) =>
  usuarioRepository.enTransaccion(async (transaction) => {
    const nuevoUsuario = await usuarioService.crearConRol(datosUsuario, ROLES.PASAJERO, { transaction });
    const pasajero = await pasajeroRepository.crear(
      {
        usuarioId: nuevoUsuario.id,
        telefono: datosPerfil.telefono,
        direccion: datosPerfil.direccion,
        tipoDocumentoId: datosPerfil.tipoDocumentoId,
        numeroDocumento: datosPerfil.numeroDocumento,
        fechaNacimiento: datosPerfil.fechaNacimiento,
      },
      { transaction },
    );
    return { usuario: nuevoUsuario, pasajero };
  });
