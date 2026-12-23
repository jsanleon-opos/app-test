import { ExamenCompleto, ItemAlmacenDuda, PreguntaExamen, ReferenciaBOE } from '../types';
import { resolverNormativaRevisionPregunta } from './boeUrlHelper';
import { leerDatoPersistenteSincrono } from './idbPersistentStore';
import { guardarEnLocalStorageSeguro } from './jsonExamHelper';

/**
 * Versión de la migración silenciosa de enlaces BOE.
 * Al arrancar la app, si la versión persistida es menor que esta constante, se ejecuta
 * un saneamiento automático no destructivo sobre todos los tests, historial, dudas y sesión activa.
 */
export const BOE_LINKS_MIGRATION_VERSION = 2;
export const KEY_BOE_LINKS_MIGRATION_IDB = 'c1_boe_links_migration_version';
export const KEY_BOE_LINKS_MIGRATION_LOCAL = 'boeLinksMigrationVersion';
const KEY_ACTIVE_EXAM_SESSION = 'c1_active_exam_session';

const CAMPOS_OBSOLETOS_BOE = ['boeId', 'lawId', 'boeUrl', 'lawUrl', 'urlBoe', 'codigoBoe'] as const;

export interface ResultadoSaneamientoPregunta {
  pregunta: PreguntaExamen;
  modificada: boolean;
}

export interface ResultadoSaneamientoExamen {
  examen: ExamenCompleto;
  preguntasRevisadas: number;
  preguntasReparadas: number;
}

export interface ResultadoSaneamientoDuda {
  item: ItemAlmacenDuda;
  modificada: boolean;
}

export interface ResultadoSaneamientoIntegralBOE {
  ejecutada: boolean;
  versionAplicada: number;
  bancoActualizado: ExamenCompleto[];
  historialActualizado: ExamenCompleto[];
  dudasActualizadas: ItemAlmacenDuda[];
  examenesRevisados: number;
  preguntasRevisadas: number;
  preguntasReparadas: number;
  dudasRevisadas: number;
  dudasReparadas: number;
  sesionActivaReparada: boolean;
}

function limpiarCamposObsoletosObjeto<T extends Record<string, any>>(
  obj: T
): { limpio: T; eliminoClaves: boolean } {
  let eliminoClaves = false;
  const copia: Record<string, any> = { ...obj };
  for (const clave of CAMPOS_OBSOLETOS_BOE) {
    if (clave in copia) {
      delete copia[clave];
      eliminoClaves = true;
    }
  }
  return { limpio: copia as T, eliminoClaves };
}

/**
 * Lee la versión actual de la migración de enlaces BOE desde localStorage / IndexedDB.
 */
export function obtenerVersionMigracionBOE(): number {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const rawLocal = window.localStorage.getItem(KEY_BOE_LINKS_MIGRATION_LOCAL);
      const parsedLocal = rawLocal ? Number.parseInt(rawLocal, 10) : NaN;
      if (Number.isFinite(parsedLocal) && parsedLocal > 0) {
        return parsedLocal;
      }
    }
  } catch {
    // Ignorar errores de acceso a localStorage en entornos restringidos
  }

  const storedIDB = leerDatoPersistenteSincrono<number>(KEY_BOE_LINKS_MIGRATION_IDB, 0);
  return typeof storedIDB === 'number' && Number.isFinite(storedIDB) ? storedIDB : 0;
}

/**
 * Registra la versión de migración BOE completada en localStorage e IndexedDB.
 */
export function guardarVersionMigracionBOE(version: number = BOE_LINKS_MIGRATION_VERSION): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(KEY_BOE_LINKS_MIGRATION_LOCAL, String(version));
    }
  } catch {
    // Ignorar
  }
  guardarEnLocalStorageSeguro(KEY_BOE_LINKS_MIGRATION_IDB, version);
}

/**
 * Recalcula de forma no destructiva `justificacionLegal.norma`, `articulo`, `codigoBOE` y `urlBOE`
 * para una pregunta concreta a partir de su texto original (`justificacionLegal.fundamento` y `enunciado`),
 * ignorando y limpiando cualquier código/URL precalculada o campos obsoletos (`boeId`, `lawId`, `boeUrl`).
 *
 * NO modifica en absoluto: respuestas, notas, recursosArgumentacion, reglaMnemotecnica,
 * analisisDistractores, catalogación del usuario, reservas ni historial.
 */
