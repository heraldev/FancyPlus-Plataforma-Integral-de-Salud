// Importa la conexión a la base de datos
const db = require('../models/db');
const { getDb } = require('../models/mongoClient'); 
const nodemailer = require('nodemailer');
const argon2 = require('argon2');

//FUNCIONES WEB PARA MEDICO

  // GET perfil médico por iduserFP (uniendo userfp)
  const getPerfilMedico = async (req, res) => {
    const { id } = req.params;

    try {
      const [result] = await db.query(`
        SELECT 
          u.name AS nombre,
          u.apellidos,
          pm.edad,
          pm.telefono,
          pm.cedula,
          pm.especialidad,
          pm.clinica,
          pm.direccion_clinica,
          pm.cv_url
        FROM perfil_medico pm
        JOIN userfp u ON u.iduser = pm.iduserFP
        WHERE pm.iduserFP = ?
      `, [id]);

      if (result.length === 0) return res.status(404).json({ message: 'No encontrado' });

      res.json(result[0]);
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: 'Error del servidor' });
    }
  };


// actualizar perfil médico con transacción
//para las transacciones necesito conexcion a la bd
const updatePerfilMedico = async (req, res) => {
  const connection = await db.getConnection(); // conexión individual
  try {
    const {
      iduserFP, nombre, apellidos, edad, telefono, cedula, especialidad, cv_url, clinica, direccion_clinica
    } = req.body;

    await connection.beginTransaction(); // Inicio de  transacción

    // Verificar el perfil médico
    const [existing] = await connection.query(
      'SELECT * FROM perfil_medico WHERE iduserFP = ?',
      [iduserFP]
    );
    if (existing.length === 0) {
      await connection.rollback(); //Revierte cambios si hay error
      return res.status(404).json({ message: 'Perfil médico no encontrado' });
    }

    // Actualizar tabla perfil_medico
    await connection.query(
      `UPDATE perfil_medico
       SET edad = ?, telefono = ?, cedula = ?, especialidad = ?, cv_url = ?, clinica = ?, direccion_clinica = ?
       WHERE iduserFP = ?`,
      [edad, telefono, cedula, especialidad, cv_url, clinica, direccion_clinica, iduserFP]
    );

    // Actualizar tabla userfp
    await connection.query(
      `UPDATE userfp
       SET name = ?, apellidos = ?
       WHERE iduser = ?`,
      [nombre, apellidos, iduserFP]
    );

    await connection.commit(); // Confirmar cambios
    res.json({ message: 'Perfil médico actualizado correctamente' }); //mensaje en navegador ntework

  } catch (error) {
    await connection.rollback(); //Canceka cambios si algo falla
    console.error(error);
    res.status(500).json({ message: 'Error actualizando perfil médico' });
  } finally {
    connection.release(); //se cierra la conexión
  }
};



// Funcion para cargar a los pacientes usando iduser (doctor logueado)
const getPacientesMedico = async (req, res) => {
  const { iduser } = req.params;

  try {
    // subquery para obtener idmedico
    const [rows] = await db.query(`
      SELECT 
        u.iduser,
        u.name,
        u.apellidos,
        u.email,
        dp.edad,
        dp.telefono,
        dp.cp,
        dp.municipio,
        dp.estado,
        dp.pais,
        u.account_type,
        p.fecha_inicio AS fecha_inicio_premium,
        mf.fecha_asignacion
      FROM medico_forUser mf
      JOIN userfp u ON mf.iduser = u.iduser
      LEFT JOIN datosPersonalesfp dp 
          ON u.iduser = dp.iduserFP
      LEFT JOIN pagos_usuario p 
          ON p.iduser = u.iduser 
          AND p.account_type = 'premium'
      WHERE mf.idmedico = (
          SELECT idmedico
          FROM perfil_medico
          WHERE iduserFP = ?
      )
        AND u.rol = 'user'
      ORDER BY mf.fecha_asignacion DESC
    `, [iduser]);

    if (rows.length === 0) {
      return res.status(404).json({ message: 'No se encontraron pacientes para este médico.' });
    }

    return res.json(rows);
  } catch (error) {
    console.error('Error al obtener pacientes del médico:', error);
    return res.status(500).json({ message: 'Error del servidor.' });
  }
};


