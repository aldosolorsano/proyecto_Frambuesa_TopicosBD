const express = require('express');
const { postgres } = require('../conexiones');
const { existeProductor, manejarError } = require('../utilidades');
const enrutador = express.Router();

enrutador.get('/:id/rendimiento', async function (peticion, respuesta) {
  try {
    const id = Number(peticion.params.id);
    if (!Number.isInteger(id) || !(await existeProductor(id))) {
      return respuesta.status(404).json({ error: 'Productor no encontrado' });
    }

    const resultado = await postgres.query(
      `SELECT
         p.id AS productor_id,
         p.nombre AS productor,
         COUNT(DISTINCT r.id)::int AS total_ranchos,
         COALESCE(SUM(r.hectareas), 0) AS total_hectareas,
         COALESCE(SUM(c.kilos), 0) AS total_kilos,
         COALESCE(SUM(c.kilos * c.precio_kg), 0) AS ingreso_estimado,
         COALESCE(AVG(c.precio_kg), 0) AS precio_promedio_kg
       FROM productores p
       LEFT JOIN ranchos r ON r.productor_id = p.id AND r.eliminado = FALSE
       LEFT JOIN cosechas c ON c.rancho_id = r.id AND c.eliminado = FALSE
       WHERE p.id = $1 AND p.eliminado = FALSE
       GROUP BY p.id, p.nombre`,
      [id]
    );

    respuesta.json(resultado.rows[0]);
  } catch (error) {
    manejarError(respuesta, error);
  }
});

module.exports = enrutador;