export function sanearPreguntaEnlacesBOE(pregunta: PreguntaExamen): ResultadoSaneamientoPregunta {
  if (!pregunta || typeof pregunta !== 'object') {
    return { pregunta, modificada: false };
  }

  const jlOriginal = (pregunta.justificacionLegal || {}) as ReferenciaBOE & Record<string, any>;

  // Recalcular estrictamente desde los textos originales (ignorando codigoBOE / urlBOE / boeId / lawId guardados)
  const normRes = resolverNormativaRevisionPregunta({
    enunciado: pregunta.enunciado,
    justificacionLegal: {
      norma: jlOriginal.norma,
      articulo: jlOriginal.articulo,
      fundamento: jlOriginal.fundamento,
    },
  });

  const { limpio: preguntaSinObsoletos, eliminoClaves: eliminoEnPregunta } =
    limpiarCamposObsoletosObjeto(pregunta as PreguntaExamen & Record<string, any>);
  const { limpio: jlSinObsoletos, eliminoClaves: eliminoEnJL } =
    limpiarCamposObsoletosObjeto(jlOriginal);

  const nuevaNorma = normRes.normaMostrar;
  const nuevoArticulo = normRes.articuloMostrar || '';
  const nuevoCodigoBOE = normRes.codigoBOE || '';
  const nuevaUrlBOE = normRes.urlBOE;

  const cambioNorma = (jlOriginal.norma || '') !== nuevaNorma;
  const cambioArticulo = (jlOriginal.articulo || '') !== nuevoArticulo;
  const cambioCodigo = (jlOriginal.codigoBOE || '') !== nuevoCodigoBOE;
  const cambioUrl = (jlOriginal.urlBOE || '') !== nuevaUrlBOE;
  const modificada =
    eliminoEnPregunta || eliminoEnJL || cambioNorma || cambioArticulo || cambioCodigo || cambioUrl;

  if (!modificada) {
    return { pregunta, modificada: false };
  }

  const nuevaJL: ReferenciaBOE = {
    ...jlSinObsoletos,
    norma: nuevaNorma,
    articulo: nuevoArticulo,
    codigoBOE: nuevoCodigoBOE,
    urlBOE: nuevaUrlBOE,
    fundamento: jlSinObsoletos.fundamento || '',
  };

  return {
    pregunta: {
      ...preguntaSinObsoletos,
      justificacionLegal: nuevaJL,
    },
    modificada: true,
  };
}

/**
 * Recalcula todos los enlaces BOE de un examen (banco o historial) preservando intactos
 * `resultado`, `anotaciones`, `importante`, `usosRegistrados`, `fecha`, `intentoNumero`, etc.
 */
export function sanearExamenEnlacesBOE(examen: ExamenCompleto): ResultadoSaneamientoExamen {
  if (!examen || !Array.isArray(examen.preguntas) || examen.preguntas.length === 0) {
    return { examen, preguntasRevisadas: 0, preguntasReparadas: 0 };
  }

  let preguntasReparadas = 0;
  const nuevasPreguntas = examen.preguntas.map((p) => {
    const res = sanearPreguntaEnlacesBOE(p);
    if (res.modificada) {
      preguntasReparadas++;
    }
    return res.pregunta;
  });

  if (preguntasReparadas === 0) {
    return {
      examen,
      preguntasRevisadas: examen.preguntas.length,
      preguntasReparadas: 0,
    };
  }

  return {
    examen: {
      ...examen,
      preguntas: nuevasPreguntas,
    },
    preguntasRevisadas: examen.preguntas.length,
    preguntasReparadas,
  };
}

/**
 * Recalcula los enlaces BOE de un ítem del Almacén de Dudas / Preguntas Relevantes sin alterar
 * comentarios del usuario, estado `resuelta`, `esFallada`, `recursosArgumentacion` ni fechas.
 */
export function sanearItemAlmacenDudaBOE(item: ItemAlmacenDuda): ResultadoSaneamientoDuda {
  if (!item || typeof item !== 'object' || !item.justificacionLegal) {
    return { item, modificada: false };
  }

  const jlOriginal = item.justificacionLegal as ReferenciaBOE & Record<string, any>;
  const normRes = resolverNormativaRevisionPregunta({
    enunciado: item.enunciado,
    justificacionLegal: {
      norma: jlOriginal.norma,
      articulo: jlOriginal.articulo,
      fundamento: jlOriginal.fundamento,
    },
  });

  const { limpio: itemSinObsoletos, eliminoClaves: eliminoEnItem } =
    limpiarCamposObsoletosObjeto(item as ItemAlmacenDuda & Record<string, any>);
  const { limpio: jlSinObsoletos, eliminoClaves: eliminoEnJL } =
    limpiarCamposObsoletosObjeto(jlOriginal);

  const nuevaNorma = normRes.normaMostrar;
  const nuevoArticulo = normRes.articuloMostrar || '';
  const nuevoCodigoBOE = normRes.codigoBOE || '';
  const nuevaUrlBOE = normRes.urlBOE;

  const modificada =
    eliminoEnItem ||
    eliminoEnJL ||
    (jlOriginal.norma || '') !== nuevaNorma ||
    (jlOriginal.articulo || '') !== nuevoArticulo ||
    (jlOriginal.codigoBOE || '') !== nuevoCodigoBOE ||
    (jlOriginal.urlBOE || '') !== nuevaUrlBOE;

  if (!modificada) {
    return { item, modificada: false };
  }

  return {
    item: {
      ...itemSinObsoletos,
      justificacionLegal: {
        ...jlSinObsoletos,
        norma: nuevaNorma,
        articulo: nuevoArticulo,
        codigoBOE: nuevoCodigoBOE,
        urlBOE: nuevaUrlBOE,
        fundamento: jlSinObsoletos.fundamento || '',
      },
    },
    modificada: true,
  };
}

