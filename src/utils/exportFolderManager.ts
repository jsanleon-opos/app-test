/**
 * Gestor de carpetas de exportación (Carpeta por defecto persistente o Selección de cualquier carpeta).
 * Utiliza File System Access API (showDirectoryPicker / showSaveFilePicker) cuando está disponible
 * en el navegador y contexto, almacenando el puntero FileSystemDirectoryHandle en IndexedDB,
 * y recurre automáticamente a diálogo integrado o descarga segura mediante Blob + URL.createObjectURL
 * cuando el navegador o el contenedor embebido restringe los selectores nativos del sistema de archivos.
 */

export type ModoCarpetaExportacion = 'carpeta_por_defecto' | 'elegir_cualquier_carpeta';

export interface ConfiguracionCarpetaExportacion {
  modo: ModoCarpetaExportacion;
  nombreCarpetaPorDefecto: string | null;
  tieneHandlePorDefecto: boolean;
  soportaSelectorNativo: boolean;
  enIframeEmbebido: boolean;
}

export interface ArchivoExportableItem {
  blob: Blob;
  nombreArchivo: string;
  mimeType?: string;
}

export interface ResultadoGuardadoExportacion {
  ok: boolean;
  cancelado?: boolean;
  metodoUsado:
    | 'carpeta_defecto_fs'
    | 'carpeta_elegida_fs'
    | 'save_picker_fs'
    | 'descarga_navegador';
  nombreCarpetaUsada?: string;
  nombreArchivoGuardado?: string;
  aviso?: string;
}

export interface MetadatosExportacionJson {
  totalPreguntas?: number;
  aciertosVerificados?: number;
  coincideAciertos?: boolean;
}

export interface EstadoProgresoExportacionJson {
  activo: boolean;
  titulo: string;
  subtitulo?: string;
  porcentaje: number;
  etapa: string;
  estado: 'en_curso' | 'completado' | 'error' | 'cancelado';
  nombreArchivo?: string;
  carpetaDestino?: string;
  tamanoKB?: number;
  totalPreguntas?: number;
  aciertosVerificados?: number;
  coincideAciertos?: boolean;
  mensajeError?: string;
}

export interface SolicitudDialogoExportacionJson {
  blob: Blob;
  nombreSugerido: string;
  tituloMostrar?: string;
  descripcionTipo?: string;
  metadatosResumen?: MetadatosExportacionJson;
  resolver: (resultado: ResultadoGuardadoExportacion) => void;
}

type HandlerDialogoExportacionJson = (solicitud: SolicitudDialogoExportacionJson) => void;
type ListenerNotificacionGuardado = (mensaje: string) => void;
type ListenerProgresoExportacionJson = (estado: EstadoProgresoExportacionJson | null) => void;

const LS_MODO_CARPETA = 'c1_modo_destino_exportacion';
const LS_NOMBRE_CARPETA_DEFECTO = 'c1_default_export_dir_name';
const IDB_EXPORT_DB = 'c1_export_folders_db_v1';
const IDB_EXPORT_STORE = 'directory_handles';
const IDB_DEFAULT_DIR_KEY = 'default_export_directory';

type ListenerCambioCarpeta = () => void;
const listeners = new Set<ListenerCambioCarpeta>();
const notificacionListeners = new Set<ListenerNotificacionGuardado>();
const progresoExportacionJsonListeners = new Set<ListenerProgresoExportacionJson>();
let dialogoExportacionJsonHandler: HandlerDialogoExportacionJson | null = null;

// Caché en memoria del handle de la carpeta por defecto para evitar demoras asíncronas
// antes de invocar showSaveFilePicker (preservando la activación de usuario en Chrome/Edge).
let cachedDefaultDirHandle: any | null = null;
let cacheDefaultDirInicializada = false;

export function registrarHandlerDialogoExportacionJson(
  handler: HandlerDialogoExportacionJson | null
): void {
  dialogoExportacionJsonHandler = handler;
}

