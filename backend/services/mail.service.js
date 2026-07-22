const { MailtrapClient } = require("mailtrap");

const DEFAULT_RESET_PASSWORD_PATH = "/pages/reset-password/index.html";

function obterVariavelObrigatoria(nome) {
  const valor = String(process.env[nome] || "").trim();

  if (!valor) {
    throw new Error(`${nome} nao configurado.`);
  }

  return valor;
}

function mailtrapConfigurado() {
  return Boolean(
    String(process.env.MAILTRAP_API_TOKEN || "").trim() &&
      String(process.env.MAIL_FROM_EMAIL || "").trim() &&
      String(process.env.MAIL_FROM_NAME || "").trim(),
  );
}

function criarClienteMailtrap() {
  return new MailtrapClient({
    token: obterVariavelObrigatoria("MAILTRAP_API_TOKEN"),
  });
}

function escaparHtml(valor) {
  return String(valor || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function obterFrontendUrl() {
  return obterVariavelObrigatoria("FRONTEND_URL").replace(/\/$/, "");
}

function montarLinkRedefinicao(token) {
  const caminhoConfigurado = String(
    process.env.RESET_PASSWORD_PAGE_PATH || DEFAULT_RESET_PASSWORD_PATH,
  ).trim();
  const caminho = caminhoConfigurado.startsWith("/")
    ? caminhoConfigurado
    : `/${caminhoConfigurado}`;

  return `${obterFrontendUrl()}${caminho}?token=${encodeURIComponent(token)}`;
}

function montarHtmlRedefinicao({ nome, link, expiraEmMinutos }) {
  const nomeSeguro = escaparHtml(nome || "usuario");
  const linkSeguro = escaparHtml(link);
  const expiraEm = Number(expiraEmMinutos || 30);

  return `
    <!doctype html>
    <html>
      <body style="margin:0;padding:0;background:#f5f7fb;font-family:Arial,Helvetica,sans-serif;color:#152238;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f5f7fb;padding:32px 12px;">
          <tr>
            <td align="center">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#ffffff;border-collapse:collapse;border:1px solid #e6eaf2;">
                <tr>
                  <td style="background:#0b1d3a;padding:28px 32px;">
                    <table role="presentation" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="width:48px;height:48px;border:2px solid #d9a441;border-radius:12px;text-align:center;color:#d9a441;font-size:18px;font-weight:700;font-family:Georgia,serif;">
                          PC
                        </td>
                        <td style="padding-left:14px;">
                          <div style="font-size:23px;line-height:1;color:#ffffff;font-weight:700;font-family:Georgia,serif;letter-spacing:.5px;">PORTA CERTA</div>
                          <div style="padding-top:6px;color:#d9a441;font-size:13px;">Seu novo endereco comeca aqui</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td style="padding:34px 32px 10px;">
                    <h1 style="margin:0 0 18px;color:#0b1d3a;font-size:26px;line-height:1.2;font-family:Georgia,serif;">Redefinicao de senha</h1>
                    <p style="margin:0 0 16px;font-size:16px;line-height:1.6;">Ola, <strong>${nomeSeguro}</strong>.</p>
                    <p style="margin:0 0 16px;font-size:16px;line-height:1.6;">Recebemos uma solicitacao para redefinir sua senha.</p>
                    <p style="margin:0 0 26px;font-size:16px;line-height:1.6;">Clique no botao abaixo para cadastrar uma nova senha de acesso ao Porta Certa.</p>
                    <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 28px;">
                      <tr>
                        <td style="background:#d9a441;border-radius:8px;">
                          <a href="${linkSeguro}" style="display:inline-block;padding:14px 24px;color:#0b1d3a;text-decoration:none;font-size:15px;font-weight:700;">
                            Redefinir senha
                          </a>
                        </td>
                      </tr>
                    </table>
                    <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#41516b;">Este link expira em <strong>${expiraEm} minutos</strong> e pode ser usado apenas uma vez.</p>
                    <p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#41516b;">Caso nao tenha solicitado esta alteracao, ignore este e-mail.</p>
                    <p style="margin:0;padding:16px;background:#f8f1df;border-left:4px solid #d9a441;color:#344258;font-size:13px;line-height:1.6;">
                      Se o botao nao funcionar, copie e cole este link no navegador:<br />
                      <span style="word-break:break-all;color:#0b1d3a;">${linkSeguro}</span>
                    </p>
                  </td>
                </tr>
                <tr>
                  <td style="padding:24px 32px 32px;color:#7a8599;font-size:12px;line-height:1.5;">
                    &copy; Porta Certa. Esta mensagem foi enviada para proteger o acesso da sua conta.
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;
}

function montarTextoRedefinicao({ nome, link, expiraEmMinutos }) {
  const expiraEm = Number(expiraEmMinutos || 30);

  return [
    "PORTA CERTA",
    "",
    "Redefinicao de senha",
    "",
    `Ola, ${nome || "usuario"}.`,
    "",
    "Recebemos uma solicitacao para redefinir sua senha.",
    "Clique no link abaixo para cadastrar uma nova senha:",
    link,
    "",
    `Este link expira em ${expiraEm} minutos e pode ser usado apenas uma vez.`,
    "Caso nao tenha solicitado esta alteracao, ignore este e-mail.",
  ].join("\n");
}

async function enviarEmailRedefinicaoSenha({
  email,
  nome,
  token,
  expiraEmMinutos,
}) {
  if (!mailtrapConfigurado()) {
    throw new Error("Mailtrap nao configurado.");
  }

  const link = montarLinkRedefinicao(token);
  const client = criarClienteMailtrap();
  const nomeRemetente = obterVariavelObrigatoria("MAIL_FROM_NAME");
  const emailRemetente = obterVariavelObrigatoria("MAIL_FROM_EMAIL");
  const nomeDestinatario = String(nome || "usuario").trim();

  return client.send({
    from: {
      email: emailRemetente,
      name: nomeRemetente,
    },
    to: [
      {
        email,
        name: nomeDestinatario,
      },
    ],
    subject: "Redefinicao de senha - Porta Certa",
    category: "reset-password",
    text: montarTextoRedefinicao({
      nome: nomeDestinatario,
      link,
      expiraEmMinutos,
    }),
    html: montarHtmlRedefinicao({
      nome: nomeDestinatario,
      link,
      expiraEmMinutos,
    }),
  });
}

module.exports = {
  mailtrapConfigurado,
  montarLinkRedefinicao,
  enviarEmailRedefinicaoSenha,
};
