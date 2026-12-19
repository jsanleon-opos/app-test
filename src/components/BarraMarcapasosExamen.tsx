import React from 'react';
import {
  calcularDesvioGlobalMarcapasos,
  evaluarEstadoPreguntaMarcapasos,
  formatearTiempoMarcapasos,
  ResumenRitmoExamen,
  UMBRAL_FRENO_SUPUESTO_SEG,
} from '../utils/marcapasosHelper';

interface ToggleModoMarcapasosProps {
  activo: boolean;
  onChange: (nuevoValor: boolean) => void;
  tiempoObjetivoPreguntaSegundos?: number;
  tiempoTotalObjetivoSegundos?: number;
  compacto?: boolean;
  etiquetaContexto?: string;
}

/**
 * Interruptor discreto para activar o desactivar el "Modo Marcapasos" antes o durante el examen.
 */
export const ToggleModoMarcapasos: React.FC<ToggleModoMarcapasosProps> = ({
  activo,
  onChange,
  tiempoObjetivoPreguntaSegundos,
  tiempoTotalObjetivoSegundos,
  compacto = false,
  etiquetaContexto,
}) => {
  if (compacto) {
    return (
      <button
        type="button"
        onClick={() => onChange(!activo)}
        className={`py-1 px-2 rounded-lg border text-[10px] font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
          activo
            ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
        }`}
        title={
          activo
            ? 'Modo Marcapasos activado: controla tu ritmo por pregunta y global (clic para repaso libre sin reloj)'
            : 'Modo Marcapasos desactivado: repaso libre sin reloj (clic para activar control de ritmo)'
        }
      >
        <i
          className={`fa-solid fa-gauge-high text-[9.5px] ${
            activo ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
          }`}
        ></i>
        <span>Marcapasos: {activo ? 'ON' : 'OFF'}</span>
      </button>
    );
  }

  return (
    <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          <i
            className={`fa-solid fa-gauge-high text-xs ${
              activo ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
            }`}
          ></i>
          <span className="text-xs font-black text-slate-800 dark:text-slate-100">
            Modo Marcapasos (control de ritmo)
          </span>
          <span
            className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${
              activo
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
            }`}
          >
            {activo ? 'Activado' : 'Repaso libre'}
          </span>
        </div>
        <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
          {activo ? (
            <>
              {etiquetaContexto ? (
                <span>{etiquetaContexto}</span>
              ) : tiempoObjetivoPreguntaSegundos && tiempoTotalObjetivoSegundos ? (
                <span>
                  Objetivo automático:{' '}
                  <strong className="font-mono text-slate-700 dark:text-slate-200">
                    {formatearTiempoMarcapasos(tiempoObjetivoPreguntaSegundos)}/preg.
                  </strong>{' '}
                  · Total:{' '}
                  <strong className="font-mono text-slate-700 dark:text-slate-200">
                    {formatearTiempoMarcapasos(tiempoTotalObjetivoSegundos)}
                  </strong>
                  . Nunca bloquea ni corta el examen.
                </span>
              ) : (
                <span>
                  Guía de ritmo por pregunta y desvío global sin bloquear ni interrumpir el examen.
                </span>
              )}
            </>
          ) : (
            <span>Desactivado para realizar un repaso libre sin reloj ni barra de ritmo.</span>
          )}
        </p>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={activo}
        aria-label="Activar o desactivar Modo Marcapasos"
        onClick={() => onChange(!activo)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
          activo
            ? 'bg-emerald-600 border-emerald-700'
            : 'bg-slate-300 dark:bg-slate-700 border-slate-300 dark:border-slate-600'
        }`}
      >
        <span
          className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
            activo ? 'translate-x-5.5' : 'translate-x-0.5'
          }`}
        />
      </button>
    </div>
  );
};

interface BarraMarcapasosExamenProps {
  /** Cuenta atrás global restante (segundos) */
  segundosRestantesGlobal: number;
  /** Tiempo total objetivo de referencia (segundos) */
  tiempoTotalObjetivoSegundos: number;
  /** Tiempo real transcurrido (segundos) */
  segundosTranscurridosGlobal: number;
  /** Segundos acumulados en la pregunta actual */
  segundosPreguntaActual: number;
  /** Tiempo objetivo para la pregunta actual (120 s en supuesto, 34 s en test) */
  tiempoObjetivoPreguntaSegundos: number;
  /** Tiempo objetivo exacto para cálculo de desvío global (120 o 2400/70) */
  tiempoObjetivoExactoPorPreguntaSegundos: number;
  /** Opcional para simulacros mixtos (70 test + 20 supuesto) */
  tiempoIdealAcumuladoPersonalizadoSegundos?: number;
  /** Número de preguntas ya respondidas */
  preguntasRespondidas: number;
  /** Si el reloj está pausado */
  pausado: boolean;
  /** Si el examen ya está finalizado */
  finalizado: boolean;
  /** Tiempo previo asignado para lectura del supuesto (300 s = 5 min) */
  tiempoLecturaPreviaSegundos?: number;
  /** Segundos restantes de la fase inicial de lectura del supuesto */
  segundosLecturaRestantes?: number;
  /** Acción para terminar la fase de lectura previa y empezar el ritmo de preguntas */
  onFinalizarLecturaSupuesto?: () => void;
  /** Acción opcional de pausa/reanudar al pulsar el reloj */
  onTogglePausa?: () => void;
  /** Variante ultracompacta para Modo Lectura */
  modoLectura?: boolean;
}

/**
 * Barra discreta de ritmo del Marcapasos con 3 datos claros y sin agobiar:
 * 1. Reloj global (cuenta atrás + transcurrido)
 * 2. Reloj de la pregunta actual (cuenta arriba + barra de progreso 3 colores) o fase de lectura previa (5 min en supuestos)
 * 3. Indicador de desvío global (más rápido / en ritmo / por detrás)
 */
export const BarraMarcapasosExamen: React.FC<BarraMarcapasosExamenProps> = ({
  segundosRestantesGlobal,
  tiempoTotalObjetivoSegundos,
  segundosTranscurridosGlobal,
  segundosPreguntaActual,
  tiempoObjetivoPreguntaSegundos,
  tiempoObjetivoExactoPorPreguntaSegundos,
  tiempoIdealAcumuladoPersonalizadoSegundos,
  preguntasRespondidas,
  pausado,
  finalizado,
  tiempoLecturaPreviaSegundos = 0,
  segundosLecturaRestantes = 0,
  onFinalizarLecturaSupuesto,
  onTogglePausa,
  modoLectura = false,
}) => {
  const enFaseLecturaSupuesto = !finalizado && tiempoLecturaPreviaSegundos > 0 && segundosLecturaRestantes > 0;
  const segundosLecturaTranscurridos = Math.max(
    0,
    tiempoLecturaPreviaSegundos - segundosLecturaRestantes
  );
  const porcentajeLecturaBarra =
    tiempoLecturaPreviaSegundos > 0
      ? Math.min(100, Math.max(0, (segundosLecturaTranscurridos / tiempoLecturaPreviaSegundos) * 100))
      : 0;

  const evalPregunta = evaluarEstadoPreguntaMarcapasos(
    segundosPreguntaActual,
    tiempoObjetivoPreguntaSegundos
  );

  const evalDesvio = calcularDesvioGlobalMarcapasos({
    tiempoTranscurridoSegundos: segundosTranscurridosGlobal,
    preguntasRespondidas,
    tiempoObjetivoExactoPorPreguntaSegundos,
    tiempoLecturaPreviaSegundos,
    tiempoIdealAcumuladoPersonalizadoSegundos,
  });

  const tiempoGlobalAgotado = segundosRestantesGlobal <= 0 && tiempoTotalObjetivoSegundos > 0;
  const segundosExtraGlobal = Math.max(0, segundosTranscurridosGlobal - tiempoTotalObjetivoSegundos);

  // Estilos 3 estados de color para el reloj de pregunta actual
  const estiloPregunta =
    evalPregunta.estado === 'rapido'
      ? {
          caja: 'bg-sky-50/90 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800/80',
          texto: 'text-sky-800 dark:text-sky-200',
          etiqueta: 'text-sky-700 dark:text-sky-300',
          barra: 'bg-sky-500 dark:bg-sky-400',
        }
      : evalPregunta.estado === 'optimo'
      ? {
          caja: 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/80',
          texto: 'text-emerald-800 dark:text-emerald-200',
          etiqueta: 'text-emerald-700 dark:text-emerald-300',
          barra: 'bg-emerald-500 dark:bg-emerald-400',
        }
      : {
          caja: 'bg-orange-50/95 dark:bg-orange-950/45 border-orange-300 dark:border-orange-800',
          texto: 'text-orange-800 dark:text-orange-200',
          etiqueta: 'text-orange-700 dark:text-orange-300',
          barra: 'bg-orange-500 dark:bg-orange-400',
        };

  // Estilos del indicador de desvío global
  const estiloDesvio =
    evalDesvio.estado === 'rapido'
      ? {
          caja: 'bg-sky-50/90 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800/80 text-sky-800 dark:text-sky-200',
          icono: 'fa-solid fa-forward-fast text-sky-600 dark:text-sky-400',
        }
      : evalDesvio.estado === 'en_ritmo'
      ? {
          caja: 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/80 text-emerald-800 dark:text-emerald-200',
          icono: 'fa-solid fa-circle-check text-emerald-600 dark:text-emerald-400',
        }
      : {
          caja: 'bg-orange-50/95 dark:bg-orange-950/45 border-orange-300 dark:border-orange-800 text-orange-800 dark:text-orange-200',
          icono: 'fa-solid fa-hourglass-half text-orange-600 dark:text-orange-400',
        };

  if (modoLectura) {
    return (
      <div className="flex items-center gap-2 flex-wrap text-[11px]">
        {/* 1. Global compacto */}
        <button
          type="button"
          onClick={() => !finalizado && onTogglePausa && onTogglePausa()}
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg border font-mono font-bold transition-colors ${
            onTogglePausa && !finalizado ? 'cursor-pointer' : 'cursor-default'
          } ${
            pausado
              ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200'
              : tiempoGlobalAgotado
              ? 'bg-orange-50 dark:bg-orange-950/50 border-orange-300 dark:border-orange-700 text-orange-700 dark:text-orange-300'
              : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`}
          title={
            pausado
              ? 'Reloj en pausa (clic para reanudar)'
              : `Cuenta atrás objetivo (${formatearTiempoMarcapasos(tiempoTotalObjetivoSegundos)}) · Transcurrido: ${formatearTiempoMarcapasos(segundosTranscurridosGlobal)}`
          }
        >
          <i className={`fa-regular fa-clock text-[10px] ${pausado ? 'text-amber-500' : 'text-indigo-500'}`}></i>
          <span>{formatearTiempoMarcapasos(segundosRestantesGlobal)}</span>
          <span className="text-[10px] opacity-65">
            ({formatearTiempoMarcapasos(segundosTranscurridosGlobal)})
          </span>
        </button>

        {/* 2. Fase de lectura del supuesto (5 min) o Pregunta actual compacto con mini barra */}
        {enFaseLecturaSupuesto ? (
          <div
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg border bg-amber-50/90 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200"
            title="Tiempo previo reservado para lectura del relato del supuesto práctico (5:00 min)"
          >
            <i className="fa-solid fa-book-open text-[9.5px] text-amber-600 dark:text-amber-400"></i>
            <span className="font-mono font-black">
              Lectura: {formatearTiempoMarcapasos(segundosLecturaRestantes)}
            </span>
            {onFinalizarLecturaSupuesto && (
              <button
                type="button"
                onClick={onFinalizarLecturaSupuesto}
                className="ml-0.5 px-1.5 py-0.2 rounded bg-amber-600 hover:bg-amber-700 text-white text-[9.5px] font-bold cursor-pointer"
                title="Pasar ya al cronómetro de preguntas"
              >
                Preguntas
              </button>
            )}
          </div>
        ) : (
          <div
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg border ${estiloPregunta.caja}`}
            title={`Pregunta actual: ${formatearTiempoMarcapasos(segundosPreguntaActual)} / objetivo ${formatearTiempoMarcapasos(tiempoObjetivoPreguntaSegundos)} (${evalPregunta.etiqueta})`}
          >
            <span className={`font-mono font-black ${estiloPregunta.texto}`}>
              P: {formatearTiempoMarcapasos(segundosPreguntaActual)}
            </span>
            <span className="w-10 h-1.5 rounded-full bg-slate-200/90 dark:bg-slate-700 overflow-hidden inline-block">
              <span
                className={`block h-full rounded-full transition-all duration-300 ${estiloPregunta.barra}`}
                style={{ width: `${evalPregunta.porcentajeBarra}%` }}
              />
            </span>
          </div>
        )}

        {/* 3. Desvío global compacto */}
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border font-semibold ${estiloDesvio.caja}`}
          title="Comparación entre tiempo transcurrido real y el ritmo objetivo acumulado"
        >
          <i className={`${estiloDesvio.icono} text-[9.5px]`}></i>
          <span className="truncate max-w-[230px]">{evalDesvio.texto}</span>
        </span>
      </div>
    );
  }

  return (
    <div className="pt-2 border-t border-indigo-200/70 dark:border-slate-700/80 grid grid-cols-1 md:grid-cols-3 gap-2">
      {/* 1. RELOJ GLOBAL (cuenta atrás + transcurrido) */}
      <div
        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border transition-colors ${
          pausado
            ? 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700'
            : tiempoGlobalAgotado
            ? 'bg-orange-50/90 dark:bg-orange-950/40 border-orange-300 dark:border-orange-800'
            : 'bg-white/90 dark:bg-slate-900/75 border-slate-200/90 dark:border-slate-700'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`h-6.5 w-6.5 rounded-lg flex items-center justify-center text-[11px] shrink-0 ${
              pausado
                ? 'bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300'
                : tiempoGlobalAgotado
                ? 'bg-orange-100 dark:bg-orange-900/60 text-orange-700 dark:text-orange-300'
                : 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400'
            }`}
          >
            <i className={`fa-solid ${pausado ? 'fa-pause' : 'fa-stopwatch'}`}></i>
          </span>
          <div className="min-w-0 leading-tight">
            <span className="text-[9px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              {pausado
                ? 'Reloj global (en pausa)'
                : tiempoGlobalAgotado
                ? 'Objetivo global superado'
                : tiempoLecturaPreviaSegundos > 0
                ? 'Reloj global (+5m lectura)'
                : 'Reloj global'}
            </span>
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span
                className={`font-mono font-black text-xs ${
                  tiempoGlobalAgotado
                    ? 'text-orange-700 dark:text-orange-300'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {formatearTiempoMarcapasos(segundosRestantesGlobal)}
              </span>
              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                transc. {formatearTiempoMarcapasos(segundosTranscurridosGlobal)}
                {tiempoGlobalAgotado && segundosExtraGlobal > 0
                  ? ` (+${formatearTiempoMarcapasos(segundosExtraGlobal)})`
                  : ''}
              </span>
            </div>
          </div>
        </div>
        {onTogglePausa && !finalizado && (
          <button
            type="button"
            onClick={onTogglePausa}
            className="px-1.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[10px] cursor-pointer shrink-0"
            title={pausado ? 'Reanudar reloj y marcapasos' : 'Pausar reloj y marcapasos'}
          >
            <i className={`fa-solid ${pausado ? 'fa-play text-emerald-600' : 'fa-pause text-amber-600'}`}></i>
          </button>
        )}
      </div>

      {/* 2. LECTURA PREVIA DEL SUPUESTO (5:00) O RELOJ PREGUNTA ACTUAL + BARRA DE PROGRESO */}
      {enFaseLecturaSupuesto ? (
        <div className="px-2.5 py-1.5 rounded-xl border transition-colors bg-amber-50/90 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/80">
          <div className="flex items-center justify-between gap-2 leading-tight">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[9px] font-black uppercase tracking-wider text-amber-800 dark:text-amber-300 shrink-0">
                Lectura supuesto
              </span>
              <span className="font-mono font-black text-xs text-amber-900 dark:text-amber-100">
                {formatearTiempoMarcapasos(segundosLecturaRestantes)}
              </span>
              <span className="text-[9.5px] font-mono text-amber-700/80 dark:text-amber-300/80">
                / {formatearTiempoMarcapasos(tiempoLecturaPreviaSegundos)}
              </span>
            </div>
            {onFinalizarLecturaSupuesto && (
              <button
                type="button"
                onClick={onFinalizarLecturaSupuesto}
                className="px-1.5 py-0.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[9.5px] font-bold cursor-pointer shrink-0 transition-colors"
                title="Terminar lectura previa y empezar a contabilizar la pregunta actual"
              >
                Ir a preguntas
              </button>
            )}
          </div>
          <div className="relative mt-1.5 h-1.5 w-full rounded-full bg-amber-200/80 dark:bg-amber-900/60 overflow-hidden">
            <div
              className="h-full rounded-full bg-amber-500 dark:bg-amber-400 transition-all duration-300"
              style={{ width: `${porcentajeLecturaBarra}%` }}
            />
          </div>
        </div>
      ) : (
        <div className={`px-2.5 py-1.5 rounded-xl border transition-colors ${estiloPregunta.caja}`}>
          <div className="flex items-center justify-between gap-2 leading-tight">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[9px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 shrink-0">
                Pregunta actual
              </span>
              <span className={`font-mono font-black text-xs ${estiloPregunta.texto}`}>
                {formatearTiempoMarcapasos(segundosPreguntaActual)}
              </span>
              <span className="text-[9.5px] font-mono text-slate-500 dark:text-slate-400">
                / {formatearTiempoMarcapasos(tiempoObjetivoPreguntaSegundos)}
              </span>
            </div>
            <span className={`text-[9.5px] font-bold truncate ${estiloPregunta.etiqueta}`}>
              {evalPregunta.etiqueta}
            </span>
          </div>

          {/* Barra de progreso visual con marca sutil del umbral 35% */}
          <div className="relative mt-1.5 h-1.5 w-full rounded-full bg-slate-200/90 dark:bg-slate-700/80 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${estiloPregunta.barra}`}
              style={{ width: `${evalPregunta.porcentajeBarra}%` }}
            />
            <span
              aria-hidden="true"
              className="absolute top-0 bottom-0 w-px bg-white/80 dark:bg-slate-900/70"
              style={{ left: '35%' }}
              title={`Umbral lectura rápida (${evalPregunta.umbralRapidoSegundos}s)`}
            />
          </div>
        </div>
      )}

      {/* 3. INDICADOR DE DESVÍO GLOBAL (MARCAPASOS) */}
      <div
        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border transition-colors ${estiloDesvio.caja}`}
      >
        <i className={`${estiloDesvio.icono} text-xs shrink-0`}></i>
        <div className="min-w-0 leading-tight">
          <span className="text-[9px] font-black uppercase tracking-wider opacity-70 block">
            Ritmo Marcapasos
          </span>
          <span className="text-[11px] font-bold block truncate" title={evalDesvio.texto}>
            {evalDesvio.texto}
          </span>
        </div>
      </div>
    </div>
  );
};

interface AvisoFrenoRapidoSupuestoProps {
  visible: boolean;
  segundosPregunta: number;
  compacto?: boolean;
}

/**
 * Freno suave anti-precipitación (NO bloqueante) para supuestos prácticos
 * cuando se intenta marcar una opción con menos de 25 segundos en esa pregunta.
 */
export const AvisoFrenoRapidoSupuesto: React.FC<AvisoFrenoRapidoSupuestoProps> = ({
  visible,
  segundosPregunta,
  compacto = false,
}) => {
  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-center gap-2 rounded-xl border border-amber-300/90 dark:border-amber-700/80 bg-amber-50/95 dark:bg-amber-950/55 text-amber-900 dark:text-amber-200 ${
        compacto ? 'px-2.5 py-1 text-[11px] max-w-3xl mx-auto w-full justify-center' : 'px-3 py-1.5 text-xs'
      }`}
    >
      <i className="fa-solid fa-bolt text-amber-500 text-[11px] shrink-0"></i>
      <span className="font-semibold">
        <strong>Respuesta muy rápida</strong> ({segundosPregunta}s &lt; {UMBRAL_FRENO_SUPUESTO_SEG}s) — verifica tabla/enunciado
      </span>
    </div>
  );
};