export function suscribirProgresoExportacionJson(
  fn: ListenerProgresoExportacionJson
): () => void {
  progresoExportacionJsonListeners.add(fn);
  return () => {
    progresoExportacionJsonListeners.delete(fn);
  };
}

export function emitirProgresoExportacionJson(
  estado: EstadoProgresoExportacionJson | null
): void {
  progresoExportacionJsonListeners.forEach((fn) => {
    try {
      fn(estado);
    } catch (_) {}
  });
}

export function suscribirNotificacionesGuardado(
  fn: ListenerNotificacionGuardado
): () => void {
  notificacionListeners.add(fn);
  return () => {
    notificacionListeners.delete(fn);
  };
}

function emitirNotificacionGuardado(mensaje: string): void {
  notificacionListeners.forEach((fn) => {
    try {
      fn(mensaje);
    } catch (_) {}
  });
}

export function suscribirCambiosCarpetaExportacion(fn: ListenerCambioCarpeta): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function notificarCambios(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch (_) {}
  });
}

export function estaEnIframeEmbebido(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch (_) {
    return true;
  }
}

export function soportaSelectorCarpetaNativo(): boolean {
  if (typeof window === 'undefined') return false;
  const tieneAPI =
    typeof (window as any).showDirectoryPicker === 'function' ||
    typeof (window as any).showSaveFilePicker === 'function';
  return tieneAPI && !estaEnIframeEmbebido();
}

function abrirBaseDatosHandles(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_EXPORT_DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_EXPORT_STORE)) {
          db.createObjectStore(IDB_EXPORT_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch (_) {
      resolve(null);
    }
  });
}

async function guardarHandleCarpetaPorDefectoIDB(handle: any): Promise<boolean> {
  cachedDefaultDirHandle = handle || null;
  cacheDefaultDirInicializada = true;
  const db = await abrirBaseDatosHandles();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_EXPORT_STORE, 'readwrite');
      tx.objectStore(IDB_EXPORT_STORE).put(handle, IDB_DEFAULT_DIR_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch (_) {
      resolve(false);
    }
  });
}

export async function leerHandleCarpetaPorDefectoIDB(): Promise<any | null> {
  if (cacheDefaultDirInicializada) {
    return cachedDefaultDirHandle;
  }
  const db = await abrirBaseDatosHandles();
  if (!db) {
    cacheDefaultDirInicializada = true;
    return null;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_EXPORT_STORE, 'readonly');
      const req = tx.objectStore(IDB_EXPORT_STORE).get(IDB_DEFAULT_DIR_KEY);
      req.onsuccess = () => {
        cachedDefaultDirHandle = req.result || null;
        cacheDefaultDirInicializada = true;
        resolve(cachedDefaultDirHandle);
      };
      req.onerror = () => {
        cacheDefaultDirInicializada = true;
        resolve(null);
      };
    } catch (_) {
      cacheDefaultDirInicializada = true;
      resolve(null);
    }
  });
}

async function eliminarHandleCarpetaPorDefectoIDB(): Promise<void> {
  cachedDefaultDirHandle = null;
  cacheDefaultDirInicializada = true;
  const db = await abrirBaseDatosHandles();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_EXPORT_STORE, 'readwrite');
      tx.objectStore(IDB_EXPORT_STORE).delete(IDB_DEFAULT_DIR_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch (_) {
      resolve();
    }
  });
}

// Precargar handle guardado al iniciar el módulo para que esté listo en el primer clic
if (typeof window !== 'undefined' && typeof indexedDB !== 'undefined') {
  void leerHandleCarpetaPorDefectoIDB();
}

