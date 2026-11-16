const { postgres, redis } = require('./conexiones');

function fechaValida(texto) {
  if (typeof texto !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  return !isNaN(Date.parse(texto));
}

function esObjeto(valor) {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

async function existeProductor(id) {
  if (!Number.isInteger(id)) return false;
  const resultado = await postgres.query('SELECT id FROM productores WHERE id = $1 AND eliminado = FALSE', [id]);
  return resultado.rows.length > 0;
}

async function existeRancho(id) {
  if (!Number.isInteger(id)) return false;
  const resultado = await postgres.query('SELECT id FROM ranchos WHERE id = $1 AND eliminado = FALSE', [id]);
  return resultado.rows.length > 0;
}

async function leerLecturas(verEliminados, ranchoId) {
  const ids = await redis.smembers('lecturas:ids');
  const lecturas = [];

  for (let i = 0; i < ids.length; i++) {
    const texto = await redis.get('lecturas:' + ids[i]);
    if (texto === null) {
      await redis.srem('lecturas:ids', ids[i]);
      continue;
    }
    const lectura = JSON.parse(texto);
    if (lectura.eliminado && !verEliminados) continue;
    if (ranchoId !== undefined && lectura.rancho_id !== Number(ranchoId)) continue;
    lecturas.push(lectura);
  }

  return lecturas;
}

function manejarError(respuesta, error) {
  console.log(error);
  if (error.code === '22P02') {
    return respuesta.status(400).json({ error: 'Valor con formato invalido' });
  }
  if (error.code === '23503') {
    return respuesta.status(409).json({ error: 'Ese registro esta relacionado con otro' });
  }
  if (error.code === '23514') {
    return respuesta.status(400).json({ error: 'Valor fuera de lo permitido' });
  }
  respuesta.status(500).json({ error: 'Error en el servidor' });
}

module.exports = { fechaValida, esObjeto, existeProductor, existeRancho, leerLecturas, manejarError };
