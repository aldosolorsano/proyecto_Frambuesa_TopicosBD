const express = require('express');
const { obtenerMongo } = require('../conexiones');
const { existeRancho, manejarError } = require('../utilidades');
const enrutador = express.Router();

enrutador.get('/:id/inspecciones/resumen', async function (peticion, respuesta) {
  try {
    const id = Number(peticion.params.id);
    if (!Number.isInteger(id) || !(await existeRancho(id))) {
      return respuesta.status(404).json({ error: 'Rancho no encontrado' });
    }

    const bd = await obtenerMongo();

    const inspecciones = await bd.collection('inspecciones').aggregate([
      { $match: { rancho_id: id, eliminado: { $ne: true } } },
      {
        $group: {
          _id: null,
          total_inspecciones: { $sum: 1 },
          calificacion_promedio: { $avg: { $ifNull: ['$calificacion', '$calificacion_general'] } },
          brix_promedio: { $avg: { $ifNull: ['$grados_brix', '$brix'] } },
        },
      },
    ]).toArray();

    const plagasActivas = await bd.collection('plagas').countDocuments({
      rancho_id: id,
      eliminado: { $ne: true },
      $or: [
        { estado: 'activa' },
        { estado: 'activo' },
        { activa: true },
      ],
    });

    const resumen = inspecciones[0] || {
      total_inspecciones: 0,
      calificacion_promedio: null,
      brix_promedio: null,
    };
    delete resumen._id;
    resumen.plagas_activas = plagasActivas;

    respuesta.json(resumen);
  } catch (error) {
    manejarError(respuesta, error);
  }
});

module.exports = enrutador;