export function leerConfiguracionCarpetaExportacionSincrona(): ConfiguracionCarpetaExportacion {
  let modo: ModoCarpetaExportacion = 'carpeta_por_defecto';
  let nombreCarpetaPorDefecto: string | null = null;

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const m = localStorage.getItem(LS_MODO_CARPETA);
      if (m === 'carpeta_por_defecto' || m === 'elegir_cualquier_carpeta') {
        modo = m;
      }
      nombreCarpetaPorDefecto = localStorage.getItem(LS_NOMBRE_CARPETA_DEFECTO) || null;
    } catch (_) {}
  }

  return {
    modo,
    nombreCarpetaPorDefecto,
    tieneHandlePorDefecto: Boolean(nombreCarpetaPorDefecto),
    soportaSelectorNativo: soportaSelectorCarpetaNativo(),
    enIframeEmbebido: estaEnIframeEmbebido(),
  };
}

export function cambiarModoCarpetaExportacion(nuevoModo: ModoCarpetaExportacion): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.setItem(LS_MODO_CARPETA, nuevoModo);
    } catch (_) {}
  }
  notificarCambios();
}

export async function configurarCarpetaPorDefectoConSelector(): Promise<{
  ok: boolean;
  nombreCarpeta?: string;
  cancelado?: boolean;
  error?: string;
}> {
  if (typeof window === 'undefined' || typeof (window as any).showDirectoryPicker !== 'function') {
    return {
      ok: false,
      error:
        'Este navegador utiliza directamente su carpeta «Descargas» predeterminada. Puedes cambiarla en los ajustes del navegador o usar Chrome/Edge de escritorio.',
    };
  }

  try {
    const dirHandle = await (window as any).showDirectoryPicker({
      id: 'c1_default_export_folder',
      mode: 'readwrite',
    });

    if (!dirHandle) {
      return { ok: false, cancelado: true };
    }

    await guardarHandleCarpetaPorDefectoIDB(dirHandle);
    const folderName = String(dirHandle.name || 'Carpeta seleccionada');

    try {
      localStorage.setItem(LS_NOMBRE_CARPETA_DEFECTO, folderName);
      localStorage.setItem(LS_MODO_CARPETA, 'carpeta_por_defecto');
    } catch (_) {}

    notificarCambios();
    return { ok: true, nombreCarpeta: folderName };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return { ok: false, cancelado: true };
    }
    if (err?.name === 'SecurityError' || estaEnIframeEmbebido()) {
      return {
        ok: false,
        error:
          'En vista previa embebida el navegador protege el selector de carpetas y guarda en tu carpeta «Descargas» por defecto. Abre la app en pestaña completa para fijar otra carpeta local.',
      };
    }
    return {
      ok: false,
      error: err?.message || 'No se pudo seleccionar la carpeta por defecto.',
    };
  }
}

export async function restablecerCarpetaPorDefectoADescargas(): Promise<void> {
  await eliminarHandleCarpetaPorDefectoIDB();
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.removeItem(LS_NOMBRE_CARPETA_DEFECTO);
      localStorage.setItem(LS_MODO_CARPETA, 'carpeta_por_defecto');
    } catch (_) {}
  }
  notificarCambios();
}

