const { MongoClient, ServerApiVersion } = require('mongodb');
const dotenv = require('dotenv');
dotenv.config();

const uri = process.env.MONGO_URI;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});

let dbInstance = null;

async function connectMongo() {
  try {
    await client.connect();
    dbInstance = client.db(process.env.MONGO_DB_NAME);
    console.log(" Conectado a MongoDB Atlas");
    return dbInstance;
  } catch (err) {
    console.error(" Error conectando a MongoDB:", err.message);
    throw err;
  }
}

function getDb() {
  if (!dbInstance) {
    throw new Error('La base de datos aún no está conectada. Llama a connectMongo() primero.');
  }
  return dbInstance;
}

module.exports = { connectMongo, getDb, client };
