import React, { useState, useMemo, useEffect } from 'react';
import {
  BloqueCatalogoId,
  CodigoLeyCanonica,
  ExamenCompleto,
  CategoriaExamen,
  ConvocatoriaAmbito,
  PreguntaExamen,
  TipoPrueba,
  UsoModuloRegistrado,
} from '../types';
import {
  BLOQUES_CATALOGO_POR_ID,
  BLOQUES_OFICIALES_CATALOGO,
  CATALOGO_LEYES_MAESTRO,
  TEMAS_CATALOGO_MAESTRO,
} from '../constants/catalogoMaestroC1';
import { CatalogacionDosNivelesModal } from './CatalogacionDosNivelesModal';
import { GeneradorTestConfigurableModal } from './GeneradorTestConfigurableModal';
import { EXAMENES_PRECARGADOS_OFICIALES, PLANTILLA_JSON_EJEMPLO } from '../constants/boeData';
import {
  parsearTextoOArchivoJSON,
  exportarExamenAJSON,
  asegurarSeparacionYNormativaReserva,
  eliminarReservasYConvertirATodasOrdinarias,
  calcularResultadoExamenConReservas,
  normalizarMapaRespuestas,
  CATEGORIAS_EXAMEN_LISTA,
  CATEGORIAS_EXAMEN_INFO,
  AMBITOS_LISTA,
  AMBITOS_INFO,
  deducirCategoriaExamen,
  auditarExamenDesdeTexto,
  AuditoriaExamenImportado,
  esArchivoCopiaSeguridadIntegral,
  validarOpcionesIncompletasExamen,
  limpiarEtiquetasCitasResiduales,
  guardarArchivoConSelectorCarpeta,
  unificarExamenes,
  LIMITES_UNIFICACION,
  aNumeroRomano,
  construirTituloUnificacionPorDefecto,
  calcularNotaNetaModulo,
  calcularDiasDesdeFechaUso,
  formatearFechaCortaUso,
  obtenerUltimoUsoModulo,
} from '../utils/jsonExamHelper';
import {
  leerArchivoTextoOGzip,
} from '../utils/backupCompression';
import { SelectorLeyesEInformaticaModal } from './SelectorLeyesEInformaticaModal';
import {
  CATEGORIAS_TEMARIO_PROGRESO,
  CategoriaTemarioId,
  clasificarExamenEnCategoriasTemario,
  coincideBusquedaExamenConSeparacionOficial,
  esCatalogacionPruebaOficial,
  esNormaGenerica,
  ETIQUETA_CATALOGACION_SUPUESTO_OFICIAL,
  ETIQUETA_CATALOGACION_TEST_OFICIAL,
  obtenerLeyesNormalizadasDeExamen,
  obtenerNormaEfectivaDePregunta,
  resolverNormaYLeyesDePregunta,
} from '../utils/tematicaClassifier';
import {
  guardarPreferenciaModoMarcapasos,
  leerPreferenciaModoMarcapasos,
} from '../utils/marcapasosHelper';
import { ToggleModoMarcapasos } from './BarraMarcapasosExamen';

interface OfficialJsonImporterProps {
  onExamenCargado: (examen: ExamenCompleto) => void;
  onIniciarExamenInmediato?: (examen: ExamenCompleto) => void;
  examenesImportados: ExamenCompleto[];
  onEliminarExamen: (id: string, titulo?: string) => void;
  onCambiarCategoriaExamen?: (examenId: string, nuevaCategoria: CategoriaExamen) => void;
  onCambiarAmbitoExamen?: (examenId: string, nuevoAmbito: ConvocatoriaAmbito) => void;
  onCambiarLeyesExamen?: (examenId: string, nuevasLeyes: string[]) => void;
  onActualizarCatalogacionExamen?: (examenActualizado: ExamenCompleto) => void;
  onRenombrarExamen?: (examenId: string, tituloActual: string) => void;
  onToggleImportanteExamen?: (examenId: string) => void;
  onActualizarUsosModulo?: (examenId: string, nuevosUsos: UsoModuloRegistrado[]) => void;
  examenesEliminadosIds?: string[];
  historialPruebas?: ExamenCompleto[];
  onVerHistorialDeTest?: (testBaseId: string) => void;
  examenParaEditarRespuestas?: ExamenCompleto | null;
  onLimpiarExamenParaEditarRespuestas?: () => void;
  onGuardarRespuestasCorregidas?: (examenActualizado: ExamenCompleto) => void;
  onExportarExamenPDF?: (examen: ExamenCompleto) => void;
  onRestaurarCopiaSeguridad?: (rawText: string) => void;
}

function aplicarClavesTextoAPreguntas(
  preguntas: PreguntaExamen[],
  textoClaves: string
): { preguntasActualizadas: PreguntaExamen[]; totalAplicadas: number } {
  if (!textoClaves || !textoClaves.trim()) {
    return { preguntasActualizadas: preguntas, totalAplicadas: 0 };
  }

  const mapaOrdinarias = new Map<number, 'A' | 'B' | 'C' | 'D' | 'ANULADA'>();
  const mapaReservas = new Map<number, 'A' | 'B' | 'C' | 'D' | 'ANULADA'>();

  // Soportar formatos: "1.b", "1-b", "1: b", "1) b", "1 b", "R1.c", "Reserva 1: c", "15.ANULADA", "15.X"
  const regexReserva = /\b(?:R|RESERVA)\s*#?(\d{1,2})\s*[\.\-\:\)\s]+\s*(ANULADA|ANUL|NULA|X|[ABCD])\b/gi;
  let mRes: RegExpExecArray | null;
  while ((mRes = regexReserva.exec(textoClaves)) !== null) {
    const numR = parseInt(mRes[1], 10);
    const valRaw = mRes[2].toUpperCase();
    const valor: 'A' | 'B' | 'C' | 'D' | 'ANULADA' =
      valRaw === 'A' || valRaw === 'B' || valRaw === 'C' || valRaw === 'D' ? valRaw : 'ANULADA';
    if (numR >= 1 && numR <= 20) {
      mapaReservas.set(numR, valor);
    }
  }

  const textoSinReservas = textoClaves.replace(regexReserva, ' ');
  const regexOrd = /\b(\d{1,3})\s*(?:[\.\-\:\)]|\s+)\s*(ANULADA|ANUL|NULA|X|[ABCD])\b/gi;
  let mOrd: RegExpExecArray | null;
  while ((mOrd = regexOrd.exec(textoSinReservas)) !== null) {
    const num = parseInt(mOrd[1], 10);
    const valRaw = mOrd[2].toUpperCase();
    const valor: 'A' | 'B' | 'C' | 'D' | 'ANULADA' =
      valRaw === 'A' || valRaw === 'B' || valRaw === 'C' || valRaw === 'D' ? valRaw : 'ANULADA';
    if (num >= 1 && num <= 300) {
      mapaOrdinarias.set(num, valor);
    }
  }

  let totalAplicadas = 0;
  let contadorOrd = 0;
  let contadorRes = 0;

  const preguntasActualizadas = preguntas.map((p) => {
    let nuevaClave: 'A' | 'B' | 'C' | 'D' | 'ANULADA' | undefined;
    if (p.esReserva) {
      contadorRes++;
      const numR = p.numeroReserva || contadorRes;
      if (mapaReservas.has(numR)) {
        nuevaClave = mapaReservas.get(numR);
      } else if (mapaOrdinarias.has(p.id)) {
        nuevaClave = mapaOrdinarias.get(p.id);
      }
    } else {
      contadorOrd++;
      if (mapaOrdinarias.has(p.id)) {
        nuevaClave = mapaOrdinarias.get(p.id);
      } else if (mapaOrdinarias.has(contadorOrd)) {
        nuevaClave = mapaOrdinarias.get(contadorOrd);
      }
    }

    if (!nuevaClave) return p;
    totalAplicadas++;

    if (nuevaClave === 'ANULADA') {
      return {
        ...p,
        esAnulada: true,
      };
    }

    return {
      ...p,
      esAnulada: false,
      opciones: p.opciones.map((o) => ({
        ...o,
        esCorrecta: o.id === nuevaClave,
      })),
    };
  });

  return { preguntasActualizadas, totalAplicadas };
}

