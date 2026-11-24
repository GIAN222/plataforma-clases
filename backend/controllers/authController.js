import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { pool } from "../config/db.js";
import { Profesor } from "../models/Profesor.js";
import { Estudiante } from "../models/Estudiante.js";
import { enviarCorreoRecuperacion } from "../services/emailService.js";

const SALT_ROUNDS = 12;

function validarPasswordFuerte(password) {
  if (typeof password !== "string" || password.length < 8) {
    throw new Error("La contraseña debe tener al menos 8 caracteres.");
  }
  if (
    !/[A-Z]/.test(password) ||
    !/[a-z]/.test(password) ||
    !/[0-9]/.test(password)
  ) {
    throw new Error(
      "La contraseña debe incluir al menos una mayúscula, una minúscula y un número.",
    );
  }
}

function emitirCookieSesion(res, usuario) {
  const token = jwt.sign(
    {
      id: usuario.id,
      rol: usuario.rol,
      correo: usuario.correo,
      nombreCompleto: usuario.nombre_completo,
      idiomaId: usuario.idioma_id,
    },
    process.env.JWT_SECRET,
    { expiresIn: "8h" },
  );

  const esProduccion = process.env.NODE_ENV === "production";

  res.cookie("token", token, {
    httpOnly: true,
    secure: esProduccion,
    sameSite: esProduccion ? "none" : "lax",
    maxAge: 8 * 60 * 60 * 1000,
  });
}

export async function registrar(req, res) {
  try {
    const { nombreCompleto, correo, password, rol, idiomaId } = req.body;

    // Por seguridad, nadie puede autorregistrarse como ADMIN desde la web pública
    if (rol !== "ESTUDIANTE" && rol !== "PROFESOR") {
      return res.status(400).json({
        ok: false,
        error: "El rol debe ser ESTUDIANTE o PROFESOR.",
      });
    }

    validarPasswordFuerte(password);
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    // Instanciación OOP usando herencia desde Persona
    const instanciaUsuario =
      rol === "PROFESOR"
        ? new Profesor({ nombreCompleto, correo, passwordHash, idiomaId })
        : new Estudiante({ nombreCompleto, correo, passwordHash, idiomaId });

    // Verificar si el idioma existe (cuando se envía)
    if (instanciaUsuario.idiomaId) {
      const { rowCount } = await pool.query(
        "SELECT 1 FROM idiomas WHERE id = $1",
        [instanciaUsuario.idiomaId],
      );
      if (rowCount === 0) {
        return res
          .status(400)
          .json({ ok: false, error: "El idioma seleccionado no existe." });
      }
    }

    const { rows } = await pool.query(
      `INSERT INTO personas (nombre_completo, correo, password_hash, rol, idioma_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, nombre_completo, correo, rol, idioma_id, activo`,
      [
        instanciaUsuario.nombreCompleto,
        instanciaUsuario.correo,
        instanciaUsuario.passwordHash,
        instanciaUsuario.rol,
        instanciaUsuario.idiomaId,
      ],
    );

    const usuarioCreado = rows[0];
    emitirCookieSesion(res, usuarioCreado);

    return res.status(201).json({
      ok: true,
      mensaje: "Cuenta creada exitosamente.",
      usuario: {
        id: usuarioCreado.id,
        nombreCompleto: usuarioCreado.nombre_completo,
        correo: usuarioCreado.correo,
        rol: usuarioCreado.rol,
        idiomaId: usuarioCreado.idioma_id,
      },
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        ok: false,
        error: "Ya existe una cuenta registrada con ese correo electrónico.",
      });
    }
    return res.status(400).json({
      ok: false,
      error: error.message || "No se pudo completar el registro.",
    });
  }
}

export async function login(req, res) {
  try {
    const { correo, password } = req.body;

    if (!correo || !password) {
      return res
        .status(400)
        .json({ ok: false, error: "Ingresa tu correo y contraseña." });
    }

    const { rows } = await pool.query(
      `SELECT id, nombre_completo, correo, password_hash, rol, idioma_id, activo
       FROM personas
       WHERE correo = $1`,
      [correo.trim().toLowerCase()],
    );

    const usuario = rows[0];

    // Mensaje genérico para no revelar si el correo existe (estándar OWASP)
    if (!usuario || !usuario.activo) {
      return res
        .status(401)
        .json({ ok: false, error: "Credenciales incorrectas." });
    }

    const passwordValido = await bcrypt.compare(
      password,
      usuario.password_hash,
    );
    if (!passwordValido) {
      return res
        .status(401)
        .json({ ok: false, error: "Credenciales incorrectas." });
    }

    emitirCookieSesion(res, usuario);

    return res.json({
      ok: true,
      mensaje: "Inicio de sesión exitoso.",
      usuario: {
        id: usuario.id,
        nombreCompleto: usuario.nombre_completo,
        correo: usuario.correo,
        rol: usuario.rol,
        idiomaId: usuario.idioma_id,
      },
    });
  } catch (error) {
    console.error("Error en login:", error.message);
    return res
      .status(500)
      .json({ ok: false, error: "Error interno al iniciar sesión." });
  }
}

