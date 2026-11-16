const express = require('express');
const { ObjectId } = require('mongodb');
const { obtenerMongo } = require('../conexiones');
const { fechaValida, esObjeto, existeRancho, manejarError } = require('../utilidades');

const enrutador = express.Router();

const campos = ['rancho_id', 'tipo', 'severidad', 'fecha_detectada', 'estado', 'tratamiento'];
const severidades = ['baja', 'media', 'alta'];
const estados = ['activa', 'controlada'];

function revisar(datos, nuevo) {
  if (nuevo || datos.rancho_id !== undefined) {
    if (!Number.isInteger(datos.rancho_id)) {
      return 'rancho_id debe ser un numero entero';
    }
  }
  if (nuevo || datos.tipo !== undefined) {
    if (typeof datos.tipo !== 'string' || datos.tipo.trim() === '') {
      return 'El tipo de plaga es obligatorio';
    }
  }
  if (nuevo || datos.severidad !== undefined) {
    if (!severidades.includes(datos.severidad)) {
      return 'Severidad no valida, usa: ' + severidades.join(', ');
    }
  }
  if (nuevo || datos.fecha_detectada !== undefined) {
    if (!fechaValida(datos.fecha_detectada)) {
      return 'La fecha_detectada es obligatoria y debe tener el formato AAAA-MM-DD';
    }
  }
  if (datos.estado !== undefined && !estados.includes(datos.estado)) {
    return 'Estado no valido, usa: ' + estados.join(', ');
  }
  if (datos.tratamiento !== undefined && !esObjeto(datos.tratamiento)) {
    return 'El tratamiento debe ser un objeto';
  }
  return null;
}

enrutador.get('/', async function (peticion, respuesta) {
  try {
    const bd = await obtenerMongo();
    const filtro = {};

    if (peticion.query.incluir_eliminados !== 'true') {
      filtro.eliminado = { $ne: true };
    }
    if (peticion.query.rancho_id) {
      filtro.rancho_id = Number(peticion.query.rancho_id);
    }
    if (peticion.query.estado) {
      filtro.estado = peticion.query.estado;
    }

    const plagas = await bd.collection('plagas').find(filtro).toArray();
    respuesta.json(plagas);
  } catch (error) {
    manejarError(respuesta, error);
  }
});

enrutador.get('/:id', async function (peticion, respuesta) {
  try {
    if (!ObjectId.isValid(peticion.params.id)) {
      return respuesta.status(404).json({ error: 'Plaga no encontrada' });
    }

    const bd = await obtenerMongo();
    const filtro = { _id: new ObjectId(peticion.params.id) };
    if (peticion.query.incluir_eliminados !== 'true') {
      filtro.eliminado = { $ne: true };
    }

    const plaga = await bd.collection('plagas').findOne(filtro);
    if (!plaga) {
      return respuesta.status(404).json({ error: 'Plaga no encontrada' });
    }
    respuesta.json(plaga);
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

    const nueva = {
      rancho_id: datos.rancho_id,
      tipo: datos.tipo,
      severidad: datos.severidad,
      fecha_detectada: datos.fecha_detectada,
      estado: datos.estado,
      tratamiento: datos.tratamiento,
      eliminado: false,
      creado_en: new Date(),
      actualizado_en: new Date(),
    };

    const bd = await obtenerMongo();
    const resultado = await bd.collection('plagas').insertOne(nueva);
    nueva._id = resultado.insertedId;
    respuesta.status(201).json(nueva);
  } catch (error) {
    manejarError(respuesta, error);
  }
});

enrutador.patch('/:id', async function (peticion, respuesta) {
  try {
    const datos = peticion.body;

    if (!ObjectId.isValid(peticion.params.id)) {
      return respuesta.status(404).json({ error: 'Plaga no encontrada' });
    }

    const problema = revisar(datos, false);
    if (problema) {
      return respuesta.status(400).json({ error: problema });
    }

    const cambios = {};
    for (let i = 0; i < campos.length; i++) {
      if (datos[campos[i]] !== undefined) {
        cambios[campos[i]] = datos[campos[i]];
      }
    }
    if (Object.keys(cambios).length === 0) {
      return respuesta.status(400).json({ error: 'No se envio ningun campo' });
    }
    if (cambios.rancho_id !== undefined && !(await existeRancho(cambios.rancho_id))) {
      return respuesta.status(422).json({ error: 'No existe el rancho ' + cambios.rancho_id });
    }
    cambios.actualizado_en = new Date();

    const bd = await obtenerMongo();
    const plaga = await bd.collection('plagas').findOneAndUpdate(
      { _id: new ObjectId(peticion.params.id), eliminado: { $ne: true } },
      { $set: cambios },
      { returnDocument: 'after' }
    );
    if (!plaga) {
      return respuesta.status(404).json({ error: 'Plaga no encontrada' });
    }
    respuesta.json(plaga);
  } catch (error) {
    manejarError(respuesta, error);
  }
});

enrutador.delete('/:id', async function (peticion, respuesta) {
  try {
    if (!ObjectId.isValid(peticion.params.id)) {
      return respuesta.status(404).json({ error: 'Plaga no encontrada' });
    }

    const bd = await obtenerMongo();
    const plaga = await bd.collection('plagas').findOneAndUpdate(
      { _id: new ObjectId(peticion.params.id), eliminado: { $ne: true } },
      { $set: { eliminado: true, eliminado_en: new Date(), actualizado_en: new Date() } },
      { returnDocument: 'after' }
    );
    if (!plaga) {
      return respuesta.status(404).json({ error: 'Plaga no encontrada' });
    }
    respuesta.json({ mensaje: 'Plaga eliminada', registro: plaga });
  } catch (error) {
    manejarError(respuesta, error);
  }
});

module.exports = enrutador;
