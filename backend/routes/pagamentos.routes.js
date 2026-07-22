const express = require("express");

const pagamentosController = require("../controllers/pagamentos.controller");
const verificarAdmin = require("../middlewares/admin.middleware");
const verificarToken = require("../middlewares/auth.middleware");
const { autorizarPerfis } = require("../middlewares/admin.middleware");
const {
  limiteCriarPreferenciaPagamento,
} = require("../middlewares/rateLimit.middleware");

const router = express.Router();

router.get("/", verificarToken, verificarAdmin, pagamentosController.listarTodos);

router.get(
  "/meus",
  verificarToken,
  autorizarPerfis("usuario", "locatario"),
  pagamentosController.listarMeus,
);

router.get(
  "/contrato/:contratoId",
  verificarToken,
  pagamentosController.listarPorContrato,
);

router.get(
  "/financeiro/usuario/resumo",
  verificarToken,
  autorizarPerfis("usuario", "locatario"),
  pagamentosController.resumoFinanceiroUsuario,
);

router.get(
  "/financeiro/locatario/resumo",
  verificarToken,
  autorizarPerfis("locatario", "usuario"),
  pagamentosController.resumoFinanceiroLocatario,
);

router.post(
  "/mercado-pago/preferencia",
  verificarToken,
  autorizarPerfis("usuario", "locatario"),
  limiteCriarPreferenciaPagamento,
  pagamentosController.criarPreferenciaMercadoPago,
);

router.get(
  "/mercado-pago/sdk-status",
  pagamentosController.diagnosticarMercadoPagoSdk,
);

router.get(
  "/mercado-pago/confirmar",
  verificarToken,
  pagamentosController.confirmarRetornoMercadoPago,
);

router.get(
  "/mercado-pago/status",
  verificarToken,
  pagamentosController.consultarStatusMercadoPago,
);

router.get(
  "/imovel/:imovelId/status",
  verificarToken,
  autorizarPerfis("usuario", "locatario"),
  pagamentosController.consultarStatusAluguelImovel,
);

router.post(
  "/mercado-pago/webhook",
  pagamentosController.webhookMercadoPago,
);

router.get(
  "/:id/status",
  verificarToken,
  pagamentosController.consultarStatusPorId,
);

router.get("/:id", verificarToken, pagamentosController.buscarPorId);

module.exports = router;
