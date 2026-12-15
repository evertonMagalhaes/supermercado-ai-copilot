export interface MarkdownInput {
  costBrl: number;
  currentPriceBrl: number;
  minMarginPct: number;
  currentStock: number;
  dailyUsage: number;
  daysUntilExpiry: number;
}

export function calculateMarkdownPricing(input: MarkdownInput) {
  const expectedUseBeforeExpiry = input.dailyUsage * input.daysUntilExpiry;
  const atRiskQty = Math.max(0, input.currentStock - expectedUseBeforeExpiry);
  const potentialLossBrl = atRiskQty * input.costBrl;

  // Preço piso que garante a margem mínima configurada para a categoria
  const minAllowedPrice = input.costBrl / (1 - input.minMarginPct / 100);
  // Sugere um preço promocional próximo ao piso para acelerar o giro sem violar a margem
  const suggestedPromoPrice = Math.min(
    input.currentPriceBrl,
    Number((minAllowedPrice * 1.01).toFixed(2))
  );

  return {
    atRiskQty: Number(atRiskQty.toFixed(1)),
    potentialLossBrl: Number(potentialLossBrl.toFixed(2)),
    minAllowedPriceBrl: Number(minAllowedPrice.toFixed(2)),
    suggestedPromoPriceBrl: suggestedPromoPrice,
  };
}

export interface ReplenishmentInput {
  currentStock: number;
  dailyUsage: number;
  unitCostBrl: number;
  targetDays?: number;
  safetyBufferPct?: number;
}

export function calculateReplenishment(input: ReplenishmentInput) {
  const targetDays = input.targetDays ?? 7;
  const safetyBufferPct = input.safetyBufferPct ?? 15;

  const daysOfStockRemaining = input.currentStock / input.dailyUsage;
  const isStockoutRisk = daysOfStockRemaining < 3;

  const idealStock = input.dailyUsage * targetDays * (1 + safetyBufferPct / 100);
  const qtyToOrder = Math.max(0, Math.ceil(idealStock - input.currentStock));
  const estimatedOrderCostBrl = qtyToOrder * input.unitCostBrl;

  return {
    daysOfStockRemaining: Number(daysOfStockRemaining.toFixed(2)),
    isStockoutRisk,
    qtyToOrder,
    estimatedOrderCostBrl: Number(estimatedOrderCostBrl.toFixed(2)),
  };
}
