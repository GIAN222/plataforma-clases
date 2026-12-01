import {
  apiFetch,
  escaparHTML,
  formatearFechaHora,
  formatearSoloHora,
  mostrarAlerta,
  ocultarAlerta,
  verificarSesionYRol,
  cerrarSesion,
} from "./api.js";

const NOMBRES_MESES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

function esMeetSeguro(url = "") {
  return /^https:\/\/meet\.google\.com\/.+/i.test(url);
}

function renderBadgeEstado(estado) {
  if (estado === "CANCELADA") {
    return '<span class="inline-block rounded-full bg-red-100 text-red-900 px-2.5 py-0.5 text-xs font-semibold">CANCELADA</span>';
  }
  return `<span class="inline-block rounded-full bg-emerald-100 text-emerald-900 px-2.5 py-0.5 text-xs font-semibold">${escaparHTML(estado)}</span>`;
}

function renderBadgeRol(rol) {
  if (rol === "PROFESOR") {
    return '<span class="inline-block rounded-full bg-[#1E3A5F]/10 text-[#1E3A5F] px-2.5 py-0.5 text-xs font-semibold">PROFESOR</span>';
  }
  return '<span class="inline-block rounded-full bg-slate-100 text-slate-700 px-2.5 py-0.5 text-xs font-semibold">ESTUDIANTE</span>';
}

function renderEnlaceMeetCelda(enlaceMeet, estado) {
  if (estado === "CANCELADA") {
    return '<span class="text-xs text-slate-400">No aplica</span>';
  }
  if (!enlaceMeet || !esMeetSeguro(enlaceMeet)) {
    return '<span class="text-xs text-slate-400">Sin enlace</span>';
  }
  return `
    <a
      href="${escaparHTML(enlaceMeet)}"
      target="_blank"
      rel="noopener noreferrer"
      class="inline-flex items-center rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-2.5 py-1 text-xs font-semibold transition-colors"
    >
      Abrir Meet
    </a>`;
}

