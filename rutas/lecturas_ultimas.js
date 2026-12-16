const express = require('express');
const { leerLecturas, existeRancho, manejarError } = require('../utilidades');
const enrutador = express.Router();

enrutador.get('/:id/lecturas/ultimas', async function (peticion, respuesta) {
  try {
    const id = Number(peticion.params.id);
    if (!Number.isInteger(id) || !(await existeRancho(id))) {
      return respuesta.status(404).json({ error: 'Rancho no encontrado' });
    }
    const lecturas = await leerLecturas(false, id);
    const ultimas = {};
    for (const lectura of lecturas) {
      const sensor = lectura.sensor;
      if (!ultimas[sensor] || lectura.creado_en > ultimas[sensor].creado_en) {
        ultimas[sensor] = lectura;
      }
    }
    respuesta.json(ultimas);
  } catch (error) {
    manejarError(respuesta, error);
  }
});

module.exports = enrutador;
