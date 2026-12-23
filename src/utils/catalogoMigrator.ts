import {
  ConvocatoriaAmbito,
  ExamenCompleto,
  PreguntaExamen,
  TematicaNormativaId,
} from '../types';
import {
  BLOQUES_CATALOGO_POR_ID,
  BloqueCatalogoId,
  CODIGOS_BLOQUE_VALIDOS,
  CodigoLeyCanonica,
  normalizarTemaIdCatalogo,
  obtenerCatalogoLeyesActivo,
  obtenerMapaLeyesActivo,
  obtenerMapaTemasActivo,
  obtenerTemasCatalogoActivo,
} from '../constants/catalogoMaestroC1';

/**
 * MOTOR DE MIGRACIÓN RETROCOMPATIBLE v3.8 Y GENERADOR CONFIGURABLE DE TESTS
 *
 * - 100% aditivo sobre v3.8: NUNCA elimina, renombra ni altera campos previos.
 * - Herencia automática en dos niveles (Examen/Supuesto <-> Pregunta).
 * - Generador exacto de 70 preguntas (o cantidad personalizada) por Bloque, Tema y Ley,
 *   respetando `requiereContexto: false` por defecto.
 */

function normalizarTextoPlano(txt: string): string {
  return (txt || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizarEnunciadoDedup(txt: string): string {
  return normalizarTextoPlano(txt)
    .replace(/^\d+[\.\)\-:\s]+/, '')
    .replace(/[¿?¡!.,;:()\[\]"'«»]/g, '')
    .trim();
}

export function normalizarBloqueCatalogo(raw?: unknown): BloqueCatalogoId | null {
  if (!raw || typeof raw !== 'string') return null;
  const limpio = raw.trim().toUpperCase();
  if (CODIGOS_BLOQUE_VALIDOS.has(limpio as BloqueCatalogoId)) {
    return limpio as BloqueCatalogoId;
  }
  const plano = normalizarTextoPlano(raw);
  if (/^b?1\b|bloque\s*(?:1|i)\b|organizacion\s+del\s+estado/.test(plano)) return 'B1';
  if (/^b?2\b|bloque\s*(?:2|ii)\b|oficinas\s+publicas|politicas\s+publicas/.test(plano)) return 'B2';
  if (/^b?3\b|bloque\s*(?:3|iii)\b|derecho\s+administrativo/.test(plano)) return 'B3';
  if (/^b?4\b|bloque\s*(?:4|iv)\b|gestion\s+de\s+personal|recursos\s+humanos|\brrhh\b/.test(plano)) return 'B4';
  if (/^b?5\b|bloque\s*(?:5|v)\b|gestion\s+financiera|presupuest/.test(plano)) return 'B5';
  if (/^b?6\b|bloque\s*(?:6|vi)\b|informatica|ofimatica/.test(plano)) return 'B6';
  if (/\bcam\b|comunidad\s+de\s+madrid|autonomic/.test(plano)) return 'CAM';
  return null;
}

export function normalizarCodigoLeyDesdeTexto(
  raw?: unknown,
  ambito?: ConvocatoriaAmbito
): CodigoLeyCanonica | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const catalogoActivo = obtenerCatalogoLeyesActivo();
  const mapaActivo = obtenerMapaLeyesActivo();

  const upper = trimmed.toUpperCase();
  if (mapaActivo[upper]) {
    return upper as CodigoLeyCanonica;
  }

  const plano = normalizarTextoPlano(trimmed);
  if (!plano || plano === 'otras' || plano === 'legislacion consolidada en www.boe.es' || plano === 'normativa oficial boe') {
    return null;
  }

  // 1. Coincidencia exacta contra aliases del catálogo activo (incluye normas personalizadas)
  for (const def of catalogoActivo) {
    if (def.codigo === 'OTRAS') continue;
    if (def.aliases.some((alias) => alias === plano)) {
      return def.codigo;
    }
  }

  // 2. Prioridad especial: diferenciar LRJSP_ORG (Organización AGE) de LRJSP (Derecho Admvo.)
  const mencionaLRJSP = /\b(?:lrjsp|40\/2015|regimen\s+juridico\s+del\s+sector\s+publico)\b/i.test(plano);
  const mencionaOrgAGE =
    /\b(?:titulo\s+i\b|organizacion\s+(?:de\s+la\s+)?age|subsecretari|secretari[oa]s?\s+generales?\s+tecnic|directores?\s+generales?|delegad[oa]s?\s+del\s+gobierno|subdelegad[oa]s?\s+del\s+gobierno|administracion\s+periferica|sector\s+publico\s+institucional|organismos?\s+autonomos?)\b/i.test(
      plano
    );
  if (mencionaLRJSP && mencionaOrgAGE) {
    return 'LRJSP_ORG';
  }

  // 3. Evaluar regex específicos del catálogo activo (priorizando personalizadas/CAM según ámbito)
  const personalizadas = catalogoActivo.filter((l) => l.esPersonalizada && l.codigo !== 'OTRAS');
  const resto = catalogoActivo.filter((l) => !l.esPersonalizada && l.codigo !== 'OTRAS');
  const ordenBase = [...personalizadas, ...resto];
  const ordenEvaluacion =
    ambito === 'CAM'
      ? [
          ...ordenBase.filter((l) => l.esCAM),
          ...ordenBase.filter((l) => !l.esCAM),
        ]
      : ordenBase;

  for (const def of ordenEvaluacion) {
    if (def.patronesRegex.some((re) => re.test(trimmed) || re.test(plano))) {
      return def.codigo;
    }
  }

  return null;
}

export function detectarLeyesCanonicasEnTexto(
  texto: string,
  ambito?: ConvocatoriaAmbito
): CodigoLeyCanonica[] {
  if (!texto || !texto.trim()) return [];
  const plano = normalizarTextoPlano(texto);
  const detectadas: CodigoLeyCanonica[] = [];
  const vistas = new Set<CodigoLeyCanonica>();
  const catalogoActivo = obtenerCatalogoLeyesActivo();

  const agregar = (code: CodigoLeyCanonica | null) => {
    if (!code || code === 'OTRAS' || vistas.has(code)) return;
    vistas.add(code);
    detectadas.push(code);
  };

  // Chequeo prioritario de código exacto si el texto ya es un alias corto
  agregar(normalizarCodigoLeyDesdeTexto(texto, ambito));

  const lista =
    ambito === 'CAM'
      ? [
          ...catalogoActivo.filter((l) => l.esCAM && l.codigo !== 'OTRAS'),
          ...catalogoActivo.filter((l) => !l.esCAM && l.codigo !== 'OTRAS'),
        ]
      : catalogoActivo.filter((l) => l.codigo !== 'OTRAS');

  for (const def of lista) {
    if (def.patronesRegex.some((re) => re.test(texto) || re.test(plano))) {
      if (def.codigo === 'LRJSP' && vistas.has('LRJSP_ORG') && !/\b(?:sancionador|patrimonial|convenio|colegiado|avocacion|delegacion|encomienda)\b/i.test(plano)) {
        continue;
      }
      agregar(def.codigo);
    }
  }

  return detectadas;
}

export function inferirTemaIdDesdeCatalogo(
  bloque: BloqueCatalogoId,
  ley: CodigoLeyCanonica,
  textoContexto: string,
  ambito?: ConvocatoriaAmbito
): string | null {
  const plano = normalizarTextoPlano(textoContexto);
  const mapaLeyes = obtenerMapaLeyesActivo();
  const temasActivos = obtenerTemasCatalogoActivo();
  const mapaTemas = obtenerMapaTemasActivo();
  const defLey = mapaLeyes[ley];

  // Candidatos del bloque o sugeridos por la ley
  const temasSugeridos = (defLey?.temasSugeridos || [])
    .map((id) => mapaTemas[id])
    .filter(Boolean);

  const candidatosPorAmbito =
    ambito === 'CAM'
      ? [
          ...temasSugeridos.filter((t) => t.ambito === 'CAM'),
          ...temasActivos.filter((t) => t.ambito === 'CAM'),
          ...temasSugeridos.filter((t) => t.ambito === 'AGE'),
        ]
      : [
          ...temasSugeridos.filter((t) => t.ambito === 'AGE'),
          ...temasActivos.filter((t) => t.bloque === bloque),
        ];

  // Deduplicar candidatos manteniendo prioridad
  const vistos = new Set<string>();
  const candidatos = candidatosPorAmbito.filter((t) => {
    if (vistos.has(t.id)) return false;
    vistos.add(t.id);
    return true;
  });

  let mejorTemaId: string | null = null;
  let mejorScore = 0;

  for (const tema of candidatos) {
    let score = 0;
    if (defLey?.temasSugeridos.includes(tema.id)) {
      score += 2;
    }
    for (const kw of tema.palabrasClaveMatch) {
      const kwPlano = normalizarTextoPlano(kw);
      if (kwPlano.length >= 3 && plano.includes(kwPlano)) {
        score += kwPlano.length >= 8 ? 4 : 2;
      }
    }
    if (score > mejorScore) {
      mejorScore = score;
      mejorTemaId = tema.id;
    }
  }

  // Si hubo coincidencia léxica real o la ley mapea a un único tema del ámbito elegido
  if (mejorTemaId && mejorScore >= 4) {
    return mejorTemaId;
  }

  const sugeridosAmbito = temasSugeridos.filter((t) =>
    ambito === 'CAM' ? t.ambito === 'CAM' : t.ambito === 'AGE'
  );
  if (sugeridosAmbito.length === 1) {
    return sugeridosAmbito[0].id;
  }

  return mejorTemaId && mejorScore >= 2 ? mejorTemaId : null;
}

function deducirBloqueDesdeTematicaLegacy(
  tematica?: string,
  ambito?: ConvocatoriaAmbito
): BloqueCatalogoId | null {
  if (!tematica) return null;
  const t = normalizarTextoPlano(tematica);
  if (t.includes('constitucion') || t.includes('organizacion')) return 'B1';
  if (t.includes('transparencia') || t.includes('datos') || t.includes('igualdad')) return 'B2';
  if (t.includes('procedimiento') || t.includes('regimen_sector') || t.includes('contrato')) return 'B3';
  if (t.includes('funcion_publica') || t.includes('empleo_publico') || t.includes('personal')) return 'B4';
  if (t.includes('presupuesto') || t.includes('financier') || t.includes('subvencion')) return 'B5';
  if (t.includes('informatica') || t.includes('ofimatica')) return 'B6';
  if (t.includes('autonomico_madrid') || ambito === 'CAM') return 'CAM';
  return null;
}

function leyPorDefectoDeBloque(bloque: BloqueCatalogoId): CodigoLeyCanonica {
  switch (bloque) {
    case 'B1':
      return 'CE';
    case 'B2':
      return 'RD203';
    case 'B3':
      return 'LPAC';
    case 'B4':
      return 'TREBEP';
    case 'B5':
      return 'LGP';
    case 'B6':
      return 'INF_T1_BASICA';
    case 'CAM':
      return 'EA_CAM';
    default:
      return 'OTRAS';
  }
}

/**
 * Resuelve la catalogación de Nivel A (Pregunta) aplicando herencia desde el examen padre
 * cuando la pregunta no tiene metadatos explícitos, sin destruir jamás campos v3.8.
 */
export function migrarCatalogacionPregunta(
  pregunta: PreguntaExamen,
  examenPadre?: Partial<ExamenCompleto>
): PreguntaExamen {
  const ambito = examenPadre?.ambito;

  // 1. Resolver `ley` canónica con prioridad estricta:
  //    a) `pregunta.ley` explícita válida
  //    b) `justificacionLegal.norma`
  //    c) `leyesRelacionadas[]`
  //    d) `justificacionLegal.fundamento`
  //    e) `enunciado`
  //    f) Herencia del examen padre (`leyPrincipal`, `leyesBOEAplicadas`, `titulo`)
  //    g) Respaldo desde bloque o tematica legacy
  const bloqueExplicito = normalizarBloqueCatalogo(pregunta.bloque);
  const bloquePadre =
    normalizarBloqueCatalogo(examenPadre?.bloque) ||
    deducirBloqueDesdeTematicaLegacy(pregunta.tematica || examenPadre?.tematicas?.[0], ambito);

  let leyDetectada: CodigoLeyCanonica | null = normalizarCodigoLeyDesdeTexto(pregunta.ley, ambito);

  if (!leyDetectada) {
    leyDetectada = normalizarCodigoLeyDesdeTexto(pregunta.justificacionLegal?.norma, ambito);
  }

  if (!leyDetectada && Array.isArray(pregunta.leyesRelacionadas)) {
    for (const lr of pregunta.leyesRelacionadas) {
      const code = normalizarCodigoLeyDesdeTexto(lr, ambito);
      if (code && code !== 'OTRAS') {
        leyDetectada = code;
        break;
      }
    }
  }

  if (!leyDetectada) {
    leyDetectada = normalizarCodigoLeyDesdeTexto(pregunta.justificacionLegal?.fundamento, ambito);
  }

  if (!leyDetectada) {
    leyDetectada = normalizarCodigoLeyDesdeTexto(pregunta.enunciado, ambito);
  }

  if (!leyDetectada) {
    leyDetectada = normalizarCodigoLeyDesdeTexto(examenPadre?.leyPrincipal, ambito);
  }

  if (!leyDetectada && Array.isArray(examenPadre?.leyesBOEAplicadas)) {
    for (const lb of examenPadre.leyesBOEAplicadas) {
      const code = normalizarCodigoLeyDesdeTexto(lb, ambito);
      if (code && code !== 'OTRAS') {
        leyDetectada = code;
        break;
      }
    }
  }

  if (!leyDetectada) {
    leyDetectada = normalizarCodigoLeyDesdeTexto(examenPadre?.titulo, ambito);
  }

  let leyFinal: CodigoLeyCanonica =
    leyDetectada ||
    (bloqueExplicito ? leyPorDefectoDeBloque(bloqueExplicito) : null) ||
    (bloquePadre ? leyPorDefectoDeBloque(bloquePadre) : null) ||
    'OTRAS';

  // 2. Resolver `bloque` canónico (garantizado siempre resuelto)
  const mapaLeyesActivo = obtenerMapaLeyesActivo();
  const bloqueDesdeLey = mapaLeyesActivo[leyFinal]?.bloquePorDefecto;
  const bloqueFinal: BloqueCatalogoId =
    bloqueExplicito ||
    (leyFinal !== 'OTRAS' ? bloqueDesdeLey : null) ||
    bloquePadre ||
    (ambito === 'CAM' ? 'CAM' : 'B3');

  if (!mapaLeyesActivo[leyFinal]) {
    leyFinal = 'OTRAS';
  }

  // 3. Resolver `leyesSecundarias` (evita re-escanear texto completo si la pregunta ya fue migrada)
  const secundariasSet = new Set<CodigoLeyCanonica>();
  const yaTieneSecundariasMigradas = Array.isArray(pregunta.leyesSecundarias);
  if (yaTieneSecundariasMigradas) {
    pregunta.leyesSecundarias!.forEach((c) => {
      const norm = normalizarCodigoLeyDesdeTexto(c, ambito);
      if (norm && norm !== 'OTRAS' && norm !== leyFinal) {
        secundariasSet.add(norm);
      }
    });
  } else {
    if (Array.isArray(pregunta.leyesRelacionadas)) {
      pregunta.leyesRelacionadas.forEach((lr) => {
        const norm = normalizarCodigoLeyDesdeTexto(lr, ambito);
        if (norm && norm !== 'OTRAS' && norm !== leyFinal) {
          secundariasSet.add(norm);
        }
      });
    }
    const textoSecundario = [
      pregunta.justificacionLegal?.norma || '',
      pregunta.justificacionLegal?.fundamento || '',
    ].join(' ');
    detectarLeyesCanonicasEnTexto(textoSecundario, ambito).forEach((code) => {
      if (code !== leyFinal && code !== 'OTRAS') {
        secundariasSet.add(code);
      }
    });
  }
  const leyesSecundariasFinal = Array.from(secundariasSet).slice(0, 4);

  // 4. Resolver `temaId` (puede quedar `null` si no se asigna con certeza)
  let temaIdFinal: string | null = null;
  if (pregunta.temaId === null) {
    // Respeta explícitamente `null` si ya vino migrado así, salvo si el padre trae un temaId único
    temaIdFinal = normalizarTemaIdCatalogo(examenPadre?.temaId) ?? null;
  } else if (typeof pregunta.temaId === 'string' && pregunta.temaId.trim()) {
    temaIdFinal = normalizarTemaIdCatalogo(pregunta.temaId);
  } else {
    const textoParaTema = [
      pregunta.enunciado || '',
      pregunta.justificacionLegal?.norma || '',
      pregunta.justificacionLegal?.articulo || '',
      pregunta.justificacionLegal?.fundamento || '',
      examenPadre?.titulo || '',
    ].join(' ');
    temaIdFinal =
      inferirTemaIdDesdeCatalogo(bloqueFinal, leyFinal, textoParaTema, ambito) ||
      normalizarTemaIdCatalogo(examenPadre?.temaId) ||
      normalizarTemaIdCatalogo(examenPadre?.temasVinculados?.[0]) ||
      null;
  }

  // 5. Resolver `requiereContexto`
  const tieneContextoCasoSupuesto =
    examenPadre?.tipo === 'supuesto' &&
    typeof examenPadre?.contextoCaso === 'string' &&
    examenPadre.contextoCaso.trim().length > 0;

  const requiereContextoFinal: boolean =
    typeof pregunta.requiereContexto === 'boolean'
      ? pregunta.requiereContexto
      : tieneContextoCasoSupuesto;

  return {
    ...pregunta,
    bloque: bloqueFinal,
    temaId: temaIdFinal,
    ley: leyFinal,
    leyesSecundarias: leyesSecundariasFinal,
    requiereContexto: requiereContextoFinal,
  };
}

/**
 * Migrador automático de Nivel B (Examen/Supuesto) + Nivel A (Preguntas).
 * - Idempotente y 100% retrocompatible con copias de seguridad v3.8.
 * - Deriva y sincroniza `bloque`, `bloquesIncluidos`, `leyPrincipal`, `leyesCanonicas` y `temaId`.
 */
export function migrarCatalogacionExamen(examen: ExamenCompleto): ExamenCompleto {
  if (!examen) return examen;

  const preguntasOriginales = Array.isArray(examen.preguntas) ? examen.preguntas : [];

  // Inferencia previa a nivel de examen para servir de respaldo en herencia descendente
  const leyPadrePrevia =
    normalizarCodigoLeyDesdeTexto(examen.leyPrincipal, examen.ambito) ||
    (Array.isArray(examen.leyesBOEAplicadas)
      ? examen.leyesBOEAplicadas
          .map((l) => normalizarCodigoLeyDesdeTexto(l, examen.ambito))
          .find((c): c is CodigoLeyCanonica => Boolean(c && c !== 'OTRAS')) || null
      : null) ||
    normalizarCodigoLeyDesdeTexto(examen.titulo, examen.ambito);

  const mapaLeyesActivo = obtenerMapaLeyesActivo();
  const bloquePadrePrevio =
    normalizarBloqueCatalogo(examen.bloque) ||
    (leyPadrePrevia ? mapaLeyesActivo[leyPadrePrevia]?.bloquePorDefecto : null) ||
    deducirBloqueDesdeTematicaLegacy(examen.tematicas?.[0], examen.ambito) ||
    (examen.ambito === 'CAM' ? 'CAM' : null);

  const temaPadrePrevio =
    normalizarTemaIdCatalogo(examen.temaId) ||
    normalizarTemaIdCatalogo(examen.temasVinculados?.[0]) ||
    null;

  const contextoPadre: Partial<ExamenCompleto> = {
    ...examen,
    bloque: bloquePadrePrevio || undefined,
    leyPrincipal: leyPadrePrevia || undefined,
    temaId: temaPadrePrevio,
  };

  // Nivel A: migrar todas las preguntas
  const preguntasMigradas = preguntasOriginales.map((p) =>
    migrarCatalogacionPregunta(p, contextoPadre)
  );

  // Nivel B: agregación ascendente desde preguntas
  const conteoBloques = new Map<BloqueCatalogoId, number>();
  const conteoLeyes = new Map<CodigoLeyCanonica, number>();
  const todasLeyesSet = new Set<CodigoLeyCanonica>();
  const temasNoNulos = new Set<string>();

  preguntasMigradas.forEach((p) => {
    if (p.bloque) {
      conteoBloques.set(p.bloque, (conteoBloques.get(p.bloque) || 0) + 1);
    }
    if (p.ley) {
      conteoLeyes.set(p.ley, (conteoLeyes.get(p.ley) || 0) + 1);
      if (p.ley !== 'OTRAS') todasLeyesSet.add(p.ley);
    }
    (p.leyesSecundarias || []).forEach((sec) => {
      if (sec !== 'OTRAS') todasLeyesSet.add(sec);
    });
    if (p.temaId) {
      temasNoNulos.add(p.temaId);
    }
  });

  // Ordenar bloques por frecuencia descendente y luego orden oficial
  const bloquesDetectadosPreguntas: BloqueCatalogoId[] = Array.from(conteoBloques.entries())
    .sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return (
        (BLOQUES_CATALOGO_POR_ID[a[0]]?.orden || 99) -
        (BLOQUES_CATALOGO_POR_ID[b[0]]?.orden || 99)
      );
    })
    .map(([b]) => b);

  const bloqueExplicito = normalizarBloqueCatalogo(examen.bloque);
  const tieneBloqueUnicoExplicito = Boolean(
    bloqueExplicito &&
      Array.isArray(examen.bloquesIncluidos) &&
      examen.bloquesIncluidos.length === 1 &&
      normalizarBloqueCatalogo(examen.bloquesIncluidos[0]) === bloqueExplicito
  );

  const bloqueDominante: BloqueCatalogoId = tieneBloqueUnicoExplicito
    ? bloqueExplicito!
    : bloqueExplicito && bloquesDetectadosPreguntas.length === 0
    ? bloqueExplicito
    : bloquesDetectadosPreguntas[0] ||
      bloquePadrePrevio ||
      (examen.ambito === 'CAM' ? 'CAM' : 'B3');

  const bloquesIncluidos: BloqueCatalogoId[] = tieneBloqueUnicoExplicito
    ? [bloqueDominante]
    : bloquesDetectadosPreguntas.length > 0
    ? bloquesDetectadosPreguntas
    : [bloqueDominante];

  // Ordenar leyes canónicas por frecuencia como ley principal descendente
  const leyesPrincipalesOrdenadas = Array.from(conteoLeyes.entries())
    .filter(([code]) => code !== 'OTRAS')
    .sort((a, b) => b[1] - a[1])
    .map(([code]) => code);

  // Respetar leyesCanonicas explícitas del examen (permite vincular 2 o más leyes a un mismo test sin perderlas)
  const leyesCanonicasExplicitas: CodigoLeyCanonica[] = Array.isArray(examen.leyesCanonicas)
    ? Array.from(
        new Set(
          examen.leyesCanonicas
            .map((rawCode) => {
              if (!rawCode || typeof rawCode !== 'string') return null;
              const trimmed = rawCode.trim();
              if (mapaLeyesActivo[trimmed]) return trimmed as CodigoLeyCanonica;
              const upper = trimmed.toUpperCase();
              if (mapaLeyesActivo[upper]) return upper as CodigoLeyCanonica;
              return normalizarCodigoLeyDesdeTexto(trimmed, examen.ambito);
            })
            .filter((c): c is CodigoLeyCanonica => Boolean(c))
        )
      )
    : [];

  let leyPrincipalFinal: CodigoLeyCanonica;
  let leyesCanonicasFinal: CodigoLeyCanonica[];

  if (leyesCanonicasExplicitas.length > 0) {
    const leyPrincipalExplicita =
      (examen.leyPrincipal && mapaLeyesActivo[examen.leyPrincipal]
        ? examen.leyPrincipal
        : normalizarCodigoLeyDesdeTexto(examen.leyPrincipal, examen.ambito)) || null;

    leyPrincipalFinal =
      leyPrincipalExplicita && leyesCanonicasExplicitas.includes(leyPrincipalExplicita)
        ? leyPrincipalExplicita
        : leyesCanonicasExplicitas[0];

    leyesCanonicasFinal = Array.from(
      new Set<CodigoLeyCanonica>([leyPrincipalFinal, ...leyesCanonicasExplicitas])
    );
  } else {
    leyPrincipalFinal =
      leyesPrincipalesOrdenadas[0] ||
      leyPadrePrevia ||
      (conteoLeyes.has('OTRAS') ? 'OTRAS' : leyPorDefectoDeBloque(bloqueDominante));

    leyesCanonicasFinal = Array.from(
      new Set<CodigoLeyCanonica>([
        ...(leyPrincipalFinal !== 'OTRAS' ? [leyPrincipalFinal] : []),
        ...leyesPrincipalesOrdenadas,
        ...Array.from(todasLeyesSet),
      ])
    );
    if (leyesCanonicasFinal.length === 0) {
      leyesCanonicasFinal.push(leyPrincipalFinal);
    }
  }

  // Tema a nivel de examen: mantener explícito, o asignar si es monotemático
  const temaExamenFinal: string | null =
    normalizarTemaIdCatalogo(examen.temaId) ??
    (temasNoNulos.size === 1 ? Array.from(temasNoNulos)[0] : temaPadrePrevio);

  return {
    ...examen,
    bloque: bloqueDominante,
    bloquesIncluidos,
    leyPrincipal: leyPrincipalFinal,
    leyesCanonicas: leyesCanonicasFinal,
    temaId: temaExamenFinal,
    preguntas: preguntasMigradas,
  };
}

