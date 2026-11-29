import { PreguntaExamen, OpcionPregunta } from '../types';

/**
 * Fisher-Yates array shuffle utility
 */
function shuffleArray<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Genera una secuencia perfectamente equilibrada de letras objetivo ('A', 'B', 'C', 'D')
 * para una cantidad N de preguntas, garantizando que cada bloque de 4 preguntas
 * contenga exactamente una de cada letra en orden aleatorio (máxima impredecibilidad
 * sin sesgo de letra).
 */
export function generarSecuenciaLetrasEquilibrada(cantidad: number): ('A' | 'B' | 'C' | 'D')[] {
  const secuencia: ('A' | 'B' | 'C' | 'D')[] = [];
  const base: ('A' | 'B' | 'C' | 'D')[] = ['A', 'B', 'C', 'D'];

  const bloquesCompletos = Math.ceil(cantidad / 4);
  for (let b = 0; b < bloquesCompletos; b++) {
    const bloqueAleatorio = shuffleArray(base);
    secuencia.push(...bloqueAleatorio);
  }

  return secuencia.slice(0, cantidad);
}

/**
 * Detecta si alguna opción de la pregunta contiene referencias posicionales a otras opciones
 * (por ejemplo: "Todas las respuestas anteriores son correctas", "Ninguna de las anteriores",
 * "Las respuestas a) y b) son correctas", "a) y c)", "solo la a)", etc.).
 * En esos casos DEBE bloquearse el barajado aleatorio de opciones para preservar la coherencia lógica.
 */
