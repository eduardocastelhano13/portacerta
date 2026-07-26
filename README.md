# Porta Certa

Aplicacao Node.js/Express com frontend estatico para operacao da plataforma Porta Certa.

## Requisitos

- Node.js 20 ou superior
- MySQL compativel com `mysql2`
- Dominio publico para frontend e backend
- Conta Mercado Pago configurada para Checkout Pro e webhooks

## Configuracao de producao

Copie `.env.example` para `.env` no ambiente do servidor e preencha apenas valores reais de producao.

Variaveis obrigatorias:

- `NODE_ENV=production`
- `PORT`
- `TRUST_PROXY=1` quando estiver atras de proxy/reverse proxy
- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`
- `JWT_SECRET` com pelo menos 32 caracteres aleatorios
- `FRONTEND_URL`
- `BACKEND_URL`
- `ALLOWED_ORIGINS` contendo somente dominios oficiais
- `MP_ACCESS_TOKEN`
- `MP_PUBLIC_KEY`
- `MP_WEBHOOK_SECRET`
- `MP_ENVIRONMENT=production`

## Banco de dados

Execute os scripts SQL necessarios antes de subir a aplicacao. Os scripts incrementais em `sql/` foram estruturados para poderem ser reexecutados com seguranca.

## Execucao

```bash
npm install
npm start
```

## Observacoes de seguranca

- Nao publique `.env`.
- Nao exponha tokens, secrets, caminhos internos ou mensagens tecnicas ao usuario final.
- Configure o webhook do Mercado Pago para `BACKEND_URL/api/pagamentos/mercado-pago/webhook`.
- Mantenha `ALLOWED_ORIGINS` restrito aos dominios reais do frontend.
- Garanta persistencia do diretorio `backend/uploads` no provedor de hospedagem.
