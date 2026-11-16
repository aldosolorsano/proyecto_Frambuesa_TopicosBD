const express = require('express');
const { postgres } = require('../conexiones');
const { existeProductor, manejarError } = require('../utilidades');

const enrutador = express.Router();

const variedades = ['heritage', 'tulameen', 'meeker', 'adelita', 'otra'];
const cultivos = ['macrotunel', 'invernadero', 'campo_abierto'];

function revisar(datos, nuevo) {
  if (nuevo || datos.productor_id !== undefined) {
    if (!Number.isInteger(datos.productor_id)) {
      return 'productor_id debe ser un numero entero';
    }
  }
  if (nuevo || datos.nombre !== undefined) {
    if (typeof datos.nombre !== 'string' || datos.nombre.trim() === '') {
      return 'El nombre es obligatorio';
    }
  }
  if (nuevo || datos.hectareas !== undefined) {
    if (typeof datos.hectareas !== 'number' || datos.hectareas <= 0) {
      return 'Las hectareas deben ser un numero mayor a 0';
    }
  }
  if (datos.variedad !== undefined && !variedades.includes(datos.variedad)) {
    return 'Variedad no valida, usa: ' + variedades.join(', ');
  }
  if (datos.tipo_cultivo !== undefined && !cultivos.includes(datos.tipo_cultivo)) {
    return 'Tipo de cultivo no valido, usa: ' + cultivos.join(', ');
  }
  if (datos.latitud !== undefined && typeof datos.latitud !== 'number') {
    return 'La latitud debe ser un numero';
  }
  if (datos.longitud !== undefined && typeof datos.longitud !== 'number') {
    return 'La longitud debe ser un numero';
  }
  return null;
}

enrutador.get('/', async function (peticion, respuesta) {
  try {
    let consulta = 'SELECT * FROM ranchos WHERE 1 = 1';
    const valores = [];

    if (peticion.query.incluir_eliminados !== 'true') {
      consulta += ' AND eliminado = FALSE';
    }
    if (peticion.query.productor_id) {
      valores.push(peticion.query.productor_id);
      consulta += ' AND productor_id = $' + valores.length;
    }
    consulta += ' ORDER BY id';

    const resultado = await postgres.query(consulta, valores);
    respuesta.json(resultado.rows);
  } catch (error) {
    manejarError(respuesta, error);
  }
});

enrutador.get('/:id', async function (peticion, respuesta) {
  try {
    const id = Number(peticion.params.id);
    if (!Number.isInteger(id)) {
      return respuesta.status(404).json({ error: 'Rancho no encontrado' });
    }

    let consulta = 'SELECT * FROM ranchos WHERE id = $1';
    if (peticion.query.incluir_eliminados !== 'true') {
      consulta += ' AND eliminado = FALSE';
    }

    const resultado = await postgres.query(consulta, [id]);
    if (resultado.rows.length === 0) {
      return respuesta.status(404).json({ error: 'Rancho no encontrado' });
    }
    respuesta.json(resultado.rows[0]);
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
    if (!(await existeProductor(datos.productor_id))) {
      return respuesta.status(422).json({ error: 'No existe el productor ' + datos.productor_id });
    }

    const resultado = await postgres.query(
      'INSERT INTO ranchos (productor_id, nombre, hectareas, variedad, tipo_cultivo, latitud, longitud) ' +
        'VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *',
      [datos.productor_id, datos.nombre, datos.hectareas, datos.variedad, datos.tipo_cultivo, datos.latitud, datos.longitud]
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
      return respuesta.status(404).json({ error: 'Rancho no encontrado' });
    }
    if (Object.keys(datos).length === 0) {
      return respuesta.status(400).json({ error: 'No se envio ningun campo' });
    }

    const problema = revisar(datos, false);
    if (problema) {
      return respuesta.status(400).json({ error: problema });
    }
    if (datos.productor_id !== undefined && !(await existeProductor(datos.productor_id))) {
      return respuesta.status(422).json({ error: 'No existe el productor ' + datos.productor_id });
    }

    const resultado = await postgres.query(
      'UPDATE ranchos SET productor_id = COALESCE($1, productor_id), nombre = COALESCE($2, nombre), ' +
        'hectareas = COALESCE($3, hectareas), variedad = COALESCE($4, variedad), ' +
        'tipo_cultivo = COALESCE($5, tipo_cultivo), latitud = COALESCE($6, latitud), ' +
        'longitud = COALESCE($7, longitud), actualizado_en = now() ' +
        'WHERE id = $8 AND eliminado = FALSE RETURNING *',
      [datos.productor_id, datos.nombre, datos.hectareas, datos.variedad, datos.tipo_cultivo, datos.latitud, datos.longitud, id]
    );
    if (resultado.rows.length === 0) {
      return respuesta.status(404).json({ error: 'Rancho no encontrado' });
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
      return respuesta.status(404).json({ error: 'Rancho no encontrado' });
    }

    const resultado = await postgres.query(
      'UPDATE ranchos SET eliminado = TRUE, eliminado_en = now(), actualizado_en = now() ' +
        'WHERE id = $1 AND eliminado = FALSE RETURNING *',
      [id]
    );
    if (resultado.rows.length === 0) {
      return respuesta.status(404).json({ error: 'Rancho no encontrado' });
    }
    respuesta.json({ mensaje: 'Rancho eliminado', registro: resultado.rows[0] });
  } catch (error) {
    manejarError(respuesta, error);
  }
});

module.exports = enrutador;
