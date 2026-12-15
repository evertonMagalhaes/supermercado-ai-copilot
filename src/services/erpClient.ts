import { calculateMarkdownPricing } from "../domain/retailRules.ts";

interface ErpProductPayload {
  codigo_barras: string;
  descricao: string;
  custo: number;
  preco_atual: number;
  margem_minima_secao: number;
  saldo_estoque: number;
  venda_media_dia: number;
  dias_para_vencer: number;
}

export async function analyzeExternalEan(ean: string) {
  const cleanEan = ean.replace(/\D/g, ""); // Remove espaços ou traços

  // 1. Busca o produto na base separada da empresa
  const response = await fetch(`${process.env.ERP_API_URL}/produtos/${cleanEan}`, {
    headers: { Authorization: `Bearer ${process.env.ERP_API_TOKEN}` },
  });

  if (!response.ok) {
    return { error: `EAN ${cleanEan} não encontrado na base da empresa.` };
  }

  const erpData = (await response.json()) as ErpProductPayload;

  // 2. Adapta os nomes dos campos do ERP e reaproveita a regra de negócio intacta
  const analysis = calculateMarkdownPricing({
    costBrl: erpData.custo,
    currentPriceBrl: erpData.preco_atual,
    minMarginPct: erpData.margem_minima_secao,
    currentStock: erpData.saldo_estoque,
    dailyUsage: erpData.venda_media_dia,
    daysUntilExpiry: erpData.dias_para_vencer,
  });

  return {
    ean: erpData.codigo_barras,
    produto: erpData.descricao,
    ...analysis,
  };
}
