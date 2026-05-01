// Importa la conexión a la base de datos
const db = require('../models/db');
const { getDb } = require('../models/mongoClient'); 
const nodemailer = require('nodemailer');
const argon2 = require('argon2');

// Controlador para manejar la solicitud de médicos
const solicitudMedico = async (req, res) => {
  const { nombre, apellidos, correo, celular, cedula, especialidad } = req.body;
  const cvPath = req.file ? req.file.filename : null;

  try {
    // Verificar si el correo ya está registrado
    const [existing] = await db.query(`SELECT email FROM userfp WHERE email = ?`, [correo]);

    if (existing.length > 0) {
      return res.status(400).json({ error: 'El correo ya ha sido registrado.' });
    }

    // Insertar si no existe
    const [result] = await db.query(`
      INSERT INTO solicitudes_medicos 
      (nombre, apellidos, correo, celular, cedula, especialidad, cv_url, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [nombre, apellidos, correo, celular, cedula, especialidad, cvPath, 'pendiente']);

    res.status(201).json({ message: 'Solicitud enviada correctamente' });
  } catch (error) {
    console.error('Error al guardar solicitud:', error);
    res.status(500).json({ error: 'Error al guardar la solicitud' });
  }
};

//FUNCION PARA CARGAR LAS SOLICITUDES EN LA TABLA SOLICUTES MEDICOS ADMIN
const getSolicitudes = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM solicitudes_medicos');
    res.json(rows);
  } catch (error) {
    console.error('Error al obtener solicitudes:', error);
    res.status(500).json({ error: 'Error al obtener solicitudes' });
  }
};

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_FROM,
    pass: process.env.EMAIL_PASSWORD,
  },
});

//ACEPTAR SOLICITUD MEDICO
const aceptarSolicitud = async (req, res) => {
  const { id } = req.params;
  const fechaActual = new Date();

  try {
    const [[solicitud]] = await db.query('SELECT * FROM solicitudes_medicos WHERE id = ?', [id]);

    if (!solicitud) return res.status(404).json({ error: 'Solicitud no encontrada' });

    // Generar contraseña aleatoria
    const passwordGenerada = Math.random().toString(36).slice(-10);
    const hash = await argon2.hash(passwordGenerada);

    // Insertar en userfp
    await db.query(
      'INSERT INTO userfp (name, apellidos, email, password, rol, confirmacion_email) VALUES (?, ?, ?, ?, ?, ?)',
      [solicitud.nombre, solicitud.apellidos, solicitud.correo, hash, 'doctor', 1]
    );

    // Obtener el ID del nuevo usuario
    const [userResult] = await db.query('SELECT LAST_INSERT_ID() AS iduser');
    const iduserFP = userResult[0].iduser;

    // Insertar en perfil_medico
    await db.query(
      `INSERT INTO perfil_medico 
        (iduserFP, edad, telefono, cedula, especialidad, cv_url, clinica, direccion_clinica) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        iduserFP,
        '', // edad no se solicita en la solicitud
        solicitud.celular || '', // lo usamos como teléfono
        solicitud.cedula,
        solicitud.especialidad,
        solicitud.cv_url,
        '', // clinica en blanco
        ''  // direccion_clinica en blanco
      ]
    );


    // Cambiar estado de la solicitud
    await db.query('UPDATE solicitudes_medicos SET status = ?, fecha_actualizacion = ? WHERE id = ?', ['aceptado', fechaActual, id]);

    // Enviar correo
    await transporter.sendMail({
      from: `"FancyPlus" <${process.env.EMAIL_FROM}>`,
      to: solicitud.correo,
      subject: 'Solicitud aceptada - FancyPlus',
      html: `<p>Hola ${solicitud.nombre},</p>
            <p>¡Tu solicitud ha sido aceptada!</p>
            <p>Tu usuario es: <strong>${solicitud.correo}</strong><br>
            Tu contraseña temporal es: <strong>${passwordGenerada}</strong></p>
            <p>Puedes cambiar tu contraseña en tu perfil.</p>`
    });

    res.json({ message: 'Solicitud aceptada y usuario creado.' });

  } catch (error) {
    console.error('Error al aceptar solicitud:', error);
    res.status(500).json({ error: 'Error interno' });
  }
};

//RECHAZAR SOLICITUD MEDICO
const rechazarSolicitud = async (req, res) => {
  const { id } = req.params;
  const fechaActual = new Date();

  try {
    const [[solicitud]] = await db.query('SELECT * FROM solicitudes_medicos WHERE id = ?', [id]);

    if (!solicitud) return res.status(404).json({ error: 'Solicitud no encontrada' });

    await db.query('UPDATE solicitudes_medicos SET status = ?, fecha_actualizacion = ? WHERE id = ?', ['rechazado',fechaActual, id]);

    await transporter.sendMail({
      from: `"FancyPlus" <${process.env.EMAIL_FROM}>`,
      to: solicitud.correo,
      subject: 'Solicitud rechazada - FancyPlus',
      html: `<p>Hola ${solicitud.nombre},</p>
            <p>Lamentamos informarte que tu solicitud ha sido rechazada.</p>
            <p>Gracias por tu interés.</p>`
    });

    res.json({ message: 'Solicitud rechazada y correo enviado.' });

  } catch (error) {
    console.error('Error al rechazar solicitud:', error);
    res.status(500).json({ error: 'Error interno' });
  }
};


