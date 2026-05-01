// controllers/IotController.js
const fs = require("fs");
const path = require("path");

const estadoFile = path.join(__dirname, "../iot_estado.txt");

// Cambiar estado (desde la web o móvil)
const setEstado = async (req, res) => {
  try {
    const { estado } = req.body;

    // Validar que sea número entre 0 y 180
    const angulo = parseInt(estado, 10);
    if (isNaN(angulo) || angulo < 0 || angulo > 180) {
      return res.status(400).json({ error: "Ángulo inválido. Debe ser un número entre 0 y 180." });
    }

    // Guardar el ángulo en el archivo
    fs.writeFileSync(estadoFile, angulo.toString());
    res.json({ message: "Ángulo actualizado", estado: angulo });

  } catch (error) {
    console.error("Error al guardar ángulo:", error);
    res.status(500).json({ error: "Error al guardar ángulo" });
  }
};

// Consultar estado actual (para el ESP32)
const getEstado = async (req, res) => {
  try {
    let estado = "90"; // valor por defecto
    if (fs.existsSync(estadoFile)) {
      estado = fs.readFileSync(estadoFile, "utf8").trim();
    }
    res.json({ estado });
  } catch (error) {
    console.error("Error al leer ángulo:", error);
    res.status(500).json({ error: "Error al leer ángulo" });
  }
};

module.exports = { setEstado, getEstado };
