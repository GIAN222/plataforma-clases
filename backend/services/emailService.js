import nodemailer from "nodemailer";
import dotenv from "dotenv";

dotenv.config();

const smtpConfigurado = Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);

const transporter = smtpConfigurado
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port: Number(process.env.SMTP_PORT) || 465,
      secure: Number(process.env.SMTP_PORT || 465) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    })
  : null;

function escaparHtml(texto = "") {
  return String(texto)
    .replace(/&/g, "&")
    .replace(/</g, "<")
    .replace(/>/g, ">")
    .replace(/"/g, '"')
    .replace(/'/g, "");
}

function formatearFechaColombia(fecha) {
  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "America/Bogota",
  }).format(new Date(fecha));
}

async function enviarCorreo({ para, asunto, html, etiquetaSimulada }) {
  if (!para) return;

  if (!transporter) {
    console.log(
      `\n========== CORREO SIMULADO (${etiquetaSimulada}) ==========`,
    );
    console.log(`Para: ${para}`);
    console.log(`Asunto: ${asunto}`);
    console.log(
      "==============================================================\n",
    );
    return;
  }

  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: para,
    subject: asunto,
    html,
  });
}

export async function enviarCorreoRecuperacion({
  para,
  nombre,
  enlaceRecuperacion,
}) {
  const asunto = "Restablecimiento de contraseña - Academia Lingua";
  const html = `
    <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 600px; margin: auto;">
      <h2 style="color: #1E3A5F;">Solicitud de restablecimiento de contraseña</h2>
      <p>Hola <strong>${escaparHtml(nombre)}</strong>,</p>
      <p>Recibimos una solicitud para crear una nueva contraseña en tu cuenta. Haz clic en el siguiente botón (válido por <strong>15 minutos</strong>):</p>
      <p style="margin: 24px 0;">
        <a href="${escaparHtml(enlaceRecuperacion)}" style="background-color: #1E3A5F; color: #ffffff; padding: 12px 20px; text-decoration: none; border-radius: 6px; font-weight: bold;">
          Crear nueva contraseña
        </a>
      </p>
      <p style="font-size: 13px; color: #475569;">Si no solicitaste este cambio, puedes ignorar este mensaje con total seguridad.</p>
    </div>
  `;

  if (!transporter) {
    console.log("\n========== CORREO SIMULADO (RECUPERACIÓN) ==========");
    console.log(`Para: ${para}`);
    console.log(`Enlace seguro: ${enlaceRecuperacion}`);
    console.log("====================================================\n");
    return;
  }

  await enviarCorreo({ para, asunto, html, etiquetaSimulada: "RECUPERACIÓN" });
}

export async function notificarReservaCompleta({
  profesorNombre,
  profesorCorreo,
  estudianteNombre,
  estudianteCorreo,
  idioma,
  fechaInicio,
  fechaFin,
  enlaceMeet,
}) {
  const destinoAdmin = process.env.ADMIN_EMAIL;
  const inicioTexto = formatearFechaColombia(fechaInicio);
  const finTexto = formatearFechaColombia(fechaFin);
  const meetSeguro = escaparHtml(enlaceMeet);

  const bloqueDetalles = `
    <ul style="line-height: 1.7;">
      <li><strong>Idioma:</strong> ${escaparHtml(idioma)}</li>
      <li><strong>Profesor:</strong> ${escaparHtml(profesorNombre)} (${escaparHtml(profesorCorreo)})</li>
      <li><strong>Estudiante:</strong> ${escaparHtml(estudianteNombre)} (${escaparHtml(estudianteCorreo)})</li>
      <li><strong>Inicio:</strong> ${escaparHtml(inicioTexto)}</li>
      <li><strong>Fin:</strong> ${escaparHtml(finTexto)}</li>
    </ul>
    <p style="margin: 24px 0;">
      <a href="${meetSeguro}" style="background-color: #047857; color: #ffffff; padding: 12px 20px; text-decoration: none; border-radius: 6px; font-weight: bold;">
        Unirse a la clase en Google Meet
      </a>
    </p>
    <p style="font-size: 13px; color: #475569;">
      Enlace directo: <a href="${meetSeguro}">${meetSeguro}</a>
    </p>
  `;

  const envios = [
    {
      para: estudianteCorreo,
      asunto: `Clase confirmada: ${idioma} con ${profesorNombre}`,
      etiquetaSimulada: "RESERVA - ESTUDIANTE",
      html: `
        <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 600px; margin: auto;">
          <h2 style="color: #1E3A5F;">¡Tu clase ha sido confirmada!</h2>
          <p>Hola <strong>${escaparHtml(estudianteNombre)}</strong>, tu reserva quedó registrada con éxito:</p>
          ${bloqueDetalles}
          <p style="font-size: 12px; color: #64748b;">
            Recuerda que si necesitas cancelar esta clase, puedes hacerlo desde tu portal con al menos 24 horas de anticipación.
          </p>
        </div>
      `,
    },
    {
      para: profesorCorreo,
      asunto: `Nueva clase agendada: ${idioma} con ${estudianteNombre}`,
      etiquetaSimulada: "RESERVA - PROFESOR",
      html: `
        <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 600px; margin: auto;">
          <h2 style="color: #1E3A5F;">Tienes una nueva clase reservada</h2>
          <p>Hola <strong>${escaparHtml(profesorNombre)}</strong>, un estudiante ha apartado un horario de tu agenda:</p>
          ${bloqueDetalles}
        </div>
      `,
    },
    {
      para: destinoAdmin,
      asunto: `Nueva reserva: ${idioma} — ${profesorNombre} / ${estudianteNombre}`,
      etiquetaSimulada: "RESERVA - ADMIN",
      html: `
        <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 600px; margin: auto;">
          <h2 style="color: #1E3A5F;">Notificación de nueva reserva</h2>
          <p>Se ha confirmado una nueva clase en la plataforma:</p>
          ${bloqueDetalles}
        </div>
      `,
    },
  ];

  const resultados = await Promise.allSettled(
    envios.map((correo) => enviarCorreo(correo)),
  );
  resultados.forEach((res, idx) => {
    if (res.status === "rejected") {
      console.error(
        `Error enviando correo (${envios[idx].etiquetaSimulada}):`,
        res.reason?.message,
      );
    }
  });

  if (!transporter) {
    console.log(`Link Meet incluido en los 3 correos: ${enlaceMeet}\n`);
  }
}

