import { Router } from "express";
import { obtenerResumenGlobal } from "../controllers/adminController.js";
import {
  verificarAutenticacion,
  requerirRoles,
} from "../middlewares/authMiddleware.js";

const router = Router();

router.get(
  "/reservas",
  verificarAutenticacion,
  requerirRoles("ADMIN"),
  obtenerResumenGlobal,
);

export default router;
