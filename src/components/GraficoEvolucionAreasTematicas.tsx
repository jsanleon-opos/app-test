import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  ComposedChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Cell,
} from 'recharts';
import { ExamenCompleto } from '../types';
import {
  CATEGORIAS_TEMARIO_PROGRESO,
  CategoriaTemarioId,
  InfoCategoriaTemario,
  clasificarExamenEnCategoriasTemario,
  clasificarPreguntaEnCategoriaTemario,
  obtenerLeyesNormalizadasDeExamen,
} from '../utils/tematicaClassifier';
import { obtenerEvaluacionAptoExamen } from '../utils/jsonExamHelper';

interface GraficoEvolucionAreasTematicasProps {
  examenes: ExamenCompleto[];
  onCargarExamen?: (examen: ExamenCompleto) => void;
  onFiltrarHistorialPorTematica?: (categoriaId: CategoriaTemarioId) => void;
}

const HEX_POR_CATEGORIA: Record<CategoriaTemarioId, string> = {
  constitucion_organizacion: '#d97706',
  procedimiento_administrativo: '#4f46e5',
  regimen_sector_publico: '#2563eb',
  funcion_publica_personal: '#059669',
  contratos_sector_publico: '#7c3aed',
  presupuestos_hacienda: '#0d9488',
  transparencia_datos: '#0284c7',
  autonomico_madrid: '#e11d48',
  informatica_c1: '#0891b2',
};

interface RegistroPruebaTematica {
  id: string;
  titulo: string;
  tipo: ExamenCompleto['tipo'];
  fechaObj: Date;
  fechaCorta: string;
  fechaCompleta: string;
  claveDia: string;
  claveSemana: string;
  etiquetaSemana: string;
  claveMes: string;
  etiquetaMes: string;
  porcentaje: number;
  precisionRespondidas: number;
  pd: number;
  ptVisual: number;
  escalaPT: 50 | 100;
  esApto: boolean;
  aciertos: number;
  fallos: number;
  blancos: number;
  leyesDelArea: string[];
  todasLasLeyes: string[];
  examenRef: ExamenCompleto;
}

interface ResumenLeyArea {
  ley: string;
  totalPruebas: number;
  mediaPorcentaje: number;
  aprobados: number;
  ultimaPorcentaje: number;
}

interface EstadisticaAreaTematica {
  info: InfoCategoriaTemario;
  hex: string;
  pruebas: RegistroPruebaTematica[];
  totalPruebas: number;
  aprobados: number;
  tasaAprobados: number;
  mediaPorcentaje: number;
  mediaPrecision: number;
  mejorPorcentaje: number;
  peorPorcentaje: number;
  ultimaPorcentaje: number;
  deltaTendencia: number | null;
  estadoDominio: 'consolidada' | 'en_progreso' | 'reforzar' | 'sin_datos';
  desgloseLeyes: ResumenLeyArea[];
}

function parsearFechaSegura(raw?: string): Date {
  if (!raw) return new Date();
  const str = String(raw).trim();
  const dmY = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:[\sT]+(\d{1,2}):(\d{2}))?/);
  if (dmY) {
    return new Date(
      parseInt(dmY[3], 10),
      parseInt(dmY[2], 10) - 1,
      parseInt(dmY[1], 10),
      dmY[4] ? parseInt(dmY[4], 10) : 12,
      dmY[5] ? parseInt(dmY[5], 10) : 0
    );
  }
  const yMD = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})(?:[\sT]+(\d{1,2}):(\d{2}))?/);
  if (yMD) {
    return new Date(
      parseInt(yMD[1], 10),
      parseInt(yMD[2], 10) - 1,
      parseInt(yMD[3], 10),
      yMD[4] ? parseInt(yMD[4], 10) : 12,
      yMD[5] ? parseInt(yMD[5], 10) : 0
    );
  }
  const d = new Date(str);
  return isNaN(d.getTime()) ? new Date() : d;
}

function formatearClaveDia(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function obtenerClaveYEtiquetaSemana(d: Date): { clave: string; etiqueta: string } {
  const c = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0);
  const dia = c.getDay();
  const diff = dia === 0 ? -6 : 1 - dia;
  c.setDate(c.getDate() + diff);
  const clave = formatearClaveDia(c);
  const etiqueta = `Sem ${String(c.getDate()).padStart(2, '0')}/${String(c.getMonth() + 1).padStart(2, '0')}`;
  return { clave, etiqueta };
}

function obtenerClaveYEtiquetaMes(d: Date): { clave: string; etiqueta: string } {
  const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const clave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const etiqueta = `${meses[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`;
  return { clave, etiqueta };
}

