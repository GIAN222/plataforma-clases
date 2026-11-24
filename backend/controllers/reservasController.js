import { pool } from "../config/db.js";
import { Estudiante } from "../models/Estudiante.js";
import { notificarReservaAdmin } from "../services/emailService.js";

// Reserva atómica de un horario con validación estricta de 24h y correo al admin
export async function crearReserva(req, res) {
  const cliente = await pool.connect();
  try {
    const estudianteId = req.usuario.id;
    const { horarioId } = req.body;

    if (!horarioId) {
      return res
        .status(400)
        .json({ ok: false, error: "Debes seleccionar un horario válido." });
    }

    await cliente.query("BEGIN");

    // Bloquea la fila (FOR UPDATE) para impedir doble reserva simultánea
    const { rows: horarioRows } = await cliente.query(
      `SELECT
         h.id,
         h.profesor_id,
         h.idioma_id,
         h.fecha_inicio,
         h.fecha_fin,
         h.estado,
         p.nombre_completo AS profesor_nombre,
         i.nombre AS idioma_nombre
       FROM horarios_disponibles h
       INNER JOIN personas p ON p.id = h.profesor_id
       INNER JOIN idiomas i ON i.id = h.idioma_id
       WHERE h.id = $1
       FOR UPDATE OF h`,
      [Number(horarioId)],
    );

    if (horarioRows.length === 0) {
      await cliente.query("ROLLBACK");
      return res
        .status(404)
        .json({ ok: false, error: "El horario seleccionado no existe." });
    }

    const horario = horarioRows[0];

    if (horario.estado !== "DISPONIBLE") {
      await cliente.query("ROLLBACK");
      return res.status(409).json({
        ok: false,
        error: "Este horario ya no está disponible.",
      });
    }

    // Validación OOP de las 24 horas de anticipación
    if (!Estudiante.cumpleAnticipacion24Horas(horario.fecha_inicio)) {
      await cliente.query("ROLLBACK");
      return res.status(400).json({
        ok: false,
        error:
          "Las clases deben apartarse con al menos 24 horas de anticipación.",
      });
    }

    // Actualizar estado del horario y registrar la reserva
    await cliente.query(
      `UPDATE horarios_disponibles
       SET estado = 'RESERVADO'
       WHERE id = $1`,
      [horario.id],
    );

    const { rows: reservaRows } = await cliente.query(
      `INSERT INTO reservas (horario_id, estudiante_id, profesor_id, idioma_id, estado)
       VALUES ($1, $2, $3, $4, 'CONFIRMADA')
       RETURNING id, horario_id, reservado_en, estado`,
      [horario.id, estudianteId, horario.profesor_id, horario.idioma_id],
    );

    // Actualizar idioma principal del estudiante si aún no tenía uno guardado
    await cliente.query(
      `UPDATE personas
       SET idioma_id = COALESCE(idioma_id, $1)
       WHERE id = $2`,
      [horario.idioma_id, estudianteId],
    );

    await cliente.query("COMMIT");

    // Enviar notificación al administrador sin bloquear ni revertir la reserva si SMTP falla
    notificarReservaAdmin({
      profesorNombre: horario.profesor_nombre,
      estudianteNombre: req.usuario.nombreCompleto,
      estudianteCorreo: req.usuario.correo,
      idioma: horario.idioma_nombre,
      fechaInicio: horario.fecha_inicio,
      fechaFin: horario.fecha_fin,
    }).catch((err) => {
      console.error(
        "Aviso: reserva guardada, pero falló el correo al admin:",
        err.message,
      );
    });

    return res.status(201).json({
      ok: true,
      mensaje: "¡Horario apartado exitosamente! Se notificó al administrador.",
      reserva: {
        id: reservaRows[0].id,
        profesorNombre: horario.profesor_nombre,
        idioma: horario.idioma_nombre,
        fechaInicio: horario.fecha_inicio,
        fechaFin: horario.fecha_fin,
        estado: reservaRows[0].estado,
      },
    });
  } catch (error) {
    await cliente.query("ROLLBACK");
    if (error.code === "23505") {
      return res.status(409).json({
        ok: false,
        error: "Este horario acaba de ser apartado. Elige otro disponible.",
      });
    }
    console.error("Error al crear reserva:", error.message);
    return res
      .status(500)
      .json({ ok: false, error: "No se pudo completar la reserva." });
  } finally {
    cliente.release();
  }
}

// Clases apartadas por el estudiante autenticado
export async function obtenerMisReservas(req, res) {
  try {
    const estudianteId = req.usuario.id;
    const { mes, anio } = req.query;
    const params = [estudianteId];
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
         r.id AS reserva_id,
         r.estado,
         r.reservado_en,
         h.fecha_inicio,
         h.fecha_fin,
         i.nombre AS idioma_nombre,
         p.nombre_completo AS profesor_nombre
       FROM reservas r
       INNER JOIN horarios_disponibles h ON h.id = r.horario_id
       INNER JOIN personas p ON p.id = r.profesor_id
       INNER JOIN idiomas i ON i.id = r.idioma_id
       WHERE r.estudiante_id = $1
         ${filtroMes}
       ORDER BY h.fecha_inicio ASC`,
      params,
    );

    return res.json({ ok: true, reservas: rows });
  } catch (error) {
    console.error("Error cargando reservas del estudiante:", error.message);
    return res
      .status(500)
      .json({ ok: false, error: "No se pudieron cargar tus clases." });
  }
}
