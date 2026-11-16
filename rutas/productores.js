const express = require('express');
const { postgres } = require('../conexiones');
const { manejarError } = require('../utilidades');

const enrutador = express.Router();

enrutador.get('/', async function (peticion, respuesta) {
  try {
    let consulta = 'SELECT * FROM productores';
    if (peticion.query.incluir_eliminados !== 'true') {
      consulta += ' WHERE eliminado = FALSE';
    }
    consulta += ' ORDER BY id';

    const resultado = await postgres.query(consulta);
    respuesta.json(resultado.rows);
  } catch (error) {
    manejarError(respuesta, error);
  }
});

enrutador.get('/:id', async function (peticion, respuesta) {
  try {
    const id = Number(peticion.params.id);
    if (!Number.isInteger(id)) {
      return respuesta.status(404).json({ error: 'Productor no encontrado' });
    }

    let consulta = 'SELECT * FROM productores WHERE id = $1';
    if (peticion.query.incluir_eliminados !== 'true') {
      consulta += ' AND eliminado = FALSE';
    }

    const resultado = await postgres.query(consulta, [id]);
    if (resultado.rows.length === 0) {
      return respuesta.status(404).json({ error: 'Productor no encontrado' });
    }
    respuesta.json(resultado.rows[0]);
  } catch (error) {
    manejarError(respuesta, error);
  }
});

enrutador.post('/', async function (peticion, respuesta) {
  try {
    const datos = peticion.body;

    if (typeof datos.nombre !== 'string' || datos.nombre.trim() === '') {
      return respuesta.status(400).json({ error: 'El nombre es obligatorio' });
    }

    const resultado = await postgres.query(
      'INSERT INTO productores (nombre, telefono, correo, municipio) VALUES ($1, $2, $3, $4) RETURNING *',
      [datos.nombre, datos.telefono, datos.correo, datos.municipio]
    );
    respuesta.status(201).json(resultado.rows[0]);
  } catch (error) {
    manejarError(respuesta, error);
  }
});

enrutador.patch('/:id', async function (peticion, respuesta) {
  try {
    const id = Number(peticion.params.id);
    const datos = peticion.body;

    if (!Number.isInteger(id)) {
      return respuesta.status(404).json({ error: 'Productor no encontrado' });
    }
    if (Object.keys(datos).length === 0) {
      return respuesta.status(400).json({ error: 'No se envio ningun campo' });
    }
    if (datos.nombre !== undefined && (typeof datos.nombre !== 'string' || datos.nombre.trim() === '')) {
      return respuesta.status(400).json({ error: 'El nombre no puede estar vacio' });
    }

    const resultado = await postgres.query(
      'UPDATE productores SET nombre = COALESCE($1, nombre), telefono = COALESCE($2, telefono), ' +
        'correo = COALESCE($3, correo), municipio = COALESCE($4, municipio), actualizado_en = now() ' +
        'WHERE id = $5 AND eliminado = FALSE RETURNING *',
      [datos.nombre, datos.telefono, datos.correo, datos.municipio, id]
    );
    if (resultado.rows.length === 0) {
      return respuesta.status(404).json({ error: 'Productor no encontrado' });
    }
    respuesta.json(resultado.rows[0]);
  } catch (error) {
    manejarError(respuesta, error);
  }
});

enrutador.delete('/:id', async function (peticion, respuesta) {
  try {
    const id = Number(peticion.params.id);
    if (!Number.isInteger(id)) {
      return respuesta.status(404).json({ error: 'Productor no encontrado' });
    }

    const resultado = await postgres.query(
      'UPDATE productores SET eliminado = TRUE, eliminado_en = now(), actualizado_en = now() ' +
        'WHERE id = $1 AND eliminado = FALSE RETURNING *',
      [id]
    );
    if (resultado.rows.length === 0) {
      return respuesta.status(404).json({ error: 'Productor no encontrado' });
    }
    respuesta.json({ mensaje: 'Productor eliminado', registro: resultado.rows[0] });
  } catch (error) {
    manejarError(respuesta, error);
  }
});

module.exports = enrutador;
