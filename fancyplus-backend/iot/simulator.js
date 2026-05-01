const { connectMongo } = require('../models/mongoClient');

const idEsp = '567';
const intervaloSeg = 15;
const porcMalPost = 60;
const porcFueraRng = 60;
const totalLecturas = 72;

function randomBool(percent) {
  return Math.random() * 100 < percent;
}

function getRandomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function getRandomFloat(min, max, decimals = 1) {
  return +(Math.random() * (max - min) + min).toFixed(decimals);
}

async function main() {
  const db = await connectMongo();
  console.log('Simulador IoT iniciado...');

  let contador = 0;

  const intervalId = setInterval(async () => {
    if (contador >= totalLecturas) {
      clearInterval(intervalId);
      console.log(`✅ Simulación terminada. Se registraron ${contador} lecturas.`);
      return;
    }

    const now = new Date();

    // -------- Generar valores simulados ----------
    const ritmo = randomBool(porcFueraRng) ? getRandomInt(40, 140) : getRandomInt(65, 95);
    const temperatura = randomBool(porcFueraRng) ? getRandomFloat(35.0, 40.0) : getRandomFloat(36.5, 37.2);
    const spo2 = randomBool(porcFueraRng) ? getRandomInt(85, 94) : getRandomInt(95, 100);
    const postura = randomBool(porcMalPost) ? 'buena' : 'mala';

    const alertas = [];

    // -------- Evaluar alertas ----------
    if (ritmo < 60 || ritmo > 100) {
      alertas.push({ tipo: 'ritmo_cardiaco', valor: ritmo, descripcion: 'Ritmo cardíaco fuera de rango' });
    }

    if (temperatura < 36 || temperatura > 37.5) {
      alertas.push({ tipo: 'temperatura', valor: temperatura, descripcion: 'Temperatura corporal fuera de rango' });
    }

    if (spo2 < 95) {
      alertas.push({ tipo: 'spo2', valor: spo2, descripcion: 'Saturación por debajo de lo normal' });
    }

    if (postura !== 'recta') {
      alertas.push({ tipo: 'postura', valor: postura, descripcion: 'Mala postura detectada' });
    }

    const estado_led = alertas.length > 0 ? 'rojo' : 'verde';

    // -------- Insertar en signos_vitales ----------
    const lectura = {
      idEsp,
      timestamp: now,
      ritmo_cardiaco: ritmo,
      temp_corporal: temperatura,
      spo2,
      postura,
      estado_led,
      alertas
    };

    const { insertedId } = await db.collection('signos_vitales').insertOne(lectura);

    // -------- Insertar alertas ----------
    for (const alerta of alertas) {
      await db.collection('alertas_historial').insertOne({
        idEsp,
        lectura_id: insertedId,
        tipo: alerta.tipo,
        descripcion: alerta.descripcion,
        valor: alerta.valor,
        nivel: alerta.tipo === 'spo2' ? 'alto' : 'medio',
        timestamp: now
      });

      await db.collection('notificaciones_movil').insertOne({
        idEsp,
        tipo: alerta.tipo,
        valor: alerta.valor,
        mensaje: alerta.descripcion,
        leido: false,
        timestamp: now
      });
    }

    contador++;
    console.log(`[${contador}/${totalLecturas}] Lectura simulada registrada a las ${now.toLocaleTimeString()}.`);
  }, intervaloSeg * 1000);
}

module.exports = { simularSignosVitales: main };