// GET datos completos de un paciente por iduser
const DatosPacientes = async (req, res) => {
  const { iduser } = req.params;

  try {
    // Paso 1: obtener datos personales del paciente
    const [infoPaciente] = await db.query(`
      SELECT 
        u.iduser,
        u.name,
        u.apellidos,
        u.email,
        dp.edad,
        dp.telefono,
        dp.cp,
        dp.municipio,
        dp.estado,
        dp.pais,
        mf.fecha_asignacion
      FROM medico_forUser mf
      JOIN userfp u ON mf.iduser = u.iduser
      LEFT JOIN datosPersonalesfp dp 
          ON u.iduser = dp.iduserFP
      WHERE u.iduser = ?
    `, [iduser]);

    if (infoPaciente.length === 0) {
      return res.status(404).json({ message: 'No se encontró información del paciente' });
    }

    // Paso 2: obtener idEsp para buscar datos en Mongo
    const [rows] = await db.query(
      'SELECT idEsp FROM dispositivosUsers WHERE iduser = ?',
      [iduser]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'No se encontró un dispositivo para este paciente' });
    }

    const idEsp = rows[0].idEsp;

    // Paso 3: buscar datos en Mongo
    const mongoDb = getDb();
    const signos = await mongoDb.collection('signos_vitales')
      .find({ idEsp })
      .sort({ timestamp: -1 })
      .limit(50)
      .toArray();

    res.json({
      paciente: infoPaciente[0],
      signos
    });

  } catch (err) {
    console.error('Error en DatosPacientes:', err.message);
    res.status(500).json({ message: 'Error al obtener datos del paciente' });
  }
};


// GET citas de un médico
const getCitasMedico = async (req, res) => {
  const { iduser } = req.params; // iduser del médico

  try {
    // Paso 1: obtener idmedico
    const [medicoRows] = await db.query(
      'SELECT idmedico FROM perfil_medico WHERE iduserFP = ?',
      [iduser]
    );

    if (medicoRows.length === 0) {
      return res.status(404).json({ message: 'No se encontró el médico' });
    }

    const idmedico = medicoRows[0].idmedico;

    // Paso 2: obtener citas con datos del paciente
    const [rows] = await db.query(`
      SELECT 
        c.id_cita,
        c.fecha,
        c.hora,
        c.estado,
        c.especialidad,
        c.tipo,
        c.sintomas,
        u.name,
        u.apellidos,
        u.email,
        dp.edad,
        dp.telefono
      FROM citas_medicas c
      JOIN userfp u ON c.iduser = u.iduser
      LEFT JOIN datosPersonalesfp dp ON u.iduser = dp.iduserFP
      WHERE c.idmedico = ?
      ORDER BY c.fecha ASC, c.hora ASC
    `, [idmedico]);

    res.json(rows);
  } catch (err) {
    console.error('Error al obtener citas del médico:', err);
    res.status(500).json({ message: 'Error al obtener las citas' });
  }
};















//FUNCIONES MOVIL DE MEDICOS

// Obtener todos los médicos
const obtenerTodosLosMedicos = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM medicos');
    res.json(rows);
  } catch (error) {
    console.error('Error al obtener los médicos:', error);
    res.status(500).json({ message: 'Error al obtener los médicos' });
  }
};

// Obtener un médico por ID
const obtenerMedicoPorId = async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await db.query('SELECT * FROM medicos WHERE id_medico = ?', [id]);

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Médico no encontrado' });
    }

    res.json(rows[0]);
  } catch (error) {
    console.error('Error al obtener médico por ID:', error);
    res.status(500).json({ message: 'Error al obtener médico' });
  }
};

// Insertar un nuevo médico
const insertarMedico = async (req, res) => {
  try {
    const { nombre, especialidad, telefono, correo, ubicacion } = req.body;

    if (!nombre || !especialidad || !telefono || !correo || !ubicacion) {
      return res.status(400).json({ message: 'Todos los campos son obligatorios' });
    }

    const sql = `
      INSERT INTO medicos (nombre, especialidad, telefono, correo, ubicacion)
      VALUES (?, ?, ?, ?, ?)
    `;

    await db.query(sql, [nombre, especialidad, telefono, correo, ubicacion]);

    res.status(201).json({ message: 'Médico registrado correctamente' });
  } catch (error) {
    console.error('Error al insertar médico:', error);
    res.status(500).json({ message: 'Error al registrar médico' });
  }
};

