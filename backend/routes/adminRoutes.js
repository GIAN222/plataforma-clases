import { Router } from "express";
import {
  obtenerResumenGlobal,
  listarUsuariosAdmin,
  eliminarUsuarioAdmin,
} from "../controllers/adminController.js";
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
router.get(
  "/usuarios",
  verificarAutenticacion,
  requerirRoles("ADMIN"),
  listarUsuariosAdmin,
);
router.delete(
  "/usuarios/:id",
  verificarAutenticacion,
  requerirRoles("ADMIN"),
  eliminarUsuarioAdmin,
);

export default router;
