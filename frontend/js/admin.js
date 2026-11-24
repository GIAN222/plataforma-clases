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

  // Poblar meses y años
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
  }

  async function cargarConsolidado() {
    ocultarAlerta(alerta);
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
          '<tr><td colspan="5" class="px-4 py-6 text-center text-slate-500">No hay clases reservadas con los filtros seleccionados.</td></tr>';
        return;
      }

      tbody.innerHTML = reservas
        .map(
          (r) => `
          <tr class="hover:bg-slate-50">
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
            <td class="px-4 py-3">
              <span class="inline-block rounded-full bg-emerald-100 text-emerald-900 px-2.5 py-0.5 text-xs font-semibold">
                ${escaparHTML(r.estado)}
              </span>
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
      cargarConsolidado();
    });

  document.getElementById("btn-limpiar-admin").addEventListener("click", () => {
    selectMes.value = "";
    selectIdioma.value = "";
    selectProfesor.value = "";
    cargarConsolidado();
  });

  await cargarCatalogosFiltro();
  await cargarConsolidado();
}

iniciarPanelAdmin();
