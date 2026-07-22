const fs = require("fs");
const path = require("path");
const multer = require("multer");
const crypto = require("crypto");
const { extensaoImagemPermitida } = require("../utils/fileSecurity");

const storage = multer.diskStorage({
  destination(req, file, cb) {
    const pasta = path.join(__dirname, "..", "uploads", "perfis");

    if (!fs.existsSync(pasta)) {
      fs.mkdirSync(pasta, { recursive: true });
    }

    cb(null, pasta);
  },

  filename(req, file, cb) {
    const extensao = path.extname(file.originalname).toLowerCase();
    const aleatorio = crypto.randomBytes(12).toString("hex");

    cb(null, `PERFIL-${req.usuario.id}-${aleatorio}${extensao}`);
  },
});

module.exports = multer({
  storage,
  limits: {
    fileSize: 3 * 1024 * 1024,
    files: 1,
  },
  fileFilter(req, file, cb) {
    const extensao = path.extname(file.originalname).toLowerCase();

    if (!extensaoImagemPermitida(extensao, file.mimetype)) {
      return cb(new Error("Formato inválido. Utilize JPG, JPEG, PNG ou WEBP."));
    }

    return cb(null, true);
  },
});
