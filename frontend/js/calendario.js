import {
  apiFetch,
  escaparHTML,
  formatearFechaHora,
  formatearSoloFecha,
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

function poblarSelectoresMesAnio(selectMes, selectAnio) {
  const hoy = new Date();
  const mesActual = hoy.getMonth() + 1;
  const anioActual = hoy.getFullYear();

  selectMes.innerHTML = NOMBRES_MESES.map(
    (nombre, idx) =>
      `<option value="${idx + 1}" ${idx + 1 === mesActual ? "selected" : ""}>${nombre}</option>`,
  ).join("");

  const anios = [anioActual, anioActual + 1];
  selectAnio.innerHTML = anios
    .map(
      (anio) =>
        `<option value="${anio}" ${anio === anioActual ? "selected" : ""}>${anio}</option>`,
    )
    .join("");
}

function construirISO(anio, mes, dia, horaStr) {
  const [hh, mm] = horaStr.split(":").map(Number);
  return new Date(anio, mes - 1, dia, hh, mm, 0).toISOString();
}

/* =========================================================================
   MÓDULO 1: PORTAL DEL PROFESOR
   ========================================================================= */
async function iniciarVistaProfesor() {
  const usuario = await verificarSesionYRol("PROFESOR");
  if (!usuario) return;

  document.getElementById("nombre-usuario").textContent =
    usuario.nombreCompleto;
  document.getElementById("idioma-usuario").textContent =
    usuario.idiomaNombre || "Sin idioma";
  document.getElementById("btn-logout").addEventListener("click", cerrarSesion);

  const alerta = document.getElementById("alerta-profesor");
  const genMes = document.getElementById("gen-mes");
  const genAnio = document.getElementById("gen-anio");
  const filtroMes = document.getElementById("filtro-mes-prof");
  const filtroAnio = document.getElementById("filtro-anio-prof");

  poblarSelectoresMesAnio(genMes, genAnio);
  poblarSelectoresMesAnio(filtroMes, filtroAnio);

  // Fecha mínima sugerida para horario puntual: mañana
  const manana = new Date(Date.now() + 24 * 60 * 60 * 1000);
  document.getElementById("fecha-unica").value = manana
    .toISOString()
    .split("T")[0];

  async function cargarAgendaMensual() {
    const mes = filtroMes.value;
    const anio = filtroAnio.value;
    const tbodyClases = document.getElementById("lista-clases-prof");
    const contLibres = document.getElementById("lista-libres-prof");

    try {
      const { disponibles, clasesProgramadas } = await apiFetch(
        `/api/horarios/profesor/agenda?mes=${mes}&anio=${anio}`,
      );

      document.getElementById("contador-clases-prof").textContent =
        `${clasesProgramadas.length} ${clasesProgramadas.length === 1 ? "clase" : "clases"}`;
      document.getElementById("contador-libres-prof").textContent =
        `${disponibles.length} ${disponibles.length === 1 ? "libre" : "libres"}`;

      if (clasesProgramadas.length === 0) {
        tbodyClases.innerHTML =
          '<tr><td colspan="5" class="px-4 py-6 text-center text-slate-500">No tienes clases reservadas para este mes.</td></tr>';
      } else {
        tbodyClases.innerHTML = clasesProgramadas
          .map(
            (c) => `
            <tr class="hover:bg-slate-50">
              <td class="px-4 py-3 font-medium text-slate-900">
                ${escaparHTML(formatearFechaHora(c.fecha_inicio))} – ${escaparHTML(formatearSoloHora(c.fecha_fin))}
              </td>
              <td class="px-4 py-3">${escaparHTML(c.estudiante_nombre)}</td>
              <td class="px-4 py-3 text-slate-600">${escaparHTML(c.estudiante_correo)}</td>
              <td class="px-4 py-3">${escaparHTML(c.idioma_nombre)}</td>
              <td class="px-4 py-3">
                <span class="inline-block rounded-full bg-emerald-100 text-emerald-900 px-2.5 py-0.5 text-xs font-semibold">
                  ${escaparHTML(c.estado_reserva)}
                </span>
              </td>
            </tr>`,
          )
          .join("");
      }

      if (disponibles.length === 0) {
        contLibres.innerHTML =
          '<p class="text-sm text-slate-500 col-span-full">No tienes horarios libres publicados en este mes.</p>';
      } else {
        contLibres.innerHTML = disponibles
          .map(
            (h) => `
            <div class="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <div class="text-xs">
                <p class="font-semibold text-slate-800">${escaparHTML(formatearFechaHora(h.fecha_inicio))}</p>
                <p class="text-slate-600">Hasta ${escaparHTML(formatearSoloHora(h.fecha_fin))}</p>
              </div>
              <button
                type="button"
                data-eliminar-id="${h.id}"
                aria-label="Eliminar horario disponible"
                class="text-xs font-semibold text-red-700 hover:bg-red-50 px-2.5 py-1.5 rounded-md border border-red-200 transition-colors"
              >
                Eliminar
              </button>
            </div>`,
          )
          .join("");
      }
    } catch (error) {
      mostrarAlerta(alerta, error.message, "error");
    }
  }

  // Delegación para eliminar horario libre
  document
    .getElementById("lista-libres-prof")
    .addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-eliminar-id]");
      if (!btn) return;

      ocultarAlerta(alerta);
      btn.disabled = true;
      try {
        const id = btn.dataset.eliminarId;
        const res = await apiFetch(`/api/horarios/profesor/${id}`, {
          method: "DELETE",
        });
        mostrarAlerta(alerta, res.mensaje, "exito");
        await cargarAgendaMensual();
      } catch (error) {
        mostrarAlerta(alerta, error.message, "error");
        btn.disabled = false;
      }
    });

  // Publicar horario puntual
  document
    .getElementById("form-bloque-unico")
    .addEventListener("submit", async (e) => {
      e.preventDefault();
      ocultarAlerta(alerta);
      const btn = document.getElementById("btn-publicar-unico");
      btn.disabled = true;

      try {
        const fecha = document.getElementById("fecha-unica").value;
        const horaInicio = document.getElementById("hora-inicio-unica").value;
        const horaFin = document.getElementById("hora-fin-unica").value;

        const [anio, mes, dia] = fecha.split("-").map(Number);
        const fechaInicio = construirISO(anio, mes, dia, horaInicio);
        const fechaFin = construirISO(anio, mes, dia, horaFin);

        const res = await apiFetch("/api/horarios/profesor", {
          method: "POST",
          body: { horarios: [{ fechaInicio, fechaFin }] },
        });

        mostrarAlerta(alerta, res.mensaje, "exito");
        filtroMes.value = String(mes);
        filtroAnio.value = String(anio);
        await cargarAgendaMensual();
      } catch (error) {
        mostrarAlerta(alerta, error.message, "error");
      } finally {
        btn.disabled = false;
      }
    });

  // Generador mensual de bloques
  document
    .getElementById("form-generador-mensual")
    .addEventListener("submit", async (e) => {
      e.preventDefault();
      ocultarAlerta(alerta);

      const diasSeleccionados = Array.from(
        document.querySelectorAll('input[name="gen-dias"]:checked'),
      ).map((el) => Number(el.value));

      if (diasSeleccionados.length === 0) {
        mostrarAlerta(
          alerta,
          "Selecciona al menos un día de la semana.",
          "error",
        );
        return;
      }

      const mes = Number(genMes.value);
      const anio = Number(genAnio.value);
      const [hIni, mIni] = document
        .getElementById("gen-hora-inicio")
        .value.split(":")
        .map(Number);
      const [hFin, mFin] = document
        .getElementById("gen-hora-fin")
        .value.split(":")
        .map(Number);
      const duracion = Number(document.getElementById("gen-duracion").value);

      const inicioMin = hIni * 60 + mIni;
      const finMin = hFin * 60 + mFin;

      if (finMin - inicioMin < duracion) {
        mostrarAlerta(
          alerta,
          "La franja horaria debe ser igual o mayor a la duración de la clase.",
          "error",
        );
        return;
      }

      const totalDiasMes = new Date(anio, mes, 0).getDate();
      const ahora = new Date();
      const bloques = [];

      for (let dia = 1; dia <= totalDiasMes; dia++) {
        const fechaBase = new Date(anio, mes - 1, dia);
        if (!diasSeleccionados.includes(fechaBase.getDay())) continue;

        for (
          let cursor = inicioMin;
          cursor + duracion <= finMin;
          cursor += duracion
        ) {
          const inicio = new Date(
            anio,
            mes - 1,
            dia,
            Math.floor(cursor / 60),
            cursor % 60,
            0,
          );
          const fin = new Date(
            anio,
            mes - 1,
            dia,
            Math.floor((cursor + duracion) / 60),
            (cursor + duracion) % 60,
            0,
          );
          if (inicio > ahora) {
            bloques.push({
              fechaInicio: inicio.toISOString(),
              fechaFin: fin.toISOString(),
            });
          }
        }
      }

      if (bloques.length === 0) {
        mostrarAlerta(
          alerta,
          "No quedaron bloques futuros en ese mes con los criterios elegidos.",
          "info",
        );
        return;
      }

      if (bloques.length > 100) {
        mostrarAlerta(
          alerta,
          `Se generarían ${bloques.length} bloques (máximo 100 por envío). Reduce días o franja horaria.`,
          "error",
        );
        return;
      }

      const btn = document.getElementById("btn-generar-mensual");
      btn.disabled = true;
      btn.textContent = "Publicando...";

      try {
        const res = await apiFetch("/api/horarios/profesor", {
          method: "POST",
          body: { horarios: bloques },
        });
        mostrarAlerta(alerta, res.mensaje, "exito");
        filtroMes.value = String(mes);
        filtroAnio.value = String(anio);
        await cargarAgendaMensual();
      } catch (error) {
        mostrarAlerta(alerta, error.message, "error");
      } finally {
        btn.disabled = false;
        btn.textContent = "Publicar bloques del mes";
      }
    });

  document
    .getElementById("btn-cargar-agenda")
    .addEventListener("click", cargarAgendaMensual);
  await cargarAgendaMensual();
}

