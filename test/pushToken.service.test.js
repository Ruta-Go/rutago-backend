require("./setup-env");
const test = require("node:test");
const assert = require("node:assert/strict");

const injectar = (ruta, exports) => {
  const absolute = require.resolve(ruta);
  require.cache[absolute] = {
    id: absolute,
    filename: absolute,
    loaded: true,
    exports,
  };
};

const guardados = [];
const tokensActivos = new Map();
const desactivados = [];

injectar("../src/repositories/pushToken.repository", {
  registrar: async (datos) => {
    guardados.push(datos);
    return {
      id: guardados.length,
      plataforma: datos.plataforma,
      activo: true,
      token: datos.token,
    };
  },
  listarActivosPorUsuario: async (usuarioId) => tokensActivos.get(usuarioId) ?? [],
  desactivar: async (tokens) => {
    desactivados.push(...tokens);
  },
});

const enviosExpo = [];
const responderExpo = (tickets, status = 200) => {
  globalThis.fetch = async (url, opciones) => {
    enviosExpo.push({ url, cuerpo: JSON.parse(opciones.body) });
    return { ok: status === 200, status, json: async () => ({ data: tickets }) };
  };
};

const reiniciarEnvios = () => {
  tokensActivos.clear();
  desactivados.length = 0;
  enviosExpo.length = 0;
};

const pushTokenService = require("../src/services/pushToken.service");

test("registra el token recortando espacios y sin devolverlo", async () => {
  guardados.length = 0;

  const resultado = await pushTokenService.registrar(42, {
    token: "  ExpoPushToken[abc123]  ",
    plataforma: "ios",
  });

  assert.deepEqual(resultado, { id: 1, plataforma: "ios", activo: true });
  assert.equal(Object.hasOwn(resultado, "token"), false);
  assert.deepEqual(guardados[0], {
    usuarioId: 42,
    token: "ExpoPushToken[abc123]",
    plataforma: "ios",
  });
});

test("una plataforma desconocida se normaliza sin inventar datos", async () => {
  guardados.length = 0;

  const resultado = await pushTokenService.registrar(7, {
    token: "ExpoPushToken[xyz]",
    plataforma: "blackberry",
  });

  assert.equal(resultado.plataforma, "desconocida");
  assert.equal(guardados[0].plataforma, "desconocida");
});

test("un token vacío se rechaza antes de tocar la base", async () => {
  guardados.length = 0;

  await assert.rejects(
    () => pushTokenService.registrar(7, { token: "   " }),
    /TOKEN_PUSH_OBLIGATORIO/,
  );
  assert.equal(guardados.length, 0);
});

test("envía la notificación a Expo solo a los tokens de Expo del usuario", async () => {
  reiniciarEnvios();
  tokensActivos.set(7, ["ExponentPushToken[uno]", "token-que-no-es-de-expo"]);
  responderExpo([{ status: "ok", id: "ticket-1" }]);

  const resultado = await pushTokenService.enviarAUsuario(7, {
    titulo: "Actualización de tu viaje",
    mensaje: "El viaje está en curso.",
    datos: { viajeId: 12 },
  });

  assert.deepEqual(resultado, { enviados: 1, desactivados: 0 });
  assert.equal(enviosExpo.length, 1);
  assert.equal(enviosExpo[0].url, "https://exp.host/--/api/v2/push/send");
  assert.deepEqual(enviosExpo[0].cuerpo, [
    {
      to: "ExponentPushToken[uno]",
      title: "Actualización de tu viaje",
      body: "El viaje está en curso.",
      data: { viajeId: 12 },
      sound: "default",
    },
  ]);
});

test("desactiva los tokens que Expo reporta como no registrados", async () => {
  reiniciarEnvios();
  tokensActivos.set(7, ["ExponentPushToken[viejo]", "ExpoPushToken[nuevo]"]);
  responderExpo([
    { status: "error", details: { error: "DeviceNotRegistered" } },
    { status: "ok", id: "ticket-2" },
  ]);

  const resultado = await pushTokenService.enviarAUsuario(7, { titulo: "t", mensaje: "m" });

  assert.deepEqual(resultado, { enviados: 1, desactivados: 1 });
  assert.deepEqual(desactivados, ["ExponentPushToken[viejo]"]);
});

test("sin tokens activos no llama a Expo", async () => {
  reiniciarEnvios();
  responderExpo([]);

  const resultado = await pushTokenService.enviarAUsuario(99, { titulo: "t", mensaje: "m" });

  assert.deepEqual(resultado, { enviados: 0, desactivados: 0 });
  assert.equal(enviosExpo.length, 0);
});

test("propaga el error cuando Expo responde con un estado HTTP de fallo", async () => {
  reiniciarEnvios();
  tokensActivos.set(7, ["ExponentPushToken[uno]"]);
  responderExpo([], 500);

  await assert.rejects(
    () => pushTokenService.enviarAUsuario(7, { titulo: "t", mensaje: "m" }),
    /EXPO_PUSH_HTTP_500/,
  );
  assert.equal(desactivados.length, 0);
});
