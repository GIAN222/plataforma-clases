import { Router } from "express";
import {
  registrar,
  login,
  logout,
  perfilActual,
  solicitarRecuperacion,
  restablecerPassword,
} from "../controllers/authController.js";
import {
  limitadorAuth,
  verificarAutenticacion,
} from "../middlewares/authMiddleware.js";

const router = Router();

router.post("/registro", limitadorAuth, registrar);
router.post("/login", limitadorAuth, login);
router.post("/logout", logout);
router.get("/me", verificarAutenticacion, perfilActual);
router.post("/recuperar", limitadorAuth, solicitarRecuperacion);
router.post("/restablecer", limitadorAuth, restablecerPassword);

export default router;
