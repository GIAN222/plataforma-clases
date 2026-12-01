import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import dotenv from "dotenv";
import { pool, verificarConexionDB } from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import horariosRoutes from "./routes/horariosRoutes.js";
import reservasRoutes from "./routes/reservasRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 4000;

// Seguridad HTTP (permite cargar Tailwind CDN en las vistas)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "https://cdn.tailwindcss.com"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        imgSrc: ["'self'", "data:", "https"],
      },
    },
  }),
);

app.use(
  cors({
    origin: process.env.FRONTEND_URL || `http://localhost:${PORT}`,
    credentials: true,
  }),
);
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

// Servir frontend estático (mismo origen = cookies HttpOnly 100% confiables en local y producción)
app.use(express.static(path.resolve(__dirname, "../frontend")));

// Endpoints API
app.get("/api/health", async (req, res) => {
  try {
    const horaDB = await verificarConexionDB();
    res.json({
      ok: true,
      mensaje: "Backend operativo y conectado a PostgreSQL en Neon",
      horaDB,
    });
  } catch (error) {
    console.error("Error de conexión a la DB:", error.message);
    res
      .status(500)
      .json({ ok: false, error: "Error al conectar con la base de datos" });
  }
});

app.get("/api/idiomas", async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT id, nombre FROM idiomas ORDER BY nombre ASC",
    );
    res.json({ ok: true, idiomas: rows });
  } catch (error) {
    console.error("Error consultando idiomas:", error.message);
    res
      .status(500)
      .json({ ok: false, error: "No se pudieron cargar los idiomas." });
  }
});

app.get("/api/config", (req, res) => {
  const numeroLimpio = (process.env.ADMIN_WHATSAPP || "").replace(/\D/g, "");
  const mensaje = encodeURIComponent(
    "Hola, quiero consultar información sobre tarifas y formas de pago de las clases.",
  );
  const whatsappUrl = numeroLimpio
    ? `https://wa.me/${numeroLimpio}?text=${mensaje}`
    : null;

  res.json({
    ok: true,
    whatsappUrl,
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/horarios", horariosRoutes);
app.use("/api/reservas", reservasRoutes);
app.use("/api/admin", adminRoutes);

app.listen(PORT, async () => {
  try {
    const horaDB = await verificarConexionDB();
    console.log(`Aplicación corriendo en http://localhost:${PORT}`);
    console.log(`Conexión exitosa a Neon PostgreSQL (${horaDB})`);
  } catch (error) {
    console.error("No se pudo conectar a Neon:", error);
  }
});
