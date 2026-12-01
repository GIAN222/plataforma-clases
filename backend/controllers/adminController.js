import { pool } from "../config/db.js";

export async function obtenerResumenGlobal(req, res) {
  try {
    const { mes, anio, idiomaId, profesorId } = req.query;
    const params = [];
    const condiciones = [];

    if (mes && anio) {
      params.push(Number(mes), Number(anio));
      condiciones.push(
        `EXTRACT(MONTH FROM h.fecha_inicio AT TIME ZONE 'America/Bogota') = $${params.length - 1}`,
      );
      condiciones.push(
        `EXTRACT(YEAR FROM h.fecha_inicio AT TIME ZONE 'America/Bogota') = $${params.length}`,
      );
    }

    if (idiomaId) {
      params.push(Number(idiomaId));
      condiciones.push(`r.idioma_id = $${params.length}`);
    }

    if (profesorId) {
      params.push(Number(profesorId));
      condiciones.push(`r.profesor_id = $${params.length}`);
    }

    const whereClause =
      condiciones.length > 0 ? `WHERE ${condiciones.join(" AND ")}` : "";

    const { rows: reservas } = await pool.query(
      `SELECT
         r.id AS reserva_id,
         r.estado,
         r.enlace_meet,
         r.reservado_en,
         r.cancelado_en,
         h.fecha_inicio,
         h.fecha_fin,
         i.nombre AS idioma_nombre,
         prof.id AS profesor_id,
         prof.nombre_completo AS profesor_nombre,
         prof.correo AS profesor_correo,
         est.id AS estudiante_id,
         est.nombre_completo AS estudiante_nombre,
         est.correo AS estudiante_correo
       FROM reservas r
       INNER JOIN horarios_disponibles h ON h.id = r.horario_id
       INNER JOIN personas prof ON prof.id = r.profesor_id
       INNER JOIN personas est ON est.id = r.estudiante_id
       INNER JOIN idiomas i ON i.id = r.idioma_id
       ${whereClause}
       ORDER BY h.fecha_inicio ASC`,
      params,
    );

    const { rows: metricas } = await pool.query(`
      SELECT
        (SELECT COUNT(*)::INT FROM personas WHERE rol = 'PROFESOR' AND activo = TRUE) AS total_profesores,
        (SELECT COUNT(*)::INT FROM personas WHERE rol = 'ESTUDIANTE' AND activo = TRUE) AS total_estudiantes,
        (SELECT COUNT(*)::INT FROM reservas WHERE estado = 'CONFIRMADA') AS total_reservas_confirmadas,
        (SELECT COUNT(*)::INT FROM horarios_disponibles WHERE estado = 'DISPONIBLE' AND fecha_inicio >= NOW() + INTERVAL '24 hours') AS horarios_libres_vigentes
    `);

    return res.json({
      ok: true,
      metricas: metricas[0],
      reservas,
    });
  } catch (error) {
    console.error("Error en panel de superusuario:", error.message);
    return res
      .status(500)
      .json({ ok: false, error: "No se pudo cargar el reporte global." });
  }
}

export async function listarUsuariosAdmin(req, res) {
  try {
    const { rol } = req.query;
    const params = [];
    let filtroRol = "";

    if (rol === "PROFESOR" || rol === "ESTUDIANTE") {
      params.push(rol);
      filtroRol = `AND p.rol = $1`;
    }

    const { rows: usuarios } = await pool.query(
      `SELECT
         p.id,
         p.nombre_completo,
         p.correo,
         p.rol,
         p.creado_en,
         i.nombre AS idioma_nombre,
         (
           SELECT COUNT(*)::INT
           FROM reservas r
           WHERE (r.profesor_id = p.id OR r.estudiante_id = p.id)
             AND r.estado = 'CONFIRMADA'
         ) AS clases_activas
       FROM personas p
       LEFT JOIN idiomas i ON i.id = p.idioma_id
       WHERE p.rol IN ('PROFESOR', 'ESTUDIANTE')
         ${filtroRol}
       ORDER BY p.rol ASC, p.nombre_completo ASC`,
      params,
    );

    return res.json({ ok: true, usuarios });
  } catch (error) {
    console.error("Error listando usuarios:", error.message);
    return res
      .status(500)
      .json({ ok: false, error: "No se pudo cargar la lista de perfiles." });
  }
}

export async function eliminarUsuarioAdmin(req, res) {
  const usuarioId = Number(req.params.id);

  if (!usuarioId || Number.isNaN(usuarioId)) {
    return res
      .status(400)
      .json({ ok: false, error: "Identificador de usuario no válido." });
  }

  if (usuarioId === req.usuario.id) {
    return res
      .status(400)
      .json({
        ok: false,
        error: "No puedes eliminar tu propia cuenta de administrador.",
      });
  }

  const cliente = await pool.connect();
  try {
    await cliente.query("BEGIN");

    const { rows } = await cliente.query(
      "SELECT id, nombre_completo, rol FROM personas WHERE id = $1 FOR UPDATE",
      [usuarioId],
    );

    if (rows.length === 0) {
      await cliente.query("ROLLBACK");
      return res
        .status(404)
        .json({ ok: false, error: "El perfil seleccionado no existe." });
    }

    const objetivo = rows[0];

    if (objetivo.rol === "ADMIN") {
      await cliente.query("ROLLBACK");
      return res
        .status(403)
        .json({
          ok: false,
          error: "No está permitido eliminar cuentas de administrador.",
        });
    }

    if (objetivo.rol === "ESTUDIANTE") {
      // Libera los horarios que este estudiante tenía apartados antes de borrar sus reservas
      await cliente.query(
        `UPDATE horarios_disponibles h
         SET estado = 'DISPONIBLE'
         FROM reservas r
         WHERE r.horario_id = h.id
           AND r.estudiante_id = $1
           AND r.estado = 'CONFIRMADA'`,
        [usuarioId],
      );
      await cliente.query("DELETE FROM reservas WHERE estudiante_id = $1", [
        usuarioId,
      ]);
    } else if (objetivo.rol === "PROFESOR") {
      // Limpia reservas primero para respetar la restricción sobre horarios_disponibles
      await cliente.query("DELETE FROM reservas WHERE profesor_id = $1", [
        usuarioId,
      ]);
      await cliente.query(
        "DELETE FROM horarios_disponibles WHERE profesor_id = $1",
        [usuarioId],
      );
    }

    await cliente.query("DELETE FROM personas WHERE id = $1", [usuarioId]);
    await cliente.query("COMMIT");

    return res.json({
      ok: true,
      mensaje: `El perfil de ${objetivo.nombre_completo} (${objetivo.rol}) fue eliminado permanentemente.`,
    });
  } catch (error) {
    await cliente.query("ROLLBACK");
    console.error("Error eliminando usuario:", error.message);
    return res
      .status(500)
      .json({ ok: false, error: "No se pudo eliminar el perfil." });
  } finally {
    cliente.release();
  }
}
