const express = require('express');
const router = express.Router();
const multer = require('multer');
const AdminController = require('../controllers/AdminController');
const path = require('path');
const fs = require('fs');

// Configurar multer para subir archivos PDF
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, './uploads/cvs'); // asegúrate de que esta carpeta exista
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + '-' + file.originalname);
  }
});

const upload = multer({ 
  storage,
  fileFilter: (req, file, cb) => {
    // Acepta solo archivos PDF
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten archivos PDF.'));
    }
  }
});

// Ruta para registrar solicitud de médico con CV adjunto
router.post('/solicitud', upload.single('cv'), AdminController.solicitudMedico);
router.get('/solicitudes', AdminController.getSolicitudes);
router.post('/solicitudes/:id/aceptado', AdminController.aceptarSolicitud);
router.post('/solicitudes/:id/rechazado', AdminController.rechazarSolicitud);
router.get('/suscripciones', AdminController.getSuscripcionesUsuarios);
router.get('/resumen-suscripciones', AdminController.getResumenSuscripciones);
router.get('/signosvitales', AdminController.getSignosVitalesGlobal);
router.get('/doctores-monitoreo', AdminController.getDoctoresMonitoreo);





module.exports = router;