/**
 * Sincroniza un examen tras editar su catalogación de Nivel 1/2 en UI,
 * manteniendo `leyesBOEAplicadas`, `tematicas`, `temasVinculados` y `justificacionLegal`
 * coherentes y 100% retrocompatibles con v3.8.
 */
export function sincronizarCamposLegacyDesdeCatalogacion(
  examen: ExamenCompleto,
  opciones?: {
    actualizarEtiquetasBOE?: boolean;
    preservarNivelExamenExplicitamente?: boolean;
  }
): ExamenCompleto {
  const migradoBase = migrarCatalogacionExamen(examen);

  const bloqueExplicito = normalizarBloqueCatalogo(examen.bloque);
  const mapaLeyesActivo = obtenerMapaLeyesActivo();

  const leyesExplicitas =
    opciones?.preservarNivelExamenExplicitamente && Array.isArray(examen.leyesCanonicas)
      ? Array.from(
          new Set(
            examen.leyesCanonicas
              .map((c) => {
                if (!c || typeof c !== 'string') return null;
                const t = c.trim();
                if (mapaLeyesActivo[t]) return t as CodigoLeyCanonica;
                const u = t.toUpperCase();
                if (mapaLeyesActivo[u]) return u as CodigoLeyCanonica;
                return normalizarCodigoLeyDesdeTexto(t, examen.ambito);
              })
              .filter((c): c is CodigoLeyCanonica => Boolean(c))
          )
        )
      : null;

  const migrado: ExamenCompleto = opciones?.preservarNivelExamenExplicitamente
    ? {
        ...migradoBase,
        bloque: bloqueExplicito || migradoBase.bloque,
        bloquesIncluidos: [bloqueExplicito || migradoBase.bloque || 'B3'],
        leyPrincipal:
          leyesExplicitas && leyesExplicitas.length > 0
            ? leyesExplicitas[0]
            : migradoBase.leyPrincipal,
        leyesCanonicas:
          leyesExplicitas && leyesExplicitas.length > 0
            ? leyesExplicitas
            : migradoBase.leyesCanonicas,
      }
    : migradoBase;

  const temasSet = new Set<string>(migrado.temasVinculados || []);
  if (migrado.temaId) temasSet.add(migrado.temaId);
  migrado.preguntas.forEach((p) => {
    if (p.temaId) temasSet.add(p.temaId);
  });

  const tematicasSet = new Set<TematicaNormativaId>(migrado.tematicas || []);
  (migrado.leyesCanonicas || []).forEach((code) => {
    if (code === 'LPAC') tematicasSet.add('procedimiento_administrativo');
    else if (code === 'LRJSP' || code === 'LRJSP_ORG') tematicasSet.add('regimen_sector_publico');
    else if (code === 'LCSP') tematicasSet.add('contratos_sector_publico');
    else if (code === 'TREBEP' || code === 'RD364' || code === 'RD365' || code === 'L53_84' || code === 'CONV_IV' || code === 'SS' || code === 'LPRL') {
      tematicasSet.add('funcion_publica_personal');
    } else if (code === 'LGP' || code === 'LOEPSF' || code === 'LGS' || code === 'LPGE') {
      tematicasSet.add('presupuestos_hacienda');
    } else if (code === 'LTAIBG' || code === 'LOPDGDD' || code === 'IGUALDAD') {
      tematicasSet.add('transparencia_datos');
    } else if (code === 'CE' || code === 'L50_97' || code === 'LOTC' || code === 'UE') {
      tematicasSet.add('constitucion_organizacion');
    } else if (code === 'EA_CAM' || code === 'L1_83' || code === 'L9_90' || code === 'L1_86') {
      tematicasSet.add('autonomico_madrid');
    }
  });

  let leyesBOEFinal = migrado.leyesBOEAplicadas;
  if (opciones?.actualizarEtiquetasBOE) {
    const etiquetasDesdeCatalogo = (migrado.leyesCanonicas || [])
      .filter((c) => c !== 'OTRAS')
      .map((c) => mapaLeyesActivo[c]?.etiquetaBOE)
      .filter((e): e is string => Boolean(e));
    if (etiquetasDesdeCatalogo.length > 0) {
      leyesBOEFinal = Array.from(new Set(etiquetasDesdeCatalogo));
    }
  }

  return {
    ...migrado,
    tematicas:
      tematicasSet.size > 0
        ? Array.from(tematicasSet)
        : migrado.tematicas?.length
        ? migrado.tematicas
        : ['procedimiento_administrativo'],
    temasVinculados: temasSet.size > 0 ? Array.from(temasSet) : migrado.temasVinculados,
    leyesBOEAplicadas: leyesBOEFinal,
  };
}

