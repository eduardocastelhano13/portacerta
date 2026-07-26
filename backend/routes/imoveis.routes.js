const upload = require("../middlewares/uploadImoveis.middleware");
const imagensController = require("../controllers/imoveisImagens.controller");

const express = require("express");
const router = express.Router();

const verificarToken = require("../middlewares/auth.middleware");
const imoveisController = require("../controllers/imoveis.controller");
router.post("/", verificarToken, imoveisController.cadastrar);
router.get("/", imoveisController.listar);
router.get("/disponiveis", imoveisController.listarDisponiveis);
router.get("/meus", verificarToken, imoveisController.meusImoveis);
router.get("/:id", imoveisController.buscarPorId);
router.put("/:id", verificarToken, imoveisController.atualizar);
router.delete("/:id", verificarToken, imoveisController.excluir);
router.post(
  "/:id/imagens",
  verificarToken,
  upload.array("imagens", 20),
  imagensController.upload,
);

router.get("/:id/imagens", imagensController.listar);

router.put(
  "/:id/imagens/:imagem/principal",
  verificarToken,
  imagensController.principal,
);

router.delete(
  "/:id/imagens/:imagem",
  verificarToken,
  imagensController.excluir,
);
module.exports = router;
