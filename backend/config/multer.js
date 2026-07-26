const multer = require("multer");
const path = require("path");
const crypto = require("crypto");
const fs = require("fs");

const storage = multer.diskStorage({
  destination(req, file, cb) {
    const pasta = path.join(__dirname, "..", "uploads");

    if (!fs.existsSync(pasta)) {
      fs.mkdirSync(pasta, { recursive: true });
    }

    cb(null, pasta);
  },

  filename(req, file, cb) {
    const nome = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${path
      .extname(file.originalname)
      .toLowerCase()}`;

    cb(null, nome);
  },
});

module.exports = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1,
  },
  fileFilter(req, file, cb) {
    const extensao = path.extname(file.originalname).toLowerCase();

    if (extensao !== ".pdf" || file.mimetype !== "application/pdf") {
      return cb(new Error("Arquivo inválido. Envie um PDF."));
    }

    return cb(null, true);
  },
});
