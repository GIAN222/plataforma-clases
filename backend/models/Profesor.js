import { Persona } from "./Persona.js";

export class Profesor extends Persona {
  constructor({
    id = null,
    nombreCompleto,
    correo,
    passwordHash = null,
    idiomaId,
    activo = true,
  }) {
    if (!idiomaId) {
      throw new Error("Todo profesor debe tener asignado el idioma que dicta.");
    }

    super({
      id,
      nombreCompleto,
      correo,
      passwordHash,
      rol: "PROFESOR",
      idiomaId: Number(idiomaId),
      activo,
    });
  }

  static validarBloqueHorario(fechaInicio, fechaFin) {
    const inicio = new Date(fechaInicio);
    const fin = new Date(fechaFin);
    const ahora = new Date();

    if (Number.isNaN(inicio.getTime()) || Number.isNaN(fin.getTime())) {
      throw new Error("Las fechas del horario no son válidas.");
    }
    if (fin <= inicio) {
      throw new Error(
        "La hora de finalización debe ser posterior a la hora de inicio.",
      );
    }
    if (inicio <= ahora) {
      throw new Error("No se pueden publicar horarios en fechas pasadas.");
    }

    return { inicio, fin };
  }
}