// ============================================================================
// INVENTARIO Y GENERADOR CONFIGURABLE DE TESTS (70 PREGUNTAS O A MEDIDA)
// ============================================================================

export type TipoReglaReparto = 'bloque' | 'ley' | 'tema';

export interface ReglaRepartoTest {
  id: string;
  tipo: TipoReglaReparto;
  /** Código de bloque (`B1`..`B6`, `CAM`), código de ley (`LPAC`, `INF_T5_EXCEL`...) o `temaId` (`age_b3_t4`) */
  clave: string;
  cantidad: number;
}

export interface ConfigGeneradorTestReparto {
  titulo?: string;
  ambito?: ConvocatoriaAmbito;
  totalPreguntas: number;
  reservasOpcionales?: number; // 0..5
  excluirRequiereContexto: boolean;
  autocompletarFaltantes?: boolean;
  soloExamenesIds?: string[];
  reglas: ReglaRepartoTest[];
}

export interface PreguntaEnPool {
  pregunta: PreguntaExamen;
  examenOrigenId: string;
  examenOrigenTitulo: string;
  claveDedup: string;
}

export interface InventarioCatalogoBanco {
  totalPreguntasBrutas: number;
  totalElegiblesUnicas: number;
  totalExcluidasPorContexto: number;
  porBloque: Record<BloqueCatalogoId, number>;
  porLey: Partial<Record<CodigoLeyCanonica, number>>;
  porTema: Record<string, number>;
  poolElegible: PreguntaEnPool[];
}

