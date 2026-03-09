import { useState } from 'react';
import UploadZone from './components/UploadZone';
import PasswordPrompt from './components/PasswordPrompt';
import LoadingState from './components/LoadingState';
import SummaryCard from './components/SummaryCard';
import { formatCOP, formatDate, formatTransactionType } from './utils/format';
import TransactionTable from './components/TransactionTable';
import CategoryChart from './components/CategoryChart';
import ExportButton from './components/ExportButton';

const STAGE_SEQUENCE = ['reading', 'analyzing', 'validating'];

export default function App() {
  const [file, setFile] = useState(null);
  const [stage, setStage] = useState(null); // null | 'reading' | 'analyzing' | 'validating'
  const [needsPassword, setNeedsPassword] = useState(false);
  const [passwordError, setPasswordError] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  async function submitFile(selectedFile, password = null) {
    setError(null);
    setResult(null);
    setNeedsPassword(false);
    setPasswordError(null);
    setStage('reading');

    const formData = new FormData();
    formData.append('file', selectedFile);
    if (password) formData.append('password', password);

    // Transition through loading stages visually
    const stageTimer1 = setTimeout(() => setStage('analyzing'), 1500);
    const stageTimer2 = setTimeout(() => setStage('validating'), 5000);

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        body: formData,
      });

      clearTimeout(stageTimer1);
      clearTimeout(stageTimer2);

      const data = await response.json();

      if (!response.ok) {
        const detail = data.detail || {};
        const code = detail.code || 'INTERNAL_ERROR';
        const message = detail.message || 'Ocurrió un error inesperado.';

        if (code === 'PASSWORD_REQUIRED') {
          setNeedsPassword(true);
          setStage(null);
          return;
        }
        if (code === 'WRONG_PASSWORD') {
          setPasswordError(message);
          setStage(null);
          return;
        }
        setStage(null);
        setError(message);
        return;
      }

      setStage(null);
      setResult(data);
    } catch (err) {
      clearTimeout(stageTimer1);
      clearTimeout(stageTimer2);
      setStage(null);
      setError('No se pudo conectar con el servidor. Asegúrate de que el backend esté corriendo.');
    }
  }

  function handleFileSelected(selectedFile) {
    setFile(selectedFile);
    setNeedsPassword(false);
    setPasswordError(null);
    setResult(null);
    setError(null);
    submitFile(selectedFile);
  }

  function handlePasswordSubmit(password) {
    setPasswordError(null);
    setStage('reading');
    submitFile(file, password);
  }

  function handleReset() {
    setFile(null);
    setStage(null);
    setNeedsPassword(false);
    setPasswordError(null);
    setResult(null);
    setError(null);
  }

  const isLoading = stage !== null;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 shadow-sm">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-blue-700 leading-tight">
              Analizador de Extractos
            </h1>
            <p className="text-slate-500 text-sm">
              Sube tu extracto de tarjeta de crédito y obtén un desglose completo de tus gastos
            </p>
          </div>
          {result && (
            <button
              onClick={handleReset}
              className="text-sm text-blue-600 hover:text-blue-800 font-medium border border-blue-200 rounded-lg px-3 py-1.5 hover:bg-blue-50 transition-colors"
            >
              Analizar otro extracto
            </button>
          )}
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        {/* Upload area — always visible unless showing results */}
        {!result && (
          <section className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
            <h2 className="text-slate-800 font-semibold mb-4">Sube tu extracto en PDF</h2>
            <UploadZone onFileSelected={handleFileSelected} disabled={isLoading} />

            {/* Loading */}
            {isLoading && <LoadingState stage={stage} />}

            {/* Password prompt */}
            {needsPassword && !isLoading && (
              <div className="mt-4">
                <PasswordPrompt
                  onSubmit={handlePasswordSubmit}
                  error={passwordError}
                  loading={isLoading}
                />
              </div>
            )}

            {/* General error */}
            {error && !isLoading && (
              <div className="mt-4 flex items-start gap-2 bg-red-50 border border-red-200 rounded-xl p-4">
                <svg className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p className="text-red-700 text-sm">{error}</p>
              </div>
            )}
          </section>
        )}

        {/* Results */}
        {result && (
          <>
            <SummaryCard
              statementInfo={result.statement_info}
              bankId={result.bank_id}
              validation={result.validation}
            />

            {/* Fix 5: Installment summary */}
            <InstallmentSummary transactions={result.transactions} />

            <div className="flex items-center justify-between">
              <h2 className="text-slate-800 font-semibold text-lg">Transacciones</h2>
              <ExportButton
                transactions={result.transactions}
                statementInfo={result.statement_info}
              />
            </div>

            <TransactionTable transactions={result.transactions} />

            <CategoryChart transactions={result.transactions} />

            {/* Warnings: duplicates and suspicious dates */}
            <Warnings validation={result.validation} transactions={result.transactions} />
          </>
        )}
      </main>

      <footer className="text-center py-8 text-slate-400 text-xs">
        Tus datos nunca se almacenan. Todo se procesa en memoria y se descarta al instante.
      </footer>
    </div>
  );
}

