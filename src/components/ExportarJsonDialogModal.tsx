import React, { useEffect, useState } from 'react';
import {
  guardarArchivosSegunPreferenciaCarpeta,
  normalizarNombreArchivoJson,
  registrarHandlerDialogoExportacionJson,
  SolicitudDialogoExportacionJson,
  suscribirNotificacionesGuardado,
} from '../utils/exportFolderManager';
import { SelectorCarpetaDestinoExportacion } from './SelectorCarpetaDestinoExportacion';

interface ExportarJsonDialogModalProps {
  onNotificar?: (mensaje: string) => void;
}

/**
 * Diálogo global de exportación JSON ("Guardar como"):
 * - Se muestra automáticamente cuando el navegador/entorno embebido no puede abrir
 *   el diálogo nativo `showSaveFilePicker`, permitiendo siempre editar el nombre del archivo
 *   y elegir entre la carpeta por defecto o cualquier carpeta sin sobrescribir tests previos.
 * - También reenvía notificaciones toast al usuario cuando se completa un guardado JSON
 *   desde cualquier ventana de la aplicación.
 */
export const ExportarJsonDialogModal: React.FC<ExportarJsonDialogModalProps> = ({
  onNotificar,
}) => {
  const [solicitud, setSolicitud] = useState<SolicitudDialogoExportacionJson | null>(null);
  const [nombreBase, setNombreBase] = useState<string>('');
  const [guardando, setGuardando] = useState<boolean>(false);

  useEffect(() => {
    registrarHandlerDialogoExportacionJson((nuevaSolicitud) => {
      setSolicitud(nuevaSolicitud);
      setNombreBase(nuevaSolicitud.nombreSugerido.replace(/\.json$/i, ''));
      setGuardando(false);
    });
    return () => {
      registrarHandlerDialogoExportacionJson(null);
    };
  }, []);

  useEffect(() => {
    if (!onNotificar) return;
    return suscribirNotificacionesGuardado((msg) => {
      onNotificar(msg);
    });
  }, [onNotificar]);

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
    try {
      const nombreFinal = normalizarNombreArchivoJson(nombreBase, solicitud.nombreSugerido);
      const res = await guardarArchivosSegunPreferenciaCarpeta([
        {
          blob: solicitud.blob,
          nombreArchivo: nombreFinal,
          mimeType: 'application/json',
        },
      ]);
      const resolver = solicitud.resolver;
      setSolicitud(null);
      setGuardando(false);
      resolver({
        ...res,
        nombreArchivoGuardado: res.nombreArchivoGuardado || nombreFinal,
      });
    } catch (_) {
      setGuardando(false);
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
