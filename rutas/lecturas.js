const express = require('express');
const { randomUUID } = require('crypto');
const { redis } = require('../conexiones');
const { existeRancho, leerLecturas, manejarError } = require('../utilidades');

const enrutador = express.Router();

const campos = ['rancho_id', 'sensor', 'valor', 'unidad'];
const sensores = ['temperatura_tunel', 'humedad_relativa', 'humedad_suelo', 'temperatura_camara_fria'];

function revisar(datos, nuevo) {
  if (nuevo || datos.rancho_id !== undefined) {
    if (!Number.isInteger(datos.rancho_id)) {
      return 'rancho_id debe ser un numero entero';
    }
  }
  if (nuevo || datos.sensor !== undefined) {
    if (!sensores.includes(datos.sensor)) {
      return 'Sensor no valido, usa: ' + sensores.join(', ');
    }
  }
  if (nuevo || datos.valor !== undefined) {
    if (typeof datos.valor !== 'number') {
      return 'El valor debe ser un numero';
    }
  }
  if (datos.unidad !== undefined && typeof datos.unidad !== 'string') {
    return 'La unidad debe ser texto';
  }
  if (nuevo && datos.segundos_vida !== undefined) {
    if (!Number.isInteger(datos.segundos_vida) || datos.segundos_vida <= 0) {
      return 'segundos_vida debe ser un numero entero mayor a 0';
    }
  }
  return null;
}

async function buscarLectura(id) {
  const texto = await redis.get('lecturas:' + id);
  if (texto === null) return null;
  const lectura = JSON.parse(texto);
  if (lectura.eliminado) return null;
  return lectura;
}

enrutador.get('/', async function (peticion, respuesta) {
  try {
    const verEliminados = peticion.query.incluir_eliminados === 'true';
    const lecturas = await leerLecturas(verEliminados, peticion.query.rancho_id);
    respuesta.json(lecturas);
  } catch (error) {
    manejarError(respuesta, error);
  }
});

enrutador.get('/:id', async function (peticion, respuesta) {
  try {
    const texto = await redis.get('lecturas:' + peticion.params.id);
    if (texto === null) {
      return respuesta.status(404).json({ error: 'Lectura no encontrada' });
    }

    const lectura = JSON.parse(texto);
    if (lectura.eliminado && peticion.query.incluir_eliminados !== 'true') {
      return respuesta.status(404).json({ error: 'Lectura no encontrada' });
    }
    respuesta.json(lectura);
  } catch (error) {
    manejarError(respuesta, error);
  }
});

enrutador.post('/', async function (peticion, respuesta) {
  try {
    const datos = peticion.body;

    const problema = revisar(datos, true);
    if (problema) {
      return respuesta.status(400).json({ error: problema });
    }
    if (!(await existeRancho(datos.rancho_id))) {
      return respuesta.status(422).json({ error: 'No existe el rancho ' + datos.rancho_id });
    }

    const lectura = {
      id: randomUUID(),
      rancho_id: datos.rancho_id,
      sensor: datos.sensor,
      valor: datos.valor,
      unidad: datos.unidad,
      segundos_vida: datos.segundos_vida,
      eliminado: false,
      creado_en: new Date().toISOString(),
      actualizado_en: new Date().toISOString(),
    };
    const clave = 'lecturas:' + lectura.id;

    if (datos.segundos_vida) {
      await redis.set(clave, JSON.stringify(lectura), 'EX', datos.segundos_vida);
    } else {
      await redis.set(clave, JSON.stringify(lectura));
    }
    await redis.sadd('lecturas:ids', lectura.id);

    respuesta.status(201).json(lectura);
  } catch (error) {
    manejarError(respuesta, error);
  }
});

enrutador.patch('/:id', async function (peticion, respuesta) {
  try {
    const datos = peticion.body;

    const problema = revisar(datos, false);
    if (problema) {
      return respuesta.status(400).json({ error: problema });
    }

    const lectura = await buscarLectura(peticion.params.id);
    if (!lectura) {
      return respuesta.status(404).json({ error: 'Lectura no encontrada' });
    }

    let huboCambios = false;
    for (let i = 0; i < campos.length; i++) {
      if (datos[campos[i]] !== undefined) {
        lectura[campos[i]] = datos[campos[i]];
        huboCambios = true;
      }
    }
    if (!huboCambios) {
      return respuesta.status(400).json({ error: 'No se envio ningun campo' });
    }
    if (datos.rancho_id !== undefined && !(await existeRancho(datos.rancho_id))) {
      return respuesta.status(422).json({ error: 'No existe el rancho ' + datos.rancho_id });
    }
    lectura.actualizado_en = new Date().toISOString();

    await redis.set('lecturas:' + lectura.id, JSON.stringify(lectura), 'KEEPTTL');
    respuesta.json(lectura);
  } catch (error) {
    manejarError(respuesta, error);
  }
});

enrutador.delete('/:id', async function (peticion, respuesta) {
  try {
    const lectura = await buscarLectura(peticion.params.id);
    if (!lectura) {
      return respuesta.status(404).json({ error: 'Lectura no encontrada' });
    }

    lectura.eliminado = true;
    lectura.eliminado_en = new Date().toISOString();
    lectura.actualizado_en = new Date().toISOString();

    await redis.set('lecturas:' + lectura.id, JSON.stringify(lectura), 'KEEPTTL');
    respuesta.json({ mensaje: 'Lectura eliminada', registro: lectura });
  } catch (error) {
    manejarError(respuesta, error);
  }
});

module.exports = enrutador;