export function obtenerInventarioCatalogoBanco(
  bancoExamenes: ExamenCompleto[],
  opciones?: {
    excluirRequiereContexto?: boolean;
    soloExamenesIds?: string[];
  }
): InventarioCatalogoBanco {
  const excluirContexto = opciones?.excluirRequiereContexto !== false;
  const filtroIds =
    Array.isArray(opciones?.soloExamenesIds) && opciones!.soloExamenesIds.length > 0
      ? new Set(opciones!.soloExamenesIds)
      : null;

  const porBloque: Record<BloqueCatalogoId, number> = {
    B1: 0,
    B2: 0,
    B3: 0,
    B4: 0,
    B5: 0,
    B6: 0,
    CAM: 0,
  };
  const porLey: Partial<Record<CodigoLeyCanonica, number>> = {};
  const porTema: Record<string, number> = {};
  const poolElegible: PreguntaEnPool[] = [];
  const clavesVistas = new Set<string>();

  let totalPreguntasBrutas = 0;
  let totalExcluidasPorContexto = 0;

  for (const exRaw of bancoExamenes || []) {
    if (!exRaw || exRaw.soloHistorial) continue;
    if (filtroIds && !filtroIds.has(exRaw.id)) continue;

    const ex = migrarCatalogacionExamen(exRaw);
    for (const p of ex.preguntas || []) {
      if (!p || !p.enunciado || p.esAnulada) continue;
      if (!Array.isArray(p.opciones) || p.opciones.length < 2) continue;
      totalPreguntasBrutas++;

      if (excluirContexto && p.requiereContexto) {
        totalExcluidasPorContexto++;
        continue;
      }

      const claveDedup = normalizarEnunciadoDedup(p.enunciado);
      if (!claveDedup || clavesVistas.has(claveDedup)) continue;
      clavesVistas.add(claveDedup);

      poolElegible.push({
        pregunta: p,
        examenOrigenId: ex.id,
        examenOrigenTitulo: ex.titulo,
        claveDedup,
      });

      if (p.bloque && porBloque[p.bloque] !== undefined) {
        porBloque[p.bloque]++;
      }
      if (p.ley) {
        porLey[p.ley] = (porLey[p.ley] || 0) + 1;
      }
      if (p.temaId) {
        porTema[p.temaId] = (porTema[p.temaId] || 0) + 1;
      }
    }
  }

  return {
    totalPreguntasBrutas,
    totalElegiblesUnicas: poolElegible.length,
    totalExcluidasPorContexto,
    porBloque,
    porLey,
    porTema,
    poolElegible,
  };
}

