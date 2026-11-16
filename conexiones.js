require('dotenv').config();
const { Pool, types } = require('pg');
const { MongoClient } = require('mongodb');
const Redis = require('ioredis');

types.setTypeParser(1082, function (valor) {
  return valor;
});
types.setTypeParser(1700, function (valor) {
  return parseFloat(valor);
});

const postgres = new Pool({
  connectionString: process.env.URL_POSTGRES || 'postgresql://frambuesa:frambuesa123@localhost:5432/frambuesa',
});

const clienteMongo = new MongoClient(process.env.URL_MONGO || 'mongodb://localhost:27017', {
  ignoreUndefined: true,
});

async function obtenerMongo() {
  await clienteMongo.connect();
  return clienteMongo.db(process.env.BD_MONGO || 'frambuesa');
}

const redis = new Redis(process.env.URL_REDIS || 'redis://localhost:6379', { maxRetriesPerRequest: 2 });

redis.on('error', function (error) {
  console.log('Error de Redis: ' + error.message);
});

module.exports = { postgres, obtenerMongo, redis };
