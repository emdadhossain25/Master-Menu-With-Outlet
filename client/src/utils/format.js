// 1650 -> "৳1,650.00"
const currency = new Intl.NumberFormat('en-BD', {
  style: 'currency',
  currency: 'BDT',
  currencyDisplay: 'narrowSymbol',
  minimumFractionDigits: 2,
});

export const formatMoney = (value) => currency.format(Number(value ?? 0));

export const formatDateTime = (iso) =>
  new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

// "" -> null, "12.5" -> 12.5 ; for optional number inputs
export const toNumberOrNull = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
