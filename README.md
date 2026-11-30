# Porta Certa | Plataforma web

Aplicação web full stack desenvolvida com Node.js, Express e frontend estático, voltada à operação da plataforma Porta Certa.

## Destaques técnicos

- Backend em Node.js e Express.
- Persistência em MySQL com mysql2 e scripts SQL incrementais.
- Autenticação baseada em JWT.
- Integração de pagamentos com Mercado Pago (Checkout Pro e webhooks).
- Configuração de origens autorizadas e armazenamento de uploads.

## Requisitos

- Node.js 20 ou superior.
- MySQL compatível com mysql2.
- Para produção: domínios públicos para frontend e backend e conta Mercado Pago configurada.

## Instalação

Copie `.env.example` para `.env` no ambiente do servidor e configure as variáveis necessárias. Execute os scripts SQL em `sql/` conforme necessário.

```bash
npm install
npm start
```

## Configuração de produção

Configure NODE_ENV=production, PORT, TRUST_PROXY=1 (quando atrás de proxy), DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, JWT_SECRET (ao menos 32 caracteres aleatórios), FRONTEND_URL, BACKEND_URL, ALLOWED_ORIGINS, MP_ACCESS_TOKEN, MP_PUBLIC_KEY, MP_WEBHOOK_SECRET e MP_ENVIRONMENT=production.

## Segurança e implantação

- Nunca publique o arquivo .env nem credenciais.
- Restrinja ALLOWED_ORIGINS aos domínios oficiais.
- Configure o webhook em BACKEND_URL/api/pagamentos/mercado-pago/webhook.
- Garanta persistência de backend/uploads.
- Não exponha mensagens técnicas ou caminhos internos ao usuário final.

## Autor

Eduardo Calvo Castelhano Santos — projeto de desenvolvimento web full stack.
