import "dotenv/config";
import OpenAI from "openai";
import { RetailService } from "./services/retailService.ts";

const client = new OpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY,
});

const retailService = new RetailService();

const tools: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "auditar_quebra_e_validade",
      description:
        "Consulta no banco SQL produtos próximos do vencimento, calcula perda evitável e preço promocional seguro.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "verificar_ruptura_e_compras",
      description:
        "Verifica no banco SQL quais produtos estão acabando e calcula o pedido de compra.",
      parameters: {
        type: "object",
        properties: {
          daysToCover: {
            type: "number",
            description: "Dias de cobertura desejados (padrão 7)",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "resumo_financeiro_departamentos",
      description:
        "Executa consulta SQL GROUP BY exibindo capital em estoque por departamento.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "aplicar_promocao_sql",
      description:
        "Atualiza o preço de venda de um SKU no banco SQL respeitando a margem mínima da categoria.",
      parameters: {
        type: "object",
        properties: {
          sku: {
            type: "string",
            description: "Código SKU do produto (ex: AC-001, HF-002)",
          },
          newPriceBrl: {
            type: "number",
            description: "Novo preço promocional em Reais",
          },
        },
        required: ["sku", "newPriceBrl"],
      },
    },
  },
];

export async function askRetailCopilot(managerPrompt: string): Promise<string> {
  const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
    {
      role: "system",
      content:
        "Você é um Copiloto Operacional de Supermercados. Sempre consulte o banco de dados SQL através das ferramentas antes de responder. Nunca invente valores de estoque ou preços e nunca afirme que atualizou o banco sem antes chamar a ferramenta aplicar_promocao_sql.",
    },
    { role: "user", content: managerPrompt },
  ];

  let response = await client.chat.completions.create({
    model: "openai/gpt-4o-mini",
    messages,
    tools,
  });

  let assistantMessage = response.choices[0].message;
  let iterations = 0;
  const MAX_ITERATIONS = 5;

  while (
    assistantMessage.tool_calls &&
    assistantMessage.tool_calls.length > 0 &&
    iterations < MAX_ITERATIONS
  ) {
    iterations++;
    messages.push(assistantMessage);

    for (const toolCall of assistantMessage.tool_calls) {
      if (toolCall.type !== "function") continue;

      const args = JSON.parse(toolCall.function.arguments || "{}");
      console.log(`⚙️  [SQL TOOL]: ${toolCall.function.name}`, args);

      let result: unknown;
      if (toolCall.function.name === "auditar_quebra_e_validade") {
        result = retailService.auditPerishables();
      } else if (toolCall.function.name === "verificar_ruptura_e_compras") {
        result = retailService.auditReplenishment(args.daysToCover ?? 7);
      } else if (toolCall.function.name === "resumo_financeiro_departamentos") {
        result = retailService.getDepartmentSummary();
      } else if (toolCall.function.name === "aplicar_promocao_sql") {
        result = retailService.applyPricePromotion(args.sku, args.newPriceBrl);
      }

      messages.push({
        role: "tool",
        tool_call_id: toolCall.id,
        content: JSON.stringify(result),
      });
    }

    response = await client.chat.completions.create({
      model: "openai/gpt-4o-mini",
      messages,
      tools,
    });

    assistantMessage = response.choices[0].message;
  }

  return String(assistantMessage.content ?? "");
}

if (process.argv[1]?.endsWith("agent.ts")) {
  const prompt =
    "Faça um raio-x completo da loja: veja o resumo financeiro por departamento, aponte o que está correndo risco de vencer ou faltar na gôndola e, se precisar, já aplique o preço promocional sugerido na Alcatra (AC-001) no banco de dados.";

  console.log(`\n🛒 Gerente de Loja: "${prompt}"\n`);
  const answer = await askRetailCopilot(prompt);
  console.log("\n🤖 Parecer do Copiloto:\n");
  console.log(answer);
}