async function iniciarPanelAdmin() {
  const usuario = await verificarSesionYRol("ADMIN");
  if (!usuario) return;

  document.getElementById("nombre-usuario").textContent =
    usuario.nombreCompleto;
  document.getElementById("btn-logout").addEventListener("click", cerrarSesion);

  const alerta = document.getElementById("alerta-admin");
  const selectMes = document.getElementById("admin-mes");
  const selectAnio = document.getElementById("admin-anio");
  const selectIdioma = document.getElementById("admin-idioma");
  const selectProfesor = document.getElementById("admin-profesor");
  const selectFiltroRol = document.getElementById("admin-filtro-rol");
  const modalEliminar = document.getElementById("modal-eliminar-usuario");

  let usuarioAEliminar = null;

  const anioActual = new Date().getFullYear();
  selectMes.innerHTML =
    '<option value="">Todos los meses</option>' +
    NOMBRES_MESES.map(
      (m, idx) => `<option value="${idx + 1}">${m}</option>`,
    ).join("");

  selectAnio.innerHTML = [anioActual, anioActual + 1]
    .map(
      (a) =>
        `<option value="${a}" ${a === anioActual ? "selected" : ""}>${a}</option>`,
    )
    .join("");

  async function cargarCatalogosFiltro() {
    const [{ idiomas }, { profesores }] = await Promise.all([
      apiFetch("/api/idiomas"),
      apiFetch("/api/horarios/profesores"),
    ]);

    const idiomaPrevio = selectIdioma.value;
    const profesorPrevio = selectProfesor.value;

    selectIdioma.innerHTML =
      '<option value="">Todos los idiomas</option>' +
      idiomas
        .map((i) => `<option value="${i.id}">${escaparHTML(i.nombre)}</option>`)
        .join("");

    selectProfesor.innerHTML =
      '<option value="">Todos los profesores</option>' +
      profesores
        .map(
          (p) =>
            `<option value="${p.id}">${escaparHTML(p.nombre_completo)} (${escaparHTML(p.idioma_nombre)})</option>`,
        )
        .join("");

    if (idiomaPrevio) selectIdioma.value = idiomaPrevio;
    if (
      profesorPrevio &&
      selectProfesor.querySelector(`option[value="${profesorPrevio}"]`)
    ) {
      selectProfesor.value = profesorPrevio;
    }
  }

  async function cargarConsolidado() {
    const params = new URLSearchParams();
    if (selectMes.value) {
      params.set("mes", selectMes.value);
      params.set("anio", selectAnio.value);
    }
    if (selectIdioma.value) params.set("idiomaId", selectIdioma.value);
    if (selectProfesor.value) params.set("profesorId", selectProfesor.value);

    const tbody = document.getElementById("tabla-reservas-admin");

    try {
      const query = params.toString() ? `?${params.toString()}` : "";
      const { metricas, reservas } = await apiFetch(
        `/api/admin/reservas${query}`,
      );

      document.getElementById("metrica-profesores").textContent =
        metricas.total_profesores;
      document.getElementById("metrica-estudiantes").textContent =
        metricas.total_estudiantes;
      document.getElementById("metrica-reservas").textContent =
        metricas.total_reservas_confirmadas;
      document.getElementById("metrica-disponibles").textContent =
        metricas.horarios_libres_vigentes;
      document.getElementById("total-resultados-admin").textContent =
        `${reservas.length} ${reservas.length === 1 ? "registro" : "registros"}`;

      if (reservas.length === 0) {
        tbody.innerHTML =
          '<tr><td colspan="6" class="px-4 py-6 text-center text-slate-500">No hay clases reservadas con los filtros seleccionados.</td></tr>';
        return;
      }

      tbody.innerHTML = reservas
        .map(
          (r) => `
          <tr class="hover:bg-slate-50 ${r.estado === "CANCELADA" ? "opacity-70" : ""}">
            <td class="px-4 py-3 font-medium text-slate-900">
              ${escaparHTML(formatearFechaHora(r.fecha_inicio))} – ${escaparHTML(formatearSoloHora(r.fecha_fin))}
            </td>
            <td class="px-4 py-3">${escaparHTML(r.idioma_nombre)}</td>
            <td class="px-4 py-3">
              <div class="font-medium text-slate-900">${escaparHTML(r.profesor_nombre)}</div>
              <div class="text-xs text-slate-500">${escaparHTML(r.profesor_correo)}</div>
            </td>
            <td class="px-4 py-3">
              <div class="font-medium text-slate-900">${escaparHTML(r.estudiante_nombre)}</div>
              <div class="text-xs text-slate-500">${escaparHTML(r.estudiante_correo)}</div>
            </td>
            <td class="px-4 py-3">${renderEnlaceMeetCelda(r.enlace_meet, r.estado)}</td>
            <td class="px-4 py-3">${renderBadgeEstado(r.estado)}</td>
          </tr>`,
        )
        .join("");
    } catch (error) {
      mostrarAlerta(alerta, error.message, "error");
    }
  }

  async function cargarUsuarios() {
    const tbody = document.getElementById("tabla-usuarios-admin");
    const query = selectFiltroRol.value
      ? `?rol=${encodeURIComponent(selectFiltroRol.value)}`
      : "";

    try {
      const { usuarios } = await apiFetch(`/api/admin/usuarios${query}`);
      document.getElementById("total-usuarios-admin").textContent =
        `${usuarios.length} ${usuarios.length === 1 ? "perfil" : "perfiles"}`;

      if (usuarios.length === 0) {
        tbody.innerHTML =
          '<tr><td colspan="6" class="px-4 py-6 text-center text-slate-500">No hay perfiles registrados con este filtro.</td></tr>';
        return;
      }

      tbody.innerHTML = usuarios
        .map(
          (u) => `
          <tr class="hover:bg-slate-50">
            <td class="px-4 py-3 font-medium text-slate-900">${escaparHTML(u.nombre_completo)}</td>
            <td class="px-4 py-3 text-slate-600">${escaparHTML(u.correo)}</td>
            <td class="px-4 py-3">${renderBadgeRol(u.rol)}</td>
            <td class="px-4 py-3">${escaparHTML(u.idioma_nombre || "—")}</td>
            <td class="px-4 py-3 font-medium">${u.clases_activas}</td>
            <td class="px-4 py-3">
              <button
                type="button"
                data-eliminar-usuario-id="${u.id}"
                data-eliminar-usuario-nombre="${escaparHTML(u.nombre_completo)}"
                data-eliminar-usuario-rol="${escaparHTML(u.rol)}"
                class="rounded-md border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 px-2.5 py-1 text-xs font-semibold transition-colors"
              >
                Eliminar perfil
              </button>
            </td>
          </tr>`,
        )
        .join("");
    } catch (error) {
      mostrarAlerta(alerta, error.message, "error");
    }
  }

  document
    .getElementById("form-filtros-admin")
    .addEventListener("submit", (e) => {
      e.preventDefault();
      ocultarAlerta(alerta);
      cargarConsolidado();
    });

  document.getElementById("btn-limpiar-admin").addEventListener("click", () => {
    ocultarAlerta(alerta);
    selectMes.value = "";
    selectIdioma.value = "";
    selectProfesor.value = "";
    cargarConsolidado();
  });

  selectFiltroRol.addEventListener("change", () => {
    ocultarAlerta(alerta);
    cargarUsuarios();
  });

  document
    .getElementById("tabla-usuarios-admin")
    .addEventListener("click", (e) => {
      const btn = e.target.closest("[data-eliminar-usuario-id]");
      if (!btn) return;
      ocultarAlerta(alerta);

      const id = Number(btn.dataset.eliminarUsuarioId);
      const nombre = btn.dataset.eliminarUsuarioNombre;
      const rol = btn.dataset.eliminarUsuarioRol;

      usuarioAEliminar = { id, nombre, rol };
      document.getElementById("modal-detalle-eliminar-usuario").textContent =
        `¿Seguro que deseas eliminar el perfil de ${nombre} (${rol})? Esta acción no se puede deshacer.`;
      document.getElementById("modal-aviso-eliminar-usuario").textContent =
        rol === "PROFESOR"
          ? "Se eliminarán también sus horarios publicados y sus clases registradas."
          : "Si tenía clases futuras apartadas, esos horarios volverán a quedar disponibles para otros estudiantes.";

      modalEliminar.showModal();
    });

  document
    .getElementById("btn-cancelar-eliminar-usuario")
    .addEventListener("click", () => {
      usuarioAEliminar = null;
      modalEliminar.close();
    });

  document
    .getElementById("btn-confirmar-eliminar-usuario")
    .addEventListener("click", async () => {
      if (!usuarioAEliminar) return;
      const btnConfirmar = document.getElementById(
        "btn-confirmar-eliminar-usuario",
      );
      btnConfirmar.disabled = true;
      btnConfirmar.textContent = "Eliminando...";

      try {
        const res = await apiFetch(
          `/api/admin/usuarios/${usuarioAEliminar.id}`,
          {
            method: "DELETE",
          },
        );
        modalEliminar.close();
        mostrarAlerta(alerta, res.mensaje, "exito");
        await Promise.all([
          cargarCatalogosFiltro(),
          cargarConsolidado(),
          cargarUsuarios(),
        ]);
      } catch (error) {
        modalEliminar.close();
        mostrarAlerta(alerta, error.message, "error");
      } finally {
        usuarioAEliminar = null;
        btnConfirmar.disabled = false;
        btnConfirmar.textContent = "Sí, eliminar perfil";
      }
    });

  await Promise.all([
    cargarCatalogosFiltro(),
    cargarConsolidado(),
    cargarUsuarios(),
  ]);
}

iniciarPanelAdmin();
