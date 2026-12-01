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

function obtenerIniciales(nombre = "") {
  const partes = String(nombre).trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "P";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

function esFotoSegura(url = "") {
  return (
    /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(url) ||
    /^https:\/\//i.test(url)
  );
}

function esMeetSeguro(url = "") {
  return /^https:\/\/meet\.google\.com\/.+/i.test(url);
}

function renderAvatarProfesor(
  nombre,
  fotoUrl,
  tamanoClase = "w-12 h-12 text-sm",
) {
  if (fotoUrl && esFotoSegura(fotoUrl)) {
    return `<img src="${escaparHTML(fotoUrl)}" alt="Foto de ${escaparHTML(nombre)}" class="${tamanoClase} rounded-full object-cover border border-slate-200 shrink-0" />`;
  }
  return `<div class="${tamanoClase} rounded-full bg-[#1E3A5F]/10 text-[#1E3A5F] font-bold flex items-center justify-center border border-[#1E3A5F]/20 shrink-0">${escaparHTML(obtenerIniciales(nombre))}</div>`;
}

function renderBadgeEstado(estado) {
  if (estado === "CANCELADA") {
    return '<span class="inline-block rounded-full bg-red-100 text-red-900 px-2.5 py-0.5 text-xs font-semibold">CANCELADA</span>';
  }
  return `<span class="inline-block rounded-full bg-emerald-100 text-emerald-900 px-2.5 py-0.5 text-xs font-semibold">${escaparHTML(estado)}</span>`;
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

function optimizarFotoArchivo(archivo) {
  return new Promise((resolve, reject) => {
    if (!archivo.type.startsWith("image/")) {
      reject(
        new Error("Selecciona una imagen válida en formato JPG, PNG o WebP."),
      );
      return;
    }

    const lector = new FileReader();
    lector.onerror = () =>
      reject(new Error("No se pudo leer la imagen seleccionada."));
    lector.onload = () => {
      const img = new Image();
      img.onerror = () =>
        reject(
          new Error("El archivo de imagen está dañado o no es compatible."),
        );
      img.onload = () => {
        const ladoMax = 320;
        const escala = Math.min(1, ladoMax / Math.max(img.width, img.height));
        const ancho = Math.max(1, Math.round(img.width * escala));
        const alto = Math.max(1, Math.round(img.height * escala));

        const canvas = document.createElement("canvas");
        canvas.width = ancho;
        canvas.height = alto;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, ancho, alto);

        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = lector.result;
    };
    lector.readAsDataURL(archivo);
  });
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

  // Elementos del perfil docente
  const previewFoto = document.getElementById("preview-foto-prof");
  const placeholderFoto = document.getElementById("placeholder-foto-prof");
  const inputFoto = document.getElementById("perfil-foto-input");
  const btnQuitarFoto = document.getElementById("btn-quitar-foto");
  const inputMeet = document.getElementById("perfil-meet");
  const inputResena = document.getElementById("perfil-resena");
  const contadorResena = document.getElementById("contador-resena");
  const badgeMeet = document.getElementById("estado-meet-badge");
  const avisoCandado = document.getElementById("aviso-candado-meet");
  const btnGenerarMensual = document.getElementById("btn-generar-mensual");
  const btnPublicarUnico = document.getElementById("btn-publicar-unico");

  placeholderFoto.textContent = obtenerIniciales(usuario.nombreCompleto);

  let fotoModificada = false;
  let fotoPendiente = null;

  function actualizarPreviewFoto(url) {
    if (url && esFotoSegura(url)) {
      previewFoto.src = url;
      previewFoto.classList.remove("hidden");
      placeholderFoto.classList.add("hidden");
      btnQuitarFoto.classList.remove("hidden");
    } else {
      previewFoto.src = "";
      previewFoto.classList.add("hidden");
      placeholderFoto.classList.remove("hidden");
      btnQuitarFoto.classList.add("hidden");
    }
  }

  function actualizarCandadoMeet(tieneMeet) {
    if (tieneMeet) {
      badgeMeet.textContent = "Meet configurado";
      badgeMeet.className =
        "text-xs font-semibold px-3 py-1 rounded-full bg-emerald-100 text-emerald-900";
      avisoCandado.classList.add("hidden");
      btnGenerarMensual.disabled = false;
      btnPublicarUnico.disabled = false;
    } else {
      badgeMeet.textContent = "Meet pendiente";
      badgeMeet.className =
        "text-xs font-semibold px-3 py-1 rounded-full bg-amber-100 text-amber-900";
      avisoCandado.classList.remove("hidden");
      btnGenerarMensual.disabled = true;
      btnPublicarUnico.disabled = true;
    }
  }

  function actualizarContadorResena() {
    contadorResena.textContent = `${inputResena.value.length} / 600`;
  }

  async function cargarPerfilDocente() {
    try {
      const { perfil } = await apiFetch("/api/horarios/profesor/perfil");
      inputMeet.value = perfil.enlace_meet || "";
      inputResena.value = perfil.resena || "";
      actualizarContadorResena();
      actualizarPreviewFoto(perfil.foto_url);
      actualizarCandadoMeet(Boolean(perfil.enlace_meet));
      fotoModificada = false;
      fotoPendiente = null;
    } catch (error) {
      mostrarAlerta(alerta, error.message, "error");
    }
  }

  inputResena.addEventListener("input", actualizarContadorResena);

  inputFoto.addEventListener("change", async (e) => {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    ocultarAlerta(alerta);

    try {
      const dataUrl = await optimizarFotoArchivo(archivo);
      fotoModificada = true;
      fotoPendiente = dataUrl;
      actualizarPreviewFoto(dataUrl);
    } catch (error) {
      mostrarAlerta(alerta, error.message, "error");
    } finally {
      inputFoto.value = "";
    }
  });

  btnQuitarFoto.addEventListener("click", () => {
    fotoModificada = true;
    fotoPendiente = null;
    actualizarPreviewFoto(null);
  });

  document
    .getElementById("form-perfil-profesor")
    .addEventListener("submit", async (e) => {
      e.preventDefault();
      ocultarAlerta(alerta);
      const btnGuardar = document.getElementById("btn-guardar-perfil");
      btnGuardar.disabled = true;
      btnGuardar.textContent = "Guardando...";

      try {
        const body = {
          enlaceMeet: inputMeet.value.trim(),
          resena: inputResena.value.trim(),
        };
        if (fotoModificada) {
          body.fotoUrl = fotoPendiente;
        }

        const res = await apiFetch("/api/horarios/profesor/perfil", {
          method: "PUT",
          body,
        });

        fotoModificada = false;
        fotoPendiente = null;
        actualizarPreviewFoto(res.perfil.foto_url);
        actualizarCandadoMeet(Boolean(res.perfil.enlace_meet));
        mostrarAlerta(alerta, res.mensaje, "exito");
      } catch (error) {
        mostrarAlerta(alerta, error.message, "error");
      } finally {
        btnGuardar.disabled = false;
        btnGuardar.textContent = "Guardar perfil docente";
      }
    });

  poblarSelectoresMesAnio(genMes, genAnio);
  poblarSelectoresMesAnio(filtroMes, filtroAnio);

  // Fecha mínima sugerida para horario puntual: pasado mañana (para cumplir > 24h)
  const sugerida = new Date(Date.now() + 48 * 60 * 60 * 1000);
  document.getElementById("fecha-unica").value = sugerida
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

      const confirmadas = clasesProgramadas.filter(
        (c) => c.estado_reserva === "CONFIRMADA",
      ).length;
      document.getElementById("contador-clases-prof").textContent =
        `${confirmadas} ${confirmadas === 1 ? "activa" : "activas"}`;
      document.getElementById("contador-libres-prof").textContent =
        `${disponibles.length} ${disponibles.length === 1 ? "libre" : "libres"}`;

      if (clasesProgramadas.length === 0) {
        tbodyClases.innerHTML =
          '<tr><td colspan="6" class="px-4 py-6 text-center text-slate-500">No tienes clases reservadas para este mes.</td></tr>';
      } else {
        tbodyClases.innerHTML = clasesProgramadas
          .map(
            (c) => `
            <tr class="hover:bg-slate-50 ${c.estado_reserva === "CANCELADA" ? "opacity-70" : ""}">
              <td class="px-4 py-3 font-medium text-slate-900">
                ${escaparHTML(formatearFechaHora(c.fecha_inicio))} – ${escaparHTML(formatearSoloHora(c.fecha_fin))}
              </td>
              <td class="px-4 py-3">${escaparHTML(c.estudiante_nombre)}</td>
              <td class="px-4 py-3 text-slate-600">${escaparHTML(c.estudiante_correo)}</td>
              <td class="px-4 py-3">${escaparHTML(c.idioma_nombre)}</td>
              <td class="px-4 py-3">${renderEnlaceMeetCelda(c.enlace_meet, c.estado_reserva)}</td>
              <td class="px-4 py-3">${renderBadgeEstado(c.estado_reserva)}</td>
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
      btnPublicarUnico.disabled = true;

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
        btnPublicarUnico.disabled = !inputMeet.value.trim();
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

      btnGenerarMensual.disabled = true;
      btnGenerarMensual.textContent = "Publicando...";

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
        btnGenerarMensual.disabled = !inputMeet.value.trim();
        btnGenerarMensual.textContent = "Publicar bloques del mes";
      }
    });

  document
    .getElementById("btn-cargar-agenda")
    .addEventListener("click", cargarAgendaMensual);
  await Promise.all([cargarPerfilDocente(), cargarAgendaMensual()]);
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
  const perfilSeleccionado = document.getElementById(
    "perfil-profesor-seleccionado",
  );
  const listaHorarios = document.getElementById("lista-horarios-disponibles");
  const modalReserva = document.getElementById("modal-confirmar-reserva");
  const modalCancelacion = document.getElementById(
    "modal-confirmar-cancelacion",
  );

  poblarSelectoresMesAnio(filtroMes, filtroAnio);

  const mapaProfesores = new Map();
  let profesorSeleccionado = null;
  let horarioPendiente = null;
  let reservaACancelar = null;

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

  function renderPerfilProfesorSeleccionado(profesor) {
    if (!profesor) {
      perfilSeleccionado.classList.add("hidden");
      perfilSeleccionado.innerHTML = "";
      return;
    }

    const resenaTexto = profesor.resena
      ? escaparHTML(profesor.resena)
      : "Este profesor aún no ha agregado una reseña biográfica.";

    perfilSeleccionado.innerHTML = `
      <div class="flex items-start gap-4">
        ${renderAvatarProfesor(profesor.nombre_completo, profesor.foto_url, "w-16 h-16 text-lg")}
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <h4 class="font-semibold text-slate-900 text-sm">${escaparHTML(profesor.nombre_completo)}</h4>
            <span class="text-[11px] font-semibold bg-[#1E3A5F]/10 text-[#1E3A5F] px-2 py-0.5 rounded-full">
              ${escaparHTML(profesor.idioma_nombre)}
            </span>
          </div>
          <p class="text-xs text-slate-600 mt-1.5 leading-relaxed whitespace-pre-line">${resenaTexto}</p>
        </div>
      </div>
    `;
    perfilSeleccionado.classList.remove("hidden");
  }

  async function cargarProfesores() {
    const query = filtroIdioma.value ? `?idiomaId=${filtroIdioma.value}` : "";
    try {
      const { profesores } = await apiFetch(`/api/horarios/profesores${query}`);
      mapaProfesores.clear();
      for (const p of profesores) mapaProfesores.set(p.id, p);

      if (profesorSeleccionado && mapaProfesores.has(profesorSeleccionado.id)) {
        profesorSeleccionado = mapaProfesores.get(profesorSeleccionado.id);
        renderPerfilProfesorSeleccionado(profesorSeleccionado);
      }

      if (profesores.length === 0) {
        listaProfesores.innerHTML =
          '<p class="text-sm text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-4">No hay profesores registrados para este idioma todavía.</p>';
        return;
      }

      listaProfesores.innerHTML = profesores
        .map((p) => {
          const activo =
            profesorSeleccionado && profesorSeleccionado.id === p.id;
          const resumen = p.resena
            ? `<p class="text-xs text-slate-600 mt-2 line-clamp-2">${escaparHTML(p.resena)}</p>`
            : '<p class="text-xs text-slate-400 italic mt-2">Sin reseña disponible aún.</p>';

          return `
            <button
              type="button"
              role="listitem"
              data-profesor-id="${p.id}"
              class="w-full text-left rounded-xl border p-4 transition-colors ${
                activo
                  ? "border-[#1E3A5F] bg-[#1E3A5F]/5 ring-2 ring-[#1E3A5F]"
                  : "border-slate-200 bg-white hover:border-[#1E3A5F]"
              }"
            >
              <div class="flex items-start gap-3">
                ${renderAvatarProfesor(p.nombre_completo, p.foto_url, "w-12 h-12 text-sm")}
                <div class="min-w-0 flex-1">
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-semibold text-slate-900 text-sm truncate">${escaparHTML(p.nombre_completo)}</span>
                    <span class="text-xs font-semibold px-2.5 py-0.5 rounded-full shrink-0 ${
                      p.horarios_libres > 0
                        ? "bg-emerald-100 text-emerald-900"
                        : "bg-slate-100 text-slate-600"
                    }">
                      ${p.horarios_libres} libre(s)
                    </span>
                  </div>
                  <p class="text-xs text-slate-600 mt-0.5">Idioma: <strong>${escaparHTML(p.idioma_nombre)}</strong></p>
                  ${resumen}
                </div>
              </div>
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
      `Horarios disponibles — ${profesorSeleccionado.nombre_completo}`;
    document.getElementById("subtitulo-profesor-seleccionado").textContent =
      `Idioma: ${profesorSeleccionado.idioma_nombre}. Haz clic en cualquier horario libre para apartarlo.`;

    renderPerfilProfesorSeleccionado(profesorSeleccionado);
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
      const activas = reservas.filter((r) => r.estado === "CONFIRMADA").length;
      document.getElementById("contador-mis-reservas").textContent =
        `${activas} ${activas === 1 ? "clase activa" : "clases activas"}`;

      if (reservas.length === 0) {
        tbody.innerHTML =
          '<tr><td colspan="6" class="px-4 py-6 text-center text-slate-500">Aún no has apartado ninguna clase.</td></tr>';
        return;
      }

      const limite24h = Date.now() + 24 * 60 * 60 * 1000;

      tbody.innerHTML = reservas
        .map((r) => {
          const fechaTexto = `${formatearFechaHora(r.fecha_inicio)} – ${formatearSoloHora(r.fecha_fin)}`;
          const puedeCancelar =
            r.estado === "CONFIRMADA" &&
            new Date(r.fecha_inicio).getTime() >= limite24h;

          let celdaAccion = '<span class="text-xs text-slate-400">—</span>';
          if (r.estado === "CONFIRMADA") {
            if (puedeCancelar) {
              celdaAccion = `
                <button
                  type="button"
                  data-cancelar-reserva-id="${r.reserva_id}"
                  data-cancelar-texto="${escaparHTML(`${r.idioma_nombre} con ${r.profesor_nombre} (${fechaTexto})`)}"
                  class="rounded-md border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 px-2.5 py-1 text-xs font-semibold transition-colors"
                >
                  Cancelar clase
                </button>`;
            } else {
              celdaAccion =
                '<span class="text-[11px] text-slate-500" title="Solo se puede cancelar con 24 horas de antelación">Menos de 24h</span>';
            }
          }

          return `
            <tr class="hover:bg-slate-50 ${r.estado === "CANCELADA" ? "opacity-70" : ""}">
              <td class="px-4 py-3 font-medium text-slate-900">${escaparHTML(fechaTexto)}</td>
              <td class="px-4 py-3">${escaparHTML(r.profesor_nombre)}</td>
              <td class="px-4 py-3">${escaparHTML(r.idioma_nombre)}</td>
              <td class="px-4 py-3">${renderEnlaceMeetCelda(r.enlace_meet, r.estado)}</td>
              <td class="px-4 py-3">${renderBadgeEstado(r.estado)}</td>
              <td class="px-4 py-3">${celdaAccion}</td>
            </tr>`;
        })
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

    const id = Number(btn.dataset.profesorId);
    profesorSeleccionado = mapaProfesores.get(id) || null;
    if (!profesorSeleccionado) return;

    await cargarProfesores();
    await cargarHorariosProfesor();
  });

  // Clic en un horario libre -> abrir modal de reserva
  listaHorarios.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-reservar-id]");
    if (!btn || !profesorSeleccionado) return;

    horarioPendiente = Number(btn.dataset.reservarId);
    document.getElementById("modal-detalle-reserva").textContent =
      `¿Deseas apartar tu clase de ${profesorSeleccionado.idioma_nombre} con ${profesorSeleccionado.nombre_completo} el ${btn.dataset.horarioTexto}? Recibirás el enlace de Google Meet en tu correo.`;
    modalReserva.showModal();
  });

  document
    .getElementById("btn-cancelar-modal")
    .addEventListener("click", () => {
      horarioPendiente = null;
      modalReserva.close();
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
        modalReserva.close();
        mostrarAlerta(alerta, res.mensaje, "exito");
        await Promise.all([
          cargarProfesores(),
          cargarHorariosProfesor(),
          cargarMisReservas(),
        ]);
      } catch (error) {
        modalReserva.close();
        mostrarAlerta(alerta, error.message, "error");
      } finally {
        horarioPendiente = null;
        btnConfirmar.disabled = false;
        btnConfirmar.textContent = "Sí, apartar horario";
      }
    });

  // Clic en "Cancelar clase" -> abrir modal de confirmación
  document
    .getElementById("lista-mis-reservas")
    .addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cancelar-reserva-id]");
      if (!btn) return;
      ocultarAlerta(alerta);

      reservaACancelar = Number(btn.dataset.cancelarReservaId);
      document.getElementById("modal-detalle-cancelacion").textContent =
        `¿Seguro que deseas cancelar tu clase de ${btn.dataset.cancelarTexto}?`;
      modalCancelacion.showModal();
    });

  document
    .getElementById("btn-cerrar-modal-cancelar")
    .addEventListener("click", () => {
      reservaACancelar = null;
      modalCancelacion.close();
    });

  document
    .getElementById("btn-confirmar-cancelacion")
    .addEventListener("click", async () => {
      if (!reservaACancelar) return;
      const btnConfirmar = document.getElementById("btn-confirmar-cancelacion");
      btnConfirmar.disabled = true;
      btnConfirmar.textContent = "Cancelando...";

      try {
        const res = await apiFetch(
          `/api/reservas/${reservaACancelar}/cancelar`,
          {
            method: "PATCH",
          },
        );
        modalCancelacion.close();
        mostrarAlerta(alerta, res.mensaje, "exito");
        await Promise.all([
          cargarProfesores(),
          cargarHorariosProfesor(),
          cargarMisReservas(),
        ]);
      } catch (error) {
        modalCancelacion.close();
        mostrarAlerta(alerta, error.message, "error");
      } finally {
        reservaACancelar = null;
        btnConfirmar.disabled = false;
        btnConfirmar.textContent = "Sí, cancelar clase";
      }
    });

  filtroIdioma.addEventListener("change", async () => {
    profesorSeleccionado = null;
    renderPerfilProfesorSeleccionado(null);
    listaHorarios.innerHTML = "";
    document.getElementById("titulo-profesor-seleccionado").textContent =
      "2. Horarios disponibles";
    document.getElementById("subtitulo-profesor-seleccionado").textContent =
      "Haz clic en un profesor de la lista para conocer su perfil y ver sus horarios libres del mes.";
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
