# Supermercado AI Copilot

Aplicação Full-Stack de apoio à gestão operacional de supermercados desenvolvida em **TypeScript**, **Node.js** e **SQLite**, combinando regras determinísticas de varejo, API REST e um agente de IA com *Tool Calling* para prevenção de quebras, controle de ruptura e proteção de margem.

![Painel Operacional Supermercado AI Copilot](docs/dashboard.png)

## Problema de Negócio Resolvido

No varejo alimentar, decisões rápidas sem validação financeira geram dois prejuízos diretos: **quebra por vencimento** (perecíveis parados no estoque) e **ruptura de gôndola** (falta de produtos de alto giro).

Este projeto separa o papel da IA do papel da engenharia de software:
- **O código TypeScript + SQL** é a fonte da verdade: executa os cálculos de margem mínima, giro, estoque de segurança e bloqueia qualquer gravação no banco que gere prejuízo.
- **O Agente de IA** atua como interface operacional: interpreta pedidos em linguagem natural do gerente, aciona as ferramentas SQL em múltiplas etapas (*agentic loop*) e devolve um plano de ação objetivo.

## Funcionalidades Principais

- **Auditoria de Perecíveis e Markdown Seguro:** Identifica lotes com risco de vencimento antes do consumo previsto e calcula o preço promocional sugerido respeitando o piso de margem da categoria.
- **Detecção de Ruptura e Sugestão de Compras:** Monitora dias de cobertura restantes por SKU e calcula pedidos de reposição com margem de segurança.
- **Visão Financeira por Departamento:** Consolida capital imobilizado e potencial de venda usando agregações SQL (`GROUP BY`).
- **Guardrail de Margem no Banco de Dados:** Impede que promoções abaixo da margem mínima da seção sejam gravadas no SQLite; alterações válidas atualizam o produto (`UPDATE`) e registram trilha de auditoria (`INSERT` em `historico_acoes`).
- **Painel Web + API REST:** Dashboard em tempo real conectado à API local para visualização de alertas, histórico de auditoria e interação direta com o Copiloto.

## Arquitetura do Projeto

```text
supermercado-ai-copilot/
├── data/                         # Banco SQLite gerado localmente (supermercado.db)
├── docs/
│   └── dashboard.png             # Captura de tela do painel operacional
├── public/
│   └── index.html                # Dashboard web (HTML/CSS/JS consumindo a API via fetch)
├── src/
│   ├── database/
│   │   └── db.ts                 # Conexão node:sqlite, schema relacional e seed inicial
│   ├── domain/
│   │   └── retailRules.ts        # Regras matemáticas puras (markdown e reposição)
│   ├── services/
│   │   └── retailService.ts      # Camada de acesso SQL (JOIN, GROUP BY, UPDATE, INSERT)
│   ├── agent.ts                  # Loop agêntico (while + tool calling + limite de iterações)
│   └── server.ts                 # Servidor HTTP nativo (API REST + entrega do dashboard)
├── tests/
│   └── retail.test.ts            # Testes automatizados de domínio e integração SQL
├── .env.example                  # Modelo de variáveis de ambiente
├── package.json
└── tsconfig.json
```

## Tecnologias Utilizadas

- **Runtime e Linguagem:** Node.js v24+ (execução nativa de TypeScript) e TypeScript (`strict: true`)
- **Banco de Dados:** SQLite nativo (`node:sqlite`) com `PRAGMA foreign_keys = ON`
- **API & Web:** Servidor HTTP nativo (`node:http`) e Frontend Vanilla JS (`fetch API`)
- **IA & Orquestração:** OpenAI SDK integrado à OpenRouter (`Function Calling` / `Tools`)
- **Testes Automatizados:** Test Runner nativo (`node:test` e `node:assert/strict`)

## Modelagem Relacional (SQL)

O banco utiliza 3 tabelas com integridade referencial via chaves estrangeiras (`FOREIGN KEY`):

1. **`categorias`**: Define cada departamento (Açougue, Hortifrúti, Laticínios, Mercearia) e sua `margem_minima_pct`.
2. **`produtos`**: Armazena SKU, custo unitário, preço de venda, estoque atual, giro diário, validade e vínculo com `categoria_id`.
3. **`historico_acoes`**: Registra o log de auditoria e o impacto financeiro de cada promoção aplicada.

## Endpoints da API REST

| Método | Rota | Descrição |
| :--- | :--- | :--- |
| `GET` | `/` | Interface web (Dashboard Operacional + Chat do Copiloto) |
| `GET` | `/api/produtos` | Lista produtos com regras da seção via `INNER JOIN` |
| `GET` | `/api/departamentos` | Resumo financeiro consolidado por seção via `GROUP BY` |
| `GET` | `/api/alertas` | Auditoria consolidada de risco de quebra e pedidos de reposição |
| `GET` | `/api/historico` | Histórico de auditoria com `INNER JOIN` entre ações e produtos |
| `POST` | `/api/copiloto` | Envia uma pergunta em JSON (`{"pergunta": "..."}`) ao agente de IA |

## Como Executar Localmente

### Pré-requisitos
- Node.js v24 ou superior
- Chave de API da [OpenRouter](https://openrouter.ai/)

### 1. Clone e instale as dependências

```bash
git clone [https://github.com/evertonMagalhaes/supermercado-ai-copilot.git](https://github.com/evertonMagalhaes/supermercado-ai-copilot.git)
cd supermercado-ai-copilot
npm install
```

### 2. Configure o ambiente

Crie um arquivo `.env` na raiz do projeto (baseado no `.env.example`):

```env
OPENROUTER_API_KEY=sua_chave_openrouter_aqui
PORT=3000
```

### 3. Execute os testes automatizados

```bash
node --test
```

### 4. Inicie o painel web e a API REST

```bash
node src/server.ts
```

Acesse **`http://localhost:3000`** no navegador. *(Opcional: para rodar apenas o agente em modo CLI no terminal, execute `node src/agent.ts`.)*

## Próximas Evoluções

- Importador de catálogo por código de barras (EAN-13) via CSV com `UPSERT` e integração com ERP externo.
- Validação de payloads da API com Zod.
- Empacotamento com Docker para deploy padronizado.