//Datos para la tabla suscripciones
const getSuscripcionesUsuarios = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT 
        u.name,
        u.apellidos,
        u.email,
        s.estado,
        s.fecha_inicio,
        s.fecha_fin,
        p.monto,
        p.moneda
      FROM userfp u
      JOIN suscripcionesfp s ON u.iduser = s.iduser
      JOIN pagos_suscripcionesfp p ON p.iduser = u.iduser AND p.id_suscripcion = s.id_suscripcion
      WHERE u.account_type = 'premium'
    `);
    res.json(rows);
  } catch (error) {
    console.error('Error al obtener suscripciones de usuarios:', error);
    res.status(500).json({ error: 'Error al obtener datos de suscripciones' });
  }
};

const getResumenSuscripciones = async (req, res) => {
  try {
    // 1. Total de usuarios premium vs no premium
    const [[{ total_premium }]] = await db.query(`
      SELECT COUNT(*) AS total_premium FROM userfp WHERE account_type = 'premium' AND rol = 'user'
    `);
    const [[{ total_no_premium }]] = await db.query(`
      SELECT COUNT(*) AS total_no_premium FROM userfp WHERE account_type = 'free' AND rol = 'user'
    `);

    // 2. Ingresos totales y del último mes
    const [[{ ingresos_totales }]] = await db.query(`
      SELECT SUM(monto) AS ingresos_totales FROM pagos_suscripcionesfp
    `);

    const [[{ ingresos_mes_actual }]] = await db.query(`
      SELECT SUM(monto) AS ingresos_mes_actual
      FROM pagos_suscripcionesfp
      WHERE MONTH(fecha_pago) = MONTH(CURRENT_DATE())
        AND YEAR(fecha_pago) = YEAR(CURRENT_DATE())
    `);

    // 3. Conteo mensual de suscripciones para gráfica de barras (últimos 6 meses)
    const [suscripciones_mensuales] = await db.query(`
      SELECT 
        DATE_FORMAT(fecha_inicio, '%Y-%m') AS mes,
        COUNT(*) AS total
      FROM suscripcionesfp
      GROUP BY mes
      ORDER BY mes DESC
      LIMIT 6
    `);

    res.json({
      usuarios: {
        premium: total_premium,
        free: total_no_premium
      },
      ingresos: {
        total: Number(ingresos_totales) || 0,
        mes_actual: Number(ingresos_mes_actual) || 0
      },
      suscripcionesPorMes: suscripciones_mensuales.reverse()
    });

  } catch (error) {
    console.error('Error al obtener resumen de suscripciones:', error);
    res.status(500).json({ error: 'Error al obtener datos del resumen de suscripciones' });
  }
};

const getSignosVitalesGlobal = async (req, res) => {
    try {
      const mongoDb = getDb();
      const signos = await mongoDb
        .collection('signos_vitales')
        .find({})
        .sort({ timestamp: -1 })
        .limit(40)
        .toArray();

      if (!signos || signos.length === 0) {
        return res.status(404).json({ message: 'No se encontraron datos de signos vitales.' });
      }

      res.json(signos);
    } catch (error) {
      console.error('Error en getSignosVitalesGlobal:', error);
      res.status(500).json({ message: 'Error al obtener signos vitales globales.' });
    }
  };

  const getDoctoresMonitoreo = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT 
        u.iduser,
        u.name,
        u.apellidos,
        p.edad,
        p.telefono,
        p.especialidad,
        p.cedula,
        COUNT(DISTINCT mf.iduser) AS pacientes_asignados,
        COUNT(cm.id_cita) AS citas_agendadas
      FROM userfp u
      JOIN perfil_medico p ON u.iduser = p.iduserFP
      LEFT JOIN medico_forUser mf ON mf.idmedico = p.idmedico
      LEFT JOIN citas_medicas cm ON cm.idmedico = p.idmedico
      WHERE u.rol = 'doctor'
      GROUP BY u.iduser, u.name, u.apellidos, p.edad, p.telefono, p.especialidad, p.cedula
      ORDER BY pacientes_asignados DESC, citas_agendadas DESC
    `);
    res.json(rows);
  } catch (error) {
    console.error('Error al obtener doctores:', error);
    res.status(500).json({ error: 'Error al obtener datos de doctores' });
  }
};









module.exports = {
  solicitudMedico,
  getSolicitudes,
  aceptarSolicitud,
  rechazarSolicitud,
  getSuscripcionesUsuarios,
  getResumenSuscripciones,
  getSignosVitalesGlobal,
  getDoctoresMonitoreo
};
