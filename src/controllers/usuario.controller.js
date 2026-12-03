const usuarioService = require("../services/usuario.service");
const usuarioDto = require("../dtos/usuario.dto");
const pasajeroService = require("../services/pasajero.service");
const { ROLES } = require("../config/roles");


exports.registrarUsuario = async (req, res) => {
  // El cliente nunca decide el rol: el registro público crea pasajeros.
  // Los demás roles se asignan sólo desde /api/usuarios/:id/rol (admin).
  const datos = { ...req.body, rolId: ROLES.PASAJERO };

  const nuevoUsuario = await usuarioService.crearUsuario(datos);

  if (nuevoUsuario.rolId === ROLES.PASAJERO) {
    const existente = await pasajeroService
      .obtenerPorUsuario(nuevoUsuario.id)
      .catch(() => null);
    if (!existente) {
      await pasajeroService.crear({
        usuarioId: nuevoUsuario.id,
        telefono: datos.telefono,
        direccion: datos.direccion,
        tipoDocumentoId: datos.tipoDocumentoId,
        numeroDocumento: datos.numeroDocumento,
        fechaNacimiento: datos.fechaNacimiento,
      });
    }
  }

  return res.status(201).json({
    success: true,
    message: "¡Usuario registrado con éxito en RutaGo!",
    usuario: {
      id: nuevoUsuario.id,
      nombres: nuevoUsuario.nombres,
      correo: nuevoUsuario.correo,
    },
  });
};

exports.recuperarContrasena = async (req, res) => {
  try {
    const { correo } = req.body;
    await usuarioService.solicitarRecuperacion(correo);
    res.json({
      success: true,
      message:
        "Si el correo está registrado, recibirás un enlace de recuperación",
    });
  } catch (error) {
    if (
      ["CORREO_NO_CONFIGURADO", "PASSWORD_RESET_URL_NO_CONFIGURADA", "ERROR_ENVIO_CORREO"].includes(
        error.message,
      )
    ) {
      console.error("No se pudo entregar el correo de recuperación:", error.message);
      return res.status(503).json({
        success: false,
        message: "No se pudo enviar el correo. Intente nuevamente más tarde.",
      });
    }
    // Respuesta uniforme para no revelar si el correo existe.
    res.json({
      success: true,
      message:
        "Si el correo está registrado, recibirás un enlace de recuperación",
    });
  }
};

exports.verificarTokenRecuperacion = async (req, res) => {
  try {
    const resultado = await usuarioService.verificarTokenRecuperacion(
      req.body.token,
    );
    res.json({
      success: true,
      valido: true,
      expira: resultado.expira,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      valido: false,
      message: "El enlace no es válido o ya expiró.",
    });
  }
};

exports.cambiarContrasena = async (req, res) => {
  const { token, nuevaContrasena } = req.body;
  await usuarioService.cambiarContrasena(token, nuevaContrasena);
  res.json({
    success: true,
    message: "Contraseña actualizada correctamente",
  });
};

exports.obtenerTodos = async (req, res) => {
  const {
    paginaActual,
    registrosPorPagina,
    q,
    rolId,
    correo,
    sortBy,
    sortOrder,
  } = req.query;
  const filtrosAplicados = { rolId, correo, q };
  const resultado = await usuarioService.obtenerTodos(
    paginaActual,
    registrosPorPagina,
    filtrosAplicados,
    sortBy,
    sortOrder,
  );
  res.json({
    success: true,
    data: resultado.data.map(usuarioDto.RespuestaUsuariosDto),
    paginacion: resultado.paginacion,
  });
};

exports.obtenerPorId = async (req, res) => {
  const usuario = await usuarioService.obtenerPorId(req.params.id);
  res.json({ success: true, data: usuarioDto.RespuestaUsuariosDto(usuario) });
};

exports.obtenerMiPerfil = async (req, res) => {
  if (!req.usuario || !req.usuario.id) {
    return res
      .status(401)
      .json({ success: false, message: "Usuario no autenticado" });
  }
  const usuario = await usuarioService.obtenerMiPerfil(req.usuario.id);
  res.json({ success: true, data: usuarioDto.RespuestaUsuariosDto(usuario) });
};

exports.actualizarMiPerfil = async (req, res) => {
  const usuario = await usuarioService.actualizarDatos(
    req.usuario.id,
    req.body,
  );
  res.json({
    success: true,
    message: "Perfil actualizado",
    data: usuarioDto.RespuestaUsuariosDto(usuario),
  });
};

exports.cambiarContrasenaPerfil = async (req, res) => {
  await usuarioService.cambiarContrasenaAutenticado(
    req.usuario.id,
    req.body.contrasenaActual,
    req.body.nuevaContrasena,
  );
  res.json({ success: true, message: "Contraseña actualizada" });
};

exports.actualizarUsuario = async (req, res) => {
  const usuario = await usuarioService.actualizarDatos(
    req.params.id,
    req.body,
    true,
  );
  res.json({
    success: true,
    message: "Usuario actualizado",
    data: usuarioDto.RespuestaUsuariosDto(usuario),
  });
};

exports.cambiarRol = async (req, res) => {
  const usuario = await usuarioService.actualizarRol(
    req.params.id,
    req.body.rolId,
  );
  res.json({ success: true, message: "Rol actualizado", data: usuario });
};

exports.eliminarUsuario = async (req, res) => {
  await usuarioService.eliminarUsuario(req.params.id);
  res.json({ success: true, message: "Usuario eliminado" });
};
