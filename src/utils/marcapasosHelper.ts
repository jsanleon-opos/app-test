import { PreguntaExamen, TipoPrueba } from '../types';

export const CLAVE_LS_MODO_MARCAPASOS = 'c1_modo_marcapasos_activo';

/** Tiempo previo de lectura del relato del Supuesto Práctico (5:00 min = 300 s) */
export const TIEMPO_LECTURA_PREVIA_SUPUESTO_SEG = 300;

/** Tiempo objetivo por pregunta en Supuestos Prácticos (2:00 min = 120 s) */
export const TIEMPO_OBJETIVO_SUPUESTO_SEG = 120;

/** Tiempo objetivo por pregunta en Tests normativos (base 40 min / 70 preg = 34,2857 s -> 34 s visibles) */
export const TIEMPO_OBJETIVO_TEST_SEG = 34;

/** Base exacta para escalar el tiempo total de tests (2400 s / 70 preg = 34.2857... s) */
export const TIEMPO_EXACTO_TEST_SEG = 2400 / 70;

/** Porcentaje umbral de zona "Lectura / Ritmo rápido" (0% a 35% de T: <42s en supuesto, <12s en test) */
export const PROPORCION_UMBRAL_RAPIDO = 0.35;

/** Umbral de freno suave anti-precipitación en supuestos prácticos (<25 s) */
export const UMBRAL_FRENO_SUPUESTO_SEG = 25;

export interface ConfiguracionMarcapasos {
  esSupuesto: boolean;
  numPreguntasActivas: number;
  tiempoLecturaPreviaSegundos: number;
  tiempoObjetivoPorPreguntaSegundos: number;
  tiempoObjetivoExactoPorPreguntaSegundos: number;
  tiempoTotalObjetivoSegundos: number;
  umbralRapidoSegundos: number;
  umbralFrenoSupuestoSegundos: number;
}

export type EstadoRitmoPregunta = 'rapido' | 'optimo' | 'superado';

export interface EvaluacionPreguntaMarcapasos {
  estado: EstadoRitmoPregunta;
  porcentajeObjetivo: number;
  porcentajeBarra: number;
  etiqueta: string;
  umbralRapidoSegundos: number;
}

export type EstadoDesvioGlobal = 'rapido' | 'en_ritmo' | 'detras';

export interface EvaluacionDesvioGlobal {
  estado: EstadoDesvioGlobal;
  diferenciaSegundos: number;
  tiempoIdealAcumuladoSegundos: number;
  texto: string;
}

export interface ResumenRitmoExamen {
  tiempoMedioRealSegundos: number;
  tiempoObjetivoPorPreguntaSegundos: number;
  umbralRapidoSegundos: number;
  preguntasConTiempo: number;
  totalPreguntasEvaluadas: number;
  fallosTotales: number;
  fallosRapidos: number;
  fallosBajoFrenoSupuesto: number;
  esSupuesto: boolean;
  estadoRitmoMedio: EstadoRitmoPregunta;
  tieneDatosDesglosados: boolean;
}

/**
 * Lee la preferencia global de Modo Marcapasos desde localStorage (activado por defecto).
 */
