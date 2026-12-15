import { db } from "../database/db.ts";
import { calculateMarkdownPricing, calculateReplenishment } from "../domain/retailRules.ts";

export interface ProductWithCategoryRow {
  id: number;
  sku: string;
  nome: string;
  categoria_id: number;
  categoria_nome: string;
  margem_minima_pct: number;
  custo_unitario: number;
  preco_venda: number;
  estoque_atual: number;
  giro_diario: number;
  dias_validade: number;
}

export class RetailService {
  // 1. Consulta relacional com INNER JOIN unindo produtos e regras de margem da categoria
  listAllProducts(): ProductWithCategoryRow[] {
    const stmt = db.prepare(`
      SELECT 
        p.*,
        c.nome AS categoria_nome,
        c.margem_minima_pct
      FROM produtos p
      INNER JOIN categorias c ON p.categoria_id = c.id
      ORDER BY p.id ASC
    `);
    return stmt.all() as unknown as ProductWithCategoryRow[];
  }

  // 2. Auditoria de perecíveis e sugestão de markdown sem prejuízo
  auditPerishables() {
    const products = this.listAllProducts();
    const alerts = products
      .map((p) => {
        const analysis = calculateMarkdownPricing({
          costBrl: p.custo_unitario,
          currentPriceBrl: p.preco_venda,
          minMarginPct: p.margem_minima_pct,
          currentStock: p.estoque_atual,
          dailyUsage: p.giro_diario,
          daysUntilExpiry: p.dias_validade,
        });

        return {
          sku: p.sku,
          produto: p.nome,
          departamento: p.categoria_nome,
          estoqueAtual: p.estoque_atual,
          diasValidade: p.dias_validade,
          precoAtualBrl: p.preco_venda,
          ...analysis,
        };
      })
      .filter((item) => item.atRiskQty > 0);

    const totalLossAtRiskBrl = alerts.reduce((acc, item) => acc + item.potentialLossBrl, 0);

    return {
      itensEmRisco: alerts.length,
      prejuizoTotalEvitavelBrl: Number(totalLossAtRiskBrl.toFixed(2)),
      detalhes: alerts,
    };
  }

  // 3. Auditoria de ruptura e cálculo de pedido de compra
  auditReplenishment(daysToCover: number = 7) {
    const products = this.listAllProducts();
    const orders = products
      .map((p) => {
        const calc = calculateReplenishment({
          currentStock: p.estoque_atual,
          dailyUsage: p.giro_diario,
          unitCostBrl: p.custo_unitario,
          targetDays: daysToCover,
        });

        return {
          sku: p.sku,
          produto: p.nome,
          departamento: p.categoria_nome,
          estoqueAtual: p.estoque_atual,
          giroDiario: p.giro_diario,
          ...calc,
        };
      })
      .filter((item) => item.qtyToOrder > 0);

    return {
      diasCoberturaAlvo: daysToCover,
      pedidosSugeridos: orders,
    };
  }

  // 4. Consulta agregada com GROUP BY para visão gerencial por departamento
  getDepartmentSummary() {
    const stmt = db.prepare(`
      SELECT 
        c.nome AS departamento,
        c.margem_minima_pct AS margemMinimaPct,
        COUNT(p.id) AS totalSkus,
        ROUND(SUM(p.estoque_atual * p.custo_unitario), 2) AS capitalImobilizadoCustoBrl,
        ROUND(SUM(p.estoque_atual * p.preco_venda), 2) AS potencialVendaBrl
      FROM produtos p
      INNER JOIN categorias c ON p.categoria_id = c.id
      GROUP BY c.id, c.nome, c.margem_minima_pct
      ORDER BY capitalImobilizadoCustoBrl DESC
    `);
    return stmt.all();
  }

  // 5. Escrita transacional no SQL (UPDATE no produto + INSERT na auditoria)
  applyPricePromotion(sku: string, newPriceBrl: number) {
    const product = db
      .prepare(`
        SELECT p.*, c.margem_minima_pct 
        FROM produtos p 
        INNER JOIN categorias c ON p.categoria_id = c.id 
        WHERE p.sku = ?
      `)
      .get(sku.toUpperCase()) as ProductWithCategoryRow | undefined;

    if (!product) {
      return { error: `SKU "${sku}" não encontrado no banco de dados.` };
    }

    const minAllowed = Number((product.custo_unitario / (1 - product.margem_minima_pct / 100)).toFixed(2));
    if (newPriceBrl < minAllowed) {
      return {
        blocked: true,
        reason: `Bloqueado pela regra de margem: R$ ${newPriceBrl.toFixed(2)} está abaixo do piso de R$ ${minAllowed.toFixed(2)} (margem mínima de ${product.margem_minima_pct}%).`,
      };
    }

    db.prepare("UPDATE produtos SET preco_venda = ? WHERE id = ?").run(newPriceBrl, product.id);
    db.prepare(`
      INSERT INTO historico_acoes (produto_id, tipo_acao, descricao, impacto_financeiro)
      VALUES (?, 'PROMOCAO_QUEBRA', ?, ?)
    `).run(
      product.id,
      `Preço ajustado de R$ ${product.preco_venda.toFixed(2)} para R$ ${newPriceBrl.toFixed(2)}`,
      Number(((product.preco_venda - newPriceBrl) * product.estoque_atual).toFixed(2))
    );

    return {
      success: true,
      sku: product.sku,
      produto: product.nome,
      precoAnteriorBrl: product.preco_venda,
      novoPrecoRegistradoNoSqlBrl: newPriceBrl,
    };
  }

    // 6. Consulta de auditoria com INNER JOIN (ações mais recentes primeiro)
  listActionHistory(limit: number = 20) {
    const stmt = db.prepare(`
      SELECT
        h.id,
        p.sku,
        p.nome AS produto_nome,
        h.tipo_acao,
        h.descricao,
        h.impacto_financeiro,
        h.criado_em
      FROM historico_acoes h
      INNER JOIN produtos p ON h.produto_id = p.id
      ORDER BY h.id DESC
      LIMIT ?
    `);
    return stmt.all(limit);
  }

}
