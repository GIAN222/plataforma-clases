import { pool } from "../config/db.js";
import { Profesor } from "../models/Profesor.js";

// Lista profesores activos filtrados por idioma (usado por estudiantes)
export async function listarProfesores(req, res) {
  try {
    const { idiomaId } = req.query;
    const params = [];
    let filtroIdioma = "";

    if (idiomaId) {
      params.push(Number(idiomaId));
      filtroIdioma = `AND p.idioma_id = $${params.length}`;
    }

    const { rows } = await pool.query(
      `SELECT
         p.id,
         p.nombre_completo,
         p.idioma_id,
         i.nombre AS idioma_nombre,
         COUNT(h.id) FILTER (
           WHERE h.estado = 'DISPONIBLE'
             AND h.fecha_inicio >= NOW() + INTERVAL '24 hours'
         )::INT AS horarios_libres
       FROM personas p
       INNER JOIN idiomas i ON i.id = p.idioma_id
       LEFT JOIN horarios_disponibles h ON h.profesor_id = p.id
       WHERE p.rol = 'PROFESOR'
         AND p.activo = TRUE
         ${filtroIdioma}
       GROUP BY p.id, i.nombre
       ORDER BY p.nombre_completo ASC`,
      params,
    );

    return res.json({ ok: true, profesores: rows });
  } catch (error) {
    console.error("Error listando profesores:", error.message);
    return res
      .status(500)
      .json({ ok: false, error: "No se pudo cargar la lista de profesores." });
  }
}

// Devuelve EXCLUSIVAMENTE horarios libres y con >= 24h de anticipación (privacidad estricta)
export async function obtenerHorariosDisponibles(req, res) {
  try {
    const { profesorId, mes, anio } = req.query;

    if (!profesorId) {
      return res
        .status(400)
        .json({ ok: false, error: "Debes indicar el profesor a consultar." });
    }

    const params = [Number(profesorId)];
    let filtroMes = "";

    if (mes && anio) {
      params.push(Number(mes), Number(anio));
      filtroMes = `
        AND EXTRACT(MONTH FROM h.fecha_inicio AT TIME ZONE 'America/Bogota') = $2
        AND EXTRACT(YEAR FROM h.fecha_inicio AT TIME ZONE 'America/Bogota') = $3
      `;
    }

    const { rows } = await pool.query(
      `SELECT
         h.id,
         h.profesor_id,
         h.idioma_id,
         i.nombre AS idioma_nombre,
         h.fecha_inicio,
         h.fecha_fin
       FROM horarios_disponibles h
       INNER JOIN idiomas i ON i.id = h.idioma_id
       WHERE h.profesor_id = $1
         AND h.estado = 'DISPONIBLE'
         AND h.fecha_inicio >= NOW() + INTERVAL '24 hours'
         ${filtroMes}
       ORDER BY h.fecha_inicio ASC`,
      params,
    );

    return res.json({ ok: true, horarios: rows });
  } catch (error) {
    console.error("Error obteniendo horarios disponibles:", error.message);
    return res
      .status(500)
      .json({ ok: false, error: "No se pudieron consultar los horarios." });
  }
}

