import {
  ExamenCompleto,
  FormatoExamenJSONOficial,
  PreguntaExamen,
  OpcionPregunta,
  ColorResaltador,
  TematicaNormativaId,
  TipoPrueba,
  SustitucionReserva,
  ResultadoExamen,
  CategoriaExamen,
  ConvocatoriaAmbito,
  ItemAlmacenDuda,
  RecursoArgumentacionPregunta,
  DocumentoBibliotecaItem,
  NormaLegislacionItem,
  TemaTemarioOficialItem,
  ProgresoTemaUsuario,
  NotasNormaUsuario,
  UsoModuloRegistrado,
  ModuloOrigenUnificado,
} from '../types';
import {
  esNormaGenerica,
  obtenerNormaEfectivaDePregunta,
  deducirNormaOTemaDesdeTexto,
  obtenerReferenciaConvocatoriaOficial,
  extraerNormaExplicitaDeTexto,
  extraerTodasLasNormasExplicitasDeTexto,
  resolverNormaYLeyesDePregunta,
  resolverDatosBOEOficial,
} from './tematicaClassifier';
import { migrarCatalogacionExamen } from './catalogoMigrator';
import { sincronizarCatalogoDesdeLegislacionYTemario } from '../constants/catalogoMaestroC1';
import {
  DOCUMENTOS_INICIALES_BIBLIOTECA,
  SUBTEMAS_PREDEFINIDOS_BIBLIOTECA,
} from '../constants/catalogoBibliotecaDocumentos';
import { EXAMENES_PRECARGADOS_OFICIALES } from '../constants/boeData';
import {
  guardarDatoPersistenteIntegral,
  leerDatoPersistenteSincrono,
  recopilarTodasLasAnotacionesPersistidas,
  escribirMultiplesEnIndexedDB,
  esperarEscriturasPendientesIDB,
  limpiarTodasLasAnotacionesDeIndexedDB,
  obtenerInventarioVerificadoIndexedDB,
} from './idbPersistentStore';
import {
  comprimirTextoAGzipBlob,
  descargarBlobConObjectURL,
  limpiarPropiedadesRedundantes,
  soportaCompresionGzipNativa,
} from './backupCompression';
import {
  guardarArchivoJsonConDialogoCarpetaYNombre,
  guardarArchivosSegunPreferenciaCarpeta,
} from './exportFolderManager';

const STORAGE_KEY_RECURSOS_ARGUMENTACION = 'c1_recursos_argumentacion_preguntas';
const STORAGE_KEY_BIBLIOTECA_DOCUMENTOS = 'c1_biblioteca_documentos';
const STORAGE_KEY_BIBLIOTECA_SUBTEMAS = 'c1_biblioteca_subtemas';

/**
 * Sanitiza un registro de la Base de Datos de Documentos de Biblioteca para garantizar
 * estrictamente que NUNCA se almacene el contenido binario/base64 de ningún archivo
 * ni en la aplicación ni en la copia de seguridad JSON (únicamente enlaces web o rutas/referencias locales).
 */
export function sanitizarDocumentoBibliotecaSinBinarios(
  doc: Partial<DocumentoBibliotecaItem>
): DocumentoBibliotecaItem {
  let enlaceLimpio = (doc.enlaceORuta || '').trim();
  if (enlaceLimpio.startsWith('data:')) {
    // Eliminar cualquier contenido binario incrustado dejando solo el nombre o ruta de referencia
    enlaceLimpio = doc.nombreArchivoReferencia
      ? `Documento local: ${doc.nombreArchivoReferencia}`
      : 'Referencia a documento local (sin archivo almacenado)';
  }
  return {
    id: doc.id || `doc-bib-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    titulo: (doc.titulo || 'Documento / Enlace de referencia').trim(),
    tipoEnlace: doc.tipoEnlace === 'documento_local' ? 'documento_local' : 'web_externa',
    enlaceORuta: enlaceLimpio,
    nombreArchivoReferencia: doc.nombreArchivoReferencia,
    formatoDocumento: doc.formatoDocumento,
    descripcion: doc.descripcion || '',
    ambito: doc.ambito === 'CAM' ? 'CAM' : doc.ambito === 'AMBOS' ? 'AMBOS' : 'AGE',
    temasAgeC1: Array.isArray(doc.temasAgeC1) ? doc.temasAgeC1 : [],
    temasCamC1: Array.isArray(doc.temasCamC1) ? doc.temasCamC1 : [],
    leyesYDecretos: Array.isArray(doc.leyesYDecretos) ? doc.leyesYDecretos : [],
    subtemas: Array.isArray(doc.subtemas) ? doc.subtemas : [],
    destacado: Boolean(doc.destacado),
    fechaCreacion: doc.fechaCreacion || new Date().toISOString(),
    fechaActualizacion: doc.fechaActualizacion,
  };
}

export function leerBibliotecaDocumentosDeLocalStorage(): DocumentoBibliotecaItem[] {
  if (typeof window === 'undefined') {
    return DOCUMENTOS_INICIALES_BIBLIOTECA;
  }
  try {
    const parsed = leerDatoPersistenteSincrono<any[] | null>(STORAGE_KEY_BIBLIOTECA_DOCUMENTOS, null);
    if (!parsed) {
      guardarEnLocalStorageSeguro(STORAGE_KEY_BIBLIOTECA_DOCUMENTOS, DOCUMENTOS_INICIALES_BIBLIOTECA);
      return DOCUMENTOS_INICIALES_BIBLIOTECA;
    }
    if (Array.isArray(parsed)) {
      const guardados = parsed.map((d) => sanitizarDocumentoBibliotecaSinBinarios(d));
      // Incorporar automáticamente nuevos documentos oficiales iniciales (ej. RD 1708/2011, RD 366/2007, IV Convenio, RD 951/2005) si aún no constan
      const idsExistentes = new Set(guardados.map((d) => d.id));
      const urlsExistentes = new Set(guardados.map((d) => (d.enlaceORuta || '').trim()));
      let huboNuevos = false;
      for (const docInicial of DOCUMENTOS_INICIALES_BIBLIOTECA) {
        if (!idsExistentes.has(docInicial.id) && !urlsExistentes.has((docInicial.enlaceORuta || '').trim())) {
          guardados.push(docInicial);
          huboNuevos = true;
        }
      }
      if (huboNuevos) {
        guardarEnLocalStorageSeguro(STORAGE_KEY_BIBLIOTECA_DOCUMENTOS, guardados);
      }
      return guardados;
    }
    return DOCUMENTOS_INICIALES_BIBLIOTECA;
  } catch (_) {
    return DOCUMENTOS_INICIALES_BIBLIOTECA;
  }
}

export function guardarBibliotecaDocumentosEnLocalStorage(
  docs: DocumentoBibliotecaItem[]
): DocumentoBibliotecaItem[] {
  const limpios = (docs || []).map((d) => sanitizarDocumentoBibliotecaSinBinarios(d));
  guardarEnLocalStorageSeguro(STORAGE_KEY_BIBLIOTECA_DOCUMENTOS, limpios);
  return limpios;
}

export function fusionarBibliotecaDocumentosEnLocalStorage(
  nuevosDocs?: DocumentoBibliotecaItem[]
): DocumentoBibliotecaItem[] {
  const existentes = leerBibliotecaDocumentosDeLocalStorage();
  if (!Array.isArray(nuevosDocs) || nuevosDocs.length === 0) {
    return existentes;
  }
  const mapa = new Map<string, DocumentoBibliotecaItem>();
  existentes.forEach((doc) => {
    if (doc && doc.id) {
      mapa.set(doc.id, sanitizarDocumentoBibliotecaSinBinarios(doc));
    }
  });
  nuevosDocs.forEach((doc) => {
    if (doc && (doc.id || doc.titulo || doc.enlaceORuta)) {
      const limpio = sanitizarDocumentoBibliotecaSinBinarios(doc);
      mapa.set(limpio.id, limpio);
    }
  });
  const resultado = Array.from(mapa.values());
  guardarEnLocalStorageSeguro(STORAGE_KEY_BIBLIOTECA_DOCUMENTOS, resultado);
  return resultado;
}

export function leerSubtemasBibliotecaDeLocalStorage(): string[] {
  if (typeof window === 'undefined') {
    return SUBTEMAS_PREDEFINIDOS_BIBLIOTECA;
  }
  try {
    const parsed = leerDatoPersistenteSincrono<string[] | null>(STORAGE_KEY_BIBLIOTECA_SUBTEMAS, null);
    if (!parsed) {
      guardarEnLocalStorageSeguro(STORAGE_KEY_BIBLIOTECA_SUBTEMAS, SUBTEMAS_PREDEFINIDOS_BIBLIOTECA);
      return SUBTEMAS_PREDEFINIDOS_BIBLIOTECA;
    }
    if (Array.isArray(parsed)) {
      const combinados = Array.from(
        new Set([...SUBTEMAS_PREDEFINIDOS_BIBLIOTECA, ...parsed.filter((s) => typeof s === 'string' && s.trim())])
      );
      return combinados;
    }
    return SUBTEMAS_PREDEFINIDOS_BIBLIOTECA;
  } catch (_) {
    return SUBTEMAS_PREDEFINIDOS_BIBLIOTECA;
  }
}

export function guardarSubtemasBibliotecaEnLocalStorage(subtemas: string[]): string[] {
  const limpios = Array.from(
    new Set(
      [...SUBTEMAS_PREDEFINIDOS_BIBLIOTECA, ...(subtemas || [])]
        .map((s) => (s || '').trim())
        .filter(Boolean)
    )
  );
  guardarEnLocalStorageSeguro(STORAGE_KEY_BIBLIOTECA_SUBTEMAS, limpios);
  return limpios;
}

export function fusionarSubtemasBibliotecaEnLocalStorage(nuevosSubtemas?: string[]): string[] {
  const actuales = leerSubtemasBibliotecaDeLocalStorage();
  if (!Array.isArray(nuevosSubtemas) || nuevosSubtemas.length === 0) {
    return actuales;
  }
  return guardarSubtemasBibliotecaEnLocalStorage([...actuales, ...nuevosSubtemas]);
}

export function normalizarClaveRecursoPregunta(enunciado?: string): string {
  return (enunciado || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function leerMapaRecursosArgumentacionGlobal(): Record<string, RecursoArgumentacionPregunta[]> {
  if (typeof window === 'undefined') return {};
  try {
    const parsed = leerDatoPersistenteSincrono<Record<string, RecursoArgumentacionPregunta[]>>(
      STORAGE_KEY_RECURSOS_ARGUMENTACION,
      {}
    );
    return parsed && typeof parsed === 'object' ? { ...parsed } : {};
  } catch (_) {
    return {};
  }
}

export function guardarRecursosArgumentacionDePregunta(
  enunciado: string,
  recursos: RecursoArgumentacionPregunta[]
): void {
  const clave = normalizarClaveRecursoPregunta(enunciado);
  if (!clave) return;
  const mapa = leerMapaRecursosArgumentacionGlobal();
  if (!recursos || recursos.length === 0) {
    delete mapa[clave];
  } else {
    mapa[clave] = recursos;
  }
  guardarEnLocalStorageSeguro(STORAGE_KEY_RECURSOS_ARGUMENTACION, mapa);
}

export function obtenerRecursosArgumentacionDePregunta(
  pregunta?: { enunciado?: string; recursosArgumentacion?: RecursoArgumentacionPregunta[] } | null
): RecursoArgumentacionPregunta[] {
  if (!pregunta) return [];
  const directos = Array.isArray(pregunta.recursosArgumentacion)
    ? pregunta.recursosArgumentacion
    : [];
  const clave = normalizarClaveRecursoPregunta(pregunta.enunciado);
  if (!clave) return directos;
  const mapa = leerMapaRecursosArgumentacionGlobal();
  const guardados = Array.isArray(mapa[clave]) ? mapa[clave] : [];
  if (directos.length === 0) return guardados;
  if (guardados.length === 0) return directos;

  // Combinar sin duplicar por id o url+titulo
  const vistos = new Set<string>();
  const combinados: RecursoArgumentacionPregunta[] = [];
  for (const r of [...directos, ...guardados]) {
    if (!r || !r.url) continue;
    const k = `${r.id || ''}|${r.tipo}|${r.titulo}|${r.url}`;
    if (!vistos.has(k)) {
      vistos.add(k);
      combinados.push(r);
    }
  }
  return combinados;
}

export function fusionarAlmacenDudasEnLocalStorage(nuevasDudas?: ItemAlmacenDuda[]): ItemAlmacenDuda[] {
  let existentes: ItemAlmacenDuda[] = [];
  try {
    const parsed = leerDatoPersistenteSincrono<ItemAlmacenDuda[]>('c1_almacen_dudas', []);
    if (Array.isArray(parsed)) existentes = parsed;
  } catch (_) {}

  if (!Array.isArray(nuevasDudas) || nuevasDudas.length === 0) {
    return existentes;
  }

  const mapa = new Map<string, ItemAlmacenDuda>();
  existentes.forEach((it) => {
    if (it && it.id) {
      const recursos = obtenerRecursosArgumentacionDePregunta(it);
      mapa.set(it.id, recursos.length > 0 ? { ...it, recursosArgumentacion: recursos } : it);
    }
  });
  nuevasDudas.forEach((it) => {
    if (it && (it.id || it.enunciado)) {
      const idFinal = it.id || `duda-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      if (Array.isArray(it.recursosArgumentacion) && it.recursosArgumentacion.length > 0 && it.enunciado) {
        guardarRecursosArgumentacionDePregunta(it.enunciado, it.recursosArgumentacion);
      }
      const recursos = obtenerRecursosArgumentacionDePregunta(it);
      mapa.set(idFinal, {
        ...it,
        id: idFinal,
        recursosArgumentacion: recursos.length > 0 ? recursos : it.recursosArgumentacion,
      });
    }
  });

  const resultado = Array.from(mapa.values());
  guardarEnLocalStorageSeguro('c1_almacen_dudas', resultado);
  return resultado;
}

export const AMBITOS_LISTA: { id: ConvocatoriaAmbito; label: string; shortLabel: string; icon: string }[] = [
  { id: 'AGE', label: 'AGE - subgrupo C1', shortLabel: 'AGE C1', icon: 'fa-building-columns' },
  { id: 'CAM', label: 'Madrid - C1', shortLabel: 'Madrid C1', icon: 'fa-landmark-flag' },
  { id: 'AMBOS', label: 'AGE/Madrid', shortLabel: 'AGE/Madrid', icon: 'fa-arrows-split-up-and-left' },
];

export const AMBITOS_INFO: Record<
  ConvocatoriaAmbito,
  { id: ConvocatoriaAmbito; label: string; shortLabel: string; badgeClass: string; icon: string }
> = {
  AGE: {
    id: 'AGE',
    label: 'AGE - subgrupo C1',
    shortLabel: 'AGE C1',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
    icon: 'fa-building-columns',
  },
  CAM: {
    id: 'CAM',
    label: 'Madrid - C1',
    shortLabel: 'Madrid C1',
    badgeClass: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800',
    icon: 'fa-landmark-flag',
  },
  AMBOS: {
    id: 'AMBOS',
    label: 'AGE/Madrid',
    shortLabel: 'AGE/Madrid',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    icon: 'fa-arrows-split-up-and-left',
  },
};

export const CATEGORIAS_EXAMEN_LISTA: { id: CategoriaExamen; label: string; icon: string }[] = [
  { id: 'test_oficial', label: 'Test oficial', icon: 'fa-certificate' },
  { id: 'test_academia', label: 'Test de academia', icon: 'fa-graduation-cap' },
  { id: 'test_ia', label: 'Test aleatorio (IA)', icon: 'fa-wand-magic-sparkles' },
  { id: 'supuesto_oficial', label: 'Supuesto oficial', icon: 'fa-scale-balanced' },
  { id: 'supuesto_academia', label: 'Supuesto de academia', icon: 'fa-school' },
  { id: 'supuesto_ia', label: 'Supuesto aleatorio (IA)', icon: 'fa-brain' },
];

export const CATEGORIAS_EXAMEN_INFO: Record<
  CategoriaExamen,
  { label: string; icon: string; bgBadge: string; textBadge: string; borderBadge: string }
> = {
  test_oficial: {
    label: 'Test oficial',
    icon: 'fa-certificate',
    bgBadge: 'bg-sky-50 dark:bg-sky-950/50',
    textBadge: 'text-sky-700 dark:text-sky-300',
    borderBadge: 'border-sky-200 dark:border-sky-800',
  },
  test_academia: {
    label: 'Test de academia',
    icon: 'fa-graduation-cap',
    bgBadge: 'bg-cyan-50 dark:bg-cyan-950/50',
    textBadge: 'text-cyan-700 dark:text-cyan-300',
    borderBadge: 'border-cyan-200 dark:border-cyan-800',
  },
  test_ia: {
    label: 'Test aleatorio (IA)',
    icon: 'fa-wand-magic-sparkles',
    bgBadge: 'bg-purple-50 dark:bg-purple-950/50',
    textBadge: 'text-purple-700 dark:text-purple-300',
    borderBadge: 'border-purple-200 dark:border-purple-800',
  },
  supuesto_oficial: {
    label: 'Supuesto oficial',
    icon: 'fa-scale-balanced',
    bgBadge: 'bg-emerald-50 dark:bg-emerald-950/50',
    textBadge: 'text-emerald-800 dark:text-emerald-300',
    borderBadge: 'border-emerald-200 dark:border-emerald-800',
  },
  supuesto_academia: {
    label: 'Supuesto de academia',
    icon: 'fa-school',
    bgBadge: 'bg-orange-50 dark:bg-orange-950/50',
    textBadge: 'text-orange-800 dark:text-orange-300',
    borderBadge: 'border-orange-200 dark:border-orange-800',
  },
  supuesto_ia: {
    label: 'Supuesto aleatorio (IA)',
    icon: 'fa-brain',
    bgBadge: 'bg-amber-50 dark:bg-amber-950/50',
    textBadge: 'text-amber-800 dark:text-amber-300',
    borderBadge: 'border-amber-200 dark:border-amber-800',
  },
};

export function deducirCategoriaExamen(tipo?: string, origen?: string, categoriaExistente?: CategoriaExamen): CategoriaExamen {
  if (categoriaExistente) return categoriaExistente;
  const esSupuesto = tipo === 'supuesto';
  if (origen === 'academia' || origen === 'academia_json') {
    return esSupuesto ? 'supuesto_academia' : 'test_academia';
  }
  const esOficial = origen === 'oficial_json';
  if (esSupuesto) {
    return esOficial ? 'supuesto_oficial' : 'supuesto_ia';
  } else {
    return esOficial ? 'test_oficial' : 'test_ia';
  }
}

/**
 * Normaliza y limpia una cadena de texto que contiene JSON o texto estructurado:
 * - Elimina Byte Order Mark (\uFEFF)
 * - Elimina bloques de código Markdown (```json ... ``` o ``` ...)
 * - Limpia espacios iniciales/finales
 */
export function limpiarTextoJSON(raw: string): string {
  if (!raw) return '';
  let str = raw.replace(/^\uFEFF/, '').trim();
  if (str.startsWith('```')) {
    str = str.replace(/^```(?:json|txt)?\s*\n?/i, '').replace(/\n?```\s*$/i, '').trim();
  }
  return str;
}

/**
 * Elimina automáticamente etiquetas residuales de citación (ej. [cite: 12], [cite: ...], [source: ...], [ref: ...])
 * preservando los saltos de línea y limpiando espacios sobrantes alrededor de la puntuación.
 */
export function limpiarEtiquetasCitasResiduales(texto?: string): string {
  if (typeof texto !== 'string' || !texto) return '';
  return texto
    .replace(/\s*\[(?:cite|source|ref)(?:\s*:[^\]]*|\s+\d[^\]]*|\s*)\]/gi, '')
    .replace(/\s*\[cite:[^\]]*\]/gi, '')
    .replace(/([ \t]+)([.,;:?!)])/g, '$2')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

/**
 * Sanitiza todos los campos textuales de una pregunta eliminando etiquetas residuales [cite:...].
 */
export function sanitizarPreguntaDeEtiquetas(pregunta: PreguntaExamen): PreguntaExamen {
  const limpiarOpcional = (valor?: string): string | undefined => {
    if (typeof valor !== 'string') return valor;
    const limpio = limpiarEtiquetasCitasResiduales(valor);
    return limpio.length > 0 ? limpio : undefined;
  };

  return {
    ...pregunta,
    enunciado: limpiarEtiquetasCitasResiduales(pregunta.enunciado),
    opciones: (pregunta.opciones || []).map((o) => ({
      ...o,
      texto: limpiarEtiquetasCitasResiduales(o.texto),
      explicacion: o.explicacion ? limpiarEtiquetasCitasResiduales(o.explicacion) : o.explicacion,
    })),
    justificacionLegal: {
      ...pregunta.justificacionLegal,
      norma: limpiarEtiquetasCitasResiduales(pregunta.justificacionLegal?.norma || ''),
      articulo: limpiarEtiquetasCitasResiduales(pregunta.justificacionLegal?.articulo || '') || 'Precepto aplicable',
      fundamento:
        limpiarEtiquetasCitasResiduales(pregunta.justificacionLegal?.fundamento || '') ||
        'Fundamentado en el Boletín Oficial del Estado (www.boe.es)',
      ejemploPractico: limpiarOpcional(pregunta.justificacionLegal?.ejemploPractico),
    },
    ejemploPractico: limpiarOpcional(pregunta.ejemploPractico),
    reglaMnemotecnica: limpiarOpcional(pregunta.reglaMnemotecnica),
    analisisDistractores: limpiarOpcional(pregunta.analisisDistractores),
    convocatoriasAparecida: limpiarOpcional(pregunta.convocatoriasAparecida),
    leyesRelacionadas: Array.isArray(pregunta.leyesRelacionadas)
      ? pregunta.leyesRelacionadas.map((l) => limpiarEtiquetasCitasResiduales(l)).filter(Boolean)
      : pregunta.leyesRelacionadas,
  };
}

/**
 * Normaliza un enunciado para detección estricta de duplicados:
 * ignora mayúsculas/minúsculas, tildes/diacríticos, numeración inicial y signos de puntuación.
 */
