import { Persona } from "./Persona.js";

export class Administrador extends Persona {
  constructor({
    id = null,
    nombreCompleto,
    correo,
    passwordHash = null,
    activo = true,
  }) {
    super({
      id,
      nombreCompleto,
      correo,
      passwordHash,
      rol: "ADMIN",
      idiomaId: null,
      activo,
    });
  }

  tieneAccesoGlobal() {
    return this.rol === "ADMIN" && this.activo;
  }
}