/**
 * Sanea también una sesión de examen en curso guardada (`c1_active_exam_session`)
 * sin alterar respuestas marcadas, dudas, cronómetro ni progreso actual.
 */
export function sanearSesionActivaEnAlmacenamiento(): boolean {
  try {
    const sesion = leerDatoPersistenteSincrono<Record<string, any> | null>(
      KEY_ACTIVE_EXAM_SESSION,
      null
    );
    if (!sesion || typeof sesion !== 'object' || !sesion.examen) {
      return false;
    }

    const resExamen = sanearExamenEnlacesBOE(sesion.examen as ExamenCompleto);
    if (resExamen.preguntasReparadas > 0) {
      guardarEnLocalStorageSeguro(KEY_ACTIVE_EXAM_SESSION, {
        ...sesion,
        examen: resExamen.examen,
      });
      return true;
    }
  } catch {
    // Nunca interrumpir el arranque por un fallo al leer una sesión temporal
  }
  return false;
}

/**
 * Ejecuta el saneamiento integral de enlaces BOE sobre Banco de Exámenes, Historial de Pruebas,
 * Almacén de Dudas y sesión de examen en curso.
 * - Si `forzar` es false, respeta el control de versión (`boeLinksMigrationVersion = 2`) para ejecutarse
 *   una sola vez de forma silenciosa al arrancar la aplicación.
 * - Si `forzar` es true (botón "Reescanear enlaces BOE"), recalcula todo de inmediato y guarda cambios.
 */
export function ejecutarSaneamientoIntegralBOE(params: {
  bancoExamenes: ExamenCompleto[];
  historialPruebas: ExamenCompleto[];
  almacenDudas: ItemAlmacenDuda[];
  forzar?: boolean;
  persistir?: boolean;
}): ResultadoSaneamientoIntegralBOE {
  const {
    bancoExamenes,
    historialPruebas,
    almacenDudas,
    forzar = false,
    persistir = true,
  } = params;

  const versionActual = obtenerVersionMigracionBOE();
  if (!forzar && versionActual >= BOE_LINKS_MIGRATION_VERSION) {
    return {
      ejecutada: false,
      versionAplicada: versionActual,
      bancoActualizado: bancoExamenes,
      historialActualizado: historialPruebas,
      dudasActualizadas: almacenDudas,
      examenesRevisados: 0,
      preguntasRevisadas: 0,
      preguntasReparadas: 0,
      dudasRevisadas: 0,
      dudasReparadas: 0,
      sesionActivaReparada: false,
    };
  }

  let preguntasRevisadas = 0;
  let preguntasReparadas = 0;
  let huboCambioBanco = false;
  let huboCambioHistorial = false;
  let dudasReparadas = 0;

  const bancoActualizado = (bancoExamenes || []).map((ex) => {
    const res = sanearExamenEnlacesBOE(ex);
    preguntasRevisadas += res.preguntasRevisadas;
    preguntasReparadas += res.preguntasReparadas;
    if (res.preguntasReparadas > 0) huboCambioBanco = true;
    return res.examen;
  });

  const historialActualizado = (historialPruebas || []).map((ex) => {
    const res = sanearExamenEnlacesBOE(ex);
    preguntasRevisadas += res.preguntasRevisadas;
    preguntasReparadas += res.preguntasReparadas;
    if (res.preguntasReparadas > 0) huboCambioHistorial = true;
    return res.examen;
  });

  const dudasActualizadas = (almacenDudas || []).map((d) => {
    const res = sanearItemAlmacenDudaBOE(d);
    if (res.modificada) dudasReparadas++;
    return res.item;
  });

  const sesionActivaReparada = persistir ? sanearSesionActivaEnAlmacenamiento() : false;

  if (persistir) {
    if (huboCambioBanco || forzar) {
      guardarEnLocalStorageSeguro('c1_banco_examenes', bancoActualizado);
    }
    if (huboCambioHistorial || forzar) {
      guardarEnLocalStorageSeguro('c1_historial_pruebas', historialActualizado);
    }
    if (dudasReparadas > 0 || forzar) {
      guardarEnLocalStorageSeguro('c1_almacen_dudas', dudasActualizadas);
    }
    guardarVersionMigracionBOE(BOE_LINKS_MIGRATION_VERSION);
  }

  return {
    ejecutada: true,
    versionAplicada: BOE_LINKS_MIGRATION_VERSION,
    bancoActualizado,
    historialActualizado,
    dudasActualizadas,
    examenesRevisados: bancoActualizado.length + historialActualizado.length,
    preguntasRevisadas,
    preguntasReparadas,
    dudasRevisadas: dudasActualizadas.length,
    dudasReparadas,
    sesionActivaReparada,
  };
}
