export default function LoadingState({ stage }) {
  const stages = [
    { key: 'reading', label: 'Leyendo tu extracto...' },
    { key: 'analyzing', label: 'Analizando transacciones...' },
    { key: 'validating', label: 'Verificando resultados...' },
  ];

  const currentIndex = stages.findIndex((s) => s.key === stage);

  return (
    <div className="flex flex-col items-center gap-6 py-10">
      <div className="relative w-16 h-16">
        <div className="absolute inset-0 rounded-full border-4 border-blue-100" />
        <div className="absolute inset-0 rounded-full border-4 border-blue-500 border-t-transparent animate-spin" />
      </div>

      <div className="text-center">
        <p className="text-slate-800 font-semibold text-lg">
          {stages[currentIndex]?.label || 'Procesando...'}
        </p>
      </div>

      <div className="flex gap-2">
        {stages.map((s, i) => (
          <div
            key={s.key}
            className={[
              'h-1.5 rounded-full transition-all duration-500',
              i < currentIndex ? 'w-8 bg-blue-500' :
              i === currentIndex ? 'w-8 bg-blue-400 animate-pulse' :
              'w-8 bg-slate-200',
            ].join(' ')}
          />
        ))}
      </div>
    </div>
  );
}
