const BAR_CONFIG = [
    { delay: '0ms', heightClass: 'h-5', colorClass: 'from-cyan-400 to-sky-500' },
    { delay: '110ms', heightClass: 'h-8', colorClass: 'from-sky-400 to-blue-500' },
    { delay: '220ms', heightClass: 'h-11', colorClass: 'from-blue-400 to-indigo-500' },
    { delay: '330ms', heightClass: 'h-9', colorClass: 'from-indigo-400 to-violet-500' },
    { delay: '440ms', heightClass: 'h-12', colorClass: 'from-sky-300 to-cyan-500' },
    { delay: '550ms', heightClass: 'h-8', colorClass: 'from-cyan-400 to-indigo-500' },
    { delay: '660ms', heightClass: 'h-5', colorClass: 'from-indigo-400 to-sky-400' },
];

const SIZE_STYLES = {
    sm: { wrapper: 'h-6 gap-1', barWidth: 'w-1', scale: 'scale-y-75' },
    md: { wrapper: 'h-11 gap-1.5', barWidth: 'w-1.5', scale: '' },
    lg: { wrapper: 'h-14 gap-2', barWidth: 'w-2', scale: '' },
};

export function WaveLoader({ label = 'Loading...', size = 'md', fullScreen = false, inline = false, className = '' }) {
    const preset = SIZE_STYLES[size] ?? SIZE_STYLES.md;

    const bars = (<div className={`flex items-center justify-center ${preset.wrapper}`} aria-hidden="true">
      {BAR_CONFIG.map((bar, index) => (<span
          key={index}
          style={{ animationDelay: bar.delay }}
          className={`wave-bar ${preset.barWidth} ${bar.heightClass} ${preset.scale} rounded-full bg-gradient-to-t ${bar.colorClass} shadow-[0_0_12px_rgba(56,189,248,0.45)]`}
        />))}
    </div>);

    if (inline) {
        return (<div role="status" aria-live="polite" className={`inline-flex items-center justify-center gap-3 ${className}`}>
        {bars}
        {label && <span className="text-sm font-medium opacity-75">{label}</span>}
      </div>);
    }

    if (fullScreen) {
        return (<div role="status" aria-live="polite" className={`flex min-h-[55vh] w-full items-center justify-center px-4 ${className}`}>
        <div className="clay-card flex flex-col items-center gap-4 px-8 py-7">
          {bars}
          {label && (<p className="text-xs font-semibold tracking-wide text-base-content/75">
              {label}
            </p>)}
        </div>
      </div>);
    }

    return (<div role="status" aria-live="polite" className={`flex flex-col items-center justify-center gap-3 py-4 ${className}`}>
      {bars}
      {label && <p className="text-xs font-medium opacity-75">{label}</p>}
    </div>);
}
