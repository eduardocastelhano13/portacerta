<div align="center">

<img src="docs/porta-certa-logo.svg" alt="Porta Certa — Seu novo endereço começa aqui" width="520">

<h1>Porta Certa</h1>
<h3>Plataforma web de gestão imobiliária</h3>
<p>Tecnologia aplicada à organização e à gestão de operações imobiliárias.</p>

<img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" alt="JavaScript">
<img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js">
<img src="https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white" alt="Express">
<img src="https://img.shields.io/badge/MySQL-4479A1?style=for-the-badge&logo=mysql&logoColor=white" alt="MySQL">
<img src="https://img.shields.io/badge/Mercado_Pago-009EE3?style=for-the-badge" alt="Mercado Pago">

<p><strong>Desenvolvido por Eduardo Castelhano</strong></p>
</div>

---

## 🎯 Sobre o projeto

O Porta Certa é uma aplicação full stack que reúne uma interface web, um servidor de aplicação e um banco de dados relacional, com integração de pagamentos e recursos de autenticação.

### Proposta

Centralizar operações da plataforma em um sistema web, reduzindo a dispersão de informações e facilitando a gestão de processos.

## Funcionalidades identificadas no código

- Cadastro, login e recuperação de senha.
- Gestão de imóveis e imagens, favoritos e avaliações.
- Agendamento de visitas e gestão de contratos.
- Painéis para locatários, proprietários e administração.
- Fluxos de pagamento e geração de mensalidades.
- Recursos de privacidade e aceite de termos.

## Organização técnica

| Diretório | Responsabilidade |
| --- | --- |
| `backend/routes/` | Rotas HTTP |
| `backend/controllers/` | Tratamento das requisições |
| `backend/services/` | Regras de negócio e integrações |
| `backend/repositories/` | Acesso aos dados |
| `backend/middlewares/` | Autenticação e proteções |
| `pages/`, `js/`, `css/` | Interface web |
| `sql/` | Scripts incrementais de banco |

## 🚀 Destaques técnicos

| Módulo | Recursos |
| --- | --- |
| Interface | Front-end web estático |
| Backend | Node.js e Express |
| Autenticação | JWT e bcrypt |
| Banco de dados | MySQL, mysql2 e scripts SQL incrementais |
| Pagamentos | Mercado Pago, Checkout Pro e webhooks |
| Mensalidades | Script de geração de mensalidades |
| Arquivos | Uploads com Multer |
| Proteções | Helmet, CORS, rate limiting e validação de entradas |

## 🏗️ Arquitetura

```mermaid
flowchart LR
    A[Interface web] --> B[Servidor Express]
    B --> C[(MySQL)]
    B --> D[Mercado Pago]
    D -->|Webhooks| B
```

## ⚙️ Instalação

**Requisitos:** Node.js 20 ou superior e MySQL compatível com mysql2.

1. Copie o arquivo `.env.example` para `.env` no ambiente do servidor.
2. Configure as variáveis de ambiente.
3. Prepare um banco MySQL de desenvolvimento com o esquema base e execute os scripts incrementais necessários em `sql/`. O esquema inicial completo não está documentado neste repositório.
4. Instale as dependências e inicie a aplicação:

```bash
npm ci
npm start
```

Para desenvolvimento, utilize `npm run dev`.

## 🔧 Configuração de produção

Configure as seguintes variáveis conforme o ambiente:

- Aplicação: `NODE_ENV=production`, `PORT`, `TRUST_PROXY=1` quando atrás de proxy.
- Banco: `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`.
- Autenticação: `JWT_SECRET` com pelo menos 32 caracteres aleatórios.
- Domínios: `FRONTEND_URL`, `BACKEND_URL`, `ALLOWED_ORIGINS`.
- Pagamentos: `MP_ACCESS_TOKEN`, `MP_PUBLIC_KEY`, `MP_WEBHOOK_SECRET`, `MP_ENVIRONMENT=production`.

A produção requer domínios públicos e uma conta Mercado Pago configurada.

## 🔒 Segurança e implantação

- Nunca publique o arquivo `.env` ou credenciais privadas.
- Restrinja as origens autorizadas aos domínios oficiais.
- Configure o webhook em `BACKEND_URL/api/pagamentos/mercado-pago/webhook`.
- Garanta a persistência de `backend/uploads`.
- Evite expor mensagens técnicas e caminhos internos ao usuário final.

## 👨‍💻 Desenvolvimento

**Eduardo Castelhano**

Projeto de desenvolvimento web full stack.

[GitHub](https://github.com/eduardocastelhano13)

---

<div align="center"><strong>Porta Certa — Tecnologia e gestão em uma única plataforma.</strong></div>
