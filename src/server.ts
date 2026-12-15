import http from "node:http";
import fs from "node:fs";
import { RetailService } from "./services/retailService.ts";
import { askRetailCopilot } from "./agent.ts";

const retailService = new RetailService();
const PORT = Number(process.env.PORT) || 3000;

const server = http.createServer(async (req, res) => {
  if (req.method === "GET" && (req.url === "/" || req.url === "/index.html")) {
    const html = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf-8");
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.writeHead(200);
    res.end(html);
    return;
  }

  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method === "GET" && req.url === "/api/produtos") {
    res.writeHead(200);
    res.end(JSON.stringify(retailService.listAllProducts(), null, 2));
    return;
  }

  if (req.method === "GET" && req.url === "/api/departamentos") {
    res.writeHead(200);
    res.end(JSON.stringify(retailService.getDepartmentSummary(), null, 2));
    return;
  }

  if (req.method === "GET" && req.url === "/api/alertas") {
    res.writeHead(200);
    res.end(
      JSON.stringify(
        {
          quebra: retailService.auditPerishables(),
          compras: retailService.auditReplenishment(7),
        },
        null,
        2
      )
    );
    return;
  }

    if (req.method === "GET" && req.url === "/api/historico") {
    res.writeHead(200);
    res.end(JSON.stringify(retailService.listActionHistory(), null, 2));
    return;
  }


  if (req.method === "POST" && req.url === "/api/copiloto") {
    let body = "";
    for await (const chunk of req) body += chunk;

    const { pergunta } = JSON.parse(body || "{}");
    if (!pergunta) {
      res.writeHead(400);
      res.end(JSON.stringify({ error: "Envie o campo 'pergunta' no corpo JSON." }));
      return;
    }

    const resposta = await askRetailCopilot(pergunta);
    res.writeHead(200);
    res.end(JSON.stringify({ resposta }));
    return;
  }

  res.writeHead(404);
  res.end(JSON.stringify({ error: "Rota não encontrada." }));
});

server.listen(PORT, () => {
  console.log(`🚀 Painel e API rodando em http://localhost:${PORT}`);
});
