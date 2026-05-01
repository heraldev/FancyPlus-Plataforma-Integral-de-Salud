const express = require('express');
const router = express.Router();
const MedicoController = require('../controllers/MedicoController');

//rutas medico web
router.get('/perfil-medico/:id', MedicoController.getPerfilMedico); // GET perfil médico por ID de usuario
router.put('/perfil-medico', MedicoController.updatePerfilMedico); // PUT actualizar perfil médico
router.get('/medicos', MedicoController.getTodosLosMedicos);
router.get('/medicos/datos-generales/:id', MedicoController.getDatosGeneralesMedico);
router.get('/pacientes/:iduser', MedicoController.getPacientesMedico);
router.get('/paciente/datos/:iduser', MedicoController.DatosPacientes);
router.get('/citas/:iduser', MedicoController.getCitasMedico);

router.get('/medicos/especialidad/:especialidad', MedicoController.getMedicosPorEspecialidad);
router.get('/medicos/seguimiento/:iduser', MedicoController.getMedicoSeguimiento);



// Rutas relacionadas a médicos
router.get('/', MedicoController.obtenerTodosLosMedicos);
// router.get('/:id', MedicoController.obtenerMedicoPorId);
router.post('/', MedicoController.insertarMedico);
router.delete('/:id', MedicoController.eliminarMedico);

module.exports = router;
