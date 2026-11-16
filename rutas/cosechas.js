const express = require('express');
const { postgres } = require('../conexiones');
const { fechaValida, existeRancho, manejarError } = require('../utilidades');

const enrutador = express.Router();

const calidades = ['exportacion', 'nacional', 'industrial'];
const destinos = ['fresco', 'congelado'];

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
  if (nuevo || datos.kilos !== undefined) {
    if (typeof datos.kilos !== 'number' || datos.kilos < 0) {
      return 'Los kilos deben ser un numero y no pueden ser negativos';
    }
  }
  if (datos.precio_kg !== undefined) {
    if (typeof datos.precio_kg !== 'number' || datos.precio_kg < 0) {
      return 'El precio por kilo debe ser un numero positivo';
    }
  }
  if (datos.calidad !== undefined && !calidades.includes(datos.calidad)) {
    return 'Calidad no valida, usa: ' + calidades.join(', ');
  }
  if (datos.destino !== undefined && !destinos.includes(datos.destino)) {
    return 'Destino no valido, usa: ' + destinos.join(', ');
  }
  return null;
}

enrutador.get('/', async function (peticion, respuesta) {
  try {
    let consulta = 'SELECT * FROM cosechas WHERE 1 = 1';
    const valores = [];

    if (peticion.query.incluir_eliminados !== 'true') {
      consulta += ' AND eliminado = FALSE';
    }
    if (peticion.query.rancho_id) {
      valores.push(peticion.query.rancho_id);
      consulta += ' AND rancho_id = $' + valores.length;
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
      return respuesta.status(404).json({ error: 'Cosecha no encontrada' });
    }

    let consulta = 'SELECT * FROM cosechas WHERE id = $1';
    if (peticion.query.incluir_eliminados !== 'true') {
      consulta += ' AND eliminado = FALSE';
    }

    const resultado = await postgres.query(consulta, [id]);
    if (resultado.rows.length === 0) {
      return respuesta.status(404).json({ error: 'Cosecha no encontrada' });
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
    if (!(await existeRancho(datos.rancho_id))) {
      return respuesta.status(422).json({ error: 'No existe el rancho ' + datos.rancho_id });
    }

    const resultado = await postgres.query(
      'INSERT INTO cosechas (rancho_id, fecha, kilos, precio_kg, calidad, destino) ' +
        'VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
      [datos.rancho_id, datos.fecha, datos.kilos, datos.precio_kg, datos.calidad, datos.destino]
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
      return respuesta.status(404).json({ error: 'Cosecha no encontrada' });
    }
    if (Object.keys(datos).length === 0) {
      return respuesta.status(400).json({ error: 'No se envio ningun campo' });
    }

    const problema = revisar(datos, false);
    if (problema) {
      return respuesta.status(400).json({ error: problema });
    }
    if (datos.rancho_id !== undefined && !(await existeRancho(datos.rancho_id))) {
      return respuesta.status(422).json({ error: 'No existe el rancho ' + datos.rancho_id });
    }

    const resultado = await postgres.query(
      'UPDATE cosechas SET rancho_id = COALESCE($1, rancho_id), fecha = COALESCE($2, fecha), ' +
        'kilos = COALESCE($3, kilos), precio_kg = COALESCE($4, precio_kg), calidad = COALESCE($5, calidad), ' +
        'destino = COALESCE($6, destino), actualizado_en = now() ' +
        'WHERE id = $7 AND eliminado = FALSE RETURNING *',
      [datos.rancho_id, datos.fecha, datos.kilos, datos.precio_kg, datos.calidad, datos.destino, id]
    );
    if (resultado.rows.length === 0) {
      return respuesta.status(404).json({ error: 'Cosecha no encontrada' });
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
      return respuesta.status(404).json({ error: 'Cosecha no encontrada' });
    }

    const resultado = await postgres.query(
      'UPDATE cosechas SET eliminado = TRUE, eliminado_en = now(), actualizado_en = now() ' +
        'WHERE id = $1 AND eliminado = FALSE RETURNING *',
      [id]
    );
    if (resultado.rows.length === 0) {
      return respuesta.status(404).json({ error: 'Cosecha no encontrada' });
    }
    respuesta.json({ mensaje: 'Cosecha eliminada', registro: resultado.rows[0] });
  } catch (error) {
    manejarError(respuesta, error);
  }
});

module.exports = enrutador;