export const GraficoEvolucionAreasTematicas: React.FC<GraficoEvolucionAreasTematicasProps> = ({
  examenes,
  onCargarExamen,
  onFiltrarHistorialPorTematica,
}) => {
  const [vista, setVista] = useState<'evolucion' | 'comparativa' | 'matriz'>('evolucion');
  const [areaSeleccionada, setAreaSeleccionada] = useState<'todas' | CategoriaTemarioId>('todas');
  const [leyFiltrada, setLeyFiltrada] = useState<string>('todas');
  const [granularidad, setGranularidad] = useState<'prueba' | 'semanal' | 'mensual'>('prueba');
  const [metrica, setMetrica] = useState<'rendimiento' | 'precision'>('rendimiento');
  const [ordenComparativa, setOrdenComparativa] = useState<'dominio_desc' | 'refuerzo_asc' | 'temario'>('temario');
  const [areasVisiblesMulti, setAreasVisiblesMulti] = useState<Record<CategoriaTemarioId, boolean>>(() => {
    const init = {} as Record<CategoriaTemarioId, boolean>;
    CATEGORIAS_TEMARIO_PROGRESO.forEach((c) => {
      init[c.id] = true;
    });
    return init;
  });

  // Construir estadísticas completas por las 9 áreas temáticas C1 (según catalogación de leyes)
  const { estadisticasPorArea, totalTestsCatalogadosUnicos } = useMemo(() => {
    const mapaRegistros = new Map<CategoriaTemarioId, RegistroPruebaTematica[]>();
    CATEGORIAS_TEMARIO_PROGRESO.forEach((c) => mapaRegistros.set(c.id, []));

    const idsUnicos = new Set<string>();

    const evaluadosOrdenados = examenes
      .filter((ex) => {
        const evalInfo = obtenerEvaluacionAptoExamen(ex);
        return evalInfo !== null && evalInfo.totalEvaluadas > 0;
      })
      .sort((a, b) => {
        const fa = parsearFechaSegura(a.resultado?.fechaRealizacion || a.fecha).getTime();
        const fb = parsearFechaSegura(b.resultado?.fechaRealizacion || b.fecha).getTime();
        return fa - fb;
      });

    evaluadosOrdenados.forEach((ex) => {
      const categorias = clasificarExamenEnCategoriasTemario(ex);
      if (categorias.length === 0) return;

      const evalInfo = obtenerEvaluacionAptoExamen(ex);
      if (!evalInfo) return;
      const res = ex.resultado!;
      const fechaObj = parsearFechaSegura(res.fechaRealizacion || ex.fecha);
      const { clave: claveSemana, etiqueta: etiquetaSemana } = obtenerClaveYEtiquetaSemana(fechaObj);
      const { clave: claveMes, etiqueta: etiquetaMes } = obtenerClaveYEtiquetaMes(fechaObj);
      const todasLasLeyes = obtenerLeyesNormalizadasDeExamen(ex);
      const respondidas = (res.aciertos || 0) + (res.fallos || 0);
      const precisionRespondidas =
        respondidas > 0 ? parseFloat((((res.aciertos || 0) / respondidas) * 100).toFixed(1)) : 0;

      idsUnicos.add(ex.id);

      categorias.forEach((catId) => {
        const leyesDelArea = todasLasLeyes.filter(
          (ley) =>
            clasificarPreguntaEnCategoriaTemario({ enunciado: ley, leyesRelacionadas: [ley] }, ex) === catId
        );

        const reg: RegistroPruebaTematica = {
          id: ex.id,
          titulo: ex.titulo,
          tipo: ex.tipo,
          fechaObj,
          fechaCorta: fechaObj.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' }),
          fechaCompleta: fechaObj.toLocaleDateString('es-ES', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          }),
          claveDia: formatearClaveDia(fechaObj),
          claveSemana,
          etiquetaSemana,
          claveMes,
          etiquetaMes,
          porcentaje: evalInfo.porcentaje,
          precisionRespondidas,
          pd: Number(res.puntuacionDirecta) || 0,
          ptVisual: evalInfo.ptVisual,
          escalaPT: evalInfo.escalaPT,
          esApto: evalInfo.esApto,
          aciertos: res.aciertos || 0,
          fallos: res.fallos || 0,
          blancos: res.blancos || 0,
          leyesDelArea: leyesDelArea.length > 0 ? leyesDelArea : todasLasLeyes,
          todasLasLeyes,
          examenRef: ex,
        };

        mapaRegistros.get(catId)?.push(reg);
      });
    });

    const lista: EstadisticaAreaTematica[] = CATEGORIAS_TEMARIO_PROGRESO.map((info) => {
      const pruebas = mapaRegistros.get(info.id) || [];
      const n = pruebas.length;
      if (n === 0) {
        return {
          info,
          hex: HEX_POR_CATEGORIA[info.id],
          pruebas: [],
          totalPruebas: 0,
          aprobados: 0,
          tasaAprobados: 0,
          mediaPorcentaje: 0,
          mediaPrecision: 0,
          mejorPorcentaje: 0,
          peorPorcentaje: 0,
          ultimaPorcentaje: 0,
          deltaTendencia: null,
          estadoDominio: 'sin_datos',
          desgloseLeyes: [],
        };
      }

      const aprobados = pruebas.filter((p) => p.esApto).length;
      const mediaPorcentaje = parseFloat(
        (pruebas.reduce((acc, p) => acc + p.porcentaje, 0) / n).toFixed(1)
      );
      const mediaPrecision = parseFloat(
        (pruebas.reduce((acc, p) => acc + p.precisionRespondidas, 0) / n).toFixed(1)
      );
      const porcentajes = pruebas.map((p) => p.porcentaje);
      const mejorPorcentaje = parseFloat(Math.max(...porcentajes).toFixed(1));
      const peorPorcentaje = parseFloat(Math.min(...porcentajes).toFixed(1));
      const ultimaPorcentaje = parseFloat(pruebas[n - 1].porcentaje.toFixed(1));

      // Tendencia: segunda mitad vs primera mitad (o último vs primero si n === 2)
      let deltaTendencia: number | null = null;
      if (n >= 2) {
        const mitad = Math.max(1, Math.floor(n / 2));
        const primeras = pruebas.slice(0, mitad);
        const ultimas = pruebas.slice(-mitad);
        const m1 = primeras.reduce((a, b) => a + b.porcentaje, 0) / primeras.length;
        const m2 = ultimas.reduce((a, b) => a + b.porcentaje, 0) / ultimas.length;
        deltaTendencia = parseFloat((m2 - m1).toFixed(1));
      }

      const estadoDominio: EstadisticaAreaTematica['estadoDominio'] =
        mediaPorcentaje >= 70 ? 'consolidada' : mediaPorcentaje >= 50 ? 'en_progreso' : 'reforzar';

      // Desglose por leyes concretas dentro de esta área
      const mapaLeyes = new Map<string, RegistroPruebaTematica[]>();
      pruebas.forEach((p) => {
        p.leyesDelArea.forEach((ley) => {
          const arr = mapaLeyes.get(ley) || [];
          arr.push(p);
          mapaLeyes.set(ley, arr);
        });
      });

      const desgloseLeyes: ResumenLeyArea[] = Array.from(mapaLeyes.entries())
        .map(([ley, items]) => ({
          ley,
          totalPruebas: items.length,
          mediaPorcentaje: parseFloat(
            (items.reduce((acc, it) => acc + it.porcentaje, 0) / items.length).toFixed(1)
          ),
          aprobados: items.filter((it) => it.esApto).length,
          ultimaPorcentaje: parseFloat(items[items.length - 1].porcentaje.toFixed(1)),
        }))
        .sort((a, b) => b.totalPruebas - a.totalPruebas || b.mediaPorcentaje - a.mediaPorcentaje);

      return {
        info,
        hex: HEX_POR_CATEGORIA[info.id],
        pruebas,
        totalPruebas: n,
        aprobados,
        tasaAprobados: Math.round((aprobados / n) * 100),
        mediaPorcentaje,
        mediaPrecision,
        mejorPorcentaje,
        peorPorcentaje,
        ultimaPorcentaje,
        deltaTendencia,
        estadoDominio,
        desgloseLeyes,
      };
    });

    return {
      estadisticasPorArea: lista,
      totalTestsCatalogadosUnicos: idsUnicos.size,
    };
  }, [examenes]);

  const areasConDatos = useMemo(
    () => estadisticasPorArea.filter((a) => a.totalPruebas > 0),
    [estadisticasPorArea]
  );

  // Micro-resumen ejecutivo
  const resumenEjecutivo = useMemo(() => {
    if (areasConDatos.length === 0) {
      return {
        masFuerte: null as EstadisticaAreaTematica | null,
        prioridadRefuerzo: null as EstadisticaAreaTematica | null,
        mejorProgresion: null as EstadisticaAreaTematica | null,
        sinEvaluarCount: CATEGORIAS_TEMARIO_PROGRESO.length,
      };
    }

    const ordenPorMedia = [...areasConDatos].sort((a, b) => b.mediaPorcentaje - a.mediaPorcentaje);
    const masFuerte = ordenPorMedia[0];
    const prioridadRefuerzo = ordenPorMedia[ordenPorMedia.length - 1];

    const conTendencia = areasConDatos
      .filter((a) => a.deltaTendencia !== null)
      .sort((a, b) => (b.deltaTendencia || 0) - (a.deltaTendencia || 0));
    const mejorProgresion = conTendencia.length > 0 ? conTendencia[0] : null;

    return {
      masFuerte,
      prioridadRefuerzo,
      mejorProgresion,
      sinEvaluarCount: CATEGORIAS_TEMARIO_PROGRESO.length - areasConDatos.length,
    };
  }, [areasConDatos]);

  const estadisticaAreaActual = useMemo(() => {
    if (areaSeleccionada === 'todas') return null;
    return estadisticasPorArea.find((a) => a.info.id === areaSeleccionada) || null;
  }, [areaSeleccionada, estadisticasPorArea]);

  // Datos para Gráfico de Evolución MULTI-ÁREA (cuando areaSeleccionada === 'todas')
  const datosEvolucionMultiArea = useMemo(() => {
    if (areaSeleccionada !== 'todas' || areasConDatos.length === 0) return [];

    // Agrupar por periodo (semanal, mensual o por día cuando granularidad === 'prueba')
    const mapaPeriodos = new Map<
      string,
      {
        clave: string;
        etiqueta: string;
        porArea: Record<string, { suma: number; count: number; aptos: number }>;
      }
    >();

    areasConDatos.forEach((area) => {
      if (!areasVisiblesMulti[area.info.id]) return;
      area.pruebas.forEach((p) => {
        const clave =
          granularidad === 'mensual'
            ? p.claveMes
            : granularidad === 'semanal'
            ? p.claveSemana
            : p.claveDia;
        const etiqueta =
          granularidad === 'mensual'
            ? p.etiquetaMes
            : granularidad === 'semanal'
            ? p.etiquetaSemana
            : p.fechaCorta;

        if (!mapaPeriodos.has(clave)) {
          mapaPeriodos.set(clave, { clave, etiqueta, porArea: {} });
        }
        const bucket = mapaPeriodos.get(clave)!;
        if (!bucket.porArea[area.info.id]) {
          bucket.porArea[area.info.id] = { suma: 0, count: 0, aptos: 0 };
        }
        const val = metrica === 'rendimiento' ? p.porcentaje : p.precisionRespondidas;
        bucket.porArea[area.info.id].suma += val;
        bucket.porArea[area.info.id].count += 1;
        if (p.esApto) bucket.porArea[area.info.id].aptos += 1;
      });
    });

    return Array.from(mapaPeriodos.values())
      .sort((a, b) => a.clave.localeCompare(b.clave))
      .map((bucket) => {
        const fila: Record<string, any> = {
          clave: bucket.clave,
          etiqueta: bucket.etiqueta,
          _detalle: bucket.porArea,
        };
        Object.entries(bucket.porArea).forEach(([catId, info]) => {
          fila[catId] = parseFloat((info.suma / info.count).toFixed(1));
        });
        return fila;
      });
  }, [areaSeleccionada, areasConDatos, areasVisiblesMulti, granularidad, metrica]);

  // Datos para Gráfico de Evolución de UN ÁREA CONCRETA (con media móvil de 3 pruebas)
  const datosEvolucionAreaUnica = useMemo<
    Array<{
      etiqueta: string;
      etiquetaCorta: string;
      valor: number;
      mediaMovil: number;
      esIndividual: boolean;
      prueba?: RegistroPruebaTematica;
      totalPruebasPeriodo?: number;
      aprobadosPeriodo?: number;
      itemsPeriodo?: RegistroPruebaTematica[];
    }>
  >(() => {
    if (!estadisticaAreaActual) return [];

    const pruebasBase =
      leyFiltrada === 'todas'
        ? estadisticaAreaActual.pruebas
        : estadisticaAreaActual.pruebas.filter((p) => p.leyesDelArea.includes(leyFiltrada));

    if (pruebasBase.length === 0) return [];

    if (granularidad === 'prueba') {
      return pruebasBase.map((p, idx) => {
        const val = metrica === 'rendimiento' ? p.porcentaje : p.precisionRespondidas;
        const ventana = pruebasBase.slice(Math.max(0, idx - 2), idx + 1);
        const mediaMovil = parseFloat(
          (
            ventana.reduce(
              (acc, item) => acc + (metrica === 'rendimiento' ? item.porcentaje : item.precisionRespondidas),
              0
            ) / ventana.length
          ).toFixed(1)
        );

        return {
          etiqueta: `#${idx + 1} · ${p.fechaCorta}`,
          etiquetaCorta: `#${idx + 1}`,
          valor: val,
          mediaMovil,
          esIndividual: true,
          prueba: p,
        };
      });
    }

    // Agrupado semanal o mensual para esa área concreta
    const buckets = new Map<
      string,
      { clave: string; etiqueta: string; items: RegistroPruebaTematica[] }
    >();
    pruebasBase.forEach((p) => {
      const clave = granularidad === 'mensual' ? p.claveMes : p.claveSemana;
      const etiqueta = granularidad === 'mensual' ? p.etiquetaMes : p.etiquetaSemana;
      if (!buckets.has(clave)) {
        buckets.set(clave, { clave, etiqueta, items: [] });
      }
      buckets.get(clave)!.items.push(p);
    });

    const ordenados = Array.from(buckets.values()).sort((a, b) => a.clave.localeCompare(b.clave));
    return ordenados.map((b, idx) => {
      const val = parseFloat(
        (
          b.items.reduce(
            (acc, it) => acc + (metrica === 'rendimiento' ? it.porcentaje : it.precisionRespondidas),
            0
          ) / b.items.length
        ).toFixed(1)
      );
      const ventana = ordenados.slice(Math.max(0, idx - 2), idx + 1);
      const mediaMovil = parseFloat(
        (
          ventana.reduce((acc, vb) => {
            const vm =
              vb.items.reduce(
                (s, it) => s + (metrica === 'rendimiento' ? it.porcentaje : it.precisionRespondidas),
                0
              ) / vb.items.length;
            return acc + vm;
          }, 0) / ventana.length
        ).toFixed(1)
      );

      return {
        etiqueta: b.etiqueta,
        etiquetaCorta: b.etiqueta,
        valor: val,
        mediaMovil,
        esIndividual: false,
        totalPruebasPeriodo: b.items.length,
        aprobadosPeriodo: b.items.filter((it) => it.esApto).length,
        itemsPeriodo: b.items,
      };
    });
  }, [estadisticaAreaActual, leyFiltrada, granularidad, metrica]);

  // Datos para Gráfico Comparativo de las 9 áreas
  const datosComparativaAreas = useMemo(() => {
    const base = estadisticasPorArea.map((area) => ({
      id: area.info.id,
      sigla: area.info.sigla,
      nombre: area.info.nombre,
      valor: metrica === 'rendimiento' ? area.mediaPorcentaje : area.mediaPrecision,
      mediaPorcentaje: area.mediaPorcentaje,
      mediaPrecision: area.mediaPrecision,
      totalPruebas: area.totalPruebas,
      aprobados: area.aprobados,
      tasaAprobados: area.tasaAprobados,
      deltaTendencia: area.deltaTendencia,
      estadoDominio: area.estadoDominio,
      hex: area.hex,
    }));

    if (ordenComparativa === 'dominio_desc') {
      return [...base].sort((a, b) => {
        if (a.totalPruebas === 0 && b.totalPruebas > 0) return 1;
        if (b.totalPruebas === 0 && a.totalPruebas > 0) return -1;
        return b.valor - a.valor;
      });
    }
    if (ordenComparativa === 'refuerzo_asc') {
      return [...base].sort((a, b) => {
        if (a.totalPruebas === 0 && b.totalPruebas > 0) return 1;
        if (b.totalPruebas === 0 && a.totalPruebas > 0) return -1;
        return a.valor - b.valor;
      });
    }
    return base;
  }, [estadisticasPorArea, metrica, ordenComparativa]);

  const seleccionarArea = (id: 'todas' | CategoriaTemarioId) => {
    setAreaSeleccionada(id);
    setLeyFiltrada('todas');
  };

  const toggleAreaMulti = (id: CategoriaTemarioId) => {
    setAreasVisiblesMulti((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const activarTodasLasAreasConDatos = () => {
    const next = {} as Record<CategoriaTemarioId, boolean>;
    CATEGORIAS_TEMARIO_PROGRESO.forEach((c) => {
      next[c.id] = true;
    });
    setAreasVisiblesMulti(next);
  };

  const aislarSoloAreaEnMulti = (id: CategoriaTemarioId) => {
    seleccionarArea(id);
    setVista('evolucion');
  };

  const renderBadgeEstado = (estado: EstadisticaAreaTematica['estadoDominio']) => {
    if (estado === 'consolidada') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9.5px] font-black uppercase font-mono bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800">
          <i className="fa-solid fa-circle-check text-[8.5px]"></i>
          Consolidada
        </span>
      );
    }
    if (estado === 'en_progreso') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9.5px] font-black uppercase font-mono bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800">
          <i className="fa-solid fa-arrow-trend-up text-[8.5px]"></i>
          En progreso
        </span>
      );
    }
    if (estado === 'reforzar') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9.5px] font-black uppercase font-mono bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800">
          <i className="fa-solid fa-triangle-exclamation text-[8.5px]"></i>
          Reforzar
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9.5px] font-bold uppercase font-mono bg-slate-100 text-slate-500 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700">
        Sin pruebas
      </span>
    );
  };

  const CustomTooltipMulti = ({ active, payload, label }: any) => {
    if (!active || !payload || payload.length === 0) return null;
    const detallePeriodo = payload[0]?.payload?._detalle || {};
    const ordenados = [...payload].sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0));

    return (
      <div className="bg-slate-900 text-white p-3 rounded-xl shadow-xl border border-slate-700 text-xs font-mono space-y-2 max-w-xs">
        <div className="font-bold text-slate-200 pb-1 border-b border-slate-700 flex items-center justify-between gap-2">
          <span>{label}</span>
          <span className="text-[10px] text-slate-400">
            {metrica === 'rendimiento' ? '% Rendimiento' : '% Precisión'}
          </span>
        </div>
        <div className="space-y-1.5">
          {ordenados.map((entry: any) => {
            const cat = CATEGORIAS_TEMARIO_PROGRESO.find((c) => c.id === entry.dataKey);
            const infoDet = detallePeriodo[entry.dataKey];
            const val = Number(entry.value) || 0;
            return (
              <div key={entry.dataKey} className="flex items-center justify-between gap-3 text-[11px]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: entry.color }}
                  ></span>
                  <span className="truncate text-slate-200 font-sans font-semibold">
                    {cat?.sigla || entry.name}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className={`font-black ${val >= 50 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {val.toFixed(1)}%
                  </span>
                  {infoDet && (
                    <span className="text-[9.5px] text-slate-400">({infoDet.count}t)</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const CustomTooltipAreaUnica = ({ active, payload }: any) => {
    if (!active || !payload || payload.length === 0) return null;
    const item = payload[0]?.payload;
    if (!item) return null;

    if (item.esIndividual && item.prueba) {
      const p: RegistroPruebaTematica = item.prueba;
      return (
        <div className="bg-slate-900 text-white p-3.5 rounded-xl shadow-xl border border-slate-700 text-xs font-mono space-y-2 max-w-sm">
          <div className="font-bold text-slate-100 pb-1 border-b border-slate-700 flex items-center justify-between gap-2">
            <span className="truncate font-sans">{p.titulo}</span>
            <span
              className={`text-[9.5px] px-1.5 py-0.5 rounded font-black shrink-0 ${
                p.esApto
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
              }`}
            >
              {p.esApto ? '✓ APTO' : '✗ NO APTO'}
            </span>
          </div>
          <div className="text-[10px] text-slate-400 flex items-center justify-between">
            <span>{p.fechaCompleta}</span>
            <span>{p.tipo === 'supuesto' ? 'Supuesto práctico' : 'Test normativo'}</span>
          </div>
          <div className="grid grid-cols-2 gap-2 bg-slate-850 p-2 rounded-lg border border-slate-700/70">
            <div>
              <span className="text-[9.5px] text-slate-400 block">Rendimiento</span>
              <span className={`text-sm font-black ${p.esApto ? 'text-emerald-400' : 'text-rose-400'}`}>
                {p.porcentaje.toFixed(1)}%
              </span>
            </div>
            <div>
              <span className="text-[9.5px] text-slate-400 block">Nota (PD / PT)</span>
              <span className="text-xs font-bold text-slate-100">
                {p.pd.toFixed(2)} PD · {p.ptVisual.toFixed(1)}/{p.escalaPT}
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between text-[10.5px] bg-slate-800/70 px-2 py-1 rounded">
            <span className="text-emerald-400 font-bold">+{p.aciertos} ac.</span>
            <span className="text-rose-400 font-bold">-{p.fallos} fal.</span>
            <span className="text-slate-400">{p.blancos} bl.</span>
            <span className="text-indigo-300 font-bold">MM3: {item.mediaMovil}%</span>
          </div>
          {p.leyesDelArea.length > 0 && (
            <div className="text-[10px] text-slate-300 font-sans leading-snug pt-0.5 border-t border-slate-800">
              <span className="text-slate-400 font-mono">Leyes: </span>
              {p.leyesDelArea.slice(0, 3).join(', ')}
              {p.leyesDelArea.length > 3 ? ` +${p.leyesDelArea.length - 3}` : ''}
            </div>
          )}
          {onCargarExamen && (
            <div className="text-[9.5px] text-indigo-300 italic pt-0.5">
              Pulsa en el punto del gráfico para abrir y revisar este test
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="bg-slate-900 text-white p-3 rounded-xl shadow-xl border border-slate-700 text-xs font-mono space-y-1.5">
        <div className="font-bold text-slate-100 border-b border-slate-700 pb-1">{item.etiqueta}</div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-300">Media del periodo:</span>
          <span className={`font-black ${item.valor >= 50 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {item.valor}%
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-400">Media móvil (3 per.):</span>
          <span className="text-indigo-300 font-bold">{item.mediaMovil}%</span>
        </div>
        <div className="flex items-center justify-between gap-4 text-[10.5px] text-slate-400 pt-1 border-t border-slate-800">
          <span>Pruebas: {item.totalPruebasPeriodo}</span>
          <span className="text-emerald-400">Aptos: {item.aprobadosPeriodo}</span>
        </div>
      </div>
    );
  };

  const CustomTooltipComparativa = ({ active, payload }: any) => {
    if (!active || !payload || payload.length === 0) return null;
    const d = payload[0]?.payload;
    if (!d) return null;
    return (
      <div className="bg-slate-900 text-white p-3 rounded-xl shadow-xl border border-slate-700 text-xs font-mono space-y-1.5 max-w-xs">
        <div className="font-bold font-sans text-slate-100 border-b border-slate-700 pb-1">
          {d.sigla} · {d.nombre}
        </div>
        {d.totalPruebas === 0 ? (
          <div className="text-slate-400 italic font-sans text-[11px]">
            Aún no hay tests evaluados catalogados en esta área.
          </div>
        ) : (
          <>
            <div className="flex justify-between gap-4">
              <span className="text-slate-300">Rendimiento medio:</span>
              <span className={`font-black ${d.mediaPorcentaje >= 50 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {d.mediaPorcentaje.toFixed(1)}%
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-300">Precisión contestadas:</span>
              <span className="text-sky-300 font-bold">{d.mediaPrecision.toFixed(1)}%</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-400">Tests evaluados / Aptos:</span>
              <span className="text-slate-100 font-bold">
                {d.totalPruebas} ({d.aprobados} aptos · {d.tasaAprobados}%)
              </span>
            </div>
            {d.deltaTendencia !== null && (
              <div className="flex justify-between gap-4">
                <span className="text-slate-400">Evolución reciente:</span>
                <span className={`font-bold ${d.deltaTendencia >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {d.deltaTendencia >= 0 ? `+${d.deltaTendencia}%` : `${d.deltaTendencia}%`}
                </span>
              </div>
            )}
            <div className="text-[9.5px] text-indigo-300 italic pt-1 border-t border-slate-800 font-sans">
              Haz clic en la barra para ver su curva de evolución detallada
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="bg-white dark:bg-slate-800 border-2 border-indigo-200 dark:border-indigo-800/80 rounded-2xl p-5 shadow-md space-y-4">
      {/* CABECERA PRINCIPAL */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-700/80 pb-3.5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="h-8 w-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <i className="fa-solid fa-layer-group text-xs"></i>
            </div>
            <h3 className="font-black text-slate-900 dark:text-white text-base uppercase tracking-wider">
              3º Gráfico · Evolución por Áreas Temáticas C1 (Leyes e Informática)
            </h3>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
              {totalTestsCatalogadosUnicos} pruebas catalogadas · {areasConDatos.length}/9 áreas activas
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Seguimiento evolutivo de todos los tests y supuestos catalogados en cada uno de los 9 bloques normativos y de informática del temario C1 (escala unificada 0–100%, corte APTO en 50%).
          </p>
        </div>

        {/* Selector de las 3 Vistas */}
        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-700 self-start xl:self-center shrink-0">
          {[
            { id: 'evolucion', label: 'Evolución Temporal', icon: 'fa-chart-line' },
            { id: 'comparativa', label: 'Comparativa 9 Áreas', icon: 'fa-chart-bar' },
            { id: 'matriz', label: 'Matriz y Leyes', icon: 'fa-table-cells-large' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setVista(tab.id as any)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                vista === tab.id
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
              }`}
            >
              <i className={`fa-solid ${tab.icon} text-[10px]`}></i>
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* RESUMEN EJECUTIVO OPERATIVO (3 MICRO-TARJETAS) */}
      {areasConDatos.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {/* Área más fuerte */}
          <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[9.5px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400 font-mono block">
                <i className="fa-solid fa-trophy mr-1"></i>Área más sólida
              </span>
              <span className="text-xs font-black text-slate-900 dark:text-white truncate block mt-0.5">
                {resumenEjecutivo.masFuerte?.info.sigla}
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                {resumenEjecutivo.masFuerte?.totalPruebas} pruebas · {resumenEjecutivo.masFuerte?.tasaAprobados}% apto
              </span>
            </div>
            <button
              type="button"
              onClick={() => resumenEjecutivo.masFuerte && aislarSoloAreaEnMulti(resumenEjecutivo.masFuerte.info.id)}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-mono font-black text-xs shrink-0 cursor-pointer transition-colors"
              title="Ver curva evolutiva de esta área"
            >
              {resumenEjecutivo.masFuerte?.mediaPorcentaje.toFixed(1)}%
            </button>
          </div>

          {/* Área prioritaria de refuerzo */}
          <div className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/70 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[9.5px] font-black uppercase tracking-wider text-rose-700 dark:text-rose-400 font-mono block">
                <i className="fa-solid fa-bullseye mr-1"></i>Prioridad de refuerzo
              </span>
              <span className="text-xs font-black text-slate-900 dark:text-white truncate block mt-0.5">
                {resumenEjecutivo.prioridadRefuerzo?.info.sigla}
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                {resumenEjecutivo.prioridadRefuerzo?.totalPruebas} pruebas
                {resumenEjecutivo.sinEvaluarCount > 0
                  ? ` · ${resumenEjecutivo.sinEvaluarCount} áreas sin tests`
                  : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                resumenEjecutivo.prioridadRefuerzo &&
                aislarSoloAreaEnMulti(resumenEjecutivo.prioridadRefuerzo.info.id)
              }
              className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-mono font-black text-xs shrink-0 cursor-pointer transition-colors"
              title="Analizar evolución de esta área prioritaria"
            >
              {resumenEjecutivo.prioridadRefuerzo?.mediaPorcentaje.toFixed(1)}%
            </button>
          </div>

          {/* Mayor progresión */}
          <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/70 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[9.5px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-400 font-mono block">
                <i className="fa-solid fa-arrow-trend-up mr-1"></i>Mejor progresión reciente
              </span>
              {resumenEjecutivo.mejorProgresion ? (
                <>
                  <span className="text-xs font-black text-slate-900 dark:text-white truncate block mt-0.5">
                    {resumenEjecutivo.mejorProgresion.info.sigla}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                    Última: {resumenEjecutivo.mejorProgresion.ultimaPorcentaje.toFixed(1)}% ({resumenEjecutivo.mejorProgresion.totalPruebas} pruebas)
                  </span>
                </>
              ) : (
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                  Realiza ≥2 tests en un área para medir tendencia
                </span>
              )}
            </div>
            {resumenEjecutivo.mejorProgresion && resumenEjecutivo.mejorProgresion.deltaTendencia !== null && (
              <button
                type="button"
                onClick={() =>
                  resumenEjecutivo.mejorProgresion &&
                  aislarSoloAreaEnMulti(resumenEjecutivo.mejorProgresion.info.id)
                }
                className={`px-2.5 py-1.5 rounded-lg text-white font-mono font-black text-xs shrink-0 cursor-pointer transition-colors ${
                  resumenEjecutivo.mejorProgresion.deltaTendencia >= 0
                    ? 'bg-indigo-600 hover:bg-indigo-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
                title="Ver evolución de esta área"
              >
                {resumenEjecutivo.mejorProgresion.deltaTendencia >= 0
                  ? `+${resumenEjecutivo.mejorProgresion.deltaTendencia}%`
                  : `${resumenEjecutivo.mejorProgresion.deltaTendencia}%`}
              </button>
            )}
          </div>
        </div>
      )}

      {/* BARRA DE CONTROLES INTERACTIVOS */}
      <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/80 rounded-xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        {/* Selector de Área Temática (mismas 9 categorías del desplegable oficial C1) */}
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <span className="text-[10px] font-black uppercase font-mono text-slate-500 dark:text-slate-400 shrink-0">
            Área Temática:
          </span>
          <select
            value={areaSeleccionada}
            onChange={(e) => {
              seleccionarArea(e.target.value as any);
              if (vista === 'comparativa' && e.target.value !== 'todas') {
                setVista('evolucion');
              }
            }}
            className="flex-1 max-w-xl py-1.5 px-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-indigo-500"
          >
            <option value="todas">
              Todas las categorías temáticas C1 (Comparativa de las 9 áreas)
            </option>
            {estadisticasPorArea.map((area) => (
              <option key={area.info.id} value={area.info.id}>
                {area.info.sigla} · {area.info.nombre} ({area.totalPruebas}{' '}
                {area.totalPruebas === 1 ? 'test' : 'tests'}
                {area.totalPruebas > 0 ? ` · ${area.mediaPorcentaje.toFixed(1)}%` : ''})
              </option>
            ))}
          </select>
        </div>

        {/* Controles secundarios según vista */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Métrica */}
          <div className="flex items-center gap-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-0.5 text-[10.5px]">
            <button
              type="button"
              onClick={() => setMetrica('rendimiento')}
              className={`px-2 py-1 rounded-md font-bold cursor-pointer transition-colors ${
                metrica === 'rendimiento'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
              title="Rendimiento neto normalizado (0–100% con penalización -1/3 por fallo; corte APTO en 50%)"
            >
              % Nota Neta
            </button>
            <button
              type="button"
              onClick={() => setMetrica('precision')}
              className={`px-2 py-1 rounded-md font-bold cursor-pointer transition-colors ${
                metrica === 'precision'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
              title="Precisión sobre preguntas contestadas: Aciertos / (Aciertos + Fallos)"
            >
              % Precisión
            </button>
          </div>

          {/* Granularidad temporal (solo en Evolución) */}
          {vista === 'evolucion' && (
            <div className="flex items-center gap-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-0.5 text-[10.5px]">
              {[
                { id: 'prueba', label: areaSeleccionada === 'todas' ? 'Por Día' : 'Por Prueba' },
                { id: 'semanal', label: 'Semanal' },
                { id: 'mensual', label: 'Mensual' },
              ].map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGranularidad(g.id as any)}
                  className={`px-2 py-1 rounded-md font-bold cursor-pointer transition-colors ${
                    granularidad === g.id
                      ? 'bg-slate-800 dark:bg-white text-white dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          )}

          {/* Ordenación (solo en Comparativa) */}
          {vista === 'comparativa' && (
            <div className="flex items-center gap-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-0.5 text-[10.5px]">
              {[
                { id: 'temario', label: 'Orden Temario' },
                { id: 'dominio_desc', label: 'Mayor %' },
                { id: 'refuerzo_asc', label: 'Menor %' },
              ].map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setOrdenComparativa(o.id as any)}
                  className={`px-2 py-1 rounded-md font-bold cursor-pointer transition-colors ${
                    ordenComparativa === o.id
                      ? 'bg-slate-800 dark:bg-white text-white dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ESTADO VACÍO */}
      {totalTestsCatalogadosUnicos === 0 ? (
        <div className="py-12 px-4 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 space-y-2">
          <i className="fa-solid fa-chart-line text-3xl text-slate-300 dark:text-slate-600"></i>
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
            Aún no hay tests evaluados catalogados en las 9 áreas temáticas C1
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto">
            En cuanto completes tests o supuestos catalogados con sus leyes BOE o temas de informática (excluidos los marcados como «Test oficial» o «Supuesto oficial»), aquí aparecerá automáticamente tu curva evolutiva por área.
          </p>
        </div>
      ) : (
        <>
          {/* ========================================================== */}
          {/* VISTA 1: EVOLUCIÓN TEMPORAL (MULTI-ÁREA O DETALLE DE ÁREA) */}
          {/* ========================================================== */}
          {vista === 'evolucion' && (
            <div className="space-y-3">
              {areaSeleccionada === 'todas' ? (
                <>
                  {/* Chips interactivos para activar/desactivar líneas por área */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {estadisticasPorArea.map((area) => {
                        const tiene = area.totalPruebas > 0;
                        const activa = areasVisiblesMulti[area.info.id];
                        return (
                          <div
                            key={area.info.id}
                            className={`inline-flex items-center rounded-lg border text-[10.5px] font-bold transition-all ${
                              !tiene
                                ? 'bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 text-slate-400 opacity-55'
                                : activa
                                ? 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 shadow-2xs'
                                : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-400 line-through'
                            }`}
                          >
                            <button
                              type="button"
                              disabled={!tiene}
                              onClick={() => toggleAreaMulti(area.info.id)}
                              className="px-2 py-1 flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                              title={
                                tiene
                                  ? `${activa ? 'Ocultar' : 'Mostrar'} línea de ${area.info.nombre}`
                                  : `Sin pruebas evaluadas en ${area.info.nombre}`
                              }
                            >
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: tiene && activa ? area.hex : '#cbd5e1' }}
                              ></span>
                              <span>{area.info.sigla}</span>
                              <span className="font-mono text-[9.5px] opacity-75">
                                ({area.totalPruebas})
                              </span>
                            </button>
                            {tiene && (
                              <button
                                type="button"
                                onClick={() => aislarSoloAreaEnMulti(area.info.id)}
                                className="px-1.5 py-1 border-l border-slate-200 dark:border-slate-700 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 rounded-r-lg cursor-pointer"
                                title={`Aislar y ver detalle individual de ${area.info.sigla}`}
                              >
                                <i className="fa-solid fa-magnifying-glass-chart text-[9px]"></i>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={activarTodasLasAreasConDatos}
                      className="text-[10.5px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer shrink-0"
                    >
                      Mostrar todas
                    </button>
                  </div>

                  {/* Gráfico multi-línea */}
                  <div className="h-[340px] w-full bg-slate-50/50 dark:bg-slate-900/40 rounded-xl border border-slate-200/80 dark:border-slate-700/70 p-2 sm:p-3">
                    {datosEvolucionMultiArea.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-xs text-slate-400">
                        Activa al menos un área temática con pruebas para visualizar la evolución.
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                          data={datosEvolucionMultiArea}
                          margin={{ top: 14, right: 20, left: 0, bottom: 8 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.22} />
                          <XAxis
                            dataKey="etiqueta"
                            tick={{ fontSize: 10.5, fill: '#64748b', fontWeight: 700 }}
                            tickMargin={6}
                          />
                          <YAxis
                            domain={[0, 100]}
                            ticks={[0, 25, 50, 70, 100]}
                            tickFormatter={(v) => `${v}%`}
                            tick={{ fontSize: 10.5, fill: '#64748b', fontWeight: 700 }}
                            width={42}
                          />
                          <Tooltip content={<CustomTooltipMulti />} />
                          <ReferenceLine
                            y={50}
                            stroke="#e11d48"
                            strokeDasharray="5 5"
                            strokeWidth={1.6}
                            label={{
                              value: 'Corte APTO (50%)',
                              position: 'insideTopRight',
                              fill: '#e11d48',
                              fontSize: 10,
                              fontWeight: 800,
                            }}
                          />
                          <ReferenceLine
                            y={70}
                            stroke="#059669"
                            strokeDasharray="3 4"
                            strokeWidth={1.2}
                            label={{
                              value: 'Objetivo (70%)',
                              position: 'insideTopRight',
                              fill: '#059669',
                              fontSize: 10,
                              fontWeight: 700,
                            }}
                          />
                          {areasConDatos.map((area) =>
                            areasVisiblesMulti[area.info.id] ? (
                              <Line
                                key={area.info.id}
                                type="monotone"
                                dataKey={area.info.id}
                                name={area.info.sigla}
                                stroke={area.hex}
                                strokeWidth={2.4}
                                connectNulls
                                dot={{ r: 3.5, strokeWidth: 1.5, fill: '#fff', stroke: area.hex }}
                                activeDot={{ r: 6, strokeWidth: 2, fill: area.hex, stroke: '#fff' }}
                              />
                            ) : null
                          )}
                        </LineChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </>
              ) : (
                /* DETALLE DE EVOLUCIÓN PARA UN ÁREA TEMÁTICA CONCRETA */
                estadisticaAreaActual && (
                  <div className="space-y-3">
                    {/* Cabecera rápida del área seleccionada */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span
                          className="h-8 w-8 rounded-lg text-white flex items-center justify-center text-xs shrink-0"
                          style={{ backgroundColor: estadisticaAreaActual.hex }}
                        >
                          <i className={`fa-solid ${estadisticaAreaActual.info.icono}`}></i>
                        </span>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                              {estadisticaAreaActual.info.sigla} · {estadisticaAreaActual.info.nombre}
                            </span>
                            {renderBadgeEstado(estadisticaAreaActual.estadoDominio)}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 flex items-center gap-2.5 flex-wrap mt-0.5">
                            <span>
                              Media: <strong className="text-slate-800 dark:text-slate-100">{estadisticaAreaActual.mediaPorcentaje.toFixed(1)}%</strong>
                            </span>
                            <span>•</span>
                            <span>
                              Pruebas: <strong className="text-slate-800 dark:text-slate-100">{estadisticaAreaActual.totalPruebas}</strong> ({estadisticaAreaActual.aprobados} aptos)
                            </span>
                            <span>•</span>
                            <span>
                              Mejor: <strong className="text-emerald-600 dark:text-emerald-400">{estadisticaAreaActual.mejorPorcentaje.toFixed(1)}%</strong>
                            </span>
                            {estadisticaAreaActual.deltaTendencia !== null && (
                              <>
                                <span>•</span>
                                <span
                                  className={`font-black ${
                                    estadisticaAreaActual.deltaTendencia >= 0
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-rose-600 dark:text-rose-400'
                                  }`}
                                >
                                  Tendencia: {estadisticaAreaActual.deltaTendencia >= 0 ? '▲ +' : '▼ '}
                                  {estadisticaAreaActual.deltaTendencia}%
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {onFiltrarHistorialPorTematica && (
                          <button
                            type="button"
                            onClick={() => onFiltrarHistorialPorTematica(estadisticaAreaActual.info.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <i className="fa-solid fa-list-check text-[10px]"></i>
                            <span>Ver en Historial</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => seleccionarArea('todas')}
                          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[11px] font-bold cursor-pointer transition-colors"
                        >
                          ← Volver a las 9 áreas
                        </button>
                      </div>
                    </div>

                    {/* Filtro rápido por Ley concreta dentro del área */}
                    {estadisticaAreaActual.desgloseLeyes.length > 1 && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-black uppercase font-mono text-slate-400 mr-0.5">
                          Filtrar ley:
                        </span>
                        <button
                          type="button"
                          onClick={() => setLeyFiltrada('todas')}
                          className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold border cursor-pointer transition-colors ${
                            leyFiltrada === 'todas'
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                          }`}
                        >
                          Todas ({estadisticaAreaActual.totalPruebas})
                        </button>
                        {estadisticaAreaActual.desgloseLeyes.map((itemLey) => (
                          <button
                            key={itemLey.ley}
                            type="button"
                            onClick={() => setLeyFiltrada(itemLey.ley)}
                            className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold border cursor-pointer transition-colors ${
                              leyFiltrada === itemLey.ley
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                            }`}
                          >
                            {itemLey.ley}{' '}
                            <span className="font-mono opacity-75">
                              ({itemLey.totalPruebas} · {itemLey.mediaPorcentaje}%)
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Gráfico detallado con Área + Línea + Media Móvil (3) */}
                    {datosEvolucionAreaUnica.length === 0 ? (
                      <div className="py-10 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-400">
                        No hay pruebas evaluadas todavía en esta área temática.
                      </div>
                    ) : (
                      <div className="h-[320px] w-full bg-slate-50/50 dark:bg-slate-900/40 rounded-xl border border-slate-200/80 dark:border-slate-700/70 p-2 sm:p-3">
                        <ResponsiveContainer width="100%" height="100%">
                          <ComposedChart
                            data={datosEvolucionAreaUnica}
                            margin={{ top: 14, right: 20, left: 0, bottom: 8 }}
                          >
                            <defs>
                              <linearGradient id="gradAreaTematica" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={estadisticaAreaActual.hex} stopOpacity={0.28} />
                                <stop offset="95%" stopColor={estadisticaAreaActual.hex} stopOpacity={0.02} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.22} />
                            <XAxis
                              dataKey="etiqueta"
                              tick={{ fontSize: 10.5, fill: '#64748b', fontWeight: 700 }}
                              tickMargin={6}
                            />
                            <YAxis
                              domain={[0, 100]}
                              ticks={[0, 25, 50, 70, 100]}
                              tickFormatter={(v) => `${v}%`}
                              tick={{ fontSize: 10.5, fill: '#64748b', fontWeight: 700 }}
                              width={42}
                            />
                            <Tooltip content={<CustomTooltipAreaUnica />} />
                            <ReferenceLine
                              y={50}
                              stroke="#e11d48"
                              strokeDasharray="5 5"
                              strokeWidth={1.6}
                              label={{
                                value: 'Corte APTO (50%)',
                                position: 'insideTopRight',
                                fill: '#e11d48',
                                fontSize: 10,
                                fontWeight: 800,
                              }}
                            />
                            <ReferenceLine
                              y={70}
                              stroke="#059669"
                              strokeDasharray="3 4"
                              strokeWidth={1.2}
                              label={{
                                value: 'Consolidada (70%)',
                                position: 'insideTopRight',
                                fill: '#059669',
                                fontSize: 10,
                                fontWeight: 700,
                              }}
                            />
                            <Area
                              type="monotone"
                              dataKey="valor"
                              fill="url(#gradAreaTematica)"
                              stroke={estadisticaAreaActual.hex}
                              strokeWidth={2.5}
                              dot={(props: any) => {
                                const { cx, cy, payload } = props;
                                if (typeof cx !== 'number' || typeof cy !== 'number') return <g key={props.key} />;
                                const esAptoPunto = payload.esIndividual
                                  ? payload.prueba?.esApto
                                  : payload.valor >= 50;
                                const fill = esAptoPunto ? '#10b981' : '#f43f5e';
                                return (
                                  <circle
                                    key={props.key}
                                    cx={cx}
                                    cy={cy}
                                    r={5}
                                    fill={fill}
                                    stroke="#ffffff"
                                    strokeWidth={2}
                                    style={{ cursor: payload.esIndividual && onCargarExamen ? 'pointer' : 'default' }}
                                    onClick={() => {
                                      if (payload.esIndividual && payload.prueba?.examenRef && onCargarExamen) {
                                        onCargarExamen(payload.prueba.examenRef);
                                      }
                                    }}
                                  />
                                );
                              }}
                              activeDot={{ r: 7, stroke: '#fff', strokeWidth: 2 }}
                            />
                            <Line
                              type="monotone"
                              dataKey="mediaMovil"
                              name="Tendencia (Media móvil 3)"
                              stroke="#6366f1"
                              strokeWidth={2}
                              strokeDasharray="5 4"
                              dot={false}
                            />
                          </ComposedChart>
                        </ResponsiveContainer>
                      </div>
                    )}

                    {/* Desglose compacto de leyes dentro del área seleccionada */}
                    {estadisticaAreaActual.desgloseLeyes.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
                        {estadisticaAreaActual.desgloseLeyes.map((leyInfo) => (
                          <div
                            key={leyInfo.ley}
                            onClick={() =>
                              setLeyFiltrada((prev) => (prev === leyInfo.ley ? 'todas' : leyInfo.ley))
                            }
                            className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                              leyFiltrada === leyInfo.ley
                                ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-400 dark:border-indigo-600'
                                : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 hover:border-indigo-300'
                            }`}
                          >
                            <div className="min-w-0">
                              <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate block">
                                {leyInfo.ley}
                              </span>
                              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                {leyInfo.totalPruebas} {leyInfo.totalPruebas === 1 ? 'test' : 'tests'} · {leyInfo.aprobados} aptos
                              </span>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-md font-mono font-black text-xs shrink-0 border ${
                                leyInfo.mediaPorcentaje >= 70
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                                  : leyInfo.mediaPorcentaje >= 50
                                  ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                                  : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
                              }`}
                            >
                              {leyInfo.mediaPorcentaje.toFixed(1)}%
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              )}
            </div>
          )}

          {/* ========================================================== */}
          {/* VISTA 2: COMPARATIVA HORIZONTAL DE LAS 9 ÁREAS TEMÁTICAS   */}
          {/* ========================================================== */}
          {vista === 'comparativa' && (
            <div className="space-y-3">
              <div className="h-[380px] w-full bg-slate-50/50 dark:bg-slate-900/40 rounded-xl border border-slate-200/80 dark:border-slate-700/70 p-2 sm:p-3">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={datosComparativaAreas}
                    layout="vertical"
                    margin={{ top: 10, right: 32, left: 10, bottom: 10 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.22} horizontal={false} />
                    <XAxis
                      type="number"
                      domain={[0, 100]}
                      ticks={[0, 25, 50, 70, 100]}
                      tickFormatter={(v) => `${v}%`}
                      tick={{ fontSize: 10.5, fill: '#64748b', fontWeight: 700 }}
                    />
                    <YAxis
                      type="category"
                      dataKey="sigla"
                      width={165}
                      tick={{ fontSize: 10.5, fill: '#475569', fontWeight: 700 }}
                    />
                    <Tooltip content={<CustomTooltipComparativa />} />
                    <ReferenceLine
                      x={50}
                      stroke="#e11d48"
                      strokeDasharray="5 5"
                      strokeWidth={1.6}
                    />
                    <ReferenceLine
                      x={70}
                      stroke="#059669"
                      strokeDasharray="3 4"
                      strokeWidth={1.3}
                    />
                    <Bar
                      dataKey="valor"
                      radius={[0, 6, 6, 0]}
                      barSize={24}
                      onClick={(data: any) => {
                        if (data && data.id && data.totalPruebas > 0) {
                          aislarSoloAreaEnMulti(data.id);
                        }
                      }}
                    >
                      {datosComparativaAreas.map((entry) => {
                        const color =
                          entry.totalPruebas === 0
                            ? '#cbd5e1'
                            : entry.valor >= 70
                            ? '#10b981'
                            : entry.valor >= 50
                            ? '#f59e0b'
                            : '#f43f5e';
                        return (
                          <Cell
                            key={entry.id}
                            fill={color}
                            style={{ cursor: entry.totalPruebas > 0 ? 'pointer' : 'default' }}
                          />
                        );
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="flex items-center justify-between text-[10.5px] text-slate-500 dark:text-slate-400 flex-wrap gap-2 px-1">
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500"></span>
                    Consolidada (≥ 70%)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-500"></span>
                    En progreso (50% – 69,9%)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-rose-500"></span>
                    Prioridad refuerzo (&lt; 50%)
                  </span>
                </div>
                <span className="italic">
                  Haz clic sobre cualquier barra con datos para abrir su curva de evolución.
                </span>
              </div>
            </div>
          )}

          {/* ========================================================== */}
          {/* VISTA 3: MATRIZ DE DOMINIO DE LAS 9 ÁREAS Y SUS LEYES      */}
          {/* ========================================================== */}
          {vista === 'matriz' && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {estadisticasPorArea.map((area) => {
                const tiene = area.totalPruebas > 0;
                return (
                  <div
                    key={area.info.id}
                    className={`p-3.5 rounded-xl border transition-all flex flex-col justify-between gap-2.5 ${
                      tiene
                        ? 'bg-white dark:bg-slate-850 border-slate-200 dark:border-slate-700 hover:border-indigo-400 shadow-2xs'
                        : 'bg-slate-50/70 dark:bg-slate-900/40 border-dashed border-slate-200 dark:border-slate-700/80 opacity-75'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-7 w-7 rounded-lg text-white flex items-center justify-center text-[11px] shrink-0"
                            style={{ backgroundColor: tiene ? area.hex : '#94a3b8' }}
                          >
                            <i className={`fa-solid ${area.info.icono}`}></i>
                          </span>
                          <div className="min-w-0">
                            <h4 className="text-xs font-black text-slate-900 dark:text-white truncate">
                              {area.info.sigla}
                            </h4>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              {area.info.nombre}
                            </p>
                          </div>
                        </div>
                        {renderBadgeEstado(area.estadoDominio)}
                      </div>

                      {tiene ? (
                        <>
                          {/* Barra de progreso con marca de corte 50% */}
                          <div className="space-y-1">
                            <div className="flex items-baseline justify-between font-mono">
                              <span
                                className={`text-lg font-black ${
                                  area.mediaPorcentaje >= 70
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : area.mediaPorcentaje >= 50
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {area.mediaPorcentaje.toFixed(1)}%
                              </span>
                              <div className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                                <span>
                                  {area.totalPruebas} {area.totalPruebas === 1 ? 'test' : 'tests'} · {area.tasaAprobados}% apto
                                </span>
                                {area.deltaTendencia !== null && (
                                  <span
                                    className={`font-black ${
                                      area.deltaTendencia >= 0 ? 'text-emerald-600' : 'text-rose-600'
                                    }`}
                                  >
                                    {area.deltaTendencia >= 0 ? `▲+${area.deltaTendencia}%` : `▼${area.deltaTendencia}%`}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="relative h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-500"
                                style={{
                                  width: `${Math.min(100, area.mediaPorcentaje)}%`,
                                  backgroundColor:
                                    area.mediaPorcentaje >= 70
                                      ? '#10b981'
                                      : area.mediaPorcentaje >= 50
                                      ? '#f59e0b'
                                      : '#f43f5e',
                                }}
                              ></div>
                              <div
                                className="absolute top-0 bottom-0 w-0.5 bg-slate-900/50 dark:bg-white/60"
                                style={{ left: '50%' }}
                                title="Corte APTO (50%)"
                              ></div>
                            </div>
                            <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
                              <span>Última: {area.ultimaPorcentaje.toFixed(1)}%</span>
                              <span>Mejor: {area.mejorPorcentaje.toFixed(1)}%</span>
                              <span>Precisión: {area.mediaPrecision.toFixed(0)}%</span>
                            </div>
                          </div>

                          {/* Top leyes catalogadas en esta área */}
                          {area.desgloseLeyes.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-1">
                              {area.desgloseLeyes.slice(0, 3).map((l) => (
                                <span
                                  key={l.ley}
                                  className="text-[9.5px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 truncate max-w-full"
                                  title={`${l.ley}: ${l.totalPruebas} tests · Media ${l.mediaPorcentaje}%`}
                                >
                                  {l.ley} ·{' '}
                                  <strong
                                    className={
                                      l.mediaPorcentaje >= 50
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'text-rose-600 dark:text-rose-400'
                                    }
                                  >
                                    {l.mediaPorcentaje}%
                                  </strong>
                                </span>
                              ))}
                              {area.desgloseLeyes.length > 3 && (
                                <span className="text-[9.5px] font-mono text-slate-400 px-1 py-0.5">
                                  +{area.desgloseLeyes.length - 3} leyes
                                </span>
                              )}
                            </div>
                          )}
                        </>
                      ) : (
                        <p className="text-[11px] text-slate-400 italic py-2">
                          Sin tests evaluados catalogados en esta área todavía.
                        </p>
                      )}
                    </div>

                    {tiene && (
                      <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => aislarSoloAreaEnMulti(area.info.id)}
                          className="flex-1 py-1.5 px-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                        >
                          <i className="fa-solid fa-chart-line text-[9.5px]"></i>
                          <span>Ver evolución</span>
                        </button>
                        {onFiltrarHistorialPorTematica && (
                          <button
                            type="button"
                            onClick={() => onFiltrarHistorialPorTematica(area.info.id)}
                            className="py-1.5 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                            title="Abrir el Historial filtrado por esta área temática"
                          >
                            <i className="fa-solid fa-filter text-[9px]"></i>
                            <span>Historial</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};
