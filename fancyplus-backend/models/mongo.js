const { MongoClient } = require('mongodb');
const dotenv = require('dotenv');
dotenv.config();

const uri = process.env.MONGO_URI;
const client = new MongoClient(uri);
let db;

async function getDb() {
  if (!db) {
    await client.connect();
    db = client.db(process.env.fancymongo); 
  }
  return db;
}

module.exports = getDb;

