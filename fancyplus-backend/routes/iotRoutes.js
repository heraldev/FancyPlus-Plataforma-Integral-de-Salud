// routes/iotRoutes.js
//const express = require('express');
//const router = express.Router();
//const getDb = require('../models/mongo');

// Ruta para obtener el último registro de signos vitales de un usuario
//router.get('/signos/:usuario_id', async (req, res) => {
  //try {
    //const db = await getDb();
    //const usuarioId = req.params.usuario_id;

    //const ultimoSigno = await db.collection('signos_vitales')
      /*.find({ usuario_id: usuarioId })
      .sort({ fecha_hora: -1 })
      .limit(1)
      .toArray();

    console.log('usuario_id recibido:', usuarioId);            
    console.log('Resultado encontrado:', ultimoSigno);         

    if (ultimoSigno.length === 0) {
      return res.status(404).json({ mensaje: 'No hay datos aún.' });
    }

    res.json(ultimoSigno[0]);
  } catch (error) {
    console.error('Error al consultar signos vitales:', error);
    res.status(500).json({ mensaje: 'Error en el servidor' });
  }

  // GET - Últimas posturas del usuario
router.get('/posturas/:usuario_id', async (req, res) => {
  try {
    const db = await getDb();
    const { usuario_id } = req.params;

    const posturas = await db.collection('posturas')
      .find({ usuario_id })
      .sort({ fecha_hora: -1 })
      .limit(10)
      .toArray();

    res.json(posturas);
  } catch (err) {
    console.error('Error al obtener posturas:', err);
    res.status(500).json({ mensaje: 'Error en el servidor' });
  }
});


// GET - Últimas alertas del usuario
router.get('/alertas/:usuario_id', async (req, res) => {
  try {
    const db = await getDb();
    const { usuario_id } = req.params;

    const alertas = await db.collection('historial_alertas')
      .find({ usuario_id })
      .sort({ fecha_hora: -1 })
      .limit(10)
      .toArray();

    res.json(alertas);
  } catch (err) {
    console.error('Error al obtener alertas:', err);
    res.status(500).json({ mensaje: 'Error en el servidor' });
  }
});


// GET - Últimas notificaciones del usuario
router.get('/notificaciones/:usuario_id', async (req, res) => {
  try {
    const db = await getDb();
    const { usuario_id } = req.params;

    const notificaciones = await db.collection('notificaciones')
      .find({ usuario_id })
      .sort({ fecha_hora: -1 })
      .limit(10)
      .toArray();

    res.json(notificaciones);
  } catch (err) {
    console.error('Error al obtener notificaciones:', err);
    res.status(500).json({ mensaje: 'Error en el servidor' });
  }
});

});

*/

const express = require("express");
const router = express.Router();
const IotController = require("../controllers/IotController");

router.post("/estado", IotController.setEstado); // Cambiar ON/OFF
router.get("/estado", IotController.getEstado); // Consultar

module.exports = router;
