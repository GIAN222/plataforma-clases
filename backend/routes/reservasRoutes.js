import { Router } from "express";
import {
  crearReserva,
  obtenerMisReservas,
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

export default router;
