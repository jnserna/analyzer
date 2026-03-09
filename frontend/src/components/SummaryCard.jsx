import { formatCOP, formatDate } from '../utils/format';

const BANK_NAMES = {
  bancolombia: 'Bancolombia',
  davivienda: 'Davivienda',
  bbva: 'BBVA Colombia',
  banco_de_bogota: 'Banco de Bogotá',
  scotiabank_colpatria: 'Scotiabank Colpatria',
  nu: 'Nu Colombia',
  banco_de_occidente: 'Banco de Occidente',
  banco_popular: 'Banco Popular',
};

export default function SummaryCard({ statementInfo, bankId, validation }) {
  const bankName = BANK_NAMES[bankId] || statementInfo.bank || bankId;

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-blue-700 px-6 py-4 text-white">
        <p className="text-blue-100 text-sm font-medium">Extracto de tarjeta de crédito</p>
        <h2 className="text-2xl font-bold mt-0.5">{bankName}</h2>
        {statementInfo.card_last_four_digits && (
          <p className="text-blue-200 text-sm mt-1">
            Tarjeta terminada en •••• {statementInfo.card_last_four_digits}
          </p>
        )}
      </div>

      {/* Key figures */}
      <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-y sm:divide-y-0 divide-slate-100">
        <Stat
          label="Total a pagar"
          value={formatCOP(statementInfo.total_billed)}
          highlight
        />
        <Stat
          label="Pago mínimo"
          value={statementInfo.minimum_payment != null ? formatCOP(statementInfo.minimum_payment) : '—'}
        />
        <Stat
          label="Fecha límite"
          value={formatDate(statementInfo.payment_due_date)}
        />
        <Stat
          label="Período"
          value={
            statementInfo.statement_period_start
              ? `${formatDate(statementInfo.statement_period_start)} – ${formatDate(statementInfo.statement_period_end)}`
              : '—'
          }
          small
        />
      </div>

      {/* Validation banner */}
      <ValidationBanner validation={validation} />
    </div>
  );
}

function Stat({ label, value, highlight, small }) {
  return (
    <div className="px-4 py-4">
      <p className="text-slate-500 text-xs font-medium uppercase tracking-wide">{label}</p>
      <p className={[
        'font-semibold mt-0.5',
        small ? 'text-sm text-slate-700' : 'text-xl text-slate-900',
        highlight ? 'text-blue-700' : '',
      ].join(' ')}>
        {value}
      </p>
    </div>
  );
}

function ValidationBanner({ validation }) {
  if (!validation) return null;

  const pct = validation.reconciliation_pct != null ? parseFloat(validation.reconciliation_pct) : null;
  const pctLabel = pct != null ? `${pct.toFixed(1)}% reconciliado` : '';

  if (validation.total_match) {
    return (
      <div className="flex items-center gap-2 px-6 py-3 bg-emerald-50 border-t border-emerald-100">
        <svg className="w-5 h-5 text-emerald-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <span className="text-emerald-700 text-sm font-medium">
          Verificación exitosa — {pctLabel || 'los totales coinciden con el Pago Mínimo'}
        </span>
      </div>
    );
  }

  if (validation.reported_total == null) {
    return (
      <div className="flex items-center gap-2 px-6 py-3 bg-slate-50 border-t border-slate-100">
        <svg className="w-5 h-5 text-slate-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
            d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <span className="text-slate-500 text-sm">{validation.note || 'No se pudo verificar el Pago Mínimo.'}</span>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-2 px-6 py-3 bg-amber-50 border-t border-amber-100">
      <svg className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
      </svg>
      <div className="text-amber-700 text-sm">
        <span className="font-medium">{pctLabel} — los totales no coinciden exactamente con el Pago Mínimo. </span>
        Suma calculada: {formatCOP(parseFloat(validation.calculated_total))}{' '}
        / Pago Mínimo reportado: {formatCOP(parseFloat(validation.reported_total))}{' '}
        (diferencia: {formatCOP(parseFloat(validation.difference))})
      </div>
    </div>
  );
}
