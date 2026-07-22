const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const { extensaoImagemPermitida } = require("../utils/fileSecurity");

function obterImovelIdSeguro(req) {
  const id = Number(req.params.id);
  return Number.isInteger(id) && id > 0 ?String(id) : null;
}

const storage = multer.diskStorage({
  destination(req, file, cb) {
    const imovelId = obterImovelIdSeguro(req);

    if (!imovelId) {
      return cb(new Error("Identificador de imóvel inválido."));
    }

    const pasta = path.join(__dirname, "..", "uploads", "imoveis", imovelId);

    if (!fs.existsSync(pasta)) {
      fs.mkdirSync(pasta, { recursive: true });
    }

    return cb(null, pasta);
  },

  filename(req, file, cb) {
    const imovelId = obterImovelIdSeguro(req);
    const extensao = path.extname(file.originalname).toLowerCase();
    const aleatorio = crypto.randomBytes(12).toString("hex");

    return cb(null, `IMG-${imovelId}-${aleatorio}${extensao}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 20,
  },
  fileFilter(req, file, cb) {
    const extensao = path.extname(file.originalname).toLowerCase();

    if (!extensaoImagemPermitida(extensao, file.mimetype)) {
      return cb(new Error("Formato inválido. Utilize JPG, JPEG, PNG ou WEBP."));
    }

    return cb(null, true);
  },
});

module.exports = upload;
