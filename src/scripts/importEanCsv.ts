import fs from "node:fs";
import { db } from "../database/db.ts";

// Migração segura: adiciona a coluna `ean` (TEXT) apenas se ainda não existir no SQLite
function ensureEanSchema() {
  const columns = db
    .prepare("PRAGMA table_info(produtos)")
    .all() as Array<{ name: string }>;

  const hasEanColumn = columns.some((col) => col.name === "ean");
  if (!hasEanColumn) {
    db.exec("ALTER TABLE produtos ADD COLUMN ean TEXT;");
  }

  // No SQLite, índices UNIQUE em colunas adicionadas via ALTER TABLE são criados separadamente
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_produtos_ean ON produtos(ean);");
}

export function importFromCompanyCsv(fileUrl: URL) {
  ensureEanSchema();

  const rawContent = fs.readFileSync(fileUrl, "utf-8").trim();
  // /\r?\n/ trata quebras de linha tanto do Windows (CRLF) quanto do Linux/Mac (LF)
  const lines = rawContent.split(/\r?\n/).slice(1).filter(Boolean);

  // UPSERT idempotente: se o EAN já existir, atualiza preço, estoque, giro e validade sem duplicar
  const upsert = db.prepare(`
    INSERT INTO produtos (
      ean, sku, nome, categoria_id, custo_unitario, preco_venda, estoque_atual, giro_diario, dias_validade
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(ean) DO UPDATE SET
      nome = excluded.nome,
      categoria_id = excluded.categoria_id,
      custo_unitario = excluded.custo_unitario,
      preco_venda = excluded.preco_venda,
      estoque_atual = excluded.estoque_atual,
      giro_diario = excluded.giro_diario,
      dias_validade = excluded.dias_validade
  `);

  let processed = 0;

  db.exec("BEGIN");
  try {
    for (const line of lines) {
      const [ean, sku, nome, catId, custo, preco, estoque, giro, validade] = line.split(";");
      const cleanEan = ean.replace(/\D/g, "");

      if (cleanEan.length < 8) {
        throw new Error(`EAN inválido encontrado na linha: ${line}`);
      }

      upsert.run(
        cleanEan,
        sku.trim(),
        nome.trim(),
        Number(catId),
        Number(custo),
        Number(preco),
        Number(estoque),
        Number(giro),
        Number(validade)
      );
      processed++;
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }

  return processed;
}

if (process.argv[1]?.endsWith("importEanCsv.ts")) {
  const csvUrl = new URL("../../data/base_erp.csv", import.meta.url);
  const total = importFromCompanyCsv(csvUrl);
  console.log(`✅ Carga ERP concluída: ${total} produtos sincronizados via EAN no SQLite.`);
}
