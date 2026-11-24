import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import { pool } from "./db.js";
import { Administrador } from "../models/Administrador.js";

dotenv.config();

async function crearSuperusuario() {
  const nombreCompleto = "Administrador Principal";
  const correo = process.env.ADMIN_EMAIL || "admin@plataforma.com";
  const passwordTemporal = "Admin2026*Segura";

  try {
    const passwordHash = await bcrypt.hash(passwordTemporal, 12);
    const admin = new Administrador({ nombreCompleto, correo, passwordHash });

    await pool.query(
      `INSERT INTO personas (nombre_completo, correo, password_hash, rol)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (correo) DO NOTHING`,
      [admin.nombreCompleto, admin.correo, admin.passwordHash, admin.rol],
    );

    console.log(`Superusuario verificado en Neon: ${admin.correo}`);
    console.log(
      `Contraseña inicial: ${passwordTemporal} (cámbiala al entrar en producción)`,
    );
  } catch (error) {
    console.error("Error creando superusuario:", error.message);
  } finally {
    await pool.end();
  }
}

crearSuperusuario();
