import React, { useMemo, useState } from 'react';
import {
  ConvocatoriaAmbito,
  EstadoEstudioTema,
  ExamenCompleto,
  NormaLegislacionItem,
  NotasNormaUsuario,
  ProgresoTemaUsuario,
  TemaTemarioOficialItem,
  TipoNormaLegislacion,
} from '../types';
import {
  BLOQUES_TEMATICOS_LEGISLACION,
  construirUrlBOEDesdeCodigo,
  examenCoincideConNorma,
  examenCoincideConTema,
  LEGISLACION_OFICIAL_C1_CATALOGO,
  TEMARIOS_OFICIALES_C1,
  TIPOS_NORMA_LEGISLACION,
} from '../constants/legislacionYTemarioData';
import { obtenerEstructuraParaLey } from '../constants/estructuraLeyesBOE';
import { obtenerUrlBOEParaNorma } from '../utils/boeUrlHelper';

interface SeccionLegislacionYTemarioProps {
  bancoExamenes: ExamenCompleto[];
  historialPruebas: ExamenCompleto[];
  legislacionPersonalizada: NormaLegislacionItem[];
  progresoTemario: Record<string, ProgresoTemaUsuario>;
  notasNormas: Record<string, NotasNormaUsuario>;
  onGuardarNormaPersonalizada: (norma: NormaLegislacionItem) => void;
  onEliminarNormaPersonalizada: (normaId: string) => void;
  onActualizarProgresoTema: (temaId: string, progreso: ProgresoTemaUsuario) => void;
  onActualizarNotaNorma: (normaId: string, nota: NotasNormaUsuario) => void;
  onCambiarLeyesExamen: (examenId: string, nuevasLeyes: string[]) => void;
  onCambiarTemasExamen: (examenId: string, nuevosTemas: string[]) => void;
  onLanzarExamen: (examen: ExamenCompleto) => void;
  onIrABancoExamenes: () => void;
}

type SubTabActiva = 'legislacion' | 'temarios';

interface TargetVinculacionTests {
  tipo: 'norma' | 'tema';
  norma?: NormaLegislacionItem;
  tema?: TemaTemarioOficialItem;
}

const ESTADO_CONFIG: Record<
  EstadoEstudioTema,
  {
    label: string;
    icon: string;
    btnClass: string;
    next: EstadoEstudioTema;
  }
> = {
  pendiente: {
    label: 'Pendiente',
    icon: 'fa-regular fa-circle',
    btnClass:
      'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700',
    next: 'en_estudio',
  },
  en_estudio: {
    label: 'En estudio',
    icon: 'fa-solid fa-book-open',
    btnClass:
      'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60',
    next: 'dominado',
  },
  dominado: {
    label: 'Dominado',
    icon: 'fa-solid fa-circle-check',
    btnClass:
      'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60',
    next: 'pendiente',
  },
};

function normalizarSimple(s: string): string {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function getAmbitoBadgeStyle(ambito: ConvocatoriaAmbito): string {
  if (ambito === 'AGE') {
    return 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800';
  }
  if (ambito === 'CAM') {
    return 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800';
  }
  return 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800';
}

function getAmbitoLabel(ambito: ConvocatoriaAmbito): string {
  if (ambito === 'AGE') return 'C1 AGE';
  if (ambito === 'CAM') return 'C1 CAM';
  return 'AGE · CAM';
}

interface ChipArticuloBOE {
  label: string;
  numero: string;
}

/**
 * Convierte cadenas como "Arts. 3-14, 16, 21-25, 30-33, 35" o "13, 14, 21, 24"
 * en chips clicables con el número de artículo inicial para construir enlaces #a<num> al BOE.
 */
function extraerChipsArticulosBOE(texto?: string, maxChips = 18): ChipArticuloBOE[] {
  if (!texto) return [];
  const resultados: ChipArticuloBOE[] = [];
  const vistos = new Set<string>();
  const regex = /\b(\d{1,3})\s*(?:[-–a]\s*(\d{1,3}))?\b/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(texto)) !== null && resultados.length < maxChips) {
    const inicio = match[1];
    const fin = match[2];
    // Ignorar años de 4 dígitos (no coinciden con {1,3}) o duplicados
    const clave = fin ? `${inicio}-${fin}` : inicio;
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    resultados.push({
      label: fin ? `Arts. ${inicio}–${fin}` : `Art. ${inicio}`,
      numero: inicio,
    });
  }
  return resultados;
}

