import { pool } from "../config/db.js";
import { Estudiante } from "../models/Estudiante.js";
import {
  notificarReservaCompleta,
  notificarCancelacionCompleta,
} from "../services/emailService.js";

// Reserva atómica de un horario con regla de 24h, enlace Meet y correo triple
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
         p.correo AS profesor_correo,
         p.enlace_meet AS profesor_enlace_meet,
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

    if (!horario.profesor_enlace_meet) {
      await cliente.query("ROLLBACK");
      return res.status(400).json({
        ok: false,
        error: "Este profesor aún no ha configurado su enlace de Google Meet.",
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

    await cliente.query(
      `UPDATE horarios_disponibles
       SET estado = 'RESERVADO'
       WHERE id = $1`,
      [horario.id],
    );

    const { rows: reservaRows } = await cliente.query(
      `INSERT INTO reservas (horario_id, estudiante_id, profesor_id, idioma_id, estado, enlace_meet)
       VALUES ($1, $2, $3, $4, 'CONFIRMADA', $5)
       RETURNING id, horario_id, reservado_en, estado, enlace_meet`,
      [
        horario.id,
        estudianteId,
        horario.profesor_id,
        horario.idioma_id,
        horario.profesor_enlace_meet,
      ],
    );

    await cliente.query(
      `UPDATE personas
       SET idioma_id = COALESCE(idioma_id, $1)
       WHERE id = $2`,
      [horario.idioma_id, estudianteId],
    );

    await cliente.query("COMMIT");

    // Envía correos a estudiante, profesor y administrador sin revertir la reserva si SMTP falla
    notificarReservaCompleta({
      profesorNombre: horario.profesor_nombre,
      profesorCorreo: horario.profesor_correo,
      estudianteNombre: req.usuario.nombreCompleto,
      estudianteCorreo: req.usuario.correo,
      idioma: horario.idioma_nombre,
      fechaInicio: horario.fecha_inicio,
      fechaFin: horario.fecha_fin,
      enlaceMeet: horario.profesor_enlace_meet,
    }).catch((err) => {
      console.error(
        "Aviso: reserva guardada, pero falló el envío de correos:",
        err.message,
      );
    });

    return res.status(201).json({
      ok: true,
      mensaje:
        "¡Clase apartada con éxito! Se envió la confirmación con el enlace de Google Meet a tu correo, al profesor y al administrador.",
      reserva: {
        id: reservaRows[0].id,
        profesorNombre: horario.profesor_nombre,
        idioma: horario.idioma_nombre,
        fechaInicio: horario.fecha_inicio,
        fechaFin: horario.fecha_fin,
        estado: reservaRows[0].estado,
        enlaceMeet: reservaRows[0].enlace_meet,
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

// Clases apartadas por el estudiante autenticado (incluye enlace Meet y estado de cancelación)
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
         r.enlace_meet,
         r.reservado_en,
         r.cancelado_en,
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

// Cancelación por parte del estudiante con mínimo 24 horas de anticipación
export async function cancelarReserva(req, res) {
  const cliente = await pool.connect();
  try {
    const estudianteId = req.usuario.id;
    const reservaId = Number(req.params.id);

    if (!reservaId) {
      return res
        .status(400)
        .json({ ok: false, error: "Identificador de reserva no válido." });
    }

    await cliente.query("BEGIN");

    const { rows } = await cliente.query(
      `SELECT
         r.id,
         r.horario_id,
         r.estado,
         h.fecha_inicio,
         h.fecha_fin,
         p.nombre_completo AS profesor_nombre,
         p.correo AS profesor_correo,
         i.nombre AS idioma_nombre
       FROM reservas r
       INNER JOIN horarios_disponibles h ON h.id = r.horario_id
       INNER JOIN personas p ON p.id = r.profesor_id
       INNER JOIN idiomas i ON i.id = r.idioma_id
       WHERE r.id = $1 AND r.estudiante_id = $2
       FOR UPDATE OF r`,
      [reservaId, estudianteId],
    );

    if (rows.length === 0) {
      await cliente.query("ROLLBACK");
      return res
        .status(404)
        .json({ ok: false, error: "La reserva no existe o no te pertenece." });
    }

    const reserva = rows[0];

    if (reserva.estado !== "CONFIRMADA") {
      await cliente.query("ROLLBACK");
      return res.status(409).json({
        ok: false,
        error: "Esta clase ya fue cancelada o finalizada.",
      });
    }

    // Regla obligatoria: mínimo 24 horas de antelación para cancelar
    if (!Estudiante.cumpleAnticipacion24Horas(reserva.fecha_inicio)) {
      await cliente.query("ROLLBACK");
      return res.status(400).json({
        ok: false,
        error:
          "Solo se pueden cancelar clases con al menos 24 horas de anticipación.",
      });
    }

    await cliente.query(
      `UPDATE reservas
       SET estado = 'CANCELADA', cancelado_en = NOW()
       WHERE id = $1`,
      [reserva.id],
    );

    await cliente.query(
      `UPDATE horarios_disponibles
       SET estado = 'DISPONIBLE'
       WHERE id = $1`,
      [reserva.horario_id],
    );

    await cliente.query("COMMIT");

    notificarCancelacionCompleta({
      profesorNombre: reserva.profesor_nombre,
      profesorCorreo: reserva.profesor_correo,
      estudianteNombre: req.usuario.nombreCompleto,
      estudianteCorreo: req.usuario.correo,
      idioma: reserva.idioma_nombre,
      fechaInicio: reserva.fecha_inicio,
      fechaFin: reserva.fecha_fin,
    }).catch((err) => {
      console.error(
        "Aviso: reserva cancelada, pero falló el correo de aviso:",
        err.message,
      );
    });

    return res.json({
      ok: true,
      mensaje:
        "Clase cancelada correctamente. El horario fue liberado y se notificó al profesor y al administrador.",
    });
  } catch (error) {
    await cliente.query("ROLLBACK");
    console.error("Error al cancelar reserva:", error.message);
    return res
      .status(500)
      .json({ ok: false, error: "No se pudo cancelar la clase." });
  } finally {
    cliente.release();
  }
}
