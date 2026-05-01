const express = require('express');
const router = express.Router();
const { connectMongo } = require('../models/mongoClient');

router.get('/test-mongo', async (req, res) => {
  try {
    const db = await connectMongo();
    const count = await db.collection('signos_vitales').countDocuments();
    res.json({ status: 'ok', message: 'Conexión exitosa', documentos: count });
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Error conectando a Mongo', error: error.message });
  }
});

module.exports = router;
