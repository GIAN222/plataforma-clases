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

async function inicializarBotonWhatsApp() {
  if (window.location.pathname.includes("admin.html")) return;

  try {
    const { whatsappUrl } = await apiFetch("/api/config");
    if (!whatsappUrl || !/^https:\/\/wa\.me\/\d+/.test(whatsappUrl)) return;

    const enlace = document.createElement("a");
    enlace.href = whatsappUrl;
    enlace.target = "_blank";
    enlace.rel = "noopener noreferrer";
    enlace.setAttribute(
      "aria-label",
      "Contactar al administrador por WhatsApp sobre tarifas y pagos",
    );
    enlace.className =
      "fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-[#15803D] hover:bg-[#166534] text-white px-4 py-3 text-sm font-semibold shadow-lg transition-transform hover:scale-105";

    enlace.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="w-5 h-5 shrink-0" aria-hidden="true">
        <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2m5.81 14.08c-.24.68-1.42 1.3-1.97 1.38-.51.08-1.15.11-1.85-.11-.43-.14-.98-.32-1.68-.62-2.95-1.27-4.88-4.24-5.03-4.44-.15-.2-1.2-1.6-1.2-3.05 0-1.45.76-2.16 1.03-2.46.27-.3.59-.37.79-.37.2 0 .39 0 .56.01.18.01.42-.07.66.5.24.59.83 2.04.9 2.19.07.15.12.32.02.52-.1.2-.15.32-.29.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.05 1.13 1.01 2.09 1.32 2.39 1.47.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.39-.25.66-.15.27.1 1.72.81 2.01.96.3.15.49.22.56.34.07.12.07.72-.17 1.4"/>
      </svg>
      <span>Tarifas y pagos</span>
    `;

    document.body.appendChild(enlace);
  } catch {
    // Si no hay WhatsApp configurado, no se muestra el botón
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", inicializarBotonWhatsApp);
} else {
  inicializarBotonWhatsApp();
}