interface ResumenRitmoResultadosProps {
  resumen: ResumenRitmoExamen;
}

/**
 * Resumen breve de ritmo al finalizar el examen:
 * tiempo medio real por pregunta frente al objetivo y fallos por debajo del umbral rápido.
 */
export const ResumenRitmoResultados: React.FC<ResumenRitmoResultadosProps> = ({ resumen }) => {
  if (!resumen.tieneDatosDesglosados && resumen.tiempoMedioRealSegundos <= 0) {
    return null;
  }

  const badgeEstado =
    resumen.estadoRitmoMedio === 'optimo'
      ? {
          clase: 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700',
          texto: 'Ritmo medio óptimo',
        }
      : resumen.estadoRitmoMedio === 'rapido'
      ? {
          clase: 'bg-sky-100 dark:bg-sky-950/70 text-sky-800 dark:text-sky-300 border-sky-300 dark:border-sky-700',
          texto: 'Ritmo medio acelerado',
        }
      : {
          clase: 'bg-orange-100 dark:bg-orange-950/70 text-orange-800 dark:text-orange-300 border-orange-300 dark:border-orange-700',
          texto: 'Ritmo medio por encima del objetivo',
        };

  return (
    <div className="p-3.5 rounded-xl bg-slate-50/90 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 flex flex-col md:flex-row md:items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <span className="h-8 w-8 rounded-lg bg-indigo-100 dark:bg-indigo-950/80 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-xs shrink-0">
          <i className="fa-solid fa-gauge-high"></i>
        </span>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10.5px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Resumen de Ritmo (Marcapasos)
            </span>
            <span className={`text-[9.5px] font-mono font-bold px-2 py-0.5 rounded-md border ${badgeEstado.clase}`}>
              {badgeEstado.texto}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {resumen.tieneDatosDesglosados
              ? `Tiempo acumulado registrado en ${resumen.preguntasConTiempo} de ${resumen.totalPreguntasEvaluadas} preguntas evaluadas (exportado en el JSON).`
              : 'Estimación global según el tiempo total registrado en el intento.'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5 flex-wrap">
        <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center">
          <span className="text-[8.5px] font-black uppercase text-slate-400 block">
            Media real / Objetivo
          </span>
          <span className="text-xs font-mono font-black text-slate-900 dark:text-white">
            {formatearTiempoMarcapasos(resumen.tiempoMedioRealSegundos)}
            <span className="text-slate-400 font-bold">
              {' '}
              / {formatearTiempoMarcapasos(resumen.tiempoObjetivoPorPreguntaSegundos)}
            </span>
          </span>
        </div>

        <div
          className={`px-3 py-1.5 rounded-xl border text-center ${
            resumen.fallosRapidos > 0
              ? 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700'
              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
          }`}
        >
          <span className="text-[8.5px] font-black uppercase text-slate-500 dark:text-slate-400 block">
            Fallos en zona rápida (&lt;{resumen.umbralRapidoSegundos}s)
          </span>
          <span
            className={`text-xs font-mono font-black ${
              resumen.fallosRapidos > 0
                ? 'text-amber-800 dark:text-amber-300'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {resumen.tieneDatosDesglosados
              ? `${resumen.fallosRapidos} de ${resumen.fallosTotales} fallos`
              : 'Sin desglose'}
          </span>
          {resumen.esSupuesto && resumen.fallosBajoFrenoSupuesto > 0 && (
            <span className="block text-[9px] font-mono text-amber-700 dark:text-amber-300">
              ({resumen.fallosBajoFrenoSupuesto} en &lt;{UMBRAL_FRENO_SUPUESTO_SEG}s)
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
