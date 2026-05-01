const jwt = require('jsonwebtoken');

// Middleware para verificar el Access Token
const verifyAccessToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer <token>

  if (!token) return res.sendStatus(401);

  jwt.verify(token, process.env.JWT_SECRET || 'access_secret', (err, decoded) => {
    if (err) return res.sendStatus(403); // Token inválido o expirado

    req.user = decoded; // guardar datos del token para rutas siguientes
    next();
  });
};

// Middleware para verificar rol específico
const requireRole = (role) => (req, res, next) => {
  if (!req.user || req.user.rol !== role) {
    return res.status(403).json({ message: 'Acceso denegado: rol insuficiente' });
  }
  next();
};

module.exports = {
  verifyAccessToken,
  requireRole,
};
