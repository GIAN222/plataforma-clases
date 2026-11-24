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
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

export async function verificarConexionDB() {
  const cliente = await pool.connect();
  try {
    const res = await cliente.query("SELECT NOW() AS hora_servidor");
    return res.rows[0].hora_servidor;
  } finally {
    cliente.release();
  }
}
