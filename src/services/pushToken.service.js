"use strict";

const pushTokenRepository = require("../repositories/pushToken.repository");

const URL_EXPO_PUSH = "https://exp.host/--/api/v2/push/send";
const MAXIMO_POR_ENVIO = 100;
const TIEMPO_MAXIMO_MS = 10_000;

const esTokenExpo = (token) => /^Expo(nent)?PushToken\[.+\]$/.test(token);

const PLATAFORMAS_PERMITIDAS = new Set([
  "ios",
  "android",
  "web",
  "desconocida",
]);

/**
 * Guarda el token real devuelto por Expo. Nunca se devuelve el token en la
 * respuesta ni se escribe en logs: sólo se confirma el registro.
 */
exports.registrar = async (usuarioId, datos = {}) => {
  const token = String(datos.token ?? "").trim();
  if (!token) throw new Error("TOKEN_PUSH_OBLIGATORIO");

  const plataformaSolicitada = String(datos.plataforma ?? "desconocida")
    .trim()
    .toLowerCase();
  const plataforma = PLATAFORMAS_PERMITIDAS.has(plataformaSolicitada)
    ? plataformaSolicitada
    : "desconocida";

  const registrado = await pushTokenRepository.registrar({
    usuarioId: Number(usuarioId),
    token,
    plataforma,
  });

  return {
    id: registrado.id,
    plataforma: registrado.plataforma,
    activo: registrado.activo,
  };
};

async function enviarLote(tokens, { titulo, mensaje, datos }) {
  const respuesta = await fetch(URL_EXPO_PUSH, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(
      tokens.map((to) => ({
        to,
        title: titulo,
        body: mensaje,
        data: datos ?? {},
        sound: "default",
      })),
    ),
    signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
  });
  if (!respuesta.ok) throw new Error(`EXPO_PUSH_HTTP_${respuesta.status}`);
  const cuerpo = await respuesta.json();
  return Array.isArray(cuerpo?.data) ? cuerpo.data : [];
}

/**
 * Envía la notificación a los celulares activos del usuario por Expo Push.
 * Expo responde un ticket por token, en el mismo orden; los que ya no existen
 * (DeviceNotRegistered) se desactivan para no volver a intentarlos.
 */
exports.enviarAUsuario = async (usuarioId, contenido) => {
  const tokens = (
    await pushTokenRepository.listarActivosPorUsuario(Number(usuarioId))
  ).filter(esTokenExpo);

  let enviados = 0;
  const invalidos = [];
  for (let inicio = 0; inicio < tokens.length; inicio += MAXIMO_POR_ENVIO) {
    const lote = tokens.slice(inicio, inicio + MAXIMO_POR_ENVIO);
    const tickets = await enviarLote(lote, contenido);
    tickets.forEach((ticket, indice) => {
      if (ticket?.status === "ok") enviados += 1;
      else if (ticket?.details?.error === "DeviceNotRegistered") invalidos.push(lote[indice]);
    });
  }

  if (invalidos.length > 0) await pushTokenRepository.desactivar(invalidos);
  return { enviados, desactivados: invalidos.length };
};
