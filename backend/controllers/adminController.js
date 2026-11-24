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
         r.reservado_en,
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
