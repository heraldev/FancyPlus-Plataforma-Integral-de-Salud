// controllers/userController.js

const db = require('../models/db');
const argon2 = require('argon2');
const jwt = require('jsonwebtoken');
//const { client } = require('../models/mongoClient'); // Cliente MongoDB
const { getDb } = require('../models/mongoClient'); 
const nodemailer = require('nodemailer');
const crypto = require('crypto');
const dotenv = require('dotenv');
const { utcToZonedTime, format } = require('date-fns-tz');
const { OAuth2Client } = require('google-auth-library');
const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
const twilio = require('twilio');
const twilioClient = twilio(process.env.TWILIO_SID, process.env.TWILIO_TOKEN);
const axios = require('axios');
const fetch = require("node-fetch");
const FormData = require("form-data");
const fs = require("fs");

// REGISTRO DE USUARIO (WEB)
const registerUser = async (req, res) => {
  try {
        const { nombre, apellidos, correo, password, rol = 'user' } = req.body;

        if (!nombre || !apellidos || !correo || !password) {
          return res.status(400).json({ message: 'Todos los campos son obligatorios' });
        }

        // Verificar si el correo ya está registrado
        const [existing] = await db.query('SELECT * FROM userfp WHERE email = ?', [correo]);
        if (existing.length > 0) {
          return res.status(400).json({ message: 'El correo ya está registrado' });
        }

        const hashedPassword = await argon2.hash(password);

        // Insertar usuario en MySQL
        const [result] = await db.query(
          `INSERT INTO userfp (name, apellidos, email, password, rol, token_sesion, confirmacion_email)
          VALUES (?, ?, ?, ?, "user", NULL, 0)`,
          [nombre, apellidos, correo, hashedPassword]
        );

        const iduser = result.insertId;

        // Insertar en datosPersonalesfp con datos vacíos inicialmente
        await db.query(
          `INSERT INTO datosPersonalesfp (iduserFP, edad, cp, municipio, estado, pais)
          VALUES (?, NULL, NULL, NULL, NULL, NULL)`,
          [iduser]
        );

        //await db.query('INSERT INTO token_sesion (iduser, token) VALUES (?, NULL)', [iduser]);

        // Generar token de verificación de email
        const emailToken = crypto.randomBytes(32).toString('hex');

        // Guardar token en la base de datos
        await db.query('UPDATE userfp SET token_verificacion = ? WHERE iduser = ?', [emailToken, iduser]);

        // Enviar correo con enlace de verificación
        const verificationUrl = `https://www.fancyplus.digital/api/users/verify-email?token=${emailToken}`;
        const transporter = nodemailer.createTransport({
          service: 'gmail',
          auth: {
            user: process.env.EMAIL_FROM,
            pass: process.env.EMAIL_PASSWORD,
          },
        });

        await transporter.sendMail({
          from: `"FancyPlus" <${process.env.EMAIL_FROM}>`,
          to: correo,
          subject: 'Verifica tu cuenta',
          html: `<p>Hola ${nombre},</p>
                <p>Gracias por registrarte. Por favor verifica tu correo haciendo clic en el siguiente enlace:</p>
                <a href="${verificationUrl}">${verificationUrl}</a>`,
        });

            return res.status(201).json({ message: 'Usuario registrado correctamente', iduser});

      } catch (error) {
        console.error('Error al registrar usuario:', error);
        return res.status(500).json({ message: 'Error interno del servidor' });
      }
};

const verifyEmail = async (req, res) => {
  const { token } = req.query;

  if (!token) {
    return res.status(400).send('<h2>Token no válido</h2>');
  }

  const [user] = await db.query('SELECT * FROM userfp WHERE token_verificacion = ?', [token]);

  if (user.length === 0) {
    return res.status(400).send('<h2>Token inválido o expirado</h2>');
  }

  const id = user[0].iduser;

  await db.query('UPDATE userfp SET confirmacion_email = 1, token_verificacion = NULL WHERE iduser = ?', [id]);

  return res.send(`
    <div style="font-family: Arial, sans-serif; text-align: center; padding: 40px;">
      <h2 style="color: #2e6da4;">✅ Correo verificado con éxito</h2>
      <p>Ya puedes iniciar sesión en tu cuenta.</p>
      <a href="https://www.fancyplus.digital/login" 
         style="display: inline-block; margin-top: 20px; padding: 12px 24px; background-color: #007bff; color: white; text-decoration: none; border-radius: 4px;">
         Iniciar Sesión
      </a>
    </div>
  `);
};