export const OfficialJsonImporter: React.FC<OfficialJsonImporterProps> = ({
  onExamenCargado,
  onIniciarExamenInmediato,
  examenesImportados,
  onEliminarExamen,
  onCambiarCategoriaExamen,
  onCambiarAmbitoExamen,
  onCambiarLeyesExamen,
  onActualizarCatalogacionExamen,
  onRenombrarExamen,
  onToggleImportanteExamen,
  onActualizarUsosModulo,
  examenesEliminadosIds = [],
  historialPruebas = [],
  onVerHistorialDeTest,
  examenParaEditarRespuestas,
  onLimpiarExamenParaEditarRespuestas,
  onGuardarRespuestasCorregidas,
  onExportarExamenPDF,
  onRestaurarCopiaSeguridad,
}) => {
  const [jsonText, setJsonText] = useState('');
  const [eliminarReservasSiNoConstan, setEliminarReservasSiNoConstan] = useState(false);
  const [forzarSinReservas, setForzarSinReservas] = useState(false);
  const [errorValidacion, setErrorValidacion] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);
  const [copiadoPlantilla, setCopiadoPlantilla] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [mostrarPlantilla, setMostrarPlantilla] = useState(false);
  const [examenEditando, setExamenEditando] = useState<ExamenCompleto | null>(null);
  const [examenEditandoLeyes, setExamenEditandoLeyes] = useState<ExamenCompleto | null>(null);
  const [mostrarSelectorLeyesImportacion, setMostrarSelectorLeyesImportacion] = useState(false);
  const [nuevoTitulo, setNuevoTitulo] = useState('');
  const [plantillaRapidaImportacion, setPlantillaRapidaImportacion] = useState('');
  const [modoMarcapasosBanco, setModoMarcapasosBanco] = useState<boolean>(() =>
    leerPreferenciaModoMarcapasos()
  );

  const toggleModoMarcapasosBanco = (nuevoValor: boolean) => {
    setModoMarcapasosBanco(nuevoValor);
    guardarPreferenciaModoMarcapasos(nuevoValor);
  };
  const [avisoPlantillaImportacion, setAvisoPlantillaImportacion] = useState<string | null>(null);

  // Estado del Editor de Respuestas Correctas (accesible desde Importación y desde Historial)
  const [editorRespuestas, setEditorRespuestas] = useState<{
    examenOriginal: ExamenCompleto;
    preguntasEditadas: PreguntaExamen[];
    intentoReferencia: ExamenCompleto | null;
    origenAcceso: 'banco' | 'historial';
    filtro: 'todas' | 'falladas_intento' | 'modificadas' | 'reservas_anuladas';
    busqueda: string;
    plantillaRapida: string;
    feedback: string | null;
  } | null>(null);

  // Estado del proceso guiado de importación y auditoría
  const [modalImportacion, setModalImportacion] = useState<{
    fase: 'procesando' | 'auditado';
    auditoria: AuditoriaExamenImportado;
    pasoActual: number;
    tituloEditado: string;
    categoriaSeleccionada: CategoriaExamen;
    ambitoSeleccionado: ConvocatoriaAmbito;
    leyesSeleccionadas: string[];
    mostrarPreguntas: boolean;
  } | null>(null);

  const timerProcesoRef = React.useRef<NodeJS.Timeout[]>([]);

  const limpiarTimers = () => {
    timerProcesoRef.current.forEach((t) => clearTimeout(t));
    timerProcesoRef.current = [];
  };

  // Estados de vista, búsqueda, filtrado y ordenación
  const [vistaBanco, setVistaBanco] = useState<'listado' | 'tarjetas'>('listado');
  const [busqueda, setBusqueda] = useState('');
  const [filtroCategoria, setFiltroCategoria] = useState<'todos' | CategoriaExamen>('todos');
  const [filtroAmbito, setFiltroAmbito] = useState<'todos' | ConvocatoriaAmbito>('todos');
  const [filtroBloqueTematico, setFiltroBloqueTematico] = useState<'todos' | CategoriaTemarioId>('todos');
  const [filtroLeyBanco, setFiltroLeyBanco] = useState<'todas' | string>('todas');
  const [soloImportantes, setSoloImportantes] = useState(false);
  // Filtros rápidos combinables encima de la tabla
  const [filtroFormatoExtension, setFiltroFormatoExtension] = useState<'todos' | 'modulos_5p' | 'especificos_10p' | 'transversales_20p'>('todos');
  const [filtroBloqueLeyRapido, setFiltroBloqueLeyRapido] = useState<'todas' | 'lpac_lrjsp' | 'lcsp' | 'trebep_rrhh' | 'lgp' | 'otras'>('todas');
  // Filtros canónicos de 2 niveles (Catálogo Maestro C1: Bloque B1-B6/CAM, Ley canónica, Tema oficial)
  const [filtroBloqueCanonico, setFiltroBloqueCanonico] = useState<'todos' | BloqueCatalogoId>('todos');
  const [filtroLeyCanonica, setFiltroLeyCanonica] = useState<'todas' | CodigoLeyCanonica>('todas');
  const [filtroTemaCanonico, setFiltroTemaCanonico] = useState<'todos' | string>('todos');
  const [examenCatalogandoDosNiveles, setExamenCatalogandoDosNiveles] = useState<ExamenCompleto | null>(null);
  const [mostrarGeneradorTest70, setMostrarGeneradorTest70] = useState(false);
  const [columnaOrden, setColumnaOrden] = useState<'fecha' | 'peor_nota' | 'titulo' | 'categoria' | 'ambito' | 'preguntas'>('fecha');
  const [direccionOrden, setDireccionOrden] = useState<'asc' | 'desc'>('desc');
  const [paginaActual, setPaginaActual] = useState(1);
  const REGISTROS_POR_PAGINA = 10;

  // Estados para «Unificar exámenes» (Supuestos máx. 20+5 res. | Tests máx. 70+5 res., reservas opcionales)
  const [modoUnificar, setModoUnificar] = useState(false);
  const [tipoUnificar, setTipoUnificar] = useState<TipoPrueba>('supuesto');
  const [filtrarPorTipoEnUnificacion, setFiltrarPorTipoEnUnificacion] = useState(true);
  const [incluirReservasUnificacion, setIncluirReservasUnificacion] = useState(true);
  const [idsParaUnificar, setIdsParaUnificar] = useState<string[]>([]);
  const [modalUnificar, setModalUnificar] = useState<{
    idsOrdenados: string[];
    tipo: TipoPrueba;
    titulo: string;
    tituloEditadoManualmente: boolean;
    incluirReservas: boolean;
  } | null>(null);

  // Trazabilidad de módulos usados (control informativo del banco + filtro rápido)
  const [filtroUsoModulo, setFiltroUsoModulo] = useState<'todos' | 'sin_usar' | 'usados' | 'reciclables_14d'>('todos');
  const [moduloGestionUsosId, setModuloGestionUsosId] = useState<string | null>(null);
  const [editandoUsoId, setEditandoUsoId] = useState<string | null>(null);
  const [usoReferencia, setUsoReferencia] = useState('');
  const [usoFecha, setUsoFecha] = useState(() => new Date().toISOString().split('T')[0]);
  const [usoAciertos, setUsoAciertos] = useState<string>('0');
  const [usoFallos, setUsoFallos] = useState<string>('0');
  const [usoBlancos, setUsoBlancos] = useState<string>('0');
  const [usoTotalPreguntas, setUsoTotalPreguntas] = useState<string>('5');
  const [usoModoNotaDirecta, setUsoModoNotaDirecta] = useState(false);
  const [usoNotaDirecta, setUsoNotaDirecta] = useState<string>('');
  const [usoComentario, setUsoComentario] = useState('');

  const procesarTextoJSON = (texto: string) => {
    setErrorValidacion(null);
    setMensajeExito(null);
    limpiarTimers();

    if (!texto || texto.trim().length < 20) {
      setErrorValidacion('El archivo o texto está vacío o no contiene suficientes caracteres para un examen.');
      return;
    }

    const pareceCopiaSeguridad =
      esArchivoCopiaSeguridadIntegral(texto) ||
      texto.slice(0, 600).includes('"copia_seguridad_simulador_c1"');

    if (pareceCopiaSeguridad && onRestaurarCopiaSeguridad) {
      try {
        onRestaurarCopiaSeguridad(texto);
        setJsonText('');
        setMensajeExito(
          '¡Archivo detectado como Copia de Seguridad! Se han importado y guardado en IndexedDB tus exámenes, historial, dudas y enlaces.'
        );
      } catch (err: any) {
        setErrorValidacion(
          err?.message || 'Archivo corrupto o incompleto: no se pudo restaurar la copia de seguridad.'
        );
      }
      return;
    }

    try {
      const auditoria = auditarExamenDesdeTexto(texto, {
        eliminarReservasSiNoConstan,
        forzarSinReservas,
      });

      // Inicializar el modal en fase de procesamiento visual
      setModalImportacion({
        fase: 'procesando',
        auditoria,
        pasoActual: 1,
        tituloEditado: auditoria.examen.titulo,
        categoriaSeleccionada: auditoria.categoriaSugerida,
        ambitoSeleccionado: auditoria.ambitoDetectado,
        leyesSeleccionadas: auditoria.examen.leyesBOEAplicadas || [],
        mostrarPreguntas: false,
      });

      // Secuencia de animación de análisis por etapas
      const t1 = setTimeout(() => {
        setModalImportacion((prev) => (prev ? { ...prev, pasoActual: 2 } : null));
      }, 250);

      const t2 = setTimeout(() => {
        setModalImportacion((prev) => (prev ? { ...prev, pasoActual: 3 } : null));
      }, 500);

      const t3 = setTimeout(() => {
        setModalImportacion((prev) => (prev ? { ...prev, pasoActual: 4 } : null));
      }, 750);

      const t4 = setTimeout(() => {
        setModalImportacion((prev) => (prev ? { ...prev, fase: 'auditado', mostrarPreguntas: true } : null));
      }, 1000);

      timerProcesoRef.current = [t1, t2, t3, t4];
    } catch (err: any) {
      setErrorValidacion(
        `Error al interpretar el examen: ${err.message || 'Formato no reconocido'}. Verifica que las preguntas tengan formato "1.a pregunta." u opciones "a), b), c) y d)".`
      );
    }
  };

  // Cambiar opción correcta de una pregunta dentro del modal de importación
  const cambiarOpcionCorrectaEnImportacion = (preguntaIdx: number, nuevaLetra: 'A' | 'B' | 'C' | 'D') => {
    setModalImportacion((prev) => {
      if (!prev) return null;
      const nuevasPreguntas = prev.auditoria.examen.preguntas.map((p, idx) => {
        if (idx !== preguntaIdx) return p;
        return {
          ...p,
          esAnulada: false,
          opciones: p.opciones.map((o) => ({
            ...o,
            esCorrecta: o.id === nuevaLetra,
          })),
        };
      });
      const nuevasClaves = nuevasPreguntas.map((p, i) => {
        const corr = p.opciones.find((o) => o.esCorrecta)?.id || 'A';
        return { num: p.esReserva ? 100 + (p.numeroReserva || i + 1) : p.id, letra: corr };
      });
      return {
        ...prev,
        auditoria: {
          ...prev.auditoria,
          totalClavesPlantilla: nuevasPreguntas.length,
          porcentajePlantillaEmparejada: 100,
          clavesMuestra: nuevasClaves,
          examen: {
            ...prev.auditoria.examen,
            preguntas: nuevasPreguntas,
          },
        },
      };
    });
  };

  const toggleAnuladaEnImportacion = (preguntaIdx: number) => {
    setModalImportacion((prev) => {
      if (!prev) return null;
      const nuevasPreguntas = prev.auditoria.examen.preguntas.map((p, idx) => {
        if (idx !== preguntaIdx) return p;
        return {
          ...p,
          esAnulada: !p.esAnulada,
        };
      });
      return {
        ...prev,
        auditoria: {
          ...prev.auditoria,
          examen: {
            ...prev.auditoria.examen,
            preguntas: nuevasPreguntas,
          },
        },
      };
    });
  };

  // Editar el texto de una opción incompleta o truncada directamente en el modal de importación
  const editarTextoOpcionEnImportacion = (
    preguntaIdx: number,
    opcionId: 'A' | 'B' | 'C' | 'D',
    nuevoTexto: string
  ) => {
    setModalImportacion((prev) => {
      if (!prev) return null;
      const nuevasPreguntas = prev.auditoria.examen.preguntas.map((p, idx) => {
        if (idx !== preguntaIdx) return p;
        return {
          ...p,
          opciones: p.opciones.map((o) => (o.id === opcionId ? { ...o, texto: nuevoTexto } : o)),
        };
      });
      return {
        ...prev,
        auditoria: {
          ...prev.auditoria,
          alertasOpcionesIncompletas: validarOpcionesIncompletasExamen(nuevasPreguntas),
          examen: {
            ...prev.auditoria.examen,
            preguntas: nuevasPreguntas,
          },
        },
      };
    });
  };

  const handleAplicarPlantillaRapidaEnImportacion = () => {
    if (!modalImportacion || !plantillaRapidaImportacion.trim()) return;
    const { preguntasActualizadas, totalAplicadas } = aplicarClavesTextoAPreguntas(
      modalImportacion.auditoria.examen.preguntas,
      plantillaRapidaImportacion
    );
    if (totalAplicadas === 0) {
      setAvisoPlantillaImportacion('No se detectaron claves con formato válido (ej: 1.b, 2.a, R1.c).');
      return;
    }
    const nuevasClaves = preguntasActualizadas.map((p, i) => {
      const corr = p.opciones.find((o) => o.esCorrecta)?.id || 'A';
      return { num: p.esReserva ? 100 + (p.numeroReserva || i + 1) : p.id, letra: corr };
    });
    setModalImportacion((prev) =>
      prev
        ? {
            ...prev,
            auditoria: {
              ...prev.auditoria,
              totalClavesPlantilla: preguntasActualizadas.length,
              porcentajePlantillaEmparejada: 100,
              clavesMuestra: nuevasClaves,
              examen: {
                ...prev.auditoria.examen,
                preguntas: preguntasActualizadas,
              },
            },
          }
        : null
    );
    setAvisoPlantillaImportacion(`¡Se han actualizado ${totalAplicadas} respuestas correctas en la importación!`);
    setPlantillaRapidaImportacion('');
  };

  // Abrir el Editor de Respuestas Correctas para un examen del Banco o venido desde el Historial
  const abrirEditorRespuestas = (examen: ExamenCompleto, origen: 'banco' | 'historial' = 'banco') => {
    const baseId = examen.testBaseId || examen.id.replace(/-intento-\d+$/, '');
    const intentosRelacionados = (historialPruebas || []).filter(
      (h) =>
        (h.id === examen.id ||
          h.id === baseId ||
          h.testBaseId === baseId ||
          h.testBaseId === examen.id) &&
        Boolean(h.resultado)
    );
    const intentoRef = examen.resultado
      ? examen
      : intentosRelacionados.length > 0
      ? intentosRelacionados[0]
      : null;

    const preguntasClonadas: PreguntaExamen[] = examen.preguntas.map((p) => ({
      ...p,
      opciones: p.opciones.map((o) => ({ ...o })),
    }));

    setEditorRespuestas({
      examenOriginal: examen,
      preguntasEditadas: preguntasClonadas,
      intentoReferencia: intentoRef,
      origenAcceso: origen,
      filtro: 'todas',
      busqueda: '',
      plantillaRapida: '',
      feedback: null,
    });
  };

  useEffect(() => {
    if (examenParaEditarRespuestas) {
      abrirEditorRespuestas(examenParaEditarRespuestas, 'historial');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      onLimpiarExamenParaEditarRespuestas?.();
    }
  }, [examenParaEditarRespuestas]);

  const cambiarOpcionCorrectaEnEditor = (preguntaIdx: number, nuevaLetra: 'A' | 'B' | 'C' | 'D') => {
    setEditorRespuestas((prev) => {
      if (!prev) return null;
      const nuevas = prev.preguntasEditadas.map((p, idx) => {
        if (idx !== preguntaIdx) return p;
        return {
          ...p,
          esAnulada: false,
          opciones: p.opciones.map((o) => ({
            ...o,
            esCorrecta: o.id === nuevaLetra,
          })),
        };
      });
      return {
        ...prev,
        preguntasEditadas: nuevas,
        feedback: null,
      };
    });
  };

  const toggleAnuladaEnEditor = (preguntaIdx: number) => {
    setEditorRespuestas((prev) => {
      if (!prev) return null;
      const nuevas = prev.preguntasEditadas.map((p, idx) => {
        if (idx !== preguntaIdx) return p;
        return {
          ...p,
          esAnulada: !p.esAnulada,
        };
      });
      return {
        ...prev,
        preguntasEditadas: nuevas,
        feedback: null,
      };
    });
  };

  const editarTextoOpcionEnEditor = (
    preguntaIdx: number,
    opcionId: 'A' | 'B' | 'C' | 'D',
    nuevoTexto: string
  ) => {
    setEditorRespuestas((prev) => {
      if (!prev) return null;
      const nuevas = prev.preguntasEditadas.map((p, idx) => {
        if (idx !== preguntaIdx) return p;
        return {
          ...p,
          opciones: p.opciones.map((o) =>
            o.id === opcionId ? { ...o, texto: nuevoTexto } : o
          ),
        };
      });
      return {
        ...prev,
        preguntasEditadas: nuevas,
        feedback: null,
      };
    });
  };

  const editarEnunciadoEnEditor = (preguntaIdx: number, nuevoEnunciado: string) => {
    setEditorRespuestas((prev) => {
      if (!prev) return null;
      const nuevas = prev.preguntasEditadas.map((p, idx) => {
        if (idx !== preguntaIdx) return p;
        return {
          ...p,
          enunciado: nuevoEnunciado,
        };
      });
      return {
        ...prev,
        preguntasEditadas: nuevas,
        feedback: null,
      };
    });
  };

  const handleAplicarPlantillaRapidaEnEditor = () => {
    if (!editorRespuestas || !editorRespuestas.plantillaRapida.trim()) return;
    const { preguntasActualizadas, totalAplicadas } = aplicarClavesTextoAPreguntas(
      editorRespuestas.preguntasEditadas,
      editorRespuestas.plantillaRapida
    );
    if (totalAplicadas === 0) {
      setEditorRespuestas((prev) =>
        prev
          ? {
              ...prev,
              feedback: 'No se reconocieron claves con formato 1.b, 2.a, R1.c o 15.ANULADA.',
            }
          : null
      );
      return;
    }
    setEditorRespuestas((prev) =>
      prev
        ? {
            ...prev,
            preguntasEditadas: preguntasActualizadas,
            plantillaRapida: '',
            feedback: `¡Aplicadas ${totalAplicadas} respuestas correctas en la plantilla! Revisa la previsualización de nota y pulsa Guardar.`,
          }
        : null
    );
  };

  const handleGuardarCambiosEditorRespuestas = () => {
    if (!editorRespuestas) return;
    const examenActualizado: ExamenCompleto = {
      ...editorRespuestas.examenOriginal,
      preguntas: editorRespuestas.preguntasEditadas,
    };

    if (onGuardarRespuestasCorregidas) {
      onGuardarRespuestasCorregidas(examenActualizado);
    } else {
      onExamenCargado(examenActualizado);
    }

    setMensajeExito(
      `¡Plantilla de respuestas actualizada en "${examenActualizado.titulo}"! Se han recalculado automáticamente las respuestas y notas de los intentos realizados.`
    );
    setEditorRespuestas(null);
  };

  const construirExamenImportadoConLeyes = (): ExamenCompleto | null => {
    if (!modalImportacion) return null;
    const { auditoria, tituloEditado, categoriaSeleccionada, ambitoSeleccionado, leyesSeleccionadas } = modalImportacion;
    const tituloFinal = tituloEditado.trim() || auditoria.examen.titulo;
    const leyesFinales =
      leyesSeleccionadas && leyesSeleccionadas.length > 0
        ? leyesSeleccionadas
        : (auditoria.examen.leyesBOEAplicadas || []).filter((l) => !esNormaGenerica(l));

    const catalogadoComoTestOficial = leyesFinales.some(
      (l) => l === ETIQUETA_CATALOGACION_TEST_OFICIAL
    );
    const catalogadoComoSupuestoOficial = leyesFinales.some(
      (l) => l === ETIQUETA_CATALOGACION_SUPUESTO_OFICIAL
    );
    const categoriaFinal: CategoriaExamen = catalogadoComoTestOficial
      ? 'test_oficial'
      : catalogadoComoSupuestoOficial
      ? 'supuesto_oficial'
      : categoriaSeleccionada;

    const leyesParaPreguntas = leyesFinales.filter((l) => !esCatalogacionPruebaOficial(l));

    const examenBase: ExamenCompleto = {
      ...auditoria.examen,
      titulo: tituloFinal,
      categoria: categoriaFinal,
      ambito: ambitoSeleccionado,
      leyesBOEAplicadas: leyesFinales.length > 0 ? leyesFinales : auditoria.examen.leyesBOEAplicadas || [],
    };

    const preguntasEnriquecidas = examenBase.preguntas.map((p) => {
      const opcionesLimpias = p.opciones.map((o) => ({
        ...o,
        texto: limpiarEtiquetasCitasResiduales(o.texto),
        explicacion: o.explicacion ? limpiarEtiquetasCitasResiduales(o.explicacion) : o.explicacion,
      }));
      const pLimpia: PreguntaExamen = {
        ...p,
        enunciado: limpiarEtiquetasCitasResiduales(p.enunciado),
        opciones: opcionesLimpias,
      };
      const resolucionNorma = resolverNormaYLeyesDePregunta(pLimpia, tituloFinal, leyesParaPreguntas);
      const nuevaNorma = !esNormaGenerica(resolucionNorma.norma)
        ? resolucionNorma.norma
        : obtenerNormaEfectivaDePregunta(pLimpia, examenBase);
      const leyesPreguntaFinales =
        resolucionNorma.leyesRelacionadas.length > 0
          ? resolucionNorma.leyesRelacionadas
          : !esNormaGenerica(nuevaNorma)
          ? [nuevaNorma]
          : leyesParaPreguntas.length === 1
          ? leyesParaPreguntas
          : undefined;
      return {
        ...pLimpia,
        leyesRelacionadas: leyesPreguntaFinales,
        justificacionLegal: {
          ...(p.justificacionLegal || { articulo: 'Precepto aplicable', fundamento: '' }),
          norma: nuevaNorma,
          codigoBOE:
            resolucionNorma.codigoBOE !== 'BOE-A'
              ? resolucionNorma.codigoBOE
              : p.justificacionLegal?.codigoBOE || 'BOE-A',
          urlBOE:
            resolucionNorma.urlBOE !== 'https://www.boe.es'
              ? resolucionNorma.urlBOE
              : p.justificacionLegal?.urlBOE || 'https://www.boe.es',
        },
      };
    });

    return {
      ...examenBase,
      preguntas: preguntasEnriquecidas,
    };
  };

  const confirmarGuardarEnBanco = () => {
    if (!modalImportacion) return;
    try {
      const examenFinal = construirExamenImportadoConLeyes();
      if (examenFinal) {
        onExamenCargado(examenFinal);
        setMensajeExito(
          `¡Examen "${examenFinal.titulo}" guardado exitosamente en tu banco de pruebas con categoría "${CATEGORIAS_EXAMEN_INFO[examenFinal.categoria || 'test_oficial'].label}"!`
        );
      }
    } catch (err: any) {
      console.error('Error al confirmar guardado en banco:', err);
    } finally {
      setModalImportacion(null);
      setJsonText('');
    }
  };

  const confirmarYComenzarTest = () => {
    if (!modalImportacion) return;
    try {
      const examenFinal = construirExamenImportadoConLeyes();
      if (examenFinal) {
        if (onIniciarExamenInmediato) {
          onIniciarExamenInmediato(examenFinal);
        } else {
          onExamenCargado(examenFinal);
        }
      }
    } catch (err: any) {
      console.error('Error al confirmar e iniciar test:', err);
    } finally {
      setModalImportacion(null);
      setJsonText('');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    void leerArchivoTextoOGzip(file)
      .then((texto) => {
        procesarTextoJSON(texto);
      })
      .catch((err: any) => {
        setErrorValidacion(err?.message || 'Archivo corrupto o incompleto.');
      });
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    if (
      !lowerName.endsWith('.json') &&
      !lowerName.endsWith('.json.gz') &&
      !lowerName.endsWith('.gz') &&
      !lowerName.endsWith('.txt')
    ) {
      setErrorValidacion('Por favor, arrastra un archivo con extensión .json, .json.gz o .txt.');
      return;
    }

    void leerArchivoTextoOGzip(file)
      .then((texto) => {
        procesarTextoJSON(texto);
      })
      .catch((err: any) => {
        setErrorValidacion(err?.message || 'Archivo corrupto o incompleto.');
      });
  };

  const cargarExamenPrecargado = (examen: ExamenCompleto) => {
    const normalizado = asegurarSeparacionYNormativaReserva(examen);
    if (onIniciarExamenInmediato) {
      onIniciarExamenInmediato(normalizado);
    } else {
      onExamenCargado(normalizado);
    }
  };

  const descargarPlantilla = () => {
    const jsonCompacto = JSON.stringify(PLANTILLA_JSON_EJEMPLO);
    void guardarArchivoConSelectorCarpeta(
      jsonCompacto,
      'plantilla_examen_oficial.json',
      'application/json',
      '.json',
      'Plantilla de Examen Oficial en JSON'
    );
  };

  // Unificar exámenes precargados con los guardados/importados (excluyendo los expresamente eliminados por el usuario)
  const todosLosExamenes = useMemo(() => {
    const map = new Map<string, ExamenCompleto>();
    EXAMENES_PRECARGADOS_OFICIALES.forEach((ex) => {
      if (!examenesEliminadosIds.includes(ex.id)) {
        map.set(ex.id, ex);
      }
    });
    examenesImportados.forEach((ex) => {
      if (!examenesEliminadosIds.includes(ex.id)) {
        map.set(ex.id, ex);
      }
    });
    return Array.from(map.values());
  }, [examenesImportados, examenesEliminadosIds]);

  // Conteos por categoría
  const conteoPorCategoria = useMemo(() => {
    const counts: Record<string, number> = {
      todos: todosLosExamenes.length,
      test_oficial: 0,
      test_academia: 0,
      test_ia: 0,
      supuesto_oficial: 0,
      supuesto_academia: 0,
      supuesto_ia: 0,
    };
    todosLosExamenes.forEach((ex) => {
      const cat = ex.categoria || deducirCategoriaExamen(ex.tipo, ex.origen);
      if (counts[cat] !== undefined) counts[cat]++;
    });
    return counts;
  }, [todosLosExamenes]);

  const conteoImportantesBanco = useMemo(
    () => todosLosExamenes.filter((ex) => Boolean(ex.importante)).length,
    [todosLosExamenes]
  );

  // Catálogo dinámico de leyes / normas presentes en los exámenes del banco
  const leyesDisponiblesBanco = useMemo(() => {
    const setLeyes = new Set<string>();
    todosLosExamenes.forEach((ex) => {
      obtenerLeyesNormalizadasDeExamen(ex).forEach((l) => setLeyes.add(l));
    });
    return Array.from(setLeyes).sort((a, b) => a.localeCompare(b));
  }, [todosLosExamenes]);

  const totalSupuestosEnBanco = useMemo(
    () => todosLosExamenes.filter((ex) => ex.tipo === 'supuesto').length,
    [todosLosExamenes]
  );

  const totalTestsEnBanco = useMemo(
    () => todosLosExamenes.filter((ex) => ex.tipo !== 'supuesto').length,
    [todosLosExamenes]
  );

  const puedeIniciarUnificacion = totalSupuestosEnBanco >= 2 || totalTestsEnBanco >= 2;
  const limitesUnificacionActual = LIMITES_UNIFICACION[tipoUnificar];

  const examenesSeleccionadosUnificar = useMemo(
    () =>
      idsParaUnificar
        .map((id) => todosLosExamenes.find((ex) => ex.id === id))
        .filter(
          (ex): ex is ExamenCompleto =>
            Boolean(ex && (ex.tipo === 'supuesto' ? 'supuesto' : 'unitario') === tipoUnificar)
        ),
    [idsParaUnificar, todosLosExamenes, tipoUnificar]
  );

  const resumenSeleccionUnificar = useMemo(() => {
    const totalOrd = examenesSeleccionadosUnificar.reduce(
      (acc, ex) => acc + ex.preguntas.filter((p) => !p.esReserva).length,
      0
    );
    const totalResRaw = examenesSeleccionadosUnificar.reduce(
      (acc, ex) => acc + ex.preguntas.filter((p) => p.esReserva).length,
      0
    );
    const totalResEfectivas = incluirReservasUnificacion ? totalResRaw : 0;
    const excedeOrd = totalOrd > limitesUnificacionActual.maxOrdinarias;
    const excedeRes = totalResEfectivas > limitesUnificacionActual.maxReservas;
    return {
      totalOrd,
      totalResRaw,
      totalResEfectivas,
      excedeOrd,
      excedeRes,
      esValido: examenesSeleccionadosUnificar.length >= 2 && !excedeOrd && !excedeRes,
    };
  }, [examenesSeleccionadosUnificar, incluirReservasUnificacion, limitesUnificacionActual]);

  useEffect(() => {
    if (idsParaUnificar.length === 0) return;
    const validos = idsParaUnificar.filter((id) =>
      todosLosExamenes.some(
        (ex) => ex.id === id && (ex.tipo === 'supuesto' ? 'supuesto' : 'unitario') === tipoUnificar
      )
    );
    if (validos.length !== idsParaUnificar.length) {
      setIdsParaUnificar(validos);
    }
  }, [todosLosExamenes, idsParaUnificar, tipoUnificar]);

  const evaluarMotivoBloqueoUnificar = (examen: ExamenCompleto): string | null => {
    const tipoEx: TipoPrueba = examen.tipo === 'supuesto' ? 'supuesto' : 'unitario';
    if (tipoEx !== tipoUnificar) {
      return `Solo puedes combinar ${limitesUnificacionActual.etiquetaPlural} en este modo.`;
    }
    if (idsParaUnificar.includes(examen.id)) return null;

    const ordEx = examen.preguntas.filter((p) => !p.esReserva).length;
    const resEx = examen.preguntas.filter((p) => p.esReserva).length;

    if (resumenSeleccionUnificar.totalOrd + ordEx > limitesUnificacionActual.maxOrdinarias) {
      return `Superaría el máximo de ${limitesUnificacionActual.maxOrdinarias} preguntas ordinarias (${resumenSeleccionUnificar.totalOrd} + ${ordEx} = ${resumenSeleccionUnificar.totalOrd + ordEx}).`;
    }
    if (
      incluirReservasUnificacion &&
      resumenSeleccionUnificar.totalResRaw + resEx > limitesUnificacionActual.maxReservas
    ) {
      return `Superaría el máximo de ${limitesUnificacionActual.maxReservas} preguntas de reserva (${resumenSeleccionUnificar.totalResRaw} + ${resEx} = ${resumenSeleccionUnificar.totalResRaw + resEx}). Puedes desmarcar «Incluir reservas» si deseas unificarlo sin reservas.`;
    }
    return null;
  };

  const toggleModoUnificar = () => {
    if (modoUnificar) {
      setModoUnificar(false);
      setIdsParaUnificar([]);
      setModalUnificar(null);
      setFiltroUsoModulo('todos');
      return;
    }
    let tipoInicial: TipoPrueba = 'supuesto';
    if (filtroCategoria !== 'todos') {
      tipoInicial = filtroCategoria.startsWith('supuesto_') ? 'supuesto' : 'unitario';
    } else if (totalSupuestosEnBanco < 2 && totalTestsEnBanco >= 2) {
      tipoInicial = 'unitario';
    }
    setModoUnificar(true);
    setTipoUnificar(tipoInicial);
    setFiltrarPorTipoEnUnificacion(true);
    setIncluirReservasUnificacion(true);
    setIdsParaUnificar([]);
    setModalUnificar(null);
    if (
      filtroCategoria !== 'todos' &&
      ((tipoInicial === 'supuesto' && filtroCategoria.startsWith('test_')) ||
        (tipoInicial === 'unitario' && filtroCategoria.startsWith('supuesto_')))
    ) {
      setFiltroCategoria('todos');
    }
    setPaginaActual(1);
  };

  const cambiarTipoUnificar = (nuevoTipo: TipoPrueba) => {
    if (nuevoTipo === tipoUnificar) return;
    setTipoUnificar(nuevoTipo);
    setIdsParaUnificar([]);
    setModalUnificar(null);
    if (
      filtroCategoria !== 'todos' &&
      ((nuevoTipo === 'supuesto' && filtroCategoria.startsWith('test_')) ||
        (nuevoTipo === 'unitario' && filtroCategoria.startsWith('supuesto_')))
    ) {
      setFiltroCategoria('todos');
    }
    setPaginaActual(1);
  };

  const toggleSeleccionExamenUnificar = (examenId: string) => {
    const examen = todosLosExamenes.find((ex) => ex.id === examenId);
    if (!examen) return;
    const tipoEx: TipoPrueba = examen.tipo === 'supuesto' ? 'supuesto' : 'unitario';
    if (tipoEx !== tipoUnificar) return;

    setIdsParaUnificar((prev) => {
      if (prev.includes(examenId)) {
        return prev.filter((id) => id !== examenId);
      }
      if (evaluarMotivoBloqueoUnificar(examen)) {
        return prev;
      }
      return [...prev, examenId];
    });
  };

  const abrirModalUnificar = () => {
    if (!resumenSeleccionUnificar.esValido) return;
    setModalUnificar({
      idsOrdenados: examenesSeleccionadosUnificar.map((ex) => ex.id),
      tipo: tipoUnificar,
      titulo: construirTituloUnificacionPorDefecto(examenesSeleccionadosUnificar, tipoUnificar),
      tituloEditadoManualmente: false,
      incluirReservas: incluirReservasUnificacion,
    });
  };

  const moverOrdenModalUnificar = (indice: number, direccion: -1 | 1) => {
    setModalUnificar((prev) => {
      if (!prev) return prev;
      const destino = indice + direccion;
      if (destino < 0 || destino >= prev.idsOrdenados.length) return prev;
      const nuevosIds = [...prev.idsOrdenados];
      [nuevosIds[indice], nuevosIds[destino]] = [nuevosIds[destino], nuevosIds[indice]];
      const nuevosObjs = nuevosIds
        .map((id) => todosLosExamenes.find((ex) => ex.id === id))
        .filter((ex): ex is ExamenCompleto => Boolean(ex));
      const tituloActualizado = !prev.tituloEditadoManualmente
        ? construirTituloUnificacionPorDefecto(nuevosObjs, prev.tipo)
        : prev.titulo;
      return {
        ...prev,
        idsOrdenados: nuevosIds,
        titulo: tituloActualizado,
      };
    });
  };

  const confirmarUnificarExamenes = () => {
    if (!modalUnificar) return;
    const examenesOrdenados = modalUnificar.idsOrdenados
      .map((id) => todosLosExamenes.find((ex) => ex.id === id))
      .filter((ex): ex is ExamenCompleto => Boolean(ex));

    if (examenesOrdenados.length < 2) {
      setErrorValidacion('No se pudieron localizar los exámenes seleccionados en el banco.');
      setModalUnificar(null);
      return;
    }

    try {
      const nuevoExamen = unificarExamenes(examenesOrdenados, {
        tituloPersonalizado: modalUnificar.titulo,
        incluirReservas: modalUnificar.incluirReservas,
      });
      const totalOrd = nuevoExamen.preguntas.filter((p) => !p.esReserva).length;
      const totalRes = nuevoExamen.preguntas.filter((p) => p.esReserva).length;
      const etiquetaTipo = modalUnificar.tipo === 'supuesto' ? 'Supuesto' : 'Test';

      onExamenCargado(nuevoExamen);
      setErrorValidacion(null);
      setMensajeExito(
        `${etiquetaTipo} unificado «${nuevoExamen.titulo}» creado en el Banco de Exámenes (${totalOrd} preguntas ordinarias${
          totalRes > 0 ? ` + ${totalRes} de reserva` : ', sin preguntas de reserva'
        }). Todos los exámenes originales permanecen intactos.`
      );
      setModalUnificar(null);
      setModoUnificar(false);
      setIdsParaUnificar([]);
      setPaginaActual(1);
    } catch (err: any) {
      setErrorValidacion(err?.message || 'No se pudieron unificar los exámenes seleccionados.');
    }
  };

  // --- Helpers visuales, clasificación rápida y trazabilidad del listado ---
  const obtenerTotalOrdinariasExamen = (ex: ExamenCompleto): number => {
    const ord = ex.preguntas.filter((p) => !p.esReserva).length;
    return ord > 0 ? ord : ex.preguntas.length;
  };

  const esSupuestoTransversal = (ex: ExamenCompleto): boolean => {
    const totalOrd = obtenerTotalOrdinariasExamen(ex);
    return (
      ex.id.startsWith('SUP-UNIF') ||
      Boolean(ex.modulosOrigen && ex.modulosOrigen.length > 0) ||
      (totalOrd >= 16 && /===\s*PARTE\b/i.test(ex.contextoCaso || ''))
    );
  };

  const contarBloquesTransversal = (ex: ExamenCompleto): number => {
    if (Array.isArray(ex.modulosOrigen) && ex.modulosOrigen.length > 0) {
      return ex.modulosOrigen.length;
    }
    const matches = (ex.contextoCaso || '').match(/===\s*PARTE\s+[IVXLCDM\d]+/gi);
    return matches ? matches.length : 0;
  };

  const clasificarBloqueLeyTexto = (texto: string): 'lpac_lrjsp' | 'lcsp' | 'trebep_rrhh' | 'lgp' | 'otras' => {
    const t = (texto || '').toLowerCase();
    if (/\b(lpac|lpacap|39\/2015|lrjsp|40\/2015|procedimiento administrativo com[uú]n|r[eé]gimen jur[ií]dico del sector p[uú]blico)\b/i.test(t)) {
      return 'lpac_lrjsp';
    }
    if (/\b(lcsp|9\/2017|contratos del sector p[uú]blico|contrataci[oó]n p[uú]blica|contrato menor|licitaci[oó]n)\b/i.test(t)) {
      return 'lcsp';
    }
    if (/\b(trebep|ebep|5\/2015|rd\s*364|364\/1995|rd\s*365|365\/1995|funci[oó]n p[uú]blica|rrhh|recursos humanos|situaciones administrativas|permisos|incompatibilidades|personal funcionario)\b/i.test(t)) {
      return 'trebep_rrhh';
    }
    if (/\b(lgp|47\/2003|orden\s*1\/0?2\/1996|1 de febrero de 1996|ley general presupuestaria|presupuest|gasto p[uú]blico|cr[eé]ditos presupuestarios|adok|operaci[oó]n contable)\b/i.test(t)) {
      return 'lgp';
    }
    return 'otras';
  };

  const coincideBloqueLeyExamen = (
    ex: ExamenCompleto,
    bloque: 'todas' | 'lpac_lrjsp' | 'lcsp' | 'trebep_rrhh' | 'lgp' | 'otras'
  ): boolean => {
    if (bloque === 'todas') return true;
    const leyes = [
      ...(ex.leyesBOEAplicadas || []),
      ...obtenerLeyesNormalizadasDeExamen(ex).filter((l) => !esCatalogacionPruebaOficial(l)),
    ];
    const textoCombinado = `${leyes.join(' | ')} | ${ex.titulo || ''}`;
    const detectados = new Set<'lpac_lrjsp' | 'lcsp' | 'trebep_rrhh' | 'lgp'>();
    if (/\b(lpac|lpacap|39\/2015|lrjsp|40\/2015|procedimiento administrativo|r[eé]gimen jur[ií]dico)\b/i.test(textoCombinado)) {
      detectados.add('lpac_lrjsp');
    }
    if (/\b(lcsp|9\/2017|contrat|licitaci[oó]n)\b/i.test(textoCombinado)) {
      detectados.add('lcsp');
    }
    if (/\b(trebep|ebep|5\/2015|rd\s*364|364\/1995|rd\s*365|365\/1995|rrhh|funci[oó]n p[uú]blica|personal|situaciones administrativas)\b/i.test(textoCombinado)) {
      detectados.add('trebep_rrhh');
    }
    if (/\b(lgp|47\/2003|orden\s*1\/0?2\/1996|1 de febrero de 1996|presupuest|gasto p[uú]blico|adok|contabilidad)\b/i.test(textoCombinado)) {
      detectados.add('lgp');
    }
    if (bloque === 'otras') {
      return detectados.size === 0;
    }
    return detectados.has(bloque);
  };

  const obtenerEstiloPildoraLeyBOE = (ley: string): string => {
    const bloque = clasificarBloqueLeyTexto(ley);
    switch (bloque) {
      case 'lpac_lrjsp':
        return 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800';
      case 'lcsp':
        return 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800';
      case 'trebep_rrhh':
        return 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800';
      case 'lgp':
        return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800';
      default:
        return 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-600';
    }
  };

  const limpiarTituloVisualBanco = (titulo: string): string => {
    const limpio = (titulo || '').replace(/^\s*SUPUESTO\s+PR[ÁA]CTICO\s*[:\-–—]?\s*/i, '').trim();
    return limpio || titulo;
  };

  const obtenerMiniEtiquetaFormato = (ex: ExamenCompleto): { texto: string; clases: string; title: string } => {
    const totalOrd = obtenerTotalOrdinariasExamen(ex);
    if (esSupuestoTransversal(ex)) {
      return {
        texto: `${totalOrd}p`,
        clases: 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700',
        title: `Transversal unificado (${totalOrd} preguntas ordinarias)`,
      };
    }
    if (totalOrd <= 5) {
      return {
        texto: `${totalOrd}p`,
        clases: 'bg-sky-50 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
        title: `Módulo corto (${totalOrd} preguntas ordinarias)`,
      };
    }
    if (totalOrd <= 15) {
      return {
        texto: `${totalOrd}p`,
        clases: 'bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
        title: `Supuesto/Test específico (${totalOrd} preguntas ordinarias)`,
      };
    }
    return {
      texto: `${totalOrd}p`,
      clases: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700',
      title: `${totalOrd} preguntas ordinarias`,
    };
  };

  const obtenerEtiquetaCortaCategoria = (cat: CategoriaExamen): string => {
    switch (cat) {
      case 'test_ia':
        return 'IA';
      case 'supuesto_ia':
        return 'Aleatorio';
      case 'test_academia':
      case 'supuesto_academia':
        return 'Academia';
      case 'test_oficial':
      case 'supuesto_oficial':
        return 'Oficial';
      default:
        return 'Test';
    }
  };

  const obtenerEtiquetaCortaAmbito = (ambito: ConvocatoriaAmbito): string => {
    if (ambito === 'AGE') return 'AGE C1';
    if (ambito === 'CAM') return 'CAM C1';
    return 'Ambos';
  };

  const obtenerRatioNotaOrdenacion = (ex: ExamenCompleto): number => {
    const ultimoUso = obtenerUltimoUsoModulo(ex);
    const totalOrd = obtenerTotalOrdinariasExamen(ex) || 1;
    if (ultimoUso) {
      const denom = ultimoUso.totalPreguntas > 0 ? ultimoUso.totalPreguntas : totalOrd;
      return ultimoUso.notaNeta / denom;
    }
    const intentos = (historialPruebas || []).filter((h) => h.testBaseId === ex.id || h.id === ex.id);
    if (intentos.length > 0) {
      const mejorPD = Math.max(...intentos.map((i) => Number(i.resultado?.puntuacionDirecta ?? 0)));
      return mejorPD / totalOrd;
    }
    return Number.POSITIVE_INFINITY; // Sin nota evaluada al final
  };

  const extraerTimestampDeId = (id: string): number => {
    const m = (id || '').match(/(\d{13})/);
    return m ? Number(m[1]) : 0;
  };

  // Filtrado y ordenación
  const examenesFiltradosYOrdenados = useMemo(() => {
    let lista = [...todosLosExamenes];

    // 0. Modo unificar exámenes (mostrar solo el tipo seleccionado si está activado el filtro rápido)
    if (modoUnificar && filtrarPorTipoEnUnificacion) {
      lista = lista.filter(
        (ex) => (ex.tipo === 'supuesto' ? 'supuesto' : 'unitario') === tipoUnificar
      );
    }

    // 1. Búsqueda por texto (con separación estricta entre pruebas oficiales y tests por leyes/temas)
    if (busqueda.trim()) {
      lista = lista.filter((ex) => coincideBusquedaExamenConSeparacionOficial(ex, busqueda));
    }

    // 2. Filtro de Categoría
    if (filtroCategoria !== 'todos') {
      lista = lista.filter((ex) => {
        const cat = ex.categoria || deducirCategoriaExamen(ex.tipo, ex.origen);
        return cat === filtroCategoria;
      });
    }

    // 3. Filtro de Ámbito
    if (filtroAmbito !== 'todos') {
      lista = lista.filter((ex) => ex.ambito === filtroAmbito);
    }

    // 4. Filtro de Bloque Temático / Informática
    if (filtroBloqueTematico !== 'todos') {
      lista = lista.filter((ex) =>
        clasificarExamenEnCategoriasTemario(ex).includes(filtroBloqueTematico)
      );
    }

    // 5. Filtro de Ley / Norma BOE o Informática
    if (filtroLeyBanco !== 'todas') {
      lista = lista.filter((ex) =>
        obtenerLeyesNormalizadasDeExamen(ex).includes(filtroLeyBanco)
      );
    }

    // 5B. Filtro Solo Importantes / Destacados (★)
    if (soloImportantes) {
      lista = lista.filter((ex) => Boolean(ex.importante));
    }

    // 5C. Filtro rápido de Formato / Extensión
    if (filtroFormatoExtension !== 'todos') {
      lista = lista.filter((ex) => {
        const totalOrd = obtenerTotalOrdinariasExamen(ex);
        const esTransv = ex.id.startsWith('SUP-UNIF') || totalOrd >= 16;
        if (filtroFormatoExtension === 'transversales_20p') return esTransv;
        if (filtroFormatoExtension === 'modulos_5p') return !esTransv && totalOrd <= 5;
        if (filtroFormatoExtension === 'especificos_10p') return !esTransv && totalOrd >= 6 && totalOrd <= 15;
        return true;
      });
    }

    // 5D. Filtro rápido de Bloque / Ley (LPAC/LRJSP, LCSP, TREBEP/RRHH, LGP, Otras)
    if (filtroBloqueLeyRapido !== 'todas') {
      lista = lista.filter((ex) => coincideBloqueLeyExamen(ex, filtroBloqueLeyRapido));
    }

    // 5D-2. Filtros canónicos 2 niveles (Catálogo Maestro C1: Bloque, Ley canónica, Tema oficial)
    if (filtroBloqueCanonico !== 'todos') {
      lista = lista.filter(
        (ex) =>
          ex.bloque === filtroBloqueCanonico ||
          (ex.bloquesIncluidos || []).includes(filtroBloqueCanonico) ||
          (ex.preguntas || []).some((p) => p.bloque === filtroBloqueCanonico)
      );
    }
    if (filtroLeyCanonica !== 'todas') {
      lista = lista.filter(
        (ex) =>
          ex.leyPrincipal === filtroLeyCanonica ||
          (ex.leyesCanonicas || []).includes(filtroLeyCanonica) ||
          (ex.preguntas || []).some(
            (p) =>
              p.ley === filtroLeyCanonica ||
              (p.leyesSecundarias || []).includes(filtroLeyCanonica)
          )
      );
    }
    if (filtroTemaCanonico !== 'todos') {
      lista = lista.filter(
        (ex) =>
          ex.temaId === filtroTemaCanonico ||
          (ex.temasVinculados || []).includes(filtroTemaCanonico) ||
          (ex.preguntas || []).some((p) => p.temaId === filtroTemaCanonico)
      );
    }

    // 5E. Filtro de trazabilidad de uso de módulos (Todos / Sin usar / Usados / Reciclables >=14d)
    if (filtroUsoModulo === 'sin_usar') {
      lista = lista.filter(
        (ex) => !esSupuestoTransversal(ex) && (!ex.usosRegistrados || ex.usosRegistrados.length === 0)
      );
    } else if (filtroUsoModulo === 'usados') {
      lista = lista.filter((ex) => Boolean(ex.usosRegistrados && ex.usosRegistrados.length > 0));
    } else if (filtroUsoModulo === 'reciclables_14d') {
      lista = lista.filter((ex) => {
        const ultimo = obtenerUltimoUsoModulo(ex);
        if (!ultimo) return false;
        const dias = calcularDiasDesdeFechaUso(ultimo.fecha);
        return dias !== null && dias >= 14;
      });
    }

    // 6. Ordenación
    lista.sort((a, b) => {
      if (columnaOrden === 'peor_nota') {
        const rA = obtenerRatioNotaOrdenacion(a);
        const rB = obtenerRatioNotaOrdenacion(b);
        if (rA !== rB) {
          return direccionOrden === 'asc' ? rA - rB : rB - rA;
        }
        return (b.fecha || '').localeCompare(a.fecha || '');
      }

      if (columnaOrden === 'fecha') {
        const fA = a.fecha || '';
        const fB = b.fecha || '';
        if (fA !== fB) {
          return direccionOrden === 'desc' ? fB.localeCompare(fA) : fA.localeCompare(fB);
        }
        const tsA = extraerTimestampDeId(a.id);
        const tsB = extraerTimestampDeId(b.id);
        if (tsA !== tsB) {
          return direccionOrden === 'desc' ? tsB - tsA : tsA - tsB;
        }
        return a.titulo.localeCompare(b.titulo);
      }

      let valA: any = '';
      let valB: any = '';
      switch (columnaOrden) {
        case 'titulo':
          valA = limpiarTituloVisualBanco(a.titulo).toLowerCase();
          valB = limpiarTituloVisualBanco(b.titulo).toLowerCase();
          break;
        case 'categoria': {
          const catA = a.categoria || deducirCategoriaExamen(a.tipo, a.origen);
          const catB = b.categoria || deducirCategoriaExamen(b.tipo, b.origen);
          valA = obtenerEtiquetaCortaCategoria(catA);
          valB = obtenerEtiquetaCortaCategoria(catB);
          break;
        }
        case 'ambito':
          valA = a.ambito;
          valB = b.ambito;
          break;
        case 'preguntas':
          valA = obtenerTotalOrdinariasExamen(a);
          valB = obtenerTotalOrdinariasExamen(b);
          break;
      }
      if (valA < valB) return direccionOrden === 'asc' ? -1 : 1;
      if (valA > valB) return direccionOrden === 'asc' ? 1 : -1;
      return 0;
    });

    return lista;
  }, [todosLosExamenes, historialPruebas, modoUnificar, tipoUnificar, filtrarPorTipoEnUnificacion, busqueda, filtroCategoria, filtroAmbito, filtroBloqueTematico, filtroLeyBanco, soloImportantes, filtroFormatoExtension, filtroBloqueLeyRapido, filtroBloqueCanonico, filtroLeyCanonica, filtroTemaCanonico, filtroUsoModulo, columnaOrden, direccionOrden]);

  const conteoUsoUnificar = useMemo(() => {
    const base =
      modoUnificar && filtrarPorTipoEnUnificacion
        ? todosLosExamenes.filter(
            (ex) => (ex.tipo === 'supuesto' ? 'supuesto' : 'unitario') === tipoUnificar
          )
        : todosLosExamenes;
    const usados = base.filter((ex) => Boolean(ex.usosRegistrados && ex.usosRegistrados.length > 0)).length;
    const sinUsar = base.filter(
      (ex) => !esSupuestoTransversal(ex) && (!ex.usosRegistrados || ex.usosRegistrados.length === 0)
    ).length;
    const reciclables = base.filter((ex) => {
      const ultimo = obtenerUltimoUsoModulo(ex);
      if (!ultimo) return false;
      const dias = calcularDiasDesdeFechaUso(ultimo.fecha);
      return dias !== null && dias >= 14;
    }).length;
    return {
      todos: base.length,
      sinUsar,
      usados,
      reciclables,
    };
  }, [todosLosExamenes, modoUnificar, filtrarPorTipoEnUnificacion, tipoUnificar]);

  const moduloGestionUsos = useMemo(
    () => (moduloGestionUsosId ? todosLosExamenes.find((ex) => ex.id === moduloGestionUsosId) || null : null),
    [moduloGestionUsosId, todosLosExamenes]
  );

  const resetFormularioUsoManual = (examenObjetivo?: ExamenCompleto | null) => {
    setEditandoUsoId(null);
    setUsoReferencia('');
    setUsoFecha(new Date().toISOString().split('T')[0]);
    setUsoAciertos('0');
    setUsoFallos('0');
    setUsoBlancos('0');
    const totalOrd = examenObjetivo ? obtenerTotalOrdinariasExamen(examenObjetivo) : 5;
    setUsoTotalPreguntas(String(totalOrd));
    setUsoModoNotaDirecta(false);
    setUsoNotaDirecta('');
    setUsoComentario('');
  };

  const abrirModalUsosModulo = (examenObjetivo: ExamenCompleto) => {
    setModuloGestionUsosId(examenObjetivo.id);
    resetFormularioUsoManual(examenObjetivo);
  };

  const iniciarEdicionUsoManual = (uso: UsoModuloRegistrado, examenObjetivo?: ExamenCompleto | null) => {
    const totalOrdReal = examenObjetivo ? obtenerTotalOrdinariasExamen(examenObjetivo) : 0;
    setEditandoUsoId(uso.id);
    setUsoReferencia(uso.referencia || '');
    setUsoFecha(uso.fecha || new Date().toISOString().split('T')[0]);
    setUsoAciertos(String(uso.aciertos ?? 0));
    setUsoFallos(String(uso.fallos ?? 0));
    setUsoBlancos(String(uso.blancos ?? 0));
    setUsoTotalPreguntas(String(uso.totalPreguntas || totalOrdReal || 5));
    const notaCalculada = calcularNotaNetaModulo(uso.aciertos ?? 0, uso.fallos ?? 0);
    const difiereNota = Math.abs(notaCalculada - (uso.notaNeta ?? 0)) > 0.015;
    setUsoModoNotaDirecta(difiereNota);
    setUsoNotaDirecta(difiereNota ? String(uso.notaNeta) : '');
    setUsoComentario(uso.comentario || '');
  };

  const guardarUsoManualModulo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!moduloGestionUsos || !onActualizarUsosModulo) return;

    const aciertos = Math.max(0, Math.round(Number(usoAciertos) || 0));
    const fallos = Math.max(0, Math.round(Number(usoFallos) || 0));
    const blancos = Math.max(0, Math.round(Number(usoBlancos) || 0));
    const totalOrdModulo = obtenerTotalOrdinariasExamen(moduloGestionUsos);
    const totalIngresado = Math.round(Number(usoTotalPreguntas) || 0);
    // Siempre priorizar el total real del módulo por defecto (nunca un valor fijo 10)
    const totalPreguntas = totalIngresado > 0 ? totalIngresado : totalOrdModulo;
    const notaDirectaParsed = Number(String(usoNotaDirecta).replace(',', '.'));
    const notaNeta =
      usoModoNotaDirecta && Number.isFinite(notaDirectaParsed)
        ? Number(notaDirectaParsed.toFixed(2))
        : calcularNotaNetaModulo(aciertos, fallos);

    const referenciaLimpia = usoReferencia.trim() || 'Repaso manual';
    const fechaLimpia = usoFecha.trim() || new Date().toISOString().split('T')[0];
    const comentarioLimpio = usoComentario.trim();

    const actuales = Array.isArray(moduloGestionUsos.usosRegistrados)
      ? moduloGestionUsos.usosRegistrados
      : [];
    const previo = editandoUsoId ? actuales.find((u) => u.id === editandoUsoId) : undefined;

    const nuevoRegistro: UsoModuloRegistrado = {
      id: editandoUsoId || `uso-manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      origen: previo?.origen || 'manual',
      referencia: referenciaLimpia,
      fecha: fechaLimpia,
      aciertos,
      fallos,
      blancos,
      notaNeta,
      totalPreguntas,
      ...(comentarioLimpio ? { comentario: comentarioLimpio } : {}),
    };

    const actualizados = editandoUsoId
      ? actuales.map((u) => (u.id === editandoUsoId ? nuevoRegistro : u))
      : [...actuales, nuevoRegistro];

    onActualizarUsosModulo(moduloGestionUsos.id, actualizados);
    resetFormularioUsoManual(moduloGestionUsos);
  };

  const corregirDenominadorUsoModulo = (usoId: string, nuevoTotalPreguntas: number) => {
    if (!moduloGestionUsos || !onActualizarUsosModulo || nuevoTotalPreguntas <= 0) return;
    const actuales = Array.isArray(moduloGestionUsos.usosRegistrados)
      ? moduloGestionUsos.usosRegistrados
      : [];
    const actualizados = actuales.map((u) =>
      u.id === usoId ? { ...u, totalPreguntas: nuevoTotalPreguntas } : u
    );
    onActualizarUsosModulo(moduloGestionUsos.id, actualizados);
  };

  const eliminarUsoRegistradoModulo = (usoId: string) => {
    if (!moduloGestionUsos || !onActualizarUsosModulo) return;
    const actuales = Array.isArray(moduloGestionUsos.usosRegistrados)
      ? moduloGestionUsos.usosRegistrados
      : [];
    const filtrados = actuales.filter((u) => u.id !== usoId);
    onActualizarUsosModulo(moduloGestionUsos.id, filtrados);
    if (editandoUsoId === usoId) {
      resetFormularioUsoManual(moduloGestionUsos);
    }
  };

  const renderInsigniaUsoModulo = (ex: ExamenCompleto) => {
    // En supuestos transversales (20p / SUP-UNIF), ocultar la píldora de trazabilidad/Sin usar
    if (esSupuestoTransversal(ex)) return null;

    const listaUsos = Array.isArray(ex.usosRegistrados) ? ex.usosRegistrados : [];
    const ultimo = obtenerUltimoUsoModulo(ex);
    const totalOrdReal = obtenerTotalOrdinariasExamen(ex);

    if (ultimo) {
      const dias = calcularDiasDesdeFechaUso(ultimo.fecha);
      const etiquetaDias = dias === null ? '' : dias === 0 ? 'hoy' : `hace ${dias}d`;
      const esReciclable = dias !== null && dias >= 14;
      const notaFmt = ultimo.notaNeta.toFixed(2).replace('.', ',');
      // Usar siempre totalPreguntas del registro si coincide o es válido; si no existe, usar totalOrdReal del módulo
      const totalRef = ultimo.totalPreguntas > 0 ? ultimo.totalPreguntas : totalOrdReal;
      const fechaCorta = formatearFechaCortaUso(ultimo.fecha);
      return (
        <button
          type="button"
          onClick={() => abrirModalUsosModulo(ex)}
          className={`px-2 py-0.5 rounded-md text-[9.5px] font-bold border transition-all inline-flex items-center gap-1 cursor-pointer shadow-2xs hover:shadow-xs active:scale-[0.98] ${
            esReciclable
              ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 border-teal-300 dark:border-teal-700 hover:bg-teal-100 dark:hover:bg-teal-900/70'
              : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900/70'
          }`}
          title={`Clic para registrar uso o editar nota · Último (${ultimo.origen === 'transversal' ? 'Transversal' : 'Manual'}): ${ultimo.referencia} (+${ultimo.aciertos}/-${ultimo.fallos}/${ultimo.blancos} bl. → ${notaFmt}/${totalRef})`}
        >
          <i className={`fa-solid ${esReciclable ? 'fa-rotate' : 'fa-bookmark'} text-[8px] ${esReciclable ? 'text-teal-600 dark:text-teal-400' : 'text-amber-600 dark:text-amber-400'}`}></i>
          <span>
            Usado{listaUsos.length > 1 ? ` ×${listaUsos.length}` : ''} · {notaFmt}/{totalRef} · {fechaCorta}
            {etiquetaDias ? ` · ${etiquetaDias}` : ''}
          </span>
          <i className="fa-solid fa-pen-to-square text-[7.5px] opacity-60 ml-0.5"></i>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={() => abrirModalUsosModulo(ex)}
        className={`px-2 py-0.5 rounded-md text-[9.5px] font-bold border transition-all inline-flex items-center gap-1 cursor-pointer hover:shadow-xs active:scale-[0.98] ${
          modoUnificar
            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 dark:hover:bg-emerald-900/70'
            : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-teal-50 dark:hover:bg-teal-950/50 hover:text-teal-700 dark:hover:text-teal-300 hover:border-teal-300 dark:hover:border-teal-700'
        }`}
        title="Clic para registrar uso o editar nota"
      >
        <i className="fa-regular fa-circle-check text-[8.5px]"></i>
        <span>Sin usar</span>
        <i className="fa-solid fa-plus text-[7.5px] opacity-60 ml-0.5"></i>
      </button>
    );
  };

  React.useEffect(() => {
    setPaginaActual(1);
  }, [modoUnificar, tipoUnificar, filtrarPorTipoEnUnificacion, busqueda, filtroCategoria, filtroAmbito, filtroBloqueTematico, filtroLeyBanco, soloImportantes, filtroFormatoExtension, filtroBloqueLeyRapido, filtroUsoModulo, columnaOrden, direccionOrden]);

  const totalPaginas = Math.max(1, Math.ceil(examenesFiltradosYOrdenados.length / REGISTROS_POR_PAGINA));

  const examenesPaginados = useMemo(() => {
    const inicio = (paginaActual - 1) * REGISTROS_POR_PAGINA;
    return examenesFiltradosYOrdenados.slice(inicio, inicio + REGISTROS_POR_PAGINA);
  }, [examenesFiltradosYOrdenados, paginaActual]);

  const renderPaginacionBanco = (posicion: 'superior' | 'inferior') => {
    if (examenesFiltradosYOrdenados.length === 0) return null;
    return (
      <div
        className={`flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300 ${
          posicion === 'superior'
            ? 'pb-2.5 mb-1.5 border-b border-slate-100 dark:border-slate-700/80'
            : 'pt-3 border-t border-slate-100 dark:border-slate-700/80'
        }`}
      >
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            Mostrando <strong className="text-slate-800 dark:text-slate-200">{(paginaActual - 1) * REGISTROS_POR_PAGINA + 1}</strong> - <strong className="text-slate-800 dark:text-slate-200">{Math.min(paginaActual * REGISTROS_POR_PAGINA, examenesFiltradosYOrdenados.length)}</strong> de <strong className="text-indigo-600 dark:text-indigo-400">{examenesFiltradosYOrdenados.length}</strong> exámenes
          </span>
          <span className="text-slate-300 dark:text-slate-600">|</span>
          <span className="font-mono text-[11px] text-slate-500">
            Página <strong className="text-slate-800 dark:text-slate-200">{paginaActual}</strong> de {totalPaginas}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Flecha Página Arriba (Anterior) */}
          <button
            type="button"
            onClick={() => setPaginaActual((prev) => Math.max(1, prev - 1))}
            disabled={paginaActual <= 1}
            className="py-1 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
            title="Página anterior (Página arriba)"
          >
            <i className="fa-solid fa-chevron-up text-[10px] text-indigo-600 dark:text-indigo-400"></i>
            <span>▲ Pág. Arriba</span>
          </button>

          {/* Selector numérico de páginas */}
          <div className="flex items-center gap-1">
            {Array.from({ length: totalPaginas }, (_, i) => i + 1)
              .filter((p) => p === 1 || p === totalPaginas || Math.abs(p - paginaActual) <= 2)
              .map((p, idx, arr) => {
                const prevP = arr[idx - 1];
                const separator = prevP && p - prevP > 1 ? (
                  <span key={`sep-banco-${posicion}-${p}`} className="px-1 text-slate-400 font-mono">...</span>
                ) : null;
                return (
                  <React.Fragment key={p}>
                    {separator}
                    <button
                      type="button"
                      onClick={() => setPaginaActual(p)}
                      className={`h-7 min-w-7 px-2 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                        paginaActual === p
                          ? 'bg-indigo-600 text-white shadow-2xs'
                          : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {p}
                    </button>
                  </React.Fragment>
                );
              })}
          </div>

          {/* Flecha Página Abajo (Siguiente) */}
          <button
            type="button"
            onClick={() => setPaginaActual((prev) => Math.min(totalPaginas, prev + 1))}
            disabled={paginaActual >= totalPaginas}
            className="py-1 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
            title="Página siguiente (Página abajo)"
          >
            <span>▼ Pág. Abajo</span>
            <i className="fa-solid fa-chevron-down text-[10px] text-indigo-600 dark:text-indigo-400"></i>
          </button>
        </div>
      </div>
    );
  };

  const toggleOrdenColumna = (col: typeof columnaOrden) => {
    if (columnaOrden === col) {
      setDireccionOrden((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setColumnaOrden(col);
      setDireccionOrden(col === 'fecha' ? 'desc' : 'asc');
    }
  };

  const filtrosActivos =
    busqueda.trim() !== '' ||
    filtroCategoria !== 'todos' ||
    filtroAmbito !== 'todos' ||
    filtroBloqueTematico !== 'todos' ||
    filtroLeyBanco !== 'todas' ||
    soloImportantes ||
    filtroFormatoExtension !== 'todos' ||
    filtroBloqueLeyRapido !== 'todas' ||
    filtroBloqueCanonico !== 'todos' ||
    filtroLeyCanonica !== 'todas' ||
    filtroTemaCanonico !== 'todos' ||
    filtroUsoModulo !== 'todos';

  const resetearFiltros = () => {
    setBusqueda('');
    setFiltroCategoria('todos');
    setFiltroAmbito('todos');
    setFiltroBloqueTematico('todos');
    setFiltroLeyBanco('todas');
    setSoloImportantes(false);
    setFiltroFormatoExtension('todos');
    setFiltroBloqueLeyRapido('todas');
    setFiltroBloqueCanonico('todos');
    setFiltroLeyCanonica('todas');
    setFiltroTemaCanonico('todos');
    setFiltroUsoModulo('todos');
  };

  const cambiarCategoria = (id: string, cat: CategoriaExamen) => {
    if (onCambiarCategoriaExamen) {
      onCambiarCategoriaExamen(id, cat);
    } else {
      const ex = todosLosExamenes.find((e) => e.id === id);
      if (ex) {
        onExamenCargado({ ...ex, categoria: cat });
      }
    }
  };

  const cambiarAmbito = (id: string, amb: ConvocatoriaAmbito) => {
    if (onCambiarAmbitoExamen) {
      onCambiarAmbitoExamen(id, amb);
    } else {
      const ex = todosLosExamenes.find((e) => e.id === id);
      if (ex) {
        onExamenCargado({ ...ex, ambito: amb });
      }
    }
  };

  const cambiarLeyes = (id: string, nuevasLeyes: string[]) => {
    if (onCambiarLeyesExamen) {
      onCambiarLeyesExamen(id, nuevasLeyes);
    } else {
      const ex = todosLosExamenes.find((e) => e.id === id);
      if (ex) {
        onExamenCargado({ ...ex, leyesBOEAplicadas: nuevasLeyes });
      }
    }
  };

  const abrirRenombrar = (ex: ExamenCompleto) => {
    if (onRenombrarExamen) {
      onRenombrarExamen(ex.id, ex.titulo);
    } else {
      setExamenEditando(ex);
      setNuevoTitulo(ex.titulo);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-6 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[9px] font-black uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 px-2 py-0.5 rounded font-mono">
                Banco de Exámenes
              </span>
              <span className="text-[9px] font-bold text-slate-400">AGE & Comunidad de Madrid · Fuente BOE</span>
            </div>
            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white mt-1">
              Banco de Exámenes: Repositorio Oficial y Pruebas para Realizar
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl mt-0.5">
              Base de datos única e independiente de exámenes disponibles para realizar. Importa nuevos exámenes en JSON/TXT, gestiona tus plantillas oficiales y practica tantas veces como quieras. Cada prueba completada se archiva en tu Historial de Pruebas sin duplicarse en este banco.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setMostrarPlantilla(!mostrarPlantilla)}
              className="py-2 px-3 bg-slate-50 dark:bg-slate-700 hover:bg-slate-100 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <i className="fa-solid fa-code text-[11px] text-indigo-500"></i>
              {mostrarPlantilla ? 'Ocultar Estructura' : 'Ver Estructura JSON'}
            </button>
            <button
              onClick={descargarPlantilla}
              className="py-2 px-3 bg-indigo-50 dark:bg-indigo-900/50 hover:bg-indigo-100 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <i className="fa-solid fa-download text-[11px]"></i>
              Descargar Plantilla
            </button>
          </div>
        </div>

        {/* Modal/Box with sample JSON schema */}
        {mostrarPlantilla && (
          <div className="p-4 bg-slate-900 text-slate-200 rounded-xl space-y-2 border border-slate-700 font-mono text-xs">
            <div className="flex justify-between items-center text-[10px] text-slate-400">
              <span>Estructura JSON esperada (compatible con el simulador BOE):</span>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(JSON.stringify(PLANTILLA_JSON_EJEMPLO, null, 2));
                  setCopiadoPlantilla(true);
                  setTimeout(() => setCopiadoPlantilla(false), 3000);
                }}
                className="text-indigo-400 hover:underline font-bold cursor-pointer"
              >
                {copiadoPlantilla ? '✓ ¡Copiado!' : 'Copiar Ejemplo'}
              </button>
            </div>
            <pre className="overflow-x-auto p-2 bg-slate-950 rounded text-[11px] max-h-56 leading-relaxed">
              {JSON.stringify(PLANTILLA_JSON_EJEMPLO, null, 2)}
            </pre>
          </div>
        )}
      </div>

      {/* Upload Zone & Paste Area Grid - Resaltados con jerarquía visual intuitiva */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Box 1: Drag & Drop and File Input */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-2xl p-6 text-center transition-all flex flex-col items-center justify-between gap-3 cursor-pointer shadow-sm ${
            dragActive
              ? 'border-indigo-600 bg-indigo-100/90 dark:bg-indigo-950/60 scale-[1.01]'
              : 'border-indigo-400 dark:border-indigo-700 bg-indigo-50/85 dark:bg-slate-800 hover:border-indigo-500 dark:hover:border-indigo-500'
          }`}
          onClick={() => document.getElementById('json-file-input')?.click()}
        >
          <div className="w-full flex items-center justify-between">
            <span className="px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[9.5px] font-black uppercase tracking-wider font-mono shadow-2xs">
              <i className="fa-solid fa-folder-open mr-1 text-[8.5px]"></i>
              Método 1: Archivo Local
            </span>
            <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold font-mono">
              .JSON / .JSON.GZ / .TXT
            </span>
          </div>

          <div className="h-13 w-13 rounded-2xl bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-2xl shadow-xs ring-4 ring-indigo-500/10 my-1">
            <i className="fa-solid fa-cloud-arrow-up"></i>
          </div>

          <div className="space-y-1">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              Cargar o arrastrar examen o copia (.json / .json.gz)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Haz clic para examinar tus carpetas o suelta tu archivo directamente (soporta archivos de +20 MB)
            </p>
          </div>

          <div className="w-full pt-2 border-t border-indigo-100 dark:border-indigo-900/40 flex flex-col gap-1 text-[10px] text-slate-500 font-mono">
            <span className="flex items-center justify-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
              <i className="fa-solid fa-circle-check text-[9px]"></i>
              Autodetección de reservas (R1-R5, Reserva 1-5, [RESERVA])
            </span>
            <span className="flex items-center justify-center gap-1 text-slate-500 dark:text-slate-400 text-[9.5px]">
              <i className="fa-solid fa-scale-balanced text-indigo-500 text-[9px]"></i>
              Soporte de párrafos normativos largos sin mezclar líneas
            </span>
          </div>

          <input
            id="json-file-input"
            type="file"
            accept=".json,.gz,.json.gz,.txt,application/json,application/gzip,text/plain"
            onChange={handleFileUpload}
            className="hidden"
          />
        </div>

        {/* Box 2: Paste JSON Text Directly */}
        <div className="bg-sky-50/80 dark:bg-slate-800 border-2 border-sky-300 dark:border-sky-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between gap-3">
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="px-2.5 py-0.5 rounded-full bg-slate-800 dark:bg-slate-700 text-white text-[9.5px] font-black uppercase tracking-wider font-mono shadow-2xs">
                <i className="fa-solid fa-paste mr-1 text-[8.5px]"></i>
                Método 2: Pegar Texto o Código
              </span>
              <button
                onClick={() => setJsonText('')}
                className="text-[10px] text-slate-400 hover:text-rose-500 font-bold transition-colors cursor-pointer flex items-center gap-1"
                title="Limpiar cuadro de texto"
              >
                <i className="fa-solid fa-trash-can text-[9px]"></i>
                <span>Limpiar</span>
              </button>
            </div>

            <textarea
              rows={4}
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              placeholder="Pega aquí el contenido en formato JSON o texto plano (.txt con formato 1. Pregunta a), b), c), d), reservas R1-R5 y plantilla 1.b, 2.a)..."
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-hidden focus:border-indigo-500 shadow-inner"
            ></textarea>

            {/* Opciones de Preguntas de Reserva en la Importación */}
            <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/90 dark:border-amber-900/60 text-xs">
              <label className="flex items-start gap-2 cursor-pointer select-none text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={forzarSinReservas}
                  onChange={(e) => {
                    setForzarSinReservas(e.target.checked);
                    if (e.target.checked) setEliminarReservasSiNoConstan(false);
                  }}
                  className="mt-0.5 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                />
                <div>
                  <span className="font-bold text-[11px] block text-amber-900 dark:text-amber-200">
                    Forzar sin preguntas de reserva al importar
                  </span>
                  <span className="text-[10px] text-amber-700/80 dark:text-amber-300/80 block leading-tight">
                    Por defecto se detectan y conservan las reservas oficiales (R1-R5). Marca esta casilla solo si deseas forzar que todas se califiquen como ordinarias.
                  </span>
                </div>
              </label>
            </div>
          </div>

          {errorValidacion && (
            <div className="p-2.5 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
              <i className="fa-solid fa-triangle-exclamation text-rose-500"></i>
              <span className="font-medium">{errorValidacion}</span>
            </div>
          )}

          {mensajeExito && (
            <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-xl text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
              <i className="fa-solid fa-circle-check text-emerald-500"></i>
              <span className="font-medium">{mensajeExito}</span>
            </div>
          )}

          <div className="flex justify-end items-center pt-1">
            <button
              onClick={() => procesarTextoJSON(jsonText)}
              disabled={!jsonText.trim()}
              className="w-full sm:w-auto py-2 px-5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center justify-center gap-1.5"
            >
              <i className="fa-solid fa-bolt text-[11px] text-amber-300"></i>
              <span>Validar y Cargar en el Banco</span>
            </button>
          </div>
        </div>
      </div>

      {/* BANCO DE EXÁMENES OFICIALES: FILTROS, VISTAS Y ETIQUETADO */}
      <div className="bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 rounded-2xl p-4 sm:p-6 shadow-md space-y-4">
        {/* Cabecera del Banco con Toggle Listado / Tarjetas */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b-2 border-slate-200 dark:border-slate-700 pb-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <i className="fa-solid fa-layer-group text-indigo-600"></i>
              Baterías del Banco de Exámenes ({examenesFiltradosYOrdenados.length})
            </h3>
            <p className="text-xs text-slate-400 font-semibold mt-0.5">
              Repositorio de pruebas únicas listas para realizar. Cada realización genera un intento archivado en tu Historial sin duplicar el examen en esta base.
            </p>
          </div>

          {/* Botón Generador Test 70p + Unificar exámenes + Toggle Vista: Listado vs Tarjetas */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setMostrarGeneradorTest70(true)}
              disabled={todosLosExamenes.length === 0}
              className="py-1.5 px-3 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 border bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-700 shadow-xs cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              title="Generar test configurable de 70 preguntas (o cantidad a medida) con reparto exacto por Bloque, Ley o Tema"
            >
              <i className="fa-solid fa-sliders text-[11px]"></i>
              <span>Generar Test 70p</span>
            </button>

            <button
              type="button"
              onClick={toggleModoUnificar}
              disabled={!modoUnificar && !puedeIniciarUnificacion}
              className={`py-1.5 px-3 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 border cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                modoUnificar
                  ? 'bg-amber-600 hover:bg-amber-700 text-white border-amber-700 shadow-sm'
                  : 'bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700'
              }`}
              title={
                !puedeIniciarUnificacion
                  ? 'Necesitas al menos 2 supuestos o 2 tests en el banco para unificarlos'
                  : modoUnificar
                  ? 'Salir del modo Unificar exámenes'
                  : 'Unificar supuestos (máx. 20 + 5 reserva) o tests (máx. 70 + 5 reserva)'
              }
            >
              <i className="fa-solid fa-code-merge text-[11px]"></i>
              <span>
                {modoUnificar
                  ? `Unificando (${examenesSeleccionadosUnificar.length})`
                  : 'Unificar tests / supuestos'}
              </span>
            </button>

            <div className="flex items-center bg-slate-100 dark:bg-slate-700/60 p-0.5 rounded-xl border border-slate-200 dark:border-slate-600">
              <button
                type="button"
                onClick={() => setVistaBanco('listado')}
                className={`py-1.5 px-2.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  vistaBanco === 'listado'
                    ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-2xs font-black'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
                }`}
                title="Ver formato listado con filtros y etiquetado"
              >
                <i className="fa-solid fa-table-list text-[11px]"></i>
                <span>Listado</span>
              </button>
              <button
                type="button"
                onClick={() => setVistaBanco('tarjetas')}
                className={`py-1.5 px-2.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  vistaBanco === 'tarjetas'
                    ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-2xs font-black'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
                }`}
                title="Ver en formato tarjetas"
              >
                <i className="fa-solid fa-grip text-[11px]"></i>
                <span>Tarjetas</span>
              </button>
            </div>
          </div>
        </div>

        {/* Panel de Filtros: Búsqueda, Ámbito y Categorías */}
        <div className="p-3.5 bg-indigo-50/75 dark:bg-slate-800 rounded-2xl border-2 border-indigo-200 dark:border-indigo-900/70 shadow-2xs space-y-3">
          {/* Header de filtros */}
          <div className="flex items-center justify-between pb-1 border-b border-slate-200/60 dark:border-slate-700/60">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-extrabold text-[10px] uppercase tracking-wider flex items-center gap-1.5 font-mono">
                <i className="fa-solid fa-filter text-[9px]"></i>
                Filtros del Banco
              </span>
              <span className="text-[11px] text-slate-400 font-medium">
                {examenesFiltradosYOrdenados.length} disponibles
              </span>
            </div>
            {filtrosActivos && (
              <button
                type="button"
                onClick={resetearFiltros}
                className="py-0.5 px-2 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 rounded-md text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer"
                title="Restablecer filtros"
              >
                <i className="fa-solid fa-filter-circle-xmark text-[9px]"></i>
                <span>Limpiar filtros</span>
              </button>
            )}
          </div>

          {/* Fila 1: Buscador de texto y selector de ámbito */}
          <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center justify-between">
            <div className="relative flex-1">
              <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por título, ID, norma BOE o caso fáctico..."
                className="w-full pl-8 pr-8 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden focus:border-indigo-500 transition-colors shadow-2xs"
              />
              {busqueda && (
                <button
                  type="button"
                  onClick={() => setBusqueda('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs cursor-pointer"
                  title="Limpiar búsqueda"
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Filtro Ámbito */}
              <div className="flex items-center gap-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-0.5 text-xs flex-wrap shadow-2xs">
                <span className="text-[10px] font-bold text-slate-400 px-2 uppercase font-mono">Ámbito:</span>
                <button
                  type="button"
                  onClick={() => setFiltroAmbito('todos')}
                  className={`py-0.5 px-2 rounded-lg font-bold text-[10px] transition-all cursor-pointer ${
                    filtroAmbito === 'todos'
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Todos
                </button>
                {AMBITOS_LISTA.map((amb) => (
                  <button
                    key={amb.id}
                    type="button"
                    onClick={() => setFiltroAmbito(amb.id)}
                    className={`py-0.5 px-2 rounded-lg font-bold text-[10px] transition-all cursor-pointer ${
                      filtroAmbito === amb.id
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                    title={amb.label}
                  >
                    {amb.label}
                  </button>
                ))}
              </div>

              {/* Filtro Importantes / Relevantes (Estrella) */}
              <button
                type="button"
                onClick={() => setSoloImportantes((prev) => !prev)}
                className={`py-1 px-2.5 rounded-xl border text-[11px] font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs ${
                  soloImportantes
                    ? 'bg-amber-400 text-slate-950 border-amber-500 ring-2 ring-amber-400/40 font-black'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-amber-400 hover:text-amber-700 dark:hover:text-amber-300'
                }`}
                title="Filtrar solo exámenes marcados como importantes o relevantes"
              >
                <i className={`${soloImportantes ? 'fa-solid' : 'fa-regular'} fa-star text-[11px] ${soloImportantes ? 'text-slate-950' : 'text-amber-500'}`}></i>
                <span>Importantes</span>
                <span
                  className={`text-[9px] font-mono px-1.5 py-0.2 rounded-full ${
                    soloImportantes
                      ? 'bg-amber-950/20 text-slate-950'
                      : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {conteoImportantesBanco}
                </span>
              </button>

              <ToggleModoMarcapasos
                compacto
                activo={modoMarcapasosBanco}
                onChange={toggleModoMarcapasosBanco}
              />
            </div>
          </div>

          {/* Fila 2: Filtro por Categorías con conteos dinámicos */}
          <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-slate-200/50 dark:border-slate-700/50">
            <span className="text-[10px] font-black text-slate-400 uppercase font-mono mr-1">
              Categoría:
            </span>
            <button
              type="button"
              onClick={() => setFiltroCategoria('todos')}
              className={`py-1 px-2.5 rounded-lg text-[11px] font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                filtroCategoria === 'todos'
                  ? 'bg-slate-800 text-white border-slate-800 dark:bg-white dark:text-slate-900 dark:border-white shadow-2xs font-black'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300'
              }`}
            >
              <span>Todos</span>
              <span className="text-[9px] font-mono px-1.5 py-0.2 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                {conteoPorCategoria.todos}
              </span>
            </button>

            {CATEGORIAS_EXAMEN_LISTA.map((cat) => {
              const info = CATEGORIAS_EXAMEN_INFO[cat.id];
              const activo = filtroCategoria === cat.id;
              const count = conteoPorCategoria[cat.id] || 0;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setFiltroCategoria(cat.id)}
                  className={`py-1 px-2.5 rounded-lg text-[11px] font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                    activo
                      ? `${info.bgBadge} ${info.textBadge} ${info.borderBadge} ring-2 ring-indigo-500/30 shadow-2xs font-black`
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                  }`}
                >
                  <i className={`fa-solid ${info.icon} text-[10px]`}></i>
                  <span>{info.label}</span>
                  <span className="text-[9px] font-mono px-1.5 py-0.2 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Fila 3: Filtro por Bloque Temático / Informática y por Ley / Norma Concreta */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2 border-t border-slate-200/50 dark:border-slate-700/50">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black text-slate-400 uppercase font-mono shrink-0">
                <i className="fa-solid fa-layer-group text-indigo-500 mr-1"></i>
                Temática:
              </span>
              <select
                value={filtroBloqueTematico}
                onChange={(e) => setFiltroBloqueTematico(e.target.value as any)}
                className="flex-1 py-1.5 px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
              >
                <option value="todos">Todas las categorías temáticas C1 (Legislación e Informática)</option>
                {CATEGORIAS_TEMARIO_PROGRESO.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.sigla} · {cat.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black text-slate-400 uppercase font-mono shrink-0">
                <i className="fa-solid fa-scale-balanced text-amber-500 mr-1"></i>
                Ley / Materia:
              </span>
              <select
                value={filtroLeyBanco}
                onChange={(e) => setFiltroLeyBanco(e.target.value)}
                className="flex-1 py-1.5 px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
              >
                <option value="todas">Todas las leyes BOE y materias de Informática ({leyesDisponiblesBanco.length})</option>
                {leyesDisponiblesBanco.map((ley) => (
                  <option key={ley} value={ley}>
                    {ley}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Fila 4: Barra compacta de filtros rápidos combinables, ordenación y contador */}
          <div className="pt-2.5 border-t border-indigo-200/70 dark:border-slate-700/70 space-y-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              {/* 1A. Formato / Extensión */}
              <div className="inline-flex items-center gap-1 flex-wrap">
                <span className="text-[9.5px] font-black uppercase text-slate-400 font-mono mr-0.5">Formato:</span>
                {(
                  [
                    { id: 'todos', label: 'Todos' },
                    { id: 'modulos_5p', label: 'Módulos (5p)' },
                    { id: 'especificos_10p', label: 'Específicos (10p)' },
                    { id: 'transversales_20p', label: 'Transversales (20p)' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFiltroFormatoExtension(opt.id)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition-all cursor-pointer ${
                      filtroFormatoExtension === opt.id
                        ? opt.id === 'transversales_20p'
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                          : 'bg-slate-800 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-800 dark:border-slate-100 shadow-2xs'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* 1B. Estado de uso (trazabilidad) */}
              <div className="inline-flex items-center gap-1 flex-wrap">
                <span className="text-[9.5px] font-black uppercase text-slate-400 font-mono mr-0.5">Uso:</span>
                {(
                  [
                    { id: 'todos', label: 'Todos' },
                    { id: 'sin_usar', label: 'Sin usar' },
                    { id: 'usados', label: 'Usados' },
                    { id: 'reciclables_14d', label: 'Reciclables (≥14 días)' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFiltroUsoModulo(opt.id)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition-all cursor-pointer ${
                      filtroUsoModulo === opt.id
                        ? opt.id === 'sin_usar'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                          : opt.id === 'reciclables_14d'
                          ? 'bg-teal-600 text-white border-teal-600 shadow-2xs'
                          : opt.id === 'usados'
                          ? 'bg-amber-600 text-white border-amber-600 shadow-2xs'
                          : 'bg-slate-800 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-800 dark:border-slate-100 shadow-2xs'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-amber-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* 1C. Bloque / Ley */}
              <div className="inline-flex items-center gap-1 flex-wrap">
                <span className="text-[9.5px] font-black uppercase text-slate-400 font-mono mr-0.5">Bloque:</span>
                {(
                  [
                    { id: 'todas', label: 'Todas', active: 'bg-slate-800 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-800 dark:border-slate-100' },
                    { id: 'lpac_lrjsp', label: 'LPAC / LRJSP', active: 'bg-blue-600 text-white border-blue-600' },
                    { id: 'lcsp', label: 'LCSP', active: 'bg-amber-600 text-white border-amber-600' },
                    { id: 'trebep_rrhh', label: 'TREBEP / RRHH', active: 'bg-purple-600 text-white border-purple-600' },
                    { id: 'lgp', label: 'LGP', active: 'bg-emerald-600 text-white border-emerald-600' },
                    { id: 'otras', label: 'Otras', active: 'bg-slate-600 text-white border-slate-600' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFiltroBloqueLeyRapido(opt.id)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition-all cursor-pointer ${
                      filtroBloqueLeyRapido === opt.id
                        ? `${opt.active} shadow-2xs`
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 1C-2. Filtros del Catálogo Maestro C1 (Bloques B1–B6/CAM, Ley canónica y Tema oficial) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/50 dark:border-slate-700/50">
              <div className="inline-flex items-center gap-1 flex-wrap">
                <span className="text-[9.5px] font-black uppercase text-slate-400 font-mono mr-0.5">Catálogo C1:</span>
                <button
                  type="button"
                  onClick={() => setFiltroBloqueCanonico('todos')}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border transition-all cursor-pointer ${
                    filtroBloqueCanonico === 'todos'
                      ? 'bg-slate-800 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-800 dark:border-slate-100'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-300'
                  }`}
                >
                  Todos
                </button>
                {BLOQUES_OFICIALES_CATALOGO.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() =>
                      setFiltroBloqueCanonico((prev) => (prev === b.id ? 'todos' : b.id))
                    }
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border transition-all cursor-pointer ${
                      filtroBloqueCanonico === b.id
                        ? `${b.activePillClass} shadow-2xs`
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-300'
                    }`}
                    title={b.nombre}
                  >
                    {b.id}
                  </button>
                ))}

                <select
                  aria-label="Filtrar por código de ley canónica"
                  value={filtroLeyCanonica}
                  onChange={(e) => setFiltroLeyCanonica(e.target.value as any)}
                  className="ml-1 py-0.5 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10.5px] font-bold text-slate-700 dark:text-slate-200 max-w-[165px]"
                >
                  <option value="todas">Ley canónica: Todas</option>
                  {CATALOGO_LEYES_MAESTRO.filter((l) => l.codigo !== 'OTRAS').map((l) => (
                    <option key={l.codigo} value={l.codigo}>
                      [{l.bloquePorDefecto}] {l.codigo} · {l.nombreCorto}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filtrar por tema oficial temaId"
                  value={filtroTemaCanonico}
                  onChange={(e) => setFiltroTemaCanonico(e.target.value)}
                  className="py-0.5 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10.5px] font-bold text-slate-700 dark:text-slate-200 max-w-[175px]"
                >
                  <option value="todos">Tema (temaId): Todos</option>
                  {TEMAS_CATALOGO_MAESTRO.map((t) => (
                    <option key={t.id} value={t.id}>
                      [{t.bloque}] {t.id} · T{t.numero}
                    </option>
                  ))}
                </select>
              </div>

              {/* 1D. Ordenación + 6. Contador de resultados y Limpiar filtros */}
              <div className="flex items-center gap-2 flex-wrap">
                <div className="inline-flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-0.5">
                  <i className="fa-solid fa-arrow-down-wide-short text-[9.5px] text-indigo-500"></i>
                  <span className="text-[9.5px] font-bold text-slate-400 uppercase font-mono">Orden:</span>
                  <select
                    aria-label="Ordenar listado del banco"
                    value={
                      columnaOrden === 'fecha'
                        ? 'recientes'
                        : columnaOrden === 'peor_nota'
                        ? 'peor_nota'
                        : columnaOrden === 'titulo'
                        ? 'alfabetico'
                        : 'recientes'
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'recientes') {
                        setColumnaOrden('fecha');
                        setDireccionOrden('desc');
                      } else if (val === 'peor_nota') {
                        setColumnaOrden('peor_nota');
                        setDireccionOrden('asc');
                      } else {
                        setColumnaOrden('titulo');
                        setDireccionOrden('asc');
                      }
                    }}
                    className="bg-transparent text-[10.5px] font-bold text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer pr-1"
                  >
                    <option value="recientes">Más recientes</option>
                    <option value="peor_nota">Peor nota primero</option>
                    <option value="alfabetico">Alfabético</option>
                  </select>
                </div>

                <span className="text-[10.5px] font-mono font-bold text-slate-600 dark:text-slate-300 bg-white/80 dark:bg-slate-900/70 px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
                  Mostrando {examenesFiltradosYOrdenados.length} de {todosLosExamenes.length}{' '}
                  {filtroCategoria.startsWith('supuesto_') ||
                  filtroFormatoExtension !== 'todos' ||
                  (modoUnificar && tipoUnificar === 'supuesto') ||
                  todosLosExamenes.every((ex) => ex.tipo === 'supuesto')
                    ? 'supuestos'
                    : 'exámenes'}
                </span>

                {filtrosActivos && (
                  <button
                    type="button"
                    onClick={resetearFiltros}
                    className="py-0.5 px-2 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer"
                    title="Limpiar todos los filtros activos"
                  >
                    <i className="fa-solid fa-filter-circle-xmark text-[9px]"></i>
                    <span>Limpiar filtros</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* BARRA DE ACCIÓN: MODO UNIFICAR TESTS O SUPUESTOS */}
        {modoUnificar && (
          <div className="p-3.5 rounded-2xl border-2 border-amber-300 dark:border-amber-700 bg-amber-50/90 dark:bg-amber-950/35 shadow-xs space-y-3">
            {/* Fila 1: Selector de tipo (Supuestos 20+5 | Tests 70+5) + Acciones */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs mt-0.5">
                  <i className="fa-solid fa-code-merge text-xs"></i>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-xs font-black text-amber-950 dark:text-amber-100 uppercase tracking-wide">
                      Unificar {limitesUnificacionActual.etiquetaPlural}
                    </h4>

                    {/* Selector Tipo: Supuestos vs Tests */}
                    <div className="inline-flex items-center bg-white/90 dark:bg-slate-900 p-0.5 rounded-lg border border-amber-300 dark:border-amber-700">
                      <button
                        type="button"
                        onClick={() => cambiarTipoUnificar('supuesto')}
                        disabled={totalSupuestosEnBanco < 2}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-black transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          tipoUnificar === 'supuesto'
                            ? 'bg-amber-600 text-white shadow-2xs'
                            : 'text-slate-600 dark:text-slate-300 hover:text-amber-800 dark:hover:text-amber-200'
                        }`}
                        title="Unificar supuestos prácticos (máx. 20 preguntas + 5 de reserva opcionales)"
                      >
                        Supuestos (máx. 20+5) · {totalSupuestosEnBanco}
                      </button>
                      <button
                        type="button"
                        onClick={() => cambiarTipoUnificar('unitario')}
                        disabled={totalTestsEnBanco < 2}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-black transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          tipoUnificar === 'unitario'
                            ? 'bg-indigo-600 text-white shadow-2xs'
                            : 'text-slate-600 dark:text-slate-300 hover:text-indigo-800 dark:hover:text-indigo-200'
                        }`}
                        title="Unificar tests (máx. 70 preguntas + 5 de reserva opcionales)"
                      >
                        Tests (máx. 70+5) · {totalTestsEnBanco}
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-amber-900/85 dark:text-amber-200/85">
                    Selecciona <strong>2 o más {limitesUnificacionActual.etiquetaPlural}</strong> hasta un máximo de{' '}
                    <strong>{limitesUnificacionActual.maxOrdinarias} preguntas ordinarias</strong> y hasta{' '}
                    <strong>{limitesUnificacionActual.maxReservas} de reserva</strong> (opcionales). Los originales permanecen intactos.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap justify-end">
                <button
                  type="button"
                  onClick={() => setFiltrarPorTipoEnUnificacion((prev) => !prev)}
                  className={`py-1.5 px-2.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                    filtrarPorTipoEnUnificacion
                      ? 'bg-white dark:bg-slate-800 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                  }`}
                  title="Alternar entre ver solo el tipo elegido o todo el banco"
                >
                  <i className={`fa-solid ${filtrarPorTipoEnUnificacion ? 'fa-filter' : 'fa-list'} text-[10px]`}></i>
                  <span>
                    {filtrarPorTipoEnUnificacion
                      ? `Solo ${limitesUnificacionActual.etiquetaPlural} (${
                          tipoUnificar === 'supuesto' ? totalSupuestosEnBanco : totalTestsEnBanco
                        })`
                      : 'Ver todo el banco'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={abrirModalUnificar}
                  disabled={!resumenSeleccionUnificar.esValido}
                  className="py-1.5 px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-black transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <i className="fa-solid fa-wand-magic-sparkles text-[11px]"></i>
                  <span>Crear {tipoUnificar === 'supuesto' ? 'supuesto' : 'test'} unificado</span>
                </button>

                <button
                  type="button"
                  onClick={toggleModoUnificar}
                  className="py-1.5 px-2.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-xs font-bold transition-all cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </div>

            {/* Fila 2: Contadores de capacidad en vivo + Toggle reservas opcionales */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-amber-200/80 dark:border-amber-800/60">
              <div className="flex items-center gap-2 flex-wrap font-mono text-[11px]">
                <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 text-amber-950 dark:text-amber-200 font-black">
                  {examenesSeleccionadosUnificar.length} seleccionados
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md font-bold border ${
                    resumenSeleccionUnificar.excedeOrd
                      ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-700'
                      : resumenSeleccionUnificar.totalOrd === limitesUnificacionActual.maxOrdinarias
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Ordinarias: {resumenSeleccionUnificar.totalOrd} / {limitesUnificacionActual.maxOrdinarias}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md font-bold border ${
                    resumenSeleccionUnificar.excedeRes
                      ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-700'
                      : !incluirReservasUnificacion
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                      : 'bg-white dark:bg-slate-900 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                  }`}
                >
                  Reserva (opcional): {resumenSeleccionUnificar.totalResEfectivas} / {limitesUnificacionActual.maxReservas}
                  {!incluirReservasUnificacion && resumenSeleccionUnificar.totalResRaw > 0 ? ' (omitidas)' : ''}
                </span>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap justify-end">
                {/* Filtro rápido de trazabilidad de módulos para montar transversales a ciegas */}
                <div className="inline-flex items-center bg-white/90 dark:bg-slate-900 p-0.5 rounded-lg border border-amber-300 dark:border-amber-700 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => setFiltroUsoModulo('todos')}
                    className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                      filtroUsoModulo === 'todos'
                        ? 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Todos ({conteoUsoUnificar.todos})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFiltroUsoModulo('sin_usar')}
                    className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                      filtroUsoModulo === 'sin_usar'
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
                    }`}
                    title="Mostrar únicamente módulos sin usos registrados"
                  >
                    Sin usar ({conteoUsoUnificar.sinUsar})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFiltroUsoModulo('usados')}
                    className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                      filtroUsoModulo === 'usados'
                        ? 'bg-amber-600 text-white shadow-2xs'
                        : 'text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/50'
                    }`}
                    title="Mostrar módulos con al menos un uso registrado"
                  >
                    Usados ({conteoUsoUnificar.usados})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFiltroUsoModulo('reciclables_14d')}
                    className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                      filtroUsoModulo === 'reciclables_14d'
                        ? 'bg-teal-600 text-white shadow-2xs'
                        : 'text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50'
                    }`}
                    title="Mostrar módulos cuyo último uso tenga 14 o más días de antigüedad"
                  >
                    ≥14d ({conteoUsoUnificar.reciclables})
                  </button>
                </div>

                <label className="inline-flex items-center gap-2 text-[11px] font-bold text-amber-950 dark:text-amber-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={incluirReservasUnificacion}
                    onChange={(e) => setIncluirReservasUnificacion(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-amber-400 accent-amber-600 cursor-pointer"
                  />
                  <span>Incluir preguntas de reserva (opcional, máx. {limitesUnificacionActual.maxReservas})</span>
                </label>
              </div>
            </div>

            {resumenSeleccionUnificar.excedeRes && (
              <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-[11px] font-semibold text-rose-800 dark:text-rose-200 flex items-center gap-2">
                <i className="fa-solid fa-triangle-exclamation text-rose-600"></i>
                <span>
                  Los exámenes seleccionados suman {resumenSeleccionUnificar.totalResRaw} preguntas de reserva (máximo permitido: {limitesUnificacionActual.maxReservas}). Desmarca «Incluir preguntas de reserva» o quita algún examen.
                </span>
              </div>
            )}

            {/* Chips dinámicos de exámenes seleccionados */}
            {examenesSeleccionadosUnificar.length > 0 ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {examenesSeleccionadosUnificar.map((sel, idx) => {
                  const ordCount = sel.preguntas.filter((p) => !p.esReserva).length;
                  const resCount = sel.preguntas.filter((p) => p.esReserva).length;
                  return (
                    <div
                      key={sel.id}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border bg-white dark:bg-slate-900 border-amber-400 dark:border-amber-600 text-slate-800 dark:text-slate-100 text-xs max-w-full sm:max-w-[320px]"
                    >
                      <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[9px] font-black uppercase shrink-0">
                        {tipoUnificar === 'supuesto' ? `Parte ${aNumeroRomano(idx + 1)}` : `#${idx + 1}`}
                      </span>
                      <div className="min-w-0">
                        <span className="font-bold truncate block">{sel.titulo}</span>
                        <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                          {ordCount} ord.{resCount > 0 ? ` + ${resCount} res.` : ''} • {sel.ambito}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleSeleccionExamenUnificar(sel.id)}
                        className="text-slate-400 hover:text-rose-600 p-0.5 cursor-pointer shrink-0"
                        title="Quitar de la selección"
                      >
                        <i className="fa-solid fa-xmark text-xs"></i>
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-[11px] italic text-amber-900/75 dark:text-amber-300/75 pt-0.5">
                Marca las casillas de al menos 2 {limitesUnificacionActual.etiquetaPlural} en el listado inferior para empezar a unificarlos.
              </div>
            )}
          </div>
        )}

        {/* CONTENIDO: VISTA LISTADO O VISTA TARJETAS */}
        {examenesFiltradosYOrdenados.length === 0 ? (
          <div className="text-center py-10 text-slate-400 space-y-2 bg-slate-50 dark:bg-slate-850 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
            <i className="fa-solid fa-filter text-2xl text-slate-300 dark:text-slate-600"></i>
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
              Ningún examen coincide con los filtros aplicados en el banco oficial.
            </p>
            <p className="text-[11px] text-slate-400">
              Prueba a limpiar la búsqueda o cambiar la categoría seleccionada.
            </p>
            <button
              type="button"
              onClick={resetearFiltros}
              className="py-1.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-all cursor-pointer"
            >
              Restablecer Filtros
            </button>
          </div>
        ) : (
          <>
            {renderPaginacionBanco('superior')}
            {vistaBanco === 'listado' ? (
              /* VISTA LISTADO ALINEADO SIN BARRAS DE DESPLAZAMIENTO */
              <div className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-850 shadow-xs overflow-hidden no-scrollbar">
                <table className="w-full text-left border-collapse text-xs table-fixed">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/90 text-[10px] uppercase font-black tracking-wider text-slate-500 dark:text-slate-400 select-none">
                      {/* 1. Examen / Convocatoria (acotado para priorizar espacio a las acciones y leyes) */}
                      <th
                        onClick={() => toggleOrdenColumna('titulo')}
                        className={`py-2.5 px-3 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-750 transition-colors ${
                          columnaOrden === 'titulo' ? 'bg-indigo-50/60 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300' : ''
                        }`}
                        title="Ordenar por título"
                      >
                        <div className="flex items-center gap-1">
                          <span>Examen / Convocatoria</span>
                          <span className="text-[9px] font-mono">
                            {columnaOrden === 'titulo' ? (direccionOrden === 'asc' ? '▲' : '▼') : '↕'}
                          </span>
                        </div>
                      </th>

                      {/* 2. Categoría */}
                      <th
                        onClick={() => toggleOrdenColumna('categoria')}
                        className={`py-2.5 px-2 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-750 transition-colors w-[108px] ${
                          columnaOrden === 'categoria' ? 'bg-indigo-50/60 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300' : ''
                        }`}
                        title="Reasignar o filtrar por categoría"
                      >
                        <div className="flex items-center gap-1">
                          <span>Categoría</span>
                          <span className="text-[9px] font-mono">
                            {columnaOrden === 'categoria' ? (direccionOrden === 'asc' ? '▲' : '▼') : '↕'}
                          </span>
                        </div>
                      </th>

                      {/* 3. Ámbito */}
                      <th
                        onClick={() => toggleOrdenColumna('ambito')}
                        className={`py-2.5 px-1.5 text-center cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-750 transition-colors w-[94px] ${
                          columnaOrden === 'ambito' ? 'bg-indigo-50/60 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300' : ''
                        }`}
                        title="Reasignar o filtrar por ámbito"
                      >
                        <div className="flex items-center justify-center gap-1">
                          <span>Ámbito</span>
                          <span className="text-[9px] font-mono">
                            {columnaOrden === 'ambito' ? (direccionOrden === 'asc' ? '▲' : '▼') : '↕'}
                          </span>
                        </div>
                      </th>

                      {/* 4. Preguntas */}
                      <th
                        onClick={() => toggleOrdenColumna('preguntas')}
                        className={`py-2.5 px-1.5 text-center cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-750 transition-colors w-[65px] ${
                          columnaOrden === 'preguntas' ? 'bg-indigo-50/60 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300' : ''
                        }`}
                        title="Número de preguntas"
                      >
                        <div className="flex items-center justify-center gap-1">
                          <span>Preg.</span>
                          <span className="text-[9px] font-mono">
                            {columnaOrden === 'preguntas' ? (direccionOrden === 'asc' ? '▲' : '▼') : '↕'}
                          </span>
                        </div>
                      </th>

                      {/* 5. Normas BOE e Informática (ancho suficiente de 240px sin colisión) */}
                      <th className="py-2.5 px-3 text-left hidden xl:table-cell w-[240px]">
                        <div className="flex items-center gap-1.5">
                          <span>Leyes BOE</span>
                          <span className="text-[8px] font-mono text-indigo-600 dark:text-indigo-400 font-bold bg-indigo-50 dark:bg-indigo-950 px-1 rounded">
                            C1 AGE
                          </span>
                        </div>
                      </th>

                      {/* 6. Acciones (ancho suficiente garantizando separación total) */}
                      <th className="py-2.5 px-3 text-right w-[282px] min-w-[282px]">
                        <span>Acciones</span>
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-sans">
                    {examenesPaginados.map((item) => {
                      const totalOrd = obtenerTotalOrdinariasExamen(item);
                      const totalRes = item.preguntas.filter((p) => p.esReserva).length;
                      const esTransversalFila = esSupuestoTransversal(item);
                      const numBloquesTransversal = esTransversalFila ? contarBloquesTransversal(item) : 0;
                      const miniFormato = obtenerMiniEtiquetaFormato(item);
                      const tituloVisual = limpiarTituloVisualBanco(item.titulo);
                      const categoriaActual: CategoriaExamen = item.categoria || deducirCategoriaExamen(item.tipo, item.origen);
                      const catInfo = CATEGORIAS_EXAMEN_INFO[categoriaActual];
                      const tipoItem: TipoPrueba = item.tipo === 'supuesto' ? 'supuesto' : 'unitario';
                      const esCompatibleUnificar = tipoItem === tipoUnificar;
                      const posicionUnificar = idsParaUnificar.indexOf(item.id);
                      const seleccionadoParaUnificar = posicionUnificar !== -1;
                      const motivoBloqueoUnificar =
                        modoUnificar && esCompatibleUnificar && !seleccionadoParaUnificar
                          ? evaluarMotivoBloqueoUnificar(item)
                          : null;
                      const bloqueoSeleccionUnificar = Boolean(motivoBloqueoUnificar);

                      const intentos = (historialPruebas || []).filter(
                        (h) => h.testBaseId === item.id || h.id === item.id
                      );
                      const tieneIntentos = intentos.length > 0;
                      const mejorPD = tieneIntentos
                        ? Math.max(...intentos.map((i) => Number(i.resultado?.puntuacionDirecta || 0)))
                        : 0;

                      return (
                        <tr
                          key={item.id}
                          className={`transition-colors group ${
                            seleccionadoParaUnificar
                              ? 'bg-amber-50/85 dark:bg-amber-950/30'
                              : modoUnificar && !esCompatibleUnificar
                              ? 'opacity-45 bg-slate-50/40 dark:bg-slate-900/40'
                              : esTransversalFila
                              ? 'border-l-4 border-l-indigo-500 bg-indigo-50/30 dark:bg-indigo-950/20 hover:bg-indigo-50/60 dark:hover:bg-indigo-950/35'
                              : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          {/* 1. Título, Fecha, Metadatos y Acceso a Historial */}
                          <td className="py-2 px-3 overflow-hidden">
                            <div className="min-w-0">
                              <div className="flex items-start gap-1.5">
                                {modoUnificar && esCompatibleUnificar && (
                                  <input
                                    type="checkbox"
                                    checked={seleccionadoParaUnificar}
                                    disabled={bloqueoSeleccionUnificar}
                                    onChange={() => toggleSeleccionExamenUnificar(item.id)}
                                    aria-label={`Seleccionar ${item.titulo} para unificar`}
                                    title={
                                      motivoBloqueoUnificar
                                        ? motivoBloqueoUnificar
                                        : seleccionadoParaUnificar
                                        ? 'Quitar de la unificación'
                                        : `Seleccionar para unificar (${totalOrd} ord.${totalRes > 0 ? ` + ${totalRes} res.` : ''})`
                                    }
                                    className="mt-1 h-4 w-4 rounded border-amber-400 text-amber-600 focus:ring-amber-500 accent-amber-600 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                                  />
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (onToggleImportanteExamen) {
                                      onToggleImportanteExamen(item.id);
                                    } else {
                                      onExamenCargado({ ...item, importante: !item.importante });
                                    }
                                  }}
                                  className={`p-0.5 cursor-pointer shrink-0 mt-0.5 transition-transform hover:scale-110 ${
                                    item.importante
                                      ? 'text-amber-500 hover:text-amber-600'
                                      : 'text-slate-300 dark:text-slate-600 hover:text-amber-400'
                                  }`}
                                  title={item.importante ? 'Quitar marca de importante' : 'Marcar test como importante / relevante'}
                                  aria-label={item.importante ? 'Quitar marca de importante' : 'Marcar como importante'}
                                >
                                  <i className={`${item.importante ? 'fa-solid' : 'fa-regular'} fa-star text-xs`}></i>
                                </button>
                                {seleccionadoParaUnificar && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[9px] font-black uppercase shrink-0 mt-0.5">
                                    {tipoUnificar === 'supuesto'
                                      ? `Parte ${aNumeroRomano(posicionUnificar + 1)}`
                                      : `#${posicionUnificar + 1}`}
                                  </span>
                                )}
                                <span
                                  className={`px-1.5 py-0.5 rounded border text-[9px] font-mono font-black shrink-0 mt-0.5 ${miniFormato.clases}`}
                                  title={miniFormato.title}
                                >
                                  {miniFormato.texto}
                                </span>
                                <span
                                  className="font-bold text-slate-900 dark:text-white leading-snug whitespace-normal break-words text-xs block"
                                  title={item.titulo}
                                >
                                  {tituloVisual}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => abrirRenombrar(item)}
                                  className="text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors p-0.5 cursor-pointer shrink-0 mt-0.5"
                                  title="Renombrar este examen"
                                >
                                  <i className="fa-solid fa-pen-to-square text-[10px]"></i>
                                </button>
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono mt-0.5 flex items-center gap-1.5 flex-wrap">
                                <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400 font-medium">
                                  <i className="fa-regular fa-calendar-days text-[9px]"></i>
                                  {item.fecha || 'Sin fecha'}
                                </span>
                                <span>•</span>
                                <span className="truncate max-w-[100px]">ID: {item.id.substring(0, 10)}</span>
                                {item.contextoCaso && (
                                  <span className="text-amber-600 dark:text-amber-400 font-bold truncate max-w-[140px]">
                                    • Caso fáctico
                                  </span>
                                )}
                              </div>
                              {/* Chip de Estado / Enlace al Historial de Intentos + Editar Respuestas + Píldora interactiva de uso */}
                              <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                                {!tieneIntentos ? (
                                  <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700">
                                    Sin realizar
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => onVerHistorialDeTest?.(item.id)}
                                    className="px-2 py-0.2 rounded text-[9px] font-bold bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900 transition-colors inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                                    title={`Ver los ${intentos.length} intentos realizados en el Historial`}
                                  >
                                    <i className="fa-solid fa-clock-rotate-left text-[8px] text-indigo-500"></i>
                                    <span>{intentos.length} {intentos.length === 1 ? 'intento' : 'intentos'}</span>
                                    <span className="text-emerald-600 dark:text-emerald-400 font-mono font-bold">
                                      Mejor: {mejorPD.toFixed(2)} PD
                                    </span>
                                    <span className="text-indigo-600 dark:text-indigo-400 text-[8px] underline">Historial ↗</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => abrirEditorRespuestas(item, 'banco')}
                                  className="px-2 py-0.2 rounded text-[9px] font-bold bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900 transition-colors inline-flex items-center gap-1 cursor-pointer shadow-2xs"
                                  title="Editar qué respuestas son correctas (si el test ya se realizó, recalcula automáticamente respuestas y nota)"
                                >
                                  <i className="fa-solid fa-key text-[8px] text-emerald-600"></i>
                                  <span>Editar respuestas</span>
                                </button>

                                {renderInsigniaUsoModulo(item)}
                              </div>
                            </div>
                          </td>

                          {/* 2. Selector de Categoría (Etiqueta compacta sin cortes) */}
                          <td className="py-2 px-1.5 whitespace-nowrap overflow-hidden">
                            <div className="relative inline-block w-full">
                              <div
                                className={`inline-flex items-center justify-between w-full gap-1 px-2 py-1 rounded-md text-[10px] font-bold border transition-all cursor-pointer shadow-2xs ${catInfo.bgBadge} ${catInfo.textBadge} ${catInfo.borderBadge}`}
                                title={`${catInfo.label} · Haz clic para reasignar la categoría`}
                              >
                                <span className="flex items-center gap-1 min-w-0">
                                  <i className={`fa-solid ${catInfo.icon} text-[9px] shrink-0`}></i>
                                  <span>{obtenerEtiquetaCortaCategoria(categoriaActual)}</span>
                                </span>
                                <i className="fa-solid fa-chevron-down text-[7.5px] opacity-70 shrink-0"></i>
                              </div>

                              <select
                                value={categoriaActual}
                                onChange={(e) => cambiarCategoria(item.id, e.target.value as CategoriaExamen)}
                                aria-label={`Cambiar categoría para ${item.titulo}`}
                                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                              >
                                {CATEGORIAS_EXAMEN_LISTA.map((cat) => (
                                  <option key={cat.id} value={cat.id}>
                                    {cat.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </td>

                          {/* 3. Selector de Ámbito (Etiqueta compacta sin cortes) */}
                          <td className="py-2 px-1.5 text-center whitespace-nowrap overflow-hidden">
                            <div className="relative inline-block w-full">
                              <div
                                className={`inline-flex items-center justify-between w-full gap-1 px-1.5 py-1 rounded-md text-[9.5px] font-bold border transition-all cursor-pointer shadow-2xs ${
                                  (AMBITOS_INFO[item.ambito] || AMBITOS_INFO['AGE']).badgeClass
                                }`}
                                title={`${(AMBITOS_INFO[item.ambito] || AMBITOS_INFO['AGE']).label} · Haz clic para reasignar el ámbito`}
                              >
                                <span className="flex items-center gap-1 min-w-0">
                                  <i className={`fa-solid ${(AMBITOS_INFO[item.ambito] || AMBITOS_INFO['AGE']).icon} text-[8.5px] shrink-0`}></i>
                                  <span>{obtenerEtiquetaCortaAmbito(item.ambito || 'AGE')}</span>
                                </span>
                                <i className="fa-solid fa-chevron-down text-[7px] opacity-70 shrink-0"></i>
                              </div>

                              <select
                                value={item.ambito || 'AGE'}
                                onChange={(e) => cambiarAmbito(item.id, e.target.value as ConvocatoriaAmbito)}
                                aria-label={`Cambiar ámbito para ${item.titulo}`}
                                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                              >
                                {AMBITOS_LISTA.map((amb) => (
                                  <option key={amb.id} value={amb.id}>
                                    {amb.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </td>

                          {/* 4. Preguntas */}
                          <td className="py-2 px-1.5 text-center whitespace-nowrap">
                            <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                              {totalOrd}
                            </span>
                            {totalRes > 0 && (
                              <span
                                className="block text-[8.5px] font-mono font-bold text-amber-600 dark:text-amber-400"
                                title={`${totalRes} preguntas de reserva`}
                              >
                                +{totalRes} res.
                              </span>
                            )}
                          </td>

                          {/* 5. Leyes BOE aplicadas con código de color por materia y trato diferenciado a Transversales */}
                          <td className="py-2 px-3 hidden xl:table-cell overflow-hidden">
                            <div className="flex items-center justify-between gap-1.5 w-full">
                              {(() => {
                                const leyesNormalizadas = obtenerLeyesNormalizadasDeExamen(item);
                                const leyesReales = leyesNormalizadas.filter((l) => !esCatalogacionPruebaOficial(l));

                                if (esTransversalFila) {
                                  return (
                                    <div className="flex items-center gap-1 min-w-0 flex-1 overflow-hidden flex-wrap">
                                      <span
                                        className="text-[9px] font-mono font-black px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-700 shrink-0"
                                        title={`Supuesto transversal unificado${numBloquesTransversal > 0 ? ` con ${numBloquesTransversal} bloques` : ''}`}
                                      >
                                        <i className="fa-solid fa-layer-group mr-1 text-[8px]"></i>
                                        Transversal{numBloquesTransversal > 0 ? ` (${numBloquesTransversal} bloques)` : ''}
                                      </span>
                                      {leyesReales.slice(0, 1).map((ley, idx) => (
                                        <span
                                          key={idx}
                                          className={`text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded truncate max-w-[110px] ${obtenerEstiloPildoraLeyBOE(ley)}`}
                                          title={leyesReales.join(' · ')}
                                        >
                                          {ley}
                                        </span>
                                      ))}
                                      {leyesReales.length > 1 && (
                                        <span
                                          className="text-[8.5px] font-mono text-indigo-500 dark:text-indigo-400 font-bold shrink-0"
                                          title={leyesReales.join(' · ')}
                                        >
                                          +{leyesReales.length - 1}
                                        </span>
                                      )}
                                    </div>
                                  );
                                }

                                const leyesMostrar = leyesReales.length > 0 ? leyesReales : leyesNormalizadas;
                                return (
                                  <div className="flex items-center gap-1 min-w-0 flex-1 overflow-hidden">
                                    {leyesMostrar.length > 0 ? (
                                      leyesMostrar.slice(0, 1).map((ley, idx) => {
                                        const esOficial = esCatalogacionPruebaOficial(ley);
                                        return (
                                          <span
                                            key={idx}
                                            className={`text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded truncate max-w-[140px] ${
                                              esOficial
                                                ? ley === ETIQUETA_CATALOGACION_SUPUESTO_OFICIAL
                                                  ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 font-bold'
                                                  : 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 font-bold'
                                                : obtenerEstiloPildoraLeyBOE(ley)
                                            }`}
                                            title={leyesMostrar.join(' · ')}
                                          >
                                            {esOficial && <i className="fa-solid fa-building-columns mr-1 text-[8px]"></i>}
                                            {ley}
                                          </span>
                                        );
                                      })
                                    ) : (
                                      <span className="text-[9.5px] text-slate-400 italic">Temario C1</span>
                                    )}
                                    {leyesMostrar.length > 1 && (
                                      <span
                                        className="text-[8.5px] font-mono text-slate-400 shrink-0"
                                        title={leyesMostrar.join(' · ')}
                                      >
                                        +{leyesMostrar.length - 1}
                                      </span>
                                    )}
                                  </div>
                                );
                              })()}
                              <button
                                type="button"
                                onClick={() => setExamenCatalogandoDosNiveles(item)}
                                className={`h-6 px-1.5 rounded-md border text-[9px] font-mono font-black flex items-center gap-1 transition-colors cursor-pointer shrink-0 ${
                                  item.bloque && BLOQUES_CATALOGO_POR_ID[item.bloque]
                                    ? BLOQUES_CATALOGO_POR_ID[item.bloque].badgeClass
                                    : 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700'
                                }`}
                                title={`Editar catalogación en 2 niveles (Bloque / Tema / Ley por examen y pregunta). Actual: ${
                                  item.bloque || 'B3'
                                } · ${item.leyPrincipal || 'OTRAS'}${
                                  item.bloquesIncluidos && item.bloquesIncluidos.length > 1
                                    ? ` (${item.bloquesIncluidos.join('+')})`
                                    : ''
                                }`}
                              >
                                <span>
                                  {item.bloquesIncluidos && item.bloquesIncluidos.length > 1
                                    ? `${item.bloque || item.bloquesIncluidos[0]}+${item.bloquesIncluidos.length - 1}`
                                    : item.bloque || 'B3'}
                                </span>
                                {item.leyPrincipal && item.leyPrincipal !== 'OTRAS' && (
                                  <span className="opacity-80">·{item.leyPrincipal}</span>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => setExamenEditandoLeyes(item)}
                                className="h-6 px-2 rounded-md text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-[9px] font-bold flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                                title="Catalogar como Test oficial, Supuesto oficial, leyes BOE o temas de informática"
                              >
                                <i className="fa-solid fa-tags text-[8px]"></i>
                                <span>Catalogar</span>
                              </button>
                            </div>
                          </td>

                          {/* 6. Acciones con slots de ancho fijo rigurosamente alineados y sin colisiones */}
                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5 w-full">
                              {/* Slot 0: Editar respuestas correctas */}
                              <button
                                type="button"
                                onClick={() => abrirEditorRespuestas(item, 'banco')}
                                className="h-7 w-7 rounded-lg text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                title="Editar qué respuestas son correctas (recalcula nota y respuestas si ya se realizó)"
                              >
                                <i className="fa-solid fa-key text-[10px]"></i>
                              </button>

                              {/* Slot 1: Botón tijeras si tiene reservas, o espaciador fijo */}
                              {item.preguntas.some((p) => p.esReserva) ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const sinRes = eliminarReservasYConvertirATodasOrdinarias(item);
                                    onExamenCargado(sinRes);
                                    setMensajeExito(`¡Preguntas de reserva eliminadas en "${item.titulo}"! Ahora todas son ordinarias.`);
                                  }}
                                  className="h-7 w-7 rounded-lg text-amber-600 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-950/60 border border-amber-300 dark:border-amber-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                  title="Eliminar preguntas de reserva (convertir todas a ordinarias)"
                                >
                                  <i className="fa-solid fa-scissors text-[9px]"></i>
                                </button>
                              ) : (
                                <span className="w-7 h-7 inline-block shrink-0" aria-hidden="true"></span>
                              )}

                              {/* Slot 2: Exportar PDF Oficial + Plantilla */}
                              {onExportarExamenPDF && (
                                <button
                                  type="button"
                                  onClick={() => onExportarExamenPDF(item)}
                                  className="h-7 w-7 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center transition-colors cursor-pointer border border-rose-200 dark:border-rose-800/80 shrink-0"
                                  title="Exportar en PDF oficial + Plantilla de hoja de respuestas en blanco"
                                >
                                  <i className="fa-solid fa-file-pdf text-[10.5px]"></i>
                                </button>
                              )}

                              {/* Slot 2B: Exportar JSON */}
                              <button
                                type="button"
                                onClick={() => exportarExamenAJSON(item)}
                                className="h-7 w-7 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 flex items-center justify-center transition-colors cursor-pointer border border-transparent hover:border-indigo-200 dark:hover:border-indigo-800 shrink-0"
                                title="Exportar examen a JSON"
                              >
                                <i className="fa-solid fa-file-arrow-down text-[10px]"></i>
                              </button>

                              {/* Slot 3: Eliminar */}
                              <button
                                type="button"
                                onClick={() => onEliminarExamen(item.id, item.titulo)}
                                className="h-7 w-7 rounded-lg text-slate-500 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center transition-colors cursor-pointer border border-transparent hover:border-rose-200 dark:hover:border-rose-800 shrink-0"
                                title="Eliminar examen del banco"
                              >
                                <i className="fa-solid fa-trash-can text-[10px]"></i>
                              </button>

                              {/* Slot 4: Iniciar (ancho fijo para alineación vertical idéntica en toda la tabla) */}
                              <button
                                type="button"
                                onClick={() => cargarExamenPrecargado(item)}
                                className="w-[76px] h-7 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-bold shadow-2xs transition-all flex items-center justify-center gap-1 cursor-pointer shrink-0"
                                title="Cargar y resolver examen"
                              >
                                <span>Iniciar</span>
                                <i className="fa-solid fa-play text-[8px]"></i>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
          /* VISTA TARJETAS CON ETIQUETADO INTEGRADO */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {examenesPaginados.map((ex) => {
              const categoriaActual: CategoriaExamen = ex.categoria || deducirCategoriaExamen(ex.tipo, ex.origen);
              const catInfo = CATEGORIAS_EXAMEN_INFO[categoriaActual];
              const tipoEx: TipoPrueba = ex.tipo === 'supuesto' ? 'supuesto' : 'unitario';
              const esCompatibleUnificar = tipoEx === tipoUnificar;
              const posicionUnificar = idsParaUnificar.indexOf(ex.id);
              const seleccionadoParaUnificar = posicionUnificar !== -1;
              const motivoBloqueoUnificar =
                modoUnificar && esCompatibleUnificar && !seleccionadoParaUnificar
                  ? evaluarMotivoBloqueoUnificar(ex)
                  : null;
              const bloqueoSeleccionUnificar = Boolean(motivoBloqueoUnificar);

              return (
                <div
                  key={ex.id}
                  className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 shadow-xs border-l-4 group ${
                    seleccionadoParaUnificar
                      ? 'border-amber-400 border-l-amber-500 bg-amber-50/60 dark:bg-amber-950/25 ring-2 ring-amber-400/70'
                      : modoUnificar && !esCompatibleUnificar
                      ? 'border-slate-200/80 dark:border-slate-700/70 border-l-slate-300 bg-white dark:bg-slate-850 opacity-45'
                      : 'border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-850 hover:border-sky-400 dark:hover:border-sky-500 hover:shadow-md border-l-sky-500'
                  }`}
                >
                  <div className="space-y-2">
                    {/* Barra de selección para Unificar Exámenes */}
                    {modoUnificar && esCompatibleUnificar && (
                      <label
                        title={motivoBloqueoUnificar || undefined}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-colors ${
                          bloqueoSeleccionUnificar
                            ? 'opacity-50 cursor-not-allowed bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
                            : seleccionadoParaUnificar
                            ? 'cursor-pointer bg-amber-100/90 dark:bg-amber-900/50 border-amber-400 dark:border-amber-600 text-amber-950 dark:text-amber-100'
                            : 'cursor-pointer bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 hover:bg-amber-100/80'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={seleccionadoParaUnificar}
                            disabled={bloqueoSeleccionUnificar}
                            onChange={() => toggleSeleccionExamenUnificar(ex.id)}
                            className="h-4 w-4 rounded border-amber-400 text-amber-600 accent-amber-600 cursor-pointer disabled:cursor-not-allowed shrink-0"
                          />
                          <span className="truncate">
                            {seleccionadoParaUnificar
                              ? tipoUnificar === 'supuesto'
                                ? `Seleccionado como Parte ${aNumeroRomano(posicionUnificar + 1)}`
                                : `Seleccionado como Bloque #${posicionUnificar + 1}`
                              : bloqueoSeleccionUnificar
                              ? 'Excede el límite'
                              : 'Seleccionar para unificar'}
                          </span>
                        </span>
                        {seleccionadoParaUnificar && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[9px] font-black uppercase shrink-0">
                            {tipoUnificar === 'supuesto'
                              ? `Parte ${aNumeroRomano(posicionUnificar + 1)}`
                              : `#${posicionUnificar + 1}`}
                          </span>
                        )}
                      </label>
                    )}

                    {/* Selectores de Categoría y Ámbito en Tarjeta */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {/* Categoría Selector */}
                        <div className="relative inline-block">
                          <div
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[8.5px] font-black border transition-all cursor-pointer ${catInfo.bgBadge} ${catInfo.textBadge} ${catInfo.borderBadge}`}
                          >
                            <i className={`fa-solid ${catInfo.icon} text-[8px]`}></i>
                            <span>{catInfo.label}</span>
                            <i className="fa-solid fa-chevron-down text-[6.5px] opacity-70"></i>
                          </div>
                          <select
                            value={categoriaActual}
                            onChange={(e) => cambiarCategoria(ex.id, e.target.value as CategoriaExamen)}
                            aria-label={`Cambiar categoría para ${ex.titulo}`}
                            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                          >
                            {CATEGORIAS_EXAMEN_LISTA.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Ámbito Selector */}
                        <div className="relative inline-block">
                          <div
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[8.5px] font-black border transition-all cursor-pointer ${
                              (AMBITOS_INFO[ex.ambito] || AMBITOS_INFO['AGE']).badgeClass
                            }`}
                          >
                            <span>{(AMBITOS_INFO[ex.ambito] || AMBITOS_INFO['AGE']).label}</span>
                            <i className="fa-solid fa-chevron-down text-[6.5px] opacity-70"></i>
                          </div>
                          <select
                            value={ex.ambito || 'AGE'}
                            onChange={(e) => cambiarAmbito(ex.id, e.target.value as ConvocatoriaAmbito)}
                            aria-label={`Cambiar ámbito para ${ex.titulo}`}
                            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                          >
                            {AMBITOS_LISTA.map((amb) => (
                              <option key={amb.id} value={amb.id}>
                                {amb.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <span className="text-[9px] font-mono text-slate-400 font-bold">{ex.fecha}</span>
                    </div>

                    <div className="flex items-start justify-between gap-1.5">
                      <div className="flex items-start gap-1.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (onToggleImportanteExamen) {
                              onToggleImportanteExamen(ex.id);
                            } else {
                              onExamenCargado({ ...ex, importante: !ex.importante });
                            }
                          }}
                          className={`p-0.5 cursor-pointer shrink-0 mt-0.5 transition-transform hover:scale-110 ${
                            ex.importante
                              ? 'text-amber-500 hover:text-amber-600'
                              : 'text-slate-300 dark:text-slate-600 hover:text-amber-400'
                          }`}
                          title={ex.importante ? 'Quitar marca de importante' : 'Marcar test como importante / relevante'}
                          aria-label={ex.importante ? 'Quitar marca de importante' : 'Marcar como importante'}
                        >
                          <i className={`${ex.importante ? 'fa-solid' : 'fa-regular'} fa-star text-xs`}></i>
                        </button>
                        <h4 className="text-xs font-black text-slate-900 dark:text-white leading-snug whitespace-normal break-words group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                          {ex.titulo}
                        </h4>
                      </div>
                      <button
                        type="button"
                        onClick={() => abrirRenombrar(ex)}
                        className="text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 p-0.5 cursor-pointer shrink-0"
                        title="Renombrar este examen"
                      >
                        <i className="fa-solid fa-pen-to-square text-[10px]"></i>
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-1 text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                      <span className="line-clamp-1" title={obtenerLeyesNormalizadasDeExamen(ex).join(', ')}>
                        Catalogación: {obtenerLeyesNormalizadasDeExamen(ex).join(', ') || 'Temario oficial C1'}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setExamenCatalogandoDosNiveles(ex)}
                          className="text-[9px] font-mono font-black px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 cursor-pointer"
                          title="Editar catalogación en 2 niveles (Bloque / Tema / Ley por examen y pregunta)"
                        >
                          {ex.bloque || 'B3'}
                          {ex.leyPrincipal && ex.leyPrincipal !== 'OTRAS' ? `·${ex.leyPrincipal}` : ''}
                        </button>
                        <button
                          type="button"
                          onClick={() => setExamenEditandoLeyes(ex)}
                          className="text-[9.5px] text-indigo-600 hover:text-indigo-800 dark:text-indigo-400 font-bold shrink-0 flex items-center gap-0.5 cursor-pointer"
                          title="Catalogar como Test oficial, Supuesto oficial, leyes BOE o temas de informática"
                        >
                          <i className="fa-solid fa-tags text-[8.5px]"></i>
                          <span>Catalogar</span>
                        </button>
                      </div>
                    </div>

                    {/* Indicador de Intentos en Historial */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {(() => {
                        const intentos = (historialPruebas || []).filter(
                          (h) => h.testBaseId === ex.id || h.id === ex.id
                        );
                        if (intentos.length === 0) {
                          return (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700">
                              Sin realizar
                            </span>
                          );
                        }
                        const mejorPD = Math.max(
                          ...intentos.map((i) => Number(i.resultado?.puntuacionDirecta || 0))
                        );
                        return (
                          <>
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 flex items-center gap-1">
                              <i className="fa-solid fa-clock-rotate-left text-[8px]"></i>
                              <span>{intentos.length} {intentos.length === 1 ? 'intento' : 'intentos'}</span>
                            </span>
                            <span className="text-[9px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                              Mejor: {mejorPD.toFixed(2)} PD
                            </span>
                          </>
                        );
                      })()}
                      {renderInsigniaUsoModulo(ex)}
                    </div>

                    {ex.contextoCaso && (
                      <p className="text-[9px] text-amber-700 dark:text-amber-400 bg-amber-50/60 dark:bg-amber-950/20 p-1.5 rounded border border-amber-200 dark:border-amber-800/50 line-clamp-2">
                        <i className="fa-solid fa-scroll mr-1"></i>
                        {ex.contextoCaso.substring(0, 110)}...
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
                    <div className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <span>{ex.preguntas.filter((p) => !p.esReserva).length} Preguntas</span>
                      {ex.preguntas.some((p) => p.esReserva) && (
                        <span className="text-[9px] font-black px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-mono">
                          + {ex.preguntas.filter((p) => p.esReserva).length} Reserva
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap justify-end">
                      <button
                        type="button"
                        onClick={() => abrirEditorRespuestas(ex, 'banco')}
                        className="h-7 px-2 rounded-lg text-emerald-700 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/50 hover:bg-emerald-100 border border-emerald-300 dark:border-emerald-800 flex items-center gap-1 text-[9.5px] font-bold transition-colors cursor-pointer"
                        title="Editar qué respuestas son correctas (si el test ya se realizó, recalcula automáticamente respuestas y nota)"
                      >
                        <i className="fa-solid fa-key text-[9px] text-emerald-600"></i>
                        <span>Respuestas</span>
                      </button>
                      {ex.preguntas.some((p) => p.esReserva) && (
                        <button
                          type="button"
                          onClick={() => {
                            const sinRes = eliminarReservasYConvertirATodasOrdinarias(ex);
                            onExamenCargado(sinRes);
                            setMensajeExito(`¡Preguntas de reserva eliminadas en "${ex.titulo}"! Ahora todas son ordinarias.`);
                          }}
                          className="h-7 px-2 rounded-lg text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/60 border border-amber-300 dark:border-amber-800 flex items-center gap-1 text-[9.5px] font-bold transition-colors cursor-pointer"
                          title="Convertir todas las preguntas de reserva a ordinarias"
                        >
                          <i className="fa-solid fa-scissors text-[9px]"></i>
                          <span>Quitar reservas</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => abrirRenombrar(ex)}
                        className="h-7 w-7 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-xs transition-colors cursor-pointer"
                        title="Renombrar examen"
                      >
                        <i className="fa-solid fa-pen-to-square"></i>
                      </button>
                      {onExportarExamenPDF && (
                        <button
                          type="button"
                          onClick={() => onExportarExamenPDF(ex)}
                          className="h-7 px-2 rounded-lg text-rose-700 dark:text-rose-300 bg-rose-50/70 dark:bg-rose-950/40 hover:bg-rose-100 border border-rose-200 dark:border-rose-800 flex items-center gap-1 text-[10px] font-bold transition-colors cursor-pointer"
                          title="Exportar test o supuesto en PDF oficial + Plantilla de hoja de respuestas en blanco"
                        >
                          <i className="fa-solid fa-file-pdf text-[10px] text-rose-600"></i>
                          <span>PDF</span>
                        </button>
                      )}
                      <button
                        onClick={() => exportarExamenAJSON(ex)}
                        className="h-7 px-2 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 border border-slate-200 dark:border-slate-700 flex items-center gap-1 text-[10px] font-bold transition-colors cursor-pointer"
                        title="Exportar examen a archivo .json"
                      >
                        <i className="fa-solid fa-file-code text-[10px] text-indigo-500"></i>
                        <span>JSON</span>
                      </button>
                      <button
                        onClick={() => onEliminarExamen(ex.id, ex.titulo)}
                        className="h-7 w-7 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center justify-center transition-colors text-xs cursor-pointer"
                        title="Eliminar examen del banco"
                      >
                        <i className="fa-solid fa-trash-can"></i>
                      </button>
                      {(() => {
                        const intentos = (historialPruebas || []).filter(
                          (h) => h.testBaseId === ex.id || h.id === ex.id
                        );
                        if (intentos.length === 0 || !onVerHistorialDeTest) return null;
                        return (
                          <button
                            type="button"
                            onClick={() => onVerHistorialDeTest(ex.id)}
                            className="py-1 px-2.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 border border-indigo-200 dark:border-indigo-800 rounded-lg text-[10px] font-bold shadow-2xs transition-all flex items-center gap-1 cursor-pointer"
                            title={`Ver los ${intentos.length} intentos en el Historial`}
                          >
                            <i className="fa-solid fa-clock-rotate-left text-[8px]"></i>
                            <span>Historial ({intentos.length})</span>
                          </button>
                        );
                      })()}
                      <button
                        onClick={() => cargarExamenPrecargado(ex)}
                        className="py-1 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-bold shadow-2xs transition-all flex items-center gap-1 cursor-pointer"
                      >
                        <span>Realizar Prueba</span>
                        <i className="fa-solid fa-play text-[8px]"></i>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {renderPaginacionBanco('inferior')}
          </>
        )}
      </div>

      {/* MODAL DE RENOMBRAR EXAMEN EN IMPORTADOR */}
      {examenEditando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center gap-3 text-indigo-600 dark:text-indigo-400">
              <div className="h-9 w-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-sm font-bold shrink-0">
                <i className="fa-solid fa-pen-to-square"></i>
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Renombrar Examen
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Modifica el nombre oficial o descriptivo del examen
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                Nuevo Título
              </label>
              <input
                type="text"
                value={nuevoTitulo}
                onChange={(e) => setNuevoTitulo(e.target.value)}
                placeholder="Nombre del examen..."
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
                autoFocus
              />
            </div>

            <div className="flex justify-end items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setExamenEditando(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!nuevoTitulo.trim()}
                onClick={() => {
                  try {
                    onExamenCargado({ ...examenEditando, titulo: nuevoTitulo.trim() });
                  } catch (err) {
                    console.error('Error al renombrar examen:', err);
                  } finally {
                    setExamenEditando(null);
                  }
                }}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <i className="fa-solid fa-check text-[11px]"></i>
                <span>Guardar Nombre</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE PROCESO Y AUDITORÍA DE IMPORTACIÓN TXT / JSON */}
      {modalImportacion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-5 max-h-[90vh] flex flex-col">
            {/* Header del modal */}
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700/80 pb-3">
              <div className="flex items-center gap-3">
                <div
                  className={`h-10 w-10 rounded-xl flex items-center justify-center text-lg font-bold shrink-0 ${
                    modalImportacion.fase === 'procesando'
                      ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 animate-pulse'
                      : 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  <i
                    className={`fa-solid ${
                      modalImportacion.fase === 'procesando' ? 'fa-arrows-rotate fa-spin' : 'fa-clipboard-check'
                    }`}
                  ></i>
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <span>
                      {modalImportacion.fase === 'procesando'
                        ? 'Procesando Archivo de Examen'
                        : 'Auditoría y Confirmación de Examen'}
                    </span>
                    <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded font-bold bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                      Formato .TXT / .JSON
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {modalImportacion.fase === 'procesando'
                      ? 'Analizando enunciados (1.a pregunta), opciones (a, b, c, d) y plantilla (1.b, 2.a)...'
                      : 'Verifica los datos del test antes de guardarlo en tu banco oficial.'}
                  </p>
                </div>
              </div>

              {modalImportacion.fase === 'auditado' && (
                <button
                  type="button"
                  onClick={() => setModalImportacion(null)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer p-1"
                >
                  <i className="fa-solid fa-xmark text-base"></i>
                </button>
              )}
            </div>

            {/* FASE 1: PROCESANDO Y ANALIZANDO EN VIVO */}
            {modalImportacion.fase === 'procesando' && (
              <div className="py-6 px-4 space-y-6">
                <div className="space-y-4">
                  {[
                    {
                      paso: 1,
                      label: 'Lectura y normalización del documento (.txt / .json)',
                      desc: 'Validando codificación de caracteres y saltos de línea',
                    },
                    {
                      paso: 2,
                      label: 'Detección de preguntas ("1.a pregunta.", "1.", "Pregunta 1...")',
                      desc: `${modalImportacion.auditoria.totalPreguntas} preguntas identificadas`,
                    },
                    {
                      paso: 3,
                      label: 'Extracción de opciones de respuesta ("a), b), c) y d)")',
                      desc: 'Validando 4 alternativas por pregunta',
                    },
                    {
                      paso: 4,
                      label: 'Localización y vinculación de plantilla ("1.b, 2.a...")',
                      desc: `${modalImportacion.auditoria.totalClavesPlantilla} soluciones oficiales vinculadas`,
                    },
                  ].map((p) => {
                    const completado = modalImportacion.pasoActual >= p.paso;
                    const enCurso = modalImportacion.pasoActual === p.paso - 1;
                    return (
                      <div key={p.paso} className="flex items-start gap-3.5">
                        <div
                          className={`h-7 w-7 rounded-full flex items-center justify-center text-xs shrink-0 font-bold transition-all ${
                            completado
                              ? 'bg-emerald-500 text-white'
                              : enCurso
                              ? 'bg-indigo-600 text-white ring-4 ring-indigo-100 dark:ring-indigo-950/60'
                              : 'bg-slate-100 dark:bg-slate-700 text-slate-400'
                          }`}
                        >
                          {completado ? (
                            <i className="fa-solid fa-check"></i>
                          ) : enCurso ? (
                            <i className="fa-solid fa-spinner fa-spin text-[10px]"></i>
                          ) : (
                            p.paso
                          )}
                        </div>
                        <div className="space-y-0.5">
                          <div
                            className={`text-xs font-bold ${
                              completado
                                ? 'text-slate-900 dark:text-white'
                                : enCurso
                                ? 'text-indigo-600 dark:text-indigo-400 font-black'
                                : 'text-slate-400'
                            }`}
                          >
                            {p.label}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {p.desc}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Barra de progreso visual */}
                <div className="space-y-1.5 pt-2">
                  <div className="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-indigo-600 h-full rounded-full transition-all duration-300"
                      style={{ width: `${(modalImportacion.pasoActual / 4) * 100}%` }}
                    ></div>
                  </div>
                  <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                    <span>Paso {modalImportacion.pasoActual} de 4</span>
                    <span>{Math.round((modalImportacion.pasoActual / 4) * 100)}% completado</span>
                  </div>
                </div>
              </div>
            )}

            {/* FASE 2: RESUMEN AUDITADO Y VISTA PREVIA */}
            {modalImportacion.fase === 'auditado' && (
              <div className="space-y-4 overflow-y-auto pr-1 flex-1">
                {/* Formulario de metadatos del examen */}
                <div className="space-y-3 bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-200 dark:border-slate-700">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                      Título o Nombre del Examen
                    </label>
                    <input
                      type="text"
                      value={modalImportacion.tituloEditado}
                      onChange={(e) =>
                        setModalImportacion((prev) =>
                          prev ? { ...prev, tituloEditado: e.target.value } : null
                        )
                      }
                      className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                      placeholder="Título oficial o descriptivo..."
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                        Categoría
                      </label>
                      <select
                        value={modalImportacion.categoriaSeleccionada}
                        onChange={(e) =>
                          setModalImportacion((prev) =>
                            prev ? { ...prev, categoriaSeleccionada: e.target.value as CategoriaExamen } : null
                          )
                        }
                        className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
                      >
                        {CATEGORIAS_EXAMEN_LISTA.map((catItem) => (
                          <option key={catItem.id} value={catItem.id}>
                            {catItem.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                        Ámbito Territorial
                      </label>
                      <select
                        value={modalImportacion.ambitoSeleccionado}
                        onChange={(e) =>
                          setModalImportacion((prev) =>
                            prev ? { ...prev, ambitoSeleccionado: e.target.value as ConvocatoriaAmbito } : null
                          )
                        }
                        className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
                      >
                        {AMBITOS_LISTA.map((ambItem) => (
                          <option key={ambItem.id} value={ambItem.id}>
                            {ambItem.label} ({ambItem.id})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Selector de Leyes y Temario de Informática en la Importación */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                    <div className="flex items-center justify-between flex-wrap gap-1">
                      <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                        Leyes y Normas BOE / Temario de Informática ({modalImportacion.leyesSeleccionadas.length} asignadas)
                      </label>
                      <button
                        type="button"
                        onClick={() => setMostrarSelectorLeyesImportacion(true)}
                        className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 flex items-center gap-1 cursor-pointer"
                      >
                        <i className="fa-solid fa-plus text-[9.5px]"></i>
                        <span>Seleccionar de toda la legislación e informática</span>
                      </button>
                    </div>

                    <div className="p-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl min-h-[42px] flex items-center flex-wrap gap-1.5">
                      {modalImportacion.leyesSeleccionadas && modalImportacion.leyesSeleccionadas.length > 0 ? (
                        modalImportacion.leyesSeleccionadas.map((ley, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 py-0.5 px-2 rounded-md bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-800 text-[10px] text-indigo-800 dark:text-indigo-200 font-medium"
                          >
                            <span className="truncate max-w-[200px]">{ley}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setModalImportacion((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        leyesSeleccionadas: prev.leyesSeleccionadas.filter((_, i) => i !== idx),
                                      }
                                    : null
                                );
                              }}
                              className="hover:text-rose-500 p-0.5 cursor-pointer shrink-0"
                            >
                              <i className="fa-solid fa-xmark text-[9px]"></i>
                            </button>
                          </span>
                        ))
                      ) : (
                        <div className="flex items-center justify-between w-full text-slate-400 text-[11px] italic">
                          <span>Sin leyes o temas específicos asignados todavía.</span>
                          <button
                            type="button"
                            onClick={() => setMostrarSelectorLeyesImportacion(true)}
                            className="text-indigo-600 dark:text-indigo-400 font-bold not-italic hover:underline cursor-pointer"
                          >
                            + Asignar ahora
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Tarjetas de auditoría técnica */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 rounded-xl shadow-2xs">
                    <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block">
                      Preguntas Detectadas
                    </span>
                    <span className="text-xl font-black font-mono text-slate-900 dark:text-white mt-0.5 block">
                      {modalImportacion.auditoria.totalPreguntas}
                    </span>
                    <span className="text-[10px] text-slate-500 block">
                      {modalImportacion.auditoria.totalOrdinarias} ord. + {modalImportacion.auditoria.totalReservas} res.
                    </span>
                  </div>

                  <div className="bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-800/80 p-3 rounded-xl shadow-2xs">
                    <span className="text-[9px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block">
                      Plantilla Oficial
                    </span>
                    <span className="text-xl font-black font-mono text-emerald-600 dark:text-emerald-400 mt-0.5 block">
                      {modalImportacion.auditoria.porcentajePlantillaEmparejada}%
                    </span>
                    <span className="text-[10px] text-slate-500 block">
                      {modalImportacion.auditoria.totalClavesPlantilla} claves encontradas
                    </span>
                  </div>

                  <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 rounded-xl shadow-2xs">
                    <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block">
                      Tipo de Cuestionario
                    </span>
                    <span className="text-xs font-black text-indigo-600 dark:text-indigo-400 mt-1 block">
                      {modalImportacion.auditoria.tipoDetectado === 'supuesto' ? 'Supuesto Práctico' : 'Test Teórico C1'}
                    </span>
                    <span className="text-[10px] text-slate-500 block">
                      4 alternativas por pregunta
                    </span>
                  </div>
                </div>

                {/* Aviso automático de preguntas duplicadas descartadas */}
                {modalImportacion.auditoria.duplicadosEliminadosCount > 0 && (
                  <div className="bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 rounded-xl p-3 flex items-start gap-2.5 text-xs text-sky-900 dark:text-sky-200">
                    <i className="fa-solid fa-clone text-sky-600 dark:text-sky-400 mt-0.5 shrink-0"></i>
                    <div>
                      <span className="font-bold">Prevención de duplicados aplicada:</span>{' '}
                      Se detectaron y descartaron automáticamente{' '}
                      <span className="font-black">
                        {modalImportacion.auditoria.duplicadosEliminadosCount}{' '}
                        {modalImportacion.auditoria.duplicadosEliminadosCount === 1
                          ? 'pregunta repetida'
                          : 'preguntas repetidas'}
                      </span>{' '}
                      con idéntico enunciado normalizado dentro de este examen.
                    </div>
                  </div>
                )}

                {/* Validación previa: Aviso de opciones vacías, muy cortas (<2 chars) o truncadas */}
                {(() => {
                  const alertasOpciones = validarOpcionesIncompletasExamen(
                    modalImportacion.auditoria.examen.preguntas
                  );
                  if (alertasOpciones.length === 0) return null;
                  const preguntasAfectadas = Array.from(
                    new Set(
                      alertasOpciones.map((a) =>
                        a.esReserva ? `Reserva ${a.numeroReserva || a.preguntaId}` : `#${a.preguntaId}`
                      )
                    )
                  );
                  return (
                    <div className="bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 rounded-xl p-3.5 space-y-2.5">
                      <div className="flex items-start gap-2.5">
                        <i className="fa-solid fa-triangle-exclamation text-amber-600 dark:text-amber-400 text-sm mt-0.5 shrink-0"></i>
                        <div className="space-y-0.5 text-xs">
                          <div className="font-black text-amber-900 dark:text-amber-200">
                            Aviso de validación: {alertasOpciones.length}{' '}
                            {alertasOpciones.length === 1 ? 'opción incompleta o truncada' : 'opciones incompletas o truncadas'} detectadas
                          </div>
                          <p className="text-[11px] text-amber-800 dark:text-amber-300">
                            Revisa y completa el texto antes de guardar en las preguntas:{' '}
                            <span className="font-mono font-bold">{preguntasAfectadas.join(', ')}</span>.
                          </p>
                        </div>
                      </div>

                      <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                        {alertasOpciones.map((alerta) => {
                          const etiquetaP = alerta.esReserva
                            ? `Reserva ${alerta.numeroReserva || alerta.preguntaId}`
                            : `Pregunta #${alerta.preguntaId}`;
                          const opcionActual =
                            modalImportacion.auditoria.examen.preguntas[alerta.preguntaIndex]?.opciones.find(
                              (o) => o.id === alerta.opcionId
                            )?.texto || '';
                          return (
                            <div
                              key={`${alerta.preguntaIndex}-${alerta.opcionId}`}
                              className="bg-white dark:bg-slate-800/90 border border-amber-200 dark:border-amber-800 rounded-lg p-2.5 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-black text-amber-900 dark:text-amber-200 font-mono">
                                  {etiquetaP} · Opción {alerta.opcionId})
                                </span>
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300">
                                  {alerta.motivo === 'vacia'
                                    ? 'Vacía'
                                    : alerta.motivo === 'demasiado_corta'
                                    ? '< 2 caracteres'
                                    : 'Posiblemente truncada'}
                                </span>
                              </div>
                              <input
                                type="text"
                                value={opcionActual}
                                onChange={(e) =>
                                  editarTextoOpcionEnImportacion(
                                    alerta.preguntaIndex,
                                    alerta.opcionId,
                                    e.target.value
                                  )
                                }
                                placeholder={`Escribe el texto completo de la opción ${alerta.opcionId})...`}
                                className="w-full bg-amber-50/40 dark:bg-slate-900 border border-amber-300 dark:border-amber-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Visualización e Inyección Rápida de Plantilla en la Importación */}
                <div className="space-y-2.5 bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700">
                  <div className="flex items-center justify-between text-xs flex-wrap gap-2">
                    <span className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <i className="fa-solid fa-key text-[10px] text-amber-500"></i>
                      <span>Plantilla de Respuestas Correctas (puedes corregir cualquier respuesta antes de importar):</span>
                    </span>
                    <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                      Haz clic en A, B, C o D debajo para cambiar cualquier respuesta
                    </span>
                  </div>

                  {/* Pegar / aplicar plantilla rápida en texto */}
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={plantillaRapidaImportacion}
                      onChange={(e) => setPlantillaRapidaImportacion(e.target.value)}
                      placeholder="Corregir por lote (ej: 1.b, 2.a, 15.d, R1.c, 22.ANULADA)..."
                      className="flex-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={handleAplicarPlantillaRapidaEnImportacion}
                      disabled={!plantillaRapidaImportacion.trim()}
                      className="py-1.5 px-3 bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 flex items-center justify-center gap-1.5"
                    >
                      <i className="fa-solid fa-wand-magic-sparkles text-[10px]"></i>
                      <span>Aplicar Claves</span>
                    </button>
                  </div>

                  {avisoPlantillaImportacion && (
                    <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1 rounded-lg">
                      {avisoPlantillaImportacion}
                    </div>
                  )}

                  {/* Mapa compacto de todas las claves actuales */}
                  <div className="flex flex-wrap gap-1.5 pt-1 max-h-28 overflow-y-auto">
                    {modalImportacion.auditoria.examen.preguntas.map((p, idx) => {
                      const corr = p.opciones.find((o) => o.esCorrecta)?.id || 'A';
                      const etiquetaNum = p.esReserva ? `R${p.numeroReserva || idx + 1}` : `${p.id}`;
                      return (
                        <span
                          key={`${p.id}-${idx}`}
                          className={`inline-flex items-center gap-1 py-0.5 px-2 border rounded-md text-[10px] font-mono font-bold ${
                            p.esAnulada
                              ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                              : p.esReserva
                              ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <span className="text-slate-400">{etiquetaNum}.</span>
                          <span className="text-emerald-600 dark:text-emerald-400 font-black">
                            {p.esAnulada ? 'ANUL' : corr}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                </div>

                {/* Acordeón interactivo para previsualizar y EDITAR las respuestas correctas de todas las preguntas */}
                <div className="border border-indigo-200 dark:border-indigo-800/80 rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setModalImportacion((prev) =>
                        prev ? { ...prev, mostrarPreguntas: !prev.mostrarPreguntas } : null
                      )
                    }
                    className="w-full flex items-center justify-between p-3 bg-indigo-50/70 dark:bg-indigo-950/50 hover:bg-indigo-100/70 dark:hover:bg-indigo-900/50 transition-colors text-xs font-bold text-indigo-900 dark:text-indigo-200 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <i className="fa-solid fa-check-double text-indigo-600 dark:text-indigo-400"></i>
                      <span>
                        Revisar y Editar Respuestas Correctas Pregunta por Pregunta ({modalImportacion.auditoria.totalPreguntas})
                      </span>
                    </span>
                    <i
                      className={`fa-solid fa-chevron-down transition-transform ${
                        modalImportacion.mostrarPreguntas ? 'rotate-180' : ''
                      }`}
                    ></i>
                  </button>

                  {modalImportacion.mostrarPreguntas && (
                    <div className="p-3 max-h-72 overflow-y-auto space-y-3 divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-850">
                      {modalImportacion.auditoria.examen.preguntas.map((p, pIdx) => {
                        const letraCorrecta = p.opciones.find((o) => o.esCorrecta)?.id || 'A';
                        return (
                          <div key={`${p.id}-${pIdx}`} className="pt-2.5 first:pt-0 space-y-2 text-xs">
                            <div className="flex items-start justify-between gap-2">
                              <div className="font-bold text-slate-800 dark:text-slate-100 leading-snug">
                                <span className="text-indigo-600 dark:text-indigo-400 font-mono mr-1.5">
                                  {p.esReserva ? `R${p.numeroReserva || pIdx + 1}.` : `${p.id}.`}
                                </span>
                                {p.enunciado}
                              </div>

                              {/* Botonera rápida A / B / C / D / Anulada */}
                              <div className="flex items-center gap-1 shrink-0">
                                {(['A', 'B', 'C', 'D'] as const).map((letra) => {
                                  const activa = !p.esAnulada && letraCorrecta === letra;
                                  return (
                                    <button
                                      key={letra}
                                      type="button"
                                      onClick={() => cambiarOpcionCorrectaEnImportacion(pIdx, letra)}
                                      className={`h-6 w-6 rounded-md font-mono text-[10px] font-black transition-all cursor-pointer border ${
                                        activa
                                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs scale-105'
                                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                                      }`}
                                      title={`Marcar ${letra} como respuesta correcta`}
                                    >
                                      {letra}
                                    </button>
                                  );
                                })}
                                <button
                                  type="button"
                                  onClick={() => toggleAnuladaEnImportacion(pIdx)}
                                  className={`h-6 px-1.5 rounded-md font-mono text-[9px] font-bold transition-all cursor-pointer border ${
                                    p.esAnulada
                                      ? 'bg-rose-600 text-white border-rose-600'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700 hover:border-rose-400'
                                  }`}
                                  title="Marcar o desmarcar pregunta como Anulada"
                                >
                                  Anul.
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pl-4">
                              {p.opciones.map((o) => (
                                <div
                                  key={o.id}
                                  className={`py-1.5 px-2.5 rounded-lg text-[11px] flex items-start gap-1.5 text-left transition-all border ${
                                    o.esCorrecta && !p.esAnulada
                                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-400 dark:border-emerald-700 font-bold shadow-2xs'
                                      : 'bg-slate-50/60 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400 border-slate-200/70 dark:border-slate-700/70 hover:border-emerald-300'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => cambiarOpcionCorrectaEnImportacion(pIdx, o.id)}
                                    className="font-mono font-bold shrink-0 mt-0.5 hover:text-emerald-600 dark:hover:text-emerald-300 cursor-pointer"
                                    title={`Clic para establecer la opción ${o.id}) como respuesta correcta`}
                                  >
                                    {o.id})
                                  </button>
                                  <input
                                    type="text"
                                    value={o.texto}
                                    onChange={(e) =>
                                      editarTextoOpcionEnImportacion(pIdx, o.id, e.target.value)
                                    }
                                    aria-label={`Texto de la opción ${o.id}`}
                                    className="flex-1 min-w-0 bg-transparent border-b border-transparent hover:border-slate-300 dark:hover:border-slate-600 focus:border-indigo-500 focus:bg-white/80 dark:focus:bg-slate-900/80 rounded-xs px-1 py-0.5 text-[11px] focus:outline-none text-current"
                                  />
                                  {o.esCorrecta && !p.esAnulada && (
                                    <i className="fa-solid fa-circle-check text-emerald-500 text-[11px] shrink-0 mt-1"></i>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Footer con botones de confirmación */}
            {modalImportacion.fase === 'auditado' && (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-700/80">
                <button
                  type="button"
                  onClick={() => setModalImportacion(null)}
                  className="py-2 px-4 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer text-center"
                >
                  Cancelar
                </button>

                <div className="flex items-center gap-2 flex-wrap justify-end">
                  <button
                    type="button"
                    onClick={confirmarGuardarEnBanco}
                    className="py-2 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <i className="fa-solid fa-folder-plus text-[11px]"></i>
                    <span>Guardar en Banco de Exámenes</span>
                  </button>

                  <button
                    type="button"
                    onClick={confirmarYComenzarTest}
                    className="py-2 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <i className="fa-solid fa-play text-[10px]"></i>
                    <span>Guardar y Comenzar Test Ahora</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL DE CATALOGACIÓN EN DOS NIVELES (BLOQUE / TEMA / LEY POR EXAMEN Y PREGUNTA) */}
      {examenCatalogandoDosNiveles && (
        <CatalogacionDosNivelesModal
          examen={examenCatalogandoDosNiveles}
          onCerrar={() => setExamenCatalogandoDosNiveles(null)}
          onGuardar={(examenActualizado) => {
            if (onActualizarCatalogacionExamen) {
              onActualizarCatalogacionExamen(examenActualizado);
            } else {
              onExamenCargado(examenActualizado);
            }
            setExamenCatalogandoDosNiveles(null);
            setMensajeExito(
              `Catalogación en 2 niveles guardada en "${examenActualizado.titulo}" (${
                examenActualizado.bloque || 'B3'
              } · ${examenActualizado.leyPrincipal || 'OTRAS'}).`
            );
          }}
        />
      )}

      {/* MODAL GENERADOR CONFIGURABLE DE TESTS (70 PREGUNTAS O REPARTO EXACTO) */}
      {mostrarGeneradorTest70 && (
        <GeneradorTestConfigurableModal
          bancoExamenes={todosLosExamenes}
          onCerrar={() => setMostrarGeneradorTest70(false)}
          onGuardarEnBanco={(nuevoTest) => {
            onExamenCargado(nuevoTest);
            setMensajeExito(
              `Test configurable "${nuevoTest.titulo}" (${nuevoTest.preguntas.length} preguntas) guardado en el Banco.`
            );
          }}
          onGuardarEIniciar={(nuevoTest) => {
            onExamenCargado(nuevoTest);
            if (onIniciarExamenInmediato) {
              onIniciarExamenInmediato(nuevoTest);
            }
          }}
        />
      )}

      {/* MODAL DE SELECCIÓN DE LEGISLACIÓN E INFORMÁTICA PARA UN EXAMEN DEL BANCO */}
      {examenEditandoLeyes && (
        <SelectorLeyesEInformaticaModal
          isOpen={!!examenEditandoLeyes}
          onClose={() => setExamenEditandoLeyes(null)}
          seleccionadasIniciales={obtenerLeyesNormalizadasDeExamen(examenEditandoLeyes)}
          onGuardar={(nuevasLeyes) => {
            cambiarLeyes(examenEditandoLeyes.id, nuevasLeyes);
            setExamenEditandoLeyes(null);
            setMensajeExito(`Catalogación actualizada en "${examenEditandoLeyes.titulo}" (${nuevasLeyes.join(', ')}).`);
          }}
          tituloModal={`Catalogar Examen: ${examenEditandoLeyes.titulo}`}
          subtituloModal="Catalógalo como Test oficial o Supuesto oficial (para separarlo de búsquedas por leyes), o asigna sus leyes BOE y temas de informática"
        />
      )}

      {/* MODAL DE SELECCIÓN DE LEGISLACIÓN E INFORMÁTICA PARA EL EXAMEN EN IMPORTACIÓN */}
      {mostrarSelectorLeyesImportacion && modalImportacion && (
        <SelectorLeyesEInformaticaModal
          isOpen={mostrarSelectorLeyesImportacion}
          onClose={() => setMostrarSelectorLeyesImportacion(false)}
          seleccionadasIniciales={modalImportacion.leyesSeleccionadas || []}
          onGuardar={(nuevasLeyes) => {
            setModalImportacion((prev) =>
              prev ? { ...prev, leyesSeleccionadas: nuevasLeyes } : null
            );
            setMostrarSelectorLeyesImportacion(false);
          }}
          tituloModal="Seleccionar Legislación C1 AGE y Temario de Informática para la Importación"
          subtituloModal="Estas leyes y temas de informática quedarán asignados a este examen importado"
        />
      )}

      {/* MODAL EDITOR DE RESPUESTAS CORRECTAS Y RECÁLCULO AUTOMÁTICO DE NOTA */}
      {editorRespuestas && (() => {
        const intentoRef = editorRespuestas.intentoReferencia;
        const respuestasUsuarioNorm = intentoRef?.resultado?.respuestasUsuario
          ? normalizarMapaRespuestas(
              intentoRef.resultado.respuestasUsuario,
              editorRespuestas.preguntasEditadas,
              { referenciaResultado: intentoRef.resultado }
            )
          : null;

        const recalculoVivo =
          intentoRef && intentoRef.resultado && respuestasUsuarioNorm
            ? calcularResultadoExamenConReservas(
                editorRespuestas.preguntasEditadas,
                respuestasUsuarioNorm,
                editorRespuestas.examenOriginal.tipo,
                intentoRef.resultado.duracionSegundos || 0,
                intentoRef.resultado.fechaRealizacion || intentoRef.fecha,
                { formatoClavesEntrada: 'indice' }
              ).resultado
            : null;

        const esPreguntaModificadaEnEditor = (p: PreguntaExamen, idx: number): boolean => {
          const orig = editorRespuestas.examenOriginal.preguntas[idx];
          if (!orig) return false;
          const corrOrig = orig.opciones.find((o) => o.esCorrecta)?.id;
          const corrNueva = p.opciones.find((o) => o.esCorrecta)?.id;
          const cambioClaveOAnulada = corrOrig !== corrNueva || Boolean(orig.esAnulada) !== Boolean(p.esAnulada);
          const cambioEnunciado = p.enunciado !== orig.enunciado;
          const cambioTextoOpcion = p.opciones.some((o) => {
            const origOp = orig.opciones.find((oo) => oo.id === o.id);
            return origOp ? origOp.texto !== o.texto : true;
          });
          return cambioClaveOAnulada || cambioEnunciado || cambioTextoOpcion;
        };

        const totalModificadas = editorRespuestas.preguntasEditadas.filter((p, idx) =>
          esPreguntaModificadaEnEditor(p, idx)
        ).length;

        const preguntasConIndice = editorRespuestas.preguntasEditadas.map((p, idx) => ({ p, idx }));
        const preguntasFiltradasEditor = preguntasConIndice.filter(({ p, idx }) => {
          if (editorRespuestas.busqueda.trim()) {
            const q = editorRespuestas.busqueda.trim().toLowerCase();
            const numStr = p.esReserva ? `r${p.numeroReserva || idx + 1}` : `${p.id}`;
            const coincideTexto =
              numStr.includes(q) ||
              p.enunciado.toLowerCase().includes(q) ||
              p.opciones.some((o) => o.texto.toLowerCase().includes(q));
            if (!coincideTexto) return false;
          }

          if (editorRespuestas.filtro === 'falladas_intento' && respuestasUsuarioNorm) {
            const respU = respuestasUsuarioNorm[idx];
            const corr = p.opciones.find((o) => o.esCorrecta)?.id;
            return Boolean(respU && respU !== corr);
          }

          if (editorRespuestas.filtro === 'modificadas') {
            return esPreguntaModificadaEnEditor(p, idx);
          }

          if (editorRespuestas.filtro === 'reservas_anuladas') {
            return Boolean(p.esReserva || p.esAnulada);
          }

          return true;
        });

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in duration-150">
            <div className="bg-white dark:bg-slate-850 rounded-3xl max-w-5xl w-full p-4 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-700 flex flex-col max-h-[92vh] space-y-4">
              {/* Cabecera del Editor */}
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-start gap-3">
                  <div className="h-11 w-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center text-lg shadow-sm ring-4 ring-emerald-500/15 shrink-0">
                    <i className="fa-solid fa-key"></i>
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-tight">
                        Editor de Respuestas Correctas y Plantilla Oficial
                      </h3>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-mono text-[10px] font-black">
                        Banco de Exámenes / Importación
                      </span>
                      {totalModificadas > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 font-mono text-[10px] font-black">
                          {totalModificadas} {totalModificadas === 1 ? 'respuesta modificada' : 'respuestas modificadas'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">
                      {editorRespuestas.examenOriginal.titulo}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Selecciona qué opción (<strong>A, B, C o D</strong>) es la correcta o <strong>edita directamente el texto de cada respuesta y del enunciado</strong>. Si el test ya fue realizado, <strong>se actualizarán automáticamente tus aciertos/fallos y la nota en el Historial</strong>.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setEditorRespuestas(null)}
                  className="h-8 w-8 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>

              {/* Panel en vivo de Recálculo de Nota si el test ya ha sido realizado */}
              {intentoRef && intentoRef.resultado && recalculoVivo && (
                <div className="p-3.5 rounded-2xl bg-linear-to-r from-indigo-50/90 via-emerald-50/60 to-white dark:from-indigo-950/40 dark:via-emerald-950/30 dark:to-slate-800 border border-indigo-200 dark:border-indigo-800/80 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 text-xs font-black text-indigo-950 dark:text-indigo-200">
                      <i className="fa-solid fa-calculator text-indigo-600 dark:text-indigo-400"></i>
                      <span>Recálculo Automático en Vivo del Test Realizado:</span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      Al guardar, todos los intentos de este examen en tu Historial actualizarán sus respuestas corregidas y su nota oficial.
                    </p>
                  </div>

                  <div className="flex items-center gap-3 flex-wrap font-mono text-xs">
                    <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                      <span className="text-[9.5px] uppercase text-slate-400 block font-sans font-bold">
                        Antes
                      </span>
                      <span className="font-bold text-slate-700 dark:text-slate-300">
                        {Number(intentoRef.resultado.puntuacionDirecta).toFixed(2)} PD ·{' '}
                        {Number(intentoRef.resultado.puntuacionTransformada).toFixed(2)} PT
                      </span>
                      <span className="text-[10px] text-slate-400 block">
                        +{intentoRef.resultado.aciertos} / -{intentoRef.resultado.fallos} / {intentoRef.resultado.blancos}b
                      </span>
                    </div>

                    <i className="fa-solid fa-arrow-right text-indigo-500"></i>

                    <div className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border-2 border-emerald-400 dark:border-emerald-700 shadow-xs">
                      <span className="text-[9.5px] uppercase text-emerald-700 dark:text-emerald-300 block font-sans font-black">
                        Nueva Nota Actualizada
                      </span>
                      <span className="font-black text-emerald-800 dark:text-emerald-200">
                        {Number(recalculoVivo.puntuacionDirecta).toFixed(2)} PD ·{' '}
                        {Number(recalculoVivo.puntuacionTransformada).toFixed(2)} PT
                      </span>
                      <span className="text-[10px] text-emerald-700 dark:text-emerald-300 font-bold block">
                        +{recalculoVivo.aciertos} aciertos / -{recalculoVivo.fallos} fallos / {recalculoVivo.blancos} blancos
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Barra de aplicación rápida por lote + Mapa rápido de claves */}
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <i className="fa-solid fa-paste absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
                    <input
                      type="text"
                      value={editorRespuestas.plantillaRapida}
                      onChange={(e) =>
                        setEditorRespuestas((prev) =>
                          prev ? { ...prev, plantillaRapida: e.target.value } : null
                        )
                      }
                      placeholder="Pegar corrección rápida en bloque (ej: 1.b, 2.a, 14.d, R1.c, 20.ANULADA)..."
                      className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAplicarPlantillaRapidaEnEditor}
                    disabled={!editorRespuestas.plantillaRapida.trim()}
                    className="py-1.5 px-3.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
                  >
                    <i className="fa-solid fa-bolt text-[10px] text-amber-300"></i>
                    <span>Aplicar Claves en Lote</span>
                  </button>
                </div>

                {editorRespuestas.feedback && (
                  <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 rounded-xl">
                    {editorRespuestas.feedback}
                  </div>
                )}

                {/* Filtros y buscador de preguntas dentro del editor */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() =>
                        setEditorRespuestas((prev) => (prev ? { ...prev, filtro: 'todas' } : null))
                      }
                      className={`py-1 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                        editorRespuestas.filtro === 'todas'
                          ? 'bg-indigo-600 text-white'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Todas ({editorRespuestas.preguntasEditadas.length})
                    </button>

                    {respuestasUsuarioNorm && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditorRespuestas((prev) =>
                            prev ? { ...prev, filtro: 'falladas_intento' } : null
                          )
                        }
                        className={`py-1 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-all flex items-center gap-1 ${
                          editorRespuestas.filtro === 'falladas_intento'
                            ? 'bg-rose-600 text-white'
                            : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                        }`}
                      >
                        <i className="fa-solid fa-circle-xmark text-[10px]"></i>
                        <span>
                          Falladas en tu intento (
                          {
                            editorRespuestas.preguntasEditadas.filter((p, i) => {
                              const r = respuestasUsuarioNorm[i];
                              const c = p.opciones.find((o) => o.esCorrecta)?.id;
                              return Boolean(r && r !== c);
                            }).length
                          }
                          )
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setEditorRespuestas((prev) => (prev ? { ...prev, filtro: 'modificadas' } : null))
                      }
                      className={`py-1 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                        editorRespuestas.filtro === 'modificadas'
                          ? 'bg-amber-600 text-white'
                          : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                      }`}
                    >
                      Modificadas ({totalModificadas})
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setEditorRespuestas((prev) =>
                          prev ? { ...prev, filtro: 'reservas_anuladas' } : null
                        )
                      }
                      className={`py-1 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                        editorRespuestas.filtro === 'reservas_anuladas'
                          ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Reservas / Anuladas (
                      {editorRespuestas.preguntasEditadas.filter((p) => p.esReserva || p.esAnulada).length})
                    </button>
                  </div>

                  <div className="relative min-w-[220px]">
                    <i className="fa-solid fa-magnifying-glass absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-[10px]"></i>
                    <input
                      type="text"
                      value={editorRespuestas.busqueda}
                      onChange={(e) =>
                        setEditorRespuestas((prev) =>
                          prev ? { ...prev, busqueda: e.target.value } : null
                        )
                      }
                      placeholder="Buscar nº pregunta o texto..."
                      className="w-full pl-7 pr-3 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>

              {/* Listado de preguntas para editar la opción correcta */}
              <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                {preguntasFiltradasEditor.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400 font-medium border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl">
                    No hay preguntas que coincidan con el filtro seleccionado.
                  </div>
                ) : (
                  preguntasFiltradasEditor.map(({ p, idx }) => {
                    const letraCorrectaActual = p.opciones.find((o) => o.esCorrecta)?.id || 'A';
                    const orig = editorRespuestas.examenOriginal.preguntas[idx];
                    const letraCorrectaOrig = orig?.opciones.find((o) => o.esCorrecta)?.id || 'A';
                    const claveModificada =
                      letraCorrectaActual !== letraCorrectaOrig ||
                      Boolean(p.esAnulada) !== Boolean(orig?.esAnulada);
                    const textoModificado =
                      Boolean(orig && p.enunciado !== orig.enunciado) ||
                      Boolean(
                        orig &&
                          p.opciones.some((o) => {
                            const origOp = orig.opciones.find((oo) => oo.id === o.id);
                            return origOp ? origOp.texto !== o.texto : true;
                          })
                      );
                    const fueModificada = claveModificada || textoModificado;
                    const respUsuario = respuestasUsuarioNorm ? respuestasUsuarioNorm[idx] : undefined;
                    const esAciertoConClaveActual =
                      Boolean(respUsuario) && !p.esAnulada && respUsuario === letraCorrectaActual;

                    return (
                      <div
                        key={`edit-q-${p.id}-${idx}`}
                        className={`p-3.5 rounded-2xl border transition-all space-y-2.5 ${
                          fueModificada
                            ? 'bg-amber-50/40 dark:bg-amber-950/20 border-amber-400 dark:border-amber-700 shadow-xs'
                            : 'bg-white dark:bg-slate-800/90 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-md font-mono text-xs font-black ${
                                p.esReserva
                                  ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                                  : 'bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
                              }`}
                            >
                              {p.esReserva ? `Reserva R${p.numeroReserva || idx + 1}` : `Pregunta #${p.id}`}
                            </span>

                            <span className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                              Correcta: {p.esAnulada ? 'ANULADA' : letraCorrectaActual}
                            </span>

                            {claveModificada && (
                              <span className="text-[10px] font-mono font-bold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/80 px-2 py-0.5 rounded">
                                Antes: {orig?.esAnulada ? 'ANULADA' : letraCorrectaOrig} → Ahora:{' '}
                                {p.esAnulada ? 'ANULADA' : letraCorrectaActual}
                              </span>
                            )}
                            {textoModificado && (
                              <span className="text-[10px] font-mono font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-100 dark:bg-indigo-950/80 px-2 py-0.5 rounded flex items-center gap-1">
                                <i className="fa-solid fa-pen text-[8px]"></i>
                                Texto editado
                              </span>
                            )}

                            {respuestasUsuarioNorm && (
                              <span
                                className={`text-[10.5px] font-mono font-bold px-2 py-0.5 rounded border flex items-center gap-1 ${
                                  !respUsuario
                                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
                                    : esAciertoConClaveActual
                                    ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                                    : 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-700'
                                }`}
                              >
                                <i
                                  className={`fa-solid ${
                                    !respUsuario
                                      ? 'fa-minus'
                                      : esAciertoConClaveActual
                                      ? 'fa-check'
                                      : 'fa-xmark'
                                  } text-[9px]`}
                                ></i>
                                <span>
                                  Tu respuesta: {respUsuario || 'En blanco'}{' '}
                                  {respUsuario
                                    ? esAciertoConClaveActual
                                      ? '(Acierto)'
                                      : '(Fallo)'
                                    : ''}
                                </span>
                              </span>
                            )}
                          </div>

                          {/* Selector rápido A / B / C / D / Anulada */}
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-[10px] font-bold text-slate-400 mr-1">
                              Marcar correcta:
                            </span>
                            {(['A', 'B', 'C', 'D'] as const).map((letra) => {
                              const esActiva = !p.esAnulada && letraCorrectaActual === letra;
                              return (
                                <button
                                  key={letra}
                                  type="button"
                                  onClick={() => cambiarOpcionCorrectaEnEditor(idx, letra)}
                                  className={`h-7 w-7 rounded-lg font-mono text-xs font-black transition-all cursor-pointer border ${
                                    esActiva
                                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs scale-105'
                                      : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-600 hover:border-emerald-400'
                                  }`}
                                  title={`Establecer ${letra} como respuesta correcta`}
                                >
                                  {letra}
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              onClick={() => toggleAnuladaEnEditor(idx)}
                              className={`h-7 px-2 rounded-lg font-mono text-[10px] font-bold transition-all cursor-pointer border ${
                                p.esAnulada
                                  ? 'bg-rose-600 text-white border-rose-600'
                                  : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300 border-slate-200 dark:border-slate-600 hover:border-rose-400'
                              }`}
                              title="Marcar o desmarcar pregunta como Anulada (activa reserva si dispone de ella)"
                            >
                              {p.esAnulada ? 'Anulada ✓' : 'Anular'}
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                            <i className="fa-solid fa-pen text-[8.5px] text-indigo-400"></i>
                            <span>Enunciado (editable)</span>
                          </label>
                          <textarea
                            rows={2}
                            value={p.enunciado}
                            onChange={(e) => editarEnunciadoEnEditor(idx, e.target.value)}
                            className="w-full text-xs font-bold text-slate-800 dark:text-slate-100 leading-relaxed bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-700 rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900 resize-y"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {p.opciones.map((o) => {
                            const esCorrecta = o.esCorrecta && !p.esAnulada;
                            const fueMarcadaPorUsuario = respUsuario === o.id;
                            return (
                              <div
                                key={o.id}
                                className={`p-2 rounded-xl text-xs flex items-start gap-2 text-left transition-all border ${
                                  esCorrecta
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border-emerald-500 dark:border-emerald-600 font-bold ring-1 ring-emerald-500/20'
                                    : fueMarcadaPorUsuario
                                    ? 'bg-rose-50/70 dark:bg-rose-950/30 text-slate-700 dark:text-slate-200 border-rose-300 dark:border-rose-800'
                                    : 'bg-slate-50 dark:bg-slate-900/50 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => cambiarOpcionCorrectaEnEditor(idx, o.id)}
                                  className={`h-6 w-6 rounded-md font-mono text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5 cursor-pointer transition-transform hover:scale-105 ${
                                    esCorrecta
                                      ? 'bg-emerald-600 text-white shadow-2xs'
                                      : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-emerald-500 hover:text-white'
                                  }`}
                                  title={`Establecer la opción ${o.id}) como correcta`}
                                >
                                  {o.id}
                                </button>
                                <textarea
                                  rows={2}
                                  value={o.texto}
                                  onChange={(e) =>
                                    editarTextoOpcionEnEditor(idx, o.id, e.target.value)
                                  }
                                  aria-label={`Texto de la opción ${o.id}`}
                                  placeholder={`Escribe el texto de la opción ${o.id})...`}
                                  className="flex-1 min-w-0 leading-snug bg-white/75 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/80 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900 rounded-lg px-2 py-1 text-xs text-slate-800 dark:text-slate-100 font-medium focus:outline-none resize-y"
                                />
                                <div className="flex flex-col items-end gap-1 shrink-0 pt-0.5">
                                  {esCorrecta && (
                                    <i
                                      className="fa-solid fa-circle-check text-emerald-600 dark:text-emerald-400 text-sm"
                                      title="Respuesta correcta actual"
                                    ></i>
                                  )}
                                  {fueMarcadaPorUsuario && (
                                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold">
                                      Tu resp.
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Footer con botones de Acción */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <i className="fa-solid fa-circle-info text-indigo-500"></i>
                  <span>
                    Los cambios se aplicarán al Banco de Exámenes y actualizarán automáticamente las respuestas, nota y estadísticas en el Historial.
                  </span>
                </div>

                <div className="flex items-center gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => setEditorRespuestas(null)}
                    className="py-2 px-4 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleGuardarCambiosEditorRespuestas}
                    className="py-2.5 px-5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black transition-all shadow-sm flex items-center gap-2 cursor-pointer"
                  >
                    <i className="fa-solid fa-floppy-disk"></i>
                    <span>Guardar Respuestas Correctas y Actualizar Nota</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL DE CONFIRMACIÓN: CREAR EXAMEN UNIFICADO (SUPUESTO O TEST) */}
      {modalUnificar && (() => {
        const examenesOrdenados = modalUnificar.idsOrdenados
          .map((id) => todosLosExamenes.find((ex) => ex.id === id))
          .filter((ex): ex is ExamenCompleto => Boolean(ex));
        if (examenesOrdenados.length < 2) return null;

        const limites = LIMITES_UNIFICACION[modalUnificar.tipo];
        const esSupuestoModal = modalUnificar.tipo === 'supuesto';

        let cursorOrd = 0;
        const bloquesDetalle = examenesOrdenados.map((ex, idx) => {
          const ord = ex.preguntas.filter((p) => !p.esReserva).length;
          const res = ex.preguntas.filter((p) => p.esReserva).length;
          const inicio = cursorOrd + 1;
          cursorOrd += ord;
          return { ex, idx, ord, res, inicio, fin: cursorOrd };
        });

        const totalOrd = cursorOrd;
        const totalResRaw = bloquesDetalle.reduce((acc, b) => acc + b.res, 0);
        const totalResEfectivas = modalUnificar.incluirReservas ? totalResRaw : 0;
        const excedeOrd = totalOrd > limites.maxOrdinarias;
        const excedeRes = totalResEfectivas > limites.maxReservas;

        const ambitosSet = new Set(examenesOrdenados.map((ex) => ex.ambito));
        const ambitoResultante: ConvocatoriaAmbito =
          ambitosSet.size === 1 ? examenesOrdenados[0].ambito : 'AMBOS';

        const leyesUnicasCount = new Set(
          examenesOrdenados
            .flatMap((ex) => ex.leyesBOEAplicadas || [])
            .map((l) => (l || '').trim().toLowerCase())
            .filter(Boolean)
        ).size;

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-xl w-full p-5 shadow-2xl space-y-4 max-h-[90vh] flex flex-col">
              {/* Cabecera */}
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <i className="fa-solid fa-code-merge text-sm"></i>
                  </div>
                  <div>
                    <h4 className="text-sm font-black text-slate-900 dark:text-white">
                      Crear {esSupuestoModal ? 'supuesto' : 'test'} unificado ({examenesOrdenados.length} {limites.etiquetaPlural})
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Confirma el título, el orden y si deseas incluir preguntas de reserva antes de guardar.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setModalUnificar(null)}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1 cursor-pointer"
                  aria-label="Cerrar modal"
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>

              {/* Contenido desplazable */}
              <div className="space-y-4 overflow-y-auto pr-0.5 flex-1">
                {/* Input Título */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Título del nuevo {esSupuestoModal ? 'supuesto' : 'test'}
                  </label>
                  <input
                    type="text"
                    value={modalUnificar.titulo}
                    onChange={(e) =>
                      setModalUnificar((prev) =>
                        prev
                          ? { ...prev, titulo: e.target.value, tituloEditadoManualmente: true }
                          : prev
                      )
                    }
                    placeholder={esSupuestoModal ? 'Supuesto Unificado: ...' : 'Test Unificado: ...'}
                    className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-hidden focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>

                {/* Lista ordenada de bloques / partes */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Orden y numeración resultante
                    </span>
                    {examenesOrdenados.length === 2 && (
                      <button
                        type="button"
                        onClick={() => moverOrdenModalUnificar(0, 1)}
                        className="py-1 px-2.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[11px] font-extrabold transition-all flex items-center gap-1.5 cursor-pointer"
                        title="Intercambiar orden"
                      >
                        <i className="fa-solid fa-arrow-right-arrow-left text-[10px]"></i>
                        <span>Intercambiar orden ({esSupuestoModal ? 'I ↔ II' : '1 ↔ 2'})</span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-2">
                    {bloquesDetalle.map(({ ex, idx, ord, res, inicio, fin }) => {
                      const rangoTexto =
                        ord > 0
                          ? inicio === fin
                            ? `Pregunta ${inicio}`
                            : `Preguntas ${inicio} a ${fin}`
                          : 'Sin ordinarias';
                      return (
                        <div
                          key={ex.id}
                          className={`p-3 rounded-xl border flex items-start justify-between gap-2.5 ${
                            idx % 2 === 0
                              ? 'border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25'
                              : 'border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/25'
                          }`}
                        >
                          <div className="min-w-0 space-y-0.5 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`px-1.5 py-0.5 rounded text-white text-[9px] font-black uppercase ${
                                  idx % 2 === 0 ? 'bg-amber-600' : 'bg-indigo-600'
                                }`}
                              >
                                {esSupuestoModal ? `Parte ${aNumeroRomano(idx + 1)}` : `Bloque ${idx + 1}`}
                              </span>
                              <span className="text-[10px] font-mono font-bold text-slate-700 dark:text-slate-300">
                                {rangoTexto}
                                {res > 0
                                  ? modalUnificar.incluirReservas
                                    ? ` • +${res} reserva`
                                    : ` • (${res} reserva omitida${res > 1 ? 's' : ''})`
                                  : ''}
                              </span>
                            </div>
                            <p className="text-xs font-bold text-slate-900 dark:text-white break-words">
                              {ex.titulo}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                              {ex.ambito}
                            </span>
                            <button
                              type="button"
                              onClick={() => moverOrdenModalUnificar(idx, -1)}
                              disabled={idx === 0}
                              className="w-6 h-6 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer"
                              title="Subir posición"
                              aria-label="Subir posición"
                            >
                              <i className="fa-solid fa-chevron-up text-[9px]"></i>
                            </button>
                            <button
                              type="button"
                              onClick={() => moverOrdenModalUnificar(idx, 1)}
                              disabled={idx === bloquesDetalle.length - 1}
                              className="w-6 h-6 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer"
                              title="Bajar posición"
                              aria-label="Bajar posición"
                            >
                              <i className="fa-solid fa-chevron-down text-[9px]"></i>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Opción de preguntas de reserva (optativas) */}
                {totalResRaw > 0 && (
                  <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/70 text-xs cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={modalUnificar.incluirReservas}
                      onChange={(e) =>
                        setModalUnificar((prev) =>
                          prev ? { ...prev, incluirReservas: e.target.checked } : prev
                        )
                      }
                      className="mt-0.5 h-4 w-4 rounded border-amber-400 accent-amber-600 cursor-pointer shrink-0"
                    />
                    <div className="space-y-0.5">
                      <span className="font-bold text-slate-800 dark:text-slate-100 block">
                        Incluir las {totalResRaw} preguntas de reserva encontradas (opcional, máx. {limites.maxReservas})
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                        Las preguntas de reserva son optativas: si desmarcas esta opción, el examen unificado se creará solo con las {totalOrd} preguntas ordinarias.
                      </span>
                    </div>
                  </label>
                )}

                {(excedeOrd || excedeRes) && (
                  <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-[11px] font-bold text-rose-700 dark:text-rose-200">
                    {excedeOrd
                      ? `Se supera el máximo de ${limites.maxOrdinarias} preguntas ordinarias (${totalOrd}).`
                      : `Se supera el máximo de ${limites.maxReservas} preguntas de reserva (${totalResEfectivas}). Desmarca «Incluir preguntas de reserva» para continuar sin reservas.`}
                  </div>
                )}

                {/* Resumen de estructura y metadatos */}
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2 text-[11px] text-slate-600 dark:text-slate-300">
                  <div className="flex flex-wrap items-center gap-2 font-mono">
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold">
                      {totalOrd}/{limites.maxOrdinarias} ordinarias (1–{totalOrd})
                    </span>
                    {totalResEfectivas > 0 ? (
                      <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold">
                        {totalResEfectivas}/{limites.maxReservas} reserva ({totalOrd + 1}–{totalOrd + totalResEfectivas} → R1{totalResEfectivas > 1 ? `..R${totalResEfectivas}` : ''})
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold">
                        0/{limites.maxReservas} reserva (opcional)
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold">
                      Ámbito: {ambitoResultante}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 font-bold">
                      {leyesUnicasCount} leyes BOE
                    </span>
                  </div>
                  <p className="flex items-start gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <i className="fa-solid fa-shield-halved text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0"></i>
                    <span>
                      Todos los exámenes originales <strong>se conservan intactos</strong>. Se guardará un nuevo registro independiente en tu Banco de Exámenes y en tus copias de seguridad.
                    </span>
                  </p>
                </div>
              </div>

              {/* Acciones */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 shrink-0">
                <button
                  type="button"
                  onClick={() => setModalUnificar(null)}
                  className="py-2 px-4 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={confirmarUnificarExamenes}
                  disabled={!modalUnificar.titulo.trim() || excedeOrd || excedeRes}
                  className="py-2 px-5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-black transition-all shadow-sm flex items-center gap-2 cursor-pointer"
                >
                  <i className="fa-solid fa-code-merge"></i>
                  <span>Crear {esSupuestoModal ? 'supuesto' : 'test'} unificado</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL DE TRAZABILIDAD DE USOS DEL MÓDULO (CONTROL INFORMATIVO DEL BANCO) */}
      {moduloGestionUsos && (() => {
        const listaUsos = [...(moduloGestionUsos.usosRegistrados || [])].sort((a, b) =>
          (b.fecha || '').localeCompare(a.fecha || '')
        );
        const aciertosNum = Math.max(0, Math.round(Number(usoAciertos) || 0));
        const fallosNum = Math.max(0, Math.round(Number(usoFallos) || 0));
        const totalOrdModulo = obtenerTotalOrdinariasExamen(moduloGestionUsos);
        const totalIngresadoNum = Math.round(Number(usoTotalPreguntas) || 0);
        const totalPreview = totalIngresadoNum > 0 ? totalIngresadoNum : totalOrdModulo;
        const notaDirectaNum = Number(String(usoNotaDirecta).replace(',', '.'));
        const notaPreview =
          usoModoNotaDirecta && Number.isFinite(notaDirectaNum)
            ? Number(notaDirectaNum.toFixed(2))
            : calcularNotaNetaModulo(aciertosNum, fallosNum);

        return (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-xl w-full p-5 shadow-2xl space-y-4 max-h-[90vh] flex flex-col">
              {/* Cabecera */}
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3 shrink-0">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs mt-0.5">
                    <i className="fa-solid fa-clipboard-check text-sm"></i>
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white leading-snug truncate">
                      Trazabilidad de usos · {limpiarTituloVisualBanco(moduloGestionUsos.titulo)}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Control interno del banco ({totalOrdModulo} preg. ordinarias). No crea intentos ni altera estadísticas globales.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setModuloGestionUsosId(null);
                    setEditandoUsoId(null);
                  }}
                  className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer shrink-0"
                  title="Cerrar"
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>

              <div className="space-y-4 overflow-y-auto pr-1 flex-1">
                {/* Formulario de registro / edición */}
                <form
                  onSubmit={guardarUsoManualModulo}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-teal-700 dark:text-teal-300">
                      {editandoUsoId ? 'Editar registro de uso' : 'Registrar uso manual'}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800 text-[11px] font-mono font-black text-teal-800 dark:text-teal-200">
                      Nota neta: {notaPreview.toFixed(2).replace('.', ',')} / {totalPreview}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                        Referencia / Etiqueta
                      </label>
                      <input
                        type="text"
                        value={usoReferencia}
                        onChange={(e) => setUsoReferencia(e.target.value)}
                        placeholder="Ej. Transversal 001, Repaso en papel..."
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-teal-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                        Fecha
                      </label>
                      <input
                        type="date"
                        value={usoFecha}
                        onChange={(e) => setUsoFecha(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-teal-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400 mb-1">
                        Aciertos
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={200}
                        value={usoAciertos}
                        onChange={(e) => setUsoAciertos(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-teal-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-rose-600 dark:text-rose-400 mb-1">
                        Fallos (-1/3)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={200}
                        value={usoFallos}
                        onChange={(e) => setUsoFallos(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-teal-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                        Blancos
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={200}
                        value={usoBlancos}
                        onChange={(e) => setUsoBlancos(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-teal-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400 mb-1">
                        Total preg.
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={200}
                        value={usoTotalPreguntas}
                        onChange={(e) => setUsoTotalPreguntas(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 text-xs font-mono font-bold text-indigo-800 dark:text-indigo-200 focus:outline-none focus:border-indigo-500"
                        title={`Denominador real del módulo: ${totalOrdModulo} preguntas ordinarias`}
                      />
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={usoModoNotaDirecta}
                        onChange={(e) => setUsoModoNotaDirecta(e.target.checked)}
                        className="h-3.5 w-3.5 rounded accent-teal-600 cursor-pointer"
                      />
                      <span>Introducir nota neta directa (opcional)</span>
                    </label>
                    {usoModoNotaDirecta && (
                      <input
                        type="text"
                        inputMode="decimal"
                        value={usoNotaDirecta}
                        onChange={(e) => setUsoNotaDirecta(e.target.value)}
                        placeholder="Ej. 3,67"
                        className="w-28 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-teal-400 dark:border-teal-700 text-xs font-mono font-bold text-slate-800 dark:text-slate-100 focus:outline-none"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                      Comentario / Nota libre (opcional)
                    </label>
                    <input
                      type="text"
                      value={usoComentario}
                      onChange={(e) => setUsoComentario(e.target.value)}
                      placeholder="Ej. Fallo tonto en plazo de recurso, repetir en 2 semanas..."
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:border-teal-500"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    {editandoUsoId && (
                      <button
                        type="button"
                        onClick={() => resetFormularioUsoManual(moduloGestionUsos)}
                        className="py-1.5 px-3 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        Cancelar edición
                      </button>
                    )}
                    <button
                      type="submit"
                      className="py-1.5 px-4 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-black shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <i className={`fa-solid ${editandoUsoId ? 'fa-floppy-disk' : 'fa-plus'}`}></i>
                      <span>{editandoUsoId ? 'Guardar cambios' : 'Registrar uso manual'}</span>
                    </button>
                  </div>
                </form>

                {/* Listado de usos registrados */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Historial de usos de este módulo ({listaUsos.length})
                    </h4>
                  </div>

                  {listaUsos.length === 0 ? (
                    <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500 dark:text-slate-400">
                      Este módulo figura como <strong>Sin usar</strong>. Se marcará automáticamente al completar un transversal que lo incluya, o puedes registrarlo manualmente arriba.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {listaUsos.map((uso) => {
                        const dias = calcularDiasDesdeFechaUso(uso.fecha);
                        const etiquetaDias = dias === null ? '' : dias === 0 ? 'hoy' : `hace ${dias}d`;
                        const esManual = uso.origen === 'manual';
                        const denomDesajustado = uso.totalPreguntas !== totalOrdModulo && totalOrdModulo > 0;
                        return (
                          <div
                            key={uso.id}
                            className={`p-3 rounded-xl border flex items-start justify-between gap-3 ${
                              editandoUsoId === uso.id
                                ? 'bg-teal-50/70 dark:bg-teal-950/30 border-teal-400 dark:border-teal-600'
                                : 'bg-white dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                                    esManual
                                      ? 'bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-200 border border-teal-300 dark:border-teal-700'
                                      : 'bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 border border-indigo-300 dark:border-indigo-700'
                                  }`}
                                >
                                  {esManual ? 'Manual' : 'Transversal'}
                                </span>
                                <span className="text-xs font-bold text-slate-900 dark:text-white break-words">
                                  {uso.referencia}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 flex-wrap text-[11px] font-mono">
                                <span className="font-black text-amber-700 dark:text-amber-300">
                                  {uso.notaNeta.toFixed(2).replace('.', ',')} / {uso.totalPreguntas || totalOrdModulo}
                                </span>
                                {denomDesajustado && (
                                  <button
                                    type="button"
                                    onClick={() => corregirDenominadorUsoModulo(uso.id, totalOrdModulo)}
                                    className="px-1.5 py-0.2 rounded bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-700 hover:bg-indigo-100 text-[9.5px] font-sans font-bold cursor-pointer"
                                    title={`Este módulo tiene ${totalOrdModulo} preguntas ordinarias. Clic para corregir el denominador de /${uso.totalPreguntas} a /${totalOrdModulo}.`}
                                  >
                                    Corregir a /{totalOrdModulo}
                                  </button>
                                )}
                                <span className="text-slate-500 dark:text-slate-400">
                                  (+{uso.aciertos} / -{uso.fallos} / {uso.blancos} bl.)
                                </span>
                                <span className="text-slate-500 dark:text-slate-400">
                                  · {formatearFechaCortaUso(uso.fecha)}
                                  {etiquetaDias ? ` (${etiquetaDias})` : ''}
                                </span>
                              </div>
                              {uso.comentario && (
                                <p className="text-[11px] text-slate-600 dark:text-slate-300 italic">
                                  “{uso.comentario}”
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {(esManual || denomDesajustado) && (
                                <button
                                  type="button"
                                  onClick={() => iniciarEdicionUsoManual(uso, moduloGestionUsos)}
                                  className="h-7 w-7 rounded-lg text-slate-500 hover:text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/50 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-[11px] cursor-pointer"
                                  title={esManual ? 'Editar registro manual' : 'Editar denominador o datos del registro'}
                                >
                                  <i className="fa-solid fa-pen"></i>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => eliminarUsoRegistradoModulo(uso.id)}
                                className="h-7 w-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-[11px] cursor-pointer"
                                title={esManual ? 'Eliminar registro manual' : 'Eliminar registro de trazabilidad'}
                              >
                                <i className="fa-solid fa-trash-can"></i>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
