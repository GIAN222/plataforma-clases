import { Router } from "express";
import {
  crearReserva,
  obtenerMisReservas,
  cancelarReserva,
} from "../controllers/reservasController.js";
import {
  verificarAutenticacion,
  requerirRoles,
} from "../middlewares/authMiddleware.js";

const router = Router();

router.post(
  "/",
  verificarAutenticacion,
  requerirRoles("ESTUDIANTE"),
  crearReserva,
);
router.get(
  "/mias",
  verificarAutenticacion,
  requerirRoles("ESTUDIANTE"),
  obtenerMisReservas,
);
router.patch(
  "/:id/cancelar",
  verificarAutenticacion,
  requerirRoles("ESTUDIANTE"),
  cancelarReserva,
);

export default router;
