/** Rupiah amounts are whole integers everywhere: no cents, no floats in storage. */
export function formatIdr(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(Math.round(amount));
  return `${sign}Rp${abs.toLocaleString('en-US')}`;
}

/** "Rp150k" style for tight spaces. */
export function formatIdrShort(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000)
    return `${sign}Rp${(abs / 1_000_000).toLocaleString('en-US', { maximumFractionDigits: 1 })}M`;
  if (abs >= 1_000)
    return `${sign}Rp${(abs / 1_000).toLocaleString('en-US', { maximumFractionDigits: 0 })}k`;
  return formatIdr(amount);
}

/**
 * Midtrans fees differ by method and are not returned in the notification, so
 * Clearmoot records an estimate and labels it as one. Published rates, Nov 2026.
 */
export function estimateGatewayFee(paymentType: string | undefined, amount: number): number {
  switch (paymentType) {
    case 'qris':
      return Math.ceil(amount * 0.007);
    case 'gopay':
    case 'shopeepay':
      return Math.ceil(amount * 0.02);
    case 'bank_transfer':
    case 'echannel':
    case 'permata':
      return 4_000;
    case 'credit_card':
      return Math.ceil(amount * 0.029) + 2_000;
    case 'cstore':
      return 5_000;
    default:
      return 0;
  }
}