// Fix 5: Installment breakdown summary
function InstallmentSummary({ transactions }) {
  const withData = transactions.filter(tx => tx.one_installment_transaction !== undefined);
  if (withData.length === 0) return null;

  const oneInstallment = transactions.filter(tx => tx.one_installment_transaction === true).length;
  const multiInstallment = transactions.filter(tx => tx.one_installment_transaction === false).length;

  return (
    <div className="flex gap-3 flex-wrap">
      <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-sm">
        <span className="w-2.5 h-2.5 rounded-full bg-blue-500 flex-shrink-0" />
        <span className="text-slate-700 text-sm">
          <span className="font-semibold">{oneInstallment}</span> compras a 1 cuota
        </span>
      </div>
      <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-sm">
        <span className="w-2.5 h-2.5 rounded-full bg-amber-400 flex-shrink-0" />
        <span className="text-slate-700 text-sm">
          <span className="font-semibold">{multiInstallment}</span> compras en más de 1 cuota
        </span>
      </div>
    </div>
  );
}

// Fix 4: Warnings with full transaction table for suspicious dates
function Warnings({ validation, transactions }) {
  const hasDuplicates = validation?.duplicates_flagged?.length > 0;
  const hasSuspicious = validation?.suspicious_dates?.length > 0;

  if (!hasDuplicates && !hasSuspicious) return null;

  return (
    <div className="space-y-3">
      {hasDuplicates && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <p className="font-semibold text-amber-800 text-sm mb-2">
            Posibles transacciones duplicadas ({validation.duplicates_flagged.length})
          </p>
          <ul className="text-amber-700 text-sm space-y-1">
            {validation.duplicates_flagged.map((d, i) => (
              <li key={i}>
                • {formatDate(d.date)} · {d.description} · {formatCOP(parseFloat(d.amount))}
              </li>
            ))}
          </ul>
        </div>
      )}

      {hasSuspicious && (
        <div className="bg-red-50 border border-red-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-red-200">
            <p className="font-semibold text-red-800 text-sm">
              Transacciones con fechas fuera del período ({validation.suspicious_dates.length})
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px]">
              <thead className="bg-red-100">
                <tr>
                  {['Fecha', 'Descripción', 'Categoría', 'Tipo', 'Cuotas', 'Monto'].map(h => (
                    <th key={h} className="px-3 py-2 text-left text-xs font-semibold text-red-700 uppercase tracking-wide whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-red-100">
                {validation.suspicious_dates.map((tx, i) => (
                  <tr key={i} className="hover:bg-red-100 transition-colors">
                    <td className="px-3 py-2 text-sm text-red-800 whitespace-nowrap">{formatDate(tx.date)}</td>
                    <td className="px-3 py-2 text-sm text-red-900 font-medium">
                      {tx.cleaned_description || tx.original_description}
                    </td>
                    <td className="px-3 py-2 text-sm text-red-700">{tx.category || '—'}</td>
                    <td className="px-3 py-2 text-sm text-red-700">{formatTransactionType(tx.transaction_type)}</td>
                    <td className="px-3 py-2 text-sm text-red-700">{tx.installments ?? '—'}</td>
                    <td className="px-3 py-2 text-sm font-semibold text-red-900 whitespace-nowrap">
                      {formatCOP(tx.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
