import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";

fs.mkdirSync(new URL("../../data/", import.meta.url), { recursive: true });

const dbUrl = new URL("../../data/supermercado.db", import.meta.url);
export const db = new DatabaseSync(dbUrl);


export function initializeDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS categorias (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL UNIQUE,
      margem_minima_pct REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS produtos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT NOT NULL UNIQUE,
      nome TEXT NOT NULL,
      categoria_id INTEGER NOT NULL,
      custo_unitario REAL NOT NULL,
      preco_venda REAL NOT NULL,
      estoque_atual REAL NOT NULL,
      giro_diario REAL NOT NULL,
      dias_validade INTEGER NOT NULL,
      FOREIGN KEY (categoria_id) REFERENCES categorias(id)
    );

    CREATE TABLE IF NOT EXISTS historico_acoes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      produto_id INTEGER NOT NULL,
      tipo_acao TEXT NOT NULL,
      descricao TEXT NOT NULL,
      impacto_financeiro REAL NOT NULL,
      criado_em TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (produto_id) REFERENCES produtos(id)
    );
  `);

  // Verifica se o banco já possui dados antes de inserir a carga inicial (Seed)
  const countRow = db.prepare("SELECT COUNT(*) as total FROM categorias").get() as { total: number };
  if (countRow.total > 0) return;

  const insertCat = db.prepare("INSERT INTO categorias (nome, margem_minima_pct) VALUES (?, ?)");
  const acougueId = insertCat.run("Açougue", 22).lastInsertRowid;
  const hortifrutiId = insertCat.run("Hortifrúti", 28).lastInsertRowid;
  const laticiniosId = insertCat.run("Laticínios", 18).lastInsertRowid;
  const merceariaId = insertCat.run("Mercearia", 15).lastInsertRowid;

  const insertProd = db.prepare(`
    INSERT INTO produtos (sku, nome, categoria_id, custo_unitario, preco_venda, estoque_atual, giro_diario, dias_validade)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Cenário 1: Risco alto de quebra por vencimento (180 kg em estoque vs 100 kg de giro em 4 dias)
  insertProd.run("AC-001", "Alcatra Bovina Resfriada (kg)", acougueId, 34.90, 46.90, 180, 25, 4);

  // Cenário 2: Perecível rápido (120 bandejas vs 60 de giro em 2 dias)
  insertProd.run("HF-002", "Morango Bandeja 250g", hortifrutiId, 5.20, 8.99, 120, 30, 2);

  // Cenário 3: Ruptura iminente (90 unidades duram apenas 1,38 dias!)
  insertProd.run("LT-003", "Leite Integral UHT 1L", laticiniosId, 3.85, 4.99, 90, 65, 45);

  // Cenário 4: Operação saudável
  insertProd.run("MC-004", "Arroz Tipo 1 5kg", merceariaId, 21.50, 27.90, 210, 30, 180);
}

initializeDatabase();
