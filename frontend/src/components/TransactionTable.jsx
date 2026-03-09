import { useState, useMemo } from 'react';
import { formatCOP, formatDate, formatTransactionType } from '../utils/format';

const SORT_DIRECTIONS = { asc: 'desc', desc: 'asc' };

// These types are shown in the table but excluded from the purchase count.
const CARGO_TYPES = new Set(['fee', 'insurance', 'tax']);

export default function TransactionTable({ transactions }) {
  const [sortKey, setSortKey] = useState('date');
  const [sortDir, setSortDir] = useState('asc');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterOneInstallment, setFilterOneInstallment] = useState(false);

  const categories = useMemo(() => {
    const set = new Set(transactions.map((t) => t.category).filter(Boolean));
    return ['', ...Array.from(set).sort()];
  }, [transactions]);

  const types = useMemo(() => {
    const set = new Set(transactions.map((t) => t.transaction_type).filter(Boolean));
    return ['', ...Array.from(set).sort()];
  }, [transactions]);

  // Only show the one-installment filter if at least one transaction has the field
  const hasInstallmentData = useMemo(
    () => transactions.some((t) => t.one_installment_transaction !== undefined),
    [transactions]
  );

  const filtered = useMemo(() => {
    return transactions.filter((tx) => {
      if (filterCategory && tx.category !== filterCategory) return false;
      if (filterType && tx.transaction_type !== filterType) return false;
      if (filterOneInstallment && tx.one_installment_transaction !== true) return false;
      return true;
    });
  }, [transactions, filterCategory, filterType, filterOneInstallment]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      let va = a[sortKey] ?? '';
      let vb = b[sortKey] ?? '';
      if (sortKey === 'amount') {
        va = parseFloat(va) || 0;
        vb = parseFloat(vb) || 0;
      } else {
        va = String(va).toLowerCase();
        vb = String(vb).toLowerCase();
      }
      if (va < vb) return sortDir === 'asc' ? -1 : 1;
      if (va > vb) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }, [filtered, sortKey, sortDir]);

  function handleSort(key) {
    if (sortKey === key) {
      setSortDir(SORT_DIRECTIONS[sortDir]);
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  }

  function SortIcon({ col }) {
    if (sortKey !== col) return <span className="text-slate-300 ml-1">↕</span>;
    return <span className="text-blue-500 ml-1">{sortDir === 'asc' ? '↑' : '↓'}</span>;
  }

  const thClass = 'px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide cursor-pointer select-none hover:text-blue-600 whitespace-nowrap';

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap gap-3 items-center">
        <span className="text-slate-700 font-semibold text-sm">
          {sorted.filter(tx => !CARGO_TYPES.has(tx.transaction_type)).length} transacciones
          {sorted.some(tx => CARGO_TYPES.has(tx.transaction_type)) && (
            <span className="text-slate-400 font-normal ml-1">
              (+{sorted.filter(tx => CARGO_TYPES.has(tx.transaction_type)).length} cargos bancarios)
            </span>
          )}
        </span>
        <div className="flex gap-2 ml-auto flex-wrap items-center">
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="text-sm border border-slate-200 rounded-lg px-2 py-1.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-300"
          >
            <option value="">Todas las categorías</option>
            {categories.slice(1).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="text-sm border border-slate-200 rounded-lg px-2 py-1.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-300"
          >
            <option value="">Todos los tipos</option>
            {types.slice(1).map((t) => (
              <option key={t} value={t}>{formatTransactionType(t)}</option>
            ))}
          </select>
          {hasInstallmentData && (
            <button
              onClick={() => setFilterOneInstallment((v) => !v)}
              className={[
                'text-sm px-3 py-1.5 rounded-lg border font-medium transition-colors',
                filterOneInstallment
                  ? 'bg-blue-600 border-blue-600 text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-blue-400 hover:text-blue-700',
              ].join(' ')}
            >
              Solo 1 cuota
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[700px]">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className={thClass} onClick={() => handleSort('date')}>
                Fecha <SortIcon col="date" />
              </th>
              <th className={thClass} onClick={() => handleSort('cleaned_description')}>
                Descripción <SortIcon col="cleaned_description" />
              </th>
              <th className={thClass} onClick={() => handleSort('category')}>
                Categoría <SortIcon col="category" />
              </th>
              <th className={thClass} onClick={() => handleSort('transaction_type')}>
                Tipo <SortIcon col="transaction_type" />
              </th>
              <th className={thClass} onClick={() => handleSort('installments')}>
                Cuotas <SortIcon col="installments" />
              </th>
              <th className={`${thClass} text-right`} onClick={() => handleSort('amount')}>
                Monto <SortIcon col="amount" />
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sorted.map((tx, i) => (
              <tr key={i} className="hover:bg-slate-50 transition-colors">
                <td className="px-3 py-2.5 text-sm text-slate-600 whitespace-nowrap">
                  {formatDate(tx.date)}
                </td>
                <td className="px-3 py-2.5">
                  <p className="text-sm text-slate-800 font-medium leading-snug">
                    {tx.cleaned_description || tx.original_description}
                  </p>
                  {tx.original_currency && (
                    <p className="text-xs text-slate-400 mt-0.5">
                      {tx.original_currency} {tx.original_amount}
                      {tx.exchange_rate ? ` · TRM ${tx.exchange_rate.toLocaleString('es-CO')}` : ''}
                    </p>
                  )}
                </td>
                <td className="px-3 py-2.5">
                  <CategoryBadge category={tx.category} />
                </td>
                <td className="px-3 py-2.5">
                  <TypeBadge type={tx.transaction_type} />
                </td>
                <td className="px-3 py-2.5 text-sm text-slate-500 whitespace-nowrap">
                  {tx.installments ?? '—'}
                </td>
                <td className="px-3 py-2.5 text-right">
                  <span className={[
                    'text-sm font-semibold tabular-nums',
                    parseFloat(tx.amount) < 0 ? 'text-emerald-600' : 'text-slate-900',
                  ].join(' ')}>
                    {formatCOP(tx.amount)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {sorted.length === 0 && (
          <div className="text-center py-12 text-slate-400">
            No hay transacciones que coincidan con el filtro.
          </div>
        )}
      </div>
    </div>
  );
}

function CategoryBadge({ category }) {
  return (
    <span className="inline-block text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full font-medium max-w-[160px] truncate">
      {category || 'Sin categoría'}
    </span>
  );
}

function TypeBadge({ type }) {
  const colorMap = {
    purchase: 'bg-slate-100 text-slate-700',
    fee: 'bg-orange-50 text-orange-700',
    interest: 'bg-red-50 text-red-700',
    insurance: 'bg-purple-50 text-purple-700',
    cash_advance: 'bg-yellow-50 text-yellow-700',
    tax: 'bg-pink-50 text-pink-700',
    other: 'bg-slate-100 text-slate-500',
  };
  return (
    <span className={`inline-block text-xs px-2 py-0.5 rounded-full font-medium ${colorMap[type] || 'bg-slate-100 text-slate-500'}`}>
      {formatTransactionType(type)}
    </span>
  );
}
