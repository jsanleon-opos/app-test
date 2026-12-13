import React from 'react';

export interface MetricaProgresoCopia {
  label: string;
  valor: string;
}

export interface EstadoProgresoCopiaSeguridad {
  abierto: boolean;
  operacion: 'exportar' | 'importar';
  titulo: string;
  subtitulo?: string;
  porcentaje: number;
  etapa: string;
  estado: 'en_curso' | 'completado' | 'error' | 'cancelado';
  detalleResumen?: string;
  metricas?: MetricaProgresoCopia[];
  mensajeError?: string;
}

interface ProgresoCopiaSeguridadModalProps {
  progreso: EstadoProgresoCopiaSeguridad | null;
  onClose: () => void;
}

export const ProgresoCopiaSeguridadModal: React.FC<ProgresoCopiaSeguridadModalProps> = ({
  progreso,
  onClose,
}) => {
  if (!progreso || !progreso.abierto) return null;

  const pct = Math.max(0, Math.min(100, Math.round(progreso.porcentaje)));
  const esExportar = progreso.operacion === 'exportar';
  const enCurso = progreso.estado === 'en_curso';
  const completado = progreso.estado === 'completado';
  const esError = progreso.estado === 'error';
  const esCancelado = progreso.estado === 'cancelado';

  const colorIconoBg = completado
    ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
    : esError
    ? 'bg-rose-100 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800'
    : esCancelado
    ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800'
    : 'bg-indigo-100 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800';

  const iconoClase = completado
    ? 'fa-solid fa-circle-check'
    : esError
    ? 'fa-solid fa-triangle-exclamation'
    : esCancelado
    ? 'fa-solid fa-circle-info'
    : esExportar
    ? 'fa-solid fa-cloud-arrow-down'
    : 'fa-solid fa-cloud-arrow-up';

  const colorBarra = completado
    ? 'bg-emerald-500'
    : esError
    ? 'bg-rose-500'
    : esCancelado
    ? 'bg-amber-500'
    : 'bg-indigo-600';

  const colorPorcentaje = completado
    ? 'text-emerald-600 dark:text-emerald-400'
    : esError
    ? 'text-rose-600 dark:text-rose-400'
    : esCancelado
    ? 'text-amber-600 dark:text-amber-400'
    : 'text-indigo-600 dark:text-indigo-400';

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-850 rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4">
        {/* Cabecera compacta */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`h-10 w-10 rounded-xl border flex items-center justify-center text-base shrink-0 ${colorIconoBg}`}
            >
              <i className={iconoClase}></i>
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900 dark:text-white leading-tight truncate">
                {progreso.titulo}
              </h3>
              {progreso.subtitulo && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {progreso.subtitulo}
                </p>
              )}
            </div>
          </div>

          {!enCurso && (
            <button
              type="button"
              onClick={onClose}
              className="h-7 w-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-xs cursor-pointer transition-colors shrink-0"
              title="Cerrar"
            >
              <i className="fa-solid fa-xmark"></i>
            </button>
          )}
        </div>

        {/* Barra de estado con evolución hasta 100 % */}
        <div className="space-y-2 bg-slate-50 dark:bg-slate-900/70 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {enCurso && (
                <i className="fa-solid fa-circle-notch fa-spin text-indigo-600 dark:text-indigo-400 text-xs shrink-0"></i>
              )}
              {completado && (
                <i className="fa-solid fa-check text-emerald-600 dark:text-emerald-400 text-xs shrink-0"></i>
              )}
              {esError && (
                <i className="fa-solid fa-xmark text-rose-600 dark:text-rose-400 text-xs shrink-0"></i>
              )}
              {esCancelado && (
                <i className="fa-solid fa-ban text-amber-600 dark:text-amber-400 text-xs shrink-0"></i>
              )}
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 leading-snug">
                {progreso.etapa}
              </span>
            </div>
            <span className={`text-sm font-black font-mono shrink-0 ${colorPorcentaje}`}>
              {pct}%
            </span>
          </div>

          <div
            className="w-full h-3 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ease-out ${colorBarra}`}
              style={{ width: `${pct}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 dark:text-slate-500 pt-0.5">
            <span>0%</span>
            <span>
              {enCurso
                ? esExportar
                  ? 'Procesando copia de seguridad...'
                  : 'Restaurando datos en IndexedDB...'
                : completado
                ? 'Proceso finalizado correctamente'
                : esCancelado
                ? 'Proceso cancelado'
                : 'Proceso interrumpido'}
            </span>
            <span>100%</span>
          </div>
        </div>

        {/* Resumen final cuando llega al 100% */}
        {completado && (progreso.detalleResumen || (progreso.metricas && progreso.metricas.length > 0)) && (
          <div className="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/80 space-y-2.5">
            {progreso.metricas && progreso.metricas.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                {progreso.metricas.map((m, idx) => (
                  <div
                    key={idx}
                    className="bg-white/90 dark:bg-slate-900/70 px-2.5 py-1.5 rounded-lg border border-emerald-200/70 dark:border-emerald-900/60"
                  >
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                      {m.label}
                    </div>
                    <div className="text-xs font-black font-mono text-slate-900 dark:text-white">
                      {m.valor}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {progreso.detalleResumen && (
              <p className="text-[11px] text-emerald-900 dark:text-emerald-200 leading-relaxed">
                {progreso.detalleResumen}
              </p>
            )}
          </div>
        )}

        {/* Mensaje de error si falla */}
        {esError && progreso.mensajeError && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-800 dark:text-rose-200 leading-relaxed">
            {progreso.mensajeError}
          </div>
        )}

        {/* Aviso si el usuario cancela el selector de carpeta */}
        {esCancelado && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200 leading-relaxed">
            Se canceló la selección de destino. No se ha guardado ningún archivo.
          </div>
        )}

        {/* Pie de ventana */}
        <div className="flex items-center justify-end pt-1">
          {enCurso ? (
            <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium">
              No cierres esta ventana hasta llegar al 100%
            </span>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className={`px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer transition-colors ${
                completado
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : esError
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-slate-700 hover:bg-slate-800'
              }`}
            >
              Cerrar
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
