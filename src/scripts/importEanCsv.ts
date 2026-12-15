import fs from "node:fs";
import { db } from "../database/db.ts";

// Garante a coluna EAN como texto único na tabela de produtos
db.exec(`
  CREATE TABLE IF NOT EXISTS produtos_ean (
    ean TEXT PRIMARY KEY,
    nome TEXT NOT NULL,
    categoria_id INTEGER NOT NULL,
    custo_unitario REAL NOT NULL,
    preco_venda REAL NOT NULL,
    estoque_atual REAL NOT NULL,
    giro_diario REAL NOT NULL,
    dias_validade INTEGER NOT NULL
  );
`);

export function importFromCompanyCsv(filePath: string) {
  const lines = fs.readFileSync(filePath, "utf-8").trim().split("\n").slice(1); // Pula o cabeçalho

  // UPSERT: se o EAN não existir, insere; se já existir, atualiza preço e estoque
  const upsert = db.prepare(`
    INSERT INTO produtos_ean (ean, nome, categoria_id, custo_unitario, preco_venda, estoque_atual, giro_diario, dias_validade)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(ean) DO UPDATE SET
      custo_unitario = excluded.custo_unitario,
      preco_venda = excluded.preco_venda,
      estoque_atual = excluded.estoque_atual,
      giro_diario = excluded.giro_diario,
      dias_validade = excluded.dias_validade
  `);

  for (const line of lines) {
    const [ean, nome, catId, custo, preco, estoque, giro, validade] = line.split(";");
    upsert.run(
      ean.trim(),
      nome.trim(),
      Number(catId),
      Number(custo),
      Number(preco),
      Number(estoque),
      Number(giro),
      Number(validade)
    );
  }
}