/* =========================================================================
   MÓDULO 2: PORTAL DEL ESTUDIANTE
   ========================================================================= */
async function iniciarVistaEstudiante() {
  const usuario = await verificarSesionYRol("ESTUDIANTE");
  if (!usuario) return;

  document.getElementById("nombre-usuario").textContent =
    usuario.nombreCompleto;
  document.getElementById("btn-logout").addEventListener("click", cerrarSesion);

  const alerta = document.getElementById("alerta-estudiante");
  const filtroIdioma = document.getElementById("filtro-idioma-est");
  const filtroMes = document.getElementById("filtro-mes-est");
  const filtroAnio = document.getElementById("filtro-anio-est");
  const listaProfesores = document.getElementById("lista-profesores");
  const listaHorarios = document.getElementById("lista-horarios-disponibles");
  const modal = document.getElementById("modal-confirmar-reserva");

  poblarSelectoresMesAnio(filtroMes, filtroAnio);

  let profesorSeleccionado = null;
  let horarioPendiente = null;

  async function cargarIdiomas() {
    const { idiomas } = await apiFetch("/api/idiomas");
    filtroIdioma.innerHTML =
      '<option value="">Todos los idiomas</option>' +
      idiomas
        .map(
          (i) =>
            `<option value="${i.id}" ${usuario.idiomaId === i.id ? "selected" : ""}>${escaparHTML(i.nombre)}</option>`,
        )
        .join("");
  }

  async function cargarProfesores() {
    const query = filtroIdioma.value ? `?idiomaId=${filtroIdioma.value}` : "";
    try {
      const { profesores } = await apiFetch(`/api/horarios/profesores${query}`);

      if (profesores.length === 0) {
        listaProfesores.innerHTML =
          '<p class="text-sm text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-4">No hay profesores registrados para este idioma todavía.</p>';
        return;
      }

      listaProfesores.innerHTML = profesores
        .map((p) => {
          const activo =
            profesorSeleccionado && profesorSeleccionado.id === p.id;
          return `
            <button
              type="button"
              role="listitem"
              data-profesor-id="${p.id}"
              data-profesor-nombre="${escaparHTML(p.nombre_completo)}"
              data-profesor-idioma="${escaparHTML(p.idioma_nombre)}"
              class="w-full text-left rounded-xl border p-4 transition-colors ${
                activo
                  ? "border-[#1E3A5F] bg-[#1E3A5F]/5 ring-2 ring-[#1E3A5F]"
                  : "border-slate-200 bg-white hover:border-[#1E3A5F]"
              }"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="font-semibold text-slate-900 text-sm">${escaparHTML(p.nombre_completo)}</span>
                <span class="text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                  p.horarios_libres > 0
                    ? "bg-emerald-100 text-emerald-900"
                    : "bg-slate-100 text-slate-600"
                }">
                  ${p.horarios_libres} libre(s)
                </span>
              </div>
              <p class="text-xs text-slate-600 mt-1">Idioma: <strong>${escaparHTML(p.idioma_nombre)}</strong></p>
            </button>`;
        })
        .join("");
    } catch (error) {
      mostrarAlerta(alerta, error.message, "error");
    }
  }

  async function cargarHorariosProfesor() {
    if (!profesorSeleccionado) return;

    document.getElementById("titulo-profesor-seleccionado").textContent =
      `Horarios disponibles — ${profesorSeleccionado.nombre}`;
    document.getElementById("subtitulo-profesor-seleccionado").textContent =
      `Idioma: ${profesorSeleccionado.idioma}. Haz clic en cualquier horario libre para apartarlo.`;

    listaHorarios.innerHTML =
      '<p class="text-sm text-slate-500">Consultando disponibilidad...</p>';

    try {
      const mes = filtroMes.value;
      const anio = filtroAnio.value;
      const { horarios } = await apiFetch(
        `/api/horarios/disponibles?profesorId=${profesorSeleccionado.id}&mes=${mes}&anio=${anio}`,
      );

      if (horarios.length === 0) {
        listaHorarios.innerHTML =
          '<p class="text-sm text-slate-600 bg-white border border-slate-200 rounded-lg p-4">No hay horarios libres con más de 24 horas de anticipación para este mes.</p>';
        return;
      }

      // Agrupar por fecha para una lectura mensual clara
      const agrupados = new Map();
      for (const h of horarios) {
        const diaTexto = formatearSoloFecha(h.fecha_inicio);
        if (!agrupados.has(diaTexto)) agrupados.set(diaTexto, []);
        agrupados.get(diaTexto).push(h);
      }

      let html = "";
      for (const [diaTexto, bloques] of agrupados.entries()) {
        html += `
          <div class="bg-white rounded-lg border border-slate-200 p-4">
            <h4 class="text-xs font-bold uppercase tracking-wide text-[#1E3A5F] mb-3 capitalize">
              ${escaparHTML(diaTexto)}
            </h4>
            <div class="flex flex-wrap gap-2">
              ${bloques
                .map((b) => {
                  const rango = `${formatearSoloHora(b.fecha_inicio)} – ${formatearSoloHora(b.fecha_fin)}`;
                  const descripcion = `${diaTexto}, ${rango}`;
                  return `
                    <button
                      type="button"
                      data-reservar-id="${b.id}"
                      data-horario-texto="${escaparHTML(descripcion)}"
                      class="rounded-lg bg-[#047857] hover:bg-[#065f46] text-white text-xs font-semibold px-3.5 py-2 transition-colors shadow-sm"
                    >
                      ${escaparHTML(rango)}
                    </button>`;
                })
                .join("")}
            </div>
          </div>`;
      }

      listaHorarios.innerHTML = html;
    } catch (error) {
      mostrarAlerta(alerta, error.message, "error");
    }
  }

  async function cargarMisReservas() {
    const tbody = document.getElementById("lista-mis-reservas");
    try {
      const { reservas } = await apiFetch("/api/reservas/mias");
      document.getElementById("contador-mis-reservas").textContent =
        `${reservas.length} ${reservas.length === 1 ? "clase" : "clases"}`;

      if (reservas.length === 0) {
        tbody.innerHTML =
          '<tr><td colspan="4" class="px-4 py-6 text-center text-slate-500">Aún no has apartado ninguna clase.</td></tr>';
        return;
      }

      tbody.innerHTML = reservas
        .map(
          (r) => `
          <tr class="hover:bg-slate-50">
            <td class="px-4 py-3 font-medium text-slate-900">
              ${escaparHTML(formatearFechaHora(r.fecha_inicio))} – ${escaparHTML(formatearSoloHora(r.fecha_fin))}
            </td>
            <td class="px-4 py-3">${escaparHTML(r.profesor_nombre)}</td>
            <td class="px-4 py-3">${escaparHTML(r.idioma_nombre)}</td>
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

  // Selección de profesor
  listaProfesores.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-profesor-id]");
    if (!btn) return;
    ocultarAlerta(alerta);

    profesorSeleccionado = {
      id: Number(btn.dataset.profesorId),
      nombre: btn.dataset.profesorNombre,
      idioma: btn.dataset.profesorIdioma,
    };

    await cargarProfesores();
    await cargarHorariosProfesor();
  });

  // Clic en un horario libre -> abrir modal accesible
  listaHorarios.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-reservar-id]");
    if (!btn || !profesorSeleccionado) return;

    horarioPendiente = Number(btn.dataset.reservarId);
    document.getElementById("modal-detalle-reserva").textContent =
      `¿Deseas apartar tu clase de ${profesorSeleccionado.idioma} con ${profesorSeleccionado.nombre} el ${btn.dataset.horarioTexto}?`;
    modal.showModal();
  });

  document
    .getElementById("btn-cancelar-modal")
    .addEventListener("click", () => {
      horarioPendiente = null;
      modal.close();
    });

  document
    .getElementById("btn-confirmar-modal")
    .addEventListener("click", async () => {
      if (!horarioPendiente) return;
      const btnConfirmar = document.getElementById("btn-confirmar-modal");
      btnConfirmar.disabled = true;
      btnConfirmar.textContent = "Reservando...";

      try {
        const res = await apiFetch("/api/reservas", {
          method: "POST",
          body: { horarioId: horarioPendiente },
        });
        modal.close();
        mostrarAlerta(alerta, res.mensaje, "exito");
        await Promise.all([
          cargarProfesores(),
          cargarHorariosProfesor(),
          cargarMisReservas(),
        ]);
      } catch (error) {
        modal.close();
        mostrarAlerta(alerta, error.message, "error");
      } finally {
        horarioPendiente = null;
        btnConfirmar.disabled = false;
        btnConfirmar.textContent = "Sí, apartar horario";
      }
    });

  filtroIdioma.addEventListener("change", async () => {
    profesorSeleccionado = null;
    listaHorarios.innerHTML = "";
    document.getElementById("titulo-profesor-seleccionado").textContent =
      "2. Horarios disponibles";
    document.getElementById("subtitulo-profesor-seleccionado").textContent =
      "Haz clic en un profesor de la lista para ver sus horarios libres del mes y apartar tu clase.";
    await cargarProfesores();
  });

  filtroMes.addEventListener("change", cargarHorariosProfesor);
  filtroAnio.addEventListener("change", cargarHorariosProfesor);

  await cargarIdiomas();
  await Promise.all([cargarProfesores(), cargarMisReservas()]);
}

// Arranque según la vista cargada
const vista = document.body.dataset.vista;
if (vista === "profesor") {
  iniciarVistaProfesor();
} else if (vista === "estudiante") {
  iniciarVistaEstudiante();
}
