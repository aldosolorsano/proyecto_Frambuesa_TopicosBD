const express = require('express');
const { ObjectId } = require('mongodb');
const { obtenerMongo } = require('../conexiones');
const { fechaValida, esObjeto, existeRancho, manejarError } = require('../utilidades');

const enrutador = express.Router();

const campos = ['rancho_id', 'fecha', 'inspector', 'calificacion', 'grados_brix', 'lista_revision', 'observaciones'];

function revisar(datos, nuevo) {
  if (nuevo || datos.rancho_id !== undefined) {
    if (!Number.isInteger(datos.rancho_id)) {
      return 'rancho_id debe ser un numero entero';
    }
  }
  if (nuevo || datos.fecha !== undefined) {
    if (!fechaValida(datos.fecha)) {
      return 'La fecha es obligatoria y debe tener el formato AAAA-MM-DD';
    }
  }
  if (nuevo || datos.inspector !== undefined) {
    if (typeof datos.inspector !== 'string' || datos.inspector.trim() === '') {
      return 'El inspector es obligatorio';
    }
  }
  if (datos.calificacion !== undefined) {
    if (!Number.isInteger(datos.calificacion) || datos.calificacion < 1 || datos.calificacion > 10) {
      return 'La calificacion debe ser un numero entero del 1 al 10';
    }
  }
  if (datos.grados_brix !== undefined) {
    if (typeof datos.grados_brix !== 'number' || datos.grados_brix < 0 || datos.grados_brix > 30) {
      return 'Los grados brix deben ser un numero entre 0 y 30';
    }
  }
  if (datos.lista_revision !== undefined && !esObjeto(datos.lista_revision)) {
    return 'lista_revision debe ser un objeto';
  }
  if (datos.observaciones !== undefined && typeof datos.observaciones !== 'string') {
    return 'Las observaciones deben ser texto';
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

    const inspecciones = await bd.collection('inspecciones').find(filtro).toArray();
    respuesta.json(inspecciones);
  } catch (error) {
    manejarError(respuesta, error);
  }
});

enrutador.get('/:id', async function (peticion, respuesta) {
  try {
    if (!ObjectId.isValid(peticion.params.id)) {
      return respuesta.status(404).json({ error: 'Inspeccion no encontrada' });
    }

    const bd = await obtenerMongo();
    const filtro = { _id: new ObjectId(peticion.params.id) };
    if (peticion.query.incluir_eliminados !== 'true') {
      filtro.eliminado = { $ne: true };
    }

    const inspeccion = await bd.collection('inspecciones').findOne(filtro);
    if (!inspeccion) {
      return respuesta.status(404).json({ error: 'Inspeccion no encontrada' });
    }
    respuesta.json(inspeccion);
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
      fecha: datos.fecha,
      inspector: datos.inspector,
      calificacion: datos.calificacion,
      grados_brix: datos.grados_brix,
      lista_revision: datos.lista_revision,
      observaciones: datos.observaciones,
      eliminado: false,
      creado_en: new Date(),
      actualizado_en: new Date(),
    };

    const bd = await obtenerMongo();
    const resultado = await bd.collection('inspecciones').insertOne(nueva);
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
      return respuesta.status(404).json({ error: 'Inspeccion no encontrada' });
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
    const inspeccion = await bd.collection('inspecciones').findOneAndUpdate(
      { _id: new ObjectId(peticion.params.id), eliminado: { $ne: true } },
      { $set: cambios },
      { returnDocument: 'after' }
    );
    if (!inspeccion) {
      return respuesta.status(404).json({ error: 'Inspeccion no encontrada' });
    }
    respuesta.json(inspeccion);
  } catch (error) {
    manejarError(respuesta, error);
  }
});

enrutador.delete('/:id', async function (peticion, respuesta) {
  try {
    if (!ObjectId.isValid(peticion.params.id)) {
      return respuesta.status(404).json({ error: 'Inspeccion no encontrada' });
    }

    const bd = await obtenerMongo();
    const inspeccion = await bd.collection('inspecciones').findOneAndUpdate(
      { _id: new ObjectId(peticion.params.id), eliminado: { $ne: true } },
      { $set: { eliminado: true, eliminado_en: new Date(), actualizado_en: new Date() } },
      { returnDocument: 'after' }
    );
    if (!inspeccion) {
      return respuesta.status(404).json({ error: 'Inspeccion no encontrada' });
    }
    respuesta.json({ mensaje: 'Inspeccion eliminada', registro: inspeccion });
  } catch (error) {
    manejarError(respuesta, error);
  }
});

module.exports = enrutador;
