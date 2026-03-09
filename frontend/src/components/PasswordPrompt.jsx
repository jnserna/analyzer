import { useState } from 'react';

export default function PasswordPrompt({ onSubmit, error, loading }) {
  const [password, setPassword] = useState('');

  function handleSubmit(e) {
    e.preventDefault();
    if (password.trim()) onSubmit(password.trim());
  }

  return (
    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 w-full">
      <div className="flex items-start gap-3 mb-4">
        <svg className="w-6 h-6 text-amber-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
            d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
        </svg>
        <div>
          <p className="font-semibold text-amber-800">Este extracto está protegido con contraseña</p>
          <p className="text-amber-700 text-sm mt-1">
            La mayoría de extractos están protegidos con tu número de cédula o los últimos 4 dígitos de tu tarjeta.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Contraseña del PDF"
          className="flex-1 border border-amber-300 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-400 bg-white"
          disabled={loading}
          autoFocus
        />
        <button
          type="submit"
          disabled={loading || !password.trim()}
          className="bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white font-medium px-4 py-2 rounded-lg transition-colors"
        >
          {loading ? 'Verificando...' : 'Continuar'}
        </button>
      </form>

      {error && (
        <p className="mt-2 text-red-600 text-sm">{error}</p>
      )}
    </div>
  );
}