export const SeccionLegislacionYTemario: React.FC<SeccionLegislacionYTemarioProps> = ({
  bancoExamenes,
  historialPruebas,
  legislacionPersonalizada,
  progresoTemario,
  notasNormas,
  onGuardarNormaPersonalizada,
  onEliminarNormaPersonalizada,
  onActualizarProgresoTema,
  onActualizarNotaNorma,
  onCambiarLeyesExamen,
  onCambiarTemasExamen,
  onLanzarExamen,
  onIrABancoExamenes,
}) => {
  const [subTab, setSubTab] = useState<SubTabActiva>('legislacion');

  // Filtros Pestaña 1: Legislación
  const [busquedaLegislacion, setBusquedaLegislacion] = useState<string>('');
  const [filtroAmbitoLeg, setFiltroAmbitoLeg] = useState<'TODOS' | ConvocatoriaAmbito>('TODOS');
  const [filtroBloqueLeg, setFiltroBloqueLeg] = useState<string>('TODOS');
  const [filtroTipoLeg, setFiltroTipoLeg] = useState<string>('TODOS');
  const [soloFavoritasLeg, setSoloFavoritasLeg] = useState<boolean>(false);
  const [soloConTestsLeg, setSoloConTestsLeg] = useState<boolean>(false);
  const [soloPersonalizadasLeg, setSoloPersonalizadasLeg] = useState<boolean>(false);
  const [vistaLegislacion, setVistaLegislacion] = useState<'tarjetas' | 'tabla'>('tarjetas');

  // Filtros Pestaña 2: Temarios Oficiales
  const [oposicionTemario, setOposicionTemario] = useState<'AGE' | 'CAM'>('AGE');
  const [busquedaTemario, setBusquedaTemario] = useState<string>('');
  const [filtroEstadoTema, setFiltroEstadoTema] = useState<'todos' | EstadoEstudioTema | 'favoritos'>('todos');
  const [bloquesColapsados, setBloquesColapsados] = useState<Record<string, boolean>>({});
  const [temaEditandoNotaId, setTemaEditandoNotaId] = useState<string | null>(null);
  const [temaExpandidoTestsId, setTemaExpandidoTestsId] = useState<string | null>(null);

  // Quick-Reference Sidebar de Artículos BOE para el tema o norma seleccionada
  const [mostrarSidebarBOE, setMostrarSidebarBOE] = useState<boolean>(true);
  const [temaSeleccionadoSidebarId, setTemaSeleccionadoSidebarId] = useState<string | null>('age_b1_t1');
  const [normaSeleccionadaSidebarId, setNormaSeleccionadaSidebarId] = useState<string | null>('ley-39-2015');
  const [leySaltoRapidoId, setLeySaltoRapidoId] = useState<string>('');
  const [numeroArticuloSalto, setNumeroArticuloSalto] = useState<string>('');

  // Modales: Añadir/Editar norma, Ficha de Norma, Vincular Tests
  const [mostrarModalNorma, setMostrarModalNorma] = useState<boolean>(false);
  const [normaEditando, setNormaEditando] = useState<NormaLegislacionItem | null>(null);
  const [normaDetalle, setNormaDetalle] = useState<NormaLegislacionItem | null>(null);
  const [targetVinculacion, setTargetVinculacion] = useState<TargetVinculacionTests | null>(null);
  const [busquedaVinculacion, setBusquedaVinculacion] = useState<string>('');
  const [filtroTipoVinculacion, setFiltroTipoVinculacion] = useState<'todos' | 'unitario' | 'supuesto' | 'vinculados'>('todos');

  // Formulario Añadir/Editar Legislación
  const [formSigla, setFormSigla] = useState('');
  const [formTitulo, setFormTitulo] = useState('');
  const [formTipoNorma, setFormTipoNorma] = useState<TipoNormaLegislacion>('Ley');
  const [formAmbito, setFormAmbito] = useState<ConvocatoriaAmbito>('AMBOS');
  const [formBloque, setFormBloque] = useState<string>(BLOQUES_TEMATICOS_LEGISLACION[2]);
  const [formCodigoBOE, setFormCodigoBOE] = useState('');
  const [formUrlBOE, setFormUrlBOE] = useState('');
  const [formFechaNorma, setFormFechaNorma] = useState('');
  const [formArticulos, setFormArticulos] = useState('');
  const [formResumen, setFormResumen] = useState('');
  const [errorFormNorma, setErrorFormNorma] = useState<string | null>(null);

  // Catálogo unificado de legislación (preloaded + personalizadas)
  const catalogoNormasCompleto = useMemo<NormaLegislacionItem[]>(() => {
    const mapa = new Map<string, NormaLegislacionItem>();
    LEGISLACION_OFICIAL_C1_CATALOGO.forEach((n) => mapa.set(n.id, n));
    (legislacionPersonalizada || []).forEach((n) => {
      if (n && n.id) mapa.set(n.id, { ...n, esPersonalizada: true });
    });
    return Array.from(mapa.values());
  }, [legislacionPersonalizada]);

  // Mapa rápido normaId -> norma
  const mapaNormasPorId = useMemo(() => {
    const m = new Map<string, NormaLegislacionItem>();
    catalogoNormasCompleto.forEach((n) => m.set(n.id, n));
    return m;
  }, [catalogoNormasCompleto]);

  // Rendimiento histórico por examenBaseId (última PT y nº de intentos)
  const rendimientoPorExamenBase = useMemo(() => {
    const map = new Map<string, { intentos: number; mejorPT: number; ultimaPT: number; tasaAciertoMedia: number }>();
    historialPruebas.forEach((h) => {
      if (!h.resultado) return;
      const baseId = h.testBaseId || h.id;
      const totalEval =
        h.resultado.preguntasEvaluadasTotal ||
        h.resultado.aciertos + h.resultado.fallos + h.resultado.blancos ||
        h.preguntas.length ||
        1;
      const tasa = (h.resultado.aciertos / totalEval) * 100;
      const prev = map.get(baseId);
      if (!prev) {
        map.set(baseId, {
          intentos: 1,
          mejorPT: h.resultado.puntuacionTransformada,
          ultimaPT: h.resultado.puntuacionTransformada,
          tasaAciertoMedia: tasa,
        });
      } else {
        const nuevosIntentos = prev.intentos + 1;
        map.set(baseId, {
          intentos: nuevosIntentos,
          mejorPT: Math.max(prev.mejorPT, h.resultado.puntuacionTransformada),
          ultimaPT: prev.ultimaPT,
          tasaAciertoMedia: (prev.tasaAciertoMedia * prev.intentos + tasa) / nuevosIntentos,
        });
      }
    });
    return map;
  }, [historialPruebas]);

  // Precalcular exámenes vinculados a cada norma
  const examenesPorNormaId = useMemo(() => {
    const map = new Map<string, ExamenCompleto[]>();
    catalogoNormasCompleto.forEach((norma) => {
      const vinculados = bancoExamenes.filter((ex) => examenCoincideConNorma(ex, norma));
      map.set(norma.id, vinculados);
    });
    return map;
  }, [catalogoNormasCompleto, bancoExamenes]);

  // Precalcular exámenes vinculados a cada tema
  const examenesPorTemaId = useMemo(() => {
    const map = new Map<string, { examen: ExamenCompleto; esExplicito: boolean }[]>();
    TEMARIOS_OFICIALES_C1.forEach((tema) => {
      const lista: { examen: ExamenCompleto; esExplicito: boolean }[] = [];
      bancoExamenes.forEach((ex) => {
        const res = examenCoincideConTema(ex, tema, catalogoNormasCompleto);
        if (res.vinculado) {
          lista.push({ examen: ex, esExplicito: res.esExplicito });
        }
      });
      // Explícitos primero
      lista.sort((a, b) => Number(b.esExplicito) - Number(a.esExplicito));
      map.set(tema.id, lista);
    });
    return map;
  }, [bancoExamenes, catalogoNormasCompleto]);

  // KPIs globales de AGE, CAM y Cobertura
  const metricasGlobales = useMemo(() => {
    const temasAGE = TEMARIOS_OFICIALES_C1.filter((t) => t.oposicion === 'AGE');
    const temasCAM = TEMARIOS_OFICIALES_C1.filter((t) => t.oposicion === 'CAM');

    const contarEstado = (lista: TemaTemarioOficialItem[]) => {
      let dominados = 0;
      let enEstudio = 0;
      let conTests = 0;
      lista.forEach((t) => {
        const st = progresoTemario[t.id]?.estado || 'pendiente';
        if (st === 'dominado') dominados++;
        else if (st === 'en_estudio') enEstudio++;
        if ((examenesPorTemaId.get(t.id) || []).length > 0) conTests++;
      });
      return {
        total: lista.length,
        dominados,
        enEstudio,
        pendientes: lista.length - dominados - enEstudio,
        conTests,
        pctDominado: lista.length > 0 ? Math.round((dominados / lista.length) * 100) : 0,
      };
    };

    const age = contarEstado(temasAGE);
    const cam = contarEstado(temasCAM);

    const leyesConTests = catalogoNormasCompleto.filter(
      (n) => (examenesPorNormaId.get(n.id) || []).length > 0
    ).length;

    const testsVinculadosUnicos = new Set<string>();
    examenesPorNormaId.forEach((arr) => arr.forEach((ex) => testsVinculadosUnicos.add(ex.id)));
    examenesPorTemaId.forEach((arr) => arr.forEach((it) => testsVinculadosUnicos.add(it.examen.id)));

    return {
      totalNormas: catalogoNormasCompleto.length,
      totalPersonalizadas: legislacionPersonalizada.length,
      leyesConTests,
      testsVinculadosUnicos: testsVinculadosUnicos.size,
      age,
      cam,
    };
  }, [
    catalogoNormasCompleto,
    legislacionPersonalizada.length,
    progresoTemario,
    examenesPorNormaId,
    examenesPorTemaId,
  ]);

  // Normas filtradas en Sub-Tab 1
  const normasFiltradas = useMemo(() => {
    const q = normalizarSimple(busquedaLegislacion);
    return catalogoNormasCompleto.filter((n) => {
      if (filtroAmbitoLeg !== 'TODOS') {
        if (filtroAmbitoLeg === 'AMBOS') {
          if (n.ambito !== 'AMBOS') return false;
        } else {
          if (n.ambito !== filtroAmbitoLeg && n.ambito !== 'AMBOS') return false;
        }
      }
      if (filtroBloqueLeg !== 'TODOS' && n.bloqueTematico !== filtroBloqueLeg) return false;
      if (filtroTipoLeg !== 'TODOS' && n.tipoNorma !== filtroTipoLeg) return false;
      if (soloFavoritasLeg && !notasNormas[n.id]?.favorito) return false;
      if (soloPersonalizadasLeg && !n.esPersonalizada) return false;
      if (soloConTestsLeg && (examenesPorNormaId.get(n.id) || []).length === 0) return false;
      if (q) {
        const hay = normalizarSimple(
          `${n.sigla} ${n.titulo} ${n.codigoBOE || ''} ${n.bloqueTematico} ${n.resumenClave || ''} ${n.articulosImprescindibles || ''} ${notasNormas[n.id]?.notas || ''}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    catalogoNormasCompleto,
    busquedaLegislacion,
    filtroAmbitoLeg,
    filtroBloqueLeg,
    filtroTipoLeg,
    soloFavoritasLeg,
    soloPersonalizadasLeg,
    soloConTestsLeg,
    notasNormas,
    examenesPorNormaId,
  ]);

  // Bloques y Temas filtrados en Sub-Tab 2
  const bloquesTemarioFiltrados = useMemo(() => {
    const q = normalizarSimple(busquedaTemario);
    const temasOpo = TEMARIOS_OFICIALES_C1.filter((t) => t.oposicion === oposicionTemario);
    const mapaBloques = new Map<
      string,
      {
        bloqueId: string;
        bloqueNumero: string;
        bloqueNombre: string;
        temasTotales: TemaTemarioOficialItem[];
        temasVisibles: TemaTemarioOficialItem[];
      }
    >();

    temasOpo.forEach((t) => {
      if (!mapaBloques.has(t.bloqueId)) {
        mapaBloques.set(t.bloqueId, {
          bloqueId: t.bloqueId,
          bloqueNumero: t.bloqueNumero,
          bloqueNombre: t.bloqueNombre,
          temasTotales: [],
          temasVisibles: [],
        });
      }
      const grupo = mapaBloques.get(t.bloqueId)!;
      grupo.temasTotales.push(t);

      const prog = progresoTemario[t.id];
      const estado: EstadoEstudioTema = prog?.estado || 'pendiente';
      if (filtroEstadoTema === 'favoritos' && !prog?.favorito) return;
      if (
        filtroEstadoTema !== 'todos' &&
        filtroEstadoTema !== 'favoritos' &&
        estado !== filtroEstadoTema
      ) {
        return;
      }

      if (q) {
        const leyesTxt = t.leyesIds
          .map((id) => {
            const norm = mapaNormasPorId.get(id);
            return norm ? `${norm.sigla} ${norm.titulo}` : '';
          })
          .join(' ');
        const hay = normalizarSimple(
          `tema ${t.numeroTema} ${t.titulo} ${t.descripcionBreve || ''} ${t.bloqueNombre} ${leyesTxt} ${prog?.notas || ''}`
        );
        if (!hay.includes(q)) return;
      }
      grupo.temasVisibles.push(t);
    });

    return Array.from(mapaBloques.values()).filter(
      (b) => b.temasVisibles.length > 0 || (!q && filtroEstadoTema === 'todos')
    );
  }, [oposicionTemario, busquedaTemario, filtroEstadoTema, progresoTemario, mapaNormasPorId]);

  // Handlers de formulario de legislación personalizada
  const abrirModalNuevaNorma = () => {
    setNormaEditando(null);
    setFormSigla('');
    setFormTitulo('');
    setFormTipoNorma('Ley');
    setFormAmbito('AMBOS');
    setFormBloque(BLOQUES_TEMATICOS_LEGISLACION[2]);
    setFormCodigoBOE('');
    setFormUrlBOE('');
    setFormFechaNorma('');
    setFormArticulos('');
    setFormResumen('');
    setErrorFormNorma(null);
    setMostrarModalNorma(true);
  };

  const abrirModalEditarNorma = (norma: NormaLegislacionItem) => {
    setNormaEditando(norma);
    setFormSigla(norma.sigla);
    setFormTitulo(norma.titulo);
    setFormTipoNorma(norma.tipoNorma);
    setFormAmbito(norma.ambito);
    setFormBloque(norma.bloqueTematico);
    setFormCodigoBOE(norma.codigoBOE || '');
    setFormUrlBOE(norma.urlBOE || '');
    setFormFechaNorma(norma.fechaNorma || '');
    setFormArticulos(norma.articulosImprescindibles || '');
    setFormResumen(norma.resumenClave || '');
    setErrorFormNorma(null);
    setMostrarModalNorma(true);
  };

  const urlBOEPrevisualizada = useMemo(() => {
    if (formUrlBOE.trim()) return construirUrlBOEDesdeCodigo(formUrlBOE.trim(), formTitulo || formSigla);
    if (formCodigoBOE.trim()) return construirUrlBOEDesdeCodigo(formCodigoBOE.trim(), formTitulo || formSigla);
    if (formSigla.trim() || formTitulo.trim()) {
      return construirUrlBOEDesdeCodigo('', formSigla.trim() || formTitulo.trim());
    }
    return 'https://www.boe.es/buscar/legislacion.php';
  }, [formUrlBOE, formCodigoBOE, formSigla, formTitulo]);

  const handleSubmitNormaPersonalizada = (e: React.FormEvent) => {
    e.preventDefault();
    const siglaClean = formSigla.trim();
    const tituloClean = formTitulo.trim();
    if (!siglaClean || !tituloClean) {
      setErrorFormNorma('Introduce al menos la sigla/identificador corto y el título oficial de la norma.');
      return;
    }

    const codigoNormalizado = formCodigoBOE.trim().toUpperCase();
    const urlFinal = formUrlBOE.trim()
      ? construirUrlBOEDesdeCodigo(formUrlBOE.trim(), tituloClean)
      : construirUrlBOEDesdeCodigo(codigoNormalizado, `${siglaClean} ${tituloClean}`);

    const keywords: string[] = [siglaClean];
    const matchNum = `${siglaClean} ${tituloClean}`.match(/\b\d+\/\d{4}\b/);
    if (matchNum) keywords.push(matchNum[0]);

    const nuevaNorma: NormaLegislacionItem = {
      id: normaEditando?.id || `custom-ley-${Date.now()}`,
      sigla: siglaClean,
      titulo: tituloClean,
      tipoNorma: formTipoNorma,
      ambito: formAmbito,
      bloqueTematico: formBloque,
      codigoBOE: codigoNormalizado || undefined,
      urlBOE: urlFinal,
      fechaNorma: formFechaNorma.trim() || undefined,
      articulosImprescindibles: formArticulos.trim() || undefined,
      resumenClave: formResumen.trim() || undefined,
      palabrasClaveMatch: keywords,
      esPersonalizada: true,
      fechaCreacion: normaEditando?.fechaCreacion || new Date().toISOString(),
    };

    onGuardarNormaPersonalizada(nuevaNorma);
    setMostrarModalNorma(false);
    if (normaDetalle && normaDetalle.id === nuevaNorma.id) {
      setNormaDetalle(nuevaNorma);
    }
  };

  // Toggle vincular/desvincular un test a una norma o tema
  const toggleVincularExamenATarget = (examen: ExamenCompleto, target: TargetVinculacionTests) => {
    if (target.tipo === 'norma' && target.norma) {
      const norma = target.norma;
      const actuales = Array.isArray(examen.leyesBOEAplicadas) ? [...examen.leyesBOEAplicadas] : [];
      const yaVinculado = examenCoincideConNorma(examen, norma);

      if (yaVinculado) {
        // Quitar coincidencias directas de esta norma en leyesBOEAplicadas
        const siglaN = normalizarSimple(norma.sigla);
        const tituloN = normalizarSimple(norma.titulo);
        const numNorma = `${norma.sigla} ${norma.titulo}`.match(/\b\d+\/\d{4}\b/)?.[0];
        const filtradas = actuales.filter((ley) => {
          const lN = normalizarSimple(ley);
          if (lN === siglaN || lN === tituloN || (siglaN.length >= 4 && lN.includes(siglaN))) {
            return false;
          }
          if (numNorma && lN.includes(numNorma)) return false;
          return true;
        });
        onCambiarLeyesExamen(examen.id, filtradas);
      } else {
        const etiquetaNorma = norma.sigla;
        if (!actuales.includes(etiquetaNorma)) {
          onCambiarLeyesExamen(examen.id, [...actuales, etiquetaNorma]);
        }
      }
    } else if (target.tipo === 'tema' && target.tema) {
      const tema = target.tema;
      const actuales = Array.isArray(examen.temasVinculados) ? [...examen.temasVinculados] : [];
      if (actuales.includes(tema.id)) {
        onCambiarTemasExamen(
          examen.id,
          actuales.filter((id) => id !== tema.id)
        );
      } else {
        onCambiarTemasExamen(examen.id, [...actuales, tema.id]);
      }
    }
  };

  // Lista filtrada de tests en el Modal de Vinculación
  const examenesModalVinculacion = useMemo(() => {
    if (!targetVinculacion) return [];
    const q = normalizarSimple(busquedaVinculacion);
    return bancoExamenes
      .filter((ex) => {
        if (filtroTipoVinculacion === 'unitario' && ex.tipo !== 'unitario') return false;
        if (filtroTipoVinculacion === 'supuesto' && ex.tipo !== 'supuesto') return false;
        if (filtroTipoVinculacion === 'vinculados') {
          if (targetVinculacion.tipo === 'norma' && targetVinculacion.norma) {
            if (!examenCoincideConNorma(ex, targetVinculacion.norma)) return false;
          } else if (targetVinculacion.tipo === 'tema' && targetVinculacion.tema) {
            const res = examenCoincideConTema(ex, targetVinculacion.tema, catalogoNormasCompleto);
            if (!res.vinculado) return false;
          }
        }
        if (q) {
          const hay = normalizarSimple(
            `${ex.titulo} ${ex.ambito} ${(ex.leyesBOEAplicadas || []).join(' ')}`
          );
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aVinc =
          targetVinculacion.tipo === 'norma' && targetVinculacion.norma
            ? examenCoincideConNorma(a, targetVinculacion.norma)
            : targetVinculacion.tema
            ? (a.temasVinculados || []).includes(targetVinculacion.tema.id)
            : false;
        const bVinc =
          targetVinculacion.tipo === 'norma' && targetVinculacion.norma
            ? examenCoincideConNorma(b, targetVinculacion.norma)
            : targetVinculacion.tema
            ? (b.temasVinculados || []).includes(targetVinculacion.tema.id)
            : false;
        if (aVinc !== bVinc) return Number(bVinc) - Number(aVinc);
        return a.titulo.localeCompare(b.titulo);
      });
  }, [
    targetVinculacion,
    bancoExamenes,
    busquedaVinculacion,
    filtroTipoVinculacion,
    catalogoNormasCompleto,
  ]);

  // Calcular promedio de acierto de los tests vinculados a una norma
  const obtenerMediaNorma = (normaId: string): { mediaPT: number; intentosTotales: number } | null => {
    const tests = examenesPorNormaId.get(normaId) || [];
    let sumaPT = 0;
    let count = 0;
    let intentosTotales = 0;
    tests.forEach((ex) => {
      const perf = rendimientoPorExamenBase.get(ex.id);
      if (perf) {
        sumaPT += perf.mejorPT;
        count++;
        intentosTotales += perf.intentos;
      }
    });
    if (count === 0) return null;
    return { mediaPT: sumaPT / count, intentosTotales };
  };

  // Estructura BOE de la norma en detalle
  const estructuraNormaDetalle = useMemo(() => {
    if (!normaDetalle) return null;
    return obtenerEstructuraParaLey(normaDetalle.codigoBOE, `${normaDetalle.sigla} ${normaDetalle.titulo}`);
  }, [normaDetalle]);

  // Tema activo en el panel lateral de Referencia Rápida BOE
  const temasDeOposicionActiva = useMemo(
    () => TEMARIOS_OFICIALES_C1.filter((t) => t.oposicion === oposicionTemario),
    [oposicionTemario]
  );

  const temaActivoSidebar = useMemo<TemaTemarioOficialItem | null>(() => {
    const porId = temasDeOposicionActiva.find((t) => t.id === temaSeleccionadoSidebarId);
    if (porId) return porId;
    for (const bl of bloquesTemarioFiltrados) {
      if (bl.temasVisibles.length > 0) return bl.temasVisibles[0];
    }
    return temasDeOposicionActiva[0] || null;
  }, [temasDeOposicionActiva, temaSeleccionadoSidebarId, bloquesTemarioFiltrados]);

  // Norma activa en el panel lateral cuando se está en la pestaña de Legislación
  const normaActivaSidebar = useMemo<NormaLegislacionItem | null>(() => {
    const enLista = normasFiltradas.find((n) => n.id === normaSeleccionadaSidebarId);
    if (enLista) return enLista;
    const enCatalogo = catalogoNormasCompleto.find((n) => n.id === normaSeleccionadaSidebarId);
    if (enCatalogo) return enCatalogo;
    return normasFiltradas[0] || catalogoNormasCompleto[0] || null;
  }, [normasFiltradas, catalogoNormasCompleto, normaSeleccionadaSidebarId]);

  // Normas a mostrar en el panel lateral (las del tema seleccionado o la norma seleccionada)
  const normasParaSidebar = useMemo<NormaLegislacionItem[]>(() => {
    if (subTab === 'temarios') {
      if (!temaActivoSidebar) return [];
      return temaActivoSidebar.leyesIds
        .map((id) => mapaNormasPorId.get(id))
        .filter((n): n is NormaLegislacionItem => !!n);
    }
    return normaActivaSidebar ? [normaActivaSidebar] : [];
  }, [subTab, temaActivoSidebar, mapaNormasPorId, normaActivaSidebar]);

  // Artículos concretos citados en los tests vinculados al tema/norma seleccionada
  const articulosDeTestsVinculados = useMemo<
    { etiqueta: string; norma: string; articulo: string; urlBOE: string }[]
  >(() => {
    const examenesFuente: ExamenCompleto[] =
      subTab === 'temarios' && temaActivoSidebar
        ? (examenesPorTemaId.get(temaActivoSidebar.id) || []).map((it) => it.examen)
        : subTab === 'legislacion' && normaActivaSidebar
        ? examenesPorNormaId.get(normaActivaSidebar.id) || []
        : [];

    const vistos = new Set<string>();
    const lista: { etiqueta: string; norma: string; articulo: string; urlBOE: string }[] = [];

    for (const ex of examenesFuente) {
      for (const preg of ex.preguntas || []) {
        const ref = preg.justificacionLegal;
        if (!ref?.articulo) continue;
        const artMatch = ref.articulo.match(/\b(\d{1,3}(?:\s*(?:bis|ter|quater))?)\b/i);
        if (!artMatch) continue;
        const normaRef = (ref.norma || '').trim();
        if (!normaRef) continue;
        const artLimpio = `Art. ${artMatch[1]}`;
        const clave = `${normalizarSimple(normaRef)}|${artMatch[1].toLowerCase()}`;
        if (vistos.has(clave)) continue;
        vistos.add(clave);
        const url = obtenerUrlBOEParaNorma(normaRef, artLimpio, ref.urlBOE);
        lista.push({
          etiqueta: `${artLimpio} · ${normaRef.length > 22 ? `${normaRef.slice(0, 22)}…` : normaRef}`,
          norma: normaRef,
          articulo: artLimpio,
          urlBOE: url,
        });
        if (lista.length >= 14) return lista;
      }
    }
    return lista;
  }, [subTab, temaActivoSidebar, normaActivaSidebar, examenesPorTemaId, examenesPorNormaId]);

  const normaParaSaltoRapido = useMemo<NormaLegislacionItem | null>(() => {
    if (normasParaSidebar.length === 0) return null;
    const encontrada = normasParaSidebar.find((n) => n.id === leySaltoRapidoId);
    return encontrada || normasParaSidebar[0];
  }, [normasParaSidebar, leySaltoRapidoId]);

  return (
    <div className="space-y-5">
      {/* CABECERA EJECUTIVA + SELECTOR DE PESTAÑAS + KPIS VISUALES */}
      <section className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
                <i className="fa-solid fa-scale-balanced text-sm"></i>
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight leading-tight">
                  Legislación Oficial y Temario C1
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Base normativa consolidada en el BOE y temarios oficiales por bloques para C1 AGE y C1 Comunidad de Madrid, vinculados a tus tests.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Selector segmentado de sub-secciones */}
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setSubTab('legislacion')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                  subTab === 'legislacion'
                    ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-2xs border border-slate-200/80 dark:border-slate-700'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <i className="fa-solid fa-landmark text-[11px]"></i>
                <span>Legislación BOE</span>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 tabular-nums">
                  {metricasGlobales.totalNormas}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSubTab('temarios')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                  subTab === 'temarios'
                    ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-2xs border border-slate-200/80 dark:border-slate-700'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <i className="fa-solid fa-list-check text-[11px]"></i>
                <span>Temarios AGE y CAM</span>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 tabular-nums">
                  {TEMARIOS_OFICIALES_C1.length}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setMostrarSidebarBOE((v) => !v)}
              className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                mostrarSidebarBOE
                  ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
              }`}
              title="Mostrar u ocultar el panel lateral de acceso rápido a artículos del BOE"
            >
              <i className="fa-solid fa-table-columns text-[11px]"></i>
              <span>Referencia BOE</span>
            </button>

            <button
              type="button"
              onClick={abrirModalNuevaNorma}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <i className="fa-solid fa-plus text-[11px]"></i>
              <span>Añadir Legislación</span>
            </button>
          </div>
        </div>

        {/* Tira de 4 KPIs Visuales (single-elevation, tabular-nums) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700/80 p-3.5 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Base Normativa BOE
              </span>
              <i className="fa-solid fa-book-atlas text-indigo-500 text-xs"></i>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                {metricasGlobales.totalNormas}
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                {metricasGlobales.leyesConTests} con tests · {metricasGlobales.totalPersonalizadas} propias
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div
                className="h-full bg-indigo-600 dark:bg-indigo-400 rounded-full transition-all"
                style={{
                  width: `${Math.min(
                    100,
                    metricasGlobales.totalNormas > 0
                      ? Math.round((metricasGlobales.leyesConTests / metricasGlobales.totalNormas) * 100)
                      : 0
                  )}%`,
                }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setSubTab('temarios');
              setOposicionTemario('AGE');
            }}
            className="text-left rounded-xl bg-slate-50 dark:bg-slate-900/60 hover:bg-indigo-50/50 dark:hover:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 p-3.5 flex flex-col justify-between gap-2 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Temario C1 AGE (6 Bloques)
              </span>
              <span className="text-xs font-black font-mono text-indigo-700 dark:text-indigo-300 tabular-nums">
                {metricasGlobales.age.pctDominado}%
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                {metricasGlobales.age.dominados}
                <span className="text-sm font-bold text-slate-400">/{metricasGlobales.age.total}</span>
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                {metricasGlobales.age.enEstudio} en estudio · {metricasGlobales.age.conTests} con tests
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden flex">
              <div
                className="h-full bg-emerald-500 transition-all"
                style={{ width: `${(metricasGlobales.age.dominados / metricasGlobales.age.total) * 100}%` }}
              />
              <div
                className="h-full bg-amber-400 transition-all"
                style={{ width: `${(metricasGlobales.age.enEstudio / metricasGlobales.age.total) * 100}%` }}
              />
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setSubTab('temarios');
              setOposicionTemario('CAM');
            }}
            className="text-left rounded-xl bg-slate-50 dark:bg-slate-900/60 hover:bg-rose-50/40 dark:hover:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 p-3.5 flex flex-col justify-between gap-2 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                Temario C1 CAM (5 Bloques)
              </span>
              <span className="text-xs font-black font-mono text-rose-700 dark:text-rose-300 tabular-nums">
                {metricasGlobales.cam.pctDominado}%
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                {metricasGlobales.cam.dominados}
                <span className="text-sm font-bold text-slate-400">/{metricasGlobales.cam.total}</span>
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                {metricasGlobales.cam.enEstudio} en estudio · {metricasGlobales.cam.conTests} con tests
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden flex">
              <div
                className="h-full bg-emerald-500 transition-all"
                style={{ width: `${(metricasGlobales.cam.dominados / metricasGlobales.cam.total) * 100}%` }}
              />
              <div
                className="h-full bg-amber-400 transition-all"
                style={{ width: `${(metricasGlobales.cam.enEstudio / metricasGlobales.cam.total) * 100}%` }}
              />
            </div>
          </button>

          <button
            type="button"
            onClick={onIrABancoExamenes}
            className="text-left rounded-xl bg-slate-50 dark:bg-slate-900/60 hover:bg-sky-50/50 dark:hover:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 p-3.5 flex flex-col justify-between gap-2 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                Tests Vinculados del Banco
              </span>
              <i className="fa-solid fa-link text-sky-500 text-xs"></i>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                {metricasGlobales.testsVinculadosUnicos}
                <span className="text-sm font-bold text-slate-400">/{bancoExamenes.length}</span>
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Ir al Banco →
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div
                className="h-full bg-sky-500 rounded-full transition-all"
                style={{
                  width: `${
                    bancoExamenes.length > 0
                      ? Math.min(100, Math.round((metricasGlobales.testsVinculadosUnicos / bancoExamenes.length) * 100))
                      : 0
                  }%`,
                }}
              />
            </div>
          </button>
        </div>
      </section>

      {/* CONTENIDO PRINCIPAL + SIDEBAR LATERAL DE REFERENCIA RÁPIDA DE ARTÍCULOS BOE */}
      <div
        className={
          mostrarSidebarBOE
            ? 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_355px] gap-5 items-start'
            : 'block'
        }
      >
        <div className="min-w-0">
      {/* ===================================================================== */}
      {/* SUB-PESTAÑA 1: BASE DE DATOS DE LEGISLACIÓN OFICIAL (BOE)              */}
      {/* ===================================================================== */}
      {subTab === 'legislacion' && (
        <div className="space-y-4">
          {/* Barra de Búsqueda y Filtros */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 shadow-xs space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center gap-3">
              {/* Buscador */}
              <div className="relative flex-1">
                <i className="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
                <input
                  type="text"
                  value={busquedaLegislacion}
                  onChange={(e) => setBusquedaLegislacion(e.target.value)}
                  placeholder="Buscar por ley, sigla, código BOE (ej. 39/2015, TREBEP, 9/1990, LCSP, artículos)..."
                  className="w-full pl-9 pr-9 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                />
                {busquedaLegislacion && (
                  <button
                    type="button"
                    onClick={() => setBusquedaLegislacion('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
                    title="Limpiar búsqueda"
                  >
                    <i className="fa-solid fa-xmark text-xs"></i>
                  </button>
                )}
              </div>

              {/* Ámbito segmentado */}
              <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shrink-0">
                {(
                  [
                    { id: 'TODOS', label: 'Todas' },
                    { id: 'AGE', label: 'C1 AGE' },
                    { id: 'CAM', label: 'C1 CAM' },
                    { id: 'AMBOS', label: 'Comunes' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFiltroAmbitoLeg(opt.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      filtroAmbitoLeg === opt.id
                        ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Cambio de vista Tarjetas / Tabla */}
              <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shrink-0">
                <button
                  type="button"
                  onClick={() => setVistaLegislacion('tarjetas')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    vistaLegislacion === 'tarjetas'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                  title="Vista en tarjetas visuales"
                >
                  <i className="fa-solid fa-grip"></i>
                </button>
                <button
                  type="button"
                  onClick={() => setVistaLegislacion('tabla')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    vistaLegislacion === 'tabla'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                  title="Vista en tabla compacta"
                >
                  <i className="fa-solid fa-table-list"></i>
                </button>
              </div>
            </div>

            {/* Segunda fila de filtros avanzados */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t border-slate-100 dark:border-slate-700/70">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={filtroBloqueLeg}
                  onChange={(e) => setFiltroBloqueLeg(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="TODOS">Todos los bloques temáticos</option>
                  {BLOQUES_TEMATICOS_LEGISLACION.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>

                <select
                  value={filtroTipoLeg}
                  onChange={(e) => setFiltroTipoLeg(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="TODOS">Todos los tipos de norma</option>
                  {TIPOS_NORMA_LEGISLACION.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setSoloFavoritasLeg((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                    soloFavoritasLeg
                      ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <i className={`${soloFavoritasLeg ? 'fa-solid' : 'fa-regular'} fa-star text-amber-500`}></i>
                  <span>Favoritas</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSoloConTestsLeg((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                    soloConTestsLeg
                      ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-700'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <i className="fa-solid fa-link text-[11px]"></i>
                  <span>Con tests</span>
                </button>

                {legislacionPersonalizada.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSoloPersonalizadasLeg((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                      soloPersonalizadasLeg
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <i className="fa-solid fa-user-plus text-[11px]"></i>
                    <span>Añadidas ({legislacionPersonalizada.length})</span>
                  </button>
                )}
              </div>

              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                Mostrando <strong className="text-slate-800 dark:text-slate-200">{normasFiltradas.length}</strong> de{' '}
                {catalogoNormasCompleto.length} normas
              </span>
            </div>
          </div>

          {/* Resultados de Legislación */}
          {normasFiltradas.length === 0 ? (
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-3">
              <i className="fa-solid fa-scale-unbalanced text-3xl text-slate-300 dark:text-slate-600"></i>
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                No se han encontrado normas con los filtros actuales
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Puedes limpiar los filtros o añadir manualmente cualquier nueva ley, decreto u orden con su enlace oficial al BOE.
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setBusquedaLegislacion('');
                    setFiltroAmbitoLeg('TODOS');
                    setFiltroBloqueLeg('TODOS');
                    setFiltroTipoLeg('TODOS');
                    setSoloFavoritasLeg(false);
                    setSoloConTestsLeg(false);
                    setSoloPersonalizadasLeg(false);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer hover:bg-slate-200"
                >
                  Restablecer filtros
                </button>
                <button
                  type="button"
                  onClick={abrirModalNuevaNorma}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                >
                  + Añadir Legislación
                </button>
              </div>
            </div>
          ) : vistaLegislacion === 'tarjetas' ? (
            <div
              className={`grid grid-cols-1 md:grid-cols-2 ${
                mostrarSidebarBOE ? '2xl:grid-cols-3' : 'xl:grid-cols-3'
              } gap-4`}
            >
              {normasFiltradas.map((norma) => {
                const testsVinc = examenesPorNormaId.get(norma.id) || [];
                const media = obtenerMediaNorma(norma.id);
                const notaUsr = notasNormas[norma.id];
                const esFav = !!notaUsr?.favorito;
                const esSeleccionadaSidebar =
                  mostrarSidebarBOE && normaActivaSidebar?.id === norma.id;
                const tieneEstructura = !!obtenerEstructuraParaLey(
                  norma.codigoBOE,
                  `${norma.sigla} ${norma.titulo}`
                );

                return (
                  <article
                    key={norma.id}
                    onClick={() => setNormaSeleccionadaSidebarId(norma.id)}
                    className={`bg-white dark:bg-slate-800 rounded-2xl border p-4 shadow-2xs transition-all flex flex-col justify-between gap-3.5 cursor-pointer ${
                      esSeleccionadaSidebar
                        ? 'border-indigo-500 dark:border-indigo-400 ring-2 ring-indigo-500/15'
                        : 'border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-600'
                    }`}
                  >
                    <div className="space-y-2.5">
                      {/* Fila superior: Sigla, Ámbito, Favorito */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-black text-slate-900 dark:text-white tracking-tight">
                            {norma.sigla}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${getAmbitoBadgeStyle(
                              norma.ambito
                            )}`}
                          >
                            {getAmbitoLabel(norma.ambito)}
                          </span>
                          {norma.esPersonalizada && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                              Personalizada
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              onActualizarNotaNorma(norma.id, {
                                ...notaUsr,
                                favorito: !esFav,
                              })
                            }
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                            title={esFav ? 'Quitar de favoritas' : 'Marcar como norma prioritaria'}
                          >
                            <i
                              className={`${
                                esFav ? 'fa-solid text-amber-500' : 'fa-regular text-slate-400'
                              } fa-star text-xs`}
                            ></i>
                          </button>
                          {norma.esPersonalizada && (
                            <>
                              <button
                                type="button"
                                onClick={() => abrirModalEditarNorma(norma)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                                title="Editar norma personalizada"
                              >
                                <i className="fa-solid fa-pen text-[11px]"></i>
                              </button>
                              <button
                                type="button"
                                onClick={() => onEliminarNormaPersonalizada(norma.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                                title="Eliminar norma personalizada"
                              >
                                <i className="fa-solid fa-trash text-[11px]"></i>
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Título oficial completo */}
                      <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200 leading-snug line-clamp-2">
                        {norma.titulo}
                      </h3>

                      {/* Metadatos: Bloque y Código BOE */}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <i className="fa-regular fa-folder text-[10px]"></i>
                          <span>{norma.bloqueTematico}</span>
                        </span>
                        {norma.codigoBOE && (
                          <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            {norma.codigoBOE}
                          </span>
                        )}
                      </div>

                      {/* Resumen y artículos clave */}
                      {norma.resumenClave && (
                        <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                          {norma.resumenClave}
                        </p>
                      )}
                      {norma.articulosImprescindibles && (
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/70 rounded-lg px-2.5 py-1.5">
                          <span className="font-bold text-slate-700 dark:text-slate-200">Clave examen: </span>
                          <span className="font-mono text-[10.5px]">{norma.articulosImprescindibles}</span>
                        </div>
                      )}
                    </div>

                    {/* Footer de métricas y acciones */}
                    <div className="space-y-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-700/80">
                      <div className="flex items-center justify-between text-[11px]">
                        <button
                          type="button"
                          onClick={() => {
                            setTargetVinculacion({ tipo: 'norma', norma });
                            setBusquedaVinculacion('');
                            setFiltroTipoVinculacion('todos');
                          }}
                          className="inline-flex items-center gap-1.5 font-bold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer tabular-nums"
                        >
                          <i className="fa-solid fa-layer-group text-[10px]"></i>
                          <span>
                            {testsVinc.length === 0
                              ? 'Sin tests vinculados'
                              : `${testsVinc.length} ${testsVinc.length === 1 ? 'test vinculado' : 'tests vinculados'}`}
                          </span>
                        </button>

                        {media ? (
                          <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                            Mejor media: {media.mediaPT.toFixed(1)} PT
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[10.5px]">
                            {tieneEstructura ? 'Estructura BOE disponible' : norma.tipoNorma}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <a
                          href={norma.urlBOE}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors"
                          title="Abrir texto consolidado oficial en www.boe.es"
                        >
                          <i className="fa-solid fa-landmark text-[10px] text-amber-300"></i>
                          <span>Ver en BOE</span>
                          <i className="fa-solid fa-arrow-up-right-from-square text-[9px] opacity-80"></i>
                        </a>

                        <button
                          type="button"
                          onClick={() => setNormaDetalle(norma)}
                          className="py-1.5 px-2.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                          title="Abrir ficha completa, estructura de títulos, notas y tests vinculados"
                        >
                          <i className="fa-solid fa-eye text-[10px]"></i>
                          <span>Ficha</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setTargetVinculacion({ tipo: 'norma', norma });
                            setBusquedaVinculacion('');
                            setFiltroTipoVinculacion('todos');
                          }}
                          className="py-1.5 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-700/80 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                          title="Vincular o desvincular tests importados"
                        >
                          <i className="fa-solid fa-link text-[10px]"></i>
                          <span>Vincular</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            /* VISTA TABLA COMPACTA */
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-700 text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-3 w-10 text-center">★</th>
                      <th className="py-2.5 px-3">Norma y Título Oficial</th>
                      <th className="py-2.5 px-3 w-28">Ámbito</th>
                      <th className="py-2.5 px-3 w-48 hidden lg:table-cell">Bloque Temático</th>
                      <th className="py-2.5 px-3 w-28 text-center">Tests</th>
                      <th className="py-2.5 px-3 w-52 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700/70">
                    {normasFiltradas.map((norma) => {
                      const testsVinc = examenesPorNormaId.get(norma.id) || [];
                      const esFav = !!notasNormas[norma.id]?.favorito;
                      return (
                        <tr
                          key={norma.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-750/60 transition-colors"
                        >
                          <td className="py-2.5 px-3 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                onActualizarNotaNorma(norma.id, {
                                  ...notasNormas[norma.id],
                                  favorito: !esFav,
                                })
                              }
                              className="cursor-pointer"
                            >
                              <i
                                className={`${
                                  esFav ? 'fa-solid text-amber-500' : 'fa-regular text-slate-300 dark:text-slate-600'
                                } fa-star`}
                              ></i>
                            </button>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                              <span>{norma.sigla}</span>
                              {norma.codigoBOE && (
                                <span className="font-mono text-[10px] text-slate-400 font-normal">
                                  {norma.codigoBOE}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                              {norma.titulo}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-md border ${getAmbitoBadgeStyle(
                                norma.ambito
                              )}`}
                            >
                              {getAmbitoLabel(norma.ambito)}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 hidden lg:table-cell text-[11px] text-slate-600 dark:text-slate-300">
                            {norma.bloqueTematico}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setTargetVinculacion({ tipo: 'norma', norma });
                                setBusquedaVinculacion('');
                                setFiltroTipoVinculacion('todos');
                              }}
                              className="font-mono font-bold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer tabular-nums"
                            >
                              {testsVinc.length}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <a
                                href={norma.urlBOE}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-[11px] font-bold hover:bg-slate-800 inline-flex items-center gap-1"
                              >
                                <i className="fa-solid fa-landmark text-[9px] text-amber-300"></i>
                                <span>BOE</span>
                              </a>
                              <button
                                type="button"
                                onClick={() => setNormaDetalle(norma)}
                                className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold hover:bg-indigo-100 cursor-pointer"
                              >
                                Ficha
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setTargetVinculacion({ tipo: 'norma', norma });
                                  setBusquedaVinculacion('');
                                  setFiltroTipoVinculacion('todos');
                                }}
                                className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold hover:bg-slate-200 cursor-pointer"
                                title="Vincular tests"
                              >
                                <i className="fa-solid fa-link text-[10px]"></i>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-PESTAÑA 2: TEMARIOS OFICIALES POR BLOQUES (C1 AGE Y C1 CAM)        */}
      {/* ===================================================================== */}
      {subTab === 'temarios' && (
        <div className="space-y-4">
          {/* Selector visual de Oposición (AGE vs CAM) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setOposicionTemario('AGE')}
              className={`text-left rounded-2xl border p-4 transition-all cursor-pointer flex items-center justify-between gap-4 ${
                oposicionTemario === 'AGE'
                  ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-400 dark:border-indigo-500 ring-1 ring-indigo-500/20'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                    C1 AGE · Convocatoria Oficial INAP
                  </span>
                </div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Cuerpo General Administrativo de la Administración del Estado
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  6 Bloques oficiales · {metricasGlobales.age.total} temas · {metricasGlobales.age.dominados} dominados ·{' '}
                  {metricasGlobales.age.enEstudio} en estudio
                </p>
              </div>
              <div className="text-right shrink-0">
                <span className="text-2xl font-black font-mono text-indigo-700 dark:text-indigo-300 tabular-nums">
                  {metricasGlobales.age.pctDominado}%
                </span>
                <span className="block text-[10px] font-bold text-slate-400 uppercase">Dominado</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setOposicionTemario('CAM')}
              className={`text-left rounded-2xl border p-4 transition-all cursor-pointer flex items-center justify-between gap-4 ${
                oposicionTemario === 'CAM'
                  ? 'bg-rose-50/70 dark:bg-rose-950/40 border-rose-400 dark:border-rose-500 ring-1 ring-rose-500/20'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-rose-700 dark:text-rose-300">
                    C1 CAM · Convocatoria Comunidad de Madrid
                  </span>
                </div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Cuerpo de Administrativos de Administración General CAM
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  5 Bloques oficiales · {metricasGlobales.cam.total} temas · {metricasGlobales.cam.dominados} dominados ·{' '}
                  {metricasGlobales.cam.enEstudio} en estudio
                </p>
              </div>
              <div className="text-right shrink-0">
                <span className="text-2xl font-black font-mono text-rose-700 dark:text-rose-300 tabular-nums">
                  {metricasGlobales.cam.pctDominado}%
                </span>
                <span className="block text-[10px] font-bold text-slate-400 uppercase">Dominado</span>
              </div>
            </button>
          </div>

          {/* Barra de búsqueda y filtro de estado del temario */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-3.5 shadow-xs flex flex-col md:flex-row md:items-center gap-3">
            <div className="relative flex-1">
              <i className="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
              <input
                type="text"
                value={busquedaTemario}
                onChange={(e) => setBusquedaTemario(e.target.value)}
                placeholder={`Buscar tema, bloque o ley en el temario C1 ${oposicionTemario}...`}
                className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
              />
              {busquedaTemario && (
                <button
                  type="button"
                  onClick={() => setBusquedaTemario('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                >
                  <i className="fa-solid fa-xmark text-xs"></i>
                </button>
              )}
            </div>

            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex-wrap">
              {(
                [
                  { id: 'todos', label: 'Todos' },
                  { id: 'pendiente', label: 'Pendientes' },
                  { id: 'en_estudio', label: 'En estudio' },
                  { id: 'dominado', label: 'Dominados' },
                  { id: 'favoritos', label: '★ Prioritarios' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFiltroEstadoTema(opt.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    filtroEstadoTema === opt.id
                      ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Lista de Bloques Oficiales */}
          <div className="space-y-4">
            {bloquesTemarioFiltrados.length === 0 ? (
              <div className="bg-white dark:bg-slate-800 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-2">
                <i className="fa-solid fa-filter text-2xl text-slate-300 dark:text-slate-600"></i>
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  Ningún tema coincide con el filtro seleccionado
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setBusquedaTemario('');
                    setFiltroEstadoTema('todos');
                  }}
                  className="mt-1 px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
                >
                  Mostrar todos los temas
                </button>
              </div>
            ) : (
              bloquesTemarioFiltrados.map((bloque) => {
                const colapsado = !!bloquesColapsados[bloque.bloqueId];
                const dominadosBloque = bloque.temasTotales.filter(
                  (t) => progresoTemario[t.id]?.estado === 'dominado'
                ).length;
                const enEstudioBloque = bloque.temasTotales.filter(
                  (t) => progresoTemario[t.id]?.estado === 'en_estudio'
                ).length;
                const pctBloque =
                  bloque.temasTotales.length > 0
                    ? Math.round((dominadosBloque / bloque.temasTotales.length) * 100)
                    : 0;

                const testsUnicosBloque = new Set<string>();
                bloque.temasTotales.forEach((t) => {
                  (examenesPorTemaId.get(t.id) || []).forEach((it) => testsUnicosBloque.add(it.examen.id));
                });

                return (
                  <div
                    key={bloque.bloqueId}
                    className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden shadow-xs"
                  >
                    {/* Cabecera del Bloque */}
                    <button
                      type="button"
                      onClick={() =>
                        setBloquesColapsados((prev) => ({
                          ...prev,
                          [bloque.bloqueId]: !prev[bloque.bloqueId],
                        }))
                      }
                      className="w-full px-4 sm:px-5 py-3.5 bg-slate-50/90 dark:bg-slate-900/60 hover:bg-slate-100/80 dark:hover:bg-slate-850 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors cursor-pointer text-left"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wider shrink-0 ${
                            oposicionTemario === 'AGE'
                              ? 'bg-indigo-600 text-white'
                              : 'bg-rose-600 text-white'
                          }`}
                        >
                          {bloque.bloqueNumero}
                        </span>
                        <div>
                          <h3 className="text-sm font-black text-slate-900 dark:text-white">
                            {bloque.bloqueNombre}
                          </h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {bloque.temasVisibles.length} temas mostrados · {dominadosBloque} dominados ·{' '}
                            {testsUnicosBloque.size} tests vinculados
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 self-end sm:self-center">
                        <div className="w-28 sm:w-36 space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-bold font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            <span>Progreso</span>
                            <span>{pctBloque}%</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden flex">
                            <div
                              className="h-full bg-emerald-500 transition-all"
                              style={{
                                width: `${(dominadosBloque / Math.max(1, bloque.temasTotales.length)) * 100}%`,
                              }}
                            />
                            <div
                              className="h-full bg-amber-400 transition-all"
                              style={{
                                width: `${(enEstudioBloque / Math.max(1, bloque.temasTotales.length)) * 100}%`,
                              }}
                            />
                          </div>
                        </div>
                        <i
                          className={`fa-solid fa-chevron-down text-xs text-slate-400 transition-transform ${
                            colapsado ? '-rotate-90' : ''
                          }`}
                        ></i>
                      </div>
                    </button>

                    {/* Temas del Bloque */}
                    {!colapsado && (
                      <div className="divide-y divide-slate-100 dark:divide-slate-700/70">
                        {bloque.temasVisibles.map((tema) => {
                          const prog = progresoTemario[tema.id] || { estado: 'pendiente' as EstadoEstudioTema };
                          const estadoCfg = ESTADO_CONFIG[prog.estado || 'pendiente'];
                          const testsTema = examenesPorTemaId.get(tema.id) || [];
                          const expandidoTests = temaExpandidoTestsId === tema.id;
                          const editandoNota = temaEditandoNotaId === tema.id;
                          const esTemaSeleccionado =
                            mostrarSidebarBOE && temaActivoSidebar?.id === tema.id;

                          return (
                            <div
                              key={tema.id}
                              onClick={() => setTemaSeleccionadoSidebarId(tema.id)}
                              className={`p-4 sm:px-5 space-y-2.5 transition-colors cursor-pointer ${
                                esTemaSeleccionado
                                  ? 'bg-indigo-50/55 dark:bg-indigo-950/30'
                                  : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/70'
                              }`}
                            >
                              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                                <div className="flex items-start gap-3 flex-1 min-w-0">
                                  <span
                                    className={`w-8 h-8 rounded-lg border text-xs font-black font-mono flex items-center justify-center shrink-0 tabular-nums ${
                                      esTemaSeleccionado
                                        ? 'bg-indigo-600 border-indigo-600 text-white'
                                        : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                                    }`}
                                  >
                                    T{tema.numeroTema}
                                  </span>
                                  <div className="space-y-1 min-w-0 flex-1">
                                    <h4 className="text-[13px] font-bold text-slate-900 dark:text-white leading-snug">
                                      {tema.titulo}
                                    </h4>
                                    {tema.descripcionBreve && (
                                      <p className="text-[11.5px] text-slate-500 dark:text-slate-400 leading-relaxed">
                                        {tema.descripcionBreve}
                                      </p>
                                    )}

                                    {/* Normativa vinculada a este tema (clicable para abrir Ficha/BOE) */}
                                    {tema.leyesIds.length > 0 && (
                                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-0.5">
                                          Normativa:
                                        </span>
                                        {tema.leyesIds.map((leyId) => {
                                          const norm = mapaNormasPorId.get(leyId);
                                          if (!norm) return null;
                                          return (
                                            <button
                                              key={leyId}
                                              type="button"
                                              onClick={() => setNormaDetalle(norm)}
                                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50/80 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800 text-[10.5px] font-bold transition-colors cursor-pointer"
                                              title={`Ver ficha y enlace al BOE de ${norm.titulo}`}
                                            >
                                              <i className="fa-solid fa-scale-balanced text-[9px]"></i>
                                              <span>{norm.sigla}</span>
                                            </button>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {/* Controles de Estado, Prioridad, Notas y Vinculación de Tests */}
                                <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-11 lg:pl-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onActualizarProgresoTema(tema.id, {
                                        ...prog,
                                        estado: estadoCfg.next,
                                        ultimaRevisionISO: new Date().toISOString(),
                                      })
                                    }
                                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${estadoCfg.btnClass}`}
                                    title="Pulsa para cambiar el estado de estudio (Pendiente → En estudio → Dominado)"
                                  >
                                    <i className={`${estadoCfg.icon} text-[11px]`}></i>
                                    <span>{estadoCfg.label}</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      onActualizarProgresoTema(tema.id, {
                                        ...prog,
                                        favorito: !prog.favorito,
                                      })
                                    }
                                    className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                      prog.favorito
                                        ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-500'
                                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-400 hover:text-amber-500'
                                    }`}
                                    title={prog.favorito ? 'Quitar prioridad' : 'Marcar tema como prioritario'}
                                  >
                                    <i className={`${prog.favorito ? 'fa-solid' : 'fa-regular'} fa-star text-xs`}></i>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      setTemaEditandoNotaId((cur) => (cur === tema.id ? null : tema.id))
                                    }
                                    className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                      prog.notas
                                        ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-300'
                                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-400 hover:text-indigo-600'
                                    }`}
                                    title="Añadir o editar apunte personal del tema"
                                  >
                                    <i className="fa-regular fa-note-sticky text-xs"></i>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      setTemaExpandidoTestsId((cur) => (cur === tema.id ? null : tema.id))
                                    }
                                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer tabular-nums ${
                                      testsTema.length > 0
                                        ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 hover:bg-sky-100'
                                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100'
                                    }`}
                                    title="Ver tests vinculados a este tema"
                                  >
                                    <i className="fa-solid fa-layer-group text-[10px]"></i>
                                    <span>{testsTema.length} tests</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setTargetVinculacion({ tipo: 'tema', tema });
                                      setBusquedaVinculacion('');
                                      setFiltroTipoVinculacion('todos');
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                                    title="Vincular o desvincular tests importados a este tema"
                                  >
                                    <i className="fa-solid fa-link text-[10px]"></i>
                                    <span>Vincular</span>
                                  </button>
                                </div>
                              </div>

                              {/* Panel desplegable de nota personal del tema */}
                              {(editandoNota || (prog.notas && !editandoNota)) && (
                                <div className="pl-11">
                                  {editandoNota ? (
                                    <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 p-2.5 space-y-2">
                                      <textarea
                                        value={prog.notas || ''}
                                        onChange={(e) =>
                                          onActualizarProgresoTema(tema.id, {
                                            ...prog,
                                            notas: e.target.value,
                                          })
                                        }
                                        rows={2}
                                        placeholder="Escribe aquí tus notas de repaso, trampas de examen o fechas de vuelta de este tema..."
                                        className="w-full rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                                      />
                                      <div className="flex justify-end">
                                        <button
                                          type="button"
                                          onClick={() => setTemaEditandoNotaId(null)}
                                          className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-bold cursor-pointer"
                                        >
                                          Listo
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setTemaEditandoNotaId(tema.id)}
                                      className="text-left text-[11.5px] text-slate-600 dark:text-slate-300 bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/60 rounded-lg px-3 py-1.5 w-full hover:bg-amber-50 cursor-pointer"
                                    >
                                      <i className="fa-regular fa-note-sticky text-amber-600 mr-1.5"></i>
                                      {prog.notas}
                                    </button>
                                  )}
                                </div>
                              )}

                              {/* Panel desplegable de Tests Vinculados al Tema */}
                              {expandidoTests && (
                                <div className="pl-11">
                                  <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 p-3 space-y-2">
                                    <div className="flex items-center justify-between">
                                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                                        Tests del Banco vinculados a T{tema.numeroTema}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setTargetVinculacion({ tipo: 'tema', tema });
                                          setBusquedaVinculacion('');
                                          setFiltroTipoVinculacion('todos');
                                        }}
                                        className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                                      >
                                        + Gestionar vínculos
                                      </button>
                                    </div>

                                    {testsTema.length === 0 ? (
                                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                        Aún no hay tests vinculados a este tema. Pulsa &quot;Vincular&quot; para asociar cualquier test o supuesto de tu Banco de Exámenes.
                                      </p>
                                    ) : (
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                        {testsTema.map(({ examen, esExplicito }) => {
                                          const perf = rendimientoPorExamenBase.get(examen.id);
                                          return (
                                            <div
                                              key={examen.id}
                                              className="flex items-center justify-between gap-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2"
                                            >
                                              <div className="min-w-0">
                                                <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                                                  {examen.titulo}
                                                </div>
                                                <div className="text-[10.5px] text-slate-500 dark:text-slate-400 flex items-center gap-2 tabular-nums">
                                                  <span>{examen.preguntas.length} Q</span>
                                                  <span>· {examen.tipo === 'supuesto' ? 'Supuesto' : 'Test'}</span>
                                                  {esExplicito && (
                                                    <span className="text-indigo-600 dark:text-indigo-400 font-bold">
                                                      · Vínculo directo
                                                    </span>
                                                  )}
                                                  {perf && (
                                                    <span className="text-emerald-600 dark:text-emerald-400 font-mono font-bold">
                                                      · {perf.mejorPT.toFixed(1)} PT
                                                    </span>
                                                  )}
                                                </div>
                                              </div>
                                              <button
                                                type="button"
                                                onClick={() => onLanzarExamen(examen)}
                                                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold shrink-0 inline-flex items-center gap-1 cursor-pointer"
                                              >
                                                <i className="fa-solid fa-play text-[9px]"></i>
                                                <span>Practicar</span>
                                              </button>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
        </div>

        {/* =================================================================== */}
        {/* SIDEBAR DE REFERENCIA RÁPIDA: ENLACES DIRECTOS A ARTÍCULOS DEL BOE  */}
        {/* =================================================================== */}
        {mostrarSidebarBOE && (
          <aside className="xl:sticky xl:top-24 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs overflow-hidden flex flex-col">
            {/* Cabecera del Sidebar */}
            <div className="px-4 py-3.5 bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-700 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-950/80 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <i className="fa-solid fa-landmark text-xs"></i>
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white truncate">
                      Referencia Rápida BOE
                    </h3>
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                      {subTab === 'temarios'
                        ? `Artículos directos · Temario C1 ${oposicionTemario}`
                        : 'Artículos directos · Norma seleccionada'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMostrarSidebarBOE(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  title="Ocultar panel de referencia rápida"
                >
                  <i className="fa-solid fa-xmark text-xs"></i>
                </button>
              </div>

              {/* Selector rápido del Tema o Norma enfocada */}
              {subTab === 'temarios' && temaActivoSidebar ? (
                <div className="space-y-1.5">
                  <select
                    value={temaActivoSidebar.id}
                    onChange={(e) => setTemaSeleccionadoSidebarId(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11.5px] font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                    aria-label="Seleccionar tema para ver artículos BOE"
                  >
                    {temasDeOposicionActiva.map((t) => (
                      <option key={t.id} value={t.id}>
                        T{t.numeroTema} ({t.bloqueNumero}) — {t.titulo.slice(0, 56)}
                        {t.titulo.length > 56 ? '…' : ''}
                      </option>
                    ))}
                  </select>
                  <div className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 leading-snug">
                    Tema {temaActivoSidebar.numeroTema}: {temaActivoSidebar.titulo}
                  </div>
                </div>
              ) : subTab === 'legislacion' && normaActivaSidebar ? (
                <div className="space-y-1.5">
                  <select
                    value={normaActivaSidebar.id}
                    onChange={(e) => setNormaSeleccionadaSidebarId(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11.5px] font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                    aria-label="Seleccionar norma para ver artículos BOE"
                  >
                    {catalogoNormasCompleto.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.sigla} — {n.titulo.slice(0, 48)}
                        {n.titulo.length > 48 ? '…' : ''}
                      </option>
                    ))}
                  </select>
                  <div className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 leading-snug">
                    {normaActivaSidebar.titulo}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Salto Directo a un Artículo Concreto en el BOE */}
            {normaParaSaltoRapido && (
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-700/80 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300 block">
                  Ir directamente a un artículo en el BOE
                </span>
                <div className="flex items-center gap-1.5">
                  {normasParaSidebar.length > 1 && (
                    <select
                      value={normaParaSaltoRapido.id}
                      onChange={(e) => setLeySaltoRapidoId(e.target.value)}
                      className="max-w-[130px] px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
                    >
                      {normasParaSidebar.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.sigla}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    type="text"
                    value={numeroArticuloSalto}
                    onChange={(e) => setNumeroArticuloSalto(e.target.value)}
                    placeholder="Nº art. (ej. 21)"
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                  />
                  <a
                    href={obtenerUrlBOEParaNorma(
                      normaParaSaltoRapido.sigla,
                      numeroArticuloSalto.trim() ? `Art. ${numeroArticuloSalto.trim()}` : '',
                      normaParaSaltoRapido.urlBOE
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold shrink-0 inline-flex items-center gap-1 transition-colors"
                    title="Abrir el artículo directamente en www.boe.es"
                  >
                    <span>Abrir</span>
                    <i className="fa-solid fa-arrow-up-right-from-square text-[9px]"></i>
                  </a>
                </div>
              </div>
            )}

            {/* Cuerpo scrollable con los artículos BOE por ley del tema */}
            <div className="p-4 space-y-4 max-h-[68vh] overflow-y-auto">
              {normasParaSidebar.length === 0 ? (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-dashed border-slate-200 dark:border-slate-700 p-4 text-center space-y-2">
                  <i className="fa-solid fa-laptop-code text-xl text-slate-400"></i>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Tema técnico / Ofimática sin articulado BOE directo
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Este tema corresponde a materias informáticas o de ofimática. Selecciona cualquier tema jurídico para consultar sus artículos consolidados en el BOE.
                  </p>
                </div>
              ) : (
                normasParaSidebar.map((norma) => {
                  const estructura = obtenerEstructuraParaLey(
                    norma.codigoBOE,
                    `${norma.sigla} ${norma.titulo}`
                  );
                  const chipsImprescindibles = extraerChipsArticulosBOE(
                    norma.articulosImprescindibles,
                    16
                  );

                  return (
                    <div
                      key={norma.id}
                      className="rounded-xl bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700/80 p-3 space-y-2.5"
                    >
                      {/* Cabecera de la ley */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                            <span>{norma.sigla}</span>
                          </div>
                          {norma.codigoBOE && (
                            <span className="font-mono text-[10px] text-slate-400 block">
                              {norma.codigoBOE}
                            </span>
                          )}
                        </div>
                        <a
                          href={norma.urlBOE}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-1 rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-[10px] font-bold shrink-0 inline-flex items-center gap-1"
                          title={`Abrir texto consolidado completo de ${norma.sigla} en el BOE`}
                        >
                          <span>Texto BOE</span>
                          <i className="fa-solid fa-arrow-up-right-from-square text-[8px]"></i>
                        </a>
                      </div>

                      {/* Artículos Imprescindibles con enlace directo #a<num> */}
                      {chipsImprescindibles.length > 0 && (
                        <div className="space-y-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                            Artículos clave del tema
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {chipsImprescindibles.map((chip) => (
                              <a
                                key={`${norma.id}-${chip.label}`}
                                href={obtenerUrlBOEParaNorma(
                                  norma.sigla,
                                  `Art. ${chip.numero}`,
                                  norma.urlBOE
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 hover:bg-indigo-600 hover:text-white dark:hover:bg-indigo-600 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[10.5px] font-mono font-bold transition-colors tabular-nums"
                                title={`Ir directamente a ${chip.label} de ${norma.sigla} en www.boe.es`}
                              >
                                <span>{chip.label}</span>
                                <i className="fa-solid fa-arrow-up-right-from-square text-[8px] opacity-70"></i>
                              </a>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Bloques / Títulos estructurados de la norma con enlaces a sus artículos */}
                      {estructura && estructura.aspectos.length > 0 && (
                        <div className="space-y-1.5 pt-1 border-t border-slate-200/70 dark:border-slate-700/70">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                            Acceso por Títulos y Capítulos
                          </span>
                          <div className="space-y-1.5">
                            {estructura.aspectos.slice(0, 8).map((asp) => {
                              const artsBloque = extraerChipsArticulosBOE(asp.articulosClave, 5);
                              const primerArt = artsBloque[0]?.numero;
                              return (
                                <div
                                  key={asp.id}
                                  className="rounded-lg bg-white dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 p-2 space-y-1"
                                >
                                  <a
                                    href={
                                      primerArt
                                        ? obtenerUrlBOEParaNorma(
                                            norma.sigla,
                                            `Art. ${primerArt}`,
                                            norma.urlBOE
                                          )
                                        : norma.urlBOE
                                    }
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[11px] font-bold text-slate-800 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 leading-snug flex items-start justify-between gap-1.5"
                                  >
                                    <span>{asp.etiquetaCorta}</span>
                                    <i className="fa-solid fa-arrow-up-right-from-square text-[9px] text-slate-400 shrink-0 mt-0.5"></i>
                                  </a>
                                  {artsBloque.length > 0 && (
                                    <div className="flex flex-wrap gap-1 pt-0.5">
                                      {artsBloque.map((ch) => (
                                        <a
                                          key={`${asp.id}-${ch.numero}`}
                                          href={obtenerUrlBOEParaNorma(
                                            norma.sigla,
                                            `Art. ${ch.numero}`,
                                            norma.urlBOE
                                          )}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700/80 hover:bg-indigo-600 hover:text-white text-slate-700 dark:text-slate-200 text-[10px] font-mono font-semibold transition-colors tabular-nums"
                                        >
                                          {ch.label}
                                        </a>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}

              {/* Artículos reales preguntados en los tests vinculados */}
              {articulosDeTestsVinculados.length > 0 && (
                <div className="rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/70 p-3 space-y-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <i className="fa-solid fa-bullseye text-[10px]"></i>
                    <span>Artículos preguntados en tus tests ({articulosDeTestsVinculados.length})</span>
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {articulosDeTestsVinculados.map((item, idx) => (
                      <a
                        key={`${item.etiqueta}-${idx}`}
                        href={item.urlBOE}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 hover:bg-emerald-600 hover:text-white text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 text-[10.5px] font-semibold transition-colors"
                        title={`Abrir ${item.articulo} (${item.norma}) en el BOE`}
                      >
                        <span>{item.etiqueta}</span>
                        <i className="fa-solid fa-arrow-up-right-from-square text-[8px] opacity-70"></i>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* ===================================================================== */}
      {/* MODAL 1: AÑADIR / EDITAR LEGISLACIÓN ADICIONAL CON ENLACE BOE         */}
      {/* ===================================================================== */}
      {mostrarModalNorma && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setMostrarModalNorma(false)}
        >
          <div
            className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
                  <i className="fa-solid fa-scale-balanced text-xs"></i>
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    {normaEditando ? 'Editar Legislación Personalizada' : 'Añadir Legislación Adicional'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Incluye cualquier ley, real decreto, orden o reglamento con vínculo directo al BOE.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMostrarModalNorma(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <form onSubmit={handleSubmitNormaPersonalizada} className="p-5 space-y-4">
              {errorFormNorma && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300">
                  {errorFormNorma}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Sigla / Nombre corto *
                  </label>
                  <input
                    type="text"
                    value={formSigla}
                    onChange={(e) => setFormSigla(e.target.value)}
                    placeholder="Ej. RD 1112/2018"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Tipo de Norma
                  </label>
                  <select
                    value={formTipoNorma}
                    onChange={(e) => setFormTipoNorma(e.target.value as TipoNormaLegislacion)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  >
                    {TIPOS_NORMA_LEGISLACION.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Oposición / Ámbito
                  </label>
                  <select
                    value={formAmbito}
                    onChange={(e) => setFormAmbito(e.target.value as ConvocatoriaAmbito)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="AMBOS">Ambas (C1 AGE y C1 CAM)</option>
                    <option value="AGE">Solo C1 AGE</option>
                    <option value="CAM">Solo C1 CAM</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Título oficial completo de la norma *
                </label>
                <input
                  type="text"
                  value={formTitulo}
                  onChange={(e) => setFormTitulo(e.target.value)}
                  placeholder="Ej. Real Decreto 1112/2018, de 7 de septiembre, sobre accesibilidad de los sitios web y aplicaciones del sector público"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Bloque Temático
                  </label>
                  <select
                    value={formBloque}
                    onChange={(e) => setFormBloque(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  >
                    {BLOQUES_TEMATICOS_LEGISLACION.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Código BOE (opcional — genera enlace automático)
                  </label>
                  <input
                    type="text"
                    value={formCodigoBOE}
                    onChange={(e) => setFormCodigoBOE(e.target.value)}
                    placeholder="Ej. BOE-A-2018-12699"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  URL directa en el BOE (opcional si indicas código BOE)
                </label>
                <input
                  type="url"
                  value={formUrlBOE}
                  onChange={(e) => setFormUrlBOE(e.target.value)}
                  placeholder="https://www.boe.es/buscar/act.php?id=BOE-A-..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/60 px-2.5 py-1.5 rounded-lg border border-slate-200/70 dark:border-slate-700/70">
                  <span className="truncate font-mono text-[10.5px]">
                    Enlace BOE: {urlBOEPrevisualizada}
                  </span>
                  <a
                    href={urlBOEPrevisualizada}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-indigo-600 dark:text-indigo-400 font-bold shrink-0 hover:underline"
                  >
                    Probar ↗
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Artículos clave / Plazos (opcional)
                  </label>
                  <input
                    type="text"
                    value={formArticulos}
                    onChange={(e) => setFormArticulos(e.target.value)}
                    placeholder="Ej. Arts. 1-15, Disposición Adicional 1ª"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Fecha de la norma (opcional)
                  </label>
                  <input
                    type="text"
                    value={formFechaNorma}
                    onChange={(e) => setFormFechaNorma(e.target.value)}
                    placeholder="Ej. 07/09/2018"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Resumen clave para oposición (opcional)
                </label>
                <textarea
                  value={formResumen}
                  onChange={(e) => setFormResumen(e.target.value)}
                  rows={2}
                  placeholder="Puntos principales que suelen preguntar los tribunales de C1 AGE / C1 CAM..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setMostrarModalNorma(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer hover:bg-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  {normaEditando ? 'Guardar Cambios' : 'Añadir Norma'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 2: FICHA COMPLETA DE NORMA + ESTRUCTURA BOE + TESTS VINCULADOS   */}
      {/* ===================================================================== */}
      {normaDetalle && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setNormaDetalle(null)}
        >
          <div
            className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Cabecera Ficha */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700 flex items-start justify-between gap-3 shrink-0">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-black text-slate-900 dark:text-white">
                    {normaDetalle.sigla}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${getAmbitoBadgeStyle(
                      normaDetalle.ambito
                    )}`}
                  >
                    {getAmbitoLabel(normaDetalle.ambito)}
                  </span>
                  {normaDetalle.codigoBOE && (
                    <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400">
                      {normaDetalle.codigoBOE}
                    </span>
                  )}
                </div>
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {normaDetalle.titulo}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <a
                  href={normaDetalle.urlBOE}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <i className="fa-solid fa-landmark text-amber-300 text-[11px]"></i>
                  <span>Abrir en BOE</span>
                  <i className="fa-solid fa-arrow-up-right-from-square text-[9px]"></i>
                </a>
                <button
                  type="button"
                  onClick={() => setNormaDetalle(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>
            </div>

            {/* Contenido desplazable */}
            <div className="p-5 overflow-y-auto space-y-5">
              {/* Resumen y artículos clave */}
              {(normaDetalle.resumenClave || normaDetalle.articulosImprescindibles) && (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700/80 p-3.5 space-y-2">
                  {normaDetalle.resumenClave && (
                    <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                      {normaDetalle.resumenClave}
                    </p>
                  )}
                  {normaDetalle.articulosImprescindibles && (
                    <div className="text-xs text-indigo-700 dark:text-indigo-300 font-medium">
                      <span className="font-bold">Artículos imprescindibles: </span>
                      <span className="font-mono text-[11px]">{normaDetalle.articulosImprescindibles}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Estructura Oficial BOE (si existe en estructuraLeyesBOE.ts) */}
              {estructuraNormaDetalle && estructuraNormaDetalle.aspectos.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <i className="fa-solid fa-sitemap text-indigo-500"></i>
                    <span>Estructura Oficial de Títulos y Capítulos ({estructuraNormaDetalle.aspectos.length})</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {estructuraNormaDetalle.aspectos.map((asp) => (
                      <div
                        key={asp.id}
                        className="rounded-xl bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 p-2.5 space-y-1"
                      >
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                          {asp.etiquetaCorta}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                          {asp.descripcionCompleta}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Notas personales de estudio sobre esta norma */}
              <div className="space-y-1.5">
                <label className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <i className="fa-regular fa-note-sticky text-amber-500"></i>
                  <span>Mis Apuntes / Trampas de Tribunal sobre esta Norma</span>
                </label>
                <textarea
                  value={notasNormas[normaDetalle.id]?.notas || ''}
                  onChange={(e) =>
                    onActualizarNotaNorma(normaDetalle.id, {
                      ...notasNormas[normaDetalle.id],
                      notas: e.target.value,
                    })
                  }
                  rows={2}
                  placeholder="Anota reformas recientes, plazos críticos o artículos que sueles fallar de esta norma..."
                  className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* Tests del Banco vinculados a esta norma */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <i className="fa-solid fa-layer-group text-sky-500"></i>
                    <span>
                      Tests del Banco Vinculados ({(examenesPorNormaId.get(normaDetalle.id) || []).length})
                    </span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      setTargetVinculacion({ tipo: 'norma', norma: normaDetalle });
                      setBusquedaVinculacion('');
                      setFiltroTipoVinculacion('todos');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-100 cursor-pointer"
                  >
                    + Vincular / Desvincular tests
                  </button>
                </div>

                {(examenesPorNormaId.get(normaDetalle.id) || []).length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                    Todavía no tienes ningún test vinculado a esta norma. Pulsa el botón superior para vincular tests importados.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {(examenesPorNormaId.get(normaDetalle.id) || []).map((ex) => {
                      const perf = rendimientoPorExamenBase.get(ex.id);
                      return (
                        <div
                          key={ex.id}
                          className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {ex.titulo}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2 tabular-nums">
                              <span>{ex.preguntas.length} preguntas</span>
                              <span>· {ex.tipo === 'supuesto' ? 'Supuesto' : 'Test'}</span>
                              <span>· {ex.ambito}</span>
                              {perf && (
                                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                  · Mejor: {perf.mejorPT.toFixed(1)} PT ({perf.intentos} int.)
                                </span>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setNormaDetalle(null);
                              onLanzarExamen(ex);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <i className="fa-solid fa-play text-[9px]"></i>
                            <span>Realizar</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 3: VINCULAR TESTS IMPORTADOS A UNA NORMA O TEMA                  */}
      {/* ===================================================================== */}
      {targetVinculacion && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setTargetVinculacion(null)}
        >
          <div
            className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700 flex items-start justify-between gap-3">
              <div>
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  {targetVinculacion.tipo === 'norma'
                    ? 'Vincular tests a Legislación'
                    : `Vincular tests a Temario C1 ${targetVinculacion.tema?.oposicion}`}
                </span>
                <h3 className="text-sm font-black text-slate-900 dark:text-white mt-0.5">
                  {targetVinculacion.tipo === 'norma'
                    ? targetVinculacion.norma?.sigla
                    : `Tema ${targetVinculacion.tema?.numeroTema}: ${targetVinculacion.tema?.titulo}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTargetVinculacion(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <div className="p-4 border-b border-slate-100 dark:border-slate-700/80 flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
                <input
                  type="text"
                  value={busquedaVinculacion}
                  onChange={(e) => setBusquedaVinculacion(e.target.value)}
                  placeholder="Buscar entre tus tests y supuestos importados..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                {(
                  [
                    { id: 'todos', label: 'Todos' },
                    { id: 'vinculados', label: 'Vinculados' },
                    { id: 'unitario', label: 'Tests' },
                    { id: 'supuesto', label: 'Supuestos' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFiltroTipoVinculacion(opt.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      filtroTipoVinculacion === opt.id
                        ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-2xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 overflow-y-auto space-y-2 flex-1">
              {bancoExamenes.length === 0 ? (
                <div className="text-center py-8 space-y-2">
                  <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    Tu Banco de Exámenes está vacío
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setTargetVinculacion(null);
                      onIrABancoExamenes();
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Ir a importar tests
                  </button>
                </div>
              ) : examenesModalVinculacion.length === 0 ? (
                <p className="text-center py-6 text-xs text-slate-500 dark:text-slate-400">
                  No se encontraron tests con ese filtro.
                </p>
              ) : (
                examenesModalVinculacion.map((ex) => {
                  const marcado =
                    targetVinculacion.tipo === 'norma' && targetVinculacion.norma
                      ? examenCoincideConNorma(ex, targetVinculacion.norma)
                      : targetVinculacion.tema
                      ? (ex.temasVinculados || []).includes(targetVinculacion.tema.id)
                      : false;

                  const coincidenciaAutoTema =
                    targetVinculacion.tipo === 'tema' &&
                    targetVinculacion.tema &&
                    !marcado &&
                    examenCoincideConTema(ex, targetVinculacion.tema, catalogoNormasCompleto).vinculado;

                  return (
                    <label
                      key={ex.id}
                      className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors cursor-pointer ${
                        marcado
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700'
                          : 'bg-slate-50/60 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700 hover:bg-slate-100/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={marcado}
                          onChange={() => toggleVincularExamenATarget(ex, targetVinculacion)}
                          className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {ex.titulo}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 tabular-nums">
                            <span>{ex.preguntas.length} Q</span>
                            <span>· {ex.tipo === 'supuesto' ? 'Supuesto' : 'Test'}</span>
                            <span>· {ex.ambito}</span>
                            {coincidenciaAutoTema && (
                              <span className="text-sky-600 dark:text-sky-400 font-semibold">
                                · Detectado por normativa (marca para fijar vínculo directo)
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.preventDefault();
                          ev.stopPropagation();
                          setTargetVinculacion(null);
                          onLanzarExamen(ex);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-indigo-600 dark:text-indigo-400 text-[11px] font-bold hover:bg-indigo-50 shrink-0 cursor-pointer"
                      >
                        Abrir
                      </button>
                    </label>
                  );
                })
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between bg-slate-50/80 dark:bg-slate-900/60">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Los vínculos se guardan automáticamente en tu base local y en las copias de seguridad.
              </span>
              <button
                type="button"
                onClick={() => setTargetVinculacion(null)}
                className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
