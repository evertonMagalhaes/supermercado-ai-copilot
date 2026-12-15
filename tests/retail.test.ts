import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calculateMarkdownPricing, calculateReplenishment } from "../src/domain/retailRules.ts";
import { RetailService } from "../src/services/retailService.ts";

describe("Regras de Varejo e Integração SQL", () => {
  it("deve calcular sobra de perecível e proteger a margem mínima no markdown", () => {
    const result = calculateMarkdownPricing({
      costBrl: 34.90,
      currentPriceBrl: 46.90,
      minMarginPct: 22,
      currentStock: 180,
      dailyUsage: 25,
      daysUntilExpiry: 4,
    });

    assert.equal(result.atRiskQty, 80);
    assert.equal(result.potentialLossBrl, 2792);
    assert.equal(result.minAllowedPriceBrl, 44.74);
  });

  it("deve detectar ruptura iminente no Leite UHT via banco SQL", () => {
    const service = new RetailService();
    const replenishment = service.auditReplenishment(7);
    const leiteOrder = replenishment.pedidosSugeridos.find((p) => p.sku === "LT-003");

    assert.ok(leiteOrder, "Leite UHT deveria aparecer na lista de compras");
    assert.equal(leiteOrder.isStockoutRisk, true);
    assert.equal(leiteOrder.qtyToOrder, 434);
  });

  it("deve bloquear promoção abaixo da margem mínima da categoria no SQL", () => {
    const service = new RetailService();
    const attempt = service.applyPricePromotion("AC-001", 39.90);

    assert.equal("blocked" in attempt && attempt.blocked, true);
  });
});
