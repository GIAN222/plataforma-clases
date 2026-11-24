export async function apiFetch(ruta, opciones = {}) {
  const configuracion = {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(opciones.headers || {}),
    },
    ...opciones,
  };

  if (configuracion.body && typeof configuracion.body !== "string") {
    configuracion.body = JSON.stringify(configuracion.body);
  }

  const respuesta = await fetch(ruta, configuracion);
  let datos = {};

  try {
    datos = await respuesta.json();
  } catch {
    datos = { ok: false, error: "Respuesta inesperada del servidor." };
  }

  if (!respuesta.ok) {
    const error = new Error(datos.error || "Ocurrió un error en la solicitud.");
    error.status = respuesta.status;
    throw error;
  }

  return datos;
}

export function escaparHTML(texto = "") {
  return String(texto)
    .replace(/&/g, "&")
    .replace(/</g, "<")
    .replace(/>/g, ">")
    .replace(/"/g, '"')
    .replace(/'/g, "");
}

export function formatearFechaHora(isoString) {
  const fecha = new Date(isoString);
  return new Intl.DateTimeFormat("es-CO", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "America/Bogota",
  }).format(fecha);
}

export function formatearSoloHora(isoString) {
  const fecha = new Date(isoString);
  return new Intl.DateTimeFormat("es-CO", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "America/Bogota",
  }).format(fecha);
}

export function formatearSoloFecha(isoString) {
  const fecha = new Date(isoString);
  return new Intl.DateTimeFormat("es-CO", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "America/Bogota",
  }).format(fecha);
}

export function mostrarAlerta(contenedor, mensaje, tipo = "info") {
  if (!contenedor) return;

  const estilos = {
    exito: "bg-emerald-50 border-emerald-700 text-emerald-900",
    error: "bg-red-50 border-red-700 text-red-900",
    info: "bg-slate-100 border-[#1E3A5F] text-slate-800",
  };

  contenedor.className = `mb-5 rounded-lg border-l-4 p-4 text-sm font-medium ${estilos[tipo] || estilos.info}`;
  contenedor.textContent = mensaje;
  contenedor.classList.remove("hidden");
}

export function ocultarAlerta(contenedor) {
  if (!contenedor) return;
  contenedor.classList.add("hidden");
  contenedor.textContent = "";
}

export function redirigirSegunRol(rol) {
  const destinos = {
    ESTUDIANTE: "/estudiante.html",
    PROFESOR: "/profesor.html",
    ADMIN: "/admin.html",
  };
  window.location.href = destinos[rol] || "/index.html";
}

export async function verificarSesionYRol(rolEsperado) {
  try {
    const { usuario } = await apiFetch("/api/auth/me");
    if (rolEsperado && usuario.rol !== rolEsperado) {
      redirigirSegunRol(usuario.rol);
      return null;
    }
    return usuario;
  } catch {
    window.location.href = "/index.html";
    return null;
  }
}

export async function cerrarSesion() {
  try {
    await apiFetch("/api/auth/logout", { method: "POST" });
  } finally {
    window.location.href = "/index.html";
  }
}