// LOGIN DE USUARIO (WEB)
const loginUser = async (req, res) => {
  try {
    const { correo, password } = req.body;
    if (!correo || !password) {
      return res.status(400).json({ message: 'Correo y contraseña son obligatorios' });
    }

    const [rows] = await db.query('SELECT * FROM userfp WHERE email = ?', [correo]);
    if (rows.length === 0) {
      return res.status(401).json({ message: 'Credenciales inválidas' });
    }

    const user = rows[0];

    //  Agrega esta verificación justo después de obtener el usuario:
  if (user.confirmacion_email === 0) {
    return res.status(403).json({ message: 'Debes verificar tu correo electrónico antes de iniciar sesión' });
  }

    const validPassword = await argon2.verify(user.password, password);
    if (!validPassword) {
      return res.status(401).json({ message: 'Credenciales inválidas' });
    }

    // Generar access token
    const token = jwt.sign(
      { id: user.iduser, correo: user.email, rol: user.rol },
      process.env.JWT_SECRET || 'access_secret',
      { expiresIn: '15m' }
    );

      // Generar refresh token
      const refreshToken = jwt.sign(
        { id: user.iduser, correo: user.email, rol: user.rol },
        process.env.JWT_REFRESH_SECRET || 'refresh_secret',
        { expiresIn: '7d' }
      );

      // Guardar cookie refresh token (web)
      res.cookie('refreshToken', refreshToken, {
        httpOnly: true,
        secure: true,
        sameSite: 'Lax',
        path: '/',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      // Preparar datos usuario incluyendo codigo_mongo
      const userData = {
        id: user.iduser,
        nombre: user.name,
        apellidos: user.apellidos,
        correo: user.email,
        rol: user.rol,
        codigo_mongo: user.codigo_mongo || null,
        account_type: user.account_type,
      };

      return res.json({ token, user: userData });

    } catch (error) {
      console.error('Error al hacer login:', error);
      return res.status(500).json({ message: 'Error interno del servidor' });
    }
  };

  //Login with google
  const googleLogin = async (req, res) => {
    const { token } = req.body;

    try {
      const ticket = await client.verifyIdToken({
        idToken: token,
        audience: process.env.GOOGLE_CLIENT_ID,
      });

      const payload = ticket.getPayload();
      const { email, given_name, family_name } = payload;

      const [rows] = await db.query('SELECT * FROM userfp WHERE email = ?', [email]);

      let user = rows[0];
      if (!user) {
        // Usuario nuevo: insertarlo
        const [result] = await db.query(
          `INSERT INTO userfp (name, apellidos, email, password, rol, confirmacion_email)
          VALUES (?, ?, ?, NULL, "user", 1)`,
          [given_name, family_name, email]
        );
        await db.query(
          `INSERT INTO datosPersonalesfp (iduserFP) VALUES (?)`,
          [result.insertId]
        );
        user = { iduser: result.insertId, name: given_name, apellidos: family_name, email, rol: 'user' };
      }

      // Generar tokens
      const accessToken = jwt.sign(
        { id: user.iduser, correo: user.email, rol: user.rol },
        process.env.JWT_SECRET || 'access_secret',
        { expiresIn: '15m' }
      );
      const refreshToken = jwt.sign(
        { id: user.iduser, correo: user.email, rol: user.rol },
        process.env.JWT_REFRESH_SECRET || 'refresh_secret',
        { expiresIn: '7d' }
      );

      res.cookie('refreshToken', refreshToken, {
        httpOnly: true,
        secure: true,
        sameSite: 'Lax',
        path: '/',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      const userData = {
        id: user.iduser,
        nombre: user.name,
        apellidos: user.apellidos,
        correo: user.email,
        rol: user.rol,
        account_type: user.account_type,
      };

      res.json({ token: accessToken, user: userData });

    } catch (error) {
      console.error('Error en Google Login:', error);
      res.status(401).json({ message: 'Token inválido o error de autenticación' });
    }
  };

  // REFRESCAR ACCESS TOKEN (WEB)
  const refreshAccessToken = async (req, res) => {
    const refresh = req.cookies.refreshToken;
    if (!refresh) return res.sendStatus(401);

    try {
      const decoded = jwt.verify(refresh, process.env.JWT_REFRESH_SECRET || 'refresh_secret');

      const newAccessToken = jwt.sign(
        {
          id: decoded.id,
          correo: decoded.correo,
          rol: decoded.rol,
        },
        process.env.JWT_SECRET || 'access_secret',
        { expiresIn: '15m' }
      );

      const [rows] = await db.query('SELECT * FROM userfp WHERE iduser = ?', [decoded.id]);
      const user = rows[0];

      const userData = {
        id: user.iduser,
        nombre: user.name,
        apellidos: user.apellidos,
        correo: user.email,
        rol: user.rol,
        codigo_mongo: user.codigo_mongo || null,
        account_type: user.account_type,
      };

      return res.json({ accessToken: newAccessToken, user: userData });
    } catch (err) {
      console.error('Refresh token inválido:', err);
      return res.sendStatus(403);
    }
  };

  // LOGOUT (WEB)
  const logoutUser = (req, res) => {
    res.clearCookie('refreshToken', {
      httpOnly: true,
      secure: false,
      sameSite: 'Strict',
    });
    return res.json({ message: 'Sesión cerrada correctamente' });
  };

  //UPDATE CORREO
  const updateEmail = async (req, res) => {
    try {
      const { userId, newEmail } = req.body;
      if (!userId || !newEmail) {
        return res.status(400).json({ message: 'Datos incompletos' });
      }

      // Verificar si el email ya existe
      const [existing] = await db.query('SELECT * FROM userfp WHERE email = ?', [newEmail]);
      if (existing.length > 0) {
        return res.status(400).json({ message: 'El correo ya está registrado' });
      }

      // Generar token de verificación
      const emailToken = crypto.randomBytes(32).toString('hex');

      // Actualizar token_verificacion y email temporal (puedes usar campo email_temporal, si no existe actualiza email directamente)
      await db.query(
        'UPDATE userfp SET email = ?, confirmacion_email = 0, token_verificacion = ? WHERE iduser = ?',
        [newEmail, emailToken, userId]
      );

      // Enviar correo de verificación
      const verificationUrl = `https://www.fancyplus.digital/api/users/verify-email?token=${emailToken}`;
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: process.env.EMAIL_FROM,
          pass: process.env.EMAIL_PASSWORD,
        },
      });

      const user = existing[0]; // Para usar el nombre si lo tienes, o pide nombre en body

      await transporter.sendMail({
        from: `"FancyPlus" <${process.env.EMAIL_FROM}>`,
        to: newEmail,
        subject: 'Verifica tu nuevo correo',
        html: `<p>Hola,</p>
              <p>Has solicitado cambiar tu correo. Por favor verifica tu nuevo correo haciendo clic en el siguiente enlace:</p>
              <a href="${verificationUrl}">${verificationUrl}</a>`,
      });

      return res.json({ message: 'Correo actualizado. Verifica tu nuevo correo para activar la cuenta.' });
    } catch (error) {
      console.error('Error al actualizar correo:', error);
      return res.status(500).json({ message: 'Error interno del servidor' });
    }
  };

  //UPDATE PASSWORD
  const updatePassword = async (req, res) => {
    try {
      const { userId, currentPassword, newPassword, confirmPassword } = req.body;

      if (!userId || !currentPassword || !newPassword || !confirmPassword) {
        return res.status(400).json({ message: 'Datos incompletos' });
      }

      if (newPassword !== confirmPassword) {
        return res.status(400).json({ message: 'Las nuevas contraseñas no coinciden' });
      }

      // Buscar usuario
      const [rows] = await db.query('SELECT * FROM userfp WHERE iduser = ?', [userId]);
      if (rows.length === 0) {
        return res.status(404).json({ message: 'Usuario no encontrado' });
      }

      const user = rows[0];

      // Verificar contraseña actual
      const validPassword = await argon2.verify(user.password, currentPassword);
      if (!validPassword) {
        return res.status(401).json({ message: 'Contraseña actual incorrecta' });
      }

      // Hashear nueva contraseña
      const hashedPassword = await argon2.hash(newPassword);

      // Actualizar en DB
      await db.query('UPDATE userfp SET password = ? WHERE iduser = ?', [hashedPassword, userId]);

      // Enviar correo confirmando cambio
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: process.env.EMAIL_FROM,
          pass: process.env.EMAIL_PASSWORD,
        },
      });

      await transporter.sendMail({
        from: `"FancyPlus" <${process.env.EMAIL_FROM}>`,
        to: user.email,
        subject: 'Confirmación de cambio de contraseña',
        html: `<p>Hola ${user.name},</p>
              <p>Tu contraseña ha sido actualizada exitosamente. Si no fuiste tú, por favor contacta al soporte inmediatamente.</p>`,
      });

      return res.json({ message: 'Contraseña actualizada correctamente' });

    } catch (error) {
      console.error('Error al actualizar contraseña:', error);
      return res.status(500).json({ message: 'Error interno del servidor' });
    }
  };


  //Funcion para buscar correo y enviar enlance para recuperar contrasena
  const SolicitudforgotPassword = async (req, res) => {
    const { email } = req.body;

    try {
      const [user] = await db.query('SELECT email FROM userfp WHERE email = ?', [email]);

      if (user.length === 0) {
        return res.status(404).json({ message: 'Correo no encontrado en el sistema' });
      }

      const token = crypto.randomBytes(32).toString('hex');
      await db.query('UPDATE userfp SET token_reset_password = ? WHERE email = ?', [token, email]);

      const recoveryUrl = `https://www.fancyplus.digital/recuperar-contrasena/${token}`;

      // Enviar correo
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: process.env.EMAIL_FROM,
          pass: process.env.EMAIL_PASSWORD,
        },
      });

      await transporter.sendMail({
        from: `"FancyPlus" <${process.env.EMAIL_FROM}>`,
        to: email,
        subject: 'Recuperación de Contraseña',
        html: `
          <div style="font-family: Arial, sans-serif; text-align: center;">
            <h2 style="color: #2e6da4;">🔐 Recuperación de Contraseña</h2>
            <p>Hola,</p>
            <p>Has solicitado recuperar tu contraseña. Haz clic en el siguiente enlace:</p>
            <a href="${recoveryUrl}" 
              style="display: inline-block; padding: 10px 20px; background-color: #007bff; color: white; border-radius: 4px; text-decoration: none;">
              Recuperar contraseña
            </a>
            <p>Si no fuiste tú, puedes ignorar este mensaje.</p>
          </div>
        `,
      });

      res.json({ message: 'Correo de recuperación enviado' });

    } catch (err) {
      console.error('Error en recuperación de contraseña:', err);
      res.status(500).json({ message: 'Error del servidor' });
    }
  };

  //FUNCION PARA RESETEAR EL PASSWORD CUANDO VIENE DE CONTRASENA OLVIDADA
  const resetPassword = async (req, res) => {
    const { token, newPassword } = req.body;

    if (!token || !newPassword) {
      return res.status(400).json({ message: 'Datos incompletos' });
    }

    try {
      //Buscar el usuario con ese token
      const [user] = await db.query('SELECT * FROM userfp WHERE token_reset_password = ?', [token]);

      if (user.length === 0) {
        return res.status(400).json({ message: 'Token inválido o expirado' });
      }

      const userId = user[0].iduser;

      //Encriptar la nueva contraseña 
      const hashedPassword = await argon2.hash(newPassword);

      // Actualizar la contraseña y eliminar el token
      await db.query(
        'UPDATE userfp SET password = ?, token_reset_password = NULL WHERE iduser = ?',
        [hashedPassword, userId]
      );

      return res.json({ message: 'Contraseña actualizada correctamente' });
    } catch (err) {
      console.error('Error al resetear la contraseña:', err);
      return res.status(500).json({ message: 'Error del servidor' });
    }
  };




