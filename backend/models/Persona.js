export class Persona {
  constructor({
    id = null,
    nombreCompleto,
    correo,
    passwordHash = null,
    rol,
    idiomaId = null,
    activo = true,
  }) {
    if (!nombreCompleto || nombreCompleto.trim().length < 3) {
      throw new Error("El nombre completo debe tener al menos 3 caracteres.");
    }
    if (!correo || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
      throw new Error("El correo electrónico no tiene un formato válido.");
    }

    this.id = id;
    this.nombreCompleto = nombreCompleto.trim();
    this.correo = correo.trim().toLowerCase();
    this.passwordHash = passwordHash;
    this.rol = rol;
    this.idiomaId = idiomaId;
    this.activo = activo;
  }

  // Nunca expone el passwordHash hacia el frontend
  toPublicJSON() {
    return {
      id: this.id,
      nombreCompleto: this.nombreCompleto,
      correo: this.correo,
      rol: this.rol,
      idiomaId: this.idiomaId,
      activo: this.activo,
    };
  }
}