export function leerPreferenciaModoMarcapasos(): boolean {
  try {
    const raw = localStorage.getItem(CLAVE_LS_MODO_MARCAPASOS);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

/**
 * Persiste la preferencia ligera de Modo Marcapasos en localStorage.
 */
export function guardarPreferenciaModoMarcapasos(activo: boolean): void {
  try {
    localStorage.setItem(CLAVE_LS_MODO_MARCAPASOS, activo ? 'true' : 'false');
  } catch {
    // Silenciar en entornos con storage restringido
  }
}

/**
 * Cuenta el número de preguntas activas evaluables de un examen (excluyendo reservas inactivas
 * para que un test de 70 + 5 reservas escale a N=70 y un supuesto de 20 + 5 reservas a N=20).
 */
export function contarPreguntasActivasExamen(preguntas: PreguntaExamen[] | undefined | null): number {
  if (!Array.isArray(preguntas) || preguntas.length === 0) return 0;

  const activasExplicitas = preguntas.filter((p) => p.activaEnEvaluacion === true);
  if (activasExplicitas.length > 0) {
    return activasExplicitas.length;
  }

  const ordinarias = preguntas.filter((p) => !p.esReserva && !p.esAnulada);
  if (ordinarias.length > 0) {
    return ordinarias.length;
  }

  return preguntas.length;
}

/**
 * Calcula automáticamente el tiempo objetivo por pregunta y total según el tipo de prueba y N preguntas activas.
 * - Supuesto (`tipo === 'supuesto'`): 5:00 min (300 s) de lectura previa del supuesto + 120 s/preg -> 300 + N * 120 s (20 preg = 45:00 exactos)
 * - Test normal: 34 s/preg (base 2400/70 = 34,28 s) -> Math.round(N * (2400 / 70)) (70 preg = 40:00 exactos)
 */
export function calcularConfiguracionMarcapasos(
  tipo: TipoPrueba,
  numPreguntasActivas: number
): ConfiguracionMarcapasos {
  const n = Math.max(1, Math.round(numPreguntasActivas || 1));
  const esSupuesto = tipo === 'supuesto';

  if (esSupuesto) {
    return {
      esSupuesto: true,
      numPreguntasActivas: n,
      tiempoLecturaPreviaSegundos: TIEMPO_LECTURA_PREVIA_SUPUESTO_SEG,
      tiempoObjetivoPorPreguntaSegundos: TIEMPO_OBJETIVO_SUPUESTO_SEG,
      tiempoObjetivoExactoPorPreguntaSegundos: TIEMPO_OBJETIVO_SUPUESTO_SEG,
      tiempoTotalObjetivoSegundos:
        TIEMPO_LECTURA_PREVIA_SUPUESTO_SEG + n * TIEMPO_OBJETIVO_SUPUESTO_SEG,
      umbralRapidoSegundos: Math.round(TIEMPO_OBJETIVO_SUPUESTO_SEG * PROPORCION_UMBRAL_RAPIDO), // 42s
      umbralFrenoSupuestoSegundos: UMBRAL_FRENO_SUPUESTO_SEG, // 25s
    };
  }

  return {
    esSupuesto: false,
    numPreguntasActivas: n,
    tiempoLecturaPreviaSegundos: 0,
    tiempoObjetivoPorPreguntaSegundos: TIEMPO_OBJETIVO_TEST_SEG,
    tiempoObjetivoExactoPorPreguntaSegundos: TIEMPO_EXACTO_TEST_SEG,
    tiempoTotalObjetivoSegundos: Math.round(n * TIEMPO_EXACTO_TEST_SEG),
    umbralRapidoSegundos: Math.round(TIEMPO_OBJETIVO_TEST_SEG * PROPORCION_UMBRAL_RAPIDO), // 12s
    umbralFrenoSupuestoSegundos: UMBRAL_FRENO_SUPUESTO_SEG,
  };
}

/**
 * Formatea segundos en formato MM:SS (o H:MM:SS si supera 1 hora).
 */
export function formatearTiempoMarcapasos(segundos: number): string {
  const s = Math.max(0, Math.round(segundos || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

/**
 * Formatea una desviación compacta para mensajes de texto (ej. "3:15", "0:45", "1:02:10").
 */
export function formatearDesvioCorto(segundosAbs: number): string {
  const s = Math.max(0, Math.round(segundosAbs || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }
  return `${m}:${String(sec).padStart(2, '0')}`;
}

/**
 * Evalúa el estado visual (3 colores) del reloj de la pregunta actual frente a su tiempo objetivo T:
 * - 0 a <35% de T: "Lectura / Ritmo rápido" (azul/ámbar suave)
 * - 35% a 100% de T: "Ritmo óptimo" (verde)
 * - >100% de T: "Tiempo objetivo superado" (naranja/rojo)
 */
export function evaluarEstadoPreguntaMarcapasos(
  segundosPregunta: number,
  tiempoObjetivoPorPreguntaSegundos: number
): EvaluacionPreguntaMarcapasos {
  const T = Math.max(1, tiempoObjetivoPorPreguntaSegundos);
  const segs = Math.max(0, segundosPregunta || 0);
  const umbralRapido = Math.round(T * PROPORCION_UMBRAL_RAPIDO);
  const porcentajeObjetivo = (segs / T) * 100;
  const porcentajeBarra = Math.min(100, Math.max(0, porcentajeObjetivo));

  if (segs > T) {
    return {
      estado: 'superado',
      porcentajeObjetivo,
      porcentajeBarra: 100,
      etiqueta: 'Tiempo objetivo superado',
      umbralRapidoSegundos: umbralRapido,
    };
  }

  if (segs < umbralRapido) {
    return {
      estado: 'rapido',
      porcentajeObjetivo,
      porcentajeBarra,
      etiqueta: 'Lectura / Ritmo rápido',
      umbralRapidoSegundos: umbralRapido,
    };
  }

  return {
    estado: 'optimo',
    porcentajeObjetivo,
    porcentajeBarra,
    etiqueta: 'Ritmo óptimo',
    umbralRapidoSegundos: umbralRapido,
  };
}

/**
 * Compara el tiempo transcurrido real frente al tiempo ideal acumulado para las preguntas ya respondidas.
 * Si aún no se ha respondido ninguna pregunta, evalúa si la lectura de la 1.ª pregunta supera su objetivo.
 */
export function calcularDesvioGlobalMarcapasos(params: {
  tiempoTranscurridoSegundos: number;
  preguntasRespondidas: number;
  tiempoObjetivoExactoPorPreguntaSegundos: number;
  /** Tiempo previo de lectura del supuesto (300 s = 5 min en supuestos) */
  tiempoLecturaPreviaSegundos?: number;
  /** Opcional para simulacros mixtos (70 test + 20 supuesto): suma exacta del tiempo ideal de las preguntas ya respondidas */
  tiempoIdealAcumuladoPersonalizadoSegundos?: number;
}): EvaluacionDesvioGlobal {
  const {
    tiempoTranscurridoSegundos,
    preguntasRespondidas,
    tiempoObjetivoExactoPorPreguntaSegundos,
    tiempoLecturaPreviaSegundos = 0,
    tiempoIdealAcumuladoPersonalizadoSegundos,
  } = params;

  const transcurrido = Math.max(0, Math.round(tiempoTranscurridoSegundos || 0));
  const lecturaPrevia = Math.max(0, Math.round(tiempoLecturaPreviaSegundos || 0));
  const objetivoUnitario = Math.max(1, tiempoObjetivoExactoPorPreguntaSegundos || TIEMPO_OBJETIVO_TEST_SEG);

  // Tolerancia razonable para considerar "En ritmo" sin parpadeos constantes
  const tolerancia = Math.max(10, Math.min(25, Math.round(objetivoUnitario * 0.25)));

  if (preguntasRespondidas <= 0) {
    if (lecturaPrevia > 0 && transcurrido <= lecturaPrevia) {
      return {
        estado: 'en_ritmo',
        diferenciaSegundos: 0,
        tiempoIdealAcumuladoSegundos: lecturaPrevia,
        texto: `Lectura del supuesto (${formatearDesvioCorto(lecturaPrevia - transcurrido)} rest.)`,
      };
    }

    const tiempoBasePrimera = lecturaPrevia + Math.round(objetivoUnitario);
    if (transcurrido > tiempoBasePrimera + tolerancia) {
      const retraso = transcurrido - tiempoBasePrimera;
      return {
        estado: 'detras',
        diferenciaSegundos: retraso,
        tiempoIdealAcumuladoSegundos: tiempoBasePrimera,
        texto: `Vas ${formatearDesvioCorto(retraso)} por detrás`,
      };
    }
    return {
      estado: 'en_ritmo',
      diferenciaSegundos: 0,
      tiempoIdealAcumuladoSegundos: tiempoBasePrimera,
      texto: 'En ritmo',
    };
  }

  const tiempoIdeal =
    typeof tiempoIdealAcumuladoPersonalizadoSegundos === 'number' &&
    tiempoIdealAcumuladoPersonalizadoSegundos > 0
      ? Math.round(tiempoIdealAcumuladoPersonalizadoSegundos) + lecturaPrevia
      : lecturaPrevia + Math.round(preguntasRespondidas * objetivoUnitario);

  const diferencia = transcurrido - tiempoIdeal;

  if (diferencia < -tolerancia) {
    const adelanto = Math.abs(diferencia);
    return {
      estado: 'rapido',
      diferenciaSegundos: diferencia,
      tiempoIdealAcumuladoSegundos: tiempoIdeal,
      texto: `Vas ${formatearDesvioCorto(adelanto)} más rápido que el ritmo objetivo`,
    };
  }

  if (diferencia > tolerancia) {
    return {
      estado: 'detras',
      diferenciaSegundos: diferencia,
      tiempoIdealAcumuladoSegundos: tiempoIdeal,
      texto: `Vas ${formatearDesvioCorto(diferencia)} por detrás`,
    };
  }

  return {
    estado: 'en_ritmo',
    diferenciaSegundos: diferencia,
    tiempoIdealAcumuladoSegundos: tiempoIdeal,
    texto: 'En ritmo',
  };
}

/**
 * Calcula las estadísticas de ritmo para la pantalla de resultados final:
 * - Tiempo medio real por pregunta frente al objetivo
 * - Cuántas preguntas falladas se respondieron por debajo del umbral rápido (<35% de T)
 */
export function calcularResumenRitmoResultados(params: {
  preguntas: PreguntaExamen[];
  respuestasPorPreguntaId: Record<number, string>;
  tiemposPorPregunta?: Record<number, number>;
  tipo: TipoPrueba;
  tiempoObjetivoPorPreguntaOpcional?: number;
  duracionSegundos?: number;
}): ResumenRitmoExamen {
  const {
    preguntas,
    respuestasPorPreguntaId,
    tiemposPorPregunta,
    tipo,
    tiempoObjetivoPorPreguntaOpcional,
    duracionSegundos = 0,
  } = params;

  const esSupuesto = tipo === 'supuesto';
  const tiempoObjetivo =
    tiempoObjetivoPorPreguntaOpcional && tiempoObjetivoPorPreguntaOpcional > 0
      ? Math.round(tiempoObjetivoPorPreguntaOpcional)
      : esSupuesto
      ? TIEMPO_OBJETIVO_SUPUESTO_SEG
      : TIEMPO_OBJETIVO_TEST_SEG;

  const umbralRapido = Math.round(tiempoObjetivo * PROPORCION_UMBRAL_RAPIDO);
  const preguntasActivas = preguntas.filter((p) =>
    p.activaEnEvaluacion !== undefined ? p.activaEnEvaluacion : !p.esAnulada && !p.esReserva
  );
  const listaEvaluar = preguntasActivas.length > 0 ? preguntasActivas : preguntas;

  const tiemposMap = tiemposPorPregunta || {};
  const entradasTiempo = listaEvaluar
    .map((p) => {
      const val = tiemposMap[p.id];
      return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : null;
    })
    .filter((v): v is number => v !== null);

  const tieneDatosDesglosados = entradasTiempo.length > 0;
  let tiempoMedioReal = 0;

  if (tieneDatosDesglosados) {
    const suma = entradasTiempo.reduce((acc, v) => acc + v, 0);
    tiempoMedioReal = Math.round(suma / entradasTiempo.length);
  } else if (duracionSegundos > 0 && listaEvaluar.length > 0) {
    const respondidasCount = listaEvaluar.filter((p) => Boolean(respuestasPorPreguntaId[p.id])).length;
    const divisor = respondidasCount > 0 ? respondidasCount : listaEvaluar.length;
    tiempoMedioReal = Math.round(duracionSegundos / divisor);
  }

  let fallosTotales = 0;
  let fallosRapidos = 0;
  let fallosBajoFrenoSupuesto = 0;

  listaEvaluar.forEach((preg) => {
    const resp = respuestasPorPreguntaId[preg.id];
    if (!resp || !resp.trim()) return;
    const opcionCorrecta = preg.opciones.find(
      (o) => o.esCorrecta === true || (o as any).esCorrecta === 'true'
    );
    const letraCorrecta = opcionCorrecta ? opcionCorrecta.id.toString().trim().toUpperCase() : '';
    const respLimpia = resp.trim().toUpperCase();

    if (letraCorrecta && respLimpia !== letraCorrecta) {
      fallosTotales++;
      const tPreg = tiemposMap[preg.id];
      if (typeof tPreg === 'number' && Number.isFinite(tPreg) && tPreg > 0) {
        if (tPreg < umbralRapido) {
          fallosRapidos++;
        }
        if (esSupuesto && tPreg < UMBRAL_FRENO_SUPUESTO_SEG) {
          fallosBajoFrenoSupuesto++;
        }
      }
    }
  });

  const evalMedio = evaluarEstadoPreguntaMarcapasos(tiempoMedioReal, tiempoObjetivo);

  return {
    tiempoMedioRealSegundos: tiempoMedioReal,
    tiempoObjetivoPorPreguntaSegundos: tiempoObjetivo,
    umbralRapidoSegundos: umbralRapido,
    preguntasConTiempo: entradasTiempo.length,
    totalPreguntasEvaluadas: listaEvaluar.length,
    fallosTotales,
    fallosRapidos,
    fallosBajoFrenoSupuesto,
    esSupuesto,
    estadoRitmoMedio: evalMedio.estado,
    tieneDatosDesglosados,
  };
}