export async function notificarCancelacionCompleta({
  profesorNombre,
  profesorCorreo,
  estudianteNombre,
  estudianteCorreo,
  idioma,
  fechaInicio,
  fechaFin,
}) {
  const destinoAdmin = process.env.ADMIN_EMAIL;
  const inicioTexto = formatearFechaColombia(fechaInicio);
  const finTexto = formatearFechaColombia(fechaFin);

  const bloqueDetalles = `
    <ul style="line-height: 1.7;">
      <li><strong>Idioma:</strong> ${escaparHtml(idioma)}</li>
      <li><strong>Profesor:</strong> ${escaparHtml(profesorNombre)} (${escaparHtml(profesorCorreo)})</li>
      <li><strong>Estudiante:</strong> ${escaparHtml(estudianteNombre)} (${escaparHtml(estudianteCorreo)})</li>
      <li><strong>Horario liberado:</strong> ${escaparHtml(inicioTexto)} – ${escaparHtml(finTexto)}</li>
    </ul>
  `;

  const envios = [
    {
      para: estudianteCorreo,
      asunto: `Clase cancelada: ${idioma} con ${profesorNombre}`,
      etiquetaSimulada: "CANCELACIÓN - ESTUDIANTE",
      html: `
        <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 600px; margin: auto;">
          <h2 style="color: #991b1b;">Cancelación confirmada</h2>
          <p>Hola <strong>${escaparHtml(estudianteNombre)}</strong>, confirmamos que tu clase fue cancelada correctamente:</p>
          ${bloqueDetalles}
        </div>
      `,
    },
    {
      para: profesorCorreo,
      asunto: `Clase cancelada por estudiante: ${idioma} (${estudianteNombre})`,
      etiquetaSimulada: "CANCELACIÓN - PROFESOR",
      html: `
        <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 600px; margin: auto;">
          <h2 style="color: #991b1b;">Una clase fue cancelada</h2>
          <p>Hola <strong>${escaparHtml(profesorNombre)}</strong>, el estudiante canceló la siguiente clase con más de 24 horas de anticipación. El bloque volvió a quedar disponible en tu agenda:</p>
          ${bloqueDetalles}
        </div>
      `,
    },
    {
      para: destinoAdmin,
      asunto: `Cancelación registrada: ${idioma} — ${estudianteNombre}`,
      etiquetaSimulada: "CANCELACIÓN - ADMIN",
      html: `
        <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 600px; margin: auto;">
          <h2 style="color: #991b1b;">Aviso de cancelación de clase</h2>
          <p>Un estudiante canceló una reserva cumpliendo la regla de 24 horas. El horario fue liberado automáticamente:</p>
          ${bloqueDetalles}
        </div>
      `,
    },
  ];

  const resultados = await Promise.allSettled(
    envios.map((correo) => enviarCorreo(correo)),
  );
  resultados.forEach((res, idx) => {
    if (res.status === "rejected") {
      console.error(
        `Error enviando correo (${envios[idx].etiquetaSimulada}):`,
        res.reason?.message,
      );
    }
  });
}