// Eliminar médico
const eliminarMedico = async (req, res) => {
  try {
    const { id } = req.params;
    const [result] = await db.query('DELETE FROM medicos WHERE id = ?', [id]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Médico no encontrado' });
    }

    res.json({ message: 'Médico eliminado correctamente' });
  } catch (error) {
    console.error('Error al eliminar médico:', error);
    res.status(500).json({ message: 'Error al eliminar médico' });
  }
};

//NUEVOS PARA MOVIL
// GET todos los médicos (uniendo perfil_medico + userfp)
const getTodosLosMedicos = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT 
        pm.idmedico AS id, 
        u.name, 
        u.apellidos, 
        sm.correo, 
        pm.telefono, 
        pm.especialidad,
        pm.clinica, 
        pm.direccion_clinica, 
        pm.cv_url
      FROM perfil_medico pm
      JOIN userfp u ON u.iduser = pm.iduserFP
      JOIN solicitudes_medicos sm 
        ON sm.nombre = u.name AND sm.apellidos = u.apellidos
      WHERE sm.status = 'aceptado'
    `);

    console.log('Médicos obtenidos:', rows);

    res.json(rows);
  } catch (error) {
    console.error('Error en getTodosLosMedicos:', error);
    res.status(500).json({ message: 'Error al obtener los médicos' });
  }
};

const getDatosGeneralesMedico = async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await db.query(`
      SELECT 
        pm.idmedico AS id,
        u.name AS nombre,
        u.apellidos,
        sm.correo,
        pm.telefono,
        pm.especialidad,
        pm.clinica,
        pm.direccion_clinica,
        pm.cv_url
      FROM perfil_medico pm
      JOIN userfp u ON u.iduser = pm.iduserFP
      JOIN solicitudes_medicos sm ON sm.nombre = u.name AND sm.apellidos = u.apellidos
      WHERE pm.idmedico = ?
    `, [id]);

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Médico no encontrado' });
    }

    res.json(rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Error obteniendo datos del médico' });
  }
};

// Obtener médicos por especialidad (para CitaScreen)
const getMedicosPorEspecialidad = async (req, res) => {
  try {
    const { especialidad } = req.params;
    const [rows] = await db.query(`
     SELECT 
        pm.idmedico AS id, 
        u.name, 
        u.apellidos, 
        sm.correo, 
        pm.telefono, 
        pm.especialidad,
        pm.clinica, 
        pm.direccion_clinica, 
        pm.cv_url
    FROM perfil_medico pm
    JOIN userfp u ON u.iduser = pm.iduserFP
    JOIN solicitudes_medicos sm 
        ON sm.nombre = u.name AND sm.apellidos = u.apellidos
    WHERE sm.status = 'aceptado'
      AND LOWER(pm.especialidad) = LOWER(?)
`, [especialidad]);
    res.json(rows);
  } catch (error) {
    console.error('Error en getMedicosPorEspecialidad:', error);
    res.status(500).json({ message: 'Error al obtener médicos por especialidad' });
  }
};

const getMedicoSeguimiento = async (req, res) => {
  const { iduser } = req.params;
  try {
    const [rows] = await db.query(`
      SELECT 
        pm.idmedico AS id, 
        u.name, 
        u.apellidos, 
        pm.especialidad
      FROM medico_forUser mf
      JOIN perfil_medico pm ON mf.idmedico = pm.idmedico
      JOIN userfp u ON pm.iduserFP = u.iduser
      WHERE mf.iduser = ?
    `, [iduser]);

    if (rows.length === 0) {
      return res.status(404).json({ message: 'No hay médico de seguimiento asignado' });
    }
    res.json(rows);
  } catch (error) {
    console.error('Error al obtener médico de seguimiento:', error);
    res.status(500).json({ message: 'Error al obtener médico de seguimiento' });
  }
};

module.exports = {
  getPerfilMedico,
  updatePerfilMedico,
  getTodosLosMedicos,
  getPacientesMedico,
  DatosPacientes,
  getCitasMedico,
  getDatosGeneralesMedico,
  obtenerTodosLosMedicos,
  obtenerMedicoPorId,
  insertarMedico,
  eliminarMedico,
  getMedicosPorEspecialidad,
  getMedicoSeguimiento
};
