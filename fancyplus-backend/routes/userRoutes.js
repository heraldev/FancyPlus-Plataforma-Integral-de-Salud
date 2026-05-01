const express = require('express');
const router = express.Router();
const { 
  registerUser,
  verifyEmail,
  loginUser,
  googleLogin,
  refreshAccessToken,
  logoutUser,
  updateEmail,
  updatePassword,
  SolicitudforgotPassword,
  resetPassword,
  updateDatosPersonales,
  getDatosPersonales,
  confirmarPagoPayPal,
  simularPago,
  getPagosPorUsuario,
  registerDevice,
  getDevicesByUser,
  getMedicosForUser,
  elegirMedico,
  getMedicoSeleccionado,
  getCitasPorUsuario,
  getSignosVitalesPorUsuario ,
  loginUserMovil, //aqui se van agregando las funciones MOVIL
  googleLoginMovil,
  logoutUserMovil,
  guardarCitaMedica,
  obtenerCitasUsuario, 
  cancelarCitaUsuario,
  getPerfil,
  createPaypalPayment,
  confirmarPagoPayPalMovil,
  insertSignosVitales,
  getTelefonoByIdUser,
  enviarEmergencia,
  getCitasByMedicoAndFecha,
  checkDisponibilidad,
  getDisponibilidades
} = require('../controllers/userController');
const { verifyAccessToken, requireRole } = require('../middlewares/authMiddleware');
const multer = require("multer");
const upload = multer({ dest: "uploads/" }); // aquí se guardan los audios temporalmente


//RUTAS WEB
router.post('/register', registerUser);
router.get('/verify-email', verifyEmail);
router.post('/login', loginUser);
router.post('/google-login', googleLogin);
router.post('/refresh', refreshAccessToken);
router.post('/logout', logoutUser);
router.post('/update-email', updateEmail);
router.post('/update-password', updatePassword);
router.post('/forgot-password', SolicitudforgotPassword);
router.post('/reset-password', resetPassword);
router.put('/datos-personales', updateDatosPersonales);
router.get('/datos-personales/:id', getDatosPersonales);
router.post('/paypal/confirmar-pago', confirmarPagoPayPal); //paypal
router.post("/simular-pago", simularPago); //pago simulado
router.get('/historialpagos/:iduser', getPagosPorUsuario);
router.get('/citas/:iduser', getCitasPorUsuario);
router.post('/registerDevice', registerDevice);
router.get('/devices/:iduser', getDevicesByUser);
router.get('/lista-medicos', getMedicosForUser);
router.post('/asignar', elegirMedico);
router.get('/asignado/:iduser', getMedicoSeleccionado);
router.get('/signos/usuario/:iduser', getSignosVitalesPorUsuario);
// RUTA (de ingesta estilo Mongo)
router.post('/signos', insertSignosVitales);


//RUTAS MOVIL
//ruta: https://www.fancyplus.digital/api/users/loginMovil
router.post('/loginMovil', loginUserMovil);
router.post('/google-login-movil', googleLoginMovil);
router.post('/logoutMovil', logoutUserMovil);
router.post('/guardar-cita', verifyAccessToken, guardarCitaMedica);
router.get('/citas', verifyAccessToken, obtenerCitasUsuario);
router.delete('/citas/:id', verifyAccessToken, cancelarCitaUsuario);
router.get('/perfil', verifyAccessToken, getPerfil);
router.post('/paypal/create', createPaypalPayment);
router.post('/updatePremiumMovil', confirmarPagoPayPalMovil);
router.get('/telefono/:iduser', getTelefonoByIdUser);
router.post('/enviar-emergencia', upload.single("audio"), enviarEmergencia);
router.get("/citas/:idmedico/:fecha", getCitasByMedicoAndFecha);
router.get("/citas/check/:idmedico/:fecha", checkDisponibilidad);
router.get("/citas/disponibilidad/mes/:idmedico", getDisponibilidades);

// Ejemplo de ruta protegida:
router.get('/protected', verifyAccessToken, (req, res) => {
  res.json({ message: `Acceso permitido para el usuario ${req.user.correo}` });
});

// Ruta con rol requerido (por ejemplo: admin)
router.get('/admin', verifyAccessToken, requireRole('admin'), (req, res) => {
  res.json({ message: 'Acceso de administrador permitido' });
});

module.exports = router;

// const express = require('express');
// const router = express.Router();
// const {
//   registerUser,
//   loginUser,
//   refreshAccessToken,
//   logoutUser,
//   loginUserMovil,
//   logoutUserMovil,
//   guardarCitaMedica
// } = require('../controllers/userController');

// NUEVO: controlador de Médicos
// const MedicoController = require('../controllers/MedicoController');

// const { verifyAccessToken, requireRole } = require('../middlewares/authMiddleware');

// /* ========== RUTAS WEB ========== */
// router.post('/register', registerUser);
// router.post('/login', loginUser);
// router.post('/refresh', refreshAccessToken);
// router.post('/logout', logoutUser);

// /* ========== RUTAS MÓVIL ========== */
// router.post('/loginMovil', loginUserMovil);
// router.post('/logoutMovil', logoutUserMovil);
// router.post('/guardar-cita', guardarCitaMedica);

// /* ========== RUTAS MÉDICOS ========== */
// router.get('/medicos', MedicoController.obtenerTodosLosMedicos);
// router.get('/medicos/:id', MedicoController.obtenerMedicoPorId);
// router.post('/medicos', MedicoController.insertarMedico);
// router.delete('/medicos/:id', MedicoController.eliminarMedico);
// /* ========== RUTAS PROTEGIDAS ========== */
// router.get('/protected', verifyAccessToken, (req, res) => {
//   res.json({ message: `Acceso permitido para el usuario ${req.user.correo}` });
// });

// router.get('/admin', verifyAccessToken, requireRole('admin'), (req, res) => {
//   res.json({ message: 'Acceso de administrador permitido' });
// });

// module.exports = router;

