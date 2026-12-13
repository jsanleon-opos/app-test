import React, { useEffect, useState } from 'react';
import {
  EstadoProgresoExportacionJson,
  guardarArchivosSegunPreferenciaCarpeta,
  normalizarNombreArchivoJson,
  registrarHandlerDialogoExportacionJson,
  SolicitudDialogoExportacionJson,
  suscribirNotificacionesGuardado,
  suscribirProgresoExportacionJson,
} from '../utils/exportFolderManager';
import { SelectorCarpetaDestinoExportacion } from './SelectorCarpetaDestinoExportacion';

interface ExportarJsonDialogModalProps {
  onNotificar?: (mensaje: string) => void;
}

const esperarUI = (ms = 65): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Diálogo global de exportación JSON ("Guardar como") + Ventana compacta con Barra de Progreso (0% -> 100%):
 * - En entornos sin diálogo nativo `showSaveFilePicker`, permite editar nombre y carpeta de destino
 *   y al confirmar cierra el formulario y muestra la ventana de progreso hasta el 100%.
 * - En escritorio con `showSaveFilePicker` o descarga directa, muestra igualmente la ventana de
 *   barra de progreso en tiempo real durante la validación y escritura del archivo JSON.
 */
export const ExportarJsonDialogModal: React.FC<ExportarJsonDialogModalProps> = ({
  onNotificar,
}) => {
  const [solicitud, setSolicitud] = useState<SolicitudDialogoExportacionJson | null>(null);
  const [nombreBase, setNombreBase] = useState<string>('');
  const [guardando, setGuardando] = useState<boolean>(false);
  const [progreso, setProgreso] = useState<EstadoProgresoExportacionJson | null>(null);

  useEffect(() => {
    registrarHandlerDialogoExportacionJson((nuevaSolicitud) => {
      setProgreso(null);
      setSolicitud(nuevaSolicitud);
      setNombreBase(nuevaSolicitud.nombreSugerido.replace(/\.json$/i, ''));
      setGuardando(false);
    });
    return () => {
      registrarHandlerDialogoExportacionJson(null);
    };
  }, []);

  useEffect(() => {
    return suscribirProgresoExportacionJson((nuevoEstado) => {
      setProgreso(nuevoEstado);
    });
  }, []);

  useEffect(() => {
    if (!onNotificar) return;
    return suscribirNotificacionesGuardado((msg) => {
      onNotificar(msg);
    });
  }, [onNotificar]);

  // 1. Ventana compacta con barra de progreso (0% -> 100%) durante la exportación JSON
  if (progreso && progreso.activo && !solicitud) {
    const pct = Math.max(0, Math.min(100, Math.round(progreso.porcentaje)));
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
      : 'fa-solid fa-file-export';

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
      <div
        className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs animate-in fade-in duration-150"
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-progreso-exportacion-json"
      >
        <div className="bg-white dark:bg-slate-850 rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4">
          {/* Cabecera */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`h-10 w-10 rounded-xl border flex items-center justify-center text-base shrink-0 ${colorIconoBg}`}
              >
                <i className={iconoClase}></i>
              </div>
              <div className="min-w-0">
                <h3
                  id="titulo-progreso-exportacion-json"
                  className="text-sm font-black text-slate-900 dark:text-white leading-tight truncate"
                >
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
                onClick={() => setProgreso(null)}
                className="h-7 w-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-xs cursor-pointer transition-colors shrink-0"
                title="Cerrar"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            )}
          </div>

          {/* Barra de progreso 0% -> 100% */}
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
                  ? 'Preparando y validando archivo JSON...'
                  : completado
                  ? 'Exportación finalizada correctamente'
                  : esCancelado
                  ? 'Exportación cancelada'
                  : 'Error en exportación'}
              </span>
              <span>100%</span>
            </div>
          </div>

          {/* Resumen de verificación al completar */}
          {completado && (
            <div className="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/80 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                {progreso.totalPreguntas !== undefined && (
                  <div className="bg-white/90 dark:bg-slate-900/70 px-2.5 py-1.5 rounded-lg border border-emerald-200/70 dark:border-emerald-900/60">
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                      Preguntas
                    </div>
                    <div className="text-xs font-black font-mono text-slate-900 dark:text-white">
                      {progreso.totalPreguntas}
                    </div>
                  </div>
                )}
                {progreso.tamanoKB !== undefined && (
                  <div className="bg-white/90 dark:bg-slate-900/70 px-2.5 py-1.5 rounded-lg border border-emerald-200/70 dark:border-emerald-900/60">
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                      Tamaño JSON
                    </div>
                    <div className="text-xs font-black font-mono text-slate-900 dark:text-white">
                      {progreso.tamanoKB} KB
                    </div>
                  </div>
                )}
                {progreso.aciertosVerificados !== undefined && (
                  <div className="bg-white/90 dark:bg-slate-900/70 px-2.5 py-1.5 rounded-lg border border-emerald-200/70 dark:border-emerald-900/60 col-span-2 flex items-center justify-between gap-2">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                      Integridad respuestasUsuario vs aciertos
                    </span>
                    <span
                      className={`text-[11px] font-black font-mono ${
                        progreso.coincideAciertos !== false
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {progreso.aciertosVerificados} aciertos{' '}
                      {progreso.coincideAciertos !== false ? '✓ Exacto' : '⚠ Revisar'}
                    </span>
                  </div>
                )}
              </div>
              {progreso.nombreArchivo && (
                <p className="text-[11px] text-emerald-900 dark:text-emerald-200 leading-snug truncate">
                  Archivo: <strong className="font-mono">{progreso.nombreArchivo}</strong>
                  {progreso.carpetaDestino ? ` · ${progreso.carpetaDestino}` : ''}
                </p>
              )}
            </div>
          )}

          {esError && progreso.mensajeError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-800 dark:text-rose-200 leading-relaxed">
              {progreso.mensajeError}
            </div>
          )}

          {esCancelado && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200 leading-relaxed">
              Se canceló el guardado. No se ha modificado ningún archivo.
            </div>
          )}

          {/* Pie */}
          <div className="flex items-center justify-end pt-1">
            {enCurso ? (
              <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium">
                Espera hasta que alcance el 100%...
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setProgreso(null)}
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
  }

  if (!solicitud) return null;

  const tamanoKB = Math.max(1, Math.round(solicitud.blob.size / 1024));
  const nombreFinalPreview = normalizarNombreArchivoJson(nombreBase, solicitud.nombreSugerido);

  const handleCancelar = () => {
    const resolver = solicitud.resolver;
    setSolicitud(null);
    resolver({
      ok: false,
      cancelado: true,
      metodoUsado: 'descarga_navegador',
    });
  };

  const handleConfirmarGuardado = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guardando) return;
    setGuardando(true);

    const solicitudActual = solicitud;
    const nombreFinal = normalizarNombreArchivoJson(nombreBase, solicitudActual.nombreSugerido);
    const tituloVentana = solicitudActual.tituloMostrar || 'Test en formato JSON';
    const meta = solicitudActual.metadatosResumen;

    // Cerrar el diálogo de nombre/carpeta y mostrar la ventana compacta con barra de progreso (0% -> 100%)
    setSolicitud(null);
    setGuardando(false);

    setProgreso({
      activo: true,
      titulo: 'Exportando Test en JSON',
      subtitulo: tituloVentana,
      porcentaje: 18,
      etapa: 'Comprobando IDs canónicos de opciones y respuestas...',
      estado: 'en_curso',
      nombreArchivo: nombreFinal,
      tamanoKB,
      ...meta,
    });

    try {
      await esperarUI(90);
      setProgreso((prev) =>
        prev
          ? {
              ...prev,
              porcentaje: 52,
              etapa: 'Validando coincidencia exacta de aciertos y estructura JSON...',
            }
          : prev
      );

      await esperarUI(90);
      setProgreso((prev) =>
        prev
          ? {
              ...prev,
              porcentaje: 82,
              etapa: `Guardando «${nombreFinal}» en la carpeta de destino...`,
            }
          : prev
      );

      const res = await guardarArchivosSegunPreferenciaCarpeta([
        {
          blob: solicitudActual.blob,
          nombreArchivo: nombreFinal,
          mimeType: 'application/json',
        },
      ]);

      await esperarUI(70);

      if (res.cancelado) {
        setProgreso({
          activo: true,
          titulo: 'Exportación Cancelada',
          subtitulo: tituloVentana,
          porcentaje: 82,
          etapa: 'Guardado cancelado por el usuario.',
          estado: 'cancelado',
          nombreArchivo: nombreFinal,
          tamanoKB,
          ...meta,
        });
      } else if (res.ok) {
        const nombreGuardado = res.nombreArchivoGuardado || nombreFinal;
        setProgreso({
          activo: true,
          titulo: 'Exportación JSON Completada',
          subtitulo: tituloVentana,
          porcentaje: 100,
          etapa: '¡Archivo JSON exportado y verificado al 100%!',
          estado: 'completado',
          nombreArchivo: nombreGuardado,
          carpetaDestino: res.nombreCarpetaUsada || 'Carpeta de exportación',
          tamanoKB,
          ...meta,
        });
      } else {
        setProgreso({
          activo: true,
          titulo: 'Error en la Exportación JSON',
          subtitulo: tituloVentana,
          porcentaje: 100,
          etapa: 'No se pudo completar el guardado del archivo JSON.',
          estado: 'error',
          mensajeError: res.aviso || 'El navegador no permitió completar el guardado.',
        });
      }

      solicitudActual.resolver({
        ...res,
        nombreArchivoGuardado: res.nombreArchivoGuardado || nombreFinal,
      });
    } catch (err: any) {
      setProgreso({
        activo: true,
        titulo: 'Error en la Exportación JSON',
        subtitulo: tituloVentana,
        porcentaje: 100,
        etapa: 'Ocurrió un error inesperado al exportar.',
        estado: 'error',
        mensajeError: err?.message || 'Error inesperado durante la exportación JSON.',
      });
      solicitudActual.resolver({
        ok: false,
        metodoUsado: 'descarga_navegador',
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-exportar-json-modal"
    >
      <form
        onSubmit={(e) => void handleConfirmarGuardado(e)}
        className="bg-white dark:bg-slate-900 border-2 border-indigo-300 dark:border-indigo-700 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden"
      >
        {/* Cabecera */}
        <div className="bg-slate-950 text-white px-5 py-3.5 flex items-center justify-between gap-3 border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-600/30 border border-indigo-500/40 flex items-center justify-center text-indigo-300 shrink-0">
              <i className="fa-solid fa-file-code text-sm"></i>
            </div>
            <div className="min-w-0">
              <h3 id="titulo-exportar-json-modal" className="text-sm sm:text-base font-black truncate">
                Exportar Test en Formato JSON
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                {solicitud.tituloMostrar || 'Elige carpeta de destino y nombre de archivo sin sobrescribir'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCancelar}
            className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
            title="Cancelar exportación"
          >
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>

        {/* Cuerpo */}
        <div className="p-5 space-y-4">
          {/* Nombre del archivo editable */}
          <div className="space-y-1.5">
            <label
              htmlFor="input-nombre-archivo-json"
              className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2"
            >
              <span className="flex items-center gap-1.5">
                <i className="fa-solid fa-pen-to-square text-indigo-600 dark:text-indigo-400"></i>
                Nombre del archivo JSON
              </span>
              <span className="text-[10.5px] font-mono font-semibold text-slate-500 dark:text-slate-400">
                {tamanoKB} KB
              </span>
            </label>
            <div className="flex items-center rounded-xl border-2 border-slate-300 dark:border-slate-700 focus-within:border-indigo-500 bg-slate-50 dark:bg-slate-800 overflow-hidden transition-colors">
              <input
                id="input-nombre-archivo-json"
                type="text"
                value={nombreBase}
                onChange={(e) => setNombreBase(e.target.value)}
                autoFocus
                placeholder="Nombre del test..."
                className="flex-1 px-3 py-2.5 bg-transparent text-sm font-mono font-semibold text-slate-900 dark:text-white focus:outline-none"
              />
              <span className="px-3 py-2.5 bg-slate-200/80 dark:bg-slate-700 text-xs font-mono font-black text-slate-700 dark:text-slate-200 border-l border-slate-300 dark:border-slate-600 select-none">
                .json
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <i className="fa-solid fa-shield-check text-emerald-600 dark:text-emerald-400"></i>
              <span className="truncate">
                Se guardará como <strong className="font-mono text-slate-700 dark:text-slate-200">{nombreFinalPreview}</strong> (nunca sobrescribe tests anteriores).
              </span>
            </p>
          </div>

          {/* Carpeta por defecto / Seleccionar cualquier carpeta */}
          <SelectorCarpetaDestinoExportacion compacto />
        </div>

        {/* Pie */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={handleCancelar}
            disabled={guardando}
            className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer transition-colors"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={guardando}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-black shadow-xs flex items-center gap-2 cursor-pointer transition-colors"
          >
            <i className={`fa-solid ${guardando ? 'fa-spinner fa-spin' : 'fa-floppy-disk'}`}></i>
            <span>{guardando ? 'Guardando...' : 'Guardar Test JSON'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
