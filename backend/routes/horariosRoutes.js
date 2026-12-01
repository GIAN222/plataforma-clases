import { Router } from "express";
import {
  obtenerPerfilProfesor,
  actualizarPerfilProfesor,
  listarProfesores,
  obtenerHorariosDisponibles,
  crearHorariosProfesor,
  obtenerAgendaMensualProfesor,
  eliminarHorarioDisponible,
} from "../controllers/horariosController.js";
import {
  verificarAutenticacion,
  requerirRoles,
} from "../middlewares/authMiddleware.js";

const router = Router();

// Rutas para estudiantes (y admin)
router.get(
  "/profesores",
  verificarAutenticacion,
  requerirRoles("ESTUDIANTE", "ADMIN"),
  listarProfesores,
);
router.get(
  "/disponibles",
  verificarAutenticacion,
  requerirRoles("ESTUDIANTE", "ADMIN"),
  obtenerHorariosDisponibles,
);

// Rutas exclusivas de profesores
router.get(
  "/profesor/perfil",
  verificarAutenticacion,
  requerirRoles("PROFESOR"),
  obtenerPerfilProfesor,
);
router.put(
  "/profesor/perfil",
  verificarAutenticacion,
  requerirRoles("PROFESOR"),
  actualizarPerfilProfesor,
);
router.post(
  "/profesor",
  verificarAutenticacion,
  requerirRoles("PROFESOR"),
  crearHorariosProfesor,
);
router.get(
  "/profesor/agenda",
  verificarAutenticacion,
  requerirRoles("PROFESOR"),
  obtenerAgendaMensualProfesor,
);
router.delete(
  "/profesor/:id",
  verificarAutenticacion,
  requerirRoles("PROFESOR"),
  eliminarHorarioDisponible,
);

export default router;
