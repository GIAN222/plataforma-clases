import { Persona } from "./Persona.js";

export class Estudiante extends Persona {
  constructor({
    id = null,
    nombreCompleto,
    correo,
    passwordHash = null,
    idiomaId = null,
    activo = true,
  }) {
    super({
      id,
      nombreCompleto,
      correo,
      passwordHash,
      rol: "ESTUDIANTE",
      idiomaId: idiomaId ? Number(idiomaId) : null,
      activo,
    });
  }

  // Regla de negocio: reservar con al menos 24 horas de anticipación
  static cumpleAnticipacion24Horas(fechaInicioHorario) {
    const inicio = new Date(fechaInicioHorario);
    const limiteMinimo = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return inicio >= limiteMinimo;
  }
}
