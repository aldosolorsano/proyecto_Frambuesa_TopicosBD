const express = require('express');
const { postgres, obtenerMongo, redis } = require('./conexiones');
const { leerLecturas, manejarError } = require('./utilidades');

const aplicacion = express();
const puerto = process.env.PUERTO || 3000;

aplicacion.use(express.json());

aplicacion.get('/', function (peticion, respuesta) {
  respuesta.json({
    nombre: 'Frambuesa',
    recursos: {
      '/api/productores': 'PostgreSQL',
      '/api/ranchos': 'PostgreSQL',
      '/api/cosechas': 'PostgreSQL',
      '/api/inspecciones': 'MongoDB',
      '/api/plagas': 'MongoDB',
      '/api/lecturas': 'Redis',
    },
    extras: ['/estado', '/api/ranchos/:id/resumen'],
  });
});

aplicacion.get('/estado', async function (peticion, respuesta) {
  const estado = {};

  try {
    await postgres.query('SELECT 1');
    estado.postgresql = 'ok';
  } catch (error) {
    estado.postgresql = 'error: ' + error.message;
  }

  try {
    const bd = await obtenerMongo();
    await bd.command({ ping: 1 });
    estado.mongodb = 'ok';
  } catch (error) {
    estado.mongodb = 'error: ' + error.message;
  }

  try {
    await redis.ping();
    estado.redis = 'ok';
  } catch (error) {
    estado.redis = 'error: ' + error.message;
  }

  if (estado.postgresql === 'ok' && estado.mongodb === 'ok' && estado.redis === 'ok') {
    respuesta.json(estado);
  } else {
    respuesta.status(503).json(estado);
  }
});

function promedio(lista, campo) {
  let suma = 0;
  let cantidad = 0;
  for (let i = 0; i < lista.length; i++) {
    if (typeof lista[i][campo] === 'number') {
      suma = suma + lista[i][campo];
      cantidad = cantidad + 1;
    }
  }
  if (cantidad === 0) return null;
  return suma / cantidad;
}

aplicacion.get('/api/ranchos/:id/resumen', async function (peticion, respuesta) {
  try {
    const id = Number(peticion.params.id);
    if (!Number.isInteger(id)) {
      return respuesta.status(404).json({ error: 'Rancho no encontrado' });
    }

    const rancho = await postgres.query('SELECT * FROM ranchos WHERE id = $1 AND eliminado = FALSE', [id]);
    if (rancho.rows.length === 0) {
      return respuesta.status(404).json({ error: 'Rancho no encontrado' });
    }

    const cosechas = await postgres.query(
      'SELECT COUNT(*)::int AS total_registros, COALESCE(SUM(kilos), 0) AS total_kilos, ' +
        'COALESCE(SUM(kilos * precio_kg), 0) AS ingreso_estimado ' +
        'FROM cosechas WHERE rancho_id = $1 AND eliminado = FALSE',
      [id]
    );

    const bd = await obtenerMongo();
    const inspecciones = await bd.collection('inspecciones')
      .find({ rancho_id: id, eliminado: { $ne: true } })
      .toArray();
    const plagas = await bd.collection('plagas')
      .find({ rancho_id: id, estado: 'activa', eliminado: { $ne: true } })
      .toArray();

    const lecturas = await leerLecturas(false, id);
    lecturas.sort(function (x, y) {
      return y.creado_en.localeCompare(x.creado_en);
    });

    respuesta.json({
      rancho: rancho.rows[0],
      cosechas: cosechas.rows[0],
      inspecciones: {
        total: inspecciones.length,
        calificacion_promedio: promedio(inspecciones, 'calificacion'),
        brix_promedio: promedio(inspecciones, 'grados_brix'),
      },
      plagas_activas: plagas,
      ultimas_lecturas: lecturas.slice(0, 10),
    });
  } catch (error) {
    manejarError(respuesta, error);
  }
});

aplicacion.use('/api/productores', require('./rutas/productores'));
aplicacion.use('/api/ranchos', require('./rutas/ranchos'));
aplicacion.use('/api/cosechas', require('./rutas/cosechas'));
aplicacion.use('/api/inspecciones', require('./rutas/inspecciones'));
aplicacion.use('/api/plagas', require('./rutas/plagas'));
aplicacion.use('/api/lecturas', require('./rutas/lecturas'));

aplicacion.use(function (peticion, respuesta) {
  respuesta.status(404).json({ error: 'Ruta no encontrada' });
});

aplicacion.use(function (error, peticion, respuesta, siguiente) {
  if (error.type === 'entity.parse.failed') {
    return respuesta.status(400).json({ error: 'JSON mal escrito' });
  }
  console.log(error);
  respuesta.status(500).json({ error: 'Error en el servidor' });
});

aplicacion.listen(puerto, function () {
  console.log('Servidor escuchando en http://localhost:' + puerto);
});

aplicacion.use('/api/ranchos', require('./rutas/lecturas_ultimas'));
aplicacion.use('/api/ranchos', require('./rutas/inspecciones_resumen'));
aplicacion.use('/api/productores', require('./rutas/productores_rendimiento'));
