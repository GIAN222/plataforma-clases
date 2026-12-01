import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error("Falta la variable DATABASE_URL en el archivo .env");
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false,
  },
  max: 5,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 25000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10000,
});

// Evita que una conexión cerrada por inactividad en Neon bloquee el pool
pool.on("error", (err) => {
  console.warn(
    "Conexión inactiva cerrada por Neon (se renovará automáticamente):",
    err.message,
  );
});

function esErrorTransitorio(error) {
  const mensaje = error?.message || "";
  return (
    mensaje.includes("Connection terminated") ||
    mensaje.includes("timeout") ||
    error?.code === "ECONNRESET" ||
    error?.code === "ETIMEDOUT" ||
    error?.code === "EAI_AGAIN"
  );
}

// Reintento automático único en consultas si Neon estaba despertando
const queryOriginal = pool.query.bind(pool);
pool.query = async (...args) => {
  try {
    return await queryOriginal(...args);
  } catch (error) {
    if (!esErrorTransitorio(error)) throw error;
    await new Promise((resolve) => setTimeout(resolve, 500));
    return queryOriginal(...args);
  }
};

// Reintento automático único al abrir conexión para transacciones
const connectOriginal = pool.connect.bind(pool);
pool.connect = async (...args) => {
  try {
    return await connectOriginal(...args);
  } catch (error) {
    if (!esErrorTransitorio(error)) throw error;
    await new Promise((resolve) => setTimeout(resolve, 500));
    return connectOriginal(...args);
  }
};

export async function verificarConexionDB() {
  const cliente = await pool.connect();
  try {
    const res = await cliente.query("SELECT NOW() AS hora_servidor");
    return res.rows[0].hora_servidor;
  } finally {
    cliente.release();
  }
}
