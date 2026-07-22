const express = require("express");
const router = express.Router();

const authController = require("../controllers/auth.controller");
const {
  limiteEsqueciSenhaIp,
  limiteEsqueciSenha,
  limiteRedefinirSenha,
} = require("../middlewares/rateLimit.middleware");

router.post(
  "/forgot-password",
  limiteEsqueciSenhaIp,
  limiteEsqueciSenha,
  authController.solicitarRecuperacaoSenha,
);
router.get(
  "/reset-password/:token",
  limiteRedefinirSenha,
  authController.validarTokenRedefinicao,
);
router.post(
  "/reset-password",
  limiteRedefinirSenha,
  authController.redefinirSenha,
);

router.post(
  "/esqueci-senha",
  limiteEsqueciSenhaIp,
  limiteEsqueciSenha,
  authController.solicitarRecuperacaoSenha,
);
router.get(
  "/redefinir-senha/validar",
  limiteRedefinirSenha,
  authController.validarTokenRedefinicao,
);
router.post(
  "/redefinir-senha",
  limiteRedefinirSenha,
  authController.redefinirSenha,
);

module.exports = router;
