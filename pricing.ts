import type { BagItem, Product, Sale } from '../types/store.ts';

export function formatPKR(amount: number, symbol = 'Rs.'): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `${symbol} ${safe.toLocaleString('en-PK')}`;
}

export function sanitizeWhatsAppNumber(raw: string): string {
  return (raw || '').replace(/[^\d]/g, '');
}

export function isSaleCurrentlyActive(sale: Sale, nowMs = Date.now()): boolean {
  if (!sale.isActive) return false;
  if (sale.startDate) {
    const startMs = Date.parse(sale.startDate);
    if (!Number.isNaN(startMs) && nowMs < startMs) return false;
  }
  if (sale.endDate) {
    const endMs = Date.parse(sale.endDate);
    if (!Number.isNaN(endMs) && nowMs > endMs) return false;
  }
  return true;
}

export interface EffectivePricingResult {
  effectivePrice: number;
  compareAtPrice: number | null;
  discountPercent: number;
  activeSaleBadge: string | null;
  activeSaleName: string | null;
  activeSaleEndDate: string | null;
}

/**
 * Computes effective selling price without unintended discount stacking.
 * Picks the single best active promotional campaign if applicable, otherwise uses
 * the product's own sellingPrice / originalPrice.
 */
export function computeEffectiveProductPrice(
  product: {
    id: number;
    categoryId: number | null;
    sellingPrice: number;
    originalPrice: number | null;
  },
  sales: Sale[],
  nowMs = Date.now(),
): EffectivePricingResult {
  const basePrice = Math.max(0, Number(product.sellingPrice) || 0);
  const manualOriginal =
    product.originalPrice && product.originalPrice > basePrice
      ? Number(product.originalPrice)
      : null;

  let bestPrice = basePrice;
  let bestSale: Sale | null = null;

  for (const sale of sales) {
    if (!isSaleCurrentlyActive(sale, nowMs)) continue;

    let applies = false;
    if (sale.scope === 'all') {
      applies = true;
    } else if (
      sale.scope === 'categories' &&
      product.categoryId !== null &&
      sale.categoryIds.includes(product.categoryId)
    ) {
      applies = true;
    } else if (sale.scope === 'products' && sale.productIds.includes(product.id)) {
      applies = true;
    }

    if (!applies) continue;

    let candidatePrice = basePrice;
    if (sale.discountType === 'percentage') {
      const pct = Math.min(95, Math.max(0, Number(sale.discountValue) || 0));
      candidatePrice = Math.round(basePrice * (1 - pct / 100));
    } else {
      const fixed = Math.max(0, Number(sale.discountValue) || 0);
      candidatePrice = Math.max(0, Math.round(basePrice - fixed));
    }

    if (candidatePrice < bestPrice) {
      bestPrice = candidatePrice;
      bestSale = sale;
    }
  }

  if (bestSale && bestPrice < basePrice) {
    const compareAt = manualOriginal && manualOriginal > basePrice ? manualOriginal : basePrice;
    const discountPercent =
      compareAt > 0 ? Math.max(1, Math.round(((compareAt - bestPrice) / compareAt) * 100)) : 0;

    return {
      effectivePrice: bestPrice,
      compareAtPrice: compareAt,
      discountPercent,
      activeSaleBadge: bestSale.badgeText || bestSale.name,
      activeSaleName: bestSale.name,
      activeSaleEndDate: bestSale.endDate,
    };
  }

  if (manualOriginal && manualOriginal > basePrice) {
    const discountPercent = Math.max(
      1,
      Math.round(((manualOriginal - basePrice) / manualOriginal) * 100),
    );
    return {
      effectivePrice: basePrice,
      compareAtPrice: manualOriginal,
      discountPercent,
      activeSaleBadge: null,
      activeSaleName: null,
      activeSaleEndDate: null,
    };
  }

  return {
    effectivePrice: basePrice,
    compareAtPrice: null,
    discountPercent: 0,
    activeSaleBadge: null,
    activeSaleName: null,
    activeSaleEndDate: null,
  };
}

export function buildWhatsAppProductUrl(params: {
  whatsappNumber: string;
  storeName: string;
  product: Product;
  quantity: number;
  variantLabel?: string;
  productUrl: string;
  currencySymbol?: string;
}): string | null {
  const digits = sanitizeWhatsAppNumber(params.whatsappNumber);
  if (!digits) return null;

  const sym = params.currencySymbol || 'Rs.';
  const lines = [
    `Hello ${params.storeName || 'Multi Mega'}!`,
    '',
    'I would like to order:',
    '',
    `Product: ${params.product.name}`,
    params.variantLabel ? `Option: ${params.variantLabel}` : '',
    `Price: ${formatPKR(params.product.effectivePrice, sym)}`,
    `Quantity: ${params.quantity}`,
    `Total: ${formatPKR(params.product.effectivePrice * params.quantity, sym)}`,
    `Product Link: ${params.productUrl}`,
    '',
    'Please share further ordering details.',
  ].filter((line, idx, arr) => {
    if (line === '' && arr[idx - 1] === '') return false;
    return line !== '' || idx === 1 || idx === 3 || idx === arr.length - 2;
  });

  return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function buildWhatsAppBagUrl(params: {
  whatsappNumber: string;
  storeName: string;
  items: BagItem[];
  originUrl: string;
  currencySymbol?: string;
}): string | null {
  const digits = sanitizeWhatsAppNumber(params.whatsappNumber);
  if (!digits || params.items.length === 0) return null;

  const sym = params.currencySymbol || 'Rs.';
  const total = params.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);

  const itemBlocks = params.items.map((item, idx) => {
    const parts = [
      `${idx + 1}. ${item.name}${item.variantLabel ? ` (${item.variantLabel})` : ''}`,
      `   Qty: ${item.quantity} × ${formatPKR(item.unitPrice, sym)} = ${formatPKR(item.unitPrice * item.quantity, sym)}`,
      `   Link: ${params.originUrl}/product/${item.slug}`,
    ];
    return parts.join('\n');
  });

  const message = [
    `Hello ${params.storeName || 'Multi Mega'}!`,
    '',
    'I would like to place an order for the following items:',
    '',
    ...itemBlocks,
    '',
    `Order Total: ${formatPKR(total, sym)}`,
    '',
    'Please share delivery and confirmation details.',
  ].join('\n');

  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