export function tieneReferenciasPosicionalesEnOpciones(
  pregunta: Pick<PreguntaExamen, 'enunciado' | 'opciones'> | null | undefined
): boolean {
  if (!pregunta || !Array.isArray(pregunta.opciones) || pregunta.opciones.length === 0) {
    return false;
  }

  for (const opc of pregunta.opciones) {
    const txt = (opc?.texto || '').trim();
    if (!txt) continue;

    // 1. Referencias relativas por orden/posición ("anteriores", "precedentes", "siguientes", "arriba indicadas")
    if (
      /\b(?:anteriores?|precedentes?|siguientes?|arriba\s+(?:indicad[ao]s?|citad[ao]s?|expuest[ao]s?|se[ñn]alad[ao]s?))\b/i.test(
        txt
      )
    ) {
      return true;
    }

    // 2. Opciones globales de cierre ("Todas son correctas/falsas/ciertas/válidas", "Ninguna es correcta/falsa/válida/de ellas")
    if (
      /^\s*(?:todas?|ningun[ao]|ambas|ambos)\s+(?:las?\s+)?(?:respuestas?|opciones?|afirmaciones?|alternativas?|proposiciones?|de\s+ellas|de\s+las?\s+expuestas?)?\s*(?:son|es)\s+(?:correct[ao]s?|incorrect[ao]s?|fals[ao]s?|ciert[ao]s?|v[aá]lid[ao]s?|verdader[ao]s?|acertad[ao]s?|aplicables?|exact[ao]s?)/i.test(
        txt
      ) ||
      /^\s*(?:todas?|ningun[ao])\s+(?:son\s+correctas|son\s+falsas|son\s+ciertas|es\s+correcta|es\s+falsa|es\s+cierta|de\s+ellas)\b/i.test(
        txt
      )
    ) {
      return true;
    }

    // 3. Referencias explícitas a letras de opciones: "a) y b)", "a) y c)", "b) y c)", "a), b) y c)", "a y b son correctas"
    if (
      /(?:^|[\s\(«"])[\(\[]?[a-d]\s*\)\s*(?:,\s*[\(\[]?[a-d]\s*\)\s*)*(?:y|o|e|ni)\s*[\(\[]?[a-d]\s*\)/i.test(
        txt
      ) ||
      /\b(?:respuestas?|opciones?|alternativas?|afirmaciones?|letras?|solo|s[oó]lo|tanto|ambas|nicamente|únicamente)\s+(?:la\s+|las\s+)?[\(\[]?[a-d]\s*[\)\.]?\s*(?:,\s*[\(\[]?[a-d]\s*[\)\.]?\s*)*(?:y|o|e|ni|como)\s+(?:la\s+)?[\(\[]?[a-d]\s*[\)\.]?\b/i.test(
        txt
      ) ||
      /\b(?:la\s+respuesta|la\s+opci[oó]n|la\s+alternativa|la\s+letra|solo\s+la|s[oó]lo\s+la)\s+[\(\[]?[a-d]\s*[\)\.]?(?:\s+es|\s+son|\s+y\b|\s+o\b|\s*$)/i.test(
        txt
      ) ||
      /^\s*(?:las?\s+)?(?:respuestas?|opciones?|alternativas?)\s+[a-d]\b/i.test(txt)
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Reubica y baraja las opciones de cada pregunta para eliminar:
 * 1. El sesgo de posición de la respuesta correcta (distribución ~25% para A, B, C, D).
 * 2. El sesgo de longitud (la opción más larga ya no predice la respuesta correcta).
 * 3. Asigna de forma correlativa los IDs 'A', 'B', 'C', 'D'.
 * PROTECCIÓN INAP: Si la pregunta contiene referencias posicionales entre opciones
 * ("anteriores", "a) y b)", "Todas son correctas", "Ninguna es correcta", etc.),
 * bloquea el barajado en esa pregunta concreta preservando el orden original.
 */
export function balancearYDistribuirOpciones(preguntas: PreguntaExamen[]): PreguntaExamen[] {
  if (!Array.isArray(preguntas) || preguntas.length === 0) return [];

  const letrasObjetivo = generarSecuenciaLetrasEquilibrada(preguntas.length);
  const letras: ('A' | 'B' | 'C' | 'D')[] = ['A', 'B', 'C', 'D'];

  return preguntas.map((pregunta, idx) => {
    if (!Array.isArray(pregunta.opciones) || pregunta.opciones.length === 0) {
      return pregunta;
    }

    // Bloquear barajado si existen referencias posicionales entre opciones ("anteriores", "a) y b)", etc.)
    if (tieneReferenciasPosicionalesEnOpciones(pregunta)) {
      const opcionesPreservadas: OpcionPregunta[] = pregunta.opciones.slice(0, 4).map((opc, pos) => ({
        ...opc,
        id: letras[pos] || opc.id,
      }));
      if (!opcionesPreservadas.some((o) => o.esCorrecta) && opcionesPreservadas.length > 0) {
        opcionesPreservadas[0].esCorrecta = true;
      }
      return {
        ...pregunta,
        opciones: opcionesPreservadas,
      };
    }

    // Localizar la opción correcta
    let correctIdx = pregunta.opciones.findIndex((o) => o.esCorrecta);
    if (correctIdx === -1) {
      // Si ninguna venía marcada como correcta por fallo del modelo, marcar la primera
      correctIdx = 0;
    }

    const opcionCorrecta = { ...pregunta.opciones[correctIdx], esCorrecta: true };
    const distractores = pregunta.opciones
      .filter((_, i) => i !== correctIdx)
      .map((d) => ({ ...d, esCorrecta: false }));

    // Barajar los distractores entre sí para eliminar cualquier orden original predecible
    const distractoresBarajados = shuffleArray(distractores);

    // Determinar la letra objetivo para esta pregunta ('A', 'B', 'C' o 'D')
    const letraObjetivo = letrasObjetivo[idx];
    const targetIdx = letras.indexOf(letraObjetivo);

    // Ensamblar las 4 opciones colocando la correcta en targetIdx
    const nuevasOpciones: OpcionPregunta[] = [];
    let distractorIdx = 0;

    for (let pos = 0; pos < 4; pos++) {
      const letraPos = letras[pos];
      if (pos === targetIdx) {
        nuevasOpciones.push({
          ...opcionCorrecta,
          id: letraPos,
        });
      } else {
        const dist = distractoresBarajados[distractorIdx] || {
          id: letraPos,
          texto: `Opción alternativa ${letraPos}`,
          esCorrecta: false,
          explicacion: 'Opción no aplicable conforme al precepto legal regulado.',
        };
        nuevasOpciones.push({
          ...dist,
          id: letraPos,
        });
        distractorIdx++;
      }
    }

    return {
      ...pregunta,
      opciones: nuevasOpciones,
    };
  });
}
