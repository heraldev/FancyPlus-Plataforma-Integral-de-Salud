// const express = require('express');
// const router = express.Router();
// const { connectMongo } = require('../models/mongoClient');

// // GET último registro de signos vitales
// router.get('/signos/:usuario_id', async (req, res) => {
//   try {
//     const db = await connectMongo();
//     const usuarioId = req.params.usuario_id;

//     const ultimoSigno = await db.collection('signos_vitales')
//       .find({ usuario_id: { $regex: `^${usuarioId.trim()}$`, $options: 'i' } })
//       .sort({ fecha_hora: -1 })
//       .limit(1)
//       .toArray();

//     console.log('usuario_id recibido:', usuarioId);
//     console.log('Resultado encontrado:', ultimoSigno);

//     if (ultimoSigno.length === 0) {
//       return res.status(404).json({ mensaje: 'No hay datos aún.' });
//     }

//     res.json(ultimoSigno[0]);
//   } catch (err) {
//     console.error('Error al consultar signos:', err);
//     res.status(500).json({ mensaje: 'Error en el servidor' });
//   }
// });

// // GET últimas posturas
// router.get('/posturas/:usuario_id', async (req, res) => {
//   try {
//     const db = await connectMongo();
//     const usuarioId = req.params.usuario_id;

//     const posturas = await db.collection('posturas')
//       .find({ usuario_id: { $regex: `^${usuarioId.trim()}$`, $options: 'i' } })
//       .sort({ fecha_hora: -1 })
//       .limit(10)
//       .toArray();

//     res.json(posturas);
//   } catch (err) {
//     console.error('Error al obtener posturas:', err);
//     res.status(500).json({ mensaje: 'Error en el servidor' });
//   }
// });

// // GET últimas alertas
// router.get('/alertas/:usuario_id', async (req, res) => {
//   try {
//     const db = await connectMongo();
//     const usuarioId = req.params.usuario_id;

//     const alertas = await db.collection('historial_alertas')
//       .find({ usuario_id: { $regex: `^${usuarioId.trim()}$`, $options: 'i' } })
//       .sort({ fecha_hora: -1 })
//       .limit(10)
//       .toArray();

//     res.json(alertas);
//   } catch (err) {
//     console.error('Error al obtener alertas:', err);
//     res.status(500).json({ mensaje: 'Error en el servidor' });
//   }
// });

// // GET últimas notificaciones
// router.get('/notificaciones/:usuario_id', async (req, res) => {
//   try {
//     const db = await connectMongo();
//     const usuarioId = req.params.usuario_id;

//     const notificaciones = await db.collection('notificaciones')
//       .find({ usuario_id: { $regex: `^${usuarioId.trim()}$`, $options: 'i' } })
//       .sort({ fecha_hora: -1 })
//       .limit(10)
//       .toArray();

//     res.json(notificaciones);
//   } catch (err) {
//     console.error('Error al obtener notificaciones:', err);
//     res.status(500).json({ mensaje: 'Error en el servidor' });
//   }
// });

// module.exports = router;











// const express = require('express');
// const router = express.Router();
// const { connectMongo } = require('../models/mongoClient');
// const db = require('../models/db'); // Conexión MySQL

// // ✅ GET último registro de signos vitales basado en iduser (MySQL)
// router.get('/signos/:iduser', async (req, res) => {
//   const iduser = req.params.iduser;

//   try {
//     // 1️⃣ Buscar el idEsp en MySQL
//     const [rows] = await db.query('SELECT idEsp FROM dispositivosUsers WHERE iduser = ?', [iduser]);

//     if (rows.length === 0) {
//       return res.status(404).json({ mensaje: 'No se encontró un dispositivo para este usuario' });
//     }

//     const idEsp = rows[0].idEsp;
//     console.log(`✅ Usuario ${iduser} → idEsp: ${idEsp}`);

//     // 2️⃣ Buscar datos en Mongo usando idEsp
//     const mongoDb = await connectMongo();
//     const ultimoSigno = await mongoDb.collection('signos_vitales')
//       .find({ usuario_id: { $regex: `^${idEsp}$`, $options: 'i' } })
//       .sort({ fecha_hora: -1 })
//       .limit(1)
//       .toArray();

