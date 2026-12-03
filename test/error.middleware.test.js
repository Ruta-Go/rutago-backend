require("./setup-env");
const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");

const errorHandler = require("../src/middlewares/error.middleware");
const { conContexto } = errorHandler;

const app = express();
app.use(express.json());
const lanzar = (error) => async () => {
  throw error;
};
app.get("/codigo", lanzar(new Error("VIAJE_SIN_CUPO")));
app.get("/no-encontrado", lanzar(new Error("VIAJE_NO_ENCONTRADO")));
app.get("/sin-catalogo", lanzar(new Error("CODIGO_NUEVO_NO_ENCONTRADO")));
app.get("/codigo-crudo", lanzar(new Error("ALGO_NUEVO")));
app.get("/interno", lanzar(new TypeError("Cannot read properties of null")));
app.get("/unico", lanzar(Object.assign(new Error("Validation error"), { name: "SequelizeUniqueConstraintError" })));
app.get("/contexto", async () => {
  try {
    throw new Error("HORARIO_NO_ENCONTRADO");
  } catch (error) {
    throw conContexto(error, { HORARIO_NO_ENCONTRADO: [400, "El horario seleccionado no existe"] });
  }
});
app.post("/json", (req, res) => res.json(req.body));
app.use(errorHandler);

let servidor;
let base;
const silenciar = ["error", "warn"].map((nivel) => {
  const original = console[nivel];
  console[nivel] = () => {};
  return () => {
    console[nivel] = original;
  };
});

test.before(async () => {
  servidor = app.listen(0);
  await new Promise((resolver) => servidor.once("listening", resolver));
  base = `http://127.0.0.1:${servidor.address().port}`;
});

test.after(() => {
  servidor.close();
  silenciar.forEach((restaurar) => restaurar());
});

const pedir = async (ruta, opciones) => {
  const respuesta = await fetch(base + ruta, opciones);
  return { status: respuesta.status, cuerpo: await respuesta.json() };
};

test("un código del catálogo responde su status y su mensaje", async () => {
  assert.deepEqual(await pedir("/codigo"), {
    status: 400,
    cuerpo: { success: false, message: "El viaje no tiene cupos disponibles" },
  });
  assert.deepEqual(await pedir("/no-encontrado"), {
    status: 404,
    cuerpo: { success: false, message: "Viaje no encontrado" },
  });
});

test("el contexto del endpoint reemplaza al catálogo", async () => {
  assert.deepEqual(await pedir("/contexto"), {
    status: 400,
    cuerpo: { success: false, message: "El horario seleccionado no existe" },
  });
});

test("un código no registrado conserva el comportamiento anterior", async () => {
  assert.equal((await pedir("/sin-catalogo")).status, 404);
  assert.deepEqual(await pedir("/codigo-crudo"), {
    status: 400,
    cuerpo: { success: false, message: "ALGO_NUEVO" },
  });
});

test("un error inesperado responde 500 sin filtrar el detalle", async () => {
  assert.deepEqual(await pedir("/interno"), {
    status: 500,
    cuerpo: { success: false, message: "Error interno del servidor" },
  });
});

test("los errores de datos de Sequelize responden 400", async () => {
  assert.deepEqual(await pedir("/unico"), {
    status: 400,
    cuerpo: { success: false, message: "Ya existe un registro con esos datos" },
  });
});

test("un JSON mal formado responde 400", async () => {
  const { status } = await pedir("/json", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{malo",
  });
  assert.equal(status, 400);
});

test("todos los mensajes del catálogo son texto para el usuario", () => {
  for (const [codigo, [status, mensaje]] of Object.entries(errorHandler.CATALOGO)) {
    assert.ok([400, 401, 404].includes(status), codigo);
    assert.notEqual(mensaje, codigo);
    assert.match(mensaje, /^[A-ZÁÉÍÓÚÑ¿]/, codigo);
  }
});