export function logout(req, res) {
  const esProduccion = process.env.NODE_ENV === "production";
  res.clearCookie("token", {
    httpOnly: true,
    secure: esProduccion,
    sameSite: esProduccion ? "none" : "lax",
  });
  return res.json({ ok: true, mensaje: "Sesión cerrada correctamente." });
}

export async function perfilActual(req, res) {
  try {
    const { rows } = await pool.query(
      `SELECT p.id, p.nombre_completo, p.correo, p.rol, p.idioma_id, i.nombre AS idioma_nombre
       FROM personas p
       LEFT JOIN idiomas i ON i.id = p.idioma_id
       WHERE p.id = $1 AND p.activo = TRUE`,
      [req.usuario.id],
    );

    if (rows.length === 0) {
      return res
        .status(404)
        .json({ ok: false, error: "Usuario no encontrado." });
    }

    const u = rows[0];
    return res.json({
      ok: true,
      usuario: {
        id: u.id,
        nombreCompleto: u.nombre_completo,
        correo: u.correo,
        rol: u.rol,
        idiomaId: u.idioma_id,
        idiomaNombre: u.idioma_nombre,
      },
    });
  } catch (error) {
    console.error("Error obteniendo perfil:", error.message);
    return res
      .status(500)
      .json({ ok: false, error: "Error interno del servidor." });
  }
}

export async function solicitarRecuperacion(req, res) {
  const respuestaGenerica = {
    ok: true,
    mensaje:
      "Si el correo está registrado, recibirás un enlace válido por 15 minutos para crear una nueva contraseña.",
  };

  try {
    const { correo } = req.body;
    if (!correo) {
      return res
        .status(400)
        .json({ ok: false, error: "Debes ingresar tu correo electrónico." });
    }

    const { rows } = await pool.query(
      "SELECT id, nombre_completo, correo FROM personas WHERE correo = $1 AND activo = TRUE",
      [correo.trim().toLowerCase()],
    );

    if (rows.length === 0) {
      return res.json(respuestaGenerica);
    }

    const usuario = rows[0];
    const tokenPlano = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto
      .createHash("sha256")
      .update(tokenPlano)
      .digest("hex");
    const expiraEn = new Date(Date.now() + 15 * 60 * 1000);

    await pool.query(
      `INSERT INTO tokens_recuperacion (persona_id, token_hash, expira_en)
       VALUES ($1, $2, $3)`,
      [usuario.id, tokenHash, expiraEn],
    );

    const baseFront = (
      process.env.FRONTEND_URL || "http://localhost:4000"
    ).replace(/\/$/, "");
    const enlaceRecuperacion = `${baseFront}/index.html?resetToken=${tokenPlano}`;

    await enviarCorreoRecuperacion({
      para: usuario.correo,
      nombre: usuario.nombre_completo,
      enlaceRecuperacion,
    });

    return res.json(respuestaGenerica);
  } catch (error) {
    console.error("Error en solicitud de recuperación:", error.message);
    return res
      .status(500)
      .json({ ok: false, error: "No se pudo procesar la solicitud." });
  }
}

export async function restablecerPassword(req, res) {
  const cliente = await pool.connect();
  try {
    const { token, nuevaPassword } = req.body;

    if (!token || !nuevaPassword) {
      return res
        .status(400)
        .json({ ok: false, error: "Token y nueva contraseña requeridos." });
    }

    validarPasswordFuerte(nuevaPassword);

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

    await cliente.query("BEGIN");

    const { rows } = await cliente.query(
      `SELECT id, persona_id
       FROM tokens_recuperacion
       WHERE token_hash = $1 AND usado = FALSE AND expira_en > NOW()
       FOR UPDATE`,
      [tokenHash],
    );

    if (rows.length === 0) {
      await cliente.query("ROLLBACK");
      return res.status(400).json({
        ok: false,
        error: "El enlace de recuperación es inválido o ya expiró.",
      });
    }

    const registroToken = rows[0];
    const nuevoHash = await bcrypt.hash(nuevaPassword, SALT_ROUNDS);

    await cliente.query(
      "UPDATE personas SET password_hash = $1 WHERE id = $2",
      [nuevoHash, registroToken.persona_id],
    );

    await cliente.query(
      "UPDATE tokens_recuperacion SET usado = TRUE WHERE id = $1",
      [registroToken.id],
    );

    await cliente.query("COMMIT");

    return res.json({
      ok: true,
      mensaje:
        "Contraseña actualizada correctamente. Ya puedes iniciar sesión.",
    });
  } catch (error) {
    await cliente.query("ROLLBACK");
    return res.status(400).json({
      ok: false,
      error: error.message || "No se pudo restablecer la contraseña.",
    });
  } finally {
    cliente.release();
  }
}