//     console.log('✅ Resultado Mongo:', ultimoSigno);

//     if (ultimoSigno.length === 0) {
//       return res.status(404).json({ mensaje: 'No hay datos aún.' });
//     }

//     return res.json(ultimoSigno[0]);
//   } catch (err) {
//     console.error('❌ Error en /signos/:iduser', err);
//     res.status(500).json({ mensaje: 'Error en el servidor' });
//   }
// });

// module.exports = router;







//routes/signosRoutes.js
const express = require('express');
const router = express.Router();
const { connectMongo } = require('../models/mongoClient');
const db = require('../models/db'); // Conexión MySQL

// ✅ GET último registro de signos vitales basado en iduser (MySQL)
router.get('/signos/:iduser', async (req, res) => {
  const iduser = req.params.iduser;

  try {
    const [rows] = await db.query('SELECT idEsp FROM dispositivosUsers WHERE iduser = ?', [iduser]);
    if (rows.length === 0) {
      return res.status(404).json({ mensaje: 'No se encontró un dispositivo para este usuario' });
    }

    const idEsp = rows[0].idEsp;
    console.log(`✅ Usuario ${iduser} → idEsp: ${idEsp}`);

    const mongoDb = await connectMongo();
    const ultimoSigno = await mongoDb.collection('signos_vitales')
      .find({ idEsp: { $regex: `^${idEsp}$`, $options: 'i' } })  // 🔧 Adaptado a idEsp
      .sort({ timestamp: -1 })                                   // 🔧 Adaptado a timestamp
      .limit(1)
      .toArray();

    if (ultimoSigno.length === 0) {
      return res.status(404).json({ mensaje: 'No hay datos aún.' });
    }

    return res.json(ultimoSigno[0]);
  } catch (err) {
    console.error('❌ Error en /signos/:iduser', err);
    res.status(500).json({ mensaje: 'Error en el servidor' });
  }
});

// ✅ GET lista de ritmos cardíacos para un usuario (por iduser)
router.get('/ritmos/:iduser', async (req, res) => {
  const iduser = req.params.iduser;

  try {
    const [rows] = await db.query('SELECT idEsp FROM dispositivosUsers WHERE iduser = ?', [iduser]);
    if (rows.length === 0) {
      return res.status(404).json({ mensaje: 'No se encontró un dispositivo para este usuario' });
    }

    const idEsp = rows[0].idEsp;
    const mongoDb = await connectMongo();

    const signos = await mongoDb.collection('signos_vitales')
      .find({ idEsp: { $regex: `^${idEsp}$`, $options: 'i' } })   // 🔧 Adaptado a idEsp
      .project({ _id: 0, timestamp: 1, ritmo_cardiaco: 1 })       // 🔧 timestamp y ritmo_cardiaco
      .sort({ timestamp: -1 })
      .toArray();

    if (signos.length === 0) {
      return res.status(404).json({ mensaje: 'No hay ritmos cardíacos disponibles.' });
    }

    return res.json(signos);
  } catch (err) {
    console.error('❌ Error en /ritmos/:iduser', err);
    res.status(500).json({ mensaje: 'Error en el servidor' });
  }
});

// ✅ GET última postura para un usuario
router.get('/postura/:iduser', async (req, res) => {
  const iduser = req.params.iduser;

  try {
    const [rows] = await db.query('SELECT idEsp FROM dispositivosUsers WHERE iduser = ?', [iduser]);
    if (rows.length === 0) {
      return res.status(404).json({ mensaje: 'No se encontró un dispositivo para este usuario' });
    }

    const idEsp = rows[0].idEsp;
    const mongoDb = await connectMongo();

    const postura = await mongoDb.collection('signos_vitales')  // 🔧 Postura ahora en signos_vitales
      .find({ idEsp: { $regex: `^${idEsp}$`, $options: 'i' }, postura: { $exists: true } })
      .sort({ timestamp: -1 })
      .limit(1)
      .toArray();

    if (postura.length === 0) {
      return res.status(404).json({ mensaje: 'No hay datos de postura.' });
    }

    return res.json(postura[0]);
  } catch (err) {
    console.error('❌ Error en /postura/:iduser', err);
    res.status(500).json({ mensaje: 'Error en el servidor' });
  }
});

module.exports = router;
