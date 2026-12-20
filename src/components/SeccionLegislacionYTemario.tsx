import React, { useMemo, useState } from 'react';
import {
  BloqueCatalogoId,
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
import {
  BLOQUES_CATALOGO_POR_ID,
  BLOQUES_OFICIALES_CATALOGO,
  mapearBloqueLegislacionACatalogo,
  mapearBloqueTemarioAId,
  resolverCodigoCatalogoDeNorma,
} from '../constants/catalogoMaestroC1';
import { sincronizarCamposLegacyDesdeCatalogacion } from '../utils/catalogoMigrator';
import { obtenerEstructuraParaLey } from '../constants/estructuraLeyesBOE';
import { obtenerUrlBOEParaNorma } from '../utils/boeUrlHelper';

interface SeccionLegislacionYTemarioProps {
  bancoExamenes: ExamenCompleto[];
  historial: ExamenCompleto[];
  legislacionPersonalizada: NormaLegislacionItem[];
  temasPersonalizados?: TemaTemarioOficialItem[];
  progresoTemario: Record<string, ProgresoTemaUsuario>;
  notasNormas: Record<string, NotasNormaUsuario>;
  onGuardarNormaPersonalizada: (norma: NormaLegislacionItem) => void;
  onEliminarNormaPersonalizada: (normaId: string) => void;
  onGuardarTemaPersonalizado?: (tema: TemaTemarioOficialItem) => void;
  onEliminarTemaPersonalizado?: (temaId: string) => void;
  onActualizarProgresoTema: (temaId: string, cambios: Partial<ProgresoTemaUsuario>) => void;
  onActualizarNotasNorma: (normaId: string, cambios: Partial<NotasNormaUsuario>) => void;
  onCambiarLeyesExamen: (examenId: string, nuevasLeyes: string[]) => void;
  onCambiarTemasExamen: (examenId: string, nuevosTemas: string[]) => void;
  onActualizarCatalogacionExamen?: (examenActualizado: ExamenCompleto) => void;
  onIniciarExamen: (examen: ExamenCompleto) => void;
  onIrABancoExamenes?: () => void;
}

type SubTabActiva = 'legislacion' | 'temario';
type VistaLegislacion = 'tarjetas' | 'tabla';
type FiltroEstadoTemario = 'todos' | EstadoEstudioTema | 'favoritos';

interface ArticuloReferenciaBOE {
  numero: string;
  etiqueta: string;
  url: string;
  fuente: 'clave' | 'estructura' | 'test';
}

interface GrupoBOEArticuloNorma {
  norma: NormaLegislacionItem;
  articulos: ArticuloReferenciaBOE[];
  aspectos: { etiqueta: string; descripcion: string; articulos: string[] }[];
}

const ESTADO_CONFIG: Record<
  EstadoEstudioTema,
  {
    label: string;
    siguiente: EstadoEstudioTema;
    icon: string;
    badgeCls: string;
    numCls: string;
  }
> = {
  pendiente: {
    label: 'Pendiente',
    siguiente: 'en_estudio',
    icon: 'fa-regular fa-circle',
    badgeCls:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    numCls:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
  en_estudio: {
    label: 'En estudio',
    siguiente: 'dominado',
    icon: 'fa-solid fa-book-open-reader',
    badgeCls:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70',
    numCls:
      'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-900/50 dark:text-amber-200 dark:border-amber-700',
  },
  dominado: {
    label: 'Dominado',
    siguiente: 'pendiente',
    icon: 'fa-solid fa-circle-check',
    badgeCls:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70',
    numCls:
      'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-900/50 dark:text-emerald-200 dark:border-emerald-700',
  },
};

function normalizarBusqueda(texto: string): string {
  return (texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function extraerNumerosArticulosDeTexto(texto?: string, maxItems = 14): string[] {
  if (!texto) return [];
  const encontrados: string[] = [];
  const vistos = new Set<string>();

  // Captura rangos "1-9" o "14-55" -> toma el artículo inicial del rango y números sueltos
  const tokens = texto.split(/[,;·/]+/);
  for (const tok of tokens) {
    const limpio = tok.replace(/arts?\.?|art[íi]culos?/gi, '').trim();
    const matchRango = limpio.match(/^(\d+)\s*[-–a]\s*(\d+)/i);
    if (matchRango) {
      const inicio = matchRango[1];
      if (!vistos.has(inicio)) {
        vistos.add(inicio);
        encontrados.push(inicio);
      }
      if (encontrados.length >= maxItems) break;
      continue;
    }
    const matchesNums = limpio.match(/\b(\d{1,3})\b/g);
    if (matchesNums) {
      for (const n of matchesNums) {
        if (!vistos.has(n)) {
          vistos.add(n);
          encontrados.push(n);
        }
        if (encontrados.length >= maxItems) break;
      }
    }
    if (encontrados.length >= maxItems) break;
  }
  return encontrados;
}

function getBadgeAmbito(ambito: ConvocatoriaAmbito): { label: string; cls: string } {
  if (ambito === 'AGE') {
    return {
      label: 'C1 AGE',
      cls: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/70',
    };
  }
  if (ambito === 'CAM') {
    return {
      label: 'C1 CAM',
      cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/70',
    };
  }
  return {
    label: 'AGE + CAM',
    cls: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800/70',
  };
}

export const SeccionLegislacionYTemario: React.FC<SeccionLegislacionYTemarioProps> = ({
  bancoExamenes,
  historial,
  legislacionPersonalizada,
  temasPersonalizados = [],
  progresoTemario,
  notasNormas,
  onGuardarNormaPersonalizada,
  onEliminarNormaPersonalizada,
  onGuardarTemaPersonalizado,
  onEliminarTemaPersonalizado,
  onActualizarProgresoTema,
  onActualizarNotasNorma,
  onCambiarLeyesExamen,
  onCambiarTemasExamen,
  onActualizarCatalogacionExamen,
  onIniciarExamen,
  onIrABancoExamenes,
}) => {
  // Navegación principal de la sección
  const [subTab, setSubTab] = useState<SubTabActiva>('legislacion');
  const [mostrarSidebarBOE, setMostrarSidebarBOE] = useState<boolean>(true);

  // Filtros Pestaña 1: Legislación
  const [busquedaLey, setBusquedaLey] = useState<string>('');
  const [filtroAmbitoLey, setFiltroAmbitoLey] = useState<'TODOS' | ConvocatoriaAmbito>('TODOS');
  const [filtroBloqueLey, setFiltroBloqueLey] = useState<string>('TODOS');
  const [filtroTipoLey, setFiltroTipoLey] = useState<string>('TODOS');
  const [soloFavoritasLey, setSoloFavoritasLey] = useState<boolean>(false);
  const [soloConTestsLey, setSoloConTestsLey] = useState<boolean>(false);
  const [soloPersonalizadasLey, setSoloPersonalizadasLey] = useState<boolean>(false);
  const [vistaLegislacion, setVistaLegislacion] = useState<VistaLegislacion>('tarjetas');

  // Filtros Pestaña 2: Temarios C1 AGE / C1 CAM
  const [oposicionTemario, setOposicionTemario] = useState<'AGE' | 'CAM'>('AGE');
  const [busquedaTema, setBusquedaTema] = useState<string>('');
  const [filtroEstadoTema, setFiltroEstadoTema] = useState<FiltroEstadoTemario>('todos');
  const [bloquesColapsados, setBloquesColapsados] = useState<Record<string, boolean>>({});
  const [temaExpandidoId, setTemaExpandidoId] = useState<string | null>(null);

  // Foco para la barra lateral Referencia Rápida BOE
  const [normaFocoId, setNormaFocoId] = useState<string>('ce-1978');
  const [temaFocoId, setTemaFocoId] = useState<string>('age_b1_t1');
  const [articuloSaltoRapido, setArticuloSaltoRapido] = useState<Record<string, string>>({});

  // Modales
  const [modalNormaAbierto, setModalNormaAbierto] = useState<boolean>(false);
  const [normaEditando, setNormaEditando] = useState<NormaLegislacionItem | null>(null);
  const [modalTemaAbierto, setModalTemaAbierto] = useState<boolean>(false);
  const [temaEditando, setTemaEditando] = useState<TemaTemarioOficialItem | null>(null);
  const [normaDetalleId, setNormaDetalleId] = useState<string | null>(null);
  const [modalVinculador, setModalVinculador] = useState<
    | { modo: 'norma'; norma: NormaLegislacionItem }
    | { modo: 'tema'; tema: TemaTemarioOficialItem }
    | null
  >(null);
  const [busquedaModalVincular, setBusquedaModalVincular] = useState<string>('');
  const [filtroModalVincular, setFiltroModalVincular] = useState<'todos' | 'vinculados' | 'no_vinculados'>('todos');
  const [confirmarEliminarNormaId, setConfirmarEliminarNormaId] = useState<string | null>(null);
  const [confirmarEliminarTemaId, setConfirmarEliminarTemaId] = useState<string | null>(null);

  // Formulario Añadir/Editar Legislación
  const [formSigla, setFormSigla] = useState('');
  const [formTitulo, setFormTitulo] = useState('');
  const [formTipo, setFormTipo] = useState<TipoNormaLegislacion>('Ley');
  const [formAmbito, setFormAmbito] = useState<ConvocatoriaAmbito>('AMBOS');
  const [formBloque, setFormBloque] = useState<string>(BLOQUES_TEMATICOS_LEGISLACION[2]);
  const [formBloqueCatalogo, setFormBloqueCatalogo] = useState<BloqueCatalogoId>('B3');
  const [formCodigoOUrlBOE, setFormCodigoOUrlBOE] = useState('');
  const [formFechaNorma, setFormFechaNorma] = useState('');
  const [formArticulos, setFormArticulos] = useState('');
  const [formResumen, setFormResumen] = useState('');
  const [formPalabrasClave, setFormPalabrasClave] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Formulario Añadir/Editar Tema del Temario
  const [formTemaOposicion, setFormTemaOposicion] = useState<'AGE' | 'CAM'>('AGE');
  const [formTemaBloqueCatalogo, setFormTemaBloqueCatalogo] = useState<BloqueCatalogoId>('B3');
  const [formTemaBloqueId, setFormTemaBloqueId] = useState<string>('age_b3');
  const [formTemaBloqueNumero, setFormTemaBloqueNumero] = useState<string>('Bloque III');
  const [formTemaBloqueNombre, setFormTemaBloqueNombre] = useState<string>('Derecho Administrativo General');
  const [formTemaNumero, setFormTemaNumero] = useState<number>(1);
  const [formTemaTitulo, setFormTemaTitulo] = useState<string>('');
  const [formTemaDescripcion, setFormTemaDescripcion] = useState<string>('');
  const [formTemaLeyesIds, setFormTemaLeyesIds] = useState<string[]>([]);
  const [formTemaPalabrasClave, setFormTemaPalabrasClave] = useState<string>('');
  const [formTemaError, setFormTemaError] = useState<string | null>(null);

  const idsNormasOficiales = useMemo(
    () => new Set(LEGISLACION_OFICIAL_C1_CATALOGO.map((n) => n.id)),
    []
  );
  const idsTemasOficiales = useMemo(
    () => new Set(TEMARIOS_OFICIALES_C1.map((t) => t.id)),
    []
  );

  // Catálogo combinado: pre-cargadas + personalizadas/editadas del usuario
  const todasLasNormas = useMemo<NormaLegislacionItem[]>(() => {
    const mapa = new Map<string, NormaLegislacionItem>();
    for (const n of LEGISLACION_OFICIAL_C1_CATALOGO) {
      mapa.set(n.id, n);
    }
    for (const custom of legislacionPersonalizada) {
      mapa.set(custom.id, { ...custom, esPersonalizada: true });
    }
    return Array.from(mapa.values());
  }, [legislacionPersonalizada]);

  // Temario combinado: oficiales + editados/añadidos por el usuario
  const todosLosTemas = useMemo<TemaTemarioOficialItem[]>(() => {
    const mapa = new Map<string, TemaTemarioOficialItem>();
    for (const t of TEMARIOS_OFICIALES_C1) {
      mapa.set(t.id, t);
    }
    for (const custom of temasPersonalizados) {
      if (custom && custom.id) {
        mapa.set(custom.id, { ...custom, esPersonalizado: true });
      }
    }
    return Array.from(mapa.values());
  }, [temasPersonalizados]);

  const mapaNormasPorId = useMemo(() => {
    const m = new Map<string, NormaLegislacionItem>();
    todasLasNormas.forEach((n) => m.set(n.id, n));
    return m;
  }, [todasLasNormas]);

  // Mapa de exámenes vinculados por Norma
  const examenesPorNorma = useMemo(() => {
    const mapa = new Map<string, ExamenCompleto[]>();
    for (const norma of todasLasNormas) {
      const vinculados = bancoExamenes.filter((ex) => examenCoincideConNorma(ex, norma));
      mapa.set(norma.id, vinculados);
    }
    return mapa;
  }, [todasLasNormas, bancoExamenes]);

  // Mapa de rendimiento medio histórico (PT) por Norma (cruzando historial)
  const rendimientoPorNorma = useMemo(() => {
    const mapa = new Map<string, { intentos: number; mediaPT: number; mejorPT: number }>();
    for (const norma of todasLasNormas) {
      const intentosNorma = historial.filter(
        (ex) => ex.resultado && examenCoincideConNorma(ex, norma)
      );
      if (intentosNorma.length > 0) {
        const pts = intentosNorma.map((ex) => ex.resultado!.puntuacionTransformada);
        const mediaPT = pts.reduce((a, b) => a + b, 0) / pts.length;
        const mejorPT = Math.max(...pts);
        mapa.set(norma.id, { intentos: intentosNorma.length, mediaPT, mejorPT });
      }
    }
    return mapa;
  }, [todasLasNormas, historial]);

  // Mapa de exámenes vinculados por Tema (distinguiendo explícitos vs automáticos)
  const examenesPorTema = useMemo(() => {
    const mapa = new Map<string, { examen: ExamenCompleto; esExplicito: boolean }[]>();
    for (const tema of todosLosTemas) {
      const lista: { examen: ExamenCompleto; esExplicito: boolean }[] = [];
      for (const ex of bancoExamenes) {
        const res = examenCoincideConTema(ex, tema, todasLasNormas);
        if (res.vinculado) {
          lista.push({ examen: ex, esExplicito: res.esExplicito });
        }
      }
      mapa.set(tema.id, lista);
    }
    return mapa;
  }, [bancoExamenes, todasLasNormas, todosLosTemas]);

  // KPIs globales de la cabecera
  const kpis = useMemo(() => {
    const normasConTests = todasLasNormas.filter(
      (n) => (examenesPorNorma.get(n.id)?.length || 0) > 0
    ).length;

    const temasAGE = todosLosTemas.filter((t) => t.oposicion === 'AGE');
    const temasCAM = todosLosTemas.filter((t) => t.oposicion === 'CAM');

    const contarEstados = (lista: TemaTemarioOficialItem[]) => {
      let dominados = 0;
      let enEstudio = 0;
      for (const t of lista) {
        const est = progresoTemario[t.id]?.estado || 'pendiente';
        if (est === 'dominado') dominados++;
        else if (est === 'en_estudio') enEstudio++;
      }
      return {
        total: lista.length,
        dominados,
        enEstudio,
        pendientes: lista.length - dominados - enEstudio,
        pctDominado: lista.length > 0 ? Math.round((dominados / lista.length) * 100) : 0,
        pctAvance:
          lista.length > 0
            ? Math.round(((dominados + enEstudio * 0.5) / lista.length) * 100)
            : 0,
      };
    };

    const ageStats = contarEstados(temasAGE);
    const camStats = contarEstados(temasCAM);

    const examenesVinculadosSet = new Set<string>();
    examenesPorNorma.forEach((arr) => arr.forEach((e) => examenesVinculadosSet.add(e.id)));
    examenesPorTema.forEach((arr) => arr.forEach((e) => examenesVinculadosSet.add(e.examen.id)));

    return {
      totalNormas: todasLasNormas.length,
      totalPersonalizadas: legislacionPersonalizada.length,
      normasConTests,
      coberturaNormasPct:
        todasLasNormas.length > 0 ? Math.round((normasConTests / todasLasNormas.length) * 100) : 0,
      ageStats,
      camStats,
      totalTestsVinculados: examenesVinculadosSet.size,
      totalBanco: bancoExamenes.length,
    };
  }, [
    todasLasNormas,
    legislacionPersonalizada.length,
    examenesPorNorma,
    examenesPorTema,
    progresoTemario,
    bancoExamenes.length,
  ]);

  // Filtrado de Legislación
  const normasFiltradas = useMemo(() => {
    const q = normalizarBusqueda(busquedaLey);
    return todasLasNormas.filter((n) => {
      if (filtroAmbitoLey !== 'TODOS') {
        if (filtroAmbitoLey === 'AMBOS') {
          if (n.ambito !== 'AMBOS') return false;
        } else {
          if (n.ambito !== filtroAmbitoLey && n.ambito !== 'AMBOS') return false;
        }
      }
      if (filtroBloqueLey !== 'TODOS' && n.bloqueTematico !== filtroBloqueLey) return false;
      if (filtroTipoLey !== 'TODOS' && n.tipoNorma !== filtroTipoLey) return false;
      if (soloFavoritasLey && !notasNormas[n.id]?.favorito) return false;
      if (soloConTestsLey && (examenesPorNorma.get(n.id)?.length || 0) === 0) return false;
      if (soloPersonalizadasLey && !n.esPersonalizada) return false;

      if (q) {
        const nota = notasNormas[n.id]?.notas || '';
        const haystack = normalizarBusqueda(
          `${n.sigla} ${n.titulo} ${n.codigoBOE || ''} ${n.bloqueTematico} ${n.tipoNorma} ${
            n.resumenClave || ''
          } ${n.articulosImprescindibles || ''} ${(n.palabrasClaveMatch || []).join(' ')} ${nota}`
        );
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    todasLasNormas,
    filtroAmbitoLey,
    filtroBloqueLey,
    filtroTipoLey,
    soloFavoritasLey,
    soloConTestsLey,
    soloPersonalizadasLey,
    busquedaLey,
    notasNormas,
    examenesPorNorma,
  ]);

  // Agrupación de Temarios por Bloque según oposición seleccionada
  const bloquesTemarioFiltrados = useMemo(() => {
    const q = normalizarBusqueda(busquedaTema);
    const temasOpo = todosLosTemas.filter((t) => t.oposicion === oposicionTemario);
    const grupos = new Map<
      string,
      {
        bloqueId: string;
        bloqueNumero: string;
        bloqueNombre: string;
        temasTotalesBloque: number;
        dominadosBloque: number;
        enEstudioBloque: number;
        testsBloqueCount: number;
        temasVisibles: TemaTemarioOficialItem[];
      }
    >();

    for (const tema of temasOpo) {
      if (!grupos.has(tema.bloqueId)) {
        grupos.set(tema.bloqueId, {
          bloqueId: tema.bloqueId,
          bloqueNumero: tema.bloqueNumero,
          bloqueNombre: tema.bloqueNombre,
          temasTotalesBloque: 0,
          dominadosBloque: 0,
          enEstudioBloque: 0,
          testsBloqueCount: 0,
          temasVisibles: [],
        });
      }
      const g = grupos.get(tema.bloqueId)!;
      g.temasTotalesBloque++;
      const prog = progresoTemario[tema.id];
      const est: EstadoEstudioTema = prog?.estado || 'pendiente';
      if (est === 'dominado') g.dominadosBloque++;
      else if (est === 'en_estudio') g.enEstudioBloque++;
      g.testsBloqueCount += examenesPorTema.get(tema.id)?.length || 0;

      // Comprobar filtros de visibilidad
      let pasaFiltro = true;
      if (filtroEstadoTema === 'favoritos') {
        if (!prog?.favorito) pasaFiltro = false;
      } else if (filtroEstadoTema !== 'todos') {
        if (est !== filtroEstadoTema) pasaFiltro = false;
      }

      if (pasaFiltro && q) {
        const leyesTexto = tema.leyesIds
          .map((id) => {
            const norm = mapaNormasPorId.get(id);
            return norm ? `${norm.sigla} ${norm.titulo}` : '';
          })
          .join(' ');
        const haystack = normalizarBusqueda(
          `tema ${tema.numeroTema} ${tema.titulo} ${tema.descripcionBreve || ''} ${
            tema.bloqueNumero
          } ${tema.bloqueNombre} ${leyesTexto} ${prog?.notas || ''}`
        );
        if (!haystack.includes(q)) pasaFiltro = false;
      }

      if (pasaFiltro) {
        g.temasVisibles.push(tema);
      }
    }

    return Array.from(grupos.values()).filter((g) => g.temasVisibles.length > 0);
  }, [
    todosLosTemas,
    oposicionTemario,
    busquedaTema,
    filtroEstadoTema,
    progresoTemario,
    examenesPorTema,
    mapaNormasPorId,
  ]);

  // Datos para la Barra Lateral de Referencia Rápida BOE
  const contextoSidebarBOE = useMemo(() => {
    const construirGrupoNorma = (
      norma: NormaLegislacionItem,
      examenesRelacionados: ExamenCompleto[]
    ): GrupoBOEArticuloNorma => {
      const articulos: ArticuloReferenciaBOE[] = [];
      const vistos = new Set<string>();

      const anadirArticulo = (num: string, fuente: 'clave' | 'estructura' | 'test') => {
        const limpio = num.trim();
        if (!limpio || vistos.has(limpio)) return;
        vistos.add(limpio);
        articulos.push({
          numero: limpio,
          etiqueta: `Art. ${limpio}`,
          url: obtenerUrlBOEParaNorma(norma.sigla, `Art. ${limpio}`, norma.urlBOE),
          fuente,
        });
      };

      // 1. Artículos imprescindibles declarados en la ficha de la norma
      extraerNumerosArticulosDeTexto(norma.articulosImprescindibles, 12).forEach((num) =>
        anadirArticulo(num, 'clave')
      );

      // 2. Artículos extraídos de las preguntas de tests vinculados a esta norma/tema
      for (const ex of examenesRelacionados.slice(0, 6)) {
        for (const p of ex.preguntas) {
          const artTxt = p.justificacionLegal?.articulo || '';
          const normTxt = p.justificacionLegal?.norma || '';
          if (
            artTxt &&
            (normalizarBusqueda(normTxt).includes(normalizarBusqueda(norma.sigla.split(' ')[0])) ||
              (norma.codigoBOE && p.justificacionLegal?.codigoBOE === norma.codigoBOE) ||
              examenesRelacionados.length === 1)
          ) {
            extraerNumerosArticulosDeTexto(artTxt, 2).forEach((num) =>
              anadirArticulo(num, 'test')
            );
          }
          if (articulos.length >= 22) break;
        }
        if (articulos.length >= 22) break;
      }

      // 3. Estructura oficial BOE (Títulos y Capítulos)
      const estructura = obtenerEstructuraParaLey(norma.codigoBOE, `${norma.sigla} ${norma.titulo}`);
      const aspectos = (estructura?.aspectos || []).map((asp) => {
        const nums = extraerNumerosArticulosDeTexto(asp.articulosClave, 5);
        nums.slice(0, 2).forEach((n) => anadirArticulo(n, 'estructura'));
        return {
          etiqueta: asp.etiquetaCorta,
          descripcion: asp.descripcionCompleta,
          articulos: nums,
        };
      });

      return {
        norma,
        articulos: articulos.slice(0, 24),
        aspectos,
      };
    };

    if (subTab === 'temario') {
      const tema =
        todosLosTemas.find((t) => t.id === temaFocoId && t.oposicion === oposicionTemario) ||
        bloquesTemarioFiltrados[0]?.temasVisibles[0] ||
        todosLosTemas.find((t) => t.oposicion === oposicionTemario);

      if (!tema) return null;

      const examenesTema = (examenesPorTema.get(tema.id) || []).map((item) => item.examen);
      const gruposNormas: GrupoBOEArticuloNorma[] = tema.leyesIds
        .map((id) => mapaNormasPorId.get(id))
        .filter((n): n is NormaLegislacionItem => Boolean(n))
        .map((norma) => construirGrupoNorma(norma, examenesTema));

      return {
        modo: 'tema' as const,
        titulo: `Tema ${tema.numeroTema} · ${tema.oposicion}`,
        subtitulo: tema.titulo,
        bloque: `${tema.bloqueNumero} — ${tema.bloqueNombre}`,
        gruposNormas,
        totalTests: examenesTema.length,
      };
    }

    const norma =
      mapaNormasPorId.get(normaFocoId) || normasFiltradas[0] || todasLasNormas[0];
    if (!norma) return null;

    const examenesNorma = examenesPorNorma.get(norma.id) || [];
    return {
      modo: 'norma' as const,
      titulo: norma.sigla,
      subtitulo: norma.titulo,
      bloque: norma.bloqueTematico,
      gruposNormas: [construirGrupoNorma(norma, examenesNorma)],
      totalTests: examenesNorma.length,
    };
  }, [
    subTab,
    todosLosTemas,
    temaFocoId,
    oposicionTemario,
    bloquesTemarioFiltrados,
    examenesPorTema,
    mapaNormasPorId,
    normaFocoId,
    normasFiltradas,
    todasLasNormas,
    examenesPorNorma,
  ]);

  // Handlers de formulario Añadir / Editar Norma
  const abrirModalNuevaNorma = () => {
    setNormaEditando(null);
    setFormSigla('');
    setFormTitulo('');
    setFormTipo('Ley');
    setFormAmbito('AMBOS');
    setFormBloque(BLOQUES_TEMATICOS_LEGISLACION[2]);
    setFormBloqueCatalogo('B3');
    setFormCodigoOUrlBOE('');
    setFormFechaNorma('');
    setFormArticulos('');
    setFormResumen('');
    setFormPalabrasClave('');
    setFormError(null);
    setModalNormaAbierto(true);
  };

  const abrirModalEditarNorma = (norma: NormaLegislacionItem) => {
    setNormaEditando(norma);
    setFormSigla(norma.sigla);
    setFormTitulo(norma.titulo);
    setFormTipo(norma.tipoNorma);
    setFormAmbito(norma.ambito);
    setFormBloque(norma.bloqueTematico);
    setFormBloqueCatalogo(
      mapearBloqueLegislacionACatalogo(norma.bloqueTematico, norma.ambito, norma.bloqueCatalogo)
    );
    setFormCodigoOUrlBOE(norma.codigoBOE || norma.urlBOE || '');
    setFormFechaNorma(norma.fechaNorma || '');
    setFormArticulos(norma.articulosImprescindibles || '');
    setFormResumen(norma.resumenClave || '');
    setFormPalabrasClave((norma.palabrasClaveMatch || []).join(', '));
    setFormError(null);
    setModalNormaAbierto(true);
  };

  // Bloques disponibles por oposición para el formulario de temas
  const bloquesTemarioDisponibles = useMemo(() => {
    const mapa = new Map<
      string,
      { bloqueId: string; bloqueNumero: string; bloqueNombre: string; bloqueCatalogo: BloqueCatalogoId }
    >();
    todosLosTemas
      .filter((t) => t.oposicion === formTemaOposicion)
      .forEach((t) => {
        if (!mapa.has(t.bloqueId)) {
          mapa.set(t.bloqueId, {
            bloqueId: t.bloqueId,
            bloqueNumero: t.bloqueNumero,
            bloqueNombre: t.bloqueNombre,
            bloqueCatalogo: mapearBloqueTemarioAId(t.oposicion, t.bloqueId, t.bloqueCatalogo),
          });
        }
      });
    return Array.from(mapa.values());
  }, [todosLosTemas, formTemaOposicion]);

  const abrirModalNuevoTema = () => {
    const opo = oposicionTemario;
    const temasOpo = todosLosTemas.filter((t) => t.oposicion === opo);
    const primerBloque = temasOpo[0];
    const maxNum = temasOpo.reduce((max, t) => Math.max(max, t.numeroTema || 0), 0);

    setTemaEditando(null);
    setFormTemaOposicion(opo);
    setFormTemaBloqueId(primerBloque?.bloqueId || (opo === 'CAM' ? 'cam_b1' : 'age_b3'));
    setFormTemaBloqueNumero(primerBloque?.bloqueNumero || 'Bloque I');
    setFormTemaBloqueNombre(primerBloque?.bloqueNombre || 'General');
    setFormTemaBloqueCatalogo(
      primerBloque
        ? mapearBloqueTemarioAId(opo, primerBloque.bloqueId, primerBloque.bloqueCatalogo)
        : opo === 'CAM'
        ? 'CAM'
        : 'B3'
    );
    setFormTemaNumero(maxNum + 1);
    setFormTemaTitulo('');
    setFormTemaDescripcion('');
    setFormTemaLeyesIds([]);
    setFormTemaPalabrasClave('');
    setFormTemaError(null);
    setModalTemaAbierto(true);
  };

  const abrirModalEditarTema = (tema: TemaTemarioOficialItem) => {
    setTemaEditando(tema);
    setFormTemaOposicion(tema.oposicion);
    setFormTemaBloqueId(tema.bloqueId);
    setFormTemaBloqueNumero(tema.bloqueNumero);
    setFormTemaBloqueNombre(tema.bloqueNombre);
    setFormTemaBloqueCatalogo(
      mapearBloqueTemarioAId(tema.oposicion, tema.bloqueId, tema.bloqueCatalogo)
    );
    setFormTemaNumero(tema.numeroTema);
    setFormTemaTitulo(tema.titulo);
    setFormTemaDescripcion(tema.descripcionBreve || '');
    setFormTemaLeyesIds(tema.leyesIds || []);
    setFormTemaPalabrasClave((tema.palabrasClaveMatch || []).join(', '));
    setFormTemaError(null);
    setModalTemaAbierto(true);
  };

  const handleSubmitTema = (e: React.FormEvent) => {
    e.preventDefault();
    const tituloLimpio = formTemaTitulo.trim();
    if (!tituloLimpio) {
      setFormTemaError('Indica el título del tema.');
      return;
    }
    const palabras = formTemaPalabrasClave
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const nuevoTema: TemaTemarioOficialItem = {
      id:
        temaEditando?.id ||
        `${formTemaOposicion.toLowerCase()}_${formTemaBloqueCatalogo.toLowerCase()}_t${formTemaNumero}_${Date.now().toString(36).slice(-4)}`,
      oposicion: formTemaOposicion,
      bloqueId: formTemaBloqueId,
      bloqueNumero: formTemaBloqueNumero.trim() || `Bloque ${formTemaBloqueCatalogo}`,
      bloqueNombre:
        formTemaBloqueNombre.trim() ||
        BLOQUES_CATALOGO_POR_ID[formTemaBloqueCatalogo]?.nombre ||
        'Temario C1',
      bloqueCatalogo: formTemaBloqueCatalogo,
      numeroTema: Math.max(1, Number(formTemaNumero) || 1),
      titulo: tituloLimpio,
      descripcionBreve: formTemaDescripcion.trim() || undefined,
      leyesIds: formTemaLeyesIds,
      palabrasClaveMatch: palabras.length > 0 ? palabras : [tituloLimpio.toLowerCase()],
      esPersonalizado: true,
    };

    onGuardarTemaPersonalizado?.(nuevoTema);
    setTemaFocoId(nuevoTema.id);
    setModalTemaAbierto(false);
    setTemaEditando(null);
  };

  const urlPreviewBOE = useMemo(() => {
    return construirUrlBOEDesdeCodigo(formCodigoOUrlBOE, formTitulo || formSigla);
  }, [formCodigoOUrlBOE, formTitulo, formSigla]);

  const handleSubmitNorma = (e: React.FormEvent) => {
    e.preventDefault();
    const siglaLimpia = formSigla.trim();
    const tituloLimpio = formTitulo.trim();
    if (!siglaLimpia || !tituloLimpio) {
      setFormError('Indica al menos la sigla o abreviatura y el título oficial de la norma.');
      return;
    }

    const matchCodigo = formCodigoOUrlBOE.trim().match(/BOE-[A-Z]-\d{4}-\d+/i);
    const codigoBOE = matchCodigo ? matchCodigo[0].toUpperCase() : undefined;
    const urlBOE = construirUrlBOEDesdeCodigo(formCodigoOUrlBOE, tituloLimpio);
    const palabras = formPalabrasClave
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const borradorNorma: NormaLegislacionItem = {
      id: normaEditando ? normaEditando.id : `custom-norma-${Date.now()}`,
      sigla: siglaLimpia,
      titulo: tituloLimpio,
      tipoNorma: formTipo,
      ambito: formAmbito,
      bloqueTematico: formBloque,
      bloqueCatalogo: formBloqueCatalogo,
      codigoCatalogo: normaEditando?.codigoCatalogo,
      codigoBOE,
      urlBOE,
      fechaNorma: formFechaNorma.trim() || undefined,
      articulosImprescindibles: formArticulos.trim() || undefined,
      resumenClave: formResumen.trim() || undefined,
      palabrasClaveMatch:
        palabras.length > 0 ? palabras : [siglaLimpia.toLowerCase()],
      esPersonalizada: true,
      fechaCreacion: normaEditando?.fechaCreacion || new Date().toISOString(),
    };

    const nuevaNorma: NormaLegislacionItem = {
      ...borradorNorma,
      codigoCatalogo: resolverCodigoCatalogoDeNorma(borradorNorma),
    };

    onGuardarNormaPersonalizada(nuevaNorma);
    setNormaFocoId(nuevaNorma.id);
    setModalNormaAbierto(false);
    setNormaEditando(null);
  };

  // Toggle vínculo de un examen con una norma (actualiza catalogación Bloque/Tema/Ley + legacy BOE)
  const handleToggleVinculoNorma = (examen: ExamenCompleto, norma: NormaLegislacionItem) => {
    const codigoNorma = resolverCodigoCatalogoDeNorma(norma);
    const bloqueNorma = mapearBloqueLegislacionACatalogo(
      norma.bloqueTematico,
      norma.ambito,
      norma.bloqueCatalogo
    );
    const actuales = examen.leyesBOEAplicadas || [];
    const leyesCanonActuales = examen.leyesCanonicas || (examen.leyPrincipal ? [examen.leyPrincipal] : []);

    const yaPresenteEnCatalogo =
      examen.leyPrincipal === codigoNorma || leyesCanonActuales.includes(codigoNorma);
    const yaPresenteEnBOE = actuales.some(
      (l) =>
        normalizarBusqueda(l) === normalizarBusqueda(norma.sigla) ||
        normalizarBusqueda(l) === normalizarBusqueda(norma.titulo) ||
        (norma.codigoBOE && l.toUpperCase().includes(norma.codigoBOE.toUpperCase()))
    );
    const yaPresente = yaPresenteEnCatalogo || yaPresenteEnBOE;

    if (onActualizarCatalogacionExamen) {
      if (yaPresente) {
        const nuevasCanon = leyesCanonActuales.filter((c) => c !== codigoNorma);
        const nuevasBOE = actuales.filter(
          (l) =>
            normalizarBusqueda(l) !== normalizarBusqueda(norma.sigla) &&
            normalizarBusqueda(l) !== normalizarBusqueda(norma.titulo) &&
            !(norma.codigoBOE && l.toUpperCase().includes(norma.codigoBOE.toUpperCase()))
        );
        const nuevaLeyPrincipal =
          examen.leyPrincipal === codigoNorma ? nuevasCanon[0] || 'OTRAS' : examen.leyPrincipal;
        const actualizado = sincronizarCamposLegacyDesdeCatalogacion(
          {
            ...examen,
            leyPrincipal: nuevaLeyPrincipal,
            leyesCanonicas: nuevasCanon.length > 0 ? nuevasCanon : undefined,
            leyesBOEAplicadas: nuevasBOE,
          },
          { actualizarEtiquetasBOE: false }
        );
        onActualizarCatalogacionExamen(actualizado);
      } else {
        const nuevasCanon = Array.from(new Set([...leyesCanonActuales, codigoNorma]));
        const nuevasBOE = actuales.includes(norma.sigla) ? actuales : [...actuales, norma.sigla];
        const actualizado = sincronizarCamposLegacyDesdeCatalogacion(
          {
            ...examen,
            bloque: !examen.bloque || examen.leyPrincipal === 'OTRAS' ? bloqueNorma : examen.bloque,
            leyPrincipal:
              !examen.leyPrincipal || examen.leyPrincipal === 'OTRAS'
                ? codigoNorma
                : examen.leyPrincipal,
            leyesCanonicas: nuevasCanon,
            leyesBOEAplicadas: nuevasBOE,
          },
          { actualizarEtiquetasBOE: false }
        );
        onActualizarCatalogacionExamen(actualizado);
      }
      return;
    }

    if (yaPresente) {
      const filtradas = actuales.filter(
        (l) =>
          normalizarBusqueda(l) !== normalizarBusqueda(norma.sigla) &&
          normalizarBusqueda(l) !== normalizarBusqueda(norma.titulo) &&
          !(norma.codigoBOE && l.toUpperCase().includes(norma.codigoBOE.toUpperCase()))
      );
      onCambiarLeyesExamen(examen.id, filtradas);
    } else {
      onCambiarLeyesExamen(examen.id, [...actuales, norma.sigla]);
    }
  };

  // Toggle vínculo de un examen con un tema (actualiza temaId + bloque + temasVinculados)
  const handleToggleVinculoTema = (examen: ExamenCompleto, tema: TemaTemarioOficialItem) => {
    const actuales = examen.temasVinculados || [];
    const yaVinculado = examen.temaId === tema.id || actuales.includes(tema.id);
    const bloqueTema = mapearBloqueTemarioAId(tema.oposicion, tema.bloqueId, tema.bloqueCatalogo);

    if (onActualizarCatalogacionExamen) {
      if (yaVinculado) {
        const nuevosTemas = actuales.filter((id) => id !== tema.id);
        const actualizado = sincronizarCamposLegacyDesdeCatalogacion(
          {
            ...examen,
            temaId: examen.temaId === tema.id ? nuevosTemas[0] || null : examen.temaId,
            temasVinculados: nuevosTemas,
          },
          { actualizarEtiquetasBOE: false }
        );
        onActualizarCatalogacionExamen(actualizado);
      } else {
        const nuevosTemas = Array.from(new Set([...actuales, tema.id]));
        const actualizado = sincronizarCamposLegacyDesdeCatalogacion(
          {
            ...examen,
            bloque: examen.bloque || bloqueTema,
            temaId: tema.id,
            temasVinculados: nuevosTemas,
          },
          { actualizarEtiquetasBOE: false }
        );
        onActualizarCatalogacionExamen(actualizado);
      }
      return;
    }

    if (yaVinculado) {
      onCambiarTemasExamen(
        examen.id,
        actuales.filter((id) => id !== tema.id)
      );
    } else {
      onCambiarTemasExamen(examen.id, [...actuales, tema.id]);
    }
  };

  const toggleBloqueColapsado = (bloqueId: string) => {
    setBloquesColapsados((prev) => ({ ...prev, [bloqueId]: !prev[bloqueId] }));
  };

  const expandirOContraerTodosBloques = (colapsar: boolean) => {
    const nuevo: Record<string, boolean> = {};
    bloquesTemarioFiltrados.forEach((b) => {
      nuevo[b.bloqueId] = colapsar;
    });
    setBloquesColapsados(nuevo);
  };

  const normaDetalle = normaDetalleId ? mapaNormasPorId.get(normaDetalleId) || null : null;
  const estructuraNormaDetalle = normaDetalle
    ? obtenerEstructuraParaLey(normaDetalle.codigoBOE, `${normaDetalle.sigla} ${normaDetalle.titulo}`)
    : undefined;

  // Exámenes filtrados para el modal de vinculación
  const examenesModalFiltrados = useMemo(() => {
    if (!modalVinculador) return [];
    const q = normalizarBusqueda(busquedaModalVincular);
    return bancoExamenes
      .map((ex) => {
        let esExplicito = false;
        let esAutomatico = false;
        if (modalVinculador.modo === 'norma') {
          const norma = modalVinculador.norma;
          const codigoNorma = resolverCodigoCatalogoDeNorma(norma);
          const actuales = ex.leyesBOEAplicadas || [];
          esExplicito =
            ex.leyPrincipal === codigoNorma ||
            (ex.leyesCanonicas || []).includes(codigoNorma) ||
            actuales.some(
              (l) =>
                normalizarBusqueda(l) === normalizarBusqueda(norma.sigla) ||
                normalizarBusqueda(l) === normalizarBusqueda(norma.titulo) ||
                (norma.codigoBOE && l.toUpperCase().includes(norma.codigoBOE.toUpperCase()))
            );
          esAutomatico = !esExplicito && examenCoincideConNorma(ex, norma);
        } else {
          const res = examenCoincideConTema(ex, modalVinculador.tema, todasLasNormas);
          esExplicito = res.esExplicito;
          esAutomatico = res.vinculado && !res.esExplicito;
        }
        return { examen: ex, esExplicito, esAutomatico, vinculado: esExplicito || esAutomatico };
      })
      .filter((item) => {
        if (filtroModalVincular === 'vinculados' && !item.vinculado) return false;
        if (filtroModalVincular === 'no_vinculados' && item.vinculado) return false;
        if (q) {
          const haystack = normalizarBusqueda(
            `${item.examen.titulo} ${item.examen.ambito} ${item.examen.bloque || ''} ${item.examen.leyPrincipal || ''} ${item.examen.temaId || ''} ${(item.examen.leyesBOEAplicadas || []).join(' ')}`
          );
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => Number(b.vinculado) - Number(a.vinculado));
  }, [modalVinculador, bancoExamenes, busquedaModalVincular, filtroModalVincular, todasLasNormas]);

  return (
    <div className="space-y-5">
      {/* Cabecera compacta + Selector de Pestañas + Acciones */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <i className="fa-solid fa-scale-balanced text-lg"></i>
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
                Legislación Oficial y Temario C1
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                Base normativa consolidada del BOE y temarios oficiales por bloques de C1 AGE y C1 CAM, vinculados a tus tests.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Switcher segmentado Legislación / Temario */}
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200/80 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setSubTab('legislacion')}
                className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all flex items-center gap-2 ${
                  subTab === 'legislacion'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <i className="fa-solid fa-landmark text-indigo-600 dark:text-indigo-400"></i>
                <span>Legislación BOE</span>
                <span className="tabular-nums text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {kpis.totalNormas}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSubTab('temario')}
                className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all flex items-center gap-2 ${
                  subTab === 'temario'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <i className="fa-solid fa-list-check text-emerald-600 dark:text-emerald-400"></i>
                <span>Temarios AGE y CAM</span>
                <span className="tabular-nums text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {todosLosTemas.length}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setMostrarSidebarBOE((v) => !v)}
              className={`px-3 py-2 rounded-xl text-xs sm:text-sm font-bold border transition-all flex items-center gap-1.5 ${
                mostrarSidebarBOE
                  ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
              title="Mostrar u ocultar la barra de referencia rápida de artículos BOE"
            >
              <i className="fa-solid fa-section"></i>
              <span className="hidden sm:inline">Referencia BOE</span>
            </button>

            {subTab === 'temario' && onGuardarTemaPersonalizado ? (
              <button
                type="button"
                onClick={abrirModalNuevoTema}
                className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-all flex items-center gap-2 shadow-xs"
              >
                <i className="fa-solid fa-plus"></i>
                <span>Añadir Tema</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={abrirModalNuevaNorma}
                className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white transition-all flex items-center gap-2 shadow-xs"
              >
                <i className="fa-solid fa-plus"></i>
                <span>Añadir Legislación</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 4 Tarjetas KPI Visuales */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* KPI 1: Base Normativa BOE */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Base Normativa BOE
            </span>
            <span className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-sm">
              <i className="fa-solid fa-book-bookmark"></i>
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
              {kpis.totalNormas}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              normas {kpis.totalPersonalizadas > 0 ? `(+${kpis.totalPersonalizadas} tuyas)` : 'oficiales'}
            </span>
          </div>
          <div className="mt-3">
            <div className="flex justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              <span>Con tests vinculados</span>
              <span className="tabular-nums text-indigo-600 dark:text-indigo-400">
                {kpis.normasConTests}/{kpis.totalNormas} ({kpis.coberturaNormasPct}%)
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-indigo-600 dark:bg-indigo-500 transition-all duration-300"
                style={{ width: `${kpis.coberturaNormasPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* KPI 2: Progreso Temario C1 AGE */}
        <button
          type="button"
          onClick={() => {
            setSubTab('temario');
            setOposicionTemario('AGE');
          }}
          className="text-left bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 p-4 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Temario C1 AGE · 6 Bloques
            </span>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              AGE
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
              {kpis.ageStats.dominados}
              <span className="text-sm font-bold text-slate-400">/{kpis.ageStats.total}</span>
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              dominados · {kpis.ageStats.enEstudio} en estudio
            </span>
          </div>
          <div className="mt-3">
            <div className="flex justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              <span>Avance temario</span>
              <span className="tabular-nums text-emerald-600 dark:text-emerald-400">
                {kpis.ageStats.pctDominado}% dominado
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${(kpis.ageStats.dominados / kpis.ageStats.total) * 100}%` }}
              />
              <div
                className="h-full bg-amber-400 transition-all duration-300"
                style={{ width: `${(kpis.ageStats.enEstudio / kpis.ageStats.total) * 100}%` }}
              />
            </div>
          </div>
        </button>

        {/* KPI 3: Progreso Temario C1 CAM */}
        <button
          type="button"
          onClick={() => {
            setSubTab('temario');
            setOposicionTemario('CAM');
          }}
          className="text-left bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-rose-300 dark:hover:border-rose-700 p-4 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Temario C1 CAM · 5 Bloques
            </span>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
              CAM
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
              {kpis.camStats.dominados}
              <span className="text-sm font-bold text-slate-400">/{kpis.camStats.total}</span>
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              dominados · {kpis.camStats.enEstudio} en estudio
            </span>
          </div>
          <div className="mt-3">
            <div className="flex justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              <span>Avance temario</span>
              <span className="tabular-nums text-emerald-600 dark:text-emerald-400">
                {kpis.camStats.pctDominado}% dominado
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${(kpis.camStats.dominados / kpis.camStats.total) * 100}%` }}
              />
              <div
                className="h-full bg-amber-400 transition-all duration-300"
                style={{ width: `${(kpis.camStats.enEstudio / kpis.camStats.total) * 100}%` }}
              />
            </div>
          </div>
        </button>

        {/* KPI 4: Tests Importados Vinculados */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Tests Vinculados
            </span>
            <span className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-sm">
              <i className="fa-solid fa-link"></i>
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
              {kpis.totalTestsVinculados}
              <span className="text-sm font-bold text-slate-400">/{kpis.totalBanco}</span>
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              exámenes enlazados
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {kpis.totalBanco === 0
                ? 'Importa tests para vincularlos'
                : 'Lanza tests en 1 clic desde cada ley o tema'}
            </span>
            {kpis.totalBanco === 0 && onIrABancoExamenes && (
              <button
                type="button"
                onClick={onIrABancoExamenes}
                className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0 ml-2"
              >
                Ir al Banco
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Cuerpo Principal + Sidebar Referencia Rápida BOE */}
      <div
        className={`grid grid-cols-1 gap-5 items-start ${
          mostrarSidebarBOE ? 'xl:grid-cols-12' : ''
        }`}
      >
        <div className={mostrarSidebarBOE ? 'xl:col-span-8 2xl:col-span-9 space-y-4' : 'space-y-4'}>
          {/* ============================================================== */}
          {/* PESTAÑA 1: BASE DE DATOS DE LEGISLACIÓN OFICIAL (BOE)          */}
          {/* ============================================================== */}
          {subTab === 'legislacion' && (
            <>
              {/* Barra de filtros de Legislación */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="flex flex-col md:flex-row gap-3">
                  {/* Buscador */}
                  <div className="relative flex-1">
                    <i className="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
                    <input
                      type="text"
                      value={busquedaLey}
                      onChange={(e) => setBusquedaLey(e.target.value)}
                      placeholder="Buscar por ley, sigla, código BOE, artículo o nota personal..."
                      className="w-full pl-9 pr-9 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
                    />
                    {busquedaLey && (
                      <button
                        type="button"
                        onClick={() => setBusquedaLey('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        title="Limpiar búsqueda"
                      >
                        <i className="fa-solid fa-xmark text-xs"></i>
                      </button>
                    )}
                  </div>

                  {/* Ámbito segmentado */}
                  <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200/80 dark:border-slate-700 self-start">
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
                        onClick={() => setFiltroAmbitoLey(opt.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                          filtroAmbitoLey === opt.id
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Segunda fila de filtros: bloque, tipo, toggles rápidos, vista */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={filtroBloqueLey}
                      onChange={(e) => setFiltroBloqueLey(e.target.value)}
                      className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="TODOS">Todos los bloques temáticos</option>
                      {BLOQUES_TEMATICOS_LEGISLACION.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>

                    <select
                      value={filtroTipoLey}
                      onChange={(e) => setFiltroTipoLey(e.target.value)}
                      className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="TODOS">Todos los tipos</option>
                      {TIPOS_NORMA_LEGISLACION.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => setSoloFavoritasLey((v) => !v)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors flex items-center gap-1.5 ${
                        soloFavoritasLey
                          ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <i className={`${soloFavoritasLey ? 'fa-solid' : 'fa-regular'} fa-star text-amber-500`}></i>
                      Favoritas
                    </button>

                    <button
                      type="button"
                      onClick={() => setSoloConTestsLey((v) => !v)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors flex items-center gap-1.5 ${
                        soloConTestsLey
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <i className="fa-solid fa-link text-[11px]"></i>
                      Con tests
                    </button>

                    {legislacionPersonalizada.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSoloPersonalizadasLey((v) => !v)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors flex items-center gap-1.5 ${
                          soloPersonalizadasLey
                            ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-200 border-indigo-300 dark:border-indigo-700'
                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <i className="fa-solid fa-user-pen text-[11px]"></i>
                        Añadidas ({legislacionPersonalizada.length})
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2 ml-auto">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      {normasFiltradas.length} {normasFiltradas.length === 1 ? 'norma' : 'normas'}
                    </span>
                    <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setVistaLegislacion('tarjetas')}
                        className={`px-2.5 py-1.5 text-xs ${
                          vistaLegislacion === 'tarjetas'
                            ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                            : 'bg-white dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white'
                        }`}
                        title="Vista en tarjetas"
                      >
                        <i className="fa-solid fa-grip"></i>
                      </button>
                      <button
                        type="button"
                        onClick={() => setVistaLegislacion('tabla')}
                        className={`px-2.5 py-1.5 text-xs ${
                          vistaLegislacion === 'tabla'
                            ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                            : 'bg-white dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white'
                        }`}
                        title="Vista en tabla"
                      >
                        <i className="fa-solid fa-table-list"></i>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Contenido Legislación: Estado vacío */}
              {normasFiltradas.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center">
                  <i className="fa-solid fa-filter-circle-xmark text-3xl text-slate-300 dark:text-slate-600 mb-3"></i>
                  <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">
                    No se han encontrado normas con estos filtros
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
                    Prueba a limpiar los criterios de búsqueda o añade manualmente la norma que necesites.
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setBusquedaLey('');
                        setFiltroAmbitoLey('TODOS');
                        setFiltroBloqueLey('TODOS');
                        setFiltroTipoLey('TODOS');
                        setSoloFavoritasLey(false);
                        setSoloConTestsLey(false);
                        setSoloPersonalizadasLey(false);
                      }}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200"
                    >
                      Restablecer filtros
                    </button>
                    <button
                      type="button"
                      onClick={abrirModalNuevaNorma}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white"
                    >
                      + Añadir Legislación
                    </button>
                  </div>
                </div>
              ) : vistaLegislacion === 'tarjetas' ? (
                /* Vista Tarjetas */
                <div
                  className={`grid grid-cols-1 md:grid-cols-2 ${
                    mostrarSidebarBOE ? '2xl:grid-cols-3' : 'xl:grid-cols-3'
                  } gap-3.5`}
                >
                  {normasFiltradas.map((norma) => {
                    const ambitoInfo = getBadgeAmbito(norma.ambito);
                    const notaObj = notasNormas[norma.id];
                    const esFavorita = Boolean(notaObj?.favorito);
                    const tieneNotas = Boolean(notaObj?.notas?.trim());
                    const testsVinculados = examenesPorNorma.get(norma.id) || [];
                    const rend = rendimientoPorNorma.get(norma.id);
                    const esFoco = mostrarSidebarBOE && normaFocoId === norma.id;
                    const artsRapidos = extraerNumerosArticulosDeTexto(
                      norma.articulosImprescindibles,
                      4
                    );

                    return (
                      <div
                        key={norma.id}
                        onClick={() => setNormaFocoId(norma.id)}
                        className={`group bg-white dark:bg-slate-900 rounded-2xl border p-4 flex flex-col justify-between transition-all cursor-pointer ${
                          esFoco
                            ? 'border-indigo-500 ring-1 ring-indigo-500/30 dark:border-indigo-400'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div>
                          {/* Fila superior: Sigla + Bloque C1 + Ámbito + Estrella */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-black text-slate-900 dark:text-white tracking-tight">
                                {norma.sigla}
                              </span>
                              {(() => {
                                const bId = mapearBloqueLegislacionACatalogo(
                                  norma.bloqueTematico,
                                  norma.ambito,
                                  norma.bloqueCatalogo
                                );
                                const bDef = BLOQUES_CATALOGO_POR_ID[bId];
                                return (
                                  <span
                                    className={`text-[10px] font-mono font-black px-1.5 py-0.5 rounded-md border ${bDef?.badgeClass || ''}`}
                                    title={`Vinculada en Catalogación C1: ${bDef?.nombre || bId}`}
                                  >
                                    {bId}
                                  </span>
                                );
                              })()}
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${ambitoInfo.cls}`}
                              >
                                {ambitoInfo.label}
                              </span>
                              {norma.esPersonalizada && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-violet-50 text-violet-700 border border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800">
                                  {idsNormasOficiales.has(norma.id) ? 'Editada' : 'Personalizada'}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {tieneNotas && (
                                <span
                                  className="w-6 h-6 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center text-[11px]"
                                  title="Tiene notas personales"
                                >
                                  <i className="fa-solid fa-note-sticky"></i>
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onActualizarNotasNorma(norma.id, { favorito: !esFavorita });
                                }}
                                className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
                                title={esFavorita ? 'Quitar de favoritas' : 'Marcar como favorita'}
                              >
                                <i
                                  className={`${
                                    esFavorita
                                      ? 'fa-solid fa-star text-amber-500'
                                      : 'fa-regular fa-star text-slate-400'
                                  } text-xs`}
                                ></i>
                              </button>
                            </div>
                          </div>

                          {/* Título completo */}
                          <h3 className="mt-1.5 text-xs sm:text-[13px] font-bold text-slate-800 dark:text-slate-200 leading-snug line-clamp-2">
                            {norma.titulo}
                          </h3>

                          {/* Metadatos: Bloque + Tipo + Código BOE */}
                          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                            <span>{norma.bloqueTematico}</span>
                            <span>·</span>
                            <span>{norma.tipoNorma}</span>
                            {norma.codigoBOE && (
                              <>
                                <span>·</span>
                                <span className="font-mono text-[10px] text-slate-600 dark:text-slate-300">
                                  {norma.codigoBOE}
                                </span>
                              </>
                            )}
                          </div>

                          {/* Resumen clave */}
                          {norma.resumenClave && (
                            <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                              {norma.resumenClave}
                            </p>
                          )}

                          {/* Accesos directos rápidos a artículos clave en el BOE */}
                          {artsRapidos.length > 0 && (
                            <div className="mt-2.5 flex flex-wrap items-center gap-1">
                              <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mr-0.5">
                                Clave:
                              </span>
                              {artsRapidos.map((num) => (
                                <a
                                  key={num}
                                  href={obtenerUrlBOEParaNorma(
                                    norma.sigla,
                                    `Art. ${num}`,
                                    norma.urlBOE
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border border-amber-200/80 dark:border-amber-800/70 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors"
                                  title={`Abrir Art. ${num} de ${norma.sigla} en BOE consolidado`}
                                >
                                  Art. {num}
                                </a>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Pie de tarjeta: stats + acciones */}
                        <div className="mt-3.5 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span
                              className={`font-bold tabular-nums flex items-center gap-1.5 ${
                                testsVinculados.length > 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              <i className="fa-solid fa-file-circle-check text-[11px]"></i>
                              {testsVinculados.length}{' '}
                              {testsVinculados.length === 1 ? 'test vinculado' : 'tests vinculados'}
                            </span>
                            {rend && (
                              <span className="font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                                Media {rend.mediaPT.toFixed(1)} PT
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <a
                              href={norma.urlBOE}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="flex-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/50 dark:hover:bg-sky-900/60 text-sky-800 dark:text-sky-200 border border-sky-200/80 dark:border-sky-800/70 flex items-center justify-center gap-1.5 transition-colors"
                              title="Abrir texto consolidado en BOE.es"
                            >
                              <i className="fa-solid fa-landmark text-[10px]"></i>
                              <span>BOE</span>
                              <i className="fa-solid fa-arrow-up-right-from-square text-[9px] opacity-75"></i>
                            </a>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setNormaFocoId(norma.id);
                                setNormaDetalleId(norma.id);
                              }}
                              className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors flex items-center gap-1"
                              title="Ver ficha completa, estructura BOE, notas y tests"
                            >
                              <i className="fa-solid fa-eye text-[10px]"></i>
                              <span>Ficha</span>
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setBusquedaModalVincular('');
                                setFiltroModalVincular('todos');
                                setModalVinculador({ modo: 'norma', norma });
                              }}
                              className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/70 transition-colors flex items-center gap-1"
                              title="Vincular tests importados a esta norma"
                            >
                              <i className="fa-solid fa-link text-[10px]"></i>
                              <span>Vincular</span>
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                abrirModalEditarNorma(norma);
                              }}
                              className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center text-[11px]"
                              title="Editar norma (se sincroniza con la catalogación Bloque/Tema/Ley)"
                            >
                              <i className="fa-solid fa-pen"></i>
                            </button>

                            {norma.esPersonalizada && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmarEliminarNormaId(norma.id);
                                }}
                                className="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 flex items-center justify-center text-[11px]"
                                title={
                                  idsNormasOficiales.has(norma.id)
                                    ? 'Restablecer datos oficiales de esta norma'
                                    : 'Eliminar norma personalizada'
                                }
                              >
                                <i
                                  className={`fa-solid ${
                                    idsNormasOficiales.has(norma.id)
                                      ? 'fa-rotate-left'
                                      : 'fa-trash-can'
                                  }`}
                                ></i>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* Vista Tabla de Legislación */
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          <th className="py-3 px-4">Norma / Sigla</th>
                          <th className="py-3 px-3">Ámbito</th>
                          <th className="py-3 px-3 hidden md:table-cell">Bloque</th>
                          <th className="py-3 px-3 hidden sm:table-cell">Código BOE</th>
                          <th className="py-3 px-3 text-center">Tests</th>
                          <th className="py-3 px-4 text-right">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                        {normasFiltradas.map((norma) => {
                          const ambitoInfo = getBadgeAmbito(norma.ambito);
                          const esFavorita = Boolean(notasNormas[norma.id]?.favorito);
                          const testsCount = examenesPorNorma.get(norma.id)?.length || 0;

                          return (
                            <tr
                              key={norma.id}
                              onClick={() => setNormaFocoId(norma.id)}
                              className={`cursor-pointer transition-colors ${
                                normaFocoId === norma.id
                                  ? 'bg-indigo-50/50 dark:bg-indigo-950/20'
                                  : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                              }`}
                            >
                              <td className="py-3 px-4">
                                <div className="flex items-start gap-2">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onActualizarNotasNorma(norma.id, { favorito: !esFavorita });
                                    }}
                                    className="mt-0.5 text-slate-400 hover:text-amber-500"
                                  >
                                    <i
                                      className={`${
                                        esFavorita
                                          ? 'fa-solid fa-star text-amber-500'
                                          : 'fa-regular fa-star'
                                      }`}
                                    ></i>
                                  </button>
                                  <div>
                                    <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                      <span>{norma.sigla}</span>
                                      {norma.esPersonalizada && (
                                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-violet-100 dark:bg-violet-900/50 text-violet-700 dark:text-violet-300">
                                          Tuya
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 max-w-md">
                                      {norma.titulo}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${ambitoInfo.cls}`}
                                >
                                  {ambitoInfo.label}
                                </span>
                              </td>
                              <td className="py-3 px-3 hidden md:table-cell text-slate-600 dark:text-slate-300">
                                {norma.bloqueTematico}
                              </td>
                              <td className="py-3 px-3 hidden sm:table-cell font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                {norma.codigoBOE || 'Enlace directo'}
                              </td>
                              <td className="py-3 px-3 text-center tabular-nums">
                                <span
                                  className={`inline-flex items-center justify-center min-w-6 px-2 py-0.5 rounded-md font-bold ${
                                    testsCount > 0
                                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                                  }`}
                                >
                                  {testsCount}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <a
                                    href={norma.urlBOE}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="px-2 py-1 rounded-lg font-bold bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 hover:bg-sky-100"
                                    title="Abrir en BOE"
                                  >
                                    BOE <i className="fa-solid fa-arrow-up-right-from-square text-[9px] ml-0.5"></i>
                                  </a>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setNormaFocoId(norma.id);
                                      setNormaDetalleId(norma.id);
                                    }}
                                    className="px-2 py-1 rounded-lg font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200"
                                  >
                                    Ficha
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setBusquedaModalVincular('');
                                      setFiltroModalVincular('todos');
                                      setModalVinculador({ modo: 'norma', norma });
                                    }}
                                    className="px-2 py-1 rounded-lg font-bold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100"
                                  >
                                    Vincular
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      abrirModalEditarNorma(norma);
                                    }}
                                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                                    title="Editar norma (sincronizado con catalogación)"
                                  >
                                    <i className="fa-solid fa-pen"></i>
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
            </>
          )}

          {/* ============================================================== */}
          {/* PESTAÑA 2: TEMARIOS OFICIALES C1 AGE Y C1 CAM POR BLOQUES      */}
          {/* ============================================================== */}
          {subTab === 'temario' && (
            <>
              {/* Selector Visual de Convocatoria: C1 AGE vs C1 CAM */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <button
                  type="button"
                  onClick={() => {
                    setOposicionTemario('AGE');
                    setTemaFocoId('age_b1_t1');
                  }}
                  className={`text-left rounded-2xl border p-4 transition-all ${
                    oposicionTemario === 'AGE'
                      ? 'bg-indigo-50/70 dark:bg-indigo-950/35 border-indigo-400 dark:border-indigo-500 ring-1 ring-indigo-500/20'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-xs">
                        AGE
                      </span>
                      <div>
                        <div className="text-sm font-black text-slate-900 dark:text-white">
                          Cuerpo General Administrativo (C1 AGE)
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          6 Bloques Oficiales · {kpis.ageStats.total} Temas · Convocatoria INAP
                        </div>
                      </div>
                    </div>
                    <span className="text-lg font-black tabular-nums text-indigo-700 dark:text-indigo-300">
                      {kpis.ageStats.pctDominado}%
                    </span>
                  </div>
                  <div className="mt-3 h-2 rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden flex">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{
                        width: `${(kpis.ageStats.dominados / kpis.ageStats.total) * 100}%`,
                      }}
                    />
                    <div
                      className="h-full bg-amber-400 transition-all"
                      style={{
                        width: `${(kpis.ageStats.enEstudio / kpis.ageStats.total) * 100}%`,
                      }}
                    />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOposicionTemario('CAM');
                    setTemaFocoId('cam_b1_t1');
                  }}
                  className={`text-left rounded-2xl border p-4 transition-all ${
                    oposicionTemario === 'CAM'
                      ? 'bg-rose-50/70 dark:bg-rose-950/35 border-rose-400 dark:border-rose-500 ring-1 ring-rose-500/20'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center font-black text-xs">
                        CAM
                      </span>
                      <div>
                        <div className="text-sm font-black text-slate-900 dark:text-white">
                          Administrativos Comunidad de Madrid (C1 CAM)
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          5 Bloques Oficiales · {kpis.camStats.total} Temas · Convocatoria BOCM
                        </div>
                      </div>
                    </div>
                    <span className="text-lg font-black tabular-nums text-rose-700 dark:text-rose-300">
                      {kpis.camStats.pctDominado}%
                    </span>
                  </div>
                  <div className="mt-3 h-2 rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden flex">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{
                        width: `${(kpis.camStats.dominados / kpis.camStats.total) * 100}%`,
                      }}
                    />
                    <div
                      className="h-full bg-amber-400 transition-all"
                      style={{
                        width: `${(kpis.camStats.enEstudio / kpis.camStats.total) * 100}%`,
                      }}
                    />
                  </div>
                </button>
              </div>

              {/* Barra de filtros de Temario */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-col lg:flex-row lg:items-center gap-3">
                <div className="relative flex-1">
                  <i className="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
                  <input
                    type="text"
                    value={busquedaTema}
                    onChange={(e) => setBusquedaTema(e.target.value)}
                    placeholder={`Buscar tema, bloque, ley o nota en el temario C1 ${oposicionTemario}...`}
                    className="w-full pl-9 pr-8 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
                  />
                  {busquedaTema && (
                    <button
                      type="button"
                      onClick={() => setBusquedaTema('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <i className="fa-solid fa-xmark text-xs"></i>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'todos', label: 'Todos' },
                      { id: 'pendiente', label: 'Pendientes' },
                      { id: 'en_estudio', label: 'En estudio' },
                      { id: 'dominado', label: 'Dominados' },
                      { id: 'favoritos', label: '★ Prioritarios' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFiltroEstadoTema(f.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                        filtroEstadoTema === f.id
                          ? 'bg-slate-900 dark:bg-indigo-600 text-white border-slate-900 dark:border-indigo-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}

                  <div className="hidden sm:flex items-center gap-1 ml-1 pl-2 border-l border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => expandirOContraerTodosBloques(false)}
                      className="px-2 py-1.5 rounded-lg text-[11px] font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Expandir todos los bloques"
                    >
                      <i className="fa-solid fa-angles-down"></i>
                    </button>
                    <button
                      type="button"
                      onClick={() => expandirOContraerTodosBloques(true)}
                      className="px-2 py-1.5 rounded-lg text-[11px] font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Contraer todos los bloques"
                    >
                      <i className="fa-solid fa-angles-up"></i>
                    </button>
                  </div>
                </div>
              </div>

              {/* Listado de Bloques Oficiales */}
              {bloquesTemarioFiltrados.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center">
                  <i className="fa-solid fa-folder-open text-3xl text-slate-300 dark:text-slate-600 mb-3"></i>
                  <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">
                    No hay temas que coincidan con el filtro seleccionado
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setBusquedaTema('');
                      setFiltroEstadoTema('todos');
                    }}
                    className="mt-3 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200"
                  >
                    Ver todo el temario
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {bloquesTemarioFiltrados.map((bloque) => {
                    const colapsado = Boolean(bloquesColapsados[bloque.bloqueId]);
                    const pctDomBloque =
                      bloque.temasTotalesBloque > 0
                        ? Math.round((bloque.dominadosBloque / bloque.temasTotalesBloque) * 100)
                        : 0;

                    return (
                      <section
                        key={bloque.bloqueId}
                        className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                      >
                        {/* Cabecera de Bloque */}
                        <button
                          type="button"
                          onClick={() => toggleBloqueColapsado(bloque.bloqueId)}
                          className="w-full px-4 sm:px-5 py-3.5 bg-slate-50/80 dark:bg-slate-800/50 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-left"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wide shrink-0 ${
                                oposicionTemario === 'AGE'
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-rose-600 text-white'
                              }`}
                            >
                              {bloque.bloqueNumero}
                            </span>
                            <div className="min-w-0">
                              <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">
                                {bloque.bloqueNombre}
                              </h3>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5 tabular-nums">
                                <span>{bloque.temasTotalesBloque} temas</span>
                                <span>·</span>
                                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                  {bloque.dominadosBloque} dominados
                                </span>
                                {bloque.enEstudioBloque > 0 && (
                                  <>
                                    <span>·</span>
                                    <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                      {bloque.enEstudioBloque} en estudio
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <div className="w-28 hidden sm:block">
                              <div className="flex justify-between text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1 tabular-nums">
                                <span>Dominio</span>
                                <span>{pctDomBloque}%</span>
                              </div>
                              <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden flex">
                                <div
                                  className="h-full bg-emerald-500"
                                  style={{
                                    width: `${
                                      (bloque.dominadosBloque / bloque.temasTotalesBloque) * 100
                                    }%`,
                                  }}
                                />
                                <div
                                  className="h-full bg-amber-400"
                                  style={{
                                    width: `${
                                      (bloque.enEstudioBloque / bloque.temasTotalesBloque) * 100
                                    }%`,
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

                        {/* Lista de Temas dentro del Bloque */}
                        {!colapsado && (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {bloque.temasVisibles.map((tema) => {
                              const prog = progresoTemario[tema.id];
                              const estado: EstadoEstudioTema = prog?.estado || 'pendiente';
                              const estadoInfo = ESTADO_CONFIG[estado];
                              const esFav = Boolean(prog?.favorito);
                              const testsTema = examenesPorTema.get(tema.id) || [];
                              const expandido = temaExpandidoId === tema.id;
                              const esFoco = mostrarSidebarBOE && temaFocoId === tema.id;
                              const leyesTema = tema.leyesIds
                                .map((id) => mapaNormasPorId.get(id))
                                .filter((n): n is NormaLegislacionItem => Boolean(n));

                              return (
                                <div
                                  key={tema.id}
                                  onClick={() => setTemaFocoId(tema.id)}
                                  className={`p-4 transition-colors cursor-pointer ${
                                    esFoco
                                      ? 'bg-indigo-50/40 dark:bg-indigo-950/20'
                                      : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/30'
                                  }`}
                                >
                                  <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                                    {/* Número de tema */}
                                    <div
                                      className={`w-10 h-10 rounded-xl border flex flex-col items-center justify-center shrink-0 font-black text-xs tabular-nums ${estadoInfo.numCls}`}
                                    >
                                      <span>T{tema.numeroTema}</span>
                                    </div>

                                    {/* Contenido central del tema */}
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-start justify-between gap-2">
                                        <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                                          {tema.titulo}
                                        </h4>
                                        <div className="flex items-center gap-1 shrink-0">
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              onActualizarProgresoTema(tema.id, {
                                                favorito: !esFav,
                                              });
                                            }}
                                            className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
                                            title={
                                              esFav
                                                ? 'Quitar prioridad'
                                                : 'Marcar tema como prioritario'
                                            }
                                          >
                                            <i
                                              className={`${
                                                esFav
                                                  ? 'fa-solid fa-star text-amber-500'
                                                  : 'fa-regular fa-star text-slate-400'
                                              } text-xs`}
                                            ></i>
                                          </button>

                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              onActualizarProgresoTema(tema.id, {
                                                estado: estadoInfo.siguiente,
                                                ultimaRevisionISO: new Date().toISOString(),
                                              });
                                            }}
                                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1.5 transition-colors ${estadoInfo.badgeCls}`}
                                            title="Pulsa para cambiar el estado de estudio"
                                          >
                                            <i className={`${estadoInfo.icon} text-[11px]`}></i>
                                            <span>{estadoInfo.label}</span>
                                          </button>
                                        </div>
                                      </div>

                                      {tema.descripcionBreve && (
                                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                                          {tema.descripcionBreve}
                                        </p>
                                      )}

                                      {/* Chips de legislación vinculada al tema */}
                                      {leyesTema.length > 0 && (
                                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                                          {leyesTema.map((ley) => (
                                            <div
                                              key={ley.id}
                                              className="inline-flex items-center rounded-lg border border-sky-200/80 dark:border-sky-800/70 bg-sky-50/70 dark:bg-sky-950/40 overflow-hidden"
                                            >
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  setNormaDetalleId(ley.id);
                                                }}
                                                className="px-2 py-0.5 text-[11px] font-bold text-sky-900 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/60 transition-colors"
                                                title={`Abrir ficha de ${ley.titulo}`}
                                              >
                                                {ley.sigla}
                                              </button>
                                              <a
                                                href={ley.urlBOE}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                onClick={(e) => e.stopPropagation()}
                                                className="px-1.5 py-0.5 text-[10px] text-sky-700 dark:text-sky-300 border-l border-sky-200/80 dark:border-sky-800/70 hover:bg-sky-100 dark:hover:bg-sky-900/60"
                                                title={`Abrir ${ley.sigla} en el BOE`}
                                              >
                                                <i className="fa-solid fa-arrow-up-right-from-square"></i>
                                              </a>
                                            </div>
                                          ))}
                                        </div>
                                      )}

                                      {/* Barra de acciones del tema */}
                                      <div className="mt-3 flex flex-wrap items-center gap-2">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setTemaFocoId(tema.id);
                                            setTemaExpandidoId(expandido ? null : tema.id);
                                          }}
                                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors flex items-center gap-1.5 ${
                                            testsTema.length > 0
                                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                              : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                          }`}
                                        >
                                          <i className="fa-solid fa-file-lines text-[10px]"></i>
                                          <span className="tabular-nums">
                                            {testsTema.length}{' '}
                                            {testsTema.length === 1 ? 'test' : 'tests'}
                                          </span>
                                          {prog?.notas?.trim() && (
                                            <i
                                              className="fa-solid fa-note-sticky text-amber-500 ml-0.5"
                                              title="Con notas personales"
                                            ></i>
                                          )}
                                          <i
                                            className={`fa-solid fa-chevron-down text-[9px] ml-0.5 transition-transform ${
                                              expandido ? 'rotate-180' : ''
                                            }`}
                                          ></i>
                                        </button>

                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setBusquedaModalVincular('');
                                            setFiltroModalVincular('todos');
                                            setModalVinculador({ modo: 'tema', tema });
                                          }}
                                          className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/70 transition-colors flex items-center gap-1.5"
                                        >
                                          <i className="fa-solid fa-link text-[10px]"></i>
                                          <span>Vincular tests</span>
                                        </button>

                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setTemaFocoId(tema.id);
                                            setMostrarSidebarBOE(true);
                                          }}
                                          className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-200/70 dark:border-amber-800/70 transition-colors flex items-center gap-1.5"
                                          title="Ver artículos BOE de este tema en la barra lateral"
                                        >
                                          <i className="fa-solid fa-section text-[10px]"></i>
                                          <span>Arts. BOE</span>
                                        </button>

                                        {onGuardarTemaPersonalizado && (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              abrirModalEditarTema(tema);
                                            }}
                                            className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors flex items-center gap-1.5"
                                            title="Editar tema (se sincroniza en tiempo real con la catalogación)"
                                          >
                                            <i className="fa-solid fa-pen text-[10px]"></i>
                                            <span>Editar</span>
                                          </button>
                                        )}

                                        {tema.esPersonalizado && onEliminarTemaPersonalizado && (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setConfirmarEliminarTemaId(tema.id);
                                            }}
                                            className="px-2 py-1 rounded-lg text-[11px] font-bold bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 transition-colors"
                                            title={
                                              idsTemasOficiales.has(tema.id)
                                                ? 'Restablecer tema oficial'
                                                : 'Eliminar tema personalizado'
                                            }
                                          >
                                            <i
                                              className={`fa-solid ${
                                                idsTemasOficiales.has(tema.id)
                                                  ? 'fa-rotate-left'
                                                  : 'fa-trash-can'
                                              } text-[10px]`}
                                            ></i>
                                          </button>
                                        )}
                                      </div>

                                      {/* Panel expandible: Tests vinculados + Notas personales del tema */}
                                      {expandido && (
                                        <div
                                          onClick={(e) => e.stopPropagation()}
                                          className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-2 gap-3"
                                        >
                                          {/* Tests vinculados con lanzamiento en 1 clic */}
                                          <div className="space-y-2">
                                            <div className="flex items-center justify-between">
                                              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                                Tests vinculados a este tema
                                              </span>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setBusquedaModalVincular('');
                                                  setFiltroModalVincular('todos');
                                                  setModalVinculador({ modo: 'tema', tema });
                                                }}
                                                className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                                              >
                                                + Gestionar
                                              </button>
                                            </div>
                                            {testsTema.length === 0 ? (
                                              <p className="text-xs text-slate-400 dark:text-slate-500 italic py-2">
                                                Aún no hay tests del banco vinculados a este tema.
                                              </p>
                                            ) : (
                                              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                                                {testsTema.map(({ examen, esExplicito }) => (
                                                  <div
                                                    key={examen.id}
                                                    className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700"
                                                  >
                                                    <div className="min-w-0">
                                                      <div className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                                                        {examen.titulo}
                                                      </div>
                                                      <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                                                        <span className="tabular-nums">
                                                          {examen.preguntas.length} preg.
                                                        </span>
                                                        <span>·</span>
                                                        <span>{examen.ambito}</span>
                                                        <span>·</span>
                                                        <span>
                                                          {esExplicito
                                                            ? 'Vínculo manual'
                                                            : 'Detectado por norma'}
                                                        </span>
                                                      </div>
                                                    </div>
                                                    <button
                                                      type="button"
                                                      onClick={() => onIniciarExamen(examen)}
                                                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-600 hover:bg-indigo-700 text-white shrink-0 flex items-center gap-1"
                                                    >
                                                      <i className="fa-solid fa-play text-[9px]"></i>
                                                      <span>Practicar</span>
                                                    </button>
                                                  </div>
                                                ))}
                                              </div>
                                            )}
                                          </div>

                                          {/* Notas personales del tema */}
                                          <div className="space-y-1.5">
                                            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                              Notas de estudio y repasos
                                            </label>
                                            <textarea
                                              rows={3}
                                              value={prog?.notas || ''}
                                              onChange={(e) =>
                                                onActualizarProgresoTema(tema.id, {
                                                  notas: e.target.value,
                                                })
                                              }
                                              placeholder="Anota plazos clave, trampas de examen, artículos a repasar..."
                                              className="w-full p-2.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                                            />
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* ============================================================== */}
        {/* BARRA LATERAL: REFERENCIA RÁPIDA DE ARTÍCULOS BOE              */}
        {/* ============================================================== */}
        {mostrarSidebarBOE && contextoSidebarBOE && (
          <aside className="xl:col-span-4 2xl:col-span-3 xl:sticky xl:top-20 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-4 py-3.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  <i className="fa-solid fa-section"></i>
                  <span>Referencia Rápida BOE</span>
                </div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white mt-0.5 truncate">
                  {contextoSidebarBOE.titulo}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                  {contextoSidebarBOE.subtitulo}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMostrarSidebarBOE(false)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 flex items-center justify-center shrink-0"
                title="Ocultar referencia rápida BOE"
              >
                <i className="fa-solid fa-xmark text-xs"></i>
              </button>
            </div>

            <div className="p-4 space-y-4 max-h-[calc(100vh-11rem)] overflow-y-auto">
              {contextoSidebarBOE.gruposNormas.length === 0 ? (
                <div className="text-center py-6">
                  <i className="fa-solid fa-laptop-code text-2xl text-slate-300 dark:text-slate-600 mb-2"></i>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Este tema es de carácter técnico/ofimático y no tiene una ley BOE directa asociada.
                  </p>
                </div>
              ) : (
                contextoSidebarBOE.gruposNormas.map((grupo) => {
                  const valorSalto = articuloSaltoRapido[grupo.norma.id] || '';
                  const numSaltoLimpio = valorSalto.replace(/[^\d]/g, '');

                  return (
                    <div
                      key={grupo.norma.id}
                      className="pb-4 border-b border-slate-100 dark:border-slate-800 last:border-b-0 last:pb-0 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-black text-slate-900 dark:text-white">
                            {grupo.norma.sigla}
                          </div>
                          {grupo.norma.codigoBOE && (
                            <div className="text-[10px] font-mono text-slate-400">
                              {grupo.norma.codigoBOE}
                            </div>
                          )}
                        </div>
                        <a
                          href={grupo.norma.urlBOE}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-1 rounded-lg text-[10px] font-bold bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 hover:bg-sky-100 shrink-0 flex items-center gap-1"
                        >
                          <span>Texto íntegro</span>
                          <i className="fa-solid fa-arrow-up-right-from-square text-[8.5px]"></i>
                        </a>
                      </div>

                      {/* Salto instantáneo a cualquier artículo BOE */}
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!numSaltoLimpio) return;
                          const url = obtenerUrlBOEParaNorma(
                            grupo.norma.sigla,
                            `Art. ${numSaltoLimpio}`,
                            grupo.norma.urlBOE
                          );
                          const a = document.createElement('a');
                          a.href = url;
                          a.target = '_blank';
                          a.rel = 'noopener noreferrer';
                          a.click();
                        }}
                        className="flex items-center gap-1.5"
                      >
                        <input
                          type="text"
                          inputMode="numeric"
                          value={valorSalto}
                          onChange={(e) =>
                            setArticuloSaltoRapido((prev) => ({
                              ...prev,
                              [grupo.norma.id]: e.target.value,
                            }))
                          }
                          placeholder="Ir al art. nº (ej. 21)..."
                          className="flex-1 px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-500 tabular-nums"
                        />
                        {numSaltoLimpio ? (
                          <a
                            href={obtenerUrlBOEParaNorma(
                              grupo.norma.sigla,
                              `Art. ${numSaltoLimpio}`,
                              grupo.norma.urlBOE
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-amber-500 hover:bg-amber-600 text-white shrink-0 flex items-center gap-1"
                          >
                            <span>Art. {numSaltoLimpio}</span>
                            <i className="fa-solid fa-arrow-up-right-from-square text-[9px]"></i>
                          </a>
                        ) : (
                          <span className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-400 shrink-0">
                            Ir BOE
                          </span>
                        )}
                      </form>

                      {/* Enlaces directos a artículos seleccionados */}
                      {grupo.articulos.length > 0 && (
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                            Artículos directos (BOE consolidado)
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {grupo.articulos.map((art) => (
                              <a
                                key={`${grupo.norma.id}-${art.numero}`}
                                href={art.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold tabular-nums border transition-colors ${
                                  art.fuente === 'test'
                                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100'
                                    : 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border-amber-200 dark:border-amber-800 hover:bg-amber-100'
                                }`}
                                title={`Abrir ${art.etiqueta} de ${grupo.norma.sigla} en BOE.es${
                                  art.fuente === 'test' ? ' (citado en tus tests)' : ''
                                }`}
                              >
                                <i className="fa-solid fa-section text-[9px] opacity-75"></i>
                                <span>{art.etiqueta}</span>
                                <i className="fa-solid fa-arrow-up-right-from-square text-[8px] opacity-60"></i>
                              </a>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Títulos / Capítulos oficiales de la norma */}
                      {grupo.aspectos.length > 0 && (
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                            Estructura oficial ({grupo.aspectos.length} bloques)
                          </div>
                          <div className="space-y-1.5">
                            {grupo.aspectos.slice(0, 6).map((asp, idx) => {
                              const primerArt = asp.articulos[0];
                              const hrefBloque = primerArt
                                ? obtenerUrlBOEParaNorma(
                                    grupo.norma.sigla,
                                    `Art. ${primerArt}`,
                                    grupo.norma.urlBOE
                                  )
                                : grupo.norma.urlBOE;
                              return (
                                <a
                                  key={idx}
                                  href={hrefBloque}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="block p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-amber-50/70 dark:hover:bg-amber-950/30 border border-slate-200/70 dark:border-slate-700/80 transition-colors"
                                >
                                  <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200 leading-snug flex items-start justify-between gap-1.5">
                                    <span>{asp.etiqueta}</span>
                                    <i className="fa-solid fa-arrow-up-right-from-square text-[9px] text-amber-600 dark:text-amber-400 mt-0.5 shrink-0"></i>
                                  </div>
                                </a>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        )}
      </div>

      {/* ================================================================== */}
      {/* MODAL 1: AÑADIR / EDITAR LEGISLACIÓN ADICIONAL                     */}
      {/* ================================================================== */}
      {modalNormaAbierto && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
                  <i className="fa-solid fa-scale-balanced text-sm"></i>
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    {normaEditando ? 'Editar Legislación Personalizada' : 'Añadir Legislación Adicional'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Con enlace directo al BOE consolidado y vinculable a tus tests.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalNormaAbierto(false)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <form onSubmit={handleSubmitNorma} className="p-5 space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Sigla / Abreviatura *
                  </label>
                  <input
                    type="text"
                    required
                    value={formSigla}
                    onChange={(e) => setFormSigla(e.target.value)}
                    placeholder="Ej. RD 1495/2007"
                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Título oficial completo *
                  </label>
                  <input
                    type="text"
                    required
                    value={formTitulo}
                    onChange={(e) => setFormTitulo(e.target.value)}
                    placeholder="Ej. Real Decreto 1495/2007, por el que se crea la Agencia Estatal BOE"
                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Tipo de Norma
                  </label>
                  <select
                    value={formTipo}
                    onChange={(e) => setFormTipo(e.target.value as TipoNormaLegislacion)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    {TIPOS_NORMA_LEGISLACION.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Oposición / Ámbito
                  </label>
                  <select
                    value={formAmbito}
                    onChange={(e) => setFormAmbito(e.target.value as ConvocatoriaAmbito)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    <option value="AMBOS">Común (AGE + CAM)</option>
                    <option value="AGE">C1 AGE</option>
                    <option value="CAM">C1 CAM</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Fecha de la norma
                  </label>
                  <input
                    type="text"
                    value={formFechaNorma}
                    onChange={(e) => setFormFechaNorma(e.target.value)}
                    placeholder="Ej. 15/11/2023"
                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Bloque temático (Legislación)
                  </label>
                  <select
                    value={formBloque}
                    onChange={(e) => {
                      const nuevoBloque = e.target.value;
                      setFormBloque(nuevoBloque);
                      setFormBloqueCatalogo(
                        mapearBloqueLegislacionACatalogo(nuevoBloque, formAmbito)
                      );
                    }}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    {BLOQUES_TEMATICOS_LEGISLACION.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-indigo-700 dark:text-indigo-300 mb-1">
                    Bloque en Catalogación C1 (B1–B6 / CAM)
                  </label>
                  <select
                    value={formBloqueCatalogo}
                    onChange={(e) => setFormBloqueCatalogo(e.target.value as BloqueCatalogoId)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 text-slate-900 dark:text-white font-bold"
                  >
                    {BLOQUES_OFICIALES_CATALOGO.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.nombreCorto}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Código BOE o URL directa con vista previa en vivo */}
              <div className="p-3.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/70 space-y-2">
                <label className="block text-xs font-bold text-sky-900 dark:text-sky-200">
                  Código BOE (ej. BOE-A-2023-25758) o URL oficial del BOE / BOCM
                </label>
                <input
                  type="text"
                  value={formCodigoOUrlBOE}
                  onChange={(e) => setFormCodigoOUrlBOE(e.target.value)}
                  placeholder="BOE-A-2015-10565 o https://www.boe.es/buscar/act.php?id=..."
                  className="w-full px-3 py-2 text-sm rounded-xl bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-800 text-slate-900 dark:text-white font-mono"
                />
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-sky-800 dark:text-sky-300 truncate">
                    Enlace generado: <span className="font-mono">{urlPreviewBOE}</span>
                  </span>
                  <a
                    href={urlPreviewBOE}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-sky-700 dark:text-sky-300 hover:underline shrink-0"
                  >
                    Probar enlace <i className="fa-solid fa-arrow-up-right-from-square text-[9px]"></i>
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Artículos imprescindibles
                  </label>
                  <input
                    type="text"
                    value={formArticulos}
                    onChange={(e) => setFormArticulos(e.target.value)}
                    placeholder="Ej. Arts. 1-5, 14, 21, 30"
                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Palabras clave para auto-vincular tests
                  </label>
                  <input
                    type="text"
                    value={formPalabrasClave}
                    onChange={(e) => setFormPalabrasClave(e.target.value)}
                    placeholder="Separadas por coma (ej. 1495/2007, agencia boe)"
                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Resumen clave para la oposición
                </label>
                <textarea
                  rows={2}
                  value={formResumen}
                  onChange={(e) => setFormResumen(e.target.value)}
                  placeholder="Puntos principales que suelen caer en el examen..."
                  className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalNormaAbierto(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                  {normaEditando ? 'Guardar cambios' : 'Guardar legislación'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL 2: FICHA DETALLADA DE NORMA + ESTRUCTURA BOE + NOTAS + TESTS */}
      {/* ================================================================== */}
      {normaDetalle && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-black text-slate-900 dark:text-white">
                    {normaDetalle.sigla}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                      getBadgeAmbito(normaDetalle.ambito).cls
                    }`}
                  >
                    {getBadgeAmbito(normaDetalle.ambito).label}
                  </span>
                  {normaDetalle.codigoBOE && (
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {normaDetalle.codigoBOE}
                    </span>
                  )}
                </div>
                <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200 mt-1">
                  {normaDetalle.titulo}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setNormaDetalleId(null)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Acciones rápidas BOE + Vincular */}
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={normaDetalle.urlBOE}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white flex items-center gap-2"
                >
                  <i className="fa-solid fa-landmark"></i>
                  <span>Abrir legislación consolidada en BOE.es</span>
                  <i className="fa-solid fa-arrow-up-right-from-square text-[10px]"></i>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setBusquedaModalVincular('');
                    setFiltroModalVincular('todos');
                    setModalVinculador({ modo: 'norma', norma: normaDetalle });
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 flex items-center gap-1.5"
                >
                  <i className="fa-solid fa-link"></i>
                  <span>Vincular tests importados</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onActualizarNotasNorma(normaDetalle.id, {
                      favorito: !notasNormas[normaDetalle.id]?.favorito,
                    })
                  }
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 flex items-center gap-1.5"
                >
                  <i
                    className={`${
                      notasNormas[normaDetalle.id]?.favorito
                        ? 'fa-solid fa-star text-amber-500'
                        : 'fa-regular fa-star'
                    }`}
                  ></i>
                  <span>
                    {notasNormas[normaDetalle.id]?.favorito ? 'Favorita' : 'Marcar favorita'}
                  </span>
                </button>
              </div>

              {/* Resumen + Artículos clave */}
              {(normaDetalle.resumenClave || normaDetalle.articulosImprescindibles) && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-2">
                  {normaDetalle.resumenClave && (
                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {normaDetalle.resumenClave}
                    </p>
                  )}
                  {normaDetalle.articulosImprescindibles && (
                    <div className="text-xs text-amber-800 dark:text-amber-300 font-semibold">
                      <i className="fa-solid fa-section mr-1.5"></i>
                      Artículos clave: {normaDetalle.articulosImprescindibles}
                    </div>
                  )}
                </div>
              )}

              {/* Estructura Oficial Títulos y Capítulos BOE */}
              {estructuraNormaDetalle && estructuraNormaDetalle.aspectos.length > 0 && (
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2.5">
                    Estructura oficial (Títulos y Capítulos con acceso al BOE)
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {estructuraNormaDetalle.aspectos.map((asp) => {
                      const nums = extraerNumerosArticulosDeTexto(asp.articulosClave, 5);
                      return (
                        <div
                          key={asp.id}
                          className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80"
                        >
                          <div className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                            {asp.etiquetaCorta}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                            {asp.descripcionCompleta}
                          </p>
                          {nums.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1">
                              {nums.map((n) => (
                                <a
                                  key={n}
                                  href={obtenerUrlBOEParaNorma(
                                    normaDetalle.sigla,
                                    `Art. ${n}`,
                                    normaDetalle.urlBOE
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded bg-amber-100/80 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 hover:bg-amber-200"
                                >
                                  Art. {n}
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

              {/* Tests vinculados a esta norma */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Tests vinculados ({examenesPorNorma.get(normaDetalle.id)?.length || 0})
                  </h4>
                </div>
                {(examenesPorNorma.get(normaDetalle.id)?.length || 0) === 0 ? (
                  <p className="text-xs text-slate-400 italic">
                    Ningún test vinculado todavía. Pulsa "Vincular tests importados" para enlazar los del banco.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {(examenesPorNorma.get(normaDetalle.id) || []).map((ex) => (
                      <div
                        key={ex.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {ex.titulo}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {ex.preguntas.length} preguntas · {ex.ambito} ·{' '}
                            {ex.tipo === 'supuesto' ? 'Supuesto práctico' : 'Test'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setNormaDetalleId(null);
                            onIniciarExamen(ex);
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shrink-0 flex items-center gap-1.5"
                        >
                          <i className="fa-solid fa-play text-[10px]"></i>
                          <span>Hacer Test</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Notas personales de la norma */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Notas personales sobre esta norma
                </label>
                <textarea
                  rows={3}
                  value={notasNormas[normaDetalle.id]?.notas || ''}
                  onChange={(e) =>
                    onActualizarNotasNorma(normaDetalle.id, { notas: e.target.value })
                  }
                  placeholder="Escribe reformas recientes, plazos críticos, reglas mnemotécnicas..."
                  className="w-full p-3 text-xs sm:text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL 3: VINCULAR TESTS IMPORTADOS A UNA LEY O A UN TEMA           */}
      {/* ================================================================== */}
      {modalVinculador && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  {modalVinculador.modo === 'norma'
                    ? 'Vincular tests a Legislación'
                    : `Vincular tests a Tema ${modalVinculador.tema.numeroTema} (${modalVinculador.tema.oposicion})`}
                </span>
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white mt-0.5">
                  {modalVinculador.modo === 'norma'
                    ? `${modalVinculador.norma.sigla} — ${modalVinculador.norma.titulo}`
                    : modalVinculador.tema.titulo}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalVinculador(null)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
                <input
                  type="text"
                  value={busquedaModalVincular}
                  onChange={(e) => setBusquedaModalVincular(e.target.value)}
                  placeholder="Filtrar tests del banco..."
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
                {(
                  [
                    { id: 'todos', label: 'Todos' },
                    { id: 'vinculados', label: 'Vinculados' },
                    { id: 'no_vinculados', label: 'Sin vincular' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFiltroModalVincular(opt.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold ${
                      filtroModalVincular === opt.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-2">
              {bancoExamenes.length === 0 ? (
                <div className="text-center py-8">
                  <i className="fa-solid fa-box-open text-3xl text-slate-300 dark:text-slate-600 mb-2"></i>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Todavía no tienes exámenes en el Banco de Exámenes. Importa tus tests primero para vincularlos aquí.
                  </p>
                </div>
              ) : examenesModalFiltrados.length === 0 ? (
                <p className="text-center text-xs text-slate-400 py-8">
                  No hay tests que coincidan con el filtro.
                </p>
              ) : (
                examenesModalFiltrados.map(({ examen, esExplicito, esAutomatico }) => (
                  <label
                    key={examen.id}
                    className={`flex items-start justify-between gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                      esExplicito
                        ? 'bg-indigo-50/60 dark:bg-indigo-950/30 border-indigo-300 dark:border-indigo-700'
                        : esAutomatico
                        ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/70'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={esExplicito}
                        onChange={() => {
                          if (modalVinculador.modo === 'norma') {
                            handleToggleVinculoNorma(examen, modalVinculador.norma);
                          } else {
                            handleToggleVinculoTema(examen, modalVinculador.tema);
                          }
                        }}
                        className="mt-0.5 w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {examen.titulo}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span className="tabular-nums">{examen.preguntas.length} preg.</span>
                          <span>·</span>
                          <span>{examen.ambito}</span>
                          <span>·</span>
                          <span>{examen.tipo === 'supuesto' ? 'Supuesto' : 'Test'}</span>
                          {esAutomatico && (
                            <span className="px-1.5 py-0.2 rounded bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 font-semibold text-[10px]">
                              Detectado automáticamente
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </label>
                ))
              )}
            </div>

            <div className="px-5 py-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Los cambios se guardan automáticamente en tu banco local.
              </span>
              <button
                type="button"
                onClick={() => setModalVinculador(null)}
                className="px-4 py-1.5 rounded-xl text-xs font-bold bg-slate-900 dark:bg-indigo-600 text-white"
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL 4: CONFIRMAR ELIMINACIÓN DE NORMA PERSONALIZADA              */}
      {/* ================================================================== */}
      {confirmarEliminarNormaId && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-sm p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <i className="fa-solid fa-trash-can"></i>
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  ¿Eliminar legislación personalizada?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Se eliminará de tu catálogo personal. Los exámenes del banco no se borrarán.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmarEliminarNormaId(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onEliminarNormaPersonalizada(confirmarEliminarNormaId);
                  if (normaDetalleId === confirmarEliminarNormaId) setNormaDetalleId(null);
                  setConfirmarEliminarNormaId(null);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white"
              >
                {idsNormasOficiales.has(confirmarEliminarNormaId) ? 'Restablecer' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL 5: AÑADIR / EDITAR TEMA DEL TEMARIO (SINCRONIZADO C1)        */}
      {/* ================================================================== */}
      {modalTemaAbierto && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                  <i className="fa-solid fa-list-check text-sm"></i>
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    {temaEditando ? 'Editar Tema del Temario' : 'Añadir Nuevo Tema al Temario'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Cualquier cambio se refleja inmediatamente en la catalogación de tests y el generador.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalTemaAbierto(false)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <form onSubmit={handleSubmitTema} className="p-5 space-y-4">
              {formTemaError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {formTemaError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Oposición
                  </label>
                  <select
                    value={formTemaOposicion}
                    onChange={(e) => {
                      const nuevaOpo = e.target.value as 'AGE' | 'CAM';
                      setFormTemaOposicion(nuevaOpo);
                      const primero = todosLosTemas.find((t) => t.oposicion === nuevaOpo);
                      if (primero) {
                        setFormTemaBloqueId(primero.bloqueId);
                        setFormTemaBloqueNumero(primero.bloqueNumero);
                        setFormTemaBloqueNombre(primero.bloqueNombre);
                        setFormTemaBloqueCatalogo(
                          mapearBloqueTemarioAId(nuevaOpo, primero.bloqueId, primero.bloqueCatalogo)
                        );
                      } else if (nuevaOpo === 'CAM') {
                        setFormTemaBloqueCatalogo('CAM');
                      }
                    }}
                    disabled={Boolean(temaEditando)}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white disabled:opacity-60"
                  >
                    <option value="AGE">C1 AGE</option>
                    <option value="CAM">C1 CAM</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Bloque del Temario
                  </label>
                  <select
                    value={formTemaBloqueId}
                    onChange={(e) => {
                      const elegido = bloquesTemarioDisponibles.find(
                        (b) => b.bloqueId === e.target.value
                      );
                      setFormTemaBloqueId(e.target.value);
                      if (elegido) {
                        setFormTemaBloqueNumero(elegido.bloqueNumero);
                        setFormTemaBloqueNombre(elegido.bloqueNombre);
                        setFormTemaBloqueCatalogo(elegido.bloqueCatalogo);
                      }
                    }}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    {bloquesTemarioDisponibles.map((b) => (
                      <option key={b.bloqueId} value={b.bloqueId}>
                        {b.bloqueNumero} · {b.bloqueNombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-indigo-700 dark:text-indigo-300 mb-1">
                    Bloque Catalogación C1
                  </label>
                  <select
                    value={formTemaBloqueCatalogo}
                    onChange={(e) =>
                      setFormTemaBloqueCatalogo(e.target.value as BloqueCatalogoId)
                    }
                    className="w-full px-3 py-2 text-sm rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 text-slate-900 dark:text-white font-bold"
                  >
                    {BLOQUES_OFICIALES_CATALOGO.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.nombreCorto}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Nº Tema
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={formTemaNumero}
                    onChange={(e) => setFormTemaNumero(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono font-bold"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Título oficial del tema *
                  </label>
                  <input
                    type="text"
                    required
                    value={formTemaTitulo}
                    onChange={(e) => setFormTemaTitulo(e.target.value)}
                    placeholder="Ej. El procedimiento administrativo común y sus fases"
                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Descripción breve
                </label>
                <textarea
                  rows={2}
                  value={formTemaDescripcion}
                  onChange={(e) => setFormTemaDescripcion(e.target.value)}
                  placeholder="Resumen de epígrafes clave del tema..."
                  className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Palabras clave para Auto-detectar en tests (separadas por coma)
                </label>
                <input
                  type="text"
                  value={formTemaPalabrasClave}
                  onChange={(e) => setFormTemaPalabrasClave(e.target.value)}
                  placeholder="Ej. silencio administrativo, recurso de alzada, caducidad"
                  className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Leyes vinculadas a este tema ({formTemaLeyesIds.length} seleccionadas)
                </label>
                <div className="max-h-40 overflow-y-auto p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {todasLasNormas.map((n) => {
                    const checked = formTemaLeyesIds.includes(n.id);
                    return (
                      <label
                        key={n.id}
                        className={`flex items-center gap-2 px-2 py-1 rounded-lg text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'bg-indigo-100/80 dark:bg-indigo-900/50 text-indigo-900 dark:text-indigo-100 font-bold'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-700/60 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setFormTemaLeyesIds((prev) =>
                              prev.includes(n.id)
                                ? prev.filter((id) => id !== n.id)
                                : [...prev, n.id]
                            )
                          }
                          className="rounded accent-indigo-600"
                        />
                        <span className="truncate">{n.sigla}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalTemaAbierto(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {temaEditando ? 'Guardar cambios del tema' : 'Guardar tema'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL 6: CONFIRMAR ELIMINACIÓN / RESTABLECIMIENTO DE TEMA          */}
      {/* ================================================================== */}
      {confirmarEliminarTemaId && onEliminarTemaPersonalizado && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-sm p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <i className="fa-solid fa-trash-can"></i>
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  {idsTemasOficiales.has(confirmarEliminarTemaId)
                    ? '¿Restablecer tema oficial?'
                    : '¿Eliminar tema personalizado?'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Los exámenes del banco permanecerán intactos.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmarEliminarTemaId(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onEliminarTemaPersonalizado(confirmarEliminarTemaId);
                  setConfirmarEliminarTemaId(null);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white"
              >
                {idsTemasOficiales.has(confirmarEliminarTemaId) ? 'Restablecer' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