// Actulizar datos personales
const updateDatosPersonales = async (req, res) => {
  try {
    const { iduserFP, edad, telefono, cp, municipio, estado, pais, nombre, apellidos } = req.body;

    // Verificar existencia en datosPersonalesfp
    const [existing] = await db.query('SELECT * FROM datosPersonalesfp WHERE iduserFP = ?', [iduserFP]);
    if (existing.length === 0) {
      return res.status(404).json({ message: 'Datos personales no encontrados' });
    }

    // Actualizar datos personales
    await db.query(
      `UPDATE datosPersonalesfp
       SET edad = ?, telefono = ?, cp = ?, municipio = ?, estado = ?, pais = ?
       WHERE iduserFP = ?`,
      [edad,telefono, cp, municipio, estado, pais, iduserFP]
    );

    // Actualizar nombre y apellidos del usuario
    await db.query(
      `UPDATE userfp
       SET name = ?, apellidos = ?
       WHERE iduser = ?`,
      [nombre, apellidos, iduserFP]
    );

    res.json({ message: 'Datos personales y de usuario actualizados correctamente' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Error actualizando datos personales' });
  }
};


// GET datos personales por iduserFP
const getDatosPersonales = async (req, res) => {
  const { id } = req.params;

  try {
    const [result] = await db.query('SELECT * FROM datosPersonalesfp WHERE iduserFP = ?', [id]);
    if (result.length === 0) return res.status(404).json({ message: 'No encontrado' });

    res.json(result[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Error del servidor' });
  }
};

//Suscripcion con paypal
const confirmarPagoPayPal = async (req, res) => {
  const { iduser, transactionId, monto, moneda } = req.body;

  const now = new Date();
  const fechaInicio = now.toISOString().slice(0, 19).replace('T', ' ');
  const fechaFin = new Date(now.setMonth(now.getMonth() + 1)).toISOString().slice(0, 19).replace('T', ' ');

  try {
    // 1. Crear suscripción
    const [result] = await db.query(`
      INSERT INTO suscripcionesfp (iduser, subscription_period, estado, fecha_inicio, fecha_fin, metodo_pago)
      VALUES (?, '1 mes', 'activa', ?, ?, 'paypal')`, [iduser, fechaInicio, fechaFin]);

    const id_suscripcion = result.insertId;

    // 2. Registrar el pago
    await db.query(`
      INSERT INTO pagos_suscripcionesfp (iduser, id_suscripcion, id_transaccion_paypal, fecha_pago, monto, moneda, estado)
      VALUES (?, ?, ?, NOW(), ?, ?, 'completado')`, [iduser, id_suscripcion, transactionId, monto, moneda]);

    // 3. Actualizar tipo de cuenta
    //await db.query(`UPDATE userfp SET account_type = 'premium' WHERE iduser = ?`, [iduser]);

    res.status(200).json({ message: 'Suscripción registrada con éxito' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Error procesando el pago' });
  }
};

//pago simulado con procedimiento
const simularPago = async (req, res) => {
  const { iduser } = req.body;

  const fakeTransactionId = 'SIMULADO-' + Date.now();
  const monto = 80.00;
  const moneda = 'MXN';

  try {
    await db.query('CALL RegistrarPago(?, ?, ?, ?)', [
      iduser,
      fakeTransactionId,
      monto,
      moneda
    ]);

    res.status(200).json({ message: 'Pago simulado exitosamente' });
  } catch (error) {
    console.error("Error en pago simulado:", error);
    res.status(500).json({ message: 'Error al simular el pago' });
  }
};



//vista (mysql) ssucripciones de usuarios
const getPagosPorUsuario = async (req, res) => {
  const { iduser } = req.params;

  try {
    const [rows] = await db.query(`
      SELECT * FROM pagos_usuario
      WHERE iduser = ?
      ORDER BY fecha_pago DESC
    `, [iduser]);

    res.json(rows);
  } catch (err) {
    console.error('Error al obtener pagos desde la vista:', err);
    res.status(500).json({ message: 'Error al obtener los pagos del usuario' });
  }
};




//Agregar Dispositivos(playera)

const registerDevice = async (req, res) => {
  try {
    const { iduserFP, deviceId, descripcion } = req.body;

    if (!iduserFP || !deviceId || !descripcion) {
      return res.status(400).json({ message: 'Faltan campos requeridos' });
    }

    await db.query(
      'INSERT INTO dispositivosUsers (iduser, idEsp, descripcion) VALUES (?, ?, ?)',
      [iduserFP, deviceId, descripcion]
    );

    res.status(201).json({ message: 'Dispositivo registrado correctamente' });
  } catch (error) {
    console.error('Error al registrar dispositivo:', error);
    res.status(500).json({ message: 'Error al registrar el dispositivo' });
  }
};

//OBTENER DISPOSITIVOS
const getDevicesByUser = async (req, res) => {
  const { iduser } = req.params;

  try {
    const [devices] = await db.query(
      'SELECT idEsp AS deviceId, descripcion FROM dispositivosUsers WHERE iduser = ?',
      [iduser]
    );

    res.json(devices);
  } catch (error) {
    console.error('Error obteniendo dispositivos:', error);
    res.status(500).json({ message: 'Error obteniendo dispositivos' });
  }
};


//funcion para obtener medicos y poder seleccionarlos
const getMedicosForUser = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT 
        pm.idmedico,
        u.iduser,
        u.name,
        u.apellidos,
        u.email,
        pm.telefono,
        pm.cedula,
        pm.especialidad,
        pm.clinica,
        pm.direccion_clinica
      FROM userfp u
      JOIN perfil_medico pm ON u.iduser = pm.iduserFP
      WHERE u.rol = 'doctor'
    `);

    return res.json(rows);
  } catch (error) {
    console.error('Error al obtener médicos:', error);
    return res.status(500).json({ message: 'Error del servidor.' });
  }
};


//Para cuando el usuario seleccione a su medico
const elegirMedico = async (req, res) => {
  const { iduser, idmedico } = req.body;

  try {
    // Verifica que el usuario tenga suscripción activa
    const [rows] = await db.query(`
      SELECT * FROM pagos_usuario 
      WHERE iduser = ? AND account_type = 'premium' AND NOW() BETWEEN fecha_inicio AND fecha_fin
    `, [iduser]);

    if (rows.length === 0) {
      return res.status(403).json({ message: 'No tienes una suscripción activa o premium.' });
    }

    // Inserta o reemplaza al médico elegido
    await db.query(`
      INSERT INTO medico_forUser (iduser, idmedico) 
      VALUES (?, ?)
      ON DUPLICATE KEY UPDATE idmedico = VALUES(idmedico), fecha_asignacion = CURRENT_TIMESTAMP
    `, [iduser, idmedico]);

    return res.json({ message: 'Médico asignado exitosamente.' });
  } catch (error) {
    console.error('Error al asignar médico:', error);
    return res.status(500).json({ message: 'Error del servidor.' });
  }
};

//funcion para cargar el medico seleccionado
const getMedicoSeleccionado = async (req, res) => {
  const { iduser } = req.params;
  console.log("Buscando médico para usuario:", iduser); // 👈 Agrega esto

  try {
    const [rows] = await db.query(`
      SELECT 
        pm.idmedico,
        u.iduser,
        u.name,
        u.apellidos,
        u.email,
        pm.telefono,
        pm.cedula,
        pm.especialidad,
        pm.clinica,
        pm.direccion_clinica
      FROM medico_forUser mu
      JOIN perfil_medico pm ON mu.idmedico = pm.idmedico
      JOIN userfp u ON pm.iduserFP = u.iduser
      WHERE mu.iduser = ?
    `, [iduser]);

    console.log("Resultado:", rows); // 👈

    if (rows.length === 0) {
      return res.json({ message: 'Sin médico asignado.', medico: null });
    }

    return res.json({ medico: rows[0] });
  } catch (error) {
    console.error('Error al obtener médico asignado:', error); // 👈 Esto debe mostrar el error real
    return res.status(500).json({ message: 'Error del servidor.' });
  }
};




//FUNCION QUE RECIBE DATOS DEL IOT PARA INSERTARLOS EN MONGO
const insertSignosVitales = async (req, res) => {
  try {
    const {
      idEsp,
      ritmo_cardiaco,
      temp_corporal,
      spo2,
      postura,
      estado_led,
      alertas,
      timestamp, // opcional; si llega se usa, si no, se genera
    } = req.body;

    if (!idEsp) {
      return res.status(400).json({ message: 'idEsp es requerido' });
    }

    const doc = {
      idEsp: String(idEsp),
      timestamp: timestamp ? new Date(timestamp) : new Date(),
      // Solo agrega si vienen definidos (para no guardar NaN/undefined)
      ...(typeof ritmo_cardiaco === 'number' ? { ritmo_cardiaco } : {}),
      ...(typeof temp_corporal === 'number' ? { temp_corporal } : {}),
      ...(typeof spo2 === 'number' ? { spo2 } : {}),
      ...(typeof postura === 'string' ? { postura } : {}),
      ...(typeof estado_led === 'string' ? { estado_led } : {}),
      alertas: Array.isArray(alertas) ? alertas : [],
    };

    const mongoDb = getDb();
    const result = await mongoDb.collection('signos_vitales').insertOne(doc);

    // Devuelve el documento insertado (con _id autogenerado por Mongo)
    res.status(201).json({
      _id: result.insertedId,
      ...doc,
    });
  } catch (err) {
    console.error('Error insertSignosVitales:', err);
    res.status(500).json({ message: 'Error al insertar signos vitales' });
  }
};


// GET signos vitales por iduser - obtiene idEsp de MySQL y luego datos de Mongo
const getSignosVitalesPorUsuario = async (req, res) => {
  const { iduser } = req.params;

  try {
    // Paso 1: obtener idEsp desde MySQL
    const [rows] = await db.query(
      'SELECT idEsp FROM dispositivosUsers WHERE iduser = ?',
      [iduser]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'No se encontró un dispositivo para este usuario' });
    }

    const idEsp = rows[0].idEsp;

    // Paso 2: buscar en Mongo
    const mongoDb = getDb();
    const signos = await mongoDb.collection('signos_vitales')
      .find({ idEsp })
      .sort({ timestamp: -1 })
      .limit(30)
      .toArray();

    if (!signos || signos.length === 0) {
      return res.status(404).json({ message: 'No se encontraron datos' });
    }

    res.json(signos);
  } catch (err) {
    console.error('Error en getSignosVitalesPorUsuario:', err.message);
    res.status(500).json({ message: 'Error al obtener signos vitales del usuario' });
  }
};



//vistas de citas programadas web
const getCitasPorUsuario = async (req, res) => {
  const { iduser } = req.params;

  try {
    const [rows] = await db.query(
      `SELECT * FROM citas_medicas WHERE iduser = ? ORDER BY fecha DESC, hora ASC`,
      [iduser]
    );
    res.json(rows);
  } catch (err) {
    console.error('Error al obtener citas médicas:', err);
    res.status(500).json({ message: 'Error al obtener las citas médicas' });
  }
};

// LOGIN DE USUARIO (APP MÓVIL)
const loginUserMovil = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Correo y contraseña son obligatorios' });
    }

    const [rows] = await db.query('SELECT * FROM userfp WHERE email = ?', [email]);
    if (rows.length === 0) {
      return res.status(401).json({ message: 'Credenciales inválidas' });
    }

    const user = rows[0];

    // Verificar si ya tiene sesión activa
    const [existingToken] = await db.query('SELECT * FROM token_sesion WHERE iduser = ?', [user.iduser]);
    if (existingToken.length > 0) {
      return res.status(403).json({ message: 'Ya hay una sesión activa en otro dispositivo' });
    }

    const validPassword = await argon2.verify(user.password, password);
    if (!validPassword) {
      return res.status(401).json({ message: 'Credenciales inválidas' });
    }

    // Crear token de acceso
    const token = jwt.sign(
      { id: user.iduser, email: user.email, rol: user.rol },
      process.env.JWT_SECRET || 'access_secret',
      { expiresIn: '15m' }
    );

    // Refresh token (opcional para móvil)
    const refreshToken = jwt.sign(
      { id: user.iduser, email: user.email, rol: user.rol },
      process.env.JWT_REFRESH_SECRET || 'refresh_secret',
      { expiresIn: '7d' }
    );

    // Preparar datos usuario incluyendo codigo_mongo
    const userData = {
      id: user.iduser,
      nombre: user.name,
      apellidos: user.apellidos,
      email: user.email,
      rol: user.rol,
      account_type: user.account_type, // 🔹 Aquí agregamos el tipo de cuenta
      codigo_mongo: user.codigo_mongo || null,
    };

    // Guardar token en tabla de sesión (eliminar previos primero)
    await db.query('DELETE FROM token_sesion WHERE iduser = ?', [user.iduser]);
    await db.query('INSERT INTO token_sesion (iduser, token) VALUES (?, ?)', [user.iduser, token]);

    return res.json({ token, refreshToken, user: userData });

  } catch (error) {
    console.error('Error al hacer login (móvil):', error);
    return res.status(500).json({ message: 'Error interno del servidor' });
  }
};

// LOGIN CON GOOGLE (APP MÓVIL)
const googleLoginMovil = async (req, res) => {
  const { token } = req.body;

  try {
    const ticket = await client.verifyIdToken({
      idToken: token,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    const { email, given_name, family_name } = payload;

    const [rows] = await db.query('SELECT * FROM userfp WHERE email = ?', [email]);
    let user = rows[0];

    if (!user) {
      // Usuario nuevo: insertarlo
      const [result] = await db.query(
        `INSERT INTO userfp (name, apellidos, email, password, rol, confirmacion_email)
         VALUES (?, ?, ?, NULL, "user", 1)`,
        [given_name, family_name, email]
      );

      await db.query(
        `INSERT INTO datosPersonalesfp (iduserFP) VALUES (?)`,
        [result.insertId]
      );

      user = { iduser: result.insertId, name: given_name, apellidos: family_name, email, rol: 'user' };
    }

    // Verificar si ya tiene sesión activa
    const [existingToken] = await db.query('SELECT * FROM token_sesion WHERE iduser = ?', [user.iduser]);
    if (existingToken.length > 0) {
      return res.status(403).json({ message: 'Ya hay una sesión activa en otro dispositivo' });
    }

    // Crear tokens
    const accessToken = jwt.sign(
      { id: user.iduser, correo: user.email, rol: user.rol },
      process.env.JWT_SECRET || 'access_secret',
      { expiresIn: '15m' }
    );

    const refreshToken = jwt.sign(
      { id: user.iduser, correo: user.email, rol: user.rol },
      process.env.JWT_REFRESH_SECRET || 'refresh_secret',
      { expiresIn: '7d' }
    );

    const userData = {
      id: user.iduser,
      nombre: user.name,
      apellidos: user.apellidos,
      correo: user.email,
      rol: user.rol,
      account_type: user.account_type || null,
    };

    // Guardar token en tabla de sesión (eliminar previos primero)
    await db.query('DELETE FROM token_sesion WHERE iduser = ?', [user.iduser]);
    await db.query('INSERT INTO token_sesion (iduser, token) VALUES (?, ?)', [user.iduser, accessToken]);

    return res.json({ token: accessToken, refreshToken, user: userData });

  } catch (error) {
    console.error('Error en Google Login (Móvil):', error);
    return res.status(401).json({ message: 'Token inválido o error de autenticación' });
  }
};


// LOGOUT (MÓVIL)
const logoutUserMovil = async (req, res) => {
  try {
    const { id } = req.body;
    if (!id) {
      return res.status(400).json({ message: 'ID de usuario requerido' });
    }

    await db.query('DELETE FROM token_sesion WHERE iduser = ?', [id]);

    return res.json({ message: 'Sesión cerrada correctamente' });
  } catch (error) {
    console.error('Error al cerrar sesión:', error);
    return res.status(500).json({ message: 'Error interno del servidor' });
  }
};

// GUARDAR CITA MÉDICA (WEB o MÓVIL)
// const guardarCitaMedica = async (req, res) => {
//   const {
//     especialidad,
//     medico,
//     fecha,
//     hora,
//     tipo,
//     correo,
//     telefono,
//     sintomas,
//     idmedico
//   } = req.body;

//   if (
//     !especialidad || !medico || !fecha || !hora ||
//     !tipo || !correo || !telefono || !sintomas || !idmedico
//   ) {
//     return res.status(400).json({ message: 'Todos los campos son obligatorios' });
//   }

//   try {
//     console.log('🟢 USUARIO AUTENTICADO:', req.user);

//     const iduser = req.user?.iduser || req.user?.id;
//     if (!iduser) {
//       return res.status(401).json({ message: 'Token inválido o no enviado' });
//     }

//     const sql = `
//       INSERT INTO citas_medicas (
//         iduser, idmedico, fecha, hora, estado, especialidad, medico, tipo, correo, telefono, sintomas
//       ) VALUES (?, ?, ?, ?, 'pendiente', ?, ?, ?, ?, ?, ?)`;

//     await db.query(sql, [
//       iduser,
//       idmedico,
//       fecha,
//       hora,
//       especialidad,
//       medico,
//       tipo,
//       correo,
//       telefono,
//       sintomas
//     ]);

//     return res.status(201).json({ message: 'Cita médica guardada con éxito' });
//   } catch (error) {
//     console.error('❌ Error al guardar cita médica:', error);
//     return res.status(500).json({
//       message: 'Error al guardar cita médica',
//       error: error.message,
//       code: error.code || null
//     });
//   }
// };
const guardarCitaMedica = async (req, res) => {
  const {
    especialidad,
    medico,
    fecha,
    hora,
    tipo,
    telefono,
    sintomas,
    idmedico
  } = req.body;

  if (
    !especialidad || !medico || !fecha || !hora ||
    !tipo || !telefono || !sintomas || !idmedico
  ) {
    return res.status(400).json({ message: 'Todos los campos son obligatorios' });
  }

  try {
    console.log('🟢 USUARIO AUTENTICADO:', req.user);

    const iduser = req.user?.iduser || req.user?.id;
    if (!iduser) {
      return res.status(401).json({ message: 'Token inválido o no enviado' });
    }

    // ✅ 1. Validar que la fecha no sea anterior al día actual
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const fechaCita = new Date(fecha);

    if (fechaCita < hoy) {
      return res.status(400).json({ message: 'No puedes agendar citas en fechas pasadas' });
    }

    // ✅ 2. Validar que el mismo médico no tenga otra cita en esa fecha y hora
    const [citasExistentes] = await db.query(
      `SELECT id_cita 
       FROM citas_medicas 
       WHERE fecha = ? AND hora = ? AND idmedico = ?`,
      [fecha, hora, idmedico]
    );
    if (citasExistentes.length > 0) {
      return res.status(400).json({ message: 'Este médico ya tiene una cita en esa fecha y hora' });
    }

    // ✅ Buscar el correo del usuario desde la tabla userfp
    const [userRows] = await db.query('SELECT email FROM userfp WHERE iduser = ?', [iduser]);
    if (userRows.length === 0) {
      return res.status(404).json({ message: 'Usuario no encontrado' });
    }
    const correo = userRows[0].email;

    const sql = `
      INSERT INTO citas_medicas (
        iduser, idmedico, fecha, hora, estado,
        especialidad, medico, tipo, correo, telefono, sintomas
      ) VALUES (?, ?, ?, ?, 'pendiente', ?, ?, ?, ?, ?, ?)
    `;

    await db.query(sql, [
      iduser,
      idmedico,
      fecha,
      hora,
      especialidad,
      medico,
      tipo,
      correo,
      telefono,
      sintomas
    ]);

    return res.status(201).json({ message: 'Cita médica guardada con éxito' });
  } catch (error) {
    console.error('❌ Error al guardar cita médica:', error);
    return res.status(500).json({
      message: 'Error al guardar cita médica',
      error: error.message,
      code: error.code || null
    });
  }
};

// OBTENER TODAS LAS CITAS DEL USUARIO
const obtenerCitasUsuario = async (req, res) => {
  try {
    const iduser = req.user?.id;
    if (!iduser) return res.status(401).json({ message: 'Token inválido' });

    const [rows] = await db.query(
      `SELECT id_cita, fecha, hora, medico, especialidad, correo 
       FROM citas_medicas 
       WHERE iduser = ? 
       ORDER BY fecha DESC, hora DESC`,
      [iduser]
    );

    return res.json(rows);
  } catch (error) {
    console.error('Error al obtener citas:', error);
    return res.status(500).json({ message: 'Error interno del servidor' });
  }
};

// CANCELAR (ELIMINAR) CITA
const cancelarCitaUsuario = async (req, res) => {
  const { id } = req.params; // este id será el id_cita
  const iduser = req.user?.id;

  if (!iduser) {
    return res.status(401).json({ message: 'Token inválido o no enviado' });
  }

  try {
    const [result] = await db.query(
      'DELETE FROM citas_medicas WHERE id_cita = ? AND iduser = ?',
      [id, iduser]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'No se encontró la cita o no tienes permiso para eliminarla' });
    }

    return res.json({ message: 'Cita cancelada correctamente' });
  } catch (error) {
    console.error('❌ Error al cancelar cita:', error);
    return res.status(500).json({ message: 'Error al cancelar la cita' });
  }
};

// Controlador del perfil
const getPerfil = async (req, res) => {
  const iduser = req.user.id; // ID desde el token

  try {
    const sql = `
      SELECT u.name, u.apellidos, u.email,
             d.edad, d.telefono, d.cp, d.municipio, d.estado, d.pais
      FROM userfp u
      LEFT JOIN datosPersonalesfp d ON u.iduser = d.iduserFP
      WHERE u.iduser = ?
      LIMIT 1
    `;

    const [results] = await db.query(sql, [iduser]);

    if (results.length === 0) {
      return res.status(404).json({ message: 'Usuario no encontrado' });
    }

    res.json(results[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const createPaypalPayment = async (req, res) => {
  const { iduser, monto, moneda } = req.body;

  try {
    // ✅ Validar datos
    if (!iduser || !monto || !moneda) {
      return res.status(400).json({ message: "Faltan datos requeridos" });
    }

    // ✅ PayPal solo acepta códigos ISO, ej: MXN, USD, EUR
    const currency = moneda.toUpperCase() === "MX" ? "MXN" : moneda.toUpperCase();

    // ✅ Obtener credenciales de PayPal
    const clientId = process.env.PAYPAL_CLIENT_ID;
    const clientSecret = process.env.PAYPAL_SECRET;

    if (!clientId || !clientSecret) {
      return res.status(500).json({ message: "Faltan credenciales de PayPal" });
    }

    // ✅ Obtener token de acceso PayPal
    const authResponse = await axios({
      url: "https://api-m.sandbox.paypal.com/v1/oauth2/token", // Cambia a api-m.paypal.com en producción
      method: "post",
      headers: {
        Accept: "application/json",
        "Accept-Language": "en_US",
        "Content-Type": "application/x-www-form-urlencoded"
      },
      auth: {
        username: clientId,
        password: clientSecret
      },
      data: "grant_type=client_credentials"
    });

    const accessToken = authResponse.data.access_token;

    // ✅ Crear orden de pago
    const orderResponse = await axios({
      url: "https://api-m.sandbox.paypal.com/v2/checkout/orders",
      method: "post",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`
      },
      data: {
        intent: "CAPTURE",
        purchase_units: [
          {
            reference_id: `USER-${iduser}`,
            amount: {
              currency_code: currency,
              value: monto
            }
          }
        ],
        application_context: {
          brand_name: "FancyPlus",
          landing_page: "LOGIN",
          user_action: "PAY_NOW",
          return_url: "https://www.fancyplus.digital/paypal/success",
          cancel_url: "https://www.fancyplus.digital/paypal/cancel"
        }
      }
    });

    // ✅ Buscar link de aprobación
    const approvalUrl = orderResponse.data.links.find(link => link.rel === "approve").href;

    return res.json({
      iduser,
      monto,
      moneda: currency,
      approvalUrl
    });

  } catch (error) {
    console.error('PayPal Error:', error.response ? error.response.data : error.message);
    return res.status(500).json({ message: "Error creando pago con PayPal" });
  }
};

/**
 * Confirma el pago de PayPal desde la app móvil y actualiza el estado del usuario a premium.
 * Registra la suscripción, el pago y actualiza el tipo de cuenta.
 */
const confirmarPagoPayPalMovil = async (req, res) => {
  const { iduser } = req.body;
  // Si desde el móvil no envías transactionId, monto y moneda, los definimos aquí con valores por defecto
  const transactionId = req.body.transactionId || `PAYPAL-MOVIL-${Date.now()}`;
  const monto = req.body.monto || 80.00;
  const moneda = req.body.moneda || 'MXN';

  const now = new Date();
  const fechaInicio = now.toISOString().slice(0, 19).replace('T', ' ');
  const fechaFin = new Date(now.setMonth(now.getMonth() + 1)).toISOString().slice(0, 19).replace('T', ' ');

  try {
    // 1. Crear registro de suscripción
    const [suscripcionResult] = await db.query(`
      INSERT INTO suscripcionesfp (iduser, subscription_period, estado, fecha_inicio, fecha_fin, metodo_pago)
      VALUES (?, '1 mes', 'activa', ?, ?, 'paypal')`,
      [iduser, fechaInicio, fechaFin]
    );
    const id_suscripcion = suscripcionResult.insertId;

    // 2. Registrar el pago en pagos_suscripcionesfp
    await db.query(`
      INSERT INTO pagos_suscripcionesfp (iduser, id_suscripcion, id_transaccion_paypal, fecha_pago, monto, moneda, estado)
      VALUES (?, ?, ?, NOW(), ?, ?, 'completado')`,
      [iduser, id_suscripcion, transactionId, monto, moneda]
    );

    // 3. Registrar el pago en pagos_usuario (para historial y consistencia)
    await db.query(`
      INSERT INTO pagos_usuario (iduser, account_type, subscription_period, fecha_pago, fecha_inicio, fecha_fin, metodo_pago, monto, moneda, estado)
      VALUES (?, 'premium', '1 mes', NOW(), ?, ?, 'paypal', ?, ?, 'completado')`,
      [iduser, fechaInicio, fechaFin, monto, moneda]
    );

    // 4. Actualizar el tipo de cuenta del usuario a premium
    await db.query(`
      UPDATE userfp SET account_type = 'premium' WHERE iduser = ?`,
      [iduser]
    );

    // 5. Responder con éxito
    res.status(200).json({
      success: true,
      message: 'Pago confirmado y suscripción activada correctamente',
      account_type: 'premium'
    });

  } catch (err) {
    console.error('Error al procesar pago de PayPal (móvil):', err);
    res.status(500).json({
      success: false,
      message: 'Error al procesar el pago. Por favor, inténtalo de nuevo.'
    });
  }
};

const getTelefonoByIdUser = async (req, res) => {
  const { iduser } = req.params;
  try {
    const [rows] = await db.query(`
      SELECT telefono 
      FROM datosPersonalesfp 
      WHERE iduserFP = ? AND telefono IS NOT NULL
    `, [iduser]);

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Teléfono no encontrado' });
    }

    res.json({ telefono: rows[0].telefono });
  } catch (error) {
    console.error('Error al obtener teléfono:', error);
    res.status(500).json({ error: 'Error al obtener teléfono' });
  }
};

// enviarEmergencia.js
const enviarEmergencia = async (req, res) => {
  try {
    const { iduser, lat, lng } = req.body;
    const audioFile = req.file; // lo recibe multer
    // 🔹 Datos fijos para el envío
    const TELEGRAM_TOKEN = '8142166782:AAF17LdIHtgXWUL4iCaWWEf3EmekdtbPUZA';
    const CHAT_ID = '7896787794';
    // const MENSAJE = '🚨 ¡Emergencia! Necesito ayuda.';
    let mensaje = `🚨 ¡Emergencia! Necesito ayuda.\n👤 Usuario: ${iduser}`;
    if (lat && lng) {
      mensaje += `\n📍 Ubicación: https://www.google.com/maps?q=${lat},${lng}`;
    }

// 📩 Primero enviar el mensaje de texto
    const urlText = `https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`;
    await axios.post(urlText, { chat_id: CHAT_ID, text: mensaje });

    // 📩 Si también viene un audio, lo mandamos
    if (audioFile) {
      const formData = new FormData();
      formData.append("chat_id", CHAT_ID);
      formData.append("voice", fs.createReadStream(audioFile.path));

      const urlVoice = `https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendVoice`;
      await axios.post(urlVoice, formData, {
        headers: formData.getHeaders(),
      });
    }

    console.log(`✅ Emergencia enviada a Telegram (texto + audio opcional)`);
    return res.json({ success: true, message: "Emergencia enviada con éxito" });
  } catch (error) {
    console.error("❌ Error enviando emergencia:", error.response?.data || error.message);
    return res.status(500).json({ success: false, error: "Error al enviar emergencia" });
  }
};
//     // 📩 Llamada a la API de Telegram
//     const url = `https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`;
//     await axios.post(url, {
//       chat_id: CHAT_ID,
//       text: mensaje
//     });
//  console.log(`✅ Emergencia enviada con ubicación a chat_id ${CHAT_ID}`);
//     return res.json({ success: true, message: 'Emergencia enviada con ubicación a Telegram' });

//   } catch (error) {
//     console.error('❌ Error enviando emergencia:', error.response?.data || error.message);
//     return res.status(500).json({ success: false, error: 'Error al enviar emergencia' });
//   }
// };









//     console.log(`✅ Mensaje enviado a chat_id ${CHAT_ID}`);
//     return res.json({ success: true, message: 'Mensaje de emergencia enviado por Telegram' });

//   } catch (error) {
//     console.error('❌ Error enviando emergencia:', error.response?.data || error.message);
//     return res.status(500).json({ success: false, error: 'Error al enviar mensaje de emergencia' });
//   }
// };

const getCitasByMedicoAndFecha = async (req, res) => {
  const { idmedico, fecha } = req.params;

  try {
    const [rows] = await db.query(
      "SELECT hora FROM citas_medicas WHERE idmedico = ? AND fecha = ? AND estado = 'pendiente'",
      [idmedico, fecha]
    );

    res.json(rows);
  } catch (err) {
    console.error("❌ Error en getCitasByMedicoAndFecha:", err);
    res.status(500).json({ error: "Error al obtener horarios" });
  }
};

const checkDisponibilidad = async (req, res) => {
  const { idmedico, fecha } = req.params;
  try {
    const [rows] = await db.query(
      "SELECT COUNT(*) AS total FROM citas_medicas WHERE idmedico = ? AND fecha = ? AND estado = 'pendiente'",
      [idmedico, fecha]
    );
    // Cambia el límite según tu lógica de negocio (ejemplo: 6 horarios disponibles)
    const limiteCitasPorDia = 6;
    const disponible = rows[0].total < limiteCitasPorDia; // true si hay menos de 6 citas
    res.json({ disponible });
  } catch (err) {
    console.error("❌ Error en checkDisponibilidad:", err);
    res.status(500).json({ error: "Error al verificar disponibilidad" });
  }
};




const getDisponibilidades = async (req, res) => {
  const { idmedico } = req.params;
  try {
    // Obtener todas las fechas del mes actual
    const [rows] = await db.query(`
      WITH RECURSIVE all_dates AS (
        SELECT DATE_FORMAT(CURDATE(), '%Y-%m-01') AS fecha
        UNION ALL
        SELECT DATE_ADD(fecha, INTERVAL 1 DAY)
        FROM all_dates
        WHERE fecha < LAST_DAY(CURDATE())
      )
      SELECT
        ad.fecha,
        COALESCE(COUNT(cm.id_cita), 0) AS total,
        COALESCE(COUNT(cm.id_cita), 0) < 6 AS disponible
      FROM all_dates ad
      LEFT JOIN citas_medicas cm ON ad.fecha = cm.fecha AND cm.idmedico = ? AND cm.estado = 'pendiente'
      GROUP BY ad.fecha
      ORDER BY ad.fecha;
    `, [idmedico]);

    res.json(rows);
  } catch (err) {
    console.error("❌ Error en getDisponibilidades:", err);
    res.status(500).json({ error: "Error al obtener disponibilidades" });
  }
};



module.exports = {
  registerUser,
  verifyEmail,
  loginUser,
  googleLogin,
  updateDatosPersonales,
  updateEmail,
  updatePassword,
  SolicitudforgotPassword,
  resetPassword,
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
  getSignosVitalesPorUsuario,
  loginUserMovil,
  refreshAccessToken,
  logoutUser,
  logoutUserMovil,
  googleLoginMovil,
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
};