function mezclarArray<T>(arr: T[]): T[] {
  const copia = [...arr];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

function coincidePreguntaConRegla(p: PreguntaExamen, regla: ReglaRepartoTest): boolean {
  if (regla.tipo === 'tema') {
    return p.temaId === regla.clave;
  }
  if (regla.tipo === 'ley') {
    return p.ley === regla.clave;
  }
  return p.bloque === regla.clave;
}

export interface ResumenCumplimientoRegla {
  regla: ReglaRepartoTest;
  solicitadas: number;
  obtenidas: number;
  disponiblesIniciales: number;
  faltantes: number;
}

export interface ResultadoGeneracionTestReparto {
  examen: ExamenCompleto | null;
  resumenReglas: ResumenCumplimientoRegla[];
  totalSolicitadas: number;
  totalGeneradasOrdinarias: number;
  totalGeneradasReservas: number;
  autocompletadas: number;
  faltantesTotales: number;
  advertencias: string[];
}

export function generarTestConfigurablePorReparto(
  bancoExamenes: ExamenCompleto[],
  config: ConfigGeneradorTestReparto
): ResultadoGeneracionTestReparto {
  const totalSolicitadas = Math.max(1, Math.min(200, Math.round(config.totalPreguntas || 70)));
  const reservasSolicitadas = Math.max(0, Math.min(5, Math.round(config.reservasOpcionales || 0)));
  const reglasActivas = (config.reglas || []).filter((r) => r.cantidad > 0 && r.clave);

  const inventario = obtenerInventarioCatalogoBanco(bancoExamenes, {
    excluirRequiereContexto: config.excluirRequiereContexto,
    soloExamenesIds: config.soloExamenesIds,
  });

  const usadasClaves = new Set<string>();
  const seleccionadasOrdinarias: PreguntaEnPool[] = [];
  const resumenMapa = new Map<string, ResumenCumplimientoRegla>();
  const advertencias: string[] = [];

  // Ordenar ejecución: reglas más específicas primero (tema -> ley -> bloque) para evitar colisiones
  const prioridadTipo: Record<TipoReglaReparto, number> = { tema: 0, ley: 1, bloque: 2 };
  const reglasOrdenadas = [...reglasActivas].sort(
    (a, b) => prioridadTipo[a.tipo] - prioridadTipo[b.tipo]
  );

  for (const regla of reglasOrdenadas) {
    const disponiblesTotalesRegla = inventario.poolElegible.filter((item) =>
      coincidePreguntaConRegla(item.pregunta, regla)
    ).length;

    const candidatasLibres = mezclarArray(
      inventario.poolElegible.filter(
        (item) => !usadasClaves.has(item.claveDedup) && coincidePreguntaConRegla(item.pregunta, regla)
      )
    );

    const cupoRestanteGlobal = Math.max(0, totalSolicitadas - seleccionadasOrdinarias.length);
    const objetivoRegla = Math.min(Math.round(regla.cantidad), cupoRestanteGlobal);
    const elegidas = candidatasLibres.slice(0, objetivoRegla);

    elegidas.forEach((item) => {
      usadasClaves.add(item.claveDedup);
      seleccionadasOrdinarias.push(item);
    });

    const faltantes = Math.max(0, Math.round(regla.cantidad) - elegidas.length);
    resumenMapa.set(regla.id, {
      regla,
      solicitadas: Math.round(regla.cantidad),
      obtenidas: elegidas.length,
      disponiblesIniciales: disponiblesTotalesRegla,
      faltantes,
    });

    if (faltantes > 0) {
      advertencias.push(
        `Regla ${regla.tipo.toUpperCase()} "${regla.clave}": solicitadas ${regla.cantidad}, disponibles sin duplicar ${elegidas.length} (faltan ${faltantes}).`
      );
    }
  }

  // Si no se especificaron reglas o queda margen para completar hasta `totalSolicitadas`
  let autocompletadas = 0;
  const debeRellenar =
    reglasActivas.length === 0 ||
    (config.autocompletarFaltantes && seleccionadasOrdinarias.length < totalSolicitadas);

  if (debeRellenar && seleccionadasOrdinarias.length < totalSolicitadas) {
    const faltanParaTotal = totalSolicitadas - seleccionadasOrdinarias.length;
    const restoLibre = mezclarArray(
      inventario.poolElegible.filter((item) => !usadasClaves.has(item.claveDedup))
    );
    const extras = restoLibre.slice(0, faltanParaTotal);
    extras.forEach((item) => {
      usadasClaves.add(item.claveDedup);
      seleccionadasOrdinarias.push(item);
    });
    autocompletadas = extras.length;
  }

  // Reservas opcionales (0..5) del resto libre del pool
  const seleccionadasReservas: PreguntaEnPool[] = [];
  if (reservasSolicitadas > 0 && seleccionadasOrdinarias.length > 0) {
    const restoReservas = mezclarArray(
      inventario.poolElegible.filter((item) => !usadasClaves.has(item.claveDedup))
    );
    restoReservas.slice(0, reservasSolicitadas).forEach((item) => {
      usadasClaves.add(item.claveDedup);
      seleccionadasReservas.push(item);
    });
    if (seleccionadasReservas.length < reservasSolicitadas) {
      advertencias.push(
        `Reservas opcionales: se solicitaron ${reservasSolicitadas}, pero solo quedaban ${seleccionadasReservas.length} preguntas disponibles.`
      );
    }
  }

  const resumenReglas = reglasActivas.map((r) => resumenMapa.get(r.id)!);
  const faltantesTotales = Math.max(0, totalSolicitadas - seleccionadasOrdinarias.length);

  if (seleccionadasOrdinarias.length === 0) {
    return {
      examen: null,
      resumenReglas,
      totalSolicitadas,
      totalGeneradasOrdinarias: 0,
      totalGeneradasReservas: 0,
      autocompletadas: 0,
      faltantesTotales: totalSolicitadas,
      advertencias:
        advertencias.length > 0
          ? advertencias
          : ['No hay preguntas elegibles en el Banco para los criterios seleccionados.'],
    };
  }

  // Ordenar preguntas ordinarias manteniendo bloques agrupados de forma natural (o mezclando dentro de cada bloque)
  const preguntasConstruidas: PreguntaExamen[] = [
    ...seleccionadasOrdinarias.map((item, idx) => ({
      ...item.pregunta,
      id: idx + 1,
      esReserva: false,
      numeroReserva: undefined,
      esAnulada: false,
      sustituidaPorReservaId: undefined,
      sustituyeAPreguntaId: undefined,
      activaEnEvaluacion: true,
    })),
    ...seleccionadasReservas.map((item, idx) => ({
      ...item.pregunta,
      id: seleccionadasOrdinarias.length + idx + 1,
      esReserva: true,
      numeroReserva: idx + 1,
      esAnulada: false,
      sustituidaPorReservaId: undefined,
      sustituyeAPreguntaId: undefined,
      activaEnEvaluacion: false,
    })),
  ];

  const examenesOrigenUnicos = Array.from(
    new Set([...seleccionadasOrdinarias, ...seleccionadasReservas].map((it) => it.examenOrigenTitulo))
  );

  const fechaHoy = new Date().toISOString().split('T')[0];
  const tituloFinal =
    (config.titulo || '').trim() ||
    `Test Configurable (${seleccionadasOrdinarias.length}p${
      seleccionadasReservas.length > 0 ? `+${seleccionadasReservas.length}R` : ''
    }) · ${fechaHoy}`;

  const examenBase: ExamenCompleto = {
    id: `TEST-CONF-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    titulo: tituloFinal,
    tipo: 'unitario',
    categoria: 'test_academia',
    ambito: config.ambito || 'AGE',
    origen: 'oficial_json',
    fecha: fechaHoy,
    tematicas: ['procedimiento_administrativo'],
    leyesBOEAplicadas: ['Legislación consolidada en www.boe.es'],
    testsIncluidos: examenesOrigenUnicos.slice(0, 20),
    preguntas: preguntasConstruidas,
    anotaciones: [],
  };

  const examenFinal = sincronizarCamposLegacyDesdeCatalogacion(examenBase, {
    actualizarEtiquetasBOE: true,
  });

  return {
    examen: examenFinal,
    resumenReglas,
    totalSolicitadas,
    totalGeneradasOrdinarias: seleccionadasOrdinarias.length,
    totalGeneradasReservas: seleccionadasReservas.length,
    autocompletadas,
    faltantesTotales,
    advertencias,
  };
}
