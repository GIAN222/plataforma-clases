import {
  apiFetch,
  mostrarAlerta,
  ocultarAlerta,
  redirigirSegunRol,
} from "./api.js";

const alerta = document.getElementById("alerta-auth");
const barraTabs = document.getElementById("barra-tabs");

const tabs = {
  login: {
    btn: document.getElementById("tab-login"),
    panel: document.getElementById("panel-login"),
  },
  registro: {
    btn: document.getElementById("tab-registro"),
    panel: document.getElementById("panel-registro"),
  },
  recuperar: {
    btn: document.getElementById("tab-recuperar"),
    panel: document.getElementById("panel-recuperar"),
  },
};

const panelRestablecer = document.getElementById("panel-restablecer");
const selectRol = document.getElementById("reg-rol");
const selectIdioma = document.getElementById("reg-idioma");
const labelIdioma = document.getElementById("label-reg-idioma");

function activarTab(nombreActivo) {
  ocultarAlerta(alerta);
  panelRestablecer.classList.add("hidden");
  barraTabs.classList.remove("hidden");

  for (const [clave, elemento] of Object.entries(tabs)) {
    const activo = clave === nombreActivo;
    elemento.btn.setAttribute("aria-selected", String(activo));
    elemento.panel.classList.toggle("hidden", !activo);

    if (activo) {
      elemento.btn.className =
        "py-2.5 text-sm font-semibold border-b-2 border-[#1E3A5F] text-[#1E3A5F]";
    } else {
      elemento.btn.className =
        "py-2.5 text-sm font-medium border-b-2 border-transparent text-slate-600 hover:text-[#1E3A5F]";
    }
  }
}

async function cargarIdiomas() {
  try {
    const { idiomas } = await apiFetch("/api/idiomas");
    selectIdioma.innerHTML =
      '<option value="">Selecciona un idioma...</option>';
    for (const idioma of idiomas) {
      const opcion = document.createElement("option");
      opcion.value = idioma.id;
      opcion.textContent = idioma.nombre;
      selectIdioma.appendChild(opcion);
    }
  } catch (error) {
    mostrarAlerta(alerta, "No se pudo cargar la lista de idiomas.", "error");
  }
}

function actualizarRequisitoIdioma() {
  const esProfesor = selectRol.value === "PROFESOR";
  selectIdioma.required = esProfesor;
  labelIdioma.textContent = esProfesor
    ? "Idioma que dictas (obligatorio para profesores)"
    : "Idioma de interés (opcional para estudiantes)";
}

async function inicializar() {
  await cargarIdiomas();
  actualizarRequisitoIdioma();

  const parametros = new URLSearchParams(window.location.search);
  const resetToken = parametros.get("resetToken");

  if (resetToken) {
    // Modo restablecimiento desde enlace de correo
    barraTabs.classList.add("hidden");
    Object.values(tabs).forEach((t) => t.panel.classList.add("hidden"));
    panelRestablecer.classList.remove("hidden");
    panelRestablecer.dataset.token = resetToken;
    return;
  }

  // Si ya hay una sesión activa, redirigir al panel correspondiente
  try {
    const { usuario } = await apiFetch("/api/auth/me");
    if (usuario?.rol) {
      redirigirSegunRol(usuario.rol);
    }
  } catch {
    // Sin sesión activa: permanece en index.html
  }
}

// Eventos de pestañas
tabs.login.btn.addEventListener("click", () => activarTab("login"));
tabs.registro.btn.addEventListener("click", () => activarTab("registro"));
tabs.recuperar.btn.addEventListener("click", () => activarTab("recuperar"));
selectRol.addEventListener("change", actualizarRequisitoIdioma);

document.getElementById("btn-volver-login").addEventListener("click", () => {
  window.history.replaceState({}, "", "/index.html");
  activarTab("login");
});

// Submit: Login
tabs.login.panel.addEventListener("submit", async (e) => {
  e.preventDefault();
  ocultarAlerta(alerta);
  const btn = document.getElementById("btn-login");
  btn.disabled = true;
  btn.textContent = "Verificando...";

  try {
    const correo = document.getElementById("login-correo").value.trim();
    const password = document.getElementById("login-password").value;

    const { usuario } = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { correo, password },
    });

    mostrarAlerta(
      alerta,
      `Bienvenido(a), ${usuario.nombreCompleto}. Redirigiendo...`,
      "exito",
    );
    setTimeout(() => redirigirSegunRol(usuario.rol), 500);
  } catch (error) {
    mostrarAlerta(alerta, error.message, "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Ingresar a la plataforma";
  }
});

// Submit: Registro
tabs.registro.panel.addEventListener("submit", async (e) => {
  e.preventDefault();
  ocultarAlerta(alerta);
  const btn = document.getElementById("btn-registro");
  btn.disabled = true;
  btn.textContent = "Creando cuenta...";

  try {
    const rol = selectRol.value;
    const nombreCompleto = document.getElementById("reg-nombre").value.trim();
    const correo = document.getElementById("reg-correo").value.trim();
    const idiomaId = selectIdioma.value ? Number(selectIdioma.value) : null;
    const password = document.getElementById("reg-password").value;

    const { usuario } = await apiFetch("/api/auth/registro", {
      method: "POST",
      body: { nombreCompleto, correo, password, rol, idiomaId },
    });

    mostrarAlerta(
      alerta,
      "Cuenta creada con éxito. Ingresando a tu panel...",
      "exito",
    );
    setTimeout(() => redirigirSegunRol(usuario.rol), 600);
  } catch (error) {
    mostrarAlerta(alerta, error.message, "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Crear cuenta";
  }
});

// Submit: Solicitar recuperación de contraseña
tabs.recuperar.panel.addEventListener("submit", async (e) => {
  e.preventDefault();
  ocultarAlerta(alerta);
  const btn = document.getElementById("btn-recuperar");
  btn.disabled = true;
  btn.textContent = "Procesando...";

  try {
    const correo = document.getElementById("rec-correo").value.trim();
    const res = await apiFetch("/api/auth/recuperar", {
      method: "POST",
      body: { correo },
    });

    mostrarAlerta(alerta, res.mensaje, "exito");
    tabs.recuperar.panel.reset();
  } catch (error) {
    mostrarAlerta(alerta, error.message, "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Enviar enlace de recuperación";
  }
});

// Submit: Restablecer nueva contraseña
panelRestablecer.addEventListener("submit", async (e) => {
  e.preventDefault();
  ocultarAlerta(alerta);

  const nuevaPassword = document.getElementById("reset-password").value;
  const confirmar = document.getElementById("reset-confirmar").value;

  if (nuevaPassword !== confirmar) {
    mostrarAlerta(alerta, "Las contraseñas no coinciden.", "error");
    return;
  }

  const btn = document.getElementById("btn-restablecer");
  btn.disabled = true;
  btn.textContent = "Guardando...";

  try {
    const token = panelRestablecer.dataset.token;
    const res = await apiFetch("/api/auth/restablecer", {
      method: "POST",
      body: { token, nuevaPassword },
    });

    window.history.replaceState({}, "", "/index.html");
    activarTab("login");
    mostrarAlerta(alerta, res.mensaje, "exito");
  } catch (error) {
    mostrarAlerta(alerta, error.message, "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Guardar nueva contraseña";
  }
});

inicializar();