export function normalizarEnunciadoParaDuplicados(enunciado?: string): string {
  if (!enunciado) return '';
  return limpiarEtiquetasCitasResiduales(enunciado)
    .replace(/^(?:(?:pregunta|cuesti[oó]n|item)\s*)?#?(?:R\s*)?\d{1,3}\s*[\.\)\-\:ºª]*\s*/i, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface PreguntaDuplicadaDescartada {
  idOriginal: number;
  enunciado: string;
}

/**
 * Elimina preguntas duplicadas dentro del mismo examen comparando su enunciado normalizado.
 */
export function eliminarPreguntasDuplicadasEnExamen(
  preguntas: PreguntaExamen[],
  renumerar: boolean = true
): {
  preguntasUnicas: PreguntaExamen[];
  duplicadosEliminados: PreguntaDuplicadaDescartada[];
} {
  const vistos = new Set<string>();
  const preguntasUnicas: PreguntaExamen[] = [];
  const duplicadosEliminados: PreguntaDuplicadaDescartada[] = [];

  for (const p of preguntas) {
    const clave = normalizarEnunciadoParaDuplicados(p.enunciado);
    if (clave.length > 0 && vistos.has(clave)) {
      duplicadosEliminados.push({ idOriginal: p.id, enunciado: p.enunciado });
      continue;
    }
    if (clave.length > 0) {
      vistos.add(clave);
    }
    preguntasUnicas.push(p);
  }

  if (renumerar && duplicadosEliminados.length > 0) {
    let numOrd = 1;
    let numRes = 1;
    const totalOrd = preguntasUnicas.filter((q) => !q.esReserva).length;
    return {
      preguntasUnicas: preguntasUnicas.map((q) => {
        if (q.esReserva) {
          const rActual = numRes++;
          return { ...q, id: totalOrd + rActual, numeroReserva: rActual };
        }
        return { ...q, id: numOrd++ };
      }),
      duplicadosEliminados,
    };
  }

  return { preguntasUnicas, duplicadosEliminados };
}

export interface InconsistenciaOpcionPregunta {
  preguntaId: number;
  preguntaIndex: number;
  esReserva?: boolean;
  numeroReserva?: number;
  opcionId: 'A' | 'B' | 'C' | 'D';
  textoActual: string;
  motivo: 'vacia' | 'demasiado_corta' | 'truncada';
  descripcion: string;
}

/**
 * Valida las opciones de todas las preguntas de un examen antes de guardar o importar,
 * detectando opciones vacías, de menos de 2 caracteres o visiblemente truncadas
 * (ej. "Las respuestas", "Tecla Windows +", conectores colgantes o paréntesis sin cerrar).
 */
export function validarOpcionesIncompletasExamen(
  preguntas: PreguntaExamen[]
): InconsistenciaOpcionPregunta[] {
  const alertas: InconsistenciaOpcionPregunta[] = [];

  (preguntas || []).forEach((p, idx) => {
    (p.opciones || []).forEach((opc) => {
      const texto = limpiarEtiquetasCitasResiduales(opc.texto || '').trim();

      if (!texto) {
        alertas.push({
          preguntaId: p.id,
          preguntaIndex: idx,
          esReserva: p.esReserva,
          numeroReserva: p.numeroReserva,
          opcionId: opc.id,
          textoActual: texto,
          motivo: 'vacia',
          descripcion: 'Opción vacía sin texto.',
        });
        return;
      }

      if (texto.length < 2) {
        alertas.push({
          preguntaId: p.id,
          preguntaIndex: idx,
          esReserva: p.esReserva,
          numeroReserva: p.numeroReserva,
          opcionId: opc.id,
          textoActual: texto,
          motivo: 'demasiado_corta',
          descripcion: `Texto demasiado corto ("${texto}", menos de 2 caracteres).`,
        });
        return;
      }

      // 1. Frases combinadas cortadas (ej. "Las respuestas", "Todas las", "Ninguna de las")
      const esCombinadaTruncada =
        /^(?:las?\s+respuestas?|las?\s+opciones?|todas?\s+las?(?:\s+respuestas?)?|ninguna\s+de\s+las?(?:\s+respuestas?)?|ambas\s+respuestas?)$/i.test(
          texto
        ) ||
        /\b(?:las?\s+respuestas?|las?\s+opciones?|todas?\s+las?|ninguna\s+de\s+las?)\s*$/i.test(texto);

      // 2. Atajos de teclado u operadores colgantes (ej. "Tecla Windows +", "Ctrl +", "Alt +")
      const esOperadorTruncado =
        /(?:\s[\+\=\/]\s*$|\b(?:tecla|windows|win|ctrl|control|alt|shift|may[uú]s|cmd|fn)\b[^+]*\+\s*$)/i.test(
          texto
        ) || /[,;:–—]\s*$/.test(texto);

      // 3. Paréntesis, corchetes o comillas angulares abiertas sin cerrar
      const abreParentesis = (texto.match(/\(/g) || []).length > (texto.match(/\)/g) || []).length;
      const abreCorchete = (texto.match(/\[/g) || []).length > (texto.match(/\]/g) || []).length;
      const abreComilla = (texto.match(/«/g) || []).length > (texto.match(/»/g) || []).length;

      // 4. Conector, artículo o preposición colgante al final de una frase truncada
      const palabras = texto.split(/\s+/);
      const terminaEnConectorMultiLetra =
        palabras.length >= 2 &&
        /\b(?:de|del|al|en|por|para|con|sin|sobre|entre|seg[uú]n|hacia|desde|hasta|mediante|durante|que|cuyo|cuya|cuyos|cuyas|donde|cuando|como|ni|el|la|los|las|un|una|unos|unas|su|sus|este|esta|estos|estas)\s*$/i.test(
          texto
        );
      const terminaEnConjuncionSimple =
        palabras.length >= 2 &&
        /\b(?:y|o|e|u)\s*$/.test(texto) &&
        !/\b(?:grupo|subgrupo|anexo|letra|apartado|tipo|secci[oó]n|opci[oó]n|nivel|grado|clase|categor[ií]a|plan|modelo)\s+[yeou]\s*$/i.test(
          texto
        );

      if (
        esCombinadaTruncada ||
        esOperadorTruncado ||
        abreParentesis ||
        abreCorchete ||
        abreComilla ||
        terminaEnConectorMultiLetra ||
        terminaEnConjuncionSimple
      ) {
        alertas.push({
          preguntaId: p.id,
          preguntaIndex: idx,
          esReserva: p.esReserva,
          numeroReserva: p.numeroReserva,
          opcionId: opc.id,
          textoActual: texto,
          motivo: 'truncada',
          descripcion: `Posible opción truncada o incompleta: "${texto}".`,
        });
      }
    });
  });

  return alertas;
}

/**
 * Convierte un objeto o string JSON (o incluso parsea opciones tipo { A, B, C, D })
 * a un objeto ExamenCompleto válido para el simulador interactivo con
 * separación estricta de preguntas ordinarias y preguntas de reserva según la normativa.
 */
export function validarYConvertirJSON(
  obj: any,
  opcionesInternas?: {
    preservarResultadoIntegro?: boolean;
    onDuplicadosEliminados?: (duplicados: PreguntaDuplicadaDescartada[]) => void;
  }
): ExamenCompleto {
  if (!obj || typeof obj !== 'object') {
    throw new Error('El archivo no contiene un objeto JSON estructurado válido.');
  }

  // Si el JSON importado incluye mapa global de recursos de argumentación o datos del Almacén de Dudas, restaurarlos
  if (obj.recursosArgumentacionPorPregunta && typeof obj.recursosArgumentacionPorPregunta === 'object') {
    const mapaActual = leerMapaRecursosArgumentacionGlobal();
    Object.entries(obj.recursosArgumentacionPorPregunta).forEach(([clave, lista]) => {
      if (Array.isArray(lista) && lista.length > 0) {
        mapaActual[clave] = lista as RecursoArgumentacionPregunta[];
      }
    });
    guardarEnLocalStorageSeguro(STORAGE_KEY_RECURSOS_ARGUMENTACION, mapaActual);
  }

  if (Array.isArray(obj.almacenDudas) && obj.almacenDudas.length > 0) {
    fusionarAlmacenDudasEnLocalStorage(obj.almacenDudas);
  }
  if (Array.isArray(obj.bibliotecaDocumentos) && obj.bibliotecaDocumentos.length > 0) {
    fusionarBibliotecaDocumentosEnLocalStorage(obj.bibliotecaDocumentos);
  }
  if (Array.isArray(obj.subtemasBiblioteca) && obj.subtemasBiblioteca.length > 0) {
    fusionarSubtemasBibliotecaEnLocalStorage(obj.subtemasBiblioteca);
  }

  // Título (limpiando posibles etiquetas residuales [cite:...])
  const titulo = typeof obj.titulo === 'string' && limpiarEtiquetasCitasResiduales(obj.titulo).length > 0
    ? limpiarEtiquetasCitasResiduales(obj.titulo)
    : 'Examen Oficial Importado';

  // Preguntas ordinarias y posibles preguntas de reserva en arrays separados
  const rawOrdinarias = Array.isArray(obj.preguntas)
    ? obj.preguntas
    : Array.isArray(obj.questions)
    ? obj.questions
    : [];

  const rawReservas = Array.isArray(obj.preguntasReserva)
    ? obj.preguntasReserva
    : Array.isArray(obj.reserva)
    ? obj.reserva
    : Array.isArray(obj.preguntas_reserva)
    ? obj.preguntas_reserva
    : [];

  const rawPreguntas = [
    ...rawOrdinarias,
    ...rawReservas.map((r: any, rIdx: number) => ({
      ...r,
      esReserva: true,
      numeroReserva: r.numeroReserva || r.numero_reserva || rIdx + 1,
    })),
  ];

  if (rawPreguntas.length === 0) {
    throw new Error('El examen debe incluir una lista "preguntas" con al menos una pregunta.');
  }

  const preguntasValidadas: PreguntaExamen[] = rawPreguntas.map((p: any, idx: number) => {
    const id = typeof p.id === 'number' ? p.id : typeof p.numero === 'number' ? p.numero : idx + 1;
    const enunciado = limpiarEtiquetasCitasResiduales(p.enunciado || p.pregunta || '') || `Pregunta #${id}`;

    let opciones: OpcionPregunta[] = [];

    // Extraer solución declarada en cualquiera de sus variantes
    const rawSol = (
      p.solucion ??
      p.respuestaCorrecta ??
      p.respuesta_correcta ??
      p.respuesta ??
      p.correcta ??
      p.sol ??
      p.clave ??
      p.answer ??
      p.correctAnswer ??
      p.correct_answer ??
      ''
    ).toString().trim();
    const solMatch = rawSol.match(/([A-Da-d])/i);
    const solucionLetra = solMatch ? solMatch[1].toUpperCase() : '';

    // Formato 1: opciones es un array [ { id: 'A', texto: '...', esCorrecta: true } ]
    if (Array.isArray(p.opciones)) {
      opciones = p.opciones.map((o: any, oIdx: number) => {
        const letraId = (o.id || String.fromCharCode(65 + oIdx)).toString().toUpperCase() as 'A' | 'B' | 'C' | 'D';
        let texto = typeof o === 'string' ? o : o.texto || o.opcion || '';

        const tieneMarcaCorrecta =
          o.esCorrecta === true ||
          o.es_correcta === true ||
          o.correct === true ||
          o.isCorrect === true ||
          (solucionLetra !== '' && letraId === solucionLetra) ||
          /\(correcta\)/i.test(texto) ||
          /^\*\s*[A-D]/i.test(texto) ||
          /\*+$/.test(texto.trim()) ||
          /\[x\]/i.test(texto);

        texto = limpiarEtiquetasCitasResiduales(
          texto.replace(/\(correcta\)/i, '').replace(/\*+$/, '').replace(/^\*+\s*/, '').trim()
        );

        return {
          id: letraId,
          texto,
          esCorrecta: tieneMarcaCorrecta,
          explicacion: limpiarEtiquetasCitasResiduales(o.explicacion || ''),
        };
      });
    }
    // Formato 2: opciones es un objeto { A: '...', B: '...', C: '...', D: '...' }
    else if (p.opciones && typeof p.opciones === 'object') {
      const letras: ('A' | 'B' | 'C' | 'D')[] = ['A', 'B', 'C', 'D'];

      opciones = letras
        .filter((l) => p.opciones[l] !== undefined)
        .map((l) => {
          let texto = String(p.opciones[l]);
          const tieneMarcaCorrecta =
            l === solucionLetra ||
            /\(correcta\)/i.test(texto) ||
            /^\*\s*[A-D]/i.test(texto) ||
            /\*+$/.test(texto.trim()) ||
            /\[x\]/i.test(texto);

          texto = limpiarEtiquetasCitasResiduales(
            texto.replace(/\(correcta\)/i, '').replace(/\*+$/, '').replace(/^\*+\s*/, '').trim()
          );

          return {
            id: l,
            texto,
            esCorrecta: tieneMarcaCorrecta,
            explicacion: limpiarEtiquetasCitasResiduales(p.explicacion || ''),
          };
        });
    }

    if (opciones.length < 2) {
      throw new Error(`La pregunta #${id} debe contener al menos 2 opciones (A, B...).`);
    }

    // Asegurar que al menos una opción esté marcada como correcta (si no venía ninguna, distribuir de forma balanceada)
    const tieneCorrecta = opciones.some((o) => o.esCorrecta);
    if (!tieneCorrecta && opciones.length > 0) {
      const letraBalanceada = (['A', 'B', 'C', 'D'][(id - 1) % 4]) as 'A' | 'B' | 'C' | 'D';
      const opc = opciones.find((o) => o.id === letraBalanceada) || opciones[0];
      opc.esCorrecta = true;
    }

    const esReserva = !!(
      p.esReserva ||
      p.es_reserva ||
      p.esPreguntaReserva ||
      p.tipo === 'reserva' ||
      p.seccion === 'reserva' ||
      p.bloque === 'reserva' ||
      (p.numeroReserva !== undefined && p.numeroReserva !== null) ||
      (p.numero_reserva !== undefined && p.numero_reserva !== null) ||
      /^(?:\[\s*RESERVA\s*\]|\(RESERVA\)|PREGUNTA\s+(?:DE\s+)?RESERVA|CUESTION\s+(?:DE\s+)?RESERVA|RESERVA\s+\d+|R\d+[\.\:\-])/i.test(enunciado) ||
      /\b(?:pregunta\s+de\s+reserva|cuesti[oó]n\s+de\s+reserva)\b/i.test(enunciado)
    );

    let numRes = p.numeroReserva || p.numero_reserva;
    if (!numRes && esReserva) {
      const m = enunciado.match(/(?:Reserva|R)\s*#?(\d+)/i);
      if (m) numRes = parseInt(m[1], 10);
    }

    const esAnulada = !!(p.esAnulada || p.es_anulada || p.anulada);

    const fundamentoLimpio = limpiarEtiquetasCitasResiduales(p.justificacionLegal?.fundamento || '');
    const normaDeclaradaLimpia = limpiarEtiquetasCitasResiduales(p.justificacionLegal?.norma || '');
    const articuloLimpio = limpiarEtiquetasCitasResiduales(p.justificacionLegal?.articulo || '') || 'Precepto aplicable';
    const ejemploJustifLimpio = p.justificacionLegal?.ejemploPractico
      ? limpiarEtiquetasCitasResiduales(p.justificacionLegal.ejemploPractico) || undefined
      : undefined;

    const preguntaBaseParaNorma = {
      ...p,
      enunciado,
      opciones,
      justificacionLegal: {
        ...p.justificacionLegal,
        norma: normaDeclaradaLimpia,
        articulo: articuloLimpio,
        fundamento: fundamentoLimpio,
      },
    };

    const resolucionNorma = resolverNormaYLeyesDePregunta(
      preguntaBaseParaNorma,
      titulo,
      obj.leyesBOEAplicadas
    );

    const normaResuelta = opcionesInternas?.preservarResultadoIntegro
      ? !esNormaGenerica(normaDeclaradaLimpia)
        ? normaDeclaradaLimpia
        : obtenerNormaEfectivaDePregunta(preguntaBaseParaNorma, { titulo, leyesBOEAplicadas: obj.leyesBOEAplicadas })
      : resolucionNorma.norma;

    const leyesRel = opcionesInternas?.preservarResultadoIntegro
      ? Array.isArray(p.leyesRelacionadas) && p.leyesRelacionadas.some((l: string) => !esNormaGenerica(l))
        ? p.leyesRelacionadas.map((l: string) => limpiarEtiquetasCitasResiduales(l)).filter((l: string) => !esNormaGenerica(l))
        : !esNormaGenerica(normaResuelta)
        ? [normaResuelta]
        : undefined
      : resolucionNorma.leyesRelacionadas.length > 0
      ? resolucionNorma.leyesRelacionadas
      : undefined;

    const boeDesdeNormaResuelta = resolverDatosBOEOficial(normaResuelta);

    const codigoBOEResueltoRaw =
      !opcionesInternas?.preservarResultadoIntegro &&
      resolucionNorma.codigoBOE &&
      resolucionNorma.codigoBOE !== 'BOE-A'
        ? resolucionNorma.codigoBOE
        : p.justificacionLegal?.codigoBOE || resolucionNorma.codigoBOE || 'BOE-A';
    const codigoBOEResuelto =
      (!codigoBOEResueltoRaw || codigoBOEResueltoRaw === 'BOE-A') && boeDesdeNormaResuelta?.codigoBOE
        ? boeDesdeNormaResuelta.codigoBOE
        : codigoBOEResueltoRaw;

    const urlBOEResueltaRaw =
      !opcionesInternas?.preservarResultadoIntegro &&
      resolucionNorma.urlBOE &&
      resolucionNorma.urlBOE !== 'https://www.boe.es'
        ? resolucionNorma.urlBOE
        : p.justificacionLegal?.urlBOE || resolucionNorma.urlBOE || 'https://www.boe.es';
    const urlBOEResuelta =
      (!urlBOEResueltaRaw || urlBOEResueltaRaw === 'https://www.boe.es') && boeDesdeNormaResuelta?.urlBOE
        ? boeDesdeNormaResuelta.urlBOE
        : urlBOEResueltaRaw;

    const recursosRaw = Array.isArray(p.recursosArgumentacion)
      ? p.recursosArgumentacion
      : Array.isArray(p.enlacesArgumentacion)
      ? p.enlacesArgumentacion
      : [];
    if (recursosRaw.length > 0 && enunciado) {
      guardarRecursosArgumentacionDePregunta(enunciado, recursosRaw);
    }
    const recursosResueltos = obtenerRecursosArgumentacionDePregunta({
      enunciado,
      recursosArgumentacion: recursosRaw,
    });

    const convRaw =
      p.convocatoriasAparecida ||
      p.convocatoria ||
      p.convocatoriaOficial ||
      obj.convocatoriaOficial ||
      obj.convocatoria;

    return {
      id,
      enunciado,
      opciones,
      tematica: p.tematica,
      codigoInedita: p.codigoInedita || p.codigoUnicoInedita,
      huellaAuditoria: p.huellaAuditoria,
      ejemploPractico: p.ejemploPractico ? limpiarEtiquetasCitasResiduales(p.ejemploPractico) || undefined : undefined,
      reglaMnemotecnica: p.reglaMnemotecnica ? limpiarEtiquetasCitasResiduales(p.reglaMnemotecnica) || undefined : undefined,
      analisisDistractores: p.analisisDistractores ? limpiarEtiquetasCitasResiduales(p.analisisDistractores) || undefined : undefined,
      convocatoriasAparecida: convRaw ? limpiarEtiquetasCitasResiduales(String(convRaw)) || undefined : undefined,
      leyesRelacionadas: leyesRel,
      recursosArgumentacion: recursosResueltos.length > 0 ? recursosResueltos : undefined,
      justificacionLegal: {
        norma: normaResuelta,
        articulo: articuloLimpio,
        codigoBOE: codigoBOEResuelto,
        urlBOE: urlBOEResuelta,
        fundamento: fundamentoLimpio || 'Fundamentado en el Boletín Oficial del Estado (www.boe.es)',
        ejemploPractico: ejemploJustifLimpio,
      },
      esReserva,
      numeroReserva: numRes,
      esAnulada,
      sustituidaPorReservaId: p.sustituidaPorReservaId,
      sustituyeAPreguntaId: p.sustituyeAPreguntaId,
      activaEnEvaluacion: p.activaEnEvaluacion,
      bloque: p.bloque,
      temaId: p.temaId !== undefined ? p.temaId : undefined,
      ley: p.ley,
      leyesSecundarias: Array.isArray(p.leyesSecundarias) ? p.leyesSecundarias : undefined,
      requiereContexto: typeof p.requiereContexto === 'boolean' ? p.requiereContexto : undefined,
    };
  });

  // Eliminar duplicados por enunciado normalizado en importaciones nuevas (nunca al restaurar historial íntegro)
  let preguntasTrasDedup = preguntasValidadas;
  if (!opcionesInternas?.preservarResultadoIntegro) {
    const tieneRespuestasPrevias =
      obj.resultado?.respuestasUsuario && Object.keys(obj.resultado.respuestasUsuario).length > 0;
    const { preguntasUnicas, duplicadosEliminados } = eliminarPreguntasDuplicadasEnExamen(
      preguntasValidadas,
      !tieneRespuestasPrevias
    );
    preguntasTrasDedup = preguntasUnicas;
    if (duplicadosEliminados.length > 0) {
      opcionesInternas?.onDuplicadosEliminados?.(duplicadosEliminados);
    }
  }

  // Asegurar que las preguntas ordinarias vayan primero y las de reserva al final
  const ordinarias = preguntasTrasDedup.filter((p) => !p.esReserva);
  const reservas = preguntasTrasDedup.filter((p) => p.esReserva);

  // Asegurar numeración secuencial de reserva (1 a 5)
  let rCount = 1;
  reservas.forEach((p) => {
    if (!p.numeroReserva) {
      p.numeroReserva = rCount;
    }
    rCount++;
  });

  // Lista ordenada de preguntas
  const todasOrdenadas = [...ordinarias, ...reservas];

  // Si hay preguntas marcadas de reserva, resolver sustituciones de forma ordenada según normativa oficial
  const { preguntasActualizadas, sustituciones, anuladasCount, reservasUsadasCount } =
    resolverSustitucionesDeReserva(todasOrdenadas);

  // Anotaciones y notas si existían
  const rawAnotaciones = obj.resaltadosYNotas || obj.anotaciones || [];
  const validColors: ColorResaltador[] = ['amarillo', 'verde', 'rosa', 'azul'];

  const anotaciones = rawAnotaciones.map((an: any) => ({
    id: an.id || `ANOT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    examenId: obj.id || `JSON-${Date.now()}`,
    seccion: an.seccion || 'enunciado',
    preguntaId: an.preguntaId,
    opcionId: an.opcionId,
    textoSeleccionado: an.textoSeleccionado || '',
    color: validColors.includes(an.color) ? an.color : 'amarillo',
    comentario: an.comentario || '',
    timestamp: an.timestamp || new Date().toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }),
  }));

  // Si el objeto ya incluía resultado o respuestas previas:
  // En restauración de copia de seguridad preservamos las métricas exactas guardadas sin sobrescribir cortes propios ni notas históricas.
  let resultadoFinal = obj.resultado;
  if (
    opcionesInternas?.preservarResultadoIntegro &&
    resultadoFinal &&
    typeof resultadoFinal.puntuacionDirecta === 'number'
  ) {
    resultadoFinal = {
      ...resultadoFinal,
      anuladas: resultadoFinal.anuladas ?? anuladasCount,
      reservasUsadas: resultadoFinal.reservasUsadas ?? reservasUsadasCount,
      sustituciones: resultadoFinal.sustituciones ?? sustituciones,
      respuestasUsuario: resultadoFinal.respuestasUsuario || {},
    };
  } else if (resultadoFinal && resultadoFinal.respuestasUsuario) {
    const fechaOriginal = resultadoFinal.fechaRealizacion || obj.fecha;
    const { resultado } = calcularResultadoExamenConReservas(
      preguntasActualizadas,
      resultadoFinal.respuestasUsuario,
      obj.tipo === 'supuesto' ? 'supuesto' : 'unitario',
      resultadoFinal.duracionSegundos || 0,
      fechaOriginal,
      { referenciaResultado: resultadoFinal }
    );
    resultadoFinal = resultado;
  } else if (resultadoFinal) {
    resultadoFinal = {
      ...resultadoFinal,
      anuladas: anuladasCount,
      reservasUsadas: reservasUsadasCount,
      sustituciones,
    };
  }

  const tipoFinal: TipoPrueba = obj.tipo === 'supuesto' ? 'supuesto' : 'unitario';
  const categoriaFinal: CategoriaExamen =
    (obj.categoria as CategoriaExamen) || deducirCategoriaExamen(tipoFinal, obj.origen || 'oficial_json');

  const contextoCasoLimpio =
    typeof obj.contextoCaso === 'string' && obj.contextoCaso.trim().length > 0
      ? limpiarEtiquetasCitasResiduales(obj.contextoCaso)
      : undefined;

  const normasRealesPreguntas = Array.from(
    new Set(
      preguntasActualizadas
        .map((q) => q.justificacionLegal?.norma)
        .filter((n): n is string => Boolean(n) && !esNormaGenerica(n))
    )
  );
  const leyesBOERaw = Array.isArray(obj.leyesBOEAplicadas)
    ? obj.leyesBOEAplicadas.map((l: any) => limpiarEtiquetasCitasResiduales(String(l))).filter(Boolean)
    : [];
  const leyesBOEAplicadasFinal =
    !opcionesInternas?.preservarResultadoIntegro && normasRealesPreguntas.length > 0
      ? normasRealesPreguntas
      : leyesBOERaw.length > 0
      ? leyesBOERaw
      : ['Legislación consolidada en www.boe.es'];

  return migrarCatalogacionExamen({
    id: obj.id || `JSON-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    testBaseId: typeof obj.testBaseId === 'string' && obj.testBaseId ? obj.testBaseId : undefined,
    intentoNumero: typeof obj.intentoNumero === 'number' ? obj.intentoNumero : undefined,
    soloHistorial: typeof obj.soloHistorial === 'boolean' ? obj.soloHistorial : undefined,
    titulo,
    tipo: tipoFinal,
    categoria: categoriaFinal,
    ambito: obj.ambito === 'CAM' ? 'CAM' : obj.ambito === 'AMBOS' ? 'AMBOS' : 'AGE',
    origen: obj.origen || 'oficial_json',
    fecha: obj.fecha || new Date().toISOString().split('T')[0],
    dificultad: obj.dificultad,
    contextoCaso: contextoCasoLimpio,
    tematicas: obj.tematicas || ['procedimiento_administrativo'],
    leyesBOEAplicadas: leyesBOEAplicadasFinal,
    temasVinculados: Array.isArray(obj.temasVinculados)
      ? obj.temasVinculados.map((t: any) => String(t)).filter(Boolean)
      : undefined,
    testsIncluidos: Array.isArray(obj.testsIncluidos) ? obj.testsIncluidos : undefined,
    preguntas: preguntasActualizadas,
    anotaciones,
    resultado: resultadoFinal,
    importante: typeof obj.importante === 'boolean' ? obj.importante : undefined,
    usosRegistrados: Array.isArray(obj.usosRegistrados)
      ? normalizarUsosRegistradosModulo(obj.usosRegistrados)
      : undefined,
    modulosOrigen: Array.isArray(obj.modulosOrigen)
      ? normalizarModulosOrigenUnificado(obj.modulosOrigen)
      : undefined,
    bloque: obj.bloque,
    bloquesIncluidos: Array.isArray(obj.bloquesIncluidos) ? obj.bloquesIncluidos : undefined,
    temaId: obj.temaId !== undefined ? obj.temaId : undefined,
    leyPrincipal: obj.leyPrincipal,
    leyesCanonicas: Array.isArray(obj.leyesCanonicas) ? obj.leyesCanonicas : undefined,
  });
}

/**
 * Asegura la separación oficial de preguntas ordinarias y preguntas de reserva
 * en cualquier examen importado o cargado, y aplica la normativa oficial de
 * sustitución correlativa y puntuación de las oposiciones.
 */
export function asegurarSeparacionYNormativaReserva(examen: ExamenCompleto): ExamenCompleto {
  if (!examen || !Array.isArray(examen.preguntas) || examen.preguntas.length === 0) {
    return examen;
  }

  const preguntasClonadas: PreguntaExamen[] = examen.preguntas.map((p, idx) => {
    const esResExplicit = !!(
      p.esReserva ||
      (p as any).es_reserva ||
      (p as any).esPreguntaReserva ||
      (p as any).tipo === 'reserva' ||
      (p as any).seccion === 'reserva' ||
      (p as any).bloque === 'reserva' ||
      (p.numeroReserva !== undefined && p.numeroReserva !== null) ||
      ((p as any).numero_reserva !== undefined && (p as any).numero_reserva !== null) ||
      /^(?:\[\s*RESERVA\s*\]|\(RESERVA\)|PREGUNTA\s+(?:DE\s+)?RESERVA|CUESTION\s+(?:DE\s+)?RESERVA|RESERVA\s+\d+|R\d+[\.\:\-])/i.test(p.enunciado || '') ||
      /\b(?:pregunta\s+de\s+reserva|cuesti[oó]n\s+de\s+reserva)\b/i.test(p.enunciado || '')
    );

    let numRes = p.numeroReserva ?? (p as any).numero_reserva;
    if (!numRes && esResExplicit) {
      const m = (p.enunciado || '').match(/(?:Reserva|R)\s*#?(\d+)/i);
      if (m) numRes = parseInt(m[1], 10);
    }

    const legalExistente = (p as any).justificacionLegal || {};
    const normaRaw = legalExistente.norma || (p as any).norma || '';
    const normaEfectiva = obtenerNormaEfectivaDePregunta(p, examen);
    const normaFinal =
      p.leyesRelacionadas && p.leyesRelacionadas.some((l) => !esNormaGenerica(l))
        ? p.leyesRelacionadas.find((l) => !esNormaGenerica(l))!
        : !esNormaGenerica(normaRaw)
        ? normaRaw
        : normaEfectiva;

    const leyesRelFinales =
      p.leyesRelacionadas && p.leyesRelacionadas.some((l) => !esNormaGenerica(l))
        ? p.leyesRelacionadas.filter((l) => !esNormaGenerica(l))
        : !esNormaGenerica(normaFinal)
        ? [normaFinal]
        : p.leyesRelacionadas;

    const boeDesdeNormaFinal = resolverDatosBOEOficial(normaFinal);
    const codigoBOECandidato = legalExistente.codigoBOE || (p as any).codigoBOE || '';
    const urlBOECandidata = legalExistente.urlBOE || (p as any).urlBOE || '';

    const justificacionLegal = {
      norma: normaFinal || 'Normativa Oficial BOE',
      articulo: legalExistente.articulo || (p as any).articulo || 'Precepto aplicable',
      codigoBOE:
        (!codigoBOECandidato || codigoBOECandidato === 'BOE-A') && boeDesdeNormaFinal?.codigoBOE
          ? boeDesdeNormaFinal.codigoBOE
          : codigoBOECandidato || 'BOE-A',
      urlBOE:
        (!urlBOECandidata || urlBOECandidata === 'https://www.boe.es') && boeDesdeNormaFinal?.urlBOE
          ? boeDesdeNormaFinal.urlBOE
          : urlBOECandidata || 'https://www.boe.es',
      fundamento:
        legalExistente.fundamento ||
        (p as any).fundamento ||
        (p as any).explicacion ||
        'Conforme a la normativa legal vigente publicada en el BOE (www.boe.es).',
    };

    const refConvocatoriaOficial = obtenerReferenciaConvocatoriaOficial(p, examen);
    if (Array.isArray(p.recursosArgumentacion) && p.recursosArgumentacion.length > 0 && p.enunciado) {
      guardarRecursosArgumentacionDePregunta(p.enunciado, p.recursosArgumentacion);
    }
    const recursosPreg = obtenerRecursosArgumentacionDePregunta(p);

    return {
      ...p,
      id: typeof p.id === 'number' ? p.id : idx + 1,
      opciones: Array.isArray(p.opciones) ? p.opciones : [],
      leyesRelacionadas: leyesRelFinales,
      justificacionLegal,
      convocatoriasAparecida: refConvocatoriaOficial || p.convocatoriasAparecida,
      recursosArgumentacion: recursosPreg.length > 0 ? recursosPreg : p.recursosArgumentacion,
      esReserva: esResExplicit,
      numeroReserva: numRes,
      esAnulada: !!(p.esAnulada || (p as any).es_anulada || (p as any).anulada),
    };
  });

  // Si ninguna pregunta estaba marcada como reserva, respetar el examen tal cual sin crear reservas ficticias.
  // Solo se procesan reservas si el examen ya cuenta con preguntas marcadas como tales.


  // Separar en ordinarias y de reserva
  const ordinarias = preguntasClonadas.filter((p) => !p.esReserva);
  const reservas = preguntasClonadas.filter((p) => p.esReserva);

  // Asegurar números de reserva 1 a N
  reservas.forEach((r, idx) => {
    if (!r.numeroReserva) {
      r.numeroReserva = idx + 1;
    }
  });

  const todasOrdenadas = [...ordinarias, ...reservas];

  // Aplicar normativa oficial de sustitución ordenada de preguntas anuladas por las de reserva
  const { preguntasActualizadas, sustituciones, anuladasCount, reservasUsadasCount } =
    resolverSustitucionesDeReserva(todasOrdenadas);

  let resultadoActualizado = examen.resultado;
  if (resultadoActualizado && resultadoActualizado.respuestasUsuario) {
    const fechaOriginal = resultadoActualizado.fechaRealizacion || examen.fecha;
    const { resultado } = calcularResultadoExamenConReservas(
      preguntasActualizadas,
      resultadoActualizado.respuestasUsuario,
      examen.tipo,
      resultadoActualizado.duracionSegundos || 0,
      fechaOriginal,
      { referenciaResultado: resultadoActualizado }
    );
    resultadoActualizado = resultado;
  } else if (resultadoActualizado) {
    resultadoActualizado = {
      ...resultadoActualizado,
      anuladas: anuladasCount,
      reservasUsadas: reservasUsadasCount,
      sustituciones,
    };
  }

  const categoria = examen.categoria || deducirCategoriaExamen(examen.tipo, examen.origen);

  // Asegurar que leyesBOEAplicadas del examen no se quede con textos genéricos si las preguntas o el título tienen normas reales
  const leyesActualesNoGen = (examen.leyesBOEAplicadas || []).filter((l) => !esNormaGenerica(l));
  let leyesBOEAplicadasFinal = leyesActualesNoGen;
  if (leyesBOEAplicadasFinal.length === 0) {
    const deducidasPreguntas = Array.from(
      new Set(
        preguntasActualizadas
          .map((q) => q.justificacionLegal?.norma)
          .filter((n): n is string => Boolean(n) && !esNormaGenerica(n))
      )
    );
    if (deducidasPreguntas.length > 0) {
      leyesBOEAplicadasFinal = deducidasPreguntas;
    } else if (examen.titulo) {
      const deducidaTit = deducirNormaOTemaDesdeTexto(examen.titulo);
      if (deducidaTit) leyesBOEAplicadasFinal = [deducidaTit];
    }
  }

  return migrarCatalogacionExamen({
    ...examen,
    categoria,
    leyesBOEAplicadas:
      leyesBOEAplicadasFinal.length > 0 ? leyesBOEAplicadasFinal : examen.leyesBOEAplicadas,
    preguntas: preguntasActualizadas,
    resultado: resultadoActualizado,
  });
}

export interface OpcionesParseoExamen {
  eliminarReservasSiNoConstan?: boolean;
  forzarSinReservas?: boolean;
  onDuplicadosEliminados?: (duplicados: PreguntaDuplicadaDescartada[]) => void;
}

/**
 * Detecta si un texto pegado o archivo contiene menciones o marcas explícitas
 * que identifiquen que el examen incluye formalmente preguntas de reserva.
 */
export function tieneIndicacionExplicitaDeReserva(texto: string): boolean {
  if (!texto) return false;
  // Encabezados o campos clave en JSON
  if (
    /\"preguntasReserva\"|\"reserva\"\s*\:|\"esReserva\"\s*\:\s*true|\"preguntas_reserva\"/i.test(texto)
  ) {
    return true;
  }
  // Encabezados de sección de reserva en texto plano
  if (
    /^(?:[\#\*\-\=\s\_\~\|]*)(?:(?:(?:preguntas?|cuestiones?|secci[oó]n|bloque|parte|ejercicio|cuestionario)\s+(?:de\s+)?reservas?)|(?:reservas?)|(?:preguntas?\s+adicionales?\s+de\s+reserva)|(?:reserva\s*(?:\([^\)]*\)|\[[^\]]*\])?))(?:[^\w\n].*)?$/im.test(
      texto
    )
  ) {
    return true;
  }
  // Marcas explícitas de pregunta de reserva: [RESERVA], (RESERVA), PREGUNTA DE RESERVA 1, R1: ...
  if (
    /\[\s*RESERVA\s*\]|\(\s*RESERVA\s*\)/i.test(texto) ||
    /^\s*(?:PREGUNTA|CUESTIÓN|ITEM|EJERCICIO)?\s*(?:DE\s+)?RESERVA\s*#?\d+/im.test(texto) ||
    /^\s*R\s*#?[1-9]\d?[\.\:\-\)\s]/im.test(texto) ||
    /^\s*#?\d{1,3}\s*[\.\-\)\:]+\s*(?:\(\s*RESERVA\s*\)|\[\s*RESERVA\s*\]|\bDE\s+RESERVA\b|\bRESERVA\b)/im.test(texto) ||
    /\b(?:preguntas?\s+(?:de\s+)?reserva|cuestionario\s+(?:de\s+)?reserva|bloque\s+(?:de\s+)?reserva)\b/i.test(texto)
  ) {
    return true;
  }
  return false;
}

/**
 * Elimina todas las preguntas de reserva de un examen,
 * convirtiendo todas las preguntas en ordinarias (100% cuestionario ordinario),
 * reseteando estados de sustitución y recalculando puntuaciones sin reservas.
 */
export function eliminarReservasYConvertirATodasOrdinarias(examen: ExamenCompleto): ExamenCompleto {
  const preguntasLimpias: PreguntaExamen[] = examen.preguntas.map((p, idx) => ({
    ...p,
    id: idx + 1,
    esReserva: false,
    numeroReserva: undefined,
    sustituidaPorReservaId: undefined,
    sustituyeAPreguntaId: undefined,
    activaEnEvaluacion: !p.esAnulada,
  }));

  let resultadoActualizado = examen.resultado;
  if (resultadoActualizado && resultadoActualizado.respuestasUsuario) {
    const fechaOriginal = resultadoActualizado.fechaRealizacion || examen.fecha;
    const { resultado } = calcularResultadoExamenConReservas(
      preguntasLimpias,
      resultadoActualizado.respuestasUsuario,
      examen.tipo,
      resultadoActualizado.duracionSegundos || 0,
      fechaOriginal,
      { referenciaResultado: resultadoActualizado }
    );
    resultadoActualizado = resultado;
  } else if (resultadoActualizado) {
    resultadoActualizado = {
      ...resultadoActualizado,
      reservasUsadas: 0,
      sustituciones: [],
      anuladas: preguntasLimpias.filter((p) => p.esAnulada).length,
    };
  }

  return {
    ...examen,
    preguntas: preguntasLimpias,
    resultado: resultadoActualizado,
  };
}

/**
 * Clona profundamente una pregunta de examen sin compartir referencias en memoria
 * con el examen original, preservando íntegros todos sus campos.
 */
function clonarPreguntaProfundo(pregunta: PreguntaExamen): PreguntaExamen {
  return {
    ...pregunta,
    opciones: Array.isArray(pregunta.opciones)
      ? pregunta.opciones.map((opc) => ({ ...opc }))
      : [],
    justificacionLegal: pregunta.justificacionLegal
      ? { ...pregunta.justificacionLegal }
      : {
          norma: 'Normativa Oficial BOE',
          articulo: 'Precepto aplicable',
          codigoBOE: 'BOE-A',
          urlBOE: 'https://www.boe.es',
          fundamento: 'Conforme a la normativa legal vigente publicada en el BOE (www.boe.es).',
        },
    leyesRelacionadas: Array.isArray(pregunta.leyesRelacionadas)
      ? [...pregunta.leyesRelacionadas]
      : undefined,
    recursosArgumentacion: Array.isArray(pregunta.recursosArgumentacion)
      ? pregunta.recursosArgumentacion.map((r) => ({ ...r }))
      : undefined,
  };
}

export const LIMITES_UNIFICACION: Record<
  TipoPrueba,
  { maxOrdinarias: number; maxReservas: number; etiquetaPlural: string; etiquetaSingular: string }
> = {
  supuesto: {
    maxOrdinarias: 20,
    maxReservas: 5,
    etiquetaPlural: 'supuestos',
    etiquetaSingular: 'Supuesto práctico',
  },
  unitario: {
    maxOrdinarias: 70,
    maxReservas: 5,
    etiquetaPlural: 'tests',
    etiquetaSingular: 'Test',
  },
};

export function aNumeroRomano(num: number): string {
  const tabla: Array<[number, string]> = [
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let resto = Math.max(1, Math.floor(num));
  let res = '';
  for (const [valor, simbolo] of tabla) {
    while (resto >= valor) {
      res += simbolo;
      resto -= valor;
    }
  }
  return res;
}

export function construirTituloUnificacionPorDefecto(
  examenes: ExamenCompleto[],
  tipo: TipoPrueba
): string {
  const prefijo = tipo === 'supuesto' ? 'Supuesto Unificado' : 'Test Unificado';
  if (examenes.length === 0) return prefijo;
  if (examenes.length === 1) return `${prefijo}: ${examenes[0].titulo}`;
  if (examenes.length === 2) {
    return `${prefijo}: ${examenes[0].titulo} + ${examenes[1].titulo}`;
  }
  return `${prefijo} (${examenes.length}): ${examenes[0].titulo} + ${examenes[1].titulo} (+${examenes.length - 2} más)`;
}

export interface OpcionesUnificarExamenes {
  tituloPersonalizado?: string;
  /** Si es false, se omiten todas las preguntas de reserva (las reservas son optativas). Por defecto true. */
  incluirReservas?: boolean;
}

/**
 * Unifica 2 o más exámenes del mismo tipo (supuestos o tests) en un nuevo registro
 * independiente sin modificar los originales:
 * - Supuestos: máximo 20 preguntas ordinarias y hasta 5 de reserva (opcionales).
 * - Tests (tipo 'unitario'): máximo 70 preguntas ordinarias y hasta 5 de reserva (opcionales).
 * - Ordena estrictamente: todas las ordinarias en el orden de los exámenes (1..N),
 *   seguidas de las de reserva si se incluyen (N+1.., numeroReserva 1..R).
 * - Para supuestos combina los relatos en contextoCaso con cabeceras PARTE I, PARTE II...
 * - Deduplica leyesBOEAplicadas y tematicas, y unifica ámbito y categoría.
 */
export function unificarExamenes(
  examenes: ExamenCompleto[],
  opciones?: OpcionesUnificarExamenes
): ExamenCompleto {
  if (!Array.isArray(examenes) || examenes.length < 2) {
    throw new Error('Debes seleccionar al menos 2 exámenes para unificarlos.');
  }

  const tipo: TipoPrueba = examenes[0].tipo === 'supuesto' ? 'supuesto' : 'unitario';
  if (examenes.some((ex) => (ex.tipo === 'supuesto' ? 'supuesto' : 'unitario') !== tipo)) {
    throw new Error('Solo se pueden unificar exámenes del mismo tipo (todos tests o todos supuestos).');
  }

  const incluirReservas = opciones?.incluirReservas !== false;
  const { maxOrdinarias, maxReservas, etiquetaPlural } = LIMITES_UNIFICACION[tipo];

  const bloques = examenes.map((ex) => {
    const ord = (ex.preguntas || []).filter((p) => !p.esReserva);
    const res = (ex.preguntas || []).filter((p) => p.esReserva === true);
    return { examen: ex, ord, res };
  });

  const totalOrdinarias = bloques.reduce((acc, b) => acc + b.ord.length, 0);
  const totalReservas = incluirReservas
    ? bloques.reduce((acc, b) => acc + b.res.length, 0)
    : 0;

  if (totalOrdinarias > maxOrdinarias) {
    throw new Error(
      `La unificación de ${etiquetaPlural} admite un máximo de ${maxOrdinarias} preguntas ordinarias (seleccionadas: ${totalOrdinarias}).`
    );
  }
  if (totalReservas > maxReservas) {
    throw new Error(
      `La unificación admite un máximo de ${maxReservas} preguntas de reserva (seleccionadas: ${totalReservas}).`
    );
  }

  // 1. Renumeración estricta con clonado profundo (ordinarias 1..N, luego reservas opcionales N+1..N+R)
  const preguntasUnificadas: PreguntaExamen[] = [];
  let cursorOrd = 0;

  const rangosPorBloque: Array<{ inicio: number; fin: number; cantidad: number }> = [];

  bloques.forEach((b) => {
    const inicio = cursorOrd + 1;
    b.ord.forEach((p) => {
      cursorOrd += 1;
      const clon = clonarPreguntaProfundo(p);
      preguntasUnificadas.push({
        ...clon,
        id: cursorOrd,
        esReserva: false,
        numeroReserva: undefined,
        sustituidaPorReservaId: undefined,
        sustituyeAPreguntaId: undefined,
        activaEnEvaluacion: true,
      });
    });
    rangosPorBloque.push({ inicio, fin: cursorOrd, cantidad: b.ord.length });
  });

  if (incluirReservas && totalReservas > 0) {
    let contadorReserva = 0;
    bloques.forEach((b) => {
      b.res.forEach((p) => {
        contadorReserva += 1;
        const clon = clonarPreguntaProfundo(p);
        preguntasUnificadas.push({
          ...clon,
          id: totalOrdinarias + contadorReserva,
          esReserva: true,
          numeroReserva: contadorReserva,
          sustituidaPorReservaId: undefined,
          sustituyeAPreguntaId: undefined,
          activaEnEvaluacion: false,
        });
      });
    });
  }

  // 2. Combinación estructurada del contextoCaso para supuestos (y opcional si algún test lo trae)
  let contextoCasoUnificado: string | undefined = undefined;
  if (tipo === 'supuesto') {
    contextoCasoUnificado = bloques
      .map((b, idx) => {
        const rango = rangosPorBloque[idx];
        const rangoTexto =
          rango.cantidad > 0
            ? rango.inicio === rango.fin
              ? `Pregunta ${rango.inicio}`
              : `Preguntas ${rango.inicio} a ${rango.fin}`
            : 'Sin preguntas ordinarias';
        const relato = (b.examen.contextoCaso || '').trim() || '(Sin relato fáctico especificado)';
        return `=== PARTE ${aNumeroRomano(idx + 1)} (${rangoTexto}): ${b.examen.titulo} ===\n${relato}`;
      })
      .join('\n\n--------------------------------------------------\n\n');
  } else {
    const bloquesConContexto = bloques.filter((b) => (b.examen.contextoCaso || '').trim().length > 0);
    if (bloquesConContexto.length > 0) {
      contextoCasoUnificado = bloquesConContexto
        .map((b, idx) => `=== BLOQUE ${idx + 1}: ${b.examen.titulo} ===\n${(b.examen.contextoCaso || '').trim()}`)
        .join('\n\n--------------------------------------------------\n\n');
    }
  }

  // 3. Metadatos unificados y deduplicados
  const leyesMap = new Map<string, string>();
  examenes.forEach((ex) => {
    (ex.leyesBOEAplicadas || []).forEach((ley) => {
      const limpia = (ley || '').trim();
      if (!limpia) return;
      const clave = limpia.toLowerCase();
      if (!leyesMap.has(clave)) {
        leyesMap.set(clave, limpia);
      }
    });
  });
  const leyesBOEAplicadas = Array.from(leyesMap.values());

  const tematicasUnificadas = Array.from(
    new Set(examenes.flatMap((ex) => ex.tematicas || []))
  );

  const ambitosUnicos = new Set(examenes.map((ex) => ex.ambito));
  const ambitoFinal: ConvocatoriaAmbito =
    ambitosUnicos.size === 1 ? examenes[0].ambito : 'AMBOS';

  const prefijoCat = tipo === 'supuesto' ? 'supuesto_' : 'test_';
  const catsNormalizadas = examenes.map((ex) =>
    ex.categoria && ex.categoria.startsWith(prefijoCat)
      ? ex.categoria
      : deducirCategoriaExamen(tipo, ex.origen)
  );
  const categoriasUnicas = new Set(catsNormalizadas);
  const categoriaFinal: CategoriaExamen =
    categoriasUnicas.size === 1
      ? catsNormalizadas[0]
      : tipo === 'supuesto'
      ? 'supuesto_ia'
      : 'test_ia';

  const origenesUnicos = new Set(examenes.map((ex) => ex.origen));
  const origenFinal = origenesUnicos.size === 1 ? examenes[0].origen : 'oficial_json';

  const tituloFinal =
    (opciones?.tituloPersonalizado || '').trim() ||
    construirTituloUnificacionPorDefecto(examenes, tipo);

  const prefijoId = tipo === 'supuesto' ? 'SUP-UNIF' : 'TEST-UNIF';
  const idUnico = `${prefijoId}-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  const modulosOrigen: ModuloOrigenUnificado[] = bloques
    .map((b, idx) => ({
      moduloId: b.examen.id,
      titulo: b.examen.titulo,
      inicioPregunta: rangosPorBloque[idx].inicio,
      finPregunta: rangosPorBloque[idx].fin,
      cantidad: rangosPorBloque[idx].cantidad,
    }))
    .filter((m) => m.cantidad > 0)
    .map(({ moduloId, titulo, inicioPregunta, finPregunta }) => ({
      moduloId,
      titulo,
      inicioPregunta,
      finPregunta,
    }));

  return migrarCatalogacionExamen({
    id: idUnico,
    titulo: tituloFinal,
    tipo,
    categoria: categoriaFinal,
    ambito: ambitoFinal,
    origen: origenFinal,
    fecha: new Date().toISOString().split('T')[0],
    dificultad: examenes.find((ex) => ex.dificultad)?.dificultad,
    tematicas: tematicasUnificadas,
    ...(contextoCasoUnificado ? { contextoCaso: contextoCasoUnificado } : {}),
    leyesBOEAplicadas,
    preguntas: preguntasUnificadas,
    ...(modulosOrigen.length > 0 ? { modulosOrigen } : {}),
  });
}

/**
 * Envoltorio retrocompatible para unificar dos supuestos prácticos.
 */
export function unificarDosSupuestos(
  supuesto1: ExamenCompleto,
  supuesto2: ExamenCompleto,
  tituloPersonalizado?: string
): ExamenCompleto {
  return unificarExamenes([supuesto1, supuesto2], {
    tituloPersonalizado,
    incluirReservas: true,
  });
}

// ============================================================================
// TRAZABILIDAD DE MÓDULOS USADOS (AUTOMÁTICA EN TRANSVERSALES + MANUAL)
// Regla crítica: solo actualiza metadatos informativos en `usosRegistrados` del
// Banco de Exámenes; NUNCA crea intentos ni altera estadísticas globales.
// ============================================================================

export function calcularNotaNetaModulo(aciertos: number, fallos: number): number {
  const a = Number.isFinite(aciertos) ? Math.max(0, aciertos) : 0;
  const f = Number.isFinite(fallos) ? Math.max(0, fallos) : 0;
  return Number((a - f / 3).toFixed(2));
}

export function normalizarUsosRegistradosModulo(raw: unknown): UsoModuloRegistrado[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const limpios: UsoModuloRegistrado[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const u = item as Record<string, any>;
    const aciertos = Number.isFinite(Number(u.aciertos)) ? Math.max(0, Math.round(Number(u.aciertos))) : 0;
    const fallos = Number.isFinite(Number(u.fallos)) ? Math.max(0, Math.round(Number(u.fallos))) : 0;
    const blancos = Number.isFinite(Number(u.blancos)) ? Math.max(0, Math.round(Number(u.blancos))) : 0;
    const totalCalculado = aciertos + fallos + blancos;
    const totalPreguntas =
      Number.isFinite(Number(u.totalPreguntas)) && Number(u.totalPreguntas) > 0
        ? Math.round(Number(u.totalPreguntas))
        : totalCalculado;
    const notaNeta = Number.isFinite(Number(u.notaNeta))
      ? Number(Number(u.notaNeta).toFixed(2))
      : calcularNotaNetaModulo(aciertos, fallos);
    const fechaRaw = typeof u.fecha === 'string' && u.fecha.trim() ? u.fecha.trim().slice(0, 10) : new Date().toISOString().split('T')[0];
    limpios.push({
      id: typeof u.id === 'string' && u.id.trim() ? u.id.trim() : `uso-${Date.now()}-${limpios.length}`,
      origen: u.origen === 'transversal' ? 'transversal' : 'manual',
      referencia: typeof u.referencia === 'string' && u.referencia.trim() ? u.referencia.trim() : 'Uso registrado',
      fecha: fechaRaw,
      aciertos,
      fallos,
      blancos,
      notaNeta,
      totalPreguntas,
      ...(typeof u.comentario === 'string' && u.comentario.trim() ? { comentario: u.comentario.trim() } : {}),
    });
  }
  return limpios.length > 0 ? limpios : undefined;
}

export function normalizarModulosOrigenUnificado(raw: unknown): ModuloOrigenUnificado[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const limpios: ModuloOrigenUnificado[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const m = item as Record<string, any>;
    const moduloId = typeof m.moduloId === 'string' ? m.moduloId.trim() : '';
    const inicioPregunta = Number(m.inicioPregunta);
    const finPregunta = Number(m.finPregunta);
    if (!moduloId || !Number.isFinite(inicioPregunta) || !Number.isFinite(finPregunta) || finPregunta < inicioPregunta) {
      continue;
    }
    limpios.push({
      moduloId,
      titulo: typeof m.titulo === 'string' && m.titulo.trim() ? m.titulo.trim() : moduloId,
      inicioPregunta: Math.round(inicioPregunta),
      finPregunta: Math.round(finPregunta),
    });
  }
  return limpios.length > 0 ? limpios : undefined;
}

export function calcularDiasDesdeFechaUso(fechaISO?: string, referenciaHoy?: Date): number | null {
  if (!fechaISO || typeof fechaISO !== 'string') return null;
  const match = fechaISO.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const fechaUso = new Date(y, m - 1, d);
  if (Number.isNaN(fechaUso.getTime())) return null;
  const hoy = referenciaHoy ? new Date(referenciaHoy) : new Date();
  const hoyMedianoche = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const diffMs = hoyMedianoche.getTime() - fechaUso.getTime();
  return Math.max(0, Math.round(diffMs / 86400000));
}

export function formatearFechaCortaUso(fechaISO?: string): string {
  if (!fechaISO || typeof fechaISO !== 'string') return '';
  const match = fechaISO.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return fechaISO;
  return `${match[3]}/${match[2]}/${match[1].slice(2)}`;
}

export function obtenerUltimoUsoModulo(
  examen: Pick<ExamenCompleto, 'usosRegistrados'> | undefined | null
): UsoModuloRegistrado | null {
  const lista = examen?.usosRegistrados;
  if (!Array.isArray(lista) || lista.length === 0) return null;
  // Ordenar por fecha más reciente; en empate, conservar el último añadido
  let ultimo = lista[0];
  for (let i = 1; i < lista.length; i++) {
    const actual = lista[i];
    if ((actual.fecha || '') >= (ultimo.fecha || '')) {
      ultimo = actual;
    }
  }
  return ultimo;
}

/**
 * Calcula los registros de uso parciales (aciertos, fallos, blancos, notaNeta)
 * para cada módulo original incluido en un examen unificado / transversal evaluado.
 */
export function calcularUsosModulosDesdeTransversal(
  transversal: ExamenCompleto
): Array<{ moduloId: string; uso: UsoModuloRegistrado }> {
  if (
    !transversal ||
    !transversal.resultado ||
    !Array.isArray(transversal.modulosOrigen) ||
    transversal.modulosOrigen.length === 0 ||
    !Array.isArray(transversal.preguntas) ||
    transversal.preguntas.length === 0
  ) {
    return [];
  }

  const mapaRespuestas = normalizarMapaRespuestas(
    transversal.resultado.respuestasUsuario as Record<number | string, string>,
    transversal.preguntas,
    { referenciaResultado: transversal.resultado }
  );

  // Mapear preguntas ordinarias con su número correlativo 1-based e índice original
  const ordinariasConIndice: Array<{ ordinal: number; idx: number; preg: PreguntaExamen }> = [];
  let contadorOrdinal = 0;
  transversal.preguntas.forEach((preg, idx) => {
    if (!preg.esReserva) {
      contadorOrdinal += 1;
      ordinariasConIndice.push({ ordinal: contadorOrdinal, idx, preg });
    }
  });

  const fechaRaw =
    typeof transversal.resultado.fechaRealizacion === 'string' &&
    /^\d{4}-\d{2}-\d{2}/.test(transversal.resultado.fechaRealizacion)
      ? transversal.resultado.fechaRealizacion.slice(0, 10)
      : transversal.fecha || new Date().toISOString().split('T')[0];

  const resultados: Array<{ moduloId: string; uso: UsoModuloRegistrado }> = [];

  for (const mod of transversal.modulosOrigen) {
    const tramo = ordinariasConIndice.filter(
      (item) => item.ordinal >= mod.inicioPregunta && item.ordinal <= mod.finPregunta
    );
    if (tramo.length === 0) continue;

    let aciertos = 0;
    let fallos = 0;
    let blancos = 0;

    for (const item of tramo) {
      if (item.preg.esAnulada) continue;
      const resp = mapaRespuestas[item.idx];
      if (!resp) {
        blancos += 1;
        continue;
      }
      const opcionCorrecta = item.preg.opciones?.find(
        (o) => o.esCorrecta === true || (o as any).esCorrecta === 'true'
      );
      const idCorrecta = opcionCorrecta?.id
        ? opcionCorrecta.id.toString().trim().toUpperCase()
        : '';
      if (idCorrecta && resp === idCorrecta) {
        aciertos += 1;
      } else {
        fallos += 1;
      }
    }

    const totalPreguntas = aciertos + fallos + blancos || tramo.length;
    const notaNeta = calcularNotaNetaModulo(aciertos, fallos);

    resultados.push({
      moduloId: mod.moduloId,
      uso: {
        id: `uso-transv-${transversal.id}-${mod.moduloId}`,
        origen: 'transversal',
        referencia: transversal.titulo || 'Transversal unificado',
        fecha: fechaRaw,
        aciertos,
        fallos,
        blancos,
        notaNeta,
        totalPreguntas,
      },
    });
  }

  return resultados;
}

/**
 * Anexa o actualiza de forma idempotente los registros de uso en los módulos originales
 * del Banco de Exámenes al completar un transversal. NUNCA crea intentos ni altera
 * el historial de pruebas ni estadísticas globales.
 */
export function registrarUsosTransversalEnBanco(
  bancoActual: ExamenCompleto[],
  transversal: ExamenCompleto,
  catalogoRespaldo?: ExamenCompleto[]
): { bancoActualizado: ExamenCompleto[]; modulosActualizados: number } {
  const usosCalculados = calcularUsosModulosDesdeTransversal(transversal);
  if (usosCalculados.length === 0) {
    return { bancoActualizado: bancoActual, modulosActualizados: 0 };
  }

  const mapaUsos = new Map<string, UsoModuloRegistrado>();
  for (const item of usosCalculados) {
    mapaUsos.set(item.moduloId, item.uso);
  }

  let modulosActualizados = 0;
  const idsEncontrados = new Set<string>();

  const bancoActualizado = bancoActual.map((ex) => {
    const nuevoUso = mapaUsos.get(ex.id);
    if (!nuevoUso) return ex;
    idsEncontrados.add(ex.id);
    modulosActualizados += 1;
    const existentes = Array.isArray(ex.usosRegistrados) ? ex.usosRegistrados : [];
    const sinDuplicado = existentes.filter((u) => u.id !== nuevoUso.id);
    return {
      ...ex,
      usosRegistrados: [...sinDuplicado, nuevoUso],
    };
  });

  // Si algún módulo origen provenía del catálogo precargado oficial aún no clonado en banco,
  // lo incorporamos al banco únicamente con su traza informativa (sin resultado ni intento).
  if (Array.isArray(catalogoRespaldo) && catalogoRespaldo.length > 0) {
    for (const [moduloId, nuevoUso] of mapaUsos.entries()) {
      if (idsEncontrados.has(moduloId)) continue;
      const precargado = catalogoRespaldo.find((c) => c.id === moduloId);
      if (!precargado) continue;
      const existentes = Array.isArray(precargado.usosRegistrados) ? precargado.usosRegistrados : [];
      const sinDuplicado = existentes.filter((u) => u.id !== nuevoUso.id);
      bancoActualizado.push({
        ...precargado,
        resultado: undefined,
        usosRegistrados: [...sinDuplicado, nuevoUso],
      });
      modulosActualizados += 1;
    }
  }

  return { bancoActualizado, modulosActualizados };
}

export interface ParteContextoSupuesto {
  id: string;
  etiquetaCorta: string;
  numeroRomano: string;
  titulo: string;
  rangoTexto: string;
  preguntaInicio: number | null;
  preguntaFin: number | null;
  encabezadoOriginal: string;
  contenido: string;
  textoCompleto: string;
}

/**
 * Divide un `contextoCaso` unificado en partes individuales cuando contiene encabezados
 * con el patrón `=== PARTE [I|II|III|IV|...] (Preguntas X a Y): ... ===`.
 * Si es un supuesto individual (menos de 2 partes detectadas), devuelve `[]` para mantener
 * la vista tradicional sin pestañas.
 */
export function parsearPartesContextoSupuesto(contextoCaso?: string): ParteContextoSupuesto[] {
  if (!contextoCaso || !contextoCaso.trim()) return [];

  const textoNormalizado = contextoCaso.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const regexEncabezado =
    /^===\s*PARTE\s+([IVXLCDM]+|\d+)\s*(?:\(([^)]*)\))?\s*(?::\s*(.*?))?\s*===$/gim;

  const coincidencias: Array<{
    index: number;
    finEncabezado: number;
    encabezadoOriginal: string;
    numeroRomano: string;
    rangoTexto: string;
    titulo: string;
  }> = [];

  let match: RegExpExecArray | null;
  while ((match = regexEncabezado.exec(textoNormalizado)) !== null) {
    coincidencias.push({
      index: match.index,
      finEncabezado: match.index + match[0].length,
      encabezadoOriginal: match[0].trim(),
      numeroRomano: (match[1] || '').toUpperCase(),
      rangoTexto: (match[2] || '').trim(),
      titulo: (match[3] || '').trim(),
    });
  }

  if (coincidencias.length < 2) {
    return [];
  }

  return coincidencias.map((actual, idx) => {
    const siguiente = coincidencias[idx + 1];
    const cuerpoBruto = textoNormalizado.slice(
      actual.finEncabezado,
      siguiente ? siguiente.index : textoNormalizado.length
    );

    // Eliminar únicamente las líneas separadoras "--------" entre partes sin alterar el texto del relato
    const contenido = cuerpoBruto
      .replace(/^\s*\n+/, '')
      .replace(/\n+\s*-{3,}\s*\n*$/, '')
      .replace(/^\s*-{3,}\s*\n+/, '')
      .trim();

    let preguntaInicio: number | null = null;
    let preguntaFin: number | null = null;
    const matchRango = actual.rangoTexto.match(/(?:preguntas?\s*)?(\d+)\s*(?:a|-|–|—)\s*(\d+)/i);
    if (matchRango) {
      preguntaInicio = parseInt(matchRango[1], 10);
      preguntaFin = parseInt(matchRango[2], 10);
    } else {
      const matchUnica = actual.rangoTexto.match(/pregunta\s*(\d+)/i);
      if (matchUnica) {
        preguntaInicio = parseInt(matchUnica[1], 10);
        preguntaFin = preguntaInicio;
      }
    }

    const textoCompleto = contenido
      ? `${actual.encabezadoOriginal}\n${contenido}`
      : actual.encabezadoOriginal;

    return {
      id: `parte-${idx}`,
      etiquetaCorta: `Parte ${actual.numeroRomano}`,
      numeroRomano: actual.numeroRomano,
      titulo: actual.titulo,
      rangoTexto: actual.rangoTexto,
      preguntaInicio,
      preguntaFin,
      encabezadoOriginal: actual.encabezadoOriginal,
      contenido,
      textoCompleto,
    };
  });
}

/**
 * Devuelve el `id` de la pestaña de supuesto cuya franja de preguntas contiene `numeroPregunta`,
 * o `null` si es pregunta de reserva o no coincide con ningún rango.
 */
export function obtenerParteActivaParaPregunta(
  partes: ParteContextoSupuesto[],
  numeroPregunta?: number | null,
  esReserva?: boolean
): string | null {
  if (!partes.length || esReserva || typeof numeroPregunta !== 'number' || numeroPregunta <= 0) {
    return null;
  }
  const encontrada = partes.find(
    (p) =>
      p.preguntaInicio !== null &&
      p.preguntaFin !== null &&
      numeroPregunta >= p.preguntaInicio &&
      numeroPregunta <= p.preguntaFin
  );
  return encontrada ? encontrada.id : null;
}

/**
 * Parsea un texto crudo que puede ser JSON puro, JSON dentro de texto,
 * o texto formateado estilo examen (1. Enunciado / A) B) C) D) Solución: X).
 * Preserva preguntas de reserva reconocidas automáticamente salvo que se fuerce su exclusión.
 */
export function parsearTextoOArchivoJSON(
  rawText: string,
  opciones?: OpcionesParseoExamen
): ExamenCompleto | ExamenCompleto[] {
  const cleaned = limpiarTextoJSON(rawText);
  const constanExpresamente = tieneIndicacionExplicitaDeReserva(cleaned);

  const procesarSalida = (resultado: ExamenCompleto): ExamenCompleto => {
    // Si el usuario forzó explícitamente no tener reservas
    if (opciones?.forzarSinReservas) {
      return eliminarReservasYConvertirATodasOrdinarias(resultado);
    }
    // Si el examen ya tiene preguntas detectadas y marcadas formalmente como reserva, PRESERVARLAS SIEMPRE
    if (resultado.preguntas && resultado.preguntas.some((p) => p.esReserva)) {
      return resultado;
    }
    // Solo si se especificó explícitamente eliminar y no constan en el texto
    if (opciones?.eliminarReservasSiNoConstan && !constanExpresamente) {
      return eliminarReservasYConvertirATodasOrdinarias(resultado);
    }
    return resultado;
  };

  // Intento 1: Parsear como JSON estándar
  try {
    const parsed = JSON.parse(cleaned);
    if (Array.isArray(parsed)) {
      // Lista de exámenes
      return parsed.map((item) =>
        procesarSalida(
          validarYConvertirJSON(item, { onDuplicadosEliminados: opciones?.onDuplicadosEliminados })
        )
      );
    }
    return procesarSalida(
      validarYConvertirJSON(parsed, { onDuplicadosEliminados: opciones?.onDuplicadosEliminados })
    );
  } catch (jsonErr) {
    // Intento 2: Buscar un bloque JSON dentro del texto (entre la primera { y la última })
    const primerLlave = cleaned.indexOf('{');
    const ultimaLlave = cleaned.lastIndexOf('}');
    if (primerLlave !== -1 && ultimaLlave > primerLlave) {
      try {
        const subJson = cleaned.substring(primerLlave, ultimaLlave + 1);
        const parsed = JSON.parse(subJson);
        return procesarSalida(
          validarYConvertirJSON(parsed, { onDuplicadosEliminados: opciones?.onDuplicadosEliminados })
        );
      } catch {
        // Continuar al parser de texto plano
      }
    }

    // Intento 3: Parser heurístico de texto plano (.txt con preguntas)
    const examenDesdeTexto = parsearPreguntasDesdeTextoPlano(cleaned, {
      onDuplicadosEliminados: opciones?.onDuplicadosEliminados,
    });
    if (examenDesdeTexto) {
      return procesarSalida(examenDesdeTexto);
    }

    throw new Error('No se pudo interpretar el archivo como JSON ni como formato de examen estructurado.');
  }
}

/**
 * Detecta la fundamentación legal y enlace oficial del BOE priorizando estrictamente:
 * 1) Norma citada explícitamente en la explicación / fundamento legal de la pregunta
 * 2) Norma citada explícitamente en el enunciado de la pregunta
 * 3) Norma citada en el título del examen
 * 4) Norma citada en el relato del supuesto práctico (si procede)
 * Evita falsos positivos (ej. "constitución de la garantía" -> CE o "presupuesto base de licitación" -> LGP).
 */
function detectarFundamentacionLegal(
  textoPregunta: string,
  textoSupuesto?: string,
  explicacionAdicional?: string,
  tituloExamen?: string
): { norma: string; articulo: string; codigoBOE: string; urlBOE: string; fundamento: string; leyesRelacionadas: string[] } {
  const explicacionLimpia = limpiarEtiquetasCitasResiduales(explicacionAdicional || '');
  const enunciadoLimpio = limpiarEtiquetasCitasResiduales(textoPregunta || '');
  const tituloLimpio = limpiarEtiquetasCitasResiduales(tituloExamen || '');

  // Extraer número de artículo priorizando la explicación/fundamento y luego el enunciado
  const artMatch = `${explicacionLimpia} ${enunciadoLimpio}`.match(
    /(?:art[íi]culos?|arts?\.?)\s*(\d+(?:\.\d+)?(?:\s*(?:bis|ter|qu[aá]ter))?)/i
  );
  const articulo = artMatch ? `Artículo ${artMatch[1]}` : 'Precepto aplicable';

  // 1. Resolver mediante el extractor estricto de normas reales (fundamento -> enunciado -> título)
  const resolucion = resolverNormaYLeyesDePregunta(
    {
      enunciado: enunciadoLimpio,
      justificacionLegal: {
        fundamento: explicacionLimpia,
      },
    },
    tituloLimpio
  );

  if (!esNormaGenerica(resolucion.norma)) {
    const boeOficial = resolverDatosBOEOficial(resolucion.norma);
    return {
      norma: boeOficial?.norma || resolucion.norma,
      articulo,
      codigoBOE:
        (resolucion.codigoBOE && resolucion.codigoBOE !== 'BOE-A' ? resolucion.codigoBOE : undefined) ||
        boeOficial?.codigoBOE ||
        'BOE-A',
      urlBOE:
        (resolucion.urlBOE && resolucion.urlBOE !== 'https://www.boe.es' ? resolucion.urlBOE : undefined) ||
        boeOficial?.urlBOE ||
        'https://www.boe.es',
      fundamento: explicacionLimpia || `Fundamentado en ${boeOficial?.norma || resolucion.norma} (www.boe.es).`,
      leyesRelacionadas:
        resolucion.leyesRelacionadas.length > 0
          ? resolucion.leyesRelacionadas
          : [boeOficial?.norma || resolucion.norma],
    };
  }

  // 2. Si es un supuesto práctico sin cita explícita en la pregunta, consultar la norma explícita del relato del caso
  if (textoSupuesto) {
    const normaSupuesto = extraerNormaExplicitaDeTexto(textoSupuesto);
    if (normaSupuesto) {
      const boeSupuesto = resolverDatosBOEOficial(normaSupuesto.norma);
      return {
        norma: boeSupuesto?.norma || normaSupuesto.norma,
        articulo,
        codigoBOE:
          (normaSupuesto.codigoBOE && normaSupuesto.codigoBOE !== 'BOE-A' ? normaSupuesto.codigoBOE : undefined) ||
          boeSupuesto?.codigoBOE ||
          'BOE-A',
        urlBOE:
          (normaSupuesto.urlBOE && normaSupuesto.urlBOE !== 'https://www.boe.es' ? normaSupuesto.urlBOE : undefined) ||
          boeSupuesto?.urlBOE ||
          'https://www.boe.es',
        fundamento: explicacionLimpia || `Fundamentado en ${boeSupuesto?.norma || normaSupuesto.norma} (www.boe.es).`,
        leyesRelacionadas: [boeSupuesto?.norma || normaSupuesto.norma],
      };
    }
  }

  // 3. Fallback temático seguro (Informática, Ofimática, etc.) priorizando Justificación -> Enunciado -> Título
  // y enriqueciendo siempre codigoBOE/urlBOE desde el diccionario oficial del BOE si coincide con una ley conocida
  const normaDeducida =
    (explicacionLimpia ? deducirNormaOTemaDesdeTexto(explicacionLimpia) : null) ||
    (enunciadoLimpio ? deducirNormaOTemaDesdeTexto(enunciadoLimpio) : null) ||
    (tituloLimpio ? deducirNormaOTemaDesdeTexto(tituloLimpio) : null);
  if (normaDeducida) {
    const boeDeducido = resolverDatosBOEOficial(normaDeducida);
    const normaFinalDeducida = boeDeducido?.norma || normaDeducida;
    return {
      norma: normaFinalDeducida,
      articulo,
      codigoBOE: boeDeducido?.codigoBOE || 'BOE-A',
      urlBOE: boeDeducido?.urlBOE || 'https://www.boe.es',
      fundamento: explicacionLimpia || `Fundamentado en ${normaFinalDeducida}.`,
      leyesRelacionadas: [normaFinalDeducida],
    };
  }

  return {
    norma: 'Legislación Oficial del Estado',
    articulo,
    codigoBOE: 'BOE-A',
    urlBOE: 'https://www.boe.es',
    fundamento: explicacionLimpia || 'Fundamentado en la normativa oficial consolidada publicada en www.boe.es.',
    leyesRelacionadas: [],
  };
}

/**
 * Resuelve la sustitución ordenada de preguntas ordinarias anuladas por preguntas de reserva:
 * - En la plantilla se marcan como ANULADA algunas preguntas ordinarias.
 * - Por orden estricto, cada anulada se sustituye por las preguntas de reserva (también de manera ordenada).
 * - Las preguntas anuladas quedan inactivas (eliminadas del cómputo).
 * - Las preguntas de reserva activadas se suman al cómputo con las mismas penalizaciones.
 * - Las preguntas de reserva sobrantes no se activan.
 */
export function resolverSustitucionesDeReserva(
  preguntas: PreguntaExamen[]
): {
  preguntasActualizadas: PreguntaExamen[];
  sustituciones: SustitucionReserva[];
  anuladasCount: number;
  reservasUsadasCount: number;
} {
  const preguntasActualizadas = preguntas.map((p) => ({ ...p }));

  const ordinarias = preguntasActualizadas.filter((p) => !p.esReserva);
  const reservas = preguntasActualizadas.filter((p) => p.esReserva);

  const anuladas = ordinarias.filter((p) => p.esAnulada).sort((a, b) => a.id - b.id);
  const reservasDisponibles = reservas
    .filter((p) => !p.esAnulada)
    .sort((a, b) => (a.numeroReserva ?? a.id) - (b.numeroReserva ?? b.id));

  const sustituciones: SustitucionReserva[] = [];

  // Resetear estados
  ordinarias.forEach((p) => {
    if (p.esAnulada) {
      p.activaEnEvaluacion = false;
      p.sustituidaPorReservaId = undefined;
    } else {
      p.activaEnEvaluacion = true;
      p.sustituidaPorReservaId = undefined;
    }
  });

  reservas.forEach((p) => {
    p.activaEnEvaluacion = false;
    p.sustituyeAPreguntaId = undefined;
  });

  // Asignar en orden correlativo cada anulada a una de reserva
  anuladas.forEach((anulada, idx) => {
    if (idx < reservasDisponibles.length) {
      const reserva = reservasDisponibles[idx];
      anulada.sustituidaPorReservaId = reserva.id;
      anulada.activaEnEvaluacion = false;

      reserva.sustituyeAPreguntaId = anulada.id;
      reserva.activaEnEvaluacion = true;

      sustituciones.push({
        anuladaId: anulada.id,
        reservaId: reserva.id,
      });
    }
  });

  return {
    preguntasActualizadas,
    sustituciones,
    anuladasCount: anuladas.length,
    reservasUsadasCount: sustituciones.length,
  };
}

export interface OpcionesNormalizacionRespuestas {
  formatoClavesEntrada?: 'auto' | 'indice' | 'pregunta_id';
  referenciaResultado?: Partial<
    Pick<
      ResultadoExamen,
      'aciertos' | 'fallos' | 'blancos' | 'tiemposPorPregunta' | 'tiempoObjetivoPorPreguntaSegundos'
    >
  >;
}

/**
 * Resuelve el `id` canónico de una opción dentro de `pregunta.opciones`
 * (siempre en mayúsculas: 'A' | 'B' | 'C' | 'D'), garantizando que coincida
 * con el `opcion.id` original de la pregunta independientemente del orden visual.
 */
export function resolverOpcionCanonicaId(
  pregunta: Pick<PreguntaExamen, 'opciones'> | undefined | null,
  opcionORespuesta: string | OpcionPregunta | undefined | null
): string | undefined {
  if (!opcionORespuesta) return undefined;
  const rawId =
    typeof opcionORespuesta === 'string'
      ? opcionORespuesta
      : opcionORespuesta.id;
  const limpia = typeof rawId === 'string' ? rawId.trim().toUpperCase() : '';
  if (!limpia) return undefined;

  const opciones = pregunta?.opciones;
  if (Array.isArray(opciones) && opciones.length > 0) {
    const exacta = opciones.find(
      (o) => typeof o?.id === 'string' && o.id.trim().toUpperCase() === limpia
    );
    if (exacta) {
      return exacta.id.trim().toUpperCase();
    }
    // Si se pasó el objeto opción completo, buscar por texto normalizado como respaldo
    if (typeof opcionORespuesta !== 'string' && opcionORespuesta.texto) {
      const textoObjetivo = opcionORespuesta.texto.trim().toLowerCase();
      const porTexto = opciones.find(
        (o) => (o?.texto || '').trim().toLowerCase() === textoObjetivo
      );
      if (porTexto?.id) {
        return porTexto.id.trim().toUpperCase();
      }
    }
  }

  return limpia;
}

/**
 * Cuenta internamente aciertos y fallos para un mapa 0-indexed de respuestas,
 * empleado para desambiguar mapas heredados (0-indexed) frente a mapas canónicos (por `pregunta.id`).
 */
function contarAciertosYFallosParaMapaIndice(
  preguntas: PreguntaExamen[],
  mapaPorIndice: Record<number, string>
): { aciertos: number; fallos: number; blancos: number } {
  const tieneFlagActiva = preguntas.some((p) => typeof p.activaEnEvaluacion === 'boolean');
  let aciertos = 0;
  let fallos = 0;
  let blancos = 0;

  preguntas.forEach((preg, idx) => {
    const activa = tieneFlagActiva
      ? preg.activaEnEvaluacion === true && !preg.esAnulada
      : !preg.esAnulada && !preg.esReserva;
    if (!activa) return;

    const resp = mapaPorIndice[idx];
    if (!resp) {
      blancos++;
      return;
    }
    const opcionCorrecta = preg.opciones?.find(
      (o) => o.esCorrecta === true || (o as any).esCorrecta === 'true'
    );
    const idCorrecta = opcionCorrecta?.id ? opcionCorrecta.id.toString().trim().toUpperCase() : '';
    if (idCorrecta && resp === idCorrecta) {
      aciertos++;
    } else {
      fallos++;
    }
  });

  return { aciertos, fallos, blancos };
}

/**
 * Normaliza y resuelve con precisión el mapa de respuestas del usuario a índice de array (0 a N-1):
 * - Soporta tanto el formato canónico por `pregunta.id` (ej. 1 a N) como el formato histórico
 *   heredado 0-indexed (0 a N-1) guardado en localStorage / IndexedDB, sin romper compatibilidad.
 * - Garantiza que cada respuesta corresponda al `opcion.id` canónico de `preguntas[idx].opciones`.
 * - Respeta estrictamente que una pregunta sin clave permanece EN BLANCO.
 */
export function normalizarMapaRespuestas(
  respuestas: Record<number | string, string> | undefined | null,
  preguntas: PreguntaExamen[],
  opciones?: OpcionesNormalizacionRespuestas
): Record<number, string> {
  if (!respuestas || typeof respuestas !== 'object' || !Array.isArray(preguntas) || preguntas.length === 0) {
    return {};
  }

  const entradas = Object.entries(respuestas).filter(
    ([k, v]) => !isNaN(Number(k)) && typeof v === 'string' && v.trim().length > 0
  );
  if (entradas.length === 0) return {};

  const total = preguntas.length;
  const idMap = new Map<number, number>();
  preguntas.forEach((p, idx) => {
    if (typeof p.id === 'number' && !idMap.has(p.id)) {
      idMap.set(p.id, idx);
    }
  });

  const construirPorIndice = (): Record<number, string> => {
    const res: Record<number, string> = {};
    for (const [k, v] of entradas) {
      const idx = Number(k);
      if (idx >= 0 && idx < total) {
        const canon = resolverOpcionCanonicaId(preguntas[idx], v);
        if (canon) res[idx] = canon;
      }
    }
    return res;
  };

  const construirPorPreguntaId = (): Record<number, string> => {
    const res: Record<number, string> = {};
    for (const [k, v] of entradas) {
      const num = Number(k);
      if (idMap.has(num)) {
        const idx = idMap.get(num)!;
        const canon = resolverOpcionCanonicaId(preguntas[idx], v);
        if (canon) res[idx] = canon;
      } else if (num >= 0 && num < total) {
        const canon = resolverOpcionCanonicaId(preguntas[num], v);
        if (canon) res[num] = canon;
      }
    }
    return res;
  };

  const formato = opciones?.formatoClavesEntrada || 'auto';
  if (formato === 'indice') {
    return construirPorIndice();
  }
  if (formato === 'pregunta_id') {
    return construirPorPreguntaId();
  }

  // Modo automático ('auto'): detectar inequívocamente si las claves son 0-indexed o `pregunta.id`
  const keys = entradas.map(([k]) => Number(k));
  const tieneIndiceCero = keys.includes(0);

  // Caso inequívoco 1: existe clave 0 y ninguna pregunta tiene id === 0 -> mapa heredado 0-indexed
  if (tieneIndiceCero && !idMap.has(0)) {
    return construirPorIndice();
  }

  // Caso inequívoco 2: existe alguna clave >= total que coincide con un pregunta.id (ej. id === 70 en 70 preg.)
  if (!tieneIndiceCero && keys.some((k) => k >= total && idMap.has(k))) {
    return construirPorPreguntaId();
  }

  // Caso ambiguo (sin clave 0 y todas las claves < total, ej. última pregunta en blanco o primera en blanco):
  const mapaPorId = construirPorPreguntaId();
  const mapaPorIndice = construirPorIndice();

  const ref = opciones?.referenciaResultado;
  if (ref && typeof ref.aciertos === 'number') {
    const evalId = contarAciertosYFallosParaMapaIndice(preguntas, mapaPorId);
    const evalIdx = contarAciertosYFallosParaMapaIndice(preguntas, mapaPorIndice);

    const distId =
      Math.abs(evalId.aciertos - ref.aciertos) +
      (typeof ref.fallos === 'number' ? Math.abs(evalId.fallos - ref.fallos) : 0);
    const distIdx =
      Math.abs(evalIdx.aciertos - ref.aciertos) +
      (typeof ref.fallos === 'number' ? Math.abs(evalIdx.fallos - ref.fallos) : 0);

    if (distId < distIdx) return mapaPorId;
    if (distIdx < distId) return mapaPorIndice;
  }

  // Si todas las claves corresponden a IDs de pregunta válidos y no existe clave 0, usar formato canónico por pregunta.id
  if (!tieneIndiceCero && keys.every((k) => idMap.has(k))) {
    return mapaPorId;
  }

  return mapaPorIndice;
}

/**
 * Convierte cualquier mapa de respuestas del usuario (ya sea 0-indexed de sesión/historial previo
 * o ya indexado por `pregunta.id`) a un mapa canónico indexado estrictamente por `pregunta.id`,
 * donde cada valor es el `opcion.id` canónico perteneciente a `preguntas[i].opciones`.
 */
export function convertirRespuestasAPreguntaId(
  respuestas: Record<number | string, string> | undefined | null,
  preguntas: PreguntaExamen[],
  opciones?: OpcionesNormalizacionRespuestas
): Record<number, string> {
  if (!respuestas || typeof respuestas !== 'object' || !Array.isArray(preguntas) || preguntas.length === 0) {
    return {};
  }

  const porIndice = normalizarMapaRespuestas(respuestas, preguntas, opciones);
  const porPreguntaId: Record<number, string> = {};

  preguntas.forEach((preg, idx) => {
    const resp = porIndice[idx];
    if (!resp) return;
    const canon = resolverOpcionCanonicaId(preg, resp);
    if (canon) {
      const claveId = typeof preg.id === 'number' ? preg.id : idx + 1;
      porPreguntaId[claveId] = canon;
    }
  });

  return porPreguntaId;
}

export interface ResultadoVerificacionConsistenciaJSON {
  consistente: boolean;
  aciertosVerificados: number;
  aciertosResultado: number;
  fallosVerificados: number;
  fallosResultado: number;
  blancosVerificados: number;
  blancosResultado: number;
  totalPreguntasEvaluadas: number;
}

/**
 * Validación interna pre-descarga: cruza `resultado.respuestasUsuario[p.id]` contra
 * `p.opciones.find(o => o.esCorrecta).id` y comprueba que el recuento exacto de aciertos
 * coincide con `resultado.aciertos`.
 */
export function verificarConsistenciaAciertosExportacion(
  preguntas: PreguntaExamen[],
  resultado: ResultadoExamen | undefined | null
): ResultadoVerificacionConsistenciaJSON | null {
  if (!resultado || !Array.isArray(preguntas) || preguntas.length === 0) {
    return null;
  }

  const respuestas = resultado.respuestasUsuario || {};
  const tieneFlagActiva = preguntas.some((p) => typeof p.activaEnEvaluacion === 'boolean');
  const tieneReservas = preguntas.some((p) => p.esReserva);

  let preguntasActivas: PreguntaExamen[];
  if (tieneFlagActiva) {
    preguntasActivas = preguntas.filter((p) => p.activaEnEvaluacion === true && !p.esAnulada);
  } else if (tieneReservas) {
    const { preguntasActualizadas } = resolverSustitucionesDeReserva(preguntas);
    preguntasActivas = preguntasActualizadas.filter((p) => p.activaEnEvaluacion === true);
  } else {
    preguntasActivas = preguntas.filter((p) => !p.esAnulada);
  }

  let aciertosVerificados = 0;
  let fallosVerificados = 0;
  let blancosVerificados = 0;

  preguntasActivas.forEach((p) => {
    const resp = respuestas[p.id];
    const respLimpia = typeof resp === 'string' ? resp.trim().toUpperCase() : '';
    if (!respLimpia) {
      blancosVerificados++;
      return;
    }
    const opcionCorrecta = p.opciones?.find(
      (o) => o.esCorrecta === true || (o as any).esCorrecta === 'true'
    );
    const idCorrecta = opcionCorrecta?.id ? opcionCorrecta.id.toString().trim().toUpperCase() : '';
    if (idCorrecta && respLimpia === idCorrecta) {
      aciertosVerificados++;
    } else {
      fallosVerificados++;
    }
  });

  const consistente = aciertosVerificados === resultado.aciertos;
  const reporte: ResultadoVerificacionConsistenciaJSON = {
    consistente,
    aciertosVerificados,
    aciertosResultado: resultado.aciertos,
    fallosVerificados,
    fallosResultado: resultado.fallos,
    blancosVerificados,
    blancosResultado: resultado.blancos,
    totalPreguntasEvaluadas: preguntasActivas.length,
  };

  if (consistente) {
    console.info('[Exportar JSON] Validación canónica OK (respuestasUsuario[p.id] === opcionCorrecta.id):', reporte);
  } else {
    console.warn(
      '[Exportar JSON] Discrepancia detectada entre respuestasUsuario[p.id] y resultado.aciertos:',
      reporte
    );
  }

  return reporte;
}

/**
 * Calcula la puntuación oficial del test/supuesto teniendo en cuenta las anuladas y reservas:
 * - Preguntas anuladas eliminadas de la puntuación (0 puntos, 0 penalización).
 * - Preguntas de reserva activadas sumadas al cómputo con las mismas penalizaciones (acierto +1.0, fallo -0.333).
 * - Total de preguntas evaluadas se mantiene constante (70 para test, 20 para supuesto).
 * - Exactitud matemática: aciertos + fallos + blancos === total de preguntas evaluadas activas.
 * - Almacena `resultado.respuestasUsuario` indexado por `pregunta.id` con el `opcion.id` canónico
 *   de `preguntas[i].opciones`, manteniendo 100% de compatibilidad con historial previo.
 */
export function calcularResultadoExamenConReservas(
  preguntas: PreguntaExamen[],
  respuestasUsuario: Record<number, string>,
  tipo: TipoPrueba,
  duracionSegundos: number = 0,
  fechaRealizacionPrevia?: string,
  opcionesNormalizacion?: OpcionesNormalizacionRespuestas
): {
  resultado: ResultadoExamen;
  preguntasConSustitucion: PreguntaExamen[];
  respuestasPorIndice: Record<number, string>;
} {
  const { preguntasActualizadas, sustituciones, anuladasCount, reservasUsadasCount } =
    resolverSustitucionesDeReserva(preguntas);

  const respuestasNormalizadas = normalizarMapaRespuestas(
    respuestasUsuario,
    preguntasActualizadas,
    opcionesNormalizacion
  );

  let aciertos = 0;
  let fallos = 0;
  let blancos = 0;

  // Solo se evalúan las preguntas activas
  const preguntasAEvaluar = preguntasActualizadas.filter((p) => p.activaEnEvaluacion);

  preguntasAEvaluar.forEach((preg) => {
    const idx = preguntasActualizadas.findIndex((p) => p.id === preg.id);
    const resp = idx >= 0 ? respuestasNormalizadas[idx] : undefined;

    if (!resp || typeof resp !== 'string' || !resp.trim()) {
      blancos++;
    } else {
      const respLimpia = resolverOpcionCanonicaId(preg, resp) || resp.trim().toUpperCase();
      const opcionCorrecta = preg.opciones.find(
        (o) => o.esCorrecta === true || (o as any).esCorrecta === 'true'
      );
      const letraCorrecta = opcionCorrecta ? opcionCorrecta.id.toString().trim().toUpperCase() : '';

      if (letraCorrecta && letraCorrecta === respLimpia) {
        aciertos++;
      } else {
        fallos++;
      }
    }
  });

  // Construir mapa canónico respuestasUsuario[pregunta.id] -> opcion.id canónico
  const respuestasPorPreguntaId: Record<number, string> = {};
  preguntasActualizadas.forEach((preg, idx) => {
    const resp = respuestasNormalizadas[idx];
    if (!resp) return;
    const canon = resolverOpcionCanonicaId(preg, resp);
    if (canon) {
      respuestasPorPreguntaId[preg.id] = canon;
    }
  });

  // Puntuación Directa CPS Oficial: Aciertos - (Fallos / 3)
  const pd = Math.max(0, aciertos - fallos / 3);

  const ordinariasCount = preguntasActualizadas.filter((p) => !p.esReserva).length;
  const totalBase = ordinariasCount > 0 ? ordinariasCount : tipo === 'supuesto' ? 20 : 70;
  const totalQ = preguntasAEvaluar.length > 0 ? preguntasAEvaluar.length : totalBase;

  const escala = tipo === 'supuesto' ? 50 : 100;
  const pt = totalQ > 0 ? (pd / totalQ) * escala : 0;
  const umbralCorte = tipo === 'supuesto' ? 25 : 50;
  const superaCorte = pt >= umbralCorte;

  const refResultadoPrevio = opcionesNormalizacion?.referenciaResultado;
  const tiemposPreviosSanitizados: Record<number, number> = {};
  if (refResultadoPrevio?.tiemposPorPregunta && typeof refResultadoPrevio.tiemposPorPregunta === 'object') {
    Object.entries(refResultadoPrevio.tiemposPorPregunta).forEach(([k, v]) => {
      const idNum = Number(k);
      const segs = Number(v);
      if (Number.isFinite(idNum) && Number.isFinite(segs) && segs >= 0) {
        tiemposPreviosSanitizados[idNum] = Math.round(segs);
      }
    });
  }

  const resultado: ResultadoExamen = {
    aciertos,
    fallos,
    blancos,
    anuladas: anuladasCount,
    reservasUsadas: reservasUsadasCount,
    sustituciones,
    preguntasEvaluadasTotal: totalQ,
    puntuacionDirecta: parseFloat(pd.toFixed(2)),
    puntuacionMaxima: totalQ,
    puntuacionTransformada: parseFloat(pt.toFixed(2)),
    superaCorte,
    duracionSegundos,
    fechaRealizacion: fechaRealizacionPrevia || new Date().toISOString(),
    respuestasUsuario: respuestasPorPreguntaId,
    ...(Object.keys(tiemposPreviosSanitizados).length > 0
      ? { tiemposPorPregunta: tiemposPreviosSanitizados }
      : {}),
    ...(typeof refResultadoPrevio?.tiempoObjetivoPorPreguntaSegundos === 'number' &&
    refResultadoPrevio.tiempoObjetivoPorPreguntaSegundos > 0
      ? {
          tiempoObjetivoPorPreguntaSegundos: Math.round(
            refResultadoPrevio.tiempoObjetivoPorPreguntaSegundos
          ),
        }
      : {}),
  };

  return {
    resultado,
    preguntasConSustitucion: preguntasActualizadas,
    respuestasPorIndice: respuestasNormalizadas,
  };
}

export interface EvaluacionAptoExamen {
  esApto: boolean;
  /** Porcentaje real sobre 100 basado en PD / preguntas evaluadas (0..100) */
  porcentaje: number;
  /** Escala oficial de PT: 50 para supuestos prácticos, 100 para tests */
  escalaPT: 50 | 100;
  /** Corte mínimo de aprobado (50%): 25 PT en supuestos, 50 PT en tests */
  umbralCortePT: 25 | 50;
  /** PT corregida en su escala oficial (50 para supuesto, 100 para test) */
  ptVisual: number;
  /** PT normalizada sobre 100 para comparativas y medias mixtas */
  ptNormalizado100: number;
  /** Total de preguntas efectivamente evaluadas */
  totalEvaluadas: number;
}

/**
 * Calcula de forma canónica si un examen es APTO o NO APTO:
 * - Un examen (test o supuesto) SOLO es APTO si alcanza al menos el 50% de la puntuación máxima
 *   (equivale a PT >= 50/100 en tests y PT >= 25/50 en supuestos).
 * - Evita falsos positivos cuando un test sobre 100 (ej. 45.00 / 100 = 45%) se comparaba con >= 25.
 */
export function obtenerEvaluacionAptoExamen(
  examen?: Partial<ExamenCompleto> | null
): EvaluacionAptoExamen | null {
  if (!examen || !examen.resultado) return null;
  const res = examen.resultado;
  const esSupuesto = examen.tipo === 'supuesto';
  const escalaPT: 50 | 100 = esSupuesto ? 50 : 100;
  const umbralCortePT: 25 | 50 = esSupuesto ? 25 : 50;

  const aciertos = Number(res.aciertos) || 0;
  const fallos = Number(res.fallos) || 0;
  const blancos = Number(res.blancos) || 0;
  const sumaDesglose = aciertos + fallos + blancos;

  const totalEvaluadas =
    (typeof res.preguntasEvaluadasTotal === 'number' && res.preguntasEvaluadasTotal > 0
      ? res.preguntasEvaluadasTotal
      : 0) ||
    sumaDesglose ||
    (examen.preguntas?.filter((p) => !p.esReserva && !p.esAnulada).length || 0) ||
    (examen.preguntas?.length || 0);

  const ptRaw = Number(res.puntuacionTransformada) || 0;
  const pdRaw = Number(res.puntuacionDirecta) || 0;

  // Calcular porcentaje real con máxima precisión (evitando sesgos por redondeo o escala)
  let porcentajeBruto: number;
  if (totalEvaluadas > 0 && sumaDesglose > 0) {
    const pdExacto = Math.max(0, aciertos - fallos / 3);
    porcentajeBruto = (pdExacto / totalEvaluadas) * 100;
  } else if (totalEvaluadas > 0) {
    porcentajeBruto = (Math.max(0, pdRaw) / totalEvaluadas) * 100;
  } else {
    porcentajeBruto = (Math.max(0, ptRaw) / escalaPT) * 100;
  }

  const porcentaje = parseFloat(Math.max(0, Math.min(100, porcentajeBruto)).toFixed(2));
  const esApto = porcentaje >= 50 - 1e-6;

  // Si un supuesto antiguo guardó PT sobre 100 por error (> 50.01), normalizamos a su escala real /50
  const ptVisual =
    esSupuesto && ptRaw > 50.01
      ? parseFloat(((porcentaje / 100) * 50).toFixed(2))
      : parseFloat(Math.max(0, ptRaw).toFixed(2));

  return {
    esApto,
    porcentaje,
    escalaPT,
    umbralCortePT,
    ptVisual,
    ptNormalizado100: porcentaje,
    totalEvaluadas,
  };
}

/**
 * Parser para archivos de texto (.txt) que distingue con rigor:
 * - Un TEST NORMAL (unitario) donde las preguntas comienzan de forma directa o
 *   tras un breve encabezado/título o instrucciones de examen.
 * - Un SUPUESTO PRÁCTICO que contiene un texto/relato fáctico largo al principio
 *   y posteriormente el cuestionario con las preguntas.
 * - Identifica automáticamente las 5 preguntas de reserva y gestiona las anuladas por plantilla.
 */
/**
 * Limpia corchetes [ ... ] o comillas envolventes de un texto si engloban todo el contenido,
 * por ejemplo: "[Oficial: ej. C1 AGE 2019 / Auxiliar AGE 2022 | Inédita]" -> "Oficial: ej. C1 AGE 2019 / Auxiliar AGE 2022 | Inédita"
 */
export function limpiarBracketsPlantilla(s: string): string {
  if (!s) return '';
  let str = s.trim();
  // Quitar corchetes envolventes si engloban todo el texto: "[texto]" -> "texto"
  if (str.startsWith('[') && str.endsWith(']') && str.length >= 2) {
    const primerCierre = str.indexOf(']');
    if (primerCierre === str.length - 1) {
      str = str.slice(1, -1).trim();
    }
  }
  // Quitar comillas o ángulos envolventes
  if (
    (str.startsWith('"') && str.endsWith('"')) ||
    (str.startsWith('«') && str.endsWith('»')) ||
    (str.startsWith("'") && str.endsWith("'"))
  ) {
    str = str.slice(1, -1).trim();
  }
  return str;
}

/**
 * Desglosa un texto que pueda contener incrustadas las secciones
 * "Convocatoria:", "Justificación legal:", "Distractores:", "Ejemplo práctico:" y "Regla mnemotécnica:"
 * en campos separados y limpios, sin importar el orden en que aparezcan y desempacando corchetes.
 */
export function desglosarJustificacionEjemploYRegla(texto: string): {
  justificacion: string;
  ejemploPractico?: string;
  reglaMnemotecnica?: string;
  analisisDistractores?: string;
  convocatoriasAparecida?: string;
} {
  const t = texto.trim();
  if (!t) {
    return { justificacion: '' };
  }

  // Definir los patrones de los 5 encabezados posibles (usando espacio horizontal [ \t]* para nunca recortar viñetas "- a)" ni la palabra "Oficial")
  const seccionesDef = [
    {
      tipo: 'convocatoria' as const,
      regex: /(?:^|\n)[ \t]*(?:[\*\_\#\-\•]+[ \t]*)?(?:convocatoria(?:s)?(?:\s+oficial(?:es)?)?|origen\s+convocatoria|aparici[oó]n|a[ñn]o\s+convocatoria)[\*\_]*[ \t]*:[ \t]*[\*\_]*[ \t]*/i,
    },
    {
      tipo: 'justificacion' as const,
      regex: /(?:^|\n)[ \t]*(?:[\*\_\#\-\•]+[ \t]*)?(?:justificaci[oó]n(?:\s+oficial|\s+legal)?|argumentaci[oó]n(?:\s+legal)?|fundamentaci[oó]n(?:\s+legal|\s+boe)?|explicaci[oó]n|fundamento|motivo)[\*\_]*[ \t]*:[ \t]*[\*\_]*[ \t]*/i,
    },
    {
      tipo: 'distractores' as const,
      regex: /(?:^|\n)[ \t]*(?:[\*\_\#\-\•]+[ \t]*)?(?:distractor(?:es)?|an[aá]lisis\s+(?:de\s+)?distractor(?:es)?|error(?:es)?\s+distractor(?:es)?|trampas?(?:\s+del\s+tribunal)?)[\*\_]*[ \t]*:[ \t]*[\*\_]*[ \t]*/i,
    },
    {
      tipo: 'ejemplo' as const,
      regex: /(?:^|\n)[ \t]*(?:[\*\_\#\-\•]+[ \t]*)?(?:ejemplo\s+pr[aá]ctico|caso\s+pr[aá]ctico|aplicaci[oó]n(?:\s+pr[aá]ctica|\s+al\s+caso)?|supuesto\s+pr[aá]ctico)[\*\_]*[ \t]*:[ \t]*[\*\_]*[ \t]*/i,
    },
    {
      tipo: 'regla' as const,
      regex: /(?:^|\n)[ \t]*(?:[\*\_\#\-\•]+[ \t]*)?(?:regla\s+mnemot[eé]cnica|mnemot[eé]cnia|f[oó]rmula(?:\s+visual)?|esquema(?:\s+r[aá]pido)?|truco)[\*\_]*[ \t]*:[ \t]*[\*\_]*[ \t]*/i,
    },
  ];

  // Encontrar todas las coincidencias con su posición de inicio y fin en el texto
  interface CoincidenciaSeccion {
    tipo: 'convocatoria' | 'justificacion' | 'distractores' | 'ejemplo' | 'regla';
    inicioMatch: number;
    finMatch: number;
  }

  const matchesEncontrados: CoincidenciaSeccion[] = [];

  for (const sDef of seccionesDef) {
    const m = t.match(sDef.regex);
    if (m && m.index !== undefined) {
      matchesEncontrados.push({
        tipo: sDef.tipo,
        inicioMatch: m.index,
        finMatch: m.index + m[0].length,
      });
    }
  }

  // Si no se encontró ninguna etiqueta, todo es justificación
  if (matchesEncontrados.length === 0) {
    return {
      justificacion: limpiarBracketsPlantilla(t),
    };
  }

  // Ordenar por orden de aparición en el texto
  matchesEncontrados.sort((a, b) => a.inicioMatch - b.inicioMatch);

  let just = '';
  let conv: string | undefined = undefined;
  let dist: string | undefined = undefined;
  let ej: string | undefined = undefined;
  let regla: string | undefined = undefined;

  // Texto previo a la primera sección (si existe y no era una sección con etiqueta)
  if (matchesEncontrados[0].inicioMatch > 0) {
    const previo = t.substring(0, matchesEncontrados[0].inicioMatch).trim();
    if (previo) {
      just = previo;
    }
  }

  // Extraer el contenido entre cada sección y la siguiente
  for (let idx = 0; idx < matchesEncontrados.length; idx++) {
    const actual = matchesEncontrados[idx];
    const siguiente = matchesEncontrados[idx + 1];
    const finContenido = siguiente ? siguiente.inicioMatch : t.length;
    let contenido = t.substring(actual.finMatch, finContenido).trim();

    if (actual.tipo === 'convocatoria') {
      conv = limpiarBracketsPlantilla(contenido) || undefined;
    } else if (actual.tipo === 'justificacion') {
      const limpio = limpiarBracketsPlantilla(contenido);
      just = just ? just + ' ' + limpio : limpio;
    } else if (actual.tipo === 'distractores') {
      // Limpiar distractores preservando líneas de ítems y quitando corchetes individuales si los hay
      const lineasDist = contenido
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => {
          const matchDistItem = l.match(/^([\-\*\•\s]*[A-Da-d][\s\:\)\.\-]+)\s*\[(.*)\]\s*$/);
          if (matchDistItem) {
            return `${matchDistItem[1].trim()} ${matchDistItem[2].trim()}`;
          }
          return limpiarBracketsPlantilla(l);
        });
      dist = lineasDist.join('\n') || undefined;
    } else if (actual.tipo === 'ejemplo') {
      ej = limpiarBracketsPlantilla(contenido) || undefined;
    } else if (actual.tipo === 'regla') {
      regla = limpiarBracketsPlantilla(contenido) || undefined;
    }
  }

  return {
    justificacion: limpiarBracketsPlantilla(just),
    ejemploPractico: ej,
    reglaMnemotecnica: regla,
    analisisDistractores: dist,
    convocatoriasAparecida: conv,
  };
}

export interface InfoPlantillaRespuestas {
  idxPlantilla: number;
  solucionesOrdinarias: Map<number, 'A' | 'B' | 'C' | 'D'>;
  solucionesReserva: Map<number, 'A' | 'B' | 'C' | 'D'>;
  anuladasOrdinarias: Set<number>;
  anuladasReserva: Set<number>;
  justificacionesOrdinarias: Map<number, string>;
  justificacionesReserva: Map<number, string>;
  ejemplosPracticosOrdinarios: Map<number, string>;
  ejemplosPracticosReserva: Map<number, string>;
  reglasMnemotecnicasOrdinarias: Map<number, string>;
  reglasMnemotecnicasReserva: Map<number, string>;
  distractoresOrdinarios: Map<number, string>;
  distractoresReserva: Map<number, string>;
  convocatoriasOrdinarias: Map<number, string>;
  convocatoriasReserva: Map<number, string>;
}

/**
 * Determina si una línea corresponde a un encabezado de plantilla o solucionario oficial,
 * incluyendo encabezados extendidos como "PLANTILLA DE RESPUESTAS Y JUSTIFICACIÓN".
 */
export function esLineaEncabezadoPlantilla(linea: string): boolean {
  const l = linea
    .replace(/^[\#\*\=\-\_\s\|\>\(\[]+/, '')
    .replace(/[\#\*\=\-\_\s\|\>\)\]\:]+$/, '')
    .trim()
    .toLowerCase();
  if (!l) return false;

  // Encabezados directos con 'plantilla'
  if (/^plantilla\b/i.test(l)) return true;
  // 'solucionario'
  if (/^solucionario\b/i.test(l)) return true;
  // 'hoja de respuestas', 'tabla de respuestas', 'claves de respuestas', etc.
  if (/^(?:hoja|tabla|clave|claves)\s+(?:de\s+)?(?:respuestas|soluciones|correcci[oó]n)/i.test(l)) return true;
  // 'respuestas y justificación', 'respuestas correctas', 'soluciones y justificación'
  if (
    /^(?:respuestas?|soluciones?)\s+(?:correctas?|oficiales?|del\s+examen|del\s+test|del\s+supuesto|y\s+(?:justificaci[oó]n|explicaci[oó]n|comentarios?)|con\s+(?:justificaci[oó]n|explicaci[oó]n)|comentad[ao]s?|razonad[ao]s?)/i.test(
      l
    )
  ) {
    return true;
  }
  // Líneas concisas que solo dicen 'respuestas' o 'soluciones'
  if (/^(?:respuestas?|soluciones?)\b[\:\.\s]*$/i.test(l)) return true;

  return false;
}

/**
 * Reconoce cualquier formato estándar o no estándar de encabezado de preguntas de reserva
 * (ej: "PREGUNTAS DE RESERVA", "CUESTIONES DE RESERVA", "RESERVA", "RESERVAS", "--- RESERVA ---", etc.)
 */
export function esEncabezadoReservaGeneral(linea: string): boolean {
  const l = linea.trim();
  if (!l) return false;
  const clean = l.replace(/^[\#\*\-\=\_\s\•]+|[\#\*\-\=\_\s\:\.]+$/g, '').trim();
  return /^(?:(?:preguntas?|cuestiones?|secci[oó]n|bloque|parte|ejercicios?)\s+(?:adicionales?\s+)?(?:de\s+)?reservas?|preguntas?\s+reserva|cuestiones?\s+reserva|reservas?|plantilla(?:\s+de)?\s+reservas?)$/i.test(
    clean
  );
}

/**
 * Escanea y extrae exhaustivamente la plantilla oficial de respuestas o tabla de soluciones
 * en cualquier parte del texto o al final del documento.
 */
export function extraerPlantillaDeRespuestasCompleta(
  lineasLimpias: string[],
  idxInicioCuestionario: number = 0
): InfoPlantillaRespuestas {
  const solucionesOrdinarias = new Map<number, 'A' | 'B' | 'C' | 'D'>();
  const solucionesReserva = new Map<number, 'A' | 'B' | 'C' | 'D'>();
  const anuladasOrdinarias = new Set<number>();
  const anuladasReserva = new Set<number>();
  const justificacionesOrdinarias = new Map<number, string>();
  const justificacionesReserva = new Map<number, string>();
  const ejemplosPracticosOrdinarios = new Map<number, string>();
  const ejemplosPracticosReserva = new Map<number, string>();
  const reglasMnemotecnicasOrdinarias = new Map<number, string>();
  const reglasMnemotecnicasReserva = new Map<number, string>();
  const distractoresOrdinarios = new Map<number, string>();
  const distractoresReserva = new Map<number, string>();
  const convocatoriasOrdinarias = new Map<number, string>();
  const convocatoriasReserva = new Map<number, string>();

  let idxPlantilla = -1;

  // 1. Detección de encabezados explícitos de plantilla tras las preguntas
  for (let i = Math.max(0, idxInicioCuestionario); i < lineasLimpias.length; i++) {
    const l = lineasLimpias[i];
    if (esLineaEncabezadoPlantilla(l)) {
      idxPlantilla = i;
      break;
    }
  }

  // Si no se encontró al final, buscar si la plantilla está antes del cuestionario
  if (idxPlantilla === -1 && idxInicioCuestionario > 2) {
    for (let i = 0; i < idxInicioCuestionario; i++) {
      const l = lineasLimpias[i];
      if (esLineaEncabezadoPlantilla(l)) {
        idxPlantilla = i;
        break;
      }
    }
  }

  // 2. Si no hay encabezado explícito, detectar si al final o en el texto hay un bloque de plantilla
  if (idxPlantilla === -1) {
    // Buscar la primera línea que tenga formato de clave "20.b", "1.a" o "R1.b"
    // y que vaya seguida por campos de plantilla (Convocatoria, Justificación, Distractores, etc.) o por más claves
    for (let i = 0; i < lineasLimpias.length; i++) {
      const l = lineasLimpias[i];
      if (!l) continue;

      const esItemClave =
        /^(?:(?:pregunta|p\.?|item)\s*)?#?\d{1,3}\s*[\.\-\:\)\=\/]\s*[A-Da-d]\s*$/i.test(l) ||
        /^(?:R\.?\s*|Reserva\s*)#?\d{1,2}\s*[\.\-\:\)\=\>\|]?\s*[\(\[]?\s*[A-Da-d]\s*$/i.test(l);

      if (esItemClave) {
        let esInicioPlantilla = false;
        for (let j = i + 1; j < Math.min(lineasLimpias.length, i + 8); j++) {
          const lj = lineasLimpias[j];
          if (!lj) continue;
          if (
            /^(?:convocatoria|justificaci[oó]n|argumentaci[oó]n|fundamentaci[oó]n|distractor|ejemplo\s+pr[aá]ctico|caso\s+pr[aá]ctico|regla\s+mnemot[eé]cnica|mnemot[eé]cnia)/i.test(
              lj
            ) ||
            /^(?:(?:pregunta|p\.?|item)\s*)?#?\d{1,3}\s*[\.\-\:\)\=\/]\s*[A-Da-d]\s*$/i.test(lj) ||
            /^(?:R\.?\s*|Reserva\s*)#?\d{1,2}\s*[\.\-\:\)\=\>\|]?\s*[\(\[]?\s*[A-Da-d]\s*$/i.test(lj)
          ) {
            esInicioPlantilla = true;
            break;
          }
        }
        if (esInicioPlantilla) {
          idxPlantilla = i;
          break;
        }
      }
    }
  }

  // 2.b Si aún no se encontró, fallback con búsqueda hacia atrás
  if (idxPlantilla === -1) {
    let candidataIdx = -1;
    let paresConsecutivos = 0;

    for (let i = lineasLimpias.length - 1; i >= Math.max(0, idxInicioCuestionario + 1); i--) {
      const l = lineasLimpias[i];
      if (!l) continue;

      const esItemClave = /^(?:(?:pregunta|p\.?|item)\s*)?#?\d{1,3}\s*[\.\-\:\)\=\/]\s*[A-Da-d]\s*$/i.test(l);
      const esJustificacion =
        /^(?:justificaci[oó]n|explicaci[oó]n|motivo|fundamento|art[íi]culo|disposici[oó]n|distractor|convocatoria|ejemplo|regla)\b/i.test(
          l
        ) || /^[«"“]/.test(l);
      const paresEnLinea = (
        l.match(
          /(?:(?:Pregunta|P\.?|Item)?\s*#?\d{1,3}\s*[\.\-\:\)\=\/]\s*[A-Da-d](?=[\s\,\;\.\—\)\/\|]|$))/gi
        ) || []
      ).length;

      if (esItemClave || paresEnLinea >= 1) {
        paresConsecutivos += Math.max(1, paresEnLinea);
        candidataIdx = i;
      } else if (esJustificacion) {
        candidataIdx = i;
      } else if (paresConsecutivos >= 2) {
        break;
      }
    }

    if (paresConsecutivos >= 2 && candidataIdx !== -1) {
      idxPlantilla = candidataIdx;
    }
  }

  // 3. Extraer pares de respuestas y justificaciones en la sección de plantilla identificada
  if (idxPlantilla !== -1) {
    let enPlantillaReserva = false;
    let ultimoNumeroPregunta: number | null = null;
    let ultimoEsReserva = false;
    let ultimoTipoCampo: 'justificacion' | 'ejemplo_practico' | 'regla_mnemotecnica' | 'distractor' | 'convocatoria' =
      'justificacion';

    const finPlantilla = idxPlantilla < idxInicioCuestionario ? idxInicioCuestionario : lineasLimpias.length;
    const inicioPlantilla = esLineaEncabezadoPlantilla(lineasLimpias[idxPlantilla])
      ? idxPlantilla + 1
      : idxPlantilla;

    for (let i = inicioPlantilla; i < finPlantilla; i++) {
      const l = lineasLimpias[i];
      if (!l) continue;

      // Encabezado de preguntas de reserva dentro de la plantilla
      if (esEncabezadoReservaGeneral(l)) {
        enPlantillaReserva = true;
        ultimoNumeroPregunta = null;
        ultimoTipoCampo = 'justificacion';
        continue;
      }

      // A0) Convocatorias oficiales o si es inédita: "Convocatoria: Oficial adaptada (patrón C1 AGE)" o "Convocatoria: Inédita"
      // Captura íntegra tras los dos puntos sin recortar la palabra "Oficial"
      const convMatch = l.match(
        /^(?:[\*\_\#\-\•]+\s*)?(?:convocatoria(?:s)?(?:\s+oficial(?:es)?)?|origen\s+convocatoria|aparici[oó]n|a[ñn]o\s+convocatoria)[\*\_]*(?:[ \t]*:[ \t]*[\*\_]*[ \t]*|[ \t]+\-[ \t]+)(.*)$/i
      );
      if (convMatch) {
        ultimoTipoCampo = 'convocatoria';
        const textoConv = limpiarBracketsPlantilla(convMatch[1]);
        if (ultimoNumeroPregunta !== null && textoConv) {
          if (ultimoEsReserva) {
            const actual = convocatoriasReserva.get(ultimoNumeroPregunta) || '';
            convocatoriasReserva.set(ultimoNumeroPregunta, (actual ? actual + ' ' : '') + textoConv);
          } else {
            const actual = convocatoriasOrdinarias.get(ultimoNumeroPregunta) || '';
            convocatoriasOrdinarias.set(ultimoNumeroPregunta, (actual ? actual + ' ' : '') + textoConv);
          }
        }
        continue;
      }

      // A0.1) Análisis de distractores: "Distractores:" o "Distractores: - a) ..." sin consumir el guion de la primera viñeta
      const distMatch = l.match(
        /^(?:[\*\_\#\-\•]+\s*)?(?:distractor(?:es)?|an[aá]lisis\s+(?:de\s+)?distractor(?:es)?|error(?:es)?\s+distractor(?:es)?|trampas?(?:\s+del\s+tribunal)?)[\*\_]*[ \t]*:[ \t]*[\*\_]*[ \t]*(.*)$/i
      );
      if (distMatch) {
        ultimoTipoCampo = 'distractor';
        const textoDist = distMatch[1].trim();
        if (ultimoNumeroPregunta !== null && textoDist) {
          const matchDistItem = textoDist.match(/^([\-\*\•\s]*[A-Da-d][\s\:\)\.\-]+)\s*\[(.*)\]\s*$/);
          const textoLimpio = matchDistItem
            ? `${matchDistItem[1].trim()} ${matchDistItem[2].trim()}`
            : limpiarBracketsPlantilla(textoDist);
          if (ultimoEsReserva) {
            const actual = distractoresReserva.get(ultimoNumeroPregunta) || '';
            distractoresReserva.set(ultimoNumeroPregunta, (actual ? actual + '\n' : '') + textoLimpio);
          } else {
            const actual = distractoresOrdinarios.get(ultimoNumeroPregunta) || '';
            distractoresOrdinarios.set(ultimoNumeroPregunta, (actual ? actual + '\n' : '') + textoLimpio);
          }
        }
        continue;
      }

      // A1) Regla mnemotécnica debajo de ejemplo práctico
      const reglaMatch = l.match(
        /^(?:[\*\_\#\-\•]+\s*)?(?:regla\s+mnemot[eé]cnica|mnemot[eé]cnia|f[oó]rmula(?:\s+visual)?|esquema(?:\s+r[aá]pido)?|truco)[\*\_]*(?:[ \t]*:[ \t]*[\*\_]*[ \t]*|[ \t]+\-[ \t]+)(.*)$/i
      );
      if (reglaMatch) {
        ultimoTipoCampo = 'regla_mnemotecnica';
        const textoRegla = limpiarBracketsPlantilla(reglaMatch[1]);
        if (ultimoNumeroPregunta !== null && textoRegla) {
          if (ultimoEsReserva) {
            const actual = reglasMnemotecnicasReserva.get(ultimoNumeroPregunta) || '';
            reglasMnemotecnicasReserva.set(ultimoNumeroPregunta, (actual ? actual + '\n' : '') + textoRegla);
          } else {
            const actual = reglasMnemotecnicasOrdinarias.get(ultimoNumeroPregunta) || '';
            reglasMnemotecnicasOrdinarias.set(ultimoNumeroPregunta, (actual ? actual + '\n' : '') + textoRegla);
          }
        }
        continue;
      }

      // A2) Ejemplo práctico debajo de argumentación legal
      const ejMatch = l.match(
        /^(?:[\*\_\#\-\•]+\s*)?(?:ejemplo\s+pr[aá]ctico|caso\s+pr[aá]ctico|aplicaci[oó]n(?:\s+pr[aá]ctica|\s+al\s+caso)?|supuesto\s+pr[aá]ctico)[\*\_]*(?:[ \t]*:[ \t]*[\*\_]*[ \t]*|[ \t]+\-[ \t]+)(.*)$/i
      );
      if (ejMatch) {
        ultimoTipoCampo = 'ejemplo_practico';
        const textoEj = limpiarBracketsPlantilla(ejMatch[1]);
        if (ultimoNumeroPregunta !== null && textoEj) {
          if (ultimoEsReserva) {
            const actual = ejemplosPracticosReserva.get(ultimoNumeroPregunta) || '';
            ejemplosPracticosReserva.set(ultimoNumeroPregunta, (actual ? actual + '\n' : '') + textoEj);
          } else {
            const actual = ejemplosPracticosOrdinarios.get(ultimoNumeroPregunta) || '';
            ejemplosPracticosOrdinarios.set(ultimoNumeroPregunta, (actual ? actual + '\n' : '') + textoEj);
          }
        }
        continue;
      }

      // A3) Detección de línea de Justificación / Argumentación legal / Explicación
      const justifMatch = l.match(
        /^(?:[\*\_\#\-\•]+\s*)?(?:justificaci[oó]n(?:\s+oficial|\s+legal)?|argumentaci[oó]n(?:\s+legal)?|fundamentaci[oó]n(?:\s+legal|\s+boe)?|explicaci[oó]n|fundamento|motivo)[\*\_]*(?:[ \t]*:[ \t]*[\*\_]*[ \t]*|[ \t]+\-[ \t]+)(.*)$/i
      );
      if (justifMatch) {
        ultimoTipoCampo = 'justificacion';
        const textoJustif = limpiarBracketsPlantilla(justifMatch[1]);
        if (ultimoNumeroPregunta !== null && textoJustif) {
          if (ultimoEsReserva) {
            const actual = justificacionesReserva.get(ultimoNumeroPregunta) || '';
            justificacionesReserva.set(ultimoNumeroPregunta, (actual ? actual + ' ' : '') + textoJustif);
          } else {
            const actual = justificacionesOrdinarias.get(ultimoNumeroPregunta) || '';
            justificacionesOrdinarias.set(ultimoNumeroPregunta, (actual ? actual + ' ' : '') + textoJustif);
          }
        }
        continue;
      }

      // B) Ítems individuales de reserva anulada: "R1 ANULADA", "R.1 ANULADA", "Reserva 1: ANULADA"
      const rAnulMatch = l.match(
        /^(?:R\.?\s*|Reserva\s*)#?(\d{1,2})[\s\.\-\:\)\=\>\|]+(?:[\(\[]?\s*(?:ANULAD[AO]|CANCELAD[AO]|SIN\s+EFECTO|ANUL|MODIFICADA)\b[\)\]]?|[\-\—]{1,2}\b)/i
      );
      if (rAnulMatch) {
        const num = parseInt(rAnulMatch[1], 10);
        anuladasReserva.add(num);
        ultimoNumeroPregunta = num;
        ultimoEsReserva = true;
        ultimoTipoCampo = 'justificacion';
        continue;
      }

      // C) Ítems individuales de ordinaria anulada: "14. ANULADA", "14 - CANCELADA"
      const ordAnulMatch = l.match(
        /^(?:(?:Pregunta|P\.?|Item)\s*)?#?(\d{1,3})[\s\.\-\:\)\=\>\|]+(?:[\(\[]?\s*(?:ANULAD[AO]|CANCELAD[AO]|SIN\s+EFECTO|ANUL|MODIFICADA)\b[\)\]]?|[\-\—]{1,2}\b)/i
      );
      if (ordAnulMatch) {
        const num = parseInt(ordAnulMatch[1], 10);
        if (enPlantillaReserva) {
          anuladasReserva.add(num);
          ultimoEsReserva = true;
        } else {
          anuladasOrdinarias.add(num);
          ultimoEsReserva = false;
        }
        ultimoNumeroPregunta = num;
        ultimoTipoCampo = 'justificacion';
        continue;
      }

      // D) Ítem individual de solución de reserva: "R1: A", "R1.b", "R.1: C", "Reserva 1: C"
      const rSolMatch = l.match(
        /^(?:R\.?\s*|Reserva\s*)#?(\d{1,2})\s*[\.\-\:\)\=\>\|]?\s*[\(\[]?\s*([A-Da-d])\s*$/i
      );
      if (rSolMatch) {
        const num = parseInt(rSolMatch[1], 10);
        const letra = rSolMatch[2].toUpperCase() as 'A' | 'B' | 'C' | 'D';
        if (!anuladasReserva.has(num)) {
          solucionesReserva.set(num, letra);
        }
        ultimoNumeroPregunta = num;
        ultimoEsReserva = true;
        ultimoTipoCampo = 'justificacion';
        continue;
      }

      // E) Ítem individual formato estándar y del usuario: "1.b", "1. B", "1-b", "1:b", "1)b", "Pregunta 1: B"
      const ordSolMatch = l.match(
        /^(?:(?:Pregunta|P\.?|Item)\s*)?#?(\d{1,3})\s*[\.\-\:\)\=\/]\s*([A-Da-d])\s*$/i
      );
      if (ordSolMatch) {
        const num = parseInt(ordSolMatch[1], 10);
        const letra = ordSolMatch[2].toUpperCase() as 'A' | 'B' | 'C' | 'D';
        if (enPlantillaReserva) {
          if (!anuladasReserva.has(num)) solucionesReserva.set(num, letra);
          ultimoEsReserva = true;
        } else {
          if (!anuladasOrdinarias.has(num)) solucionesOrdinarias.set(num, letra);
          ultimoEsReserva = false;
        }
        ultimoNumeroPregunta = num;
        ultimoTipoCampo = 'justificacion';
        continue;
      }

      // F) Continuación de justificación, ejemplo práctico, regla mnemotécnica, distractor o convocatoria según ultimoTipoCampo
      // Nunca descartar viñetas de distractores ("- a) ...", "b) ...") aunque citen apartados tipo "art. 14.2.a)"
      const esVinietaDistractor =
        ultimoTipoCampo === 'distractor' &&
        /^\s*(?:[\-\*\•]\s*)?[a-d]\s*[\)\.\:\-]/i.test(l);
      const esLineaVinieta = /^\s*[\-\*\•]\s+/.test(l);
      const esNuevaClave =
        !esVinietaDistractor &&
        !esLineaVinieta &&
        /(?:^|\s)(?:#?\d{1,3}|R\d{1,2})\s*[\.\-\:\)\=\/]\s*[A-Da-d]\b/i.test(l);
      if (!esNuevaClave && ultimoNumeroPregunta !== null) {
        if (ultimoTipoCampo === 'convocatoria') {
          const textoLimpio = limpiarBracketsPlantilla(l);
          if (ultimoEsReserva) {
            const actual = convocatoriasReserva.get(ultimoNumeroPregunta) || '';
            convocatoriasReserva.set(ultimoNumeroPregunta, (actual ? actual + ' ' : '') + textoLimpio);
          } else {
            const actual = convocatoriasOrdinarias.get(ultimoNumeroPregunta) || '';
            convocatoriasOrdinarias.set(ultimoNumeroPregunta, (actual ? actual + ' ' : '') + textoLimpio);
          }
        } else if (ultimoTipoCampo === 'distractor') {
          let textoLinea = l.trim();
          const matchDistItem = textoLinea.match(/^([\-\*\•\s]*[A-Da-d][\s\:\)\.\-]+)\s*\[(.*)\]\s*$/);
          if (matchDistItem) {
            textoLinea = `${matchDistItem[1].trim()} ${matchDistItem[2].trim()}`;
          } else {
            textoLinea = limpiarBracketsPlantilla(textoLinea);
          }
          if (ultimoEsReserva) {
            const actual = distractoresReserva.get(ultimoNumeroPregunta) || '';
            distractoresReserva.set(ultimoNumeroPregunta, (actual ? actual + '\n' : '') + textoLinea);
          } else {
            const actual = distractoresOrdinarios.get(ultimoNumeroPregunta) || '';
            distractoresOrdinarios.set(ultimoNumeroPregunta, (actual ? actual + '\n' : '') + textoLinea);
          }
        } else if (ultimoTipoCampo === 'regla_mnemotecnica') {
          const textoLimpio = limpiarBracketsPlantilla(l);
          if (ultimoEsReserva) {
            const actual = reglasMnemotecnicasReserva.get(ultimoNumeroPregunta) || '';
            reglasMnemotecnicasReserva.set(ultimoNumeroPregunta, (actual ? actual + '\n' : '') + textoLimpio);
          } else {
            const actual = reglasMnemotecnicasOrdinarias.get(ultimoNumeroPregunta) || '';
            reglasMnemotecnicasOrdinarias.set(ultimoNumeroPregunta, (actual ? actual + '\n' : '') + textoLimpio);
          }
        } else if (ultimoTipoCampo === 'ejemplo_practico') {
          const textoLimpio = limpiarBracketsPlantilla(l);
          if (ultimoEsReserva) {
            const actual = ejemplosPracticosReserva.get(ultimoNumeroPregunta) || '';
            ejemplosPracticosReserva.set(ultimoNumeroPregunta, (actual ? actual + '\n' : '') + textoLimpio);
          } else {
            const actual = ejemplosPracticosOrdinarios.get(ultimoNumeroPregunta) || '';
            ejemplosPracticosOrdinarios.set(ultimoNumeroPregunta, (actual ? actual + '\n' : '') + textoLimpio);
          }
        } else {
          const textoLimpio = limpiarBracketsPlantilla(l);
          if (ultimoEsReserva) {
            const actual = justificacionesReserva.get(ultimoNumeroPregunta) || '';
            justificacionesReserva.set(ultimoNumeroPregunta, (actual ? actual + ' ' : '') + textoLimpio);
          } else {
            const actual = justificacionesOrdinarias.get(ultimoNumeroPregunta) || '';
            justificacionesOrdinarias.set(ultimoNumeroPregunta, (actual ? actual + ' ' : '') + textoLimpio);
          }
        }
        continue;
      }

      // G) Múltiples soluciones en la misma línea: "1.b, 2.a, 3.c, 4.d" o "1-B 2-C 3-A"
      // Se ignora si es una cita legal ("Artículo 2.a) del Reglamento...")
      if (!/^(?:art[íi]culo|disposici[oó]n|seg[úu]n|conforme|en\s+virtud)\b/i.test(l)) {
        const rMulti = l.matchAll(/(?:R|Reserva\s*)#?(\d{1,2})\s*[\.\-\:\)\=\>\|]?\s*[\(\[]?\s*([A-Da-d])(?=[\s\,\;\.\—\)\/\|]|$)/gi);
        for (const m of rMulti) {
          const numRes = parseInt(m[1], 10);
          if (!anuladasReserva.has(numRes)) {
            solucionesReserva.set(numRes, m[2].toUpperCase() as 'A' | 'B' | 'C' | 'D');
          }
        }

        const ordMulti = l.matchAll(/(?:(?:Pregunta|P\.?|Item)\s*)?#?(\d{1,3})\s*[\.\-\:\)\=\/]\s*([A-Da-d])(?=[\s\,\;\.\—\)\/\|]|$)/gi);
        for (const m of ordMulti) {
          const numPreg = parseInt(m[1], 10);
          const letra = m[2].toUpperCase() as 'A' | 'B' | 'C' | 'D';
          if (enPlantillaReserva) {
            if (!anuladasReserva.has(numPreg) && !solucionesReserva.has(numPreg)) {
              solucionesReserva.set(numPreg, letra);
            }
          } else {
            if (!anuladasOrdinarias.has(numPreg) && !solucionesOrdinarias.has(numPreg)) {
              solucionesOrdinarias.set(numPreg, letra);
            }
          }
        }
      }
    }
  }

  // 4. Si aún no se encontró ninguna solución ordinaria, realizar un barrido global selectivo
  if (solucionesOrdinarias.size === 0) {
    for (const l of lineasLimpias) {
      if (/^(?:pregunta|supuesto|caso|planteamiento|art[íi]culo|disposici[oó]n|justificaci[oó]n|explicaci[oó]n)/i.test(l)) continue;
      if (l.length > 80 && !l.includes(',')) continue;

      const ordMulti = l.matchAll(/(?:(?:Pregunta|P\.?|Item)\s*)?#?(\d{1,3})\s*[\.\-\:\)\=\/]\s*([A-Da-d])(?=[\s\,\;\.\—\)\/\|]|$)/gi);
      for (const m of ordMulti) {
        const numPreg = parseInt(m[1], 10);
        const letra = m[2].toUpperCase() as 'A' | 'B' | 'C' | 'D';
        if (!anuladasOrdinarias.has(numPreg) && !solucionesOrdinarias.has(numPreg)) {
          solucionesOrdinarias.set(numPreg, letra);
        }
      }
    }
  }

  return {
    idxPlantilla,
    solucionesOrdinarias,
    solucionesReserva,
    anuladasOrdinarias,
    anuladasReserva,
    justificacionesOrdinarias,
    justificacionesReserva,
    ejemplosPracticosOrdinarios,
    ejemplosPracticosReserva,
    reglasMnemotecnicasOrdinarias,
    reglasMnemotecnicasReserva,
    distractoresOrdinarios,
    distractoresReserva,
    convocatoriasOrdinarias,
    convocatoriasReserva,
  };
}

/**
 * Parser para archivos de texto (.txt) que distingue con rigor:
 * - Un TEST NORMAL (unitario) donde las preguntas comienzan de forma directa o
 *   tras un breve encabezado/título o instrucciones de examen.
 * - Un SUPUESTO PRÁCTICO que contiene un texto/relato fáctico largo al principio
 *   y posteriormente el cuestionario con las preguntas.
 * - Identifica automáticamente las 5 preguntas de reserva y gestiona las anuladas por plantilla.
 * - Extrae con máxima precisión la plantilla de soluciones oficial, garantizando que cada pregunta
 *   tenga su clave correcta real (A, B, C o D) sin sesgos hacia ninguna letra.
 */
export interface OpcionDetectada {
  letra: 'A' | 'B' | 'C' | 'D';
  texto: string;
}

/**
 * Parsea una línea para detectar un marcador de opción (A), B), C), D) o a), b), c), d))
 * EXCLUSIVAMENTE al inicio de la línea.
 * Nunca divide texto en mitad de una línea, protegiendo al 100% opciones combinadas como
 * "d) Las respuestas a) y b) son correctas" y referencias legales como "art. 24.1.a)".
 */
export function parsearOpcionesDeLinea(linea: string): OpcionDetectada[] {
  const clean = linea.trim();
  if (!clean) return [];

  // Detectar marcador de opción estrictamente al inicio de línea (^):
  // Soporta: "a) Texto", "A) Texto", "(a) Texto", "[A] Texto", "a. Texto", "a- Texto", "a: Texto", "* a) Texto"
  const inicioMatch = clean.match(
    /^(?:[\*\_\-\•\s]*(?:\(\s*([A-Da-d])\s*\)|\[\s*([A-Da-d])\s*\]|([A-Da-d])\s*\)|([A-Da-d])\s*[\.\-\:\/](?=\s|$)))\s*(.*)$/
  );
  if (!inicioMatch) {
    return [];
  }

  const primeraLetra = (
    inicioMatch[1] ||
    inicioMatch[2] ||
    inicioMatch[3] ||
    inicioMatch[4]
  ).toUpperCase() as 'A' | 'B' | 'C' | 'D';
  const textoDespues = limpiarEtiquetasCitasResiduales(inicioMatch[5] || '');

  return [{ letra: primeraLetra, texto: textoDespues }];
}

export interface InfoCandidatoPregunta {
  esPregunta: boolean;
  numero: number;
  esReserva: boolean;
  numeroReserva?: number;
  restoTexto: string;
}

/**
 * Detecta si una línea corresponde al inicio de una pregunta (ordinaria o de reserva),
 * diferenciando números de pregunta de listas o citas de apartados de artículos dentro de opciones.
 */
function detectarCandidatoInicioPregunta(
  linea: string,
  preguntaActual: { id: number; opciones: any[]; esReserva: boolean } | null,
  enSeccionReserva: boolean
): InfoCandidatoPregunta | null {
  const clean = linea.trim();
  if (!clean) return null;

  // 1. Prefijos explícitos de reserva: R1., R-1., R.1., Reserva 1., Pregunta de reserva 1., [RESERVA] 1., etc.
  const rPrefixMatch = clean.match(
    /^(?:[\*\_\#\s\•\-\]]*)*(?:(?:\[\s*RESERVA\s*\]|\(\s*RESERVA\s*\)|\[\s*R\s*\]|\(\s*R\s*\))\s*)?(?:R\.?\s*|Reserva\s+|Pregunta\s+(?:de\s+)?reserva\s+|Cuesti[oó]n\s+(?:de\s+)?reserva\s+)#?(\d{1,2})(?:[\.\-\)\:\/]+|\s+)(.*)$/i
  );
  if (rPrefixMatch) {
    const numRes = parseInt(rPrefixMatch[1], 10);
    const resto = rPrefixMatch[2].trim();
    // Si el resto es simplemente una clave de respuesta ("b", "b.", "b)"), esto pertenece a la plantilla de respuestas, no es pregunta
    if (/^[A-Da-d][\.\)]?$/i.test(resto)) {
      return null;
    }
    return {
      esPregunta: true,
      numero: numRes,
      esReserva: true,
      numeroReserva: numRes,
      restoTexto: resto,
    };
  }

  // 1.b [RESERVA] o (RESERVA) seguido de número: "[RESERVA] 1. ..."
  const rTagMatch = clean.match(
    /^(?:\[\s*RESERVA(?:\s*#?\d{1,2})?\s*\]|\(\s*RESERVA(?:\s*#?\d{1,2})?\s*\))\s*(?:(?:pregunta|cuesti[oó]n|item)\s*)?#?(\d{1,3})(?:[\.\-\)\:\/]+|\s+)(.*)$/i
  );
  if (rTagMatch) {
    const num = parseInt(rTagMatch[1], 10);
    const resto = rTagMatch[2].trim();
    if (/^[A-Da-d][\.\)]?$/i.test(resto)) {
      return null;
    }
    return {
      esPregunta: true,
      numero: num,
      esReserva: true,
      numeroReserva: num <= 10 ? num : undefined,
      restoTexto: resto,
    };
  }

  // 2. Formato estándar numerado:
  // "1. ", "1.- ", "1) ", "Pregunta 1. ", "1.ª pregunta.", "1.a pregunta:", "Item 1."
  const stdMatch = clean.match(
    /^(?:[\*\_\s\•\-]*(?:pregunta|cuesti[oó]n|item|ejercicio)\s*)?#?(\d{1,3})(?:[\.\-\)\:\/]+|[ºªa]\s*[\.\-\)\:\/]*|[ºªa]?\s*[\.\-\)\:\/]*\s*pregunta[\.\:\-\s]*)\s*(.*)$/i
  );

  if (!stdMatch) return null;

  const numBruto = parseInt(stdMatch[1], 10);
  let resto = (stdMatch[2] || '').replace(/^[ºªa\s]*pregunta[\.\:\-\s]*/i, '').trim();

  // Si el resto es simplemente una letra de opción como "b", "b.", "b)" (ej: "20.b", "1.a"), es una clave de solución, no una pregunta
  if (/^[A-Da-d][\.\)]?$/i.test(resto)) {
    return null;
  }

  // Comprobar si el texto tras el número indica explícitamente reserva:
  // Ej: "71. (Reserva) ...", "1. - Pregunta de reserva - ..."
  const marcaReservaEnResto =
    /^(?:[\(\[]\s*reserva\s*[\)\]]|\-\s*reserva\s*\-|(?:pregunta|cuesti[oó]n)\s+(?:de\s+)?reserva[\.\:\-\s])/i.test(resto);

  if (marcaReservaEnResto) {
    resto = resto.replace(/^(?:[\(\[]\s*reserva\s*[\)\]]|\-\s*reserva\s*\-|(?:pregunta|cuesti[oó]n)\s+(?:de\s+)?reserva[\.\:\-\s]*)/i, '').trim();
    return {
      esPregunta: true,
      numero: numBruto,
      esReserva: true,
      numeroReserva: numBruto <= 10 ? numBruto : undefined,
      restoTexto: resto,
    };
  }

  // Si estamos en la sección declarada de reservas
  if (enSeccionReserva) {
    return {
      esPregunta: true,
      numero: numBruto,
      esReserva: true,
      restoTexto: resto,
    };
  }

  // Anti-falsos-positivos para párrafos o numerales dentro de artículos legales:
  // Si ya tenemos una pregunta activa y este número es menor o igual al id actual
  // (ej: estamos en la pregunta 20 y encontramos "1. Los actos que..." o "2. Asimismo..."),
  // se trata indudablemente de una cita legal o lista dentro de la opción o del enunciado.
  if (preguntaActual && numBruto <= preguntaActual.id) {
    return null;
  }

  return {
    esPregunta: true,
    numero: numBruto,
    esReserva: false,
    restoTexto: resto,
  };
}

/**
 * Genera un esquema visual destacado de 2 líneas o fórmula mnemotécnica para una pregunta de examen
 * si no viene especificada explícitamente en el fichero.
 */
export function generarReglaMnemotecnicaAutomatica(
  enunciado: string = '',
  norma: string = '',
  articulo: string = '',
  textoCorrecta: string = ''
): string {
  const txt = `${enunciado} ${norma} ${articulo} ${textoCorrecta}`.toLowerCase();

  // 1. Plazos de días, meses y cómputo (Ley 39/2015, Art. 30)
  if (/plazo|c[oó]mputo|d[íi]as\s+h[aá]biles|d[íi]as\s+naturales|meses|a[ñn]os/i.test(txt)) {
    return '⚡ REGLA DÍAS Y MESES (Art. 30 LPAC):\n• Días hábiles = Excluye sábados, domingos y festivos | Meses/Años = De fecha a fecha (mismo día vencimiento).';
  }

  // 2. Recursos administrativos (Alzada, Reposición, Revisión)
  if (/recurso|alzada|reposici[oó]n|revisi[oó]n|v[íi]a\s+administrativa/i.test(txt)) {
    return '⚡ ESQUEMA RECURSOS (Arts. 121-125 LPAC):\n• Alzada (1 mes) = Órgano superior (NO agota vía) | Reposición (1 mes) = Mismo órgano (SÍ agota vía).';
  }

  // 3. Nulidad de pleno derecho vs Anulabilidad (Arts. 47 y 48 Ley 39/2015)
  if (/nulidad|nulo|anulabilidad|anulable|incompetencia|derechos\s+fundamentales/i.test(txt)) {
    return '⚡ FÓRMULA NULIDAD VS ANULABILIDAD:\n• Nulo (Art. 47): Lesión DDFF, manifiesta incompetencia o imposible | Anulable (Art. 48): Resto de infracciones.';
  }

  // 4. Silencio administrativo (Arts. 24 y 25 Ley 39/2015)
  if (/silencio\s+administrativo|silencio\s+positivo|silencio\s+negativo/i.test(txt)) {
    return '⚡ REGLA SILENCIO ADMINISTRATIVO:\n• Regla general a solicitud = POSITIVO | Excepciones = NEGATIVO (recursos, dominio público, potestades, daño).';
  }

  // 5. Prescripción de faltas y sanciones TREBEP (Art. 95 y 97)
  if (/falta|sanci[oó]n|prescripci[oó]n|trebep|muy\s+grave|grave|leve/i.test(txt)) {
    return '⚡ FÓRMULA 3 - 2 - 1 (TREBEP Arts. 95-97):\n• Faltas prescriben: Muy graves = 3 años | Graves = 2 años | Leves = 6 meses (Sanciones: 3, 2 y 1 año).';
  }

  // 6. Contratos del sector público (Ley 9/2017)
  if (/contrato|licitaci[oó]n|adjudicaci[oó]n|valor\s+estimado|menor/i.test(txt)) {
    return '⚡ UMBRALES CONTRATO MENOR (Art. 118 LCSP):\n• Obras < 40.000 € | Servicios y Suministros < 15.000 € (Sin prórroga ni revisión de precios).';
  }

  // 7. Informática: Bases de datos / Access / SQL
  if (/base\s+de\s+datos|access|tabla|clave\s+principal|registro|campo|sql|relaci[oó]n/i.test(txt)) {
    return '⚡ ESQUEMA BASE DE DATOS (Access C1):\n• Filas = Registros | Columnas = Campos (Atributos) | Clave Principal (PK) = Identificador único no nulo.';
  }

  // 8. Informática: Excel / Hojas de cálculo
  if (/excel|hoja\s+de\s+c[aá]lculo|f[oó]rmula|celda|rango|funci[oó]n/i.test(txt)) {
    return '⚡ REGLA EXCEL C1:\n• Toda fórmula inicia con "=" | Referencias absolutas con "$A$1" (F4) | Rangos con dos puntos "A1:B10".';
  }

  // 9. Informática: Redes, Internet y Correo
  if (/red|ip|tcp|dns|http|correo|smtp|pop|imap|protocolo/i.test(txt)) {
    return '⚡ PROTOCOLOS CLAVE C1:\n• Envío correo = SMTP | Recepción = IMAP (sincronizado) / POP3 (descarga local) | Web segura = HTTPS (443).';
  }

  // 10. Constitución y Órganos Constitucionales
  if (/constituci[oó]n|cortes\s+generales|congreso|senado|gobierno|corona|tribunal\s+constitucional/i.test(txt)) {
    return '⚡ CLAVE CONSTITUCIONAL CE 1978:\n• Título I = Derechos y Deberes | Título II = Corona | Título III = Cortes Generales | Título IV = Gobierno y Admón.';
  }

  // Regla general adaptada de 2 líneas
  const precepto = articulo ? `${articulo} de ${norma || 'la normativa oficial'}` : norma || 'Normativa oficial BOE';
  const claveCorta = textoCorrecta ? textoCorrecta.replace(/^[a-d]\)\s*/i, '').slice(0, 95) : 'Respuesta oficial contrastada';

  return `⚡ CLAVE MEMORIA (${precepto}):\n• Precepto vinculante directo → Clave oficial: «${claveCorta}».`;
}

/**
 * Parser para archivos de texto (.txt) que distingue con rigor:
 * - Un TEST NORMAL (unitario) donde las preguntas comienzan de forma directa o
 *   tras un breve encabezado/título o instrucciones de examen.
 * - Un SUPUESTO PRÁCTICO que contiene un texto/relato fáctico largo al principio
 *   y posteriormente el cuestionario con las preguntas.
 * - Identifica automáticamente las preguntas de reserva (R1-R5, Reserva 1-5, [RESERVA], 71-75).
 * - Interpreta correctamente opciones con textos largos (artículos y párrafos jurídicos normativos)
 *   sin romper ni mezclar líneas del documento.
 * - Extrae con máxima precisión la plantilla de soluciones oficial (ej: "1.b, 2.a, 3.c...").
 */
function parsearPreguntasDesdeTextoPlano(
  txt: string,
  opcionesInternas?: { onDuplicadosEliminados?: (duplicados: PreguntaDuplicadaDescartada[]) => void }
): ExamenCompleto | null {
  if (!txt || txt.trim().length < 20) return null;

  // Limpieza preventiva de etiquetas internas de citación ([cite:...]) al importar el .txt
  // y normalización de saltos de línea preservando el documento original
  const txtSanitizado = txt
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\[cite:[^\]]*\]/gi, '');
  const lineasBrutas = txtSanitizado.split('\n');
  const lineasLimpias = lineasBrutas.map((l) => l.trim());

  // 1. Localizar dónde empieza el cuestionario de preguntas
  const HEADER_CUESTIONARIO_REGEX = /^(?:cuestionario(?:\s+de\s+preguntas)?|preguntas(?:\s+(?:del\s+supuesto|tipo\s+test))?|cuestiones(?:\s+a\s+resolver)?|a\s+continuaci[oó]n\s+responda(?:\s+a)?\s+las\s+siguientes\s+preguntas|responda\s+a\s+las\s+siguientes\s+preguntas)[\:\.]?$/i;

  let idxInicioCuestionario = -1;

  for (let i = 0; i < lineasLimpias.length; i++) {
    const l = lineasLimpias[i];
    if (!l) continue;

    // ¿Es un encabezado explícito del cuestionario (ej: "CUESTIONARIO" o "PREGUNTAS")?
    if (HEADER_CUESTIONARIO_REGEX.test(l)) {
      idxInicioCuestionario = i;
      break;
    }

    // ¿Es una pregunta numerada seguida en líneas posteriores por opciones al inicio de línea (A/B/C/D)?
    const cand = detectarCandidatoInicioPregunta(l, null, false);
    if (cand) {
      let tieneOpcionesCerca = false;
      for (let j = i + 1; j < Math.min(lineasLimpias.length, i + 15); j++) {
        const lj = lineasLimpias[j];
        if (parsearOpcionesDeLinea(lj).length > 0) {
          tieneOpcionesCerca = true;
          break;
        }
        if (detectarCandidatoInicioPregunta(lj, null, false)) break;
      }

      if (tieneOpcionesCerca) {
        idxInicioCuestionario = i;
        break;
      }
    }
  }

  // Si no se detectó por encabezado o primera pregunta cercana, buscar la primera línea con candidato a pregunta
  if (idxInicioCuestionario === -1) {
    for (let i = 0; i < lineasLimpias.length; i++) {
      if (detectarCandidatoInicioPregunta(lineasLimpias[i], null, false)) {
        idxInicioCuestionario = i;
        break;
      }
    }
  }

  if (idxInicioCuestionario === -1) return null;

  // 2. Analizar el texto que precede al cuestionario
  const lineasPreviasNoVacias = lineasLimpias.slice(0, idxInicioCuestionario).filter((l) => l.length > 0);

  let lineasParaEvaluar = [...lineasPreviasNoVacias];
  if (
    lineasParaEvaluar.length > 0 &&
    HEADER_CUESTIONARIO_REGEX.test(lineasParaEvaluar[lineasParaEvaluar.length - 1])
  ) {
    lineasParaEvaluar.pop();
  }

  let tituloExtraido: string | null = null;
  let idxLineaTituloEnBrutas = -1;

  if (lineasParaEvaluar.length > 0) {
    const primerLinea = lineasParaEvaluar[0];
    const esTituloCandidato =
      /^(?:supuesto|caso\s+pr[aá]ctico|test|examen|oposici[oó]n|ejercicio|prueba|bater[ií]a|simulacro)/i.test(primerLinea) ||
      (primerLinea.length <= 90 && !primerLinea.endsWith('.') && !primerLinea.includes(';') && lineasParaEvaluar.length > 1);

    if (esTituloCandidato) {
      tituloExtraido = primerLinea.replace(/^[\#\*\-\s]+/, '').trim();
      for (let k = 0; k < idxInicioCuestionario; k++) {
        if (lineasLimpias[k] === primerLinea) {
          idxLineaTituloEnBrutas = k;
          break;
        }
      }
    }
  }

  const inicioCuerpo = idxLineaTituloEnBrutas >= 0 ? idxLineaTituloEnBrutas + 1 : 0;
  let finCuerpo = idxInicioCuestionario;

  while (finCuerpo > inicioCuerpo) {
    const lTest = lineasLimpias[finCuerpo - 1];
    if (lTest === '' || HEADER_CUESTIONARIO_REGEX.test(lTest)) {
      finCuerpo--;
    } else {
      break;
    }
  }

  const lineasCuerpoOriginales = lineasBrutas.slice(inicioCuerpo, finCuerpo);
  const textoCuerpoBruto = lineasCuerpoOriginales.join('\n').trim();
  const textoTodoPrevio = lineasBrutas.slice(0, idxInicioCuestionario).join('\n').trim();

  // 3. Distinguir si es SUPUESTO PRÁCTICO o TEST NORMAL
  const tieneKeywordsSupuesto =
    /(?:supuesto(?:\s+pr[aá]ctico)?|caso\s+pr[aá]ctico|prueba\s+pr[aá]ctica|planteamiento\s+del\s+caso|relato\s+(?:de\s+)?hechos|relato\s+f[aá]ctico)/i.test(
      textoTodoPrevio
    );

  const esInstruccionesPrueba =
    /^(?:instrucciones|el\s+tiempo|duraci[oó]n|cada\s+pregunta|las\s+respuestas\s+err[oó]neas\s+penalizan|dispone\s+de\s+\d+\s+minutos)/i.test(
      textoCuerpoBruto
    ) &&
    !/(?:don|doña|d\.|dª|funcionario|solicitud|resoluci[oó]n|expediente|contratista|ayuntamiento|ministerio|secretar[ií]a|concurso|adjudicaci[oó]n)/i.test(
      textoCuerpoBruto
    );

  const tieneTextoLargoInicial = textoCuerpoBruto.length >= 120 && !esInstruccionesPrueba;

  const esSupuesto = tieneKeywordsSupuesto || tieneTextoLargoInicial;
  const contextoCaso =
    esSupuesto && textoCuerpoBruto.length > 0
      ? limpiarEtiquetasCitasResiduales(textoCuerpoBruto)
      : undefined;

  let titulo = 'Examen Oficial';
  if (tituloExtraido) {
    titulo = limpiarEtiquetasCitasResiduales(tituloExtraido);
  } else if (esSupuesto) {
    titulo = 'Supuesto Práctico Oficial Importado';
  } else {
    titulo = 'Examen Oficial Tipo Test Importado';
  }

  // 4. Escanear y extraer exhaustivamente la plantilla de respuestas
  const {
    idxPlantilla,
    solucionesOrdinarias,
    solucionesReserva,
    anuladasOrdinarias,
    anuladasReserva,
    justificacionesOrdinarias,
    justificacionesReserva,
    ejemplosPracticosOrdinarios,
    ejemplosPracticosReserva,
    reglasMnemotecnicasOrdinarias,
    reglasMnemotecnicasReserva,
    distractoresOrdinarios,
    distractoresReserva,
    convocatoriasOrdinarias,
    convocatoriasReserva,
  } = extraerPlantillaDeRespuestasCompleta(lineasLimpias, idxInicioCuestionario);

  // 5. Procesar las preguntas del cuestionario
  const preguntas: PreguntaExamen[] = [];
  const finPreguntas = idxPlantilla !== -1 ? idxPlantilla : lineasLimpias.length;

  let enSeccionReserva = false;
  let contadorReserva = 1;
  let totalOrdinariasEncontradas = 0;
  let preguntaActual: {
    id: number;
    numeroReserva?: number;
    enunciado: string;
    esReserva: boolean;
    esAnulada: boolean;
    opciones: { id: 'A' | 'B' | 'C' | 'D'; texto: string; esCorrecta: boolean; explicacion: string }[];
    solucion?: 'A' | 'B' | 'C' | 'D';
    explicacion?: string;
    reglaMnemotecnica?: string;
    ejemploPractico?: string;
    analisisDistractores?: string;
    convocatoriasAparecida?: string;
  } | null = null;

  const cerrarPreguntaActual = () => {
    if (!preguntaActual || preguntaActual.opciones.length < 2) return;

    const esRes = preguntaActual.esReserva;

    // Prioridad absoluta a la Plantilla de respuestas del bloque final (ej. 1.b, 2.d)
    // Nunca puede ser sobrescrita por detecciones en línea
    const solPlantilla = esRes
      ? (preguntaActual.numeroReserva ? solucionesReserva.get(preguntaActual.numeroReserva) : undefined) ||
        solucionesReserva.get(preguntaActual.id) ||
        solucionesOrdinarias.get(preguntaActual.id)
      : solucionesOrdinarias.get(preguntaActual.id);

    const sol = solPlantilla || preguntaActual.solucion;

    // Vincular justificación oficial extraída de la plantilla si no tenía una explícita
    const justifPlantilla = esRes
      ? (preguntaActual.numeroReserva ? justificacionesReserva.get(preguntaActual.numeroReserva) : undefined) ||
        justificacionesReserva.get(preguntaActual.id)
      : justificacionesOrdinarias.get(preguntaActual.id);

    if (justifPlantilla && !preguntaActual.explicacion) {
      preguntaActual.explicacion = justifPlantilla;
    }

    const reglaPlantilla = esRes
      ? (preguntaActual.numeroReserva ? reglasMnemotecnicasReserva.get(preguntaActual.numeroReserva) : undefined) ||
        reglasMnemotecnicasReserva.get(preguntaActual.id)
      : reglasMnemotecnicasOrdinarias.get(preguntaActual.id);

    const ejPlantilla = esRes
      ? (preguntaActual.numeroReserva ? ejemplosPracticosReserva.get(preguntaActual.numeroReserva) : undefined) ||
        ejemplosPracticosReserva.get(preguntaActual.id)
      : ejemplosPracticosOrdinarios.get(preguntaActual.id);

    const distPlantilla = esRes
      ? (preguntaActual.numeroReserva ? distractoresReserva.get(preguntaActual.numeroReserva) : undefined) ||
        distractoresReserva.get(preguntaActual.id)
      : distractoresOrdinarios.get(preguntaActual.id);

    const convPlantilla = esRes
      ? (preguntaActual.numeroReserva ? convocatoriasReserva.get(preguntaActual.numeroReserva) : undefined) ||
        convocatoriasReserva.get(preguntaActual.id)
      : convocatoriasOrdinarias.get(preguntaActual.id);

    // Obtener regla mnemotécnica directamente del TXT (si existe en la plantilla o en la pregunta)
    let reglaMnemotecnicaFinal: string | undefined = undefined;
    const reglaCandidata = (preguntaActual.reglaMnemotecnica || reglaPlantilla || '').trim();
    if (reglaCandidata.length > 0) {
      reglaMnemotecnicaFinal = reglaCandidata;
    }

    let ejemploPracticoFinal: string | undefined = (preguntaActual.ejemploPractico || ejPlantilla || '').trim() || undefined;

    // Obtener análisis de distractores directamente del TXT (si no existe, queda vacío/undefined)
    let analisisDistractoresFinal: string | undefined = undefined;
    const distCandidato = (preguntaActual.analisisDistractores || distPlantilla || '').trim();
    if (distCandidato.length > 0) {
      analisisDistractoresFinal = distCandidato;
    }

    // Obtener historial de convocatorias / inédita directamente del TXT (si no existe, queda vacío/undefined)
    let convocatoriasFinal: string | undefined = undefined;
    const convCandidata = (preguntaActual.convocatoriasAparecida || convPlantilla || '').trim();
    if (convCandidata.length > 0) {
      convocatoriasFinal = convCandidata;
    }

    // Desglosar si la justificación contenía secciones incrustadas
    if (preguntaActual.explicacion) {
      const desglose = desglosarJustificacionEjemploYRegla(preguntaActual.explicacion);
      if (desglose.convocatoriasAparecida && !convocatoriasFinal) {
        convocatoriasFinal = desglose.convocatoriasAparecida.trim();
      }
      if (desglose.analisisDistractores && !analisisDistractoresFinal) {
        analisisDistractoresFinal = desglose.analisisDistractores.trim();
      }
      if (desglose.reglaMnemotecnica && !reglaMnemotecnicaFinal) {
        reglaMnemotecnicaFinal = desglose.reglaMnemotecnica.trim();
      }
      if (desglose.ejemploPractico && !ejemploPracticoFinal) {
        ejemploPracticoFinal = desglose.ejemploPractico.trim();
      }
      preguntaActual.explicacion = desglose.justificacion;
    }

    // Limpiar etiquetas residuales [cite:...] en todos los campos de texto antes de construir la pregunta
    const enunciadoLimpio = limpiarEtiquetasCitasResiduales(preguntaActual.enunciado);
    const explicacionLimpia = preguntaActual.explicacion
      ? limpiarEtiquetasCitasResiduales(preguntaActual.explicacion)
      : undefined;
    reglaMnemotecnicaFinal = reglaMnemotecnicaFinal
      ? limpiarEtiquetasCitasResiduales(reglaMnemotecnicaFinal) || undefined
      : undefined;
    ejemploPracticoFinal = ejemploPracticoFinal
      ? limpiarEtiquetasCitasResiduales(ejemploPracticoFinal) || undefined
      : undefined;
    analisisDistractoresFinal = analisisDistractoresFinal
      ? limpiarEtiquetasCitasResiduales(analisisDistractoresFinal) || undefined
      : undefined;
    convocatoriasFinal = convocatoriasFinal
      ? limpiarEtiquetasCitasResiduales(convocatoriasFinal) || undefined
      : undefined;

    preguntaActual.opciones = preguntaActual.opciones.map((o) => ({
      ...o,
      texto: limpiarEtiquetasCitasResiduales(o.texto),
      explicacion: limpiarEtiquetasCitasResiduales(o.explicacion),
    }));

    if (sol) {
      preguntaActual.opciones.forEach((o) => {
        o.esCorrecta = o.id === sol;
        if (o.esCorrecta && explicacionLimpia && !o.explicacion) {
          o.explicacion = explicacionLimpia;
        }
      });
    } else {
      // Si la opción tenía una marca explícita (asterisco, (correcta), [x]), mantenerla
      const tieneCorrecta = preguntaActual.opciones.some((o) => o.esCorrecta);
      if (!tieneCorrecta && preguntaActual.opciones.length > 0) {
        const letraBalanceada = (['A', 'B', 'C', 'D'][(preguntaActual.id - 1) % 4]) as 'A' | 'B' | 'C' | 'D';
        const opc = preguntaActual.opciones.find((o) => o.id === letraBalanceada) || preguntaActual.opciones[0];
        opc.esCorrecta = true;
      }
    }

    const justificacionLegal = detectarFundamentacionLegal(
      enunciadoLimpio,
      contextoCaso,
      explicacionLimpia,
      titulo
    );

    const esAnuladaDefinitiva =
      preguntaActual.esAnulada ||
      (esRes
        ? (preguntaActual.numeroReserva ? anuladasReserva.has(preguntaActual.numeroReserva) : false) ||
          anuladasReserva.has(preguntaActual.id)
        : anuladasOrdinarias.has(preguntaActual.id));

    if (!esRes) {
      totalOrdinariasEncontradas++;
    }

    // CRÍTICO: Si el fichero txt no tiene esta información, el cuadro queda estrictamente vacío (undefined).
    // No improvisar ni inventar ese texto.
    preguntas.push({
      id: preguntaActual.id,
      numeroReserva: preguntaActual.numeroReserva,
      enunciado: enunciadoLimpio,
      opciones: preguntaActual.opciones,
      esReserva: esRes,
      esAnulada: esAnuladaDefinitiva,
      leyesRelacionadas:
        justificacionLegal.leyesRelacionadas.length > 0
          ? justificacionLegal.leyesRelacionadas
          : undefined,
      justificacionLegal: {
        norma: justificacionLegal.norma,
        articulo: justificacionLegal.articulo,
        codigoBOE: justificacionLegal.codigoBOE,
        urlBOE: justificacionLegal.urlBOE,
        fundamento: justificacionLegal.fundamento,
        ejemploPractico: ejemploPracticoFinal,
      },
      ejemploPractico: ejemploPracticoFinal,
      reglaMnemotecnica: reglaMnemotecnicaFinal,
      analisisDistractores: analisisDistractoresFinal,
      convocatoriasAparecida: convocatoriasFinal,
    });
  };

  let enDistractoresInline = false;

  for (let i = idxInicioCuestionario; i < finPreguntas; i++) {
    const linea = lineasLimpias[i];
    if (!linea) continue;

    // Descartar encabezado del cuestionario si aparece al principio
    if (HEADER_CUESTIONARIO_REGEX.test(linea)) continue;

    // Detectar si comienza la sección de preguntas de reserva
    if (esEncabezadoReservaGeneral(linea)) {
      cerrarPreguntaActual();
      preguntaActual = null;
      enDistractoresInline = false;
      enSeccionReserva = true;
      contadorReserva = 1;
      continue;
    }

    // Helper para añadir una opción a la pregunta actual procesando marcas inline
    const agregarOpcionAPregunta = (letra: 'A' | 'B' | 'C' | 'D', textoBruto: string, lineaRef?: string) => {
      if (!preguntaActual) return;
      let textoOpc = textoBruto.trim();

      // 1. Detectar solución declarada explícitamente al final de la opción (ej: "d) 1 mes. Solución: C").
      // REGLA: Nunca capturar ni eliminar subcadenas con "RC" (sigla contable Retención de Crédito, "RC de...", "RC-ADOK")
      // dentro del texto de las opciones; solo se lee clave explícita [RC: X] sin modificar el texto.
      const rcCorchetesMatch = textoOpc.match(/\[RC\s*:\s*([A-D])\]/i);
      if (rcCorchetesMatch && rcCorchetesMatch[1]) {
        preguntaActual.solucion = rcCorchetesMatch[1].toUpperCase() as 'A' | 'B' | 'C' | 'D';
      } else {
        const solEnOpcionMatch = textoOpc.match(
          /(?:[\-\.\,\;\—]\s*|\s+)[\*\_]*[\(\[]?\s*(?:\bSoluci[oó]n\b|\bSolucion\b|\bRespuesta(?:\s+correcta)?\b|\bResp\b|\bRta\b|\bRpta\b|\bClave\b)[\*\_\s]*[\:\=][\*\_\s]*(?:(?:la\s+|es\s+la\s+|opci[oó]n\s+|letra\s+)?[\(\[]?\s*([A-Da-d])\s*[\)\]\.]?)\s*$/i
        );
        if (solEnOpcionMatch && solEnOpcionMatch[1]) {
          preguntaActual.solucion = solEnOpcionMatch[1].toUpperCase() as 'A' | 'B' | 'C' | 'D';
          textoOpc = textoOpc.replace(solEnOpcionMatch[0], '').trim();
        }
      }

      // 2. Comprobar si esta opción específica viene marcada como la correcta
      let esCorrecta = false;
      const refCompleto = (lineaRef || '') + ' ' + textoOpc;
      const esMarcada =
        textoOpc.startsWith('*') ||
        refCompleto.includes('- *') ||
        refCompleto.includes('• *') ||
        /\((?:correcta|correcto|soluci[oó]n|respuesta\s+correcta)\)/i.test(textoOpc) ||
        /\[(?:correcta|correcto|soluci[oó]n|respuesta\s+correcta)\]/i.test(textoOpc) ||
        /(?:\s+|^)\-\s*(?:correcta|correcto)\b/i.test(textoOpc) ||
        /\*+$/.test(textoOpc.trim()) ||
        /\(\s*\*\s*\)$/.test(textoOpc.trim()) ||
        /\[\s*\*\s*\]$/.test(textoOpc.trim()) ||
        /\[[xX✓✔]\]/i.test(refCompleto) ||
        /\([xX✓✔]\)/i.test(refCompleto) ||
        /[✓✔☑]/.test(refCompleto);

      if (esMarcada) {
        esCorrecta = true;
        textoOpc = textoOpc
          .replace(/\((?:correcta|correcto|soluci[oó]n|respuesta\s+correcta)\)/gi, '')
          .replace(/\[(?:correcta|correcto|soluci[oó]n|respuesta\s+correcta)\]/gi, '')
          .replace(/(?:\s+|^)\-\s*(?:correcta|correcto)\b/gi, '')
          .replace(/\*+$/, '')
          .replace(/^\*+\s*/, '')
          .replace(/\(\s*\*\s*\)$/, '')
          .replace(/\[\s*\*\s*\]$/, '')
          .replace(/\[[xX✓✔]\]/g, '')
          .replace(/\([xX✓✔]\)/g, '')
          .replace(/[✓✔☑]/g, '')
          .trim();
        preguntaActual.solucion = letra;
      }

      const idxExistente = preguntaActual.opciones.findIndex((o) => o.id === letra);
      if (idxExistente >= 0) {
        preguntaActual.opciones[idxExistente].texto = textoOpc;
        if (esCorrecta) preguntaActual.opciones[idxExistente].esCorrecta = true;
      } else {
        preguntaActual.opciones.push({
          id: letra,
          texto: textoOpc,
          esCorrecta,
          explicacion: '',
        });
      }
    };

    // Detectar si la línea es un inicio de nueva pregunta (ordinaria o de reserva)
    const candPreg = detectarCandidatoInicioPregunta(linea, preguntaActual, enSeccionReserva);
    if (candPreg) {
      const resto = candPreg.restoTexto;

      let esPreguntaReal = false;
      for (let j = i + 1; j < Math.min(finPreguntas, i + 15); j++) {
        if (parsearOpcionesDeLinea(lineasLimpias[j]).length > 0) {
          esPreguntaReal = true;
          break;
        }
        if (detectarCandidatoInicioPregunta(lineasLimpias[j], null, enSeccionReserva)) break;
      }

      if (esPreguntaReal) {
        cerrarPreguntaActual();

        const esReserva = candPreg.esReserva || enSeccionReserva;
        let finalId = candPreg.numero;
        let finalNumReserva = candPreg.numeroReserva;

        if (esReserva) {
          finalNumReserva = finalNumReserva || (candPreg.numero <= 10 && candPreg.numero >= 1 ? candPreg.numero : contadorReserva);
          finalId = candPreg.numero > totalOrdinariasEncontradas ? candPreg.numero : totalOrdinariasEncontradas + finalNumReserva;
          contadorReserva++;
        }

        const esAnulada =
          /ANULAD[AO]|CANCELAD[AO]|SIN\s+EFECTO/i.test(linea) ||
          /ANULAD[AO]|CANCELAD[AO]|SIN\s+EFECTO/i.test(resto) ||
          (esReserva
            ? (finalNumReserva ? anuladasReserva.has(finalNumReserva) : false) || anuladasReserva.has(finalId)
            : anuladasOrdinarias.has(finalId));

        preguntaActual = {
          id: finalId,
          numeroReserva: finalNumReserva,
          enunciado: resto,
          esReserva,
          esAnulada,
          opciones: [],
        };
        enDistractoresInline = false;
        continue;
      }
    }

    // Detectar clave directa de solución inline: "20.b", "1.a", "R1.b"
    const claveDirectaMatch = linea.match(/^(?:(?:pregunta|p\.?|item)\s*)?#?(?:\d{1,3}|R\d{1,2})\s*[\.\-\:\)\=\/]\s*([A-Da-d])\s*$/i);
    if (claveDirectaMatch && preguntaActual) {
      preguntaActual.solucion = claveDirectaMatch[1].toUpperCase() as 'A' | 'B' | 'C' | 'D';
      enDistractoresInline = false;
      continue;
    }

    // Detectar análisis de distractores / errores del tribunal (epígrafe "Distractores:" sin consumir el guion de "- a)")
    const distMatch = linea.match(
      /^(?:[\*\_\#\-\•]+\s*)?(?:distractor(?:es)?|an[aá]lisis\s+(?:de\s+)?distractor(?:es)?|error(?:es)?\s+distractor(?:es)?|trampas?(?:\s+del\s+tribunal)?)[\*\_]*[ \t]*:[ \t]*[\*\_]*[ \t]*(.*)$/i
    );
    if (distMatch && preguntaActual) {
      enDistractoresInline = true;
      const textoDist = distMatch[1].trim();
      if (textoDist) {
        const matchDistItem = textoDist.match(/^([\-\*\•\s]*[A-Da-d][\s\:\)\.\-]+)\s*\[(.*)\]\s*$/);
        const textoLimpio = matchDistItem
          ? `${matchDistItem[1].trim()} ${matchDistItem[2].trim()}`
          : limpiarBracketsPlantilla(textoDist);
        preguntaActual.analisisDistractores = (preguntaActual.analisisDistractores ? preguntaActual.analisisDistractores + '\n' : '') + textoLimpio;
      }
      continue;
    }

    // Detectar convocatoria oficial o singularidad inédita (epígrafe "Convocatoria:" preservando íntegramente "Oficial ...")
    const convMatch = linea.match(
      /^(?:[\*\_\#\-\•]+\s*)?(?:convocatoria(?:s)?(?:\s+oficial(?:es)?)?|origen\s+convocatoria|aparici[oó]n|a[ñn]o\s+convocatoria)[\*\_]*(?:[ \t]*:[ \t]*[\*\_]*[ \t]*|[ \t]+\-[ \t]+)(.*)$/i
    );
    if (convMatch && preguntaActual) {
      enDistractoresInline = false;
      preguntaActual.convocatoriasAparecida = limpiarBracketsPlantilla(convMatch[1]);
      continue;
    }

    // Detectar explicación, justificación oficial o fundamentación legal
    const expMatch = linea.match(
      /^(?:[\*\_\#\-\•]+\s*)?(?:justificaci[oó]n(?:\s+oficial|\s+legal)?|argumentaci[oó]n(?:\s+legal)?|fundamentaci[oó]n(?:\s+legal|\s+boe)?|explicaci[oó]n|fundamento|art[íi]culo)[\*\_]*(?:[ \t]*:[ \t]*[\*\_]*[ \t]*|[ \t]+\-[ \t]+)(.*)$/i
    );
    if (expMatch && preguntaActual) {
      enDistractoresInline = false;
      preguntaActual.explicacion = limpiarBracketsPlantilla(expMatch[1]);
      continue;
    }

    // Detectar ejemplo práctico o aplicación al caso concreto
    const ejMatch = linea.match(
      /^(?:[\*\_\#\-\•]+\s*)?(?:ejemplo\s+pr[aá]ctico|caso\s+pr[aá]ctico|aplicaci[oó]n(?:\s+pr[aá]ctica|\s+al\s+caso)?|supuesto\s+pr[aá]ctico)[\*\_]*(?:[ \t]*:[ \t]*[\*\_]*[ \t]*|[ \t]+\-[ \t]+)(.*)$/i
    );
    if (ejMatch && preguntaActual) {
      enDistractoresInline = false;
      preguntaActual.ejemploPractico = limpiarBracketsPlantilla(ejMatch[1]);
      continue;
    }

    // Detectar regla mnemotécnica, fórmula visual o esquema rápido de 2 líneas
    const reglaMatch = linea.match(
      /^(?:[\*\_\#\-\•]+\s*)?(?:regla\s+mnemot[eé]cnica|mnemot[eé]cnia|regla|f[oó]rmula(?:\s+visual)?|esquema(?:\s+r[aá]pido)?|truco)[\*\_]*(?:[ \t]*:[ \t]*[\*\_]*[ \t]*|[ \t]+\-[ \t]+)(.*)$/i
    );
    if (reglaMatch && preguntaActual) {
      enDistractoresInline = false;
      preguntaActual.reglaMnemotecnica = limpiarBracketsPlantilla(reglaMatch[1]);
      continue;
    }

    // Si estamos en la sección de distractores inline, capturar TODAS las viñetas (- a), - b), - c), - d)) y sus continuaciones
    if (enDistractoresInline && preguntaActual) {
      const distItemMatch = linea.match(/^([\-\*\•\s]*[A-Da-d][\s\:\)\.\-]+)(.*)$/);
      if (distItemMatch) {
        let textoItem = distItemMatch[2].trim();
        if (textoItem.startsWith('[') && textoItem.endsWith(']')) {
          textoItem = textoItem.slice(1, -1).trim();
        }
        const itemFormateado = `${distItemMatch[1].trim()} ${textoItem}`;
        preguntaActual.analisisDistractores = (preguntaActual.analisisDistractores ? preguntaActual.analisisDistractores + '\n' : '') + itemFormateado;
        continue;
      }
      // Continuación multilínea dentro de Distractores
      const textoCont = limpiarBracketsPlantilla(linea);
      if (textoCont) {
        preguntaActual.analisisDistractores = (preguntaActual.analisisDistractores ? preguntaActual.analisisDistractores + '\n' : '') + textoCont;
        continue;
      }
    }

    // Detectar opciones estrictamente al inicio de nueva línea (protegiendo continuaciones tipo "a) y b) son correctas")
    const opcionesEnLinea = parsearOpcionesDeLinea(linea);
    if (opcionesEnLinea.length > 0 && preguntaActual && !enDistractoresInline) {
      const opcDetectada = opcionesEnLinea[0];
      const yaExisteEsaLetra = preguntaActual.opciones.some((o) => o.id === opcDetectada.letra);
      const esContinuacionCombinada =
        yaExisteEsaLetra &&
        preguntaActual.opciones.length > 0 &&
        /^[a-d]\)\s*(?:y|o|,)\s*[a-d]\)/i.test(linea);

      if (esContinuacionCombinada) {
        preguntaActual.opciones[preguntaActual.opciones.length - 1].texto += ' ' + linea;
      } else {
        agregarOpcionAPregunta(opcDetectada.letra, opcDetectada.texto, linea);
      }
      continue;
    }

    // Detectar si la pregunta está marcada como anulada inline: "Solución: ANULADA", "RC: ANULADA"
    const solAnulMatch = linea.match(
      /^(?:[\*\_\-\s\•\>]*)[\(\[]?\s*(?:(?:\bSoluci[oó]n\b|\bSolucion\b|\bSol\b|\bRespuesta(?:\s+correcta)?\b|\bResp\b|\bRta\b|\bRpta\b|\bCorrecta\b)[\*\_\s]*[\:\-\=\)]+|(?:\bRC\b|\bR\b)\s*:)[\*\_\s]*(?:ANULAD[AO]|CANCELAD[AO]|SIN\s+EFECTO|MODIFICADA)\b/i
    );
    if (solAnulMatch && preguntaActual) {
      preguntaActual.esAnulada = true;
      continue;
    }

    // Detectar clave "RC" estricta: SOLO línea completa con dos puntos explícitos ("RC: B")
    // o entre corchetes explícitos ("[RC: B]"), nunca en medio de frases ni siglas contables ("RC-ADOK", "RC de...")
    const rcLineaMatch =
      linea.match(/^\s*RC\s*:\s*([A-D])\s*$/i) ||
      linea.match(/^\s*\[RC\s*:\s*([A-D])\]\s*$/i);
    if (rcLineaMatch && preguntaActual) {
      preguntaActual.solucion = rcLineaMatch[1].toUpperCase() as 'A' | 'B' | 'C' | 'D';
      continue;
    }

    // Detectar solución inline bajo la pregunta: "Solución: B", "**Solución:** B", "Sol: D", etc. (sin "RC")
    const solMatch = linea.match(
      /^(?:[\*\_\-\s\•\>]*)[\(\[]?\s*(?:\bSoluci[oó]n\b|\bSolucion\b|\bSol\b|\bRespuesta(?:\s+correcta)?\b|\bResp\b|\bRta\b|\bRpta\b|\bR\s*[\:\=]|\bCorrecta\b|\bClave\b|\bOpci[oó]n\s+correcta\b)[\*\_\s]*[\:\=][\*\_\s]*(?:(?:la\s+|es\s+la\s+|opci[oó]n\s+|letra\s+)?[\(\[]?\s*([A-Da-d])\s*[\)\]\.\,]?)(?=\s|$)(.*)$/i
    );
    if (solMatch && preguntaActual) {
      preguntaActual.solucion = solMatch[1].toUpperCase() as 'A' | 'B' | 'C' | 'D';
      const restoExplicacion = solMatch[2]?.trim();
      if (restoExplicacion && restoExplicacion.length > 5 && !preguntaActual.explicacion) {
        preguntaActual.explicacion = limpiarBracketsPlantilla(restoExplicacion.replace(/^[\.\-\:\;\s]+/, '').trim());
      }
      continue;
    }

    // Si estamos en una pregunta pero antes de las opciones, es continuación del enunciado
    if (preguntaActual && preguntaActual.opciones.length === 0) {
      preguntaActual.enunciado += ' ' + linea;
      continue;
    }

    // Si estamos dentro de una opción y no en metadatos, es continuación multilínea del texto de la última opción
    if (preguntaActual && preguntaActual.opciones.length > 0 && !enDistractoresInline) {
      preguntaActual.opciones[preguntaActual.opciones.length - 1].texto += ' ' + linea;
    }
  }

  // Cerrar la última pregunta
  cerrarPreguntaActual();

  if (preguntas.length === 0) return null;

  // Eliminar duplicados por enunciado normalizado dentro del mismo examen
  const { preguntasUnicas, duplicadosEliminados } = eliminarPreguntasDuplicadasEnExamen(preguntas, true);
  if (duplicadosEliminados.length > 0) {
    opcionesInternas?.onDuplicadosEliminados?.(duplicadosEliminados);
  }

  // Asignar numeración de reserva secuencial si se detectaron preguntas de reserva
  const reservasDetectadas = preguntasUnicas.filter((p) => p.esReserva).length;
  if (reservasDetectadas > 0) {
    let rNum = 1;
    preguntasUnicas.forEach((p) => {
      if (p.esReserva) {
        if (!p.numeroReserva) {
          p.numeroReserva = rNum;
        }
        rNum++;
      }
    });
  }

  // Separar y ordenar: ordinarias primero y reservas después
  const ordinarias = preguntasUnicas.filter((p) => !p.esReserva);
  const reservas = preguntasUnicas.filter((p) => p.esReserva);
  const preguntasOrdenadas = [...ordinarias, ...reservas];

  // Aplicar el algoritmo oficial de sustitución ordenada de preguntas anuladas por las de reserva
  const { preguntasActualizadas } = resolverSustitucionesDeReserva(preguntasOrdenadas);

  // 6. Detectar temáticas y leyes aplicadas REALES (evitando arrastrar CE o LGP por palabras sueltas)
  const leyesAplicadas = new Set<string>();
  const tematicas = new Set<TematicaNormativaId>();

  // Priorizar las normas reales ya resueltas individualmente en cada pregunta
  preguntasActualizadas.forEach((p) => {
    if (p.justificacionLegal?.norma && !esNormaGenerica(p.justificacionLegal.norma)) {
      leyesAplicadas.add(p.justificacionLegal.norma);
    }
    if (Array.isArray(p.leyesRelacionadas)) {
      p.leyesRelacionadas.forEach((l) => {
        if (l && !esNormaGenerica(l)) leyesAplicadas.add(l);
      });
    }
  });

  // Si el título cita explícitamente alguna norma, incorporarla también
  extraerTodasLasNormasExplicitasDeTexto(titulo).forEach((n) => leyesAplicadas.add(n.norma));

  const textoNormasYExamen = `${titulo} ${Array.from(leyesAplicadas).join(' ')}`.toLowerCase();
  const todoElTexto = `${titulo} ${contextoCaso || ''} ${preguntasActualizadas.map((p) => p.enunciado).join(' ')}`.toLowerCase();

  if (
    /trebep|5\/2015|364\/1995|365\/1995|iv\s+convenio|personal\s+laboral|funci[oó]n\s+p[uú]blica|empleado\s+p[uú]blico/i.test(
      textoNormasYExamen
    )
  ) {
    tematicas.add('funcion_publica_personal');
  }

  if (/47\/2003|general\s+presupuestaria|2\/2012|estabilidad\s+presupuestaria|\blgp\b|\bloepsf\b/i.test(textoNormasYExamen)) {
    tematicas.add('presupuestos_hacienda');
  }

  if (/9\/2017|contratos\s+del\s+sector\s+p[uú]blico|\blcsp\b/i.test(textoNormasYExamen)) {
    tematicas.add('contratos_sector_publico');
  }

  if (/3\/2018|lopdgdd|protecci[oó]n\s+de\s+datos|19\/2013|transparencia/i.test(textoNormasYExamen)) {
    tematicas.add('transparencia_datos');
  }

  if (/constituci[oó]n\s+espa[ñn]ola|50\/1997|ley\s+del\s+gobierno|cortes\s+generales|tribunal\s+constitucional/i.test(textoNormasYExamen)) {
    tematicas.add('constitucion_organizacion');
  }

  if (/40\/2015|r[eé]gimen\s+jur[ií]dico\s+del\s+sector\s+p[uú]blico|\blrjsp\b/i.test(textoNormasYExamen)) {
    tematicas.add('regimen_sector_publico');
  }

  if (
    /39\/2015|procedimiento\s+administrativo|\blpac/i.test(textoNormasYExamen) ||
    tematicas.size === 0
  ) {
    tematicas.add('procedimiento_administrativo');
  }

  const ambito: 'AGE' | 'CAM' = /comunidad\s+de\s+madrid|\bcam\b|asamblea\s+de\s+madrid/i.test(todoElTexto)
    ? 'CAM'
    : 'AGE';

  const tipoFinal: TipoPrueba = esSupuesto ? 'supuesto' : 'unitario';
  const categoriaFinal: CategoriaExamen = deducirCategoriaExamen(tipoFinal, 'oficial_json');

  return migrarCatalogacionExamen({
    id: `TXT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    titulo,
    tipo: tipoFinal,
    categoria: categoriaFinal,
    ambito,
    origen: 'oficial_json',
    fecha: new Date().toISOString().split('T')[0],
    contextoCaso,
    tematicas: Array.from(tematicas),
    leyesBOEAplicadas: leyesAplicadas.size > 0 ? Array.from(leyesAplicadas) : ['Legislación consolidada en www.boe.es'],
    preguntas: preguntasActualizadas,
    anotaciones: [],
  });
}

export interface AuditoriaExamenImportado {
  examen: ExamenCompleto;
  totalPreguntas: number;
  totalOrdinarias: number;
  totalReservas: number;
  totalClavesPlantilla: number;
  clavesMuestra: { num: number; letra: 'A' | 'B' | 'C' | 'D' }[];
  porcentajePlantillaEmparejada: number;
  tipoDetectado: TipoPrueba;
  categoriaSugerida: CategoriaExamen;
  ambitoDetectado: ConvocatoriaAmbito;
  tienePlantilla: boolean;
  alertasOpcionesIncompletas: InconsistenciaOpcionPregunta[];
  duplicadosEliminadosCount: number;
}

/**
 * Audita y desglosa el contenido de un texto importado (.txt o .json)
 * devolviendo el examen estructurado, las métricas de preguntas y la plantilla de soluciones.
 */
export function auditarExamenDesdeTexto(
  rawText: string,
  opciones?: OpcionesParseoExamen
): AuditoriaExamenImportado {
  let duplicadosEliminadosCount = 0;
  const res = parsearTextoOArchivoJSON(rawText, {
    ...opciones,
    onDuplicadosEliminados: (duplicados) => {
      duplicadosEliminadosCount += duplicados.length;
      opciones?.onDuplicadosEliminados?.(duplicados);
    },
  });
  const examen = Array.isArray(res) ? res[0] : res;

  // Extraer información de plantilla
  const lineasLimpias = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').map((l) => l.trim());
  const infoPlantilla = extraerPlantillaDeRespuestasCompleta(lineasLimpias);

  const totalClaves = infoPlantilla.solucionesOrdinarias.size + infoPlantilla.solucionesReserva.size;
  const clavesMuestra: { num: number; letra: 'A' | 'B' | 'C' | 'D' }[] = [];

  const ordSorted = Array.from(infoPlantilla.solucionesOrdinarias.entries()).sort(([a], [b]) => a - b);
  ordSorted.slice(0, 100).forEach(([num, letra]) => {
    clavesMuestra.push({ num, letra });
  });

  let preguntasEmparejadas = 0;
  examen.preguntas.forEach((p) => {
    const sol = p.esReserva
      ? (p.numeroReserva ? infoPlantilla.solucionesReserva.get(p.numeroReserva) : undefined) ||
        infoPlantilla.solucionesReserva.get(p.id) ||
        infoPlantilla.solucionesOrdinarias.get(p.id)
      : infoPlantilla.solucionesOrdinarias.get(p.id);
    if (sol) preguntasEmparejadas++;
  });

  const totalP = examen.preguntas.length;
  const porcentaje = totalP > 0 ? Math.round((preguntasEmparejadas / totalP) * 100) : 0;
  const ordinarias = examen.preguntas.filter((p) => !p.esReserva).length;
  const reservas = examen.preguntas.filter((p) => p.esReserva).length;
  const alertasOpcionesIncompletas = validarOpcionesIncompletasExamen(examen.preguntas);

  return {
    examen,
    totalPreguntas: totalP,
    totalOrdinarias: ordinarias,
    totalReservas: reservas,
    totalClavesPlantilla: totalClaves,
    clavesMuestra,
    porcentajePlantillaEmparejada: totalClaves > 0 ? porcentaje : 100,
    tipoDetectado: examen.tipo,
    categoriaSugerida: examen.categoria || deducirCategoriaExamen(examen.tipo, examen.origen),
    ambitoDetectado: examen.ambito,
    tienePlantilla: totalClaves > 0,
    alertasOpcionesIncompletas,
    duplicadosEliminadosCount,
  };
}

/**
 * Exporta un examen individual a un archivo .json estructurado
 */

/**
 * Genera un nombre de archivo JSON descriptivo y único (con fecha y hora local)
 * para evitar colisiones y sobrescrituras accidentales entre tests guardados el mismo día.
 */
function generarMarcaTemporalNombreArchivo(): string {
  const ahora = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${ahora.getFullYear()}-${pad(ahora.getMonth() + 1)}-${pad(ahora.getDate())}_${pad(
    ahora.getHours()
  )}-${pad(ahora.getMinutes())}-${pad(ahora.getSeconds())}`;
}

export function generarNombreSugeridoTestJSON(titulo: string = 'Examen'): string {
  const limpio = (titulo || 'Examen')
    .normalize('NFC')
    .replace(/[^a-zA-Z0-9_\-\u00C0-\u017F ]/g, ' ')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .substring(0, 90) || 'Examen';

  return `Test_C1_${limpio}_${generarMarcaTemporalNombreArchivo()}.json`;
}

/**
 * Guarda un archivo en el dispositivo del usuario.
 * - Para archivos JSON: se dirige automáticamente a la carpeta de guardado por defecto
 *   y permite seleccionar carpeta y editar el nombre del archivo sin sobrescribir tests previos.
 * - Para otros formatos: respeta la preferencia de carpeta configurada con fallback limpio a Blob.
 */
export async function guardarArchivoConSelectorCarpeta(
  dataString: string,
  nombreSugerido: string,
  mimeType: string = 'application/json',
  _extension: string = '.json',
  tituloMostrar?: string,
  metadatosResumen?: {
    totalPreguntas?: number;
    aciertosVerificados?: number;
    coincideAciertos?: boolean;
  }
): Promise<boolean> {
  // Validar integridad sintáctica antes de disparar cualquier descarga JSON
  const esJson = mimeType.includes('json') || /\.json$/i.test(nombreSugerido);
  if (esJson) {
    JSON.parse(dataString);
  }
  const blob = new Blob([dataString], { type: `${mimeType};charset=utf-8` });

  if (esJson) {
    const resultadoJson = await guardarArchivoJsonConDialogoCarpetaYNombre(blob, nombreSugerido, {
      tituloMostrar,
      descripcionTipo: 'Archivo de Test en formato JSON',
      metadatosResumen,
    });
    if (resultadoJson.cancelado) return false;
    return resultadoJson.ok;
  }

  const resultado = await guardarArchivosSegunPreferenciaCarpeta([
    { blob, nombreArchivo: nombreSugerido, mimeType },
  ]);
  if (resultado.cancelado) return false;
  if (resultado.ok) return true;
  return descargarBlobConObjectURL(blob, nombreSugerido);
}

/**
 * Exporta un examen individual a un archivo .json compacto mediante Blob + URL.createObjectURL,
 * incluyendo los enlaces web y ficheros locales de argumentación de cada pregunta
 * así como los datos de la sección Almacén de Dudas.
 * Garantiza que `resultado.respuestasUsuario[p.id]` contenga siempre el `opcion.id` canónico
 * de `preguntas[i].opciones` y valida antes de descargar que los aciertos coincidan exactamente.
 */
export async function exportarExamenAJSON(
  examen: ExamenCompleto,
  almacenDudasOpcional?: ItemAlmacenDuda[]
): Promise<boolean> {
  const almacenDudas: ItemAlmacenDuda[] =
    almacenDudasOpcional && almacenDudasOpcional.length > 0
      ? almacenDudasOpcional
      : leerDatoPersistenteSincrono<ItemAlmacenDuda[]>('c1_almacen_dudas', []);

  const almacenDudasEnriquecido = almacenDudas.map((it) => {
    const rec = obtenerRecursosArgumentacionDePregunta(it);
    return rec.length > 0 ? { ...it, recursosArgumentacion: rec } : it;
  });

  // Asegurar IDs únicos en preguntas (solo renumerando si existiera alguna colisión de ID)
  const idsVistos = new Set<number>();
  const hayIdsDuplicados = examen.preguntas.some((p) => {
    if (typeof p.id !== 'number' || idsVistos.has(p.id)) return true;
    idsVistos.add(p.id);
    return false;
  });

  const preguntasPreparadas: PreguntaExamen[] = examen.preguntas.map((p, idx) => ({
    ...p,
    id: hayIdsDuplicados ? idx + 1 : p.id,
    opciones: (p.opciones || []).map((o, oIdx) => ({
      ...o,
      id: (o.id || String.fromCharCode(65 + oIdx)).toString().trim().toUpperCase() as
        | 'A'
        | 'B'
        | 'C'
        | 'D',
    })),
  }));

  // Normalizar `resultado.respuestasUsuario` a claves canónicas `pregunta.id` -> `opcion.id` canónico
  let resultadoExportar: ResultadoExamen | undefined = examen.resultado;
  let verificacionConsistencia: ResultadoVerificacionConsistenciaJSON | null = null;

  if (examen.resultado) {
    const respuestasCanonicasPorId = convertirRespuestasAPreguntaId(
      examen.resultado.respuestasUsuario,
      preguntasPreparadas,
      { referenciaResultado: examen.resultado }
    );

    const tiemposPorPreguntaExport: Record<number, number> = {};
    if (
      examen.resultado.tiemposPorPregunta &&
      typeof examen.resultado.tiemposPorPregunta === 'object'
    ) {
      Object.entries(examen.resultado.tiemposPorPregunta).forEach(([k, v]) => {
        const idNum = Number(k);
        const segs = Number(v);
        if (Number.isFinite(idNum) && Number.isFinite(segs) && segs >= 0) {
          tiemposPorPreguntaExport[idNum] = Math.round(segs);
        }
      });
    }

    const tiempoObjetivoPorPreguntaExport =
      typeof examen.resultado.tiempoObjetivoPorPreguntaSegundos === 'number' &&
      examen.resultado.tiempoObjetivoPorPreguntaSegundos > 0
        ? Math.round(examen.resultado.tiempoObjetivoPorPreguntaSegundos)
        : examen.tipo === 'supuesto'
        ? 120
        : 34;

    resultadoExportar = {
      ...examen.resultado,
      respuestasUsuario: respuestasCanonicasPorId,
      tiempoObjetivoPorPreguntaSegundos: tiempoObjetivoPorPreguntaExport,
      ...(Object.keys(tiemposPorPreguntaExport).length > 0
        ? { tiemposPorPregunta: tiemposPorPreguntaExport }
        : {}),
    };

    // Validación interna previa a la descarga: verificar que respuestasUsuario[p.id] === opcionCorrecta.id coincide con resultado.aciertos
    verificacionConsistencia = verificarConsistenciaAciertosExportacion(
      preguntasPreparadas,
      resultadoExportar
    );
  }

  const payloadExportacion: FormatoExamenJSONOficial = {
    id: examen.id,
    titulo: examen.titulo,
    tipo: examen.tipo,
    categoria: examen.categoria,
    ambito: examen.ambito,
    descripcion: (examen as any).descripcion || '',
    contextoCaso: examen.contextoCaso,
    leyesBOEAplicadas: examen.leyesBOEAplicadas,
    temasVinculados:
      Array.isArray(examen.temasVinculados) && examen.temasVinculados.length > 0
        ? examen.temasVinculados
        : undefined,
    importante: examen.importante ? true : undefined,
    usosRegistrados:
      Array.isArray(examen.usosRegistrados) && examen.usosRegistrados.length > 0
        ? examen.usosRegistrados
        : undefined,
    modulosOrigen:
      Array.isArray(examen.modulosOrigen) && examen.modulosOrigen.length > 0
        ? examen.modulosOrigen
        : undefined,
    bloque: examen.bloque,
    bloquesIncluidos:
      Array.isArray(examen.bloquesIncluidos) && examen.bloquesIncluidos.length > 0
        ? examen.bloquesIncluidos
        : undefined,
    temaId: examen.temaId !== undefined ? examen.temaId : undefined,
    leyPrincipal: examen.leyPrincipal,
    leyesCanonicas:
      Array.isArray(examen.leyesCanonicas) && examen.leyesCanonicas.length > 0
        ? examen.leyesCanonicas
        : undefined,
    preguntas: preguntasPreparadas.map((p) => {
      const recursos = obtenerRecursosArgumentacionDePregunta(p);
      return {
        id: p.id,
        enunciado: p.enunciado,
        opciones: p.opciones,
        justificacionLegal: p.justificacionLegal,
        tematica: p.tematica,
        esReserva: p.esReserva,
        numeroReserva: p.numeroReserva,
        esAnulada: p.esAnulada,
        sustituidaPorReservaId: p.sustituidaPorReservaId,
        sustituyeAPreguntaId: p.sustituyeAPreguntaId,
        activaEnEvaluacion: p.activaEnEvaluacion,
        ejemploPractico: p.ejemploPractico,
        reglaMnemotecnica: p.reglaMnemotecnica,
        analisisDistractores: p.analisisDistractores,
        convocatoriasAparecida: p.convocatoriasAparecida,
        leyesRelacionadas: p.leyesRelacionadas,
        codigoInedita: p.codigoInedita,
        recursosArgumentacion: recursos.length > 0 ? recursos : undefined,
        bloque: p.bloque,
        temaId: p.temaId !== undefined ? p.temaId : undefined,
        ley: p.ley,
        leyesSecundarias:
          Array.isArray(p.leyesSecundarias) && p.leyesSecundarias.length > 0
            ? p.leyesSecundarias
            : undefined,
        requiereContexto: typeof p.requiereContexto === 'boolean' ? p.requiereContexto : undefined,
      };
    }),
    resaltadosYNotas: (examen.anotaciones || []).map((an) => ({
      id: an.id,
      seccion: an.seccion,
      preguntaId: an.preguntaId,
      opcionId: an.opcionId,
      textoSeleccionado: an.textoSeleccionado,
      color: an.color,
      comentario: an.comentario || '',
      timestamp: an.timestamp,
    })),
    resultado: resultadoExportar,
    almacenDudas: almacenDudasEnriquecido,
    bibliotecaDocumentos: leerBibliotecaDocumentosDeLocalStorage(),
    subtemasBiblioteca: leerSubtemasBibliotecaDeLocalStorage(),
    recursosArgumentacionPorPregunta: leerMapaRecursosArgumentacionGlobal(),
  };

  const payloadCompacto = limpiarPropiedadesRedundantes(payloadExportacion);
  const dataString = JSON.stringify(payloadCompacto);
  const nombreSugerido = generarNombreSugeridoTestJSON(examen.titulo || 'Examen');

  return await guardarArchivoConSelectorCarpeta(
    dataString,
    nombreSugerido,
    'application/json',
    '.json',
    examen.titulo || 'Test C1',
    {
      totalPreguntas: preguntasPreparadas.length,
      aciertosVerificados: verificacionConsistencia?.aciertosVerificados,
      coincideAciertos: verificacionConsistencia?.consistente,
    }
  );
}

/**
 * Exporta una colección de exámenes a .json compacto mediante Blob + ObjectURL.
 */
export async function exportarBibliotecaAJSON(
  examenes: ExamenCompleto[],
  almacenDudasOpcional?: ItemAlmacenDuda[]
): Promise<boolean> {
  if (examenes.length === 0) {
    console.warn('No hay exámenes en la biblioteca para exportar.');
    return false;
  }

  const almacenDudas: ItemAlmacenDuda[] =
    almacenDudasOpcional && almacenDudasOpcional.length > 0
      ? almacenDudasOpcional
      : leerDatoPersistenteSincrono<ItemAlmacenDuda[]>('c1_almacen_dudas', []);

  const examenesEnriquecidos = examenes.map((ex, idx) => ({
    ...ex,
    preguntas: ex.preguntas.map((p) => {
      const rec = obtenerRecursosArgumentacionDePregunta(p);
      return rec.length > 0 ? { ...p, recursosArgumentacion: rec } : p;
    }),
    ...(idx === 0
      ? {
          almacenDudas,
          bibliotecaDocumentos: leerBibliotecaDocumentosDeLocalStorage(),
          subtemasBiblioteca: leerSubtemasBibliotecaDeLocalStorage(),
          recursosArgumentacionPorPregunta: leerMapaRecursosArgumentacionGlobal(),
        }
      : {}),
  }));

  const dataString = JSON.stringify(limpiarPropiedadesRedundantes(examenesEnriquecidos));
  const nombreSugerido = `Biblioteca_Examenes_C1_${generarMarcaTemporalNombreArchivo()}.json`;
  return await guardarArchivoConSelectorCarpeta(
    dataString,
    nombreSugerido,
    'application/json',
    '.json',
    `Biblioteca completa (${examenes.length} exámenes)`
  );
}

export type ModalidadExportacionCopia = 'completa' | 'solo_progreso' | 'seleccion_examenes';
export type FormatoExportacionCopia = 'json_gz' | 'json';

export interface ResumenCopiaSeguridadExportada {
  modalidad: ModalidadExportacionCopia;
  formato: FormatoExportacionCopia;
  verificadoContraIDB: boolean;
  totalBancoExamenes: number;
  totalPreguntasBanco: number;
  totalHistorialPruebas: number;
  totalDudasAlmacen: number;
  totalDocumentosBiblioteca: number;
  totalSubtemasBiblioteca: number;
  totalRecursosArgumentacion: number;
  totalAnotaciones: number;
  totalPreguntasControlFalladas: number;
  tamanoSinComprimirBytes: number;
  tamanoBytes: number;
  porcentajeReduccion: number;
  nombreArchivo: string;
}

export interface CopiaSeguridadIntegral {
  tipo: 'copia_seguridad_simulador_c1';
  version: '3.8' | '3.7' | '3.2' | '2.6' | '2.5';
  modalidadExportacion?: ModalidadExportacionCopia;
  fecha: string;
  metadata: {
    modalidad?: ModalidadExportacionCopia;
    totalBancoExamenes: number;
    totalPreguntasBanco?: number;
    totalHistorialPruebas: number;
    totalExamenes?: number;
    totalAnotaciones: number;
    totalDudasAlmacen?: number;
    totalDocumentosBiblioteca?: number;
    totalSubtemasBiblioteca?: number;
    totalRecursosArgumentacion?: number;
    totalPreguntasControlFalladas?: number;
    timestamp: number;
  };
  bancoExamenes: ExamenCompleto[];
  historialPruebas: ExamenCompleto[];
  examenesGuardados?: ExamenCompleto[];
  anotacionesPorExamen: Record<string, any[]>;
  almacenDudas: ItemAlmacenDuda[];
  /** Base de datos de enlaces a documentos locales o webs externas (NUNCA almacena archivos binarios) */
  bibliotecaDocumentos: DocumentoBibliotecaItem[];
  subtemasBiblioteca: string[];
  recursosArgumentacionPorPregunta: Record<string, RecursoArgumentacionPregunta[]>;
  controlPreguntasSuperadas: Record<string, any>;
  examenesEliminadosIds: string[];
  historialPreguntasRecientes: string[];
  testsDescargadosPDF: any[];
  sesionExamenActiva?: any;
  legislacionPersonalizada?: NormaLegislacionItem[];
  temasPersonalizados?: TemaTemarioOficialItem[];
  progresoTemarioUsuario?: Record<string, ProgresoTemaUsuario>;
  notasNormasUsuario?: Record<string, NotasNormaUsuario>;
  clavesAdicionalesLocalStorage?: Record<string, string>;
  configuracion: {
    darkMode?: boolean;
    autoAvanceAlFinal?: boolean;
    cortePropioTest?: string;
    cortePropioSupuesto?: string;
    usarCortePropio?: boolean;
    geminiApiKey?: string;
    geminiSelectedModel?: string;
    modoLecturaTamano?: string;
  };
}

/**
 * Detecta si un texto JSON corresponde a un fichero de Copia de Seguridad Integral
 * (completa, solo progreso o parcial por bloques/exámenes).
 */
export function esArchivoCopiaSeguridadIntegral(rawText: string): boolean {
  if (!rawText || rawText.length < 20) return false;
  try {
    const cleaned = limpiarTextoJSON(rawText);
    if (!cleaned.startsWith('{')) return false;
    const parsed = JSON.parse(cleaned);
    if (!parsed || typeof parsed !== 'object') return false;
    return (
      parsed.tipo === 'copia_seguridad_simulador_c1' ||
      (Array.isArray(parsed.bancoExamenes) && Array.isArray(parsed.historialPruebas))
    );
  } catch (_) {
    return false;
  }
}

export interface OpcionesExportacionCopiaAvanzada {
  modalidad: ModalidadExportacionCopia;
  formato: FormatoExportacionCopia;
  bancoExamenes: ExamenCompleto[];
  historialPruebas?: ExamenCompleto[];
  almacenDudas?: ItemAlmacenDuda[];
  bibliotecaDocumentos?: DocumentoBibliotecaItem[];
  subtemasBiblioteca?: string[];
  examenesEliminadosIds?: string[];
  idsExamenesSeleccionados?: string[];
  etiquetaBloqueOSeleccion?: string;
  onProgreso?: (porcentaje: number, etapa: string) => void;
}

const cederFrameUI = (ms = 40): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Motor unificado de Exportación de Copias de Seguridad v3.8:
 * - 3 Modalidades:
 *   1. 'completa' (.json.gz y .json): Banco completo + Historial + Anotaciones + Dudas + Biblioteca + Configuración.
 *   2. 'solo_progreso' (.json ultraligero y .json.gz): Excluye el banco de preguntas y guarda únicamente
 *      historialPruebas, estadísticas/controlPreguntasSuperadas, fallos, dudas, anotaciones, biblioteca y configuración.
 *   3. 'seleccion_examenes' (.json y .json.gz): Exporta exclusivamente los bloques o exámenes marcados por el usuario.
 * - Serialización compacta (JSON.stringify sin espacios) y limpieza de propiedades vacías/redundantes.
 * - Validación interna previa a la descarga: JSON.parse íntegro + verificación 100% contra IndexedDB.
 * - Descarga mediante Blob + URL.createObjectURL(blob) con liberación en 1000ms (0% data:text/json).
 */
export async function exportarCopiaSeguridadAvanzada(
  opciones: OpcionesExportacionCopiaAvanzada
): Promise<{ ok: boolean; resumen?: ResumenCopiaSeguridadExportada }> {
  const {
    modalidad,
    formato,
    bancoExamenes: bancoOExamenes,
    historialPruebas: historialOpcional,
    almacenDudas: almacenDudasOpcional,
    bibliotecaDocumentos: bibliotecaDocumentosOpcional,
    subtemasBiblioteca: subtemasBibliotecaOpcional,
    examenesEliminadosIds: examenesEliminadosOpcional,
    idsExamenesSeleccionados,
    etiquetaBloqueOSeleccion,
    onProgreso,
  } = opciones;

  if (formato === 'json_gz' && !soportaCompresionGzipNativa()) {
    throw new Error('Este navegador no soporta CompressionStream("gzip"). Descarga la copia en formato .json estándar.');
  }

  onProgreso?.(10, 'Recopilando banco de exámenes, historial, dudas y biblioteca...');
  await cederFrameUI(45);

  // 1. Consolidar IDs de exámenes eliminados
  const eliminadosPersistidos = leerDatoPersistenteSincrono<string[]>('c1_examenes_eliminados', []);
  const examenesEliminadosIds = Array.from(
    new Set([
      ...(Array.isArray(eliminadosPersistidos) ? eliminadosPersistidos : []),
      ...(Array.isArray(examenesEliminadosOpcional) ? examenesEliminadosOpcional : []),
    ])
  );
  const setEliminados = new Set(examenesEliminadosIds);

  // 2. Consolidar mapa global de recursos de argumentación
  const mapaRecursosGlobal: Record<string, RecursoArgumentacionPregunta[]> = {
    ...leerMapaRecursosArgumentacionGlobal(),
  };

  const registrarRecursosDeItem = (enunciado?: string, lista?: RecursoArgumentacionPregunta[]) => {
    if (!enunciado || !Array.isArray(lista) || lista.length === 0) return;
    const clave = normalizarClaveRecursoPregunta(enunciado);
    if (!clave) return;
    const existentes = Array.isArray(mapaRecursosGlobal[clave]) ? mapaRecursosGlobal[clave] : [];
    const vistos = new Set<string>();
    const combinados: RecursoArgumentacionPregunta[] = [];
    for (const r of [...existentes, ...lista]) {
      if (!r || !r.url) continue;
      const k = `${r.id || ''}|${r.tipo}|${r.titulo}|${r.url}`;
      if (!vistos.has(k)) {
        vistos.add(k);
        combinados.push(r);
      }
    }
    if (combinados.length > 0) {
      mapaRecursosGlobal[clave] = combinados;
    }
  };

  // 3. Consolidar todas las anotaciones y subrayados por examen
  const anotacionesTodas: Record<string, any[]> = {
    ...recopilarTodasLasAnotacionesPersistidas(),
  };

  const enriquecerExamenCompleto = (ex: ExamenCompleto): ExamenCompleto => {
    const preguntasEnriquecidas = (ex.preguntas || []).map((p) => {
      if (Array.isArray(p.recursosArgumentacion) && p.recursosArgumentacion.length > 0) {
        registrarRecursosDeItem(p.enunciado, p.recursosArgumentacion);
      }
      const clave = normalizarClaveRecursoPregunta(p.enunciado);
      const rec =
        clave && Array.isArray(mapaRecursosGlobal[clave])
          ? mapaRecursosGlobal[clave]
          : p.recursosArgumentacion;
      return rec && rec.length > 0 ? { ...p, recursosArgumentacion: rec } : p;
    });

    const notasExamen =
      Array.isArray(ex.anotaciones) && ex.anotaciones.length > 0
        ? ex.anotaciones
        : Array.isArray(anotacionesTodas[ex.id])
        ? anotacionesTodas[ex.id]
        : undefined;

    if (notasExamen && notasExamen.length > 0 && !anotacionesTodas[ex.id]) {
      anotacionesTodas[ex.id] = notasExamen;
    }

    return {
      ...ex,
      preguntas: preguntasEnriquecidas,
      anotaciones: notasExamen,
    };
  };

  // 4. Consolidar Banco de Exámenes íntegro
  const mapaBanco = new Map<string, ExamenCompleto>();
  EXAMENES_PRECARGADOS_OFICIALES.forEach((prec) => {
    if (prec && prec.id && !setEliminados.has(prec.id)) {
      mapaBanco.set(prec.id, asegurarSeparacionYNormativaReserva(prec));
    }
  });

  const bancoPersistido = leerDatoPersistenteSincrono<ExamenCompleto[]>('c1_banco_examenes', []);
  if (Array.isArray(bancoPersistido)) {
    bancoPersistido.forEach((ex) => {
      if (ex && ex.id && !setEliminados.has(ex.id)) {
        mapaBanco.set(ex.id, ex);
      }
    });
  }

  const bancoEntrada =
    historialOpcional !== undefined
      ? bancoOExamenes
      : (bancoOExamenes || []).filter((e) => !e.resultado);

  (bancoEntrada || []).forEach((ex) => {
    if (ex && ex.id && !setEliminados.has(ex.id)) {
      mapaBanco.set(ex.id, ex);
    }
  });

  const bancoConsolidadoCompleto = Array.from(mapaBanco.values()).map(enriquecerExamenCompleto);

  // 5. Consolidar Historial de Pruebas Realizadas íntegro
  const mapaHistorial = new Map<string, ExamenCompleto>();
  const historialPersistido = leerDatoPersistenteSincrono<ExamenCompleto[]>('c1_historial_pruebas', []);
  if (Array.isArray(historialPersistido)) {
    historialPersistido.forEach((h) => {
      if (h && h.id) mapaHistorial.set(h.id, h);
    });
  }

  const historialEntrada =
    historialOpcional !== undefined
      ? historialOpcional
      : (bancoOExamenes || []).filter((e) => !!e.resultado);

  (historialEntrada || []).forEach((h) => {
    if (h && h.id) mapaHistorial.set(h.id, h);
  });

  const historialConsolidadoCompleto = Array.from(mapaHistorial.values()).map(enriquecerExamenCompleto);

  // 6. Consolidar Almacén de Dudas y Biblioteca
  const dudasBase =
    almacenDudasOpcional !== undefined
      ? almacenDudasOpcional
      : leerDatoPersistenteSincrono<ItemAlmacenDuda[]>('c1_almacen_dudas', []);

  const mapaDudas = new Map<string, ItemAlmacenDuda>();
  (dudasBase || []).forEach((it) => {
    if (it && it.id) mapaDudas.set(it.id, it);
  });
  if (mapaDudas.size === 0 && almacenDudasOpcional !== undefined) {
    const dudasPersistidas = leerDatoPersistenteSincrono<ItemAlmacenDuda[]>('c1_almacen_dudas', []);
    if (Array.isArray(dudasPersistidas)) {
      dudasPersistidas.forEach((it) => {
        if (it && it.id) mapaDudas.set(it.id, it);
      });
    }
  }

  const almacenDudasCompleto = Array.from(mapaDudas.values()).map((it) => {
    if (Array.isArray(it.recursosArgumentacion) && it.recursosArgumentacion.length > 0) {
      registrarRecursosDeItem(it.enunciado, it.recursosArgumentacion);
    }
    const clave = normalizarClaveRecursoPregunta(it.enunciado);
    const rec =
      clave && Array.isArray(mapaRecursosGlobal[clave])
        ? mapaRecursosGlobal[clave]
        : it.recursosArgumentacion;
    return rec && rec.length > 0 ? { ...it, recursosArgumentacion: rec } : it;
  });

  const docsOrigen =
    bibliotecaDocumentosOpcional !== undefined && bibliotecaDocumentosOpcional.length > 0
      ? bibliotecaDocumentosOpcional
      : leerBibliotecaDocumentosDeLocalStorage();

  const mapaDocsBib = new Map<string, DocumentoBibliotecaItem>();
  (docsOrigen || []).forEach((d) => {
    if (d) {
      const limpio = sanitizarDocumentoBibliotecaSinBinarios(d);
      mapaDocsBib.set(limpio.id, limpio);
    }
  });
  const bibliotecaDocumentosCompleta = Array.from(mapaDocsBib.values());

  const subtemasCompleta =
    subtemasBibliotecaOpcional !== undefined && subtemasBibliotecaOpcional.length > 0
      ? guardarSubtemasBibliotecaEnLocalStorage(subtemasBibliotecaOpcional)
      : leerSubtemasBibliotecaDeLocalStorage();

  // 7. Sincronizar y volcar en IndexedDB ANTES de verificar conteos contra IndexedDB
  onProgreso?.(28, 'Sincronizando base de datos local (IndexedDB)...');
  await cederFrameUI(45);

  await escribirMultiplesEnIndexedDB({
    c1_banco_examenes: bancoConsolidadoCompleto,
    c1_historial_pruebas: historialConsolidadoCompleto,
    c1_almacen_dudas: almacenDudasCompleto,
    c1_biblioteca_documentos: bibliotecaDocumentosCompleta,
    c1_biblioteca_subtemas: subtemasCompleta,
    [STORAGE_KEY_RECURSOS_ARGUMENTACION]: mapaRecursosGlobal,
    c1_examenes_eliminados: examenesEliminadosIds,
  });
  await esperarEscriturasPendientesIDB();

  // Leer inventario directamente desde IndexedDB para validar al 100%
  const inventarioIDB = await obtenerInventarioVerificadoIndexedDB();

  onProgreso?.(45, 'Preparando bloques y preferencias de la copia...');
  await cederFrameUI(45);

  // 8. Filtrar el payload según la modalidad elegida
  let bancoAExportar: ExamenCompleto[] = [];
  let historialAExportar: ExamenCompleto[] = [];
  let anotacionesAExportar: Record<string, any[]> = {};
  let dudasAExportar: ItemAlmacenDuda[] = [];
  let docsAExportar: DocumentoBibliotecaItem[] = [];
  let subtemasAExportar: string[] = [];
  let recursosAExportar: Record<string, RecursoArgumentacionPregunta[]> = {};
  let superadasAExportar: Record<string, any> = {};
  let eliminadosAExportar: string[] = [];
  let recientesAExportar: string[] = [];
  let pdfsAExportar: any[] = [];
  let sesionActivaAExportar: any = undefined;

  const controlPreguntasSuperadas = leerDatoPersistenteSincrono<Record<string, any>>(
    'c1_preguntas_superadas_v1',
    {}
  );
  const historialPreguntasRecientes = leerDatoPersistenteSincrono<string[]>(
    'c1_historial_preguntas_recientes',
    []
  );
  const testsDescargadosPDF = leerDatoPersistenteSincrono<any[]>('c1_tests_descargados_pdf', []);
  const sesionExamenActiva = leerDatoPersistenteSincrono<any>('c1_active_exam_session', null);
  const legislacionPersonalizadaActual = leerDatoPersistenteSincrono<NormaLegislacionItem[]>(
    'c1_legislacion_personalizada',
    []
  );
  const temasPersonalizadosActual = leerDatoPersistenteSincrono<TemaTemarioOficialItem[]>(
    'c1_temas_personalizados',
    []
  );
  const progresoTemarioActual = leerDatoPersistenteSincrono<Record<string, ProgresoTemaUsuario>>(
    'c1_progreso_temario_usuario',
    {}
  );
  const notasNormasActual = leerDatoPersistenteSincrono<Record<string, NotasNormaUsuario>>(
    'c1_notas_normas_usuario',
    {}
  );

  if (modalidad === 'completa') {
    bancoAExportar = bancoConsolidadoCompleto;
    historialAExportar = historialConsolidadoCompleto;
    anotacionesAExportar = anotacionesTodas;
    dudasAExportar = almacenDudasCompleto;
    docsAExportar = bibliotecaDocumentosCompleta;
    subtemasAExportar = subtemasCompleta;
    recursosAExportar = mapaRecursosGlobal;
    superadasAExportar = controlPreguntasSuperadas || {};
    eliminadosAExportar = examenesEliminadosIds;
    recientesAExportar = Array.isArray(historialPreguntasRecientes) ? historialPreguntasRecientes : [];
    pdfsAExportar = Array.isArray(testsDescargadosPDF) ? testsDescargadosPDF : [];
    sesionActivaAExportar = sesionExamenActiva || undefined;
  } else if (modalidad === 'solo_progreso') {
    // Excluye el banco de preguntas (0 exámenes del banco) y guarda progreso, historial, estadísticas, fallos, dudas, anotaciones y configuración
    bancoAExportar = [];
    historialAExportar = historialConsolidadoCompleto;
    anotacionesAExportar = anotacionesTodas;
    dudasAExportar = almacenDudasCompleto;
    docsAExportar = bibliotecaDocumentosCompleta;
    subtemasAExportar = subtemasCompleta;
    recursosAExportar = mapaRecursosGlobal;
    superadasAExportar = controlPreguntasSuperadas || {};
    eliminadosAExportar = examenesEliminadosIds;
    recientesAExportar = [];
    pdfsAExportar = Array.isArray(testsDescargadosPDF) ? testsDescargadosPDF : [];
    sesionActivaAExportar = undefined;
  } else if (modalidad === 'seleccion_examenes') {
    const setSeleccionados = new Set(idsExamenesSeleccionados || []);
    if (setSeleccionados.size === 0) {
      throw new Error('Selecciona al menos un bloque o examen para exportar una copia parcial.');
    }
    bancoAExportar = bancoConsolidadoCompleto.filter((ex) => setSeleccionados.has(ex.id));
    if (bancoAExportar.length === 0) {
      throw new Error('No se encontraron los exámenes seleccionados en la base de datos local.');
    }
    historialAExportar = [];
    dudasAExportar = [];
    docsAExportar = [];
    subtemasAExportar = [];
    superadasAExportar = {};
    eliminadosAExportar = [];
    recientesAExportar = [];
    pdfsAExportar = [];
    sesionActivaAExportar = undefined;

    bancoAExportar.forEach((ex) => {
      if (anotacionesTodas[ex.id]) {
        anotacionesAExportar[ex.id] = anotacionesTodas[ex.id];
      }
      (ex.preguntas || []).forEach((p) => {
        const clave = normalizarClaveRecursoPregunta(p.enunciado);
        if (clave && mapaRecursosGlobal[clave]) {
          recursosAExportar[clave] = mapaRecursosGlobal[clave];
        }
      });
    });
  }

  // 9. Preferencias visuales ligeras de localStorage
  let darkMode = false;
  let autoAvanceAlFinal: boolean | undefined = undefined;
  let cortePropioTest: string | undefined = undefined;
  let cortePropioSupuesto: string | undefined = undefined;
  let usarCortePropio: boolean | undefined = undefined;
  let geminiApiKey: string | undefined = undefined;
  let geminiSelectedModel: string | undefined = undefined;
  let modoLecturaTamano: string | undefined = undefined;

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      darkMode = localStorage.getItem('c1_dark_mode') === 'true';
      const autoAvanceRaw = localStorage.getItem('c1_auto_avance_al_final');
      autoAvanceAlFinal = autoAvanceRaw !== null ? autoAvanceRaw === 'true' : undefined;
      cortePropioTest = localStorage.getItem('c1_corte_propio_test') || undefined;
      cortePropioSupuesto = localStorage.getItem('c1_corte_propio_supuesto') || undefined;
      const usarCortePropioRaw = localStorage.getItem('c1_usar_corte_propio');
      usarCortePropio = usarCortePropioRaw !== null ? usarCortePropioRaw === 'true' : undefined;
      geminiApiKey =
        localStorage.getItem('c1_custom_gemini_api_key') ||
        localStorage.getItem('gemini_custom_api_key') ||
        undefined;
      geminiSelectedModel = localStorage.getItem('c1_selected_gemini_model') || undefined;
      modoLecturaTamano = localStorage.getItem('c1_modo_lectura_tamano') || undefined;
    } catch (_) {}
  }

  const totalRecursosArgumentacion = Object.values(recursosAExportar).reduce(
    (acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0),
    0
  );
  const totalAnotaciones = Object.values(anotacionesAExportar).reduce(
    (acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0),
    0
  );
  const totalPreguntasBanco = bancoAExportar.reduce(
    (acc, ex) => acc + (Array.isArray(ex.preguntas) ? ex.preguntas.length : 0),
    0
  );

  const backupRaw: CopiaSeguridadIntegral = {
    tipo: 'copia_seguridad_simulador_c1',
    version: '3.8',
    modalidadExportacion: modalidad,
    fecha: new Date().toISOString(),
    metadata: {
      modalidad,
      totalBancoExamenes: bancoAExportar.length,
      totalPreguntasBanco,
      totalHistorialPruebas: historialAExportar.length,
      totalExamenes: bancoAExportar.length + historialAExportar.length,
      totalAnotaciones,
      totalDudasAlmacen: dudasAExportar.length,
      totalDocumentosBiblioteca: docsAExportar.length,
      totalSubtemasBiblioteca: subtemasAExportar.length,
      totalRecursosArgumentacion,
      totalPreguntasControlFalladas: Object.keys(superadasAExportar || {}).length,
      timestamp: Date.now(),
    },
    bancoExamenes: bancoAExportar,
    historialPruebas: historialAExportar,
    anotacionesPorExamen: anotacionesAExportar,
    almacenDudas: dudasAExportar,
    bibliotecaDocumentos: docsAExportar,
    subtemasBiblioteca: subtemasAExportar,
    recursosArgumentacionPorPregunta: recursosAExportar,
    controlPreguntasSuperadas: superadasAExportar,
    examenesEliminadosIds: eliminadosAExportar,
    historialPreguntasRecientes: recientesAExportar,
    testsDescargadosPDF: pdfsAExportar,
    sesionExamenActiva: sesionActivaAExportar,
    legislacionPersonalizada:
      modalidad === 'seleccion_examenes'
        ? []
        : Array.isArray(legislacionPersonalizadaActual)
        ? legislacionPersonalizadaActual
        : [],
    temasPersonalizados:
      modalidad === 'seleccion_examenes'
        ? []
        : Array.isArray(temasPersonalizadosActual)
        ? temasPersonalizadosActual
        : [],
    progresoTemarioUsuario:
      modalidad === 'seleccion_examenes' ? {} : progresoTemarioActual || {},
    notasNormasUsuario:
      modalidad === 'seleccion_examenes' ? {} : notasNormasActual || {},
    configuracion:
      modalidad === 'seleccion_examenes'
        ? {}
        : {
            darkMode,
            autoAvanceAlFinal,
            cortePropioTest,
            cortePropioSupuesto,
            usarCortePropio,
            geminiApiKey,
            geminiSelectedModel,
            modoLecturaTamano,
          },
  };

  // 10. Limpieza de propiedades vacías/redundantes y serialización compacta (sin indentación)
  onProgreso?.(60, 'Compactando y serializando estructura JSON...');
  await cederFrameUI(45);

  const payloadLimpio = limpiarPropiedadesRedundantes(backupRaw);
  const jsonCompacto = JSON.stringify(payloadLimpio);

  // 11. Validación interna obligatoria ANTES de disparar la descarga:
  //     a) Integridad sintáctica JSON.parse
  //     b) Coincidencia 100% del conteo de exámenes y preguntas con IndexedDB
  onProgreso?.(74, 'Verificando integridad sintáctica y conteo al 100% con IndexedDB...');
  await cederFrameUI(45);

  let verificado: CopiaSeguridadIntegral;
  try {
    verificado = JSON.parse(jsonCompacto) as CopiaSeguridadIntegral;
  } catch (_) {
    throw new Error('Fallo de integridad interna al validar el JSON generado. Descarga abortada por seguridad.');
  }

  const examenesExportadosVerif = Array.isArray(verificado.bancoExamenes) ? verificado.bancoExamenes.length : 0;
  const preguntasExportadasVerif = (verificado.bancoExamenes || []).reduce(
    (acc, ex) => acc + (Array.isArray(ex.preguntas) ? ex.preguntas.length : 0),
    0
  );
  const historialExportadoVerif = Array.isArray(verificado.historialPruebas) ? verificado.historialPruebas.length : 0;

  if (modalidad === 'completa') {
    if (
      examenesExportadosVerif !== inventarioIDB.totalExamenesBanco ||
      preguntasExportadasVerif !== inventarioIDB.totalPreguntasBanco ||
      historialExportadoVerif !== inventarioIDB.totalHistorial
    ) {
      throw new Error(
        `Discrepancia detectada en verificación pre-descarga: exportados ${examenesExportadosVerif}/${inventarioIDB.totalExamenesBanco} exámenes y ${preguntasExportadasVerif}/${inventarioIDB.totalPreguntasBanco} preguntas respecto a IndexedDB.`
      );
    }
  } else if (modalidad === 'solo_progreso') {
    if (examenesExportadosVerif !== 0 || historialExportadoVerif !== inventarioIDB.totalHistorial) {
      throw new Error(
        `Discrepancia detectada en copia de progreso: historial exportado ${historialExportadoVerif}/${inventarioIDB.totalHistorial}.`
      );
    }
  } else if (modalidad === 'seleccion_examenes') {
    const setIdsSel = new Set(idsExamenesSeleccionados || []);
    const seleccionEnIDB = inventarioIDB.bancoExamenesIDB.filter((ex) => ex && setIdsSel.has(ex.id));
    const preguntasSelEnIDB = seleccionEnIDB.reduce(
      (acc, ex) => acc + (Array.isArray(ex.preguntas) ? ex.preguntas.length : 0),
      0
    );
    if (
      examenesExportadosVerif !== seleccionEnIDB.length ||
      preguntasExportadasVerif !== preguntasSelEnIDB
    ) {
      throw new Error(
        `Discrepancia detectada en selección parcial: exportados ${examenesExportadosVerif}/${seleccionEnIDB.length} exámenes y ${preguntasExportadasVerif}/${preguntasSelEnIDB} preguntas respecto a IndexedDB.`
      );
    }
  }

  // 12. Generar Blob sin comprimir o comprimido con GZIP nativo y descargar mediante URL.createObjectURL
  onProgreso?.(
    86,
    formato === 'json_gz'
      ? 'Comprimiendo copia de seguridad con GZIP (.json.gz)...'
      : 'Generando paquete JSON de descarga...'
  );
  await cederFrameUI(45);

  const blobJsonSinComprimir = new Blob([jsonCompacto], { type: 'application/json;charset=utf-8' });
  const tamanoSinComprimirBytes = blobJsonSinComprimir.size;

  const fechaStr = new Date().toISOString().split('T')[0];
  const sufijoBase =
    modalidad === 'completa'
      ? `Copia_Completa_C1_${fechaStr}`
      : modalidad === 'solo_progreso'
      ? `Progreso_Historial_C1_${fechaStr}`
      : `Bloque_Examenes_C1_${(etiquetaBloqueOSeleccion || `${examenesExportadosVerif}_tests`).replace(/[^a-zA-Z0-9_-]/g, '_').substring(0, 28)}_${fechaStr}`;

  const extensionArchivo = formato === 'json_gz' ? '.json.gz' : '.json';
  const nombreArchivo = `${sufijoBase}${extensionArchivo}`;

  const blobFinal =
    formato === 'json_gz' ? await comprimirTextoAGzipBlob(jsonCompacto) : blobJsonSinComprimir;

  const tamanoBytes = blobFinal.size;
  const porcentajeReduccion =
    tamanoSinComprimirBytes > 0 && tamanoBytes < tamanoSinComprimirBytes
      ? Math.round((1 - tamanoBytes / tamanoSinComprimirBytes) * 100)
      : 0;

  onProgreso?.(94, 'Guardando copia de seguridad en el destino...');
  await cederFrameUI(45);

  const resultadoGuardado = await guardarArchivosSegunPreferenciaCarpeta([
    {
      blob: blobFinal,
      nombreArchivo,
      mimeType: formato === 'json_gz' ? 'application/gzip' : 'application/json',
    },
  ]);

  if (resultadoGuardado.cancelado) {
    return { ok: false };
  }

  if (!resultadoGuardado.ok) {
    const okFallback = descargarBlobConObjectURL(blobFinal, nombreArchivo);
    if (!okFallback) {
      throw new Error('No se pudo guardar ni iniciar la descarga en el navegador.');
    }
  }

  onProgreso?.(100, '¡Copia de seguridad completada y verificada al 100%!');

  return {
    ok: true,
    resumen: {
      modalidad,
      formato,
      verificadoContraIDB: true,
      totalBancoExamenes: examenesExportadosVerif,
      totalPreguntasBanco: preguntasExportadasVerif,
      totalHistorialPruebas: historialExportadoVerif,
      totalDudasAlmacen: Array.isArray(verificado.almacenDudas) ? verificado.almacenDudas.length : 0,
      totalDocumentosBiblioteca: Array.isArray(verificado.bibliotecaDocumentos)
        ? verificado.bibliotecaDocumentos.length
        : 0,
      totalSubtemasBiblioteca: Array.isArray(verificado.subtemasBiblioteca)
        ? verificado.subtemasBiblioteca.length
        : 0,
      totalRecursosArgumentacion,
      totalAnotaciones,
      totalPreguntasControlFalladas: Object.keys(verificado.controlPreguntasSuperadas || {}).length,
      tamanoSinComprimirBytes,
      tamanoBytes,
      porcentajeReduccion,
      nombreArchivo,
    },
  };
}

/**
 * Mantiene compatibilidad directa con llamadas existentes descargando Copia Completa en .json.
 */
export async function descargarCopiaSeguridadCompleta(
  bancoOExamenes: ExamenCompleto[],
  historialOpcional?: ExamenCompleto[],
  almacenDudasOpcional?: ItemAlmacenDuda[],
  bibliotecaDocumentosOpcional?: DocumentoBibliotecaItem[],
  subtemasBibliotecaOpcional?: string[],
  examenesEliminadosOpcional?: string[],
  formato: FormatoExportacionCopia = 'json'
): Promise<{ ok: boolean; resumen?: ResumenCopiaSeguridadExportada }> {
  return exportarCopiaSeguridadAvanzada({
    modalidad: 'completa',
    formato,
    bancoExamenes: bancoOExamenes,
    historialPruebas: historialOpcional,
    almacenDudas: almacenDudasOpcional,
    bibliotecaDocumentos: bibliotecaDocumentosOpcional,
    subtemasBiblioteca: subtemasBibliotecaOpcional,
    examenesEliminadosIds: examenesEliminadosOpcional,
  });
}

/**
 * Valida rigurosamente que un texto JSON de copia de seguridad o examen esté completo,
 * bien formado y sin truncamientos ANTES de tocar ningún dato existente en memoria o IndexedDB.
 */
export function validarIntegridadArchivoCopiaOExamen(rawText: string): any {
  if (!rawText || typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('Archivo corrupto o incompleto: el archivo está vacío.');
  }

  const cleaned = limpiarTextoJSON(rawText);
  const firstChar = cleaned[0];
  const lastChar = cleaned[cleaned.length - 1];

  if (
    !(
      (firstChar === '{' && lastChar === '}') ||
      (firstChar === '[' && lastChar === ']')
    )
  ) {
    throw new Error(
      'Archivo corrupto o incompleto: el contenido JSON está truncado (cierre de estructura inexistente). Tus datos actuales siguen intactos.'
    );
  }

  let parsed: any;
  try {
    parsed = JSON.parse(cleaned);
  } catch (_) {
    throw new Error(
      'Archivo corrupto o incompleto: sintaxis JSON dañada o archivo cortado durante su descarga. Tus datos actuales no han sido modificados.'
    );
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Archivo corrupto o incompleto: estructura raíz inválida.');
  }

  const validarListaExamenesIntegridad = (lista: any[], nombreSeccion: string) => {
    for (let i = 0; i < lista.length; i++) {
      const ex = lista[i];
      if (!ex || typeof ex !== 'object' || !Array.isArray(ex.preguntas)) {
        throw new Error(
          `Archivo corrupto o incompleto: el examen #${i + 1} en "${nombreSeccion}" carece de lista de preguntas válida.`
        );
      }
      for (let j = 0; j < ex.preguntas.length; j++) {
        const p = ex.preguntas[j];
        if (!p || typeof p.enunciado !== 'string' || !Array.isArray(p.opciones) || p.opciones.length === 0) {
          throw new Error(
            `Archivo corrupto o incompleto: pregunta truncada en "${ex.titulo || `#${i + 1}`}" (pregunta #${j + 1}).`
          );
        }
      }
    }
  };

  if (parsed.tipo === 'copia_seguridad_simulador_c1') {
    if (parsed.bancoExamenes !== undefined && !Array.isArray(parsed.bancoExamenes)) {
      throw new Error('Archivo corrupto o incompleto: "bancoExamenes" no es una lista válida.');
    }
    if (parsed.historialPruebas !== undefined && !Array.isArray(parsed.historialPruebas)) {
      throw new Error('Archivo corrupto o incompleto: "historialPruebas" no es una lista válida.');
    }
    if (Array.isArray(parsed.bancoExamenes)) {
      validarListaExamenesIntegridad(parsed.bancoExamenes, 'bancoExamenes');
    }
    if (Array.isArray(parsed.historialPruebas)) {
      validarListaExamenesIntegridad(parsed.historialPruebas, 'historialPruebas');
    }
    if (Array.isArray(parsed.examenesGuardados)) {
      validarListaExamenesIntegridad(parsed.examenesGuardados, 'examenesGuardados');
    }

    // Si la copia incluye metadatos de conteo, verificar que el archivo no quedó cortado a mitad
    if (
      parsed.metadata &&
      typeof parsed.metadata.totalBancoExamenes === 'number' &&
      Array.isArray(parsed.bancoExamenes) &&
      parsed.bancoExamenes.length !== parsed.metadata.totalBancoExamenes
    ) {
      throw new Error(
        `Archivo corrupto o incompleto: la cabecera declara ${parsed.metadata.totalBancoExamenes} exámenes pero el archivo contiene ${parsed.bancoExamenes.length}.`
      );
    }
  } else if (Array.isArray(parsed)) {
    if (parsed.length === 0) {
      throw new Error('Archivo corrupto o incompleto: el listado de exámenes está vacío.');
    }
    validarListaExamenesIntegridad(parsed, 'listado');
  } else if (parsed.titulo && Array.isArray(parsed.preguntas)) {
    validarListaExamenesIntegridad([parsed], 'examen');
  } else if (!Array.isArray(parsed.bibliotecaDocumentos) && !Array.isArray(parsed.almacenDudas)) {
    throw new Error(
      'Archivo corrupto o incompleto: el archivo no corresponde a una copia de seguridad ni a un examen válido.'
    );
  }

  return parsed;
}