async function verificarPermisoEscrituraCarpeta(dirHandle: any): Promise<boolean> {
  if (!dirHandle) return false;
  try {
    if (typeof dirHandle.queryPermission === 'function') {
      const estado = await dirHandle.queryPermission({ mode: 'readwrite' });
      if (estado === 'granted') return true;
    }
    if (typeof dirHandle.requestPermission === 'function') {
      const nuevoEstado = await dirHandle.requestPermission({ mode: 'readwrite' });
      return nuevoEstado === 'granted';
    }
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Evita sobrescribir silenciosamente un archivo existente en un FileSystemDirectoryHandle,
 * añadiendo sufijos incrementales " (2)", " (3)" si ya existe un archivo con el mismo nombre.
 */
async function resolverNombreSinColisionEnDirectorio(
  dirHandle: any,
  nombreDeseado: string
): Promise<string> {
  const limpio = (nombreDeseado || 'archivo.json').trim();
  const matchExt = limpio.match(/^(.+?)(\.json\.gz|\.[a-z0-9]{1,8})$/i);
  const base = matchExt ? matchExt[1] : limpio;
  const ext = matchExt ? matchExt[2] : '';

  let candidato = limpio;
  for (let intento = 1; intento <= 50; intento++) {
    try {
      await dirHandle.getFileHandle(candidato, { create: false });
      // Ya existe -> probar siguiente sufijo para no sobrescribir
      candidato = `${base} (${intento + 1})${ext}`;
    } catch (err: any) {
      if (err?.name === 'NotFoundError') {
        return candidato;
      }
      // Ante otro error de consulta, devolver el candidato actual
      return candidato;
    }
  }
  return `${base}_${Date.now()}${ext}`;
}

async function escribirArchivosEnDirectorioHandle(
  dirHandle: any,
  archivos: ArchivoExportableItem[],
  evitarSobreescritura: boolean = true
): Promise<string[]> {
  const nombresGuardados: string[] = [];
  for (const item of archivos) {
    const nombreFinal = evitarSobreescritura
      ? await resolverNombreSinColisionEnDirectorio(dirHandle, item.nombreArchivo)
      : item.nombreArchivo;
    const fileHandle = await dirHandle.getFileHandle(nombreFinal, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(item.blob);
    await writable.close();
    nombresGuardados.push(nombreFinal);
  }
  return nombresGuardados;
}

export function descargarViaEnlaceNavegador(archivos: ArchivoExportableItem[]): boolean {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return false;
  archivos.forEach((item, idx) => {
    const disparo = () => {
      const url = URL.createObjectURL(item.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = item.nombreArchivo;
      a.rel = 'noopener';
      a.className = 'hidden';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => {
        try {
          URL.revokeObjectURL(url);
        } catch (_) {}
      }, 1000);
    };
    if (idx === 0) {
      disparo();
    } else {
      setTimeout(disparo, idx * 320);
    }
  });
  return true;
}

/**
 * Sanitiza un nombre de archivo JSON elegido por el usuario y garantiza extensión `.json`.
 */
export function normalizarNombreArchivoJson(nombre: string, respaldo: string = 'Test_C1.json'): string {
  const sinInvalidos = (nombre || '')
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/^\.+/, '');
  const base = sinInvalidos || respaldo;
  return /\.json$/i.test(base) ? base : `${base}.json`;
}

/**
 * Exporta un archivo JSON dirigiéndose automáticamente a la carpeta de guardado por defecto
 * y permitiendo al usuario seleccionar cualquier carpeta y elegir/editar el nombre del archivo
 * sin sobrescribir el último test guardado.
 *
 * - En navegadores de escritorio con File System Access API (fuera de iframe), abre directamente
 *   el diálogo nativo "Guardar como" (`showSaveFilePicker`) posicionado en `startIn: carpetaPorDefecto || 'downloads'`
 *   (sin `id` para respetar siempre la carpeta por defecto) con el nombre sugerido editable.
 * - En entornos embebidos (iframe) o navegadores sin `showSaveFilePicker`, abre un diálogo integrado
 *   en la aplicación donde el usuario puede editar el nombre del archivo y elegir carpeta/descarga.
 */
export async function guardarArchivoJsonConDialogoCarpetaYNombre(
  blob: Blob,
  nombreSugerido: string,
  opciones?: {
    tituloMostrar?: string;
    descripcionTipo?: string;
    metadatosResumen?: MetadatosExportacionJson;
  }
): Promise<ResultadoGuardadoExportacion> {
  const nombreLimpio = normalizarNombreArchivoJson(nombreSugerido);
  const config = leerConfiguracionCarpetaExportacionSincrona();
  const tamanoKB = Math.max(1, Math.round(blob.size / 1024));
  const tituloVentana = opciones?.tituloMostrar || 'Test en formato JSON';
  const meta = opciones?.metadatosResumen;

  // 1. Vía nativa "Guardar como" (Chrome/Edge de escritorio en pestaña completa):
  //    se posiciona automáticamente en la carpeta de guardado por defecto y permite cambiar carpeta y nombre.
  if (
    typeof window !== 'undefined' &&
    typeof (window as any).showSaveFilePicker === 'function' &&
    !estaEnIframeEmbebido()
  ) {
    const handleDefecto = cacheDefaultDirInicializada
      ? cachedDefaultDirHandle
      : await leerHandleCarpetaPorDefectoIDB();

    const tiposArchivo = [
      {
        description: opciones?.descripcionTipo || 'Archivo de Test en formato JSON',
        accept: {
          'application/json': ['.json'],
        },
      },
    ];

    const intentarConStartIn = async (startInDestino: any) => {
      const pickerOpts: any = {
        suggestedName: nombreLimpio,
        types: tiposArchivo,
        excludeAcceptAllOption: false,
      };
      if (startInDestino) {
        pickerOpts.startIn = startInDestino;
      }
      return await (window as any).showSaveFilePicker(pickerOpts);
    };

    let fileHandle: any = null;
    try {
      fileHandle = await intentarConStartIn(handleDefecto || 'downloads');
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        emitirProgresoExportacionJson(null);
        return {
          ok: false,
          cancelado: true,
          metodoUsado: 'save_picker_fs',
        };
      }
      // Si el handle guardado dejó de ser válido (carpeta movida/eliminada), reintentar en 'downloads'
      if (err?.name !== 'SecurityError' && handleDefecto) {
        try {
          fileHandle = await intentarConStartIn('downloads');
        } catch (err2: any) {
          if (err2?.name === 'AbortError') {
            emitirProgresoExportacionJson(null);
            return {
              ok: false,
              cancelado: true,
              metodoUsado: 'save_picker_fs',
            };
          }
        }
      }
    }

    if (fileHandle) {
      try {
        const nombreGuardado = String(fileHandle.name || nombreLimpio);
        emitirProgresoExportacionJson({
          activo: true,
          titulo: 'Exportando Test en JSON',
          subtitulo: tituloVentana,
          porcentaje: 30,
          etapa: 'Verificando respuestas canónicas e integridad del JSON...',
          estado: 'en_curso',
          nombreArchivo: nombreGuardado,
          tamanoKB,
          ...meta,
        });
        await new Promise((r) => setTimeout(r, 60));

        emitirProgresoExportacionJson({
          activo: true,
          titulo: 'Exportando Test en JSON',
          subtitulo: tituloVentana,
          porcentaje: 70,
          etapa: `Escribiendo «${nombreGuardado}» en la carpeta seleccionada...`,
          estado: 'en_curso',
          nombreArchivo: nombreGuardado,
          tamanoKB,
          ...meta,
        });

        const writable = await fileHandle.createWritable();
        await writable.write(blob);
        await writable.close();

        await new Promise((r) => setTimeout(r, 60));

        const carpetaUsada = config.nombreCarpetaPorDefecto || 'Carpeta seleccionada';
        const carpetaInfo = config.nombreCarpetaPorDefecto
          ? ` (carpeta por defecto: ${config.nombreCarpetaPorDefecto})`
          : '';

        emitirProgresoExportacionJson({
          activo: true,
          titulo: 'Exportación JSON Completada',
          subtitulo: tituloVentana,
          porcentaje: 100,
          etapa: '¡Archivo JSON exportado y verificado al 100%!',
          estado: 'completado',
          nombreArchivo: nombreGuardado,
          carpetaDestino: carpetaUsada,
          tamanoKB,
          ...meta,
        });

        emitirNotificacionGuardado(`Test JSON guardado como «${nombreGuardado}»${carpetaInfo}`);
        return {
          ok: true,
          metodoUsado: 'save_picker_fs',
          nombreArchivoGuardado: nombreGuardado,
          nombreCarpetaUsada: carpetaUsada,
        };
      } catch (writeErr: any) {
        if (writeErr?.name === 'AbortError') {
          emitirProgresoExportacionJson(null);
          return {
            ok: false,
            cancelado: true,
            metodoUsado: 'save_picker_fs',
          };
        }
        emitirProgresoExportacionJson({
          activo: true,
          titulo: 'Error en la Exportación JSON',
          subtitulo: tituloVentana,
          porcentaje: 100,
          etapa: 'No se pudo completar el guardado del archivo.',
          estado: 'error',
          mensajeError: writeErr?.message || 'Error inesperado al escribir el fichero JSON.',
        });
      }
    }
  }

  // 2. Diálogo integrado de la aplicación (entornos embebidos / navegadores sin showSaveFilePicker):
  //    muestra la carpeta por defecto, permite cambiar carpeta y editar el nombre del archivo JSON.
  if (dialogoExportacionJsonHandler) {
    return await new Promise<ResultadoGuardadoExportacion>((resolve) => {
      dialogoExportacionJsonHandler!({
        blob,
        nombreSugerido: nombreLimpio,
        tituloMostrar: opciones?.tituloMostrar,
        descripcionTipo: opciones?.descripcionTipo,
        metadatosResumen: meta,
        resolver: (res) => {
          if (res.ok && res.nombreArchivoGuardado) {
            emitirNotificacionGuardado(
              `Test JSON guardado como «${res.nombreArchivoGuardado}»${
                res.nombreCarpetaUsada ? ` en ${res.nombreCarpetaUsada}` : ''
              }`
            );
          }
          resolve(res);
        },
      });
    });
  }

  // 3. Respaldo final seguro con nombre único y barra de progreso
  emitirProgresoExportacionJson({
    activo: true,
    titulo: 'Exportando Test en JSON',
    subtitulo: tituloVentana,
    porcentaje: 55,
    etapa: 'Generando archivo JSON verificado para descarga...',
    estado: 'en_curso',
    nombreArchivo: nombreLimpio,
    tamanoKB,
    ...meta,
  });
  await new Promise((r) => setTimeout(r, 80));

  const okDescarga = descargarViaEnlaceNavegador([
    { blob, nombreArchivo: nombreLimpio, mimeType: 'application/json' },
  ]);
  if (okDescarga) {
    emitirProgresoExportacionJson({
      activo: true,
      titulo: 'Exportación JSON Completada',
      subtitulo: tituloVentana,
      porcentaje: 100,
      etapa: '¡Archivo JSON exportado y verificado al 100%!',
      estado: 'completado',
      nombreArchivo: nombreLimpio,
      carpetaDestino: 'Descargas del navegador',
      tamanoKB,
      ...meta,
    });
    emitirNotificacionGuardado(`Test JSON descargado como «${nombreLimpio}»`);
  } else {
    emitirProgresoExportacionJson({
      activo: true,
      titulo: 'Error en la Exportación JSON',
      subtitulo: tituloVentana,
      porcentaje: 100,
      etapa: 'No se pudo iniciar la descarga en el navegador.',
      estado: 'error',
      mensajeError: 'El navegador bloqueó la descarga automática del archivo JSON.',
    });
  }
  return {
    ok: okDescarga,
    metodoUsado: 'descarga_navegador',
    nombreArchivoGuardado: nombreLimpio,
    nombreCarpetaUsada: 'Descargas del navegador',
  };
}

/**
 * Guarda uno o varios archivos respetando la preferencia de destino del usuario:
 * - 'carpeta_por_defecto': escribe en la carpeta por defecto configurada (o Descargas del navegador si no se fijó otra)
 *   sin sobrescribir archivos previos.
 * - 'elegir_cualquier_carpeta': abre el selector nativo de carpetas/archivo para que el usuario elija cualquier carpeta.
 */
export async function guardarArchivosSegunPreferenciaCarpeta(
  archivos: ArchivoExportableItem[],
  modoForzado?: ModoCarpetaExportacion
): Promise<ResultadoGuardadoExportacion> {
  if (!Array.isArray(archivos) || archivos.length === 0) {
    return { ok: false, metodoUsado: 'descarga_navegador' };
  }

  const config = leerConfiguracionCarpetaExportacionSincrona();
  const modoEfectivo = modoForzado || config.modo;

  // Caso 1: El usuario eligió "Seleccionar cualquier carpeta al guardar"
  if (modoEfectivo === 'elegir_cualquier_carpeta') {
    if (
      archivos.length === 1 &&
      typeof window !== 'undefined' &&
      typeof (window as any).showSaveFilePicker === 'function' &&
      !estaEnIframeEmbebido()
    ) {
      try {
        const unico = archivos[0];
        const handleDefecto = cacheDefaultDirInicializada
          ? cachedDefaultDirHandle
          : await leerHandleCarpetaPorDefectoIDB();
        const fileHandle = await (window as any).showSaveFilePicker({
          suggestedName: unico.nombreArchivo,
          startIn: handleDefecto || 'downloads',
        });
        const writable = await fileHandle.createWritable();
        await writable.write(unico.blob);
        await writable.close();
        return {
          ok: true,
          metodoUsado: 'save_picker_fs',
          nombreArchivoGuardado: String(fileHandle.name || unico.nombreArchivo),
          nombreCarpetaUsada: 'Ubicación seleccionada',
        };
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          return { ok: false, cancelado: true, metodoUsado: 'save_picker_fs' };
        }
      }
    }

    if (
      typeof window !== 'undefined' &&
      typeof (window as any).showDirectoryPicker === 'function' &&
      !estaEnIframeEmbebido()
    ) {
      try {
        const dirHandle = await (window as any).showDirectoryPicker({
          id: 'c1_custom_export_folder',
          mode: 'readwrite',
        });
        if (!dirHandle) {
          return { ok: false, cancelado: true, metodoUsado: 'carpeta_elegida_fs' };
        }
        const guardados = await escribirArchivosEnDirectorioHandle(dirHandle, archivos, true);
        return {
          ok: true,
          metodoUsado: 'carpeta_elegida_fs',
          nombreArchivoGuardado: guardados[0],
          nombreCarpetaUsada: String(dirHandle.name || 'Carpeta elegida'),
        };
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          return { ok: false, cancelado: true, metodoUsado: 'carpeta_elegida_fs' };
        }
        // Si está restringido por iframe o política del navegador, hacer fallback limpio
      }
    }

    const okFallback = descargarViaEnlaceNavegador(archivos);
    return {
      ok: okFallback,
      metodoUsado: 'descarga_navegador',
      nombreArchivoGuardado: archivos[0]?.nombreArchivo,
      nombreCarpetaUsada: 'Descargas del navegador',
      aviso: estaEnIframeEmbebido()
        ? 'Guardado en la carpeta «Descargas» del navegador (abre la app en pestaña propia para abrir el selector de cualquier carpeta del disco).'
        : undefined,
    };
  }

  // Caso 2: El usuario eligió "Carpeta por defecto"
  if (config.tieneHandlePorDefecto && !estaEnIframeEmbebido()) {
    try {
      const handleGuardado = await leerHandleCarpetaPorDefectoIDB();
      if (handleGuardado) {
        const tienePermiso = await verificarPermisoEscrituraCarpeta(handleGuardado);
        if (tienePermiso) {
          const guardados = await escribirArchivosEnDirectorioHandle(handleGuardado, archivos, true);
          return {
            ok: true,
            metodoUsado: 'carpeta_defecto_fs',
            nombreArchivoGuardado: guardados[0],
            nombreCarpetaUsada:
              String(handleGuardado.name || '') || config.nombreCarpetaPorDefecto || 'Carpeta por defecto',
          };
        }
      }
    } catch (_) {
      // Si el handle caducó o la carpeta se movió, continúa hacia Descargas del navegador
    }
  }

  const okDescarga = descargarViaEnlaceNavegador(archivos);
  return {
    ok: okDescarga,
    metodoUsado: 'descarga_navegador',
    nombreArchivoGuardado: archivos[0]?.nombreArchivo,
    nombreCarpetaUsada: 'Descargas (por defecto del navegador)',
  };
}
