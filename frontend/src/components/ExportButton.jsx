import * as XLSX from 'xlsx';
import { formatTransactionType } from '../utils/format';

export default function ExportButton({ transactions, statementInfo }) {
  function handleExport() {
    const rows = transactions.map((tx) => ({
      Fecha: tx.date || '',
      'Descripción original': tx.original_description || '',
      Descripción: tx.cleaned_description || '',
      Categoría: tx.category || '',
      Tipo: formatTransactionType(tx.transaction_type),
      Cuotas: tx.installments ?? '',
      'Monto (COP)': tx.amount != null ? Number(tx.amount) : '',
      'Moneda original': tx.original_currency || '',
      'Monto original': tx.original_amount != null ? Number(tx.original_amount) : '',
      'Tasa de cambio': tx.exchange_rate != null ? Number(tx.exchange_rate) : '',
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Transacciones');

    // Set column widths
    worksheet['!cols'] = [
      { wch: 12 },  // Fecha
      { wch: 40 },  // Descripción original
      { wch: 30 },  // Descripción
      { wch: 22 },  // Categoría
      { wch: 12 },  // Tipo
      { wch: 10 },  // Cuotas
      { wch: 16 },  // Monto (COP)
      { wch: 14 },  // Moneda original
      { wch: 14 },  // Monto original
      { wch: 14 },  // Tasa de cambio
    ];

    const bank = statementInfo.bank || 'extracto';
    const period = statementInfo.statement_period_end || new Date().toISOString().slice(0, 10);
    XLSX.writeFile(workbook, `${bank}_${period}.xlsx`);
  }

  return (
    <button
      onClick={handleExport}
      className="flex items-center gap-2 bg-white border border-slate-200 hover:border-green-500 hover:bg-green-50 text-slate-700 hover:text-green-700 font-medium text-sm px-4 py-2 rounded-lg transition-colors shadow-sm"
    >
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
      </svg>
      Exportar Excel
    </button>
  );
}
