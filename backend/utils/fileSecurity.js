const fs = require("fs");

const IMAGENS_PERMITIDAS = {
  ".jpg": ["image/jpeg"],
  ".jpeg": ["image/jpeg"],
  ".png": ["image/png"],
  ".webp": ["image/webp"],
};

function extensaoImagemPermitida(extensao, mimetype) {
  const permitidos = IMAGENS_PERMITIDAS[String(extensao || "").toLowerCase()];
  return Boolean(permitidos?.includes(String(mimetype || "").toLowerCase()));
}

function arquivoPareceImagem(caminho, mimetype) {
  const buffer = fs.readFileSync(caminho);
  const tipo = String(mimetype || "").toLowerCase();

  if (tipo === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  if (tipo === "image/png") {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }

  if (tipo === "image/webp") {
    return (
      buffer.slice(0, 4).toString("ascii") === "RIFF" &&
      buffer.slice(8, 12).toString("ascii") === "WEBP"
    );
  }

  return false;
}

function arquivoParecePdf(caminho, mimetype) {
  if (String(mimetype || "").toLowerCase() !== "application/pdf") {
    return false;
  }

  const buffer = fs.readFileSync(caminho);
  return buffer.slice(0, 4).toString("ascii") === "%PDF";
}

module.exports = {
  extensaoImagemPermitida,
  arquivoPareceImagem,
  arquivoParecePdf,
};
