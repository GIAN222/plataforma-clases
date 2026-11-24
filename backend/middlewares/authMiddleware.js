import jwt from "jsonwebtoken";
import rateLimit from "express-rate-limit";

export const limitadorAuth = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 20, // máximo 20 intentos por IP cada 15 min
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    ok: false,
    error:
      "Demasiados intentos. Por seguridad, espera 15 minutos e intenta nuevamente.",
  },
});

export function verificarAutenticacion(req, res, next) {
  const token = req.cookies?.token;

  if (!token) {
    return res.status(401).json({
      ok: false,
      error: "No autenticado. Inicia sesión para continuar.",
    });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.usuario = payload;
    return next();
  } catch {
    return res.status(401).json({
      ok: false,
      error: "Tu sesión expiró o no es válida. Inicia sesión nuevamente.",
    });
  }
}

export function requerirRoles(...rolesPermitidos) {
  return (req, res, next) => {
    if (!req.usuario || !rolesPermitidos.includes(req.usuario.rol)) {
      return res.status(403).json({
        ok: false,
        error: "No tienes permisos para acceder a este recurso.",
      });
    }
    return next();
  };
}
