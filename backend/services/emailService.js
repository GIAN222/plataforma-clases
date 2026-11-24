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

export async function enviarCorreoRecuperacion({
  para,
  nombre,
  enlaceRecuperacion,
}) {
  const asunto = "Restablecimiento de contraseña - Plataforma Académica";
  const html = `
    <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 600px; margin: auto;">
      <h2 style="color: #1E3A5F;">Solicitud de restablecimiento de contraseña</h2>
      <p>Hola <strong>${escaparHtml(nombre)}</strong>,</p>
      <p>Recibimos una solicitud para crear una nueva contraseña en tu cuenta. Haz clic en el siguiente botón (válido por <strong>15 minutos</strong>):</p>
      <p style="margin: 24px 0;">
        <a href="${enlaceRecuperacion}" style="background-color: #1E3A5F; color: #ffffff; padding: 12px 20px; text-decoration: none; border-radius: 6px; font-weight: bold;">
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

  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: para,
    subject: asunto,
    html,
  });
}

export async function notificarReservaAdmin({
  profesorNombre,
  estudianteNombre,
  estudianteCorreo,
  idioma,
  fechaInicio,
  fechaFin,
}) {
  const destinoAdmin = process.env.ADMIN_EMAIL;
  if (!destinoAdmin) return;

  const formatoFecha = new Intl.DateTimeFormat("es-CO", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "America/Bogota",
  });

  const inicioTexto = formatoFecha.format(new Date(fechaInicio));
  const finTexto = formatoFecha.format(new Date(fechaFin));

  const asunto = `Nueva clase apartada: ${idioma} - ${profesorNombre}`;
  const html = `
    <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 600px; margin: auto;">
      <h2 style="color: #1E3A5F;">Notificación de nueva reserva</h2>
      <p>Se ha apartado un nuevo horario en la plataforma:</p>
      <ul>
        <li><strong>Estudiante:</strong> ${escaparHtml(estudianteNombre)} (${escaparHtml(estudianteCorreo)})</li>
        <li><strong>Profesor:</strong> ${escaparHtml(profesorNombre)}</li>
        <li><strong>Idioma:</strong> ${escaparHtml(idioma)}</li>
        <li><strong>Inicio:</strong> ${escaparHtml(inicioTexto)}</li>
        <li><strong>Fin:</strong> ${escaparHtml(finTexto)}</li>
      </ul>
    </div>
  `;

  if (!transporter) {
    console.log("\n========== CORREO SIMULADO (AVISO AL ADMIN) ==========");
    console.log(`Para Admin: ${destinoAdmin}`);
    console.log(
      `Estudiante: ${estudianteNombre} | Profesor: ${profesorNombre} | Idioma: ${idioma}`,
    );
    console.log(`Horario: ${inicioTexto} -> ${finTexto}`);
    console.log("======================================================\n");
    return;
  }

  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: destinoAdmin,
    subject: asunto,
    html,
  });
}
