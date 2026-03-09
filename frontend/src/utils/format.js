/**
 * Format a number as Colombian peso currency.
 * Uses periods for thousands separators, no decimals.
 * Example: 1350000 → "$1.350.000"
 */
export function formatCOP(value) {
  if (value === null || value === undefined || value === '') return '—';
  const num = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(num)) return '—';
  const formatted = Math.abs(num).toLocaleString('es-CO', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
  return num < 0 ? `-$${formatted}` : `$${formatted}`;
}

/**
 * Format an ISO date string (YYYY-MM-DD) to a readable Spanish date.
 * Example: "2024-11-15" → "15 nov 2024"
 */
export function formatDate(isoDate) {
  if (!isoDate) return '—';
  try {
    const [year, month, day] = isoDate.split('-');
    const date = new Date(Number(year), Number(month) - 1, Number(day));
    return date.toLocaleDateString('es-CO', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return isoDate;
  }
}

/**
 * Map transaction_type enum to a Spanish label.
 */
export function formatTransactionType(type) {
  const map = {
    purchase: 'Compra',
    fee: 'Cargo',
    interest: 'Interés',
    insurance: 'Seguro',
    cash_advance: 'Avance',
    tax: 'Impuesto',
    other: 'Otro',
  };
  return map[type] || type;
}

/**
 * Export transactions to a CSV string using semicolons as separators.
 * Encoded as UTF-8 with BOM for Excel compatibility.
 */
export function buildCSV(transactions, statementInfo) {
  const BOM = '\uFEFF';
  const headers = [
    'Fecha',
    'Descripción original',
    'Descripción',
    'Categoría',
    'Tipo',
    'Monto (COP)',
    'Moneda original',
    'Monto original',
    'Tasa de cambio',
  ];

  const rows = transactions.map((tx) => [
    tx.date || '',
    tx.original_description || '',
    tx.cleaned_description || '',
    tx.category || '',
    formatTransactionType(tx.transaction_type),
    tx.amount != null ? String(tx.amount) : '',
    tx.original_currency || '',
    tx.original_amount != null ? String(tx.original_amount) : '',
    tx.exchange_rate != null ? String(tx.exchange_rate) : '',
  ]);

  const csvContent = [headers, ...rows]
    .map((row) =>
      row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';')
    )
    .join('\r\n');

  return BOM + csvContent;
}