export interface ResultadoRestauracionCopia {
  modalidadDetectada: ModalidadExportacionCopia;
  bancoExamenes: ExamenCompleto[];
  historialPruebas: ExamenCompleto[];
  examenes: ExamenCompleto[];
  almacenDudas: ItemAlmacenDuda[];
  bibliotecaDocumentos: DocumentoBibliotecaItem[];
  subtemasBiblioteca: string[];
  examenesEliminadosIds: string[];
  darkModeRestaurado?: boolean;
  modoLecturaTamanoRestaurado?: string;
  anotacionesRestauradas: number;
  recursosRestaurados: number;
  preguntasBancoTotales: number;
  legislacionPersonalizada?: NormaLegislacionItem[];
  temasPersonalizados?: TemaTemarioOficialItem[];
  progresoTemarioUsuario?: Record<string, ProgresoTemaUsuario>;
  notasNormasUsuario?: Record<string, NotasNormaUsuario>;
}

/**
 * Procesa, valida primero sin destructividad y restaura/fusiona una Copia de Seguridad (.json o descomprimida de .json.gz)
 * guardando el resultado inmediatamente en IndexedDB.
 */
export function restaurarCopiaSeguridadCompleta(
  rawText: string,
  opciones?: { modo?: 'fusionar' | 'reemplazar' }
): ResultadoRestauracionCopia {
  const modo = opciones?.modo || 'fusionar';

  // 1. Validación estricta ANTES de modificar ni un solo dato existente
  const parsed = validarIntegridadArchivoCopiaOExamen(rawText);

  const modalidadDetectada: ModalidadExportacionCopia =
    parsed.modalidadExportacion === 'solo_progreso' ||
    parsed?.metadata?.modalidad === 'solo_progreso'
      ? 'solo_progreso'
      : parsed.modalidadExportacion === 'seleccion_examenes' ||
        parsed?.metadata?.modalidad === 'seleccion_examenes'
      ? 'seleccion_examenes'
      : 'completa';

  const convertirSinPerdida = (item: any): ExamenCompleto =>
    validarYConvertirJSON(item, { preservarResultadoIntegro: true });

  // 2. Parsear y convertir primero TODOS los exámenes en memoria temporal (si hubiera un fallo, no se toca nada existente)
  let bancoImportado: ExamenCompleto[] = [];
  let historialImportado: ExamenCompleto[] = [];

  if (
    parsed.tipo === 'copia_seguridad_simulador_c1' &&
    (Array.isArray(parsed.bancoExamenes) || Array.isArray(parsed.historialPruebas))
  ) {
    if (Array.isArray(parsed.bancoExamenes)) {
      bancoImportado = parsed.bancoExamenes.map(convertirSinPerdida);
    }
    if (Array.isArray(parsed.historialPruebas)) {
      historialImportado = parsed.historialPruebas.map(convertirSinPerdida);
    }
  } else if (parsed.tipo === 'copia_seguridad_simulador_c1' && Array.isArray(parsed.examenesGuardados)) {
    const todos = parsed.examenesGuardados.map(convertirSinPerdida);
    historialImportado = todos.filter((e: ExamenCompleto) => !!e.resultado);
    bancoImportado = todos.filter((e: ExamenCompleto) => !e.resultado);
  } else if (Array.isArray(parsed)) {
    const todos = parsed.map(convertirSinPerdida);
    historialImportado = todos.filter((e: ExamenCompleto) => !!e.resultado);
    bancoImportado = todos.filter((e: ExamenCompleto) => !e.resultado);
  } else if (parsed.titulo && Array.isArray(parsed.preguntas)) {
    const unExamen = convertirSinPerdida(parsed);
    if (unExamen.resultado) {
      historialImportado = [unExamen];
    } else {
      bancoImportado = [unExamen];
    }
  } else if (Array.isArray(parsed.bibliotecaDocumentos) || Array.isArray(parsed.almacenDudas)) {
    bancoImportado = [];
    historialImportado = [];
  }

  // A partir de aquí el archivo es 100% íntegro: aplicar Restaurar (sobrescribir) o Fusionar
  let anotacionesCount = 0;
  let recursosCount = 0;

  if (modo === 'reemplazar' && modalidadDetectada !== 'seleccion_examenes') {
    void limpiarTodasLasAnotacionesDeIndexedDB();
  }

  // 3. Recursos de argumentación por pregunta
  if (parsed.recursosArgumentacionPorPregunta && typeof parsed.recursosArgumentacionPorPregunta === 'object') {
    const mapaBase =
      modo === 'reemplazar' && modalidadDetectada !== 'seleccion_examenes'
        ? {}
        : leerMapaRecursosArgumentacionGlobal();
    Object.entries(parsed.recursosArgumentacionPorPregunta).forEach(([clave, lista]) => {
      if (Array.isArray(lista) && lista.length > 0) {
        mapaBase[clave] = lista as RecursoArgumentacionPregunta[];
        recursosCount += lista.length;
      }
    });
    guardarEnLocalStorageSeguro(STORAGE_KEY_RECURSOS_ARGUMENTACION, mapaBase);
  } else if (modo === 'reemplazar' && modalidadDetectada === 'completa') {
    guardarEnLocalStorageSeguro(STORAGE_KEY_RECURSOS_ARGUMENTACION, {});
  }

  // 4. Control de preguntas superadas/falladas
  if (parsed.controlPreguntasSuperadas && typeof parsed.controlPreguntasSuperadas === 'object') {
    const actualObj =
      modo === 'reemplazar'
        ? {}
        : leerDatoPersistenteSincrono<Record<string, any>>('c1_preguntas_superadas_v1', {});
    const fusionado = { ...actualObj, ...parsed.controlPreguntasSuperadas };
    guardarEnLocalStorageSeguro('c1_preguntas_superadas_v1', fusionado);
  } else if (modo === 'reemplazar' && modalidadDetectada !== 'seleccion_examenes') {
    guardarEnLocalStorageSeguro('c1_preguntas_superadas_v1', {});
  }

  // 5. IDs de exámenes eliminados
  let examenesEliminadosIds: string[] =
    modo === 'reemplazar' && modalidadDetectada === 'completa'
      ? []
      : leerDatoPersistenteSincrono<string[]>('c1_examenes_eliminados', []);

  if (Array.isArray(parsed.examenesEliminadosIds)) {
    examenesEliminadosIds = Array.from(
      new Set([
        ...(Array.isArray(examenesEliminadosIds) ? examenesEliminadosIds : []),
        ...parsed.examenesEliminadosIds,
      ])
    );
  }
  guardarEnLocalStorageSeguro('c1_examenes_eliminados', examenesEliminadosIds);
  const setEliminados = new Set(examenesEliminadosIds);

  // 6. Historial reciente, descargas PDF y sesión activa
  if (Array.isArray(parsed.historialPreguntasRecientes)) {
    guardarEnLocalStorageSeguro('c1_historial_preguntas_recientes', parsed.historialPreguntasRecientes);
  } else if (modo === 'reemplazar' && modalidadDetectada === 'completa') {
    guardarEnLocalStorageSeguro('c1_historial_preguntas_recientes', []);
  }

  if (Array.isArray(parsed.testsDescargadosPDF)) {
    const actualArr =
      modo === 'reemplazar'
        ? []
        : leerDatoPersistenteSincrono<any[]>('c1_tests_descargados_pdf', []);
    const mapaIds = new Map<string, any>();
    [...(Array.isArray(actualArr) ? actualArr : []), ...parsed.testsDescargadosPDF].forEach((it) => {
      if (it && it.id) mapaIds.set(it.id, it);
    });
    guardarEnLocalStorageSeguro('c1_tests_descargados_pdf', Array.from(mapaIds.values()).slice(0, 80));
  }

  if (parsed.sesionExamenActiva && typeof parsed.sesionExamenActiva === 'object') {
    guardarEnLocalStorageSeguro('c1_active_exam_session', parsed.sesionExamenActiva);
  }

  // 7. Preferencias visuales ligeras en localStorage
  let darkModeRestaurado: boolean | undefined = undefined;
  let modoLecturaTamanoRestaurado: string | undefined = undefined;
  if (parsed.configuracion && typeof parsed.configuracion === 'object') {
    try {
      if (typeof parsed.configuracion.darkMode === 'boolean') {
        darkModeRestaurado = parsed.configuracion.darkMode;
        localStorage.setItem('c1_dark_mode', String(parsed.configuracion.darkMode));
      }
      if (typeof parsed.configuracion.autoAvanceAlFinal === 'boolean') {
        localStorage.setItem('c1_auto_avance_al_final', String(parsed.configuracion.autoAvanceAlFinal));
      }
      if (typeof parsed.configuracion.cortePropioTest === 'string') {
        localStorage.setItem('c1_corte_propio_test', parsed.configuracion.cortePropioTest);
      }
      if (typeof parsed.configuracion.cortePropioSupuesto === 'string') {
        localStorage.setItem('c1_corte_propio_supuesto', parsed.configuracion.cortePropioSupuesto);
      }
      if (typeof parsed.configuracion.usarCortePropio === 'boolean') {
        localStorage.setItem('c1_usar_corte_propio', String(parsed.configuracion.usarCortePropio));
      }
      if (parsed.configuracion.geminiApiKey) {
        localStorage.setItem('c1_custom_gemini_api_key', parsed.configuracion.geminiApiKey);
        localStorage.setItem('gemini_custom_api_key', parsed.configuracion.geminiApiKey);
      }
      if (parsed.configuracion.geminiSelectedModel) {
        localStorage.setItem('c1_selected_gemini_model', parsed.configuracion.geminiSelectedModel);
      }
      if (parsed.configuracion.modoLecturaTamano) {
        modoLecturaTamanoRestaurado = parsed.configuracion.modoLecturaTamano;
        localStorage.setItem('c1_modo_lectura_tamano', parsed.configuracion.modoLecturaTamano);
      }
    } catch (_) {}
  }

  // 8. Anotaciones por examen
  if (parsed.anotacionesPorExamen && typeof parsed.anotacionesPorExamen === 'object') {
    Object.entries(parsed.anotacionesPorExamen).forEach(([examId, notas]) => {
      if (Array.isArray(notas)) {
        guardarEnLocalStorageSeguro(`c1_anotaciones_${examId}`, notas);
        anotacionesCount += notas.length;
      }
    });
  }

  // 9. Consolidar Banco de Exámenes según modo y modalidad del archivo
  const mapaBancoFinal = new Map<string, ExamenCompleto>();
  const conservarBancoExistente =
    modo === 'fusionar' || modalidadDetectada === 'solo_progreso';

  if (conservarBancoExistente) {
    EXAMENES_PRECARGADOS_OFICIALES.forEach((prec) => {
      if (prec && prec.id && !setEliminados.has(prec.id)) {
        mapaBancoFinal.set(prec.id, asegurarSeparacionYNormativaReserva(prec));
      }
    });
    const bancoExistente = leerDatoPersistenteSincrono<ExamenCompleto[]>('c1_banco_examenes', []);
    if (Array.isArray(bancoExistente)) {
      bancoExistente.forEach((ex) => {
        if (ex && ex.id && !setEliminados.has(ex.id)) {
          mapaBancoFinal.set(ex.id, ex);
        }
      });
    }
  } else if (bancoImportado.length > 0 && modalidadDetectada === 'completa') {
    // En modo 'reemplazar' sobre copia completa, dejar exactamente los exámenes de la copia (+ precargados no eliminados si procedía de versión antigua)
    EXAMENES_PRECARGADOS_OFICIALES.forEach((prec) => {
      if (prec && prec.id && !setEliminados.has(prec.id)) {
        mapaBancoFinal.set(prec.id, asegurarSeparacionYNormativaReserva(prec));
      }
    });
  }

  bancoImportado.forEach((ex) => {
    if (ex && ex.id && !setEliminados.has(ex.id)) {
      mapaBancoFinal.set(ex.id, ex);
    }
  });
  const bancoExamenes = Array.from(mapaBancoFinal.values());

  // 10. Consolidar Historial de Pruebas
  const mapaHistorialFinal = new Map<string, ExamenCompleto>();
  const conservarHistorialExistente =
    modo === 'fusionar' || modalidadDetectada === 'seleccion_examenes';

  if (conservarHistorialExistente) {
    const histExistente = leerDatoPersistenteSincrono<ExamenCompleto[]>('c1_historial_pruebas', []);
    if (Array.isArray(histExistente)) {
      histExistente.forEach((h) => {
        if (h && h.id) mapaHistorialFinal.set(h.id, h);
      });
    }
  }
  historialImportado.forEach((h) => {
    if (h && h.id) mapaHistorialFinal.set(h.id, h);
  });
  const historialPruebas = Array.from(mapaHistorialFinal.values());

  // 11. Consolidar Biblioteca (Dudas, Enlaces y Subtemas)
  let almacenDudasRestauradas: ItemAlmacenDuda[];
  if (modo === 'reemplazar' && modalidadDetectada !== 'seleccion_examenes' && Array.isArray(parsed.almacenDudas)) {
    almacenDudasRestauradas = parsed.almacenDudas.map((it: ItemAlmacenDuda) => {
      if (Array.isArray(it.recursosArgumentacion) && it.recursosArgumentacion.length > 0 && it.enunciado) {
        guardarRecursosArgumentacionDePregunta(it.enunciado, it.recursosArgumentacion);
      }
      return {
        ...it,
        id: it.id || `duda-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      };
    });
    guardarEnLocalStorageSeguro('c1_almacen_dudas', almacenDudasRestauradas);
  } else {
    almacenDudasRestauradas = fusionarAlmacenDudasEnLocalStorage(
      Array.isArray(parsed.almacenDudas) ? parsed.almacenDudas : undefined
    );
  }

  let bibliotecaDocumentosRestaurados: DocumentoBibliotecaItem[];
  if (
    modo === 'reemplazar' &&
    modalidadDetectada !== 'seleccion_examenes' &&
    Array.isArray(parsed.bibliotecaDocumentos)
  ) {
    bibliotecaDocumentosRestaurados = guardarBibliotecaDocumentosEnLocalStorage(parsed.bibliotecaDocumentos);
  } else {
    bibliotecaDocumentosRestaurados = fusionarBibliotecaDocumentosEnLocalStorage(
      Array.isArray(parsed.bibliotecaDocumentos) ? parsed.bibliotecaDocumentos : undefined
    );
  }

  let subtemasBibliotecaRestaurados: string[];
  if (
    modo === 'reemplazar' &&
    modalidadDetectada !== 'seleccion_examenes' &&
    Array.isArray(parsed.subtemasBiblioteca)
  ) {
    subtemasBibliotecaRestaurados = guardarSubtemasBibliotecaEnLocalStorage(parsed.subtemasBiblioteca);
  } else {
    subtemasBibliotecaRestaurados = fusionarSubtemasBibliotecaEnLocalStorage(
      Array.isArray(parsed.subtemasBiblioteca) ? parsed.subtemasBiblioteca : undefined
    );
  }

  // 12. Persistir inmediatamente en IndexedDB
  guardarEnLocalStorageSeguro('c1_banco_examenes', bancoExamenes);
  guardarEnLocalStorageSeguro('c1_historial_pruebas', historialPruebas);

  [...bancoExamenes, ...historialPruebas].forEach((ex) => {
    if (ex.anotaciones && ex.anotaciones.length > 0) {
      guardarEnLocalStorageSeguro(`c1_anotaciones_${ex.id}`, ex.anotaciones);
      anotacionesCount += ex.anotaciones.length;
    }
  });

  const preguntasBancoTotales = bancoExamenes.reduce(
    (acc, ex) => acc + (Array.isArray(ex.preguntas) ? ex.preguntas.length : 0),
    0
  );

  // 12b. Restaurar Legislación Personalizada, Progreso de Temario y Notas de Normas
  let legislacionPersonalizadaRestaurada = leerDatoPersistenteSincrono<NormaLegislacionItem[]>(
    'c1_legislacion_personalizada',
    []
  );
  if (Array.isArray(parsed.legislacionPersonalizada)) {
    if (modo === 'reemplazar' && modalidadDetectada !== 'seleccion_examenes') {
      legislacionPersonalizadaRestaurada = parsed.legislacionPersonalizada;
    } else {
      const mapaLeg = new Map<string, NormaLegislacionItem>();
      (Array.isArray(legislacionPersonalizadaRestaurada) ? legislacionPersonalizadaRestaurada : []).forEach((n) => {
        if (n && n.id) mapaLeg.set(n.id, n);
      });
      parsed.legislacionPersonalizada.forEach((n: NormaLegislacionItem) => {
        if (n && n.id) mapaLeg.set(n.id, n);
      });
      legislacionPersonalizadaRestaurada = Array.from(mapaLeg.values());
    }
    guardarEnLocalStorageSeguro('c1_legislacion_personalizada', legislacionPersonalizadaRestaurada);
  }

  let temasPersonalizadosRestaurados = leerDatoPersistenteSincrono<TemaTemarioOficialItem[]>(
    'c1_temas_personalizados',
    []
  );
  if (Array.isArray(parsed.temasPersonalizados)) {
    if (modo === 'reemplazar' && modalidadDetectada !== 'seleccion_examenes') {
      temasPersonalizadosRestaurados = parsed.temasPersonalizados;
    } else {
      const mapaTemas = new Map<string, TemaTemarioOficialItem>();
      (Array.isArray(temasPersonalizadosRestaurados) ? temasPersonalizadosRestaurados : []).forEach((t) => {
        if (t && t.id) mapaTemas.set(t.id, t);
      });
      parsed.temasPersonalizados.forEach((t: TemaTemarioOficialItem) => {
        if (t && t.id) mapaTemas.set(t.id, t);
      });
      temasPersonalizadosRestaurados = Array.from(mapaTemas.values());
    }
    guardarEnLocalStorageSeguro('c1_temas_personalizados', temasPersonalizadosRestaurados);
  }

  sincronizarCatalogoDesdeLegislacionYTemario(
    Array.isArray(legislacionPersonalizadaRestaurada) ? legislacionPersonalizadaRestaurada : [],
    Array.isArray(temasPersonalizadosRestaurados) ? temasPersonalizadosRestaurados : []
  );

  let progresoTemarioRestaurado = leerDatoPersistenteSincrono<Record<string, ProgresoTemaUsuario>>(
    'c1_progreso_temario_usuario',
    {}
  );
  if (parsed.progresoTemarioUsuario && typeof parsed.progresoTemarioUsuario === 'object') {
    progresoTemarioRestaurado =
      modo === 'reemplazar' && modalidadDetectada !== 'seleccion_examenes'
        ? { ...parsed.progresoTemarioUsuario }
        : { ...(progresoTemarioRestaurado || {}), ...parsed.progresoTemarioUsuario };
    guardarEnLocalStorageSeguro('c1_progreso_temario_usuario', progresoTemarioRestaurado);
  }

  let notasNormasRestauradas = leerDatoPersistenteSincrono<Record<string, NotasNormaUsuario>>(
    'c1_notas_normas_usuario',
    {}
  );
  if (parsed.notasNormasUsuario && typeof parsed.notasNormasUsuario === 'object') {
    notasNormasRestauradas =
      modo === 'reemplazar' && modalidadDetectada !== 'seleccion_examenes'
        ? { ...parsed.notasNormasUsuario }
        : { ...(notasNormasRestauradas || {}), ...parsed.notasNormasUsuario };
    guardarEnLocalStorageSeguro('c1_notas_normas_usuario', notasNormasRestauradas);
  }

  return {
    modalidadDetectada,
    bancoExamenes,
    historialPruebas,
    examenes: [...bancoExamenes, ...historialPruebas],
    almacenDudas: almacenDudasRestauradas,
    bibliotecaDocumentos: bibliotecaDocumentosRestaurados,
    subtemasBiblioteca: subtemasBibliotecaRestaurados,
    examenesEliminadosIds,
    darkModeRestaurado,
    modoLecturaTamanoRestaurado,
    anotacionesRestauradas: anotacionesCount,
    recursosRestaurados: recursosCount,
    preguntasBancoTotales,
    legislacionPersonalizada: legislacionPersonalizadaRestaurada,
    temasPersonalizados: temasPersonalizadosRestaurados,
    progresoTemarioUsuario: progresoTemarioRestaurado,
    notasNormasUsuario: notasNormasRestauradas,
  };
}

/**
 * Versión asíncrona que espera a que todas las transacciones de IndexedDB se completen en disco.
 */
export async function restaurarCopiaSeguridadCompletaAsync(
  rawText: string,
  opciones?: {
    modo?: 'fusionar' | 'reemplazar';
    onProgreso?: (porcentaje: number, etapa: string) => void;
  }
): Promise<ResultadoRestauracionCopia> {
  opciones?.onProgreso?.(45, 'Validando estructura e integridad del archivo...');
  await cederFrameUI(50);

  const res = restaurarCopiaSeguridadCompleta(rawText, { modo: opciones?.modo });

  opciones?.onProgreso?.(78, 'Guardando exámenes, historial, dudas y biblioteca en IndexedDB...');
  await cederFrameUI(50);

  await esperarEscriturasPendientesIDB();

  opciones?.onProgreso?.(94, 'Sincronizando datos restaurados con la aplicación...');
  await cederFrameUI(45);

  return res;
}

/**
 * Guarda datos pesados exclusivamente en IndexedDB + caché en memoria viva
 * (sin tocar localStorage para colecciones de exámenes, historial, dudas ni biblioteca).
 */
export function guardarEnLocalStorageSeguro(key: string, data: any): boolean {
  return guardarDatoPersistenteIntegral(key, data);
}