// Permite al profesor publicar uno o varios horarios mensuales
export async function crearHorariosProfesor(req, res) {
  const cliente = await pool.connect();
  try {
    const profesorId = req.usuario.id;
    const { horarios } = req.body; // Espera array: [{ fechaInicio, fechaFin }, ...]

    if (!Array.isArray(horarios) || horarios.length === 0) {
      return res.status(400).json({
        ok: false,
        error: "Debes enviar al menos un bloque horario para publicar.",
      });
    }

    if (horarios.length > 100) {
      return res.status(400).json({
        ok: false,
        error: "Puedes publicar máximo 100 bloques por solicitud.",
      });
    }

    // Obtener el idioma oficial del profesor desde la DB
    const { rows: profRows } = await cliente.query(
      "SELECT idioma_id FROM personas WHERE id = $1 AND rol = $2 AND activo = TRUE",
      [profesorId, "PROFESOR"],
    );

    if (profRows.length === 0 || !profRows[0].idioma_id) {
      return res.status(400).json({
        ok: false,
        error: "El perfil de profesor no tiene un idioma asignado.",
      });
    }

    const idiomaId = profRows[0].idioma_id;
    const bloquesValidados = horarios.map((bloque) =>
      Profesor.validarBloqueHorario(bloque.fechaInicio, bloque.fechaFin),
    );

    await cliente.query("BEGIN");

    const creados = [];
    for (const bloque of bloquesValidados) {
      const { rows } = await cliente.query(
        `INSERT INTO horarios_disponibles (profesor_id, idioma_id, fecha_inicio, fecha_fin)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (profesor_id, fecha_inicio) DO NOTHING
         RETURNING id, fecha_inicio, fecha_fin, estado`,
        [
          profesorId,
          idiomaId,
          bloque.inicio.toISOString(),
          bloque.fin.toISOString(),
        ],
      );
      if (rows[0]) creados.push(rows[0]);
    }

    await cliente.query("COMMIT");

    return res.status(201).json({
      ok: true,
      mensaje: `Se publicaron ${creados.length} horario(s) disponible(s).`,
      horariosCreados: creados,
    });
  } catch (error) {
    await cliente.query("ROLLBACK");
    return res.status(400).json({
      ok: false,
      error: error.message || "No se pudieron guardar los horarios.",
    });
  } finally {
    cliente.release();
  }
}

// Vista mensual del profesor: sus bloques libres + todas sus clases reservadas del mes
export async function obtenerAgendaMensualProfesor(req, res) {
  try {
    const profesorId = req.usuario.id;
    const hoy = new Date();
    const mes = Number(req.query.mes) || hoy.getMonth() + 1;
    const anio = Number(req.query.anio) || hoy.getFullYear();

    const { rows: disponibles } = await pool.query(
      `SELECT id, fecha_inicio, fecha_fin, estado
       FROM horarios_disponibles
       WHERE profesor_id = $1
         AND estado = 'DISPONIBLE'
         AND EXTRACT(MONTH FROM fecha_inicio AT TIME ZONE 'America/Bogota') = $2
         AND EXTRACT(YEAR FROM fecha_inicio AT TIME ZONE 'America/Bogota') = $3
       ORDER BY fecha_inicio ASC`,
      [profesorId, mes, anio],
    );

    const { rows: clasesProgramadas } = await pool.query(
      `SELECT
         r.id AS reserva_id,
         r.estado AS estado_reserva,
         r.reservado_en,
         h.fecha_inicio,
         h.fecha_fin,
         i.nombre AS idioma_nombre,
         e.nombre_completo AS estudiante_nombre,
         e.correo AS estudiante_correo
       FROM reservas r
       INNER JOIN horarios_disponibles h ON h.id = r.horario_id
       INNER JOIN personas e ON e.id = r.estudiante_id
       INNER JOIN idiomas i ON i.id = r.idioma_id
       WHERE r.profesor_id = $1
         AND EXTRACT(MONTH FROM h.fecha_inicio AT TIME ZONE 'America/Bogota') = $2
         AND EXTRACT(YEAR FROM h.fecha_inicio AT TIME ZONE 'America/Bogota') = $3
       ORDER BY h.fecha_inicio ASC`,
      [profesorId, mes, anio],
    );

    return res.json({
      ok: true,
      mes,
      anio,
      disponibles,
      clasesProgramadas,
    });
  } catch (error) {
    console.error("Error cargando agenda del profesor:", error.message);
    return res
      .status(500)
      .json({ ok: false, error: "No se pudo cargar tu agenda mensual." });
  }
}

// Permite al profesor eliminar un horario propio que todavía no haya sido apartado
export async function eliminarHorarioDisponible(req, res) {
  try {
    const profesorId = req.usuario.id;
    const horarioId = Number(req.params.id);

    const { rowCount } = await pool.query(
      `DELETE FROM horarios_disponibles
       WHERE id = $1 AND profesor_id = $2 AND estado = 'DISPONIBLE'`,
      [horarioId, profesorId],
    );

    if (rowCount === 0) {
      return res.status(404).json({
        ok: false,
        error: "El horario no existe, no te pertenece o ya fue reservado.",
      });
    }

    return res.json({ ok: true, mensaje: "Horario eliminado correctamente." });
  } catch (error) {
    console.error("Error eliminando horario:", error.message);
    return res
      .status(500)
      .json({ ok: false, error: "No se pudo eliminar el horario." });
  }
}
