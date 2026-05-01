// const express = require('express');
// const cookieParser = require('cookie-parser');
// const cors = require('cors');
// const dotenv = require('dotenv');
// const { connectMongo } = require('./models/mongoClient');
// const userRoutes = require('./routes/userRoutes');
// const medicoRoutes = require('./routes/medicoRoutes');

// dotenv.config();

// const app = express();
// app.use(express.json());
// app.use(express.urlencoded({ extended: true }));
// app.use(cookieParser());
// app.use(cors({
//   origin: ['https://www.fancyplus.digital', 'http://localhost:8081'], // ajusta según lo necesario
//   credentials: true,
// }));

// // Ejecutar conexión a MongoDB
// connectMongo()
//   .then(() => {
//     console.log('MongoDB Atlas conectado correctamente');
//   })
//   .catch((err) => {
//     console.error('Error al conectar a MongoDB:', err.message);
//     process.exit(1); // Detiene el servidor si falla la conexión
//   });

// app.use('/api/users', userRoutes);
// app.use('/api', medicoRoutes);

// const PORT = process.env.PORT || 5000;
// app.listen(PORT, () => {
//   console.log(`Servidor corriendo en puerto ${PORT}`);
// });

const dotenv = require('dotenv');
dotenv.config();  // Esto debe ir primero, para cargar las variables de entorno

const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const { connectMongo } = require('./models/mongoClient'); // conexión MongoDB
const userRoutes = require('./routes/userRoutes');         // rutas Mongo (usuarios, login)
const adminRoutes = require('./routes/adminRoutes');     // rutas admin
const medicoRoutes = require('./routes/medicoRoutes');     // rutas MySQL (médicos)
const { simularSignosVitales } = require('./iot/simulator');  //sumulacion simularSignosVitales
const iotRoutes = require("./routes/iotRoutes");
const signosRoutes = require('./routes/signosRoutes');
const testRoutes = require('./routes/testRoutes');
const path = require('path');


const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(cors({
  origin: ['https://www.fancyplus.digital', 'http://localhost:8081'], // cambia según tu frontend
  credentials: true,
}));
app.use('/uploads/cvs', express.static(path.join(__dirname, 'uploads', 'cvs')));



// Rutas (después de configurar middlewares)
app.use('/api/users', userRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/medicos', medicoRoutes);
app.use('/api', signosRoutes);
app.use('/api/test-mongo', testRoutes);
app.use("/api/iot", iotRoutes);


// Conexión a MongoDB
connectMongo()
  .then(() => {
    console.log('MongoDB Atlas conectado correctamente');
    simularSignosVitales(); //cometar linea para parar el simulador
  })
  .catch((err) => {
    console.error('Error al conectar a MongoDB:', err.message);
    process.exit(1);
  });

// Inicio del servidor
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Servidor corriendo en puerto ${PORT}`);
});
