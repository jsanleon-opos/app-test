export type ConvocatoriaAmbito = 'AGE' | 'CAM' | 'AMBOS';

import type { BloqueCatalogoId, CodigoLeyCanonica } from './constants/catalogoMaestroC1';

export type { BloqueCatalogoId, CodigoLeyCanonica };

export type TipoPrueba = 'unitario' | 'supuesto';

export type DificultadPrueba = 'estandar' | 'trampa_tribunal' | 'plazos';

export type ColorResaltador = 'amarillo' | 'verde' | 'rosa' | 'azul';

export type TematicaNormativaId =
  | 'constitucion_organizacion'
  | 'procedimiento_administrativo'
  | 'regimen_sector_publico'
  | 'funcion_publica_personal'
  | 'contratos_sector_publico'
  | 'presupuestos_hacienda'
  | 'transparencia_datos'
  | 'autonomico_madrid';

export interface TematicaInfo {
  id: TematicaNormativaId;
  nombre: string;
  descripcion: string;
  sigla: string;
  ambito: ConvocatoriaAmbito;
  leyesBOEPrincipales: LeyBOEReferencia[];
}

export interface LeyBOEReferencia {
  idBOE: string; // Ej: "BOE-A-2015-10565"
  nombre: string;
  sigla: string;
  urlBOE: string;
  ambito: ConvocatoriaAmbito;
}

export interface ReferenciaBOE {
  norma: string;
  articulo: string;
  codigoBOE?: string; // Ej: "BOE-A-2015-10565"
  urlBOE?: string; // Enlace canónico a www.boe.es
  fundamento: string;
  ejemploPractico?: string; // Ejemplo práctico específico extraído de la plantilla
}

export interface OpcionPregunta {
  id: 'A' | 'B' | 'C' | 'D';
  texto: string;
  esCorrecta: boolean;
  explicacion: string;
}

export interface RecursoArgumentacionPregunta {
  id: string;
  tipo: 'web' | 'fichero_local';
  titulo: string;
  url: string; // URL web (https://...) o Data URL (base64) del fichero local
  nombreArchivo?: string;
  mimeType?: string;
  tamanoBytes?: number;
  rutaLocal?: string; // Ruta o referencia local opcional
  descripcion?: string; // Argumentación o nota asociada al enlace/fichero
  fechaCreacion: string;
}

export interface PreguntaExamen {
  id: number;
  enunciado: string;
  opciones: OpcionPregunta[];
  justificacionLegal: ReferenciaBOE;
  ejemploPractico?: string; // Ejemplo práctico y aplicación al caso concreto
  tematica?: TematicaNormativaId | string;
  esReserva?: boolean;
  numeroReserva?: number; // 1 a 5 para las preguntas de reserva
  esAnulada?: boolean;
  sustituidaPorReservaId?: number;
  sustituyeAPreguntaId?: number;
  activaEnEvaluacion?: boolean;
  codigoInedita?: string; // Código de verificación de pregunta inédita (ej. "INED-2026-X9A")
  huellaAuditoria?: string; // Huella criptográfica/semántica para prevenir duplicados y permutaciones
  reglaMnemotecnica?: string; // Esquema de 2 líneas, regla mnemotécnica o fórmula visual destacada
  analisisDistractores?: string; // Error exacto de cada distractor / intercambio de términos por el tribunal (epígrafe "distractor:")
  convocatoriasAparecida?: string; // Convocatorias oficiales en que ha aparecido o si es inédita (epígrafe "convocatoria:")
  leyesRelacionadas?: string[]; // Leyes o temas del temario de informática vinculados
  recursosArgumentacion?: RecursoArgumentacionPregunta[]; // Enlaces web y ficheros locales adjuntos para la argumentación de la pregunta
  // Catalogación estructurada Nivel A (100% opcional y retrocompatible con esquema v3.8)
  bloque?: BloqueCatalogoId;
  temaId?: string | null;
  ley?: CodigoLeyCanonica;
  leyesSecundarias?: CodigoLeyCanonica[];
  requiereContexto?: boolean;
}

export type TipoItemAlmacen =
  | 'pregunta_relevante'
  | 'articulo_clave'
  | 'plazo_computo'
  | 'atajo_mnemotecnia'
  | 'informatica'
  | 'duda'
  | 'fallada'
  | 'comentario'
  | 'repaso';

export type SubtipoInformatica =
  | 'atajo_teclado'
  | 'funcion_excel'
  | 'base_datos_access'
  | 'word_365'
  | 'outlook'
  | 'teams'
  | 'power_bi'
  | 'definicion_redes'
  | 'otro';

export interface ItemAlmacenDuda {
  id: string; // ID único (ej: duda-1729... o nota-...)
  preguntaId?: number;
  examenId?: string;
  examenTitulo?: string;
  tipo: TipoItemAlmacen;
  titulo?: string; // Título o concepto principal de la nota
  enunciado: string; // Para preguntas es el enunciado; para notas es el título o concepto
  opciones?: OpcionPregunta[];
  respuestaUsuario?: string;
  respuestaCorrecta?: string;
  esFallada?: boolean; // Para preguntas: true si fue fallada, false si acertada/relevante
  justificacionLegal?: ReferenciaBOE;
  reglaMnemotecnica?: string; // Esquema de 2 líneas o fórmula visual destacada
  ejemploPractico?: string; // Ejemplo práctico o aplicación al caso concreto
  analisisDistractores?: string; // Error exacto de cada distractor (epígrafe "distractor:")
  convocatoriasAparecida?: string; // Convocatoria o si es inédita (epígrafe "convocatoria:")
  comentarioUsuario?: string; // Dudas, apuntes o comentarios del usuario
  leyesRelacionadas: string[]; // Una o varias leyes del temario C1 AGE / Informática
  recursosArgumentacion?: RecursoArgumentacionPregunta[]; // Enlaces web y ficheros locales adjuntos para argumentación

  // Estructuras específicas para cada uno de los tipos de notas:
  // 1. Artículos clave
  articuloClave?: {
    ley: string;
    articulo: string;
    literalArticulo: string;
    resumenOClave: string;
  };
  // 2. Plazos y cómputos
  plazoComputo?: {
    concepto: string;
    plazo: string;
    tipoDias?: 'habiles' | 'naturales' | 'meses' | 'anos' | 'otro';
    inicioComputo?: string; // dies a quo
    finComputo?: string; // dies ad quem / vencimiento
    reglaEspecial?: string;
    ley?: string;
  };
  // 3. Atajos y reglas mnemotécnicas
  atajoMnemotecnia?: {
    concepto: string;
    reglaOFormula: string;
    explicacionTruco: string;
    ley?: string;
  };
  // 4. Temas de Informática y Ofimática (atajos de teclado, definiciones, funciones de Excel, Access, Word 365, Outlook, Teams y Power BI)
  fichaInformatica?: {
    subtipo: SubtipoInformatica;
    softwareOModulo?: string; // Ej: "Word 365", "Outlook", "Microsoft Teams", "Power BI", "Excel 365", "Microsoft Access", "Windows 11 / Explorador", "Redes / TCP-IP"
    atajoOFuncion?: string; // Ej: "CTRL + MAYÚS + L", "=BUSCARX()", "Clave principal / Clave foránea"
    sintaxisOEjemplo?: string; // Ej: "=BUSCARX(valor; matriz_buscada; matriz_devuelta)", "SELECT * FROM tabla"
    explicacion: string; // Definición técnica, qué hace o palabras trampa del tribunal
    temaBloque?: string; // Bloque Informática C1
  };

  fechaCreacion: string;
  fechaActualizacion?: string;
  resuelta?: boolean;
  origen: 'justificacion' | 'test_fallada' | 'manual';
}

export interface SustitucionReserva {
  anuladaId: number;
  reservaId: number;
}

export interface ResultadoExamen {
  aciertos: number;
  fallos: number;
  blancos: number;
  anuladas?: number;
  reservasUsadas?: number;
  sustituciones?: SustitucionReserva[];
  preguntasEvaluadasTotal?: number;
  puntuacionDirecta: number; // PD = Aciertos - (Fallos / 3)
  puntuacionMaxima: number;
  puntuacionTransformada: number;
  superaCorte: boolean;
  duracionSegundos: number;
  fechaRealizacion: string;
  respuestasUsuario: Record<number, string>;
  tiemposPorPregunta?: Record<number, number>;
  tiempoObjetivoPorPreguntaSegundos?: number;
}

// Estructura de anotaciones y subrayados de texto plano
export interface AnotacionResaltado {
  id: string;
  examenId: string;
  seccion: 'contextoCaso' | 'enunciado' | 'opcion' | 'justificacion';
  preguntaId?: number;
  opcionId?: 'A' | 'B' | 'C' | 'D';
  textoSeleccionado: string;
  color: ColorResaltador;
  comentario?: string;
  timestamp: string;
}

export type CategoriaExamen =
  | 'test_ia'          // test aleatorio (IA)
  | 'test_oficial'     // test oficial
  | 'test_academia'    // test de academia
  | 'supuesto_ia'      // supuesto aleatorio (IA)
  | 'supuesto_oficial' // supuesto oficial
  | 'supuesto_academia'; // supuesto de academia

export interface UsoModuloRegistrado {
  id: string;
  origen: 'transversal' | 'manual';
  referencia: string; // Ej. "Transversal 001" o título del supuesto unificado
  fecha: string; // YYYY-MM-DD
  aciertos: number;
  fallos: number;
  blancos: number;
  notaNeta: number; // PD = aciertos - (fallos / 3), redondeado a 2 decimales (o nota directa manual)
  totalPreguntas: number;
  comentario?: string;
}

export interface ModuloOrigenUnificado {
  moduloId: string;
  titulo: string;
  inicioPregunta: number; // Número de pregunta ordinaria inicial (1-based)
  finPregunta: number; // Número de pregunta ordinaria final (1-based)
}

export interface ExamenCompleto {
  id: string;
  testBaseId?: string; // ID del examen base si es un intento de repetición
  intentoNumero?: number; // Contador correlativo de intentos (1, 2, 3...)
  soloHistorial?: boolean; // Si es true (ej. test de preguntas falladas), computa en Historial pero no se guarda en el Banco de Exámenes
  titulo: string;
  tipo: TipoPrueba;
  categoria?: CategoriaExamen;
  ambito: ConvocatoriaAmbito;
  origen: 'generado_ia' | 'oficial_json';
  fecha: string;
  dificultad?: DificultadPrueba;
  tematicas: TematicaNormativaId[];
  contextoCaso?: string; // Solo para supuestos prácticos: relato de hechos administrativos
  leyesBOEAplicadas: string[];
  temasVinculados?: string[]; // IDs de temas oficiales C1 AGE / C1 CAM vinculados al examen
  testsIncluidos?: string[]; // Títulos específicos de los tests/supuestos que integran la prueba (ej. en Simulacro Oficial)
  preguntas: PreguntaExamen[];
  resultado?: ResultadoExamen;
  anotaciones?: AnotacionResaltado[];
  importante?: boolean; // Marcado con estrella como test importante / relevante para filtrado rápido
  usosRegistrados?: UsoModuloRegistrado[]; // Trazabilidad informativa de usos del módulo (no genera intentos ni altera estadísticas globales)
  modulosOrigen?: ModuloOrigenUnificado[]; // Trazabilidad de módulos originales integrados en un examen unificado / transversal
  // Catalogación estructurada Nivel B (100% opcional y retrocompatible con esquema v3.8)
  bloque?: BloqueCatalogoId;
  bloquesIncluidos?: BloqueCatalogoId[];
  temaId?: string | null;
  leyPrincipal?: CodigoLeyCanonica;
  leyesCanonicas?: CodigoLeyCanonica[];
}

export interface ConvocatoriaCorteC1 {
  id: string;
  convocatoria: string;
  anoOEP: string;
  fechaExamen: string;
  plazasTotal: number;
  plazasGeneral: number;
  corteParte1PD: number; // sobre 70 preguntas
  totalParte1Q: number; // 70
  corteParte2PD: number; // sobre 20 preguntas
  totalParte2Q: number; // 20
  corteTotalPD: number; // suma directa sobre 90
  totalPreguntas: number; // 90
  porcentajeAprobadoNetoParte1: number;
  porcentajeAprobadoNetoParte2: number;
  porcentajeAprobadoNetoTotal: number;
  notaTransformadaMinima: number; // 25 sobre 50
  observaciones: string;
}

export interface DocumentoBibliotecaItem {
  id: string;
  titulo: string;
  tipoEnlace: 'web_externa' | 'documento_local';
  /** URL externa (https://...) o ruta/enlace al documento local (ej. C:\..., /Users/..., file:///...) — NUNCA contenido binario del archivo */
  enlaceORuta: string;
  nombreArchivoReferencia?: string;
  formatoDocumento?: string; // Ej: "PDF", "DOCX", "XLSX", "Web BOE", "Esquema", etc.
  descripcion?: string;
  ambito: ConvocatoriaAmbito; // 'AGE' | 'CAM' | 'AMBOS'
  temasAgeC1: string[]; // Etiquetas de temas del temario AGE C1
  temasCamC1: string[]; // Etiquetas de temas del temario CAM C1
  leyesYDecretos: string[]; // Etiquetas de leyes, reales decretos, etc. (ej. RD 1708/2011 de archivos)
  subtemas: string[]; // Subtemas asignados al documento o enlace
  destacado?: boolean;
  fechaCreacion: string;
  fechaActualizacion?: string;
}

// Estructura para importar/exportar exámenes oficiales en formato JSON
export interface FormatoExamenJSONOficial {
  id?: string;
  titulo: string;
  tipo: 'unitario' | 'supuesto';
  categoria?: CategoriaExamen;
  ambito: 'AGE' | 'CAM' | 'AMBOS';
  descripcion?: string;
  convocatoriaOficial?: string;
  contextoCaso?: string;
  tematicas?: string[];
  fuenteOficial?: string;
  leyesBOEAplicadas?: string[];
  temasVinculados?: string[];
  importante?: boolean;
  usosRegistrados?: UsoModuloRegistrado[];
  modulosOrigen?: ModuloOrigenUnificado[];
  bloque?: BloqueCatalogoId;
  bloquesIncluidos?: BloqueCatalogoId[];
  temaId?: string | null;
  leyPrincipal?: CodigoLeyCanonica;
  leyesCanonicas?: CodigoLeyCanonica[];
  preguntas: {
    id: number;
    enunciado: string;
    opciones: {
      id: 'A' | 'B' | 'C' | 'D';
      texto: string;
      esCorrecta: boolean;
      explicacion?: string;
    }[];
    justificacionLegal?: {
      norma: string;
      articulo: string;
      codigoBOE?: string;
      urlBOE?: string;
      fundamento: string;
    };
    esReserva?: boolean;
    numeroReserva?: number;
    esAnulada?: boolean;
    sustituidaPorReservaId?: number;
    sustituyeAPreguntaId?: number;
    activaEnEvaluacion?: boolean;
    reglaMnemotecnica?: string;
    analisisDistractores?: string;
    convocatoriasAparecida?: string;
    ejemploPractico?: string;
    leyesRelacionadas?: string[];
    codigoInedita?: string;
    recursosArgumentacion?: RecursoArgumentacionPregunta[];
    bloque?: BloqueCatalogoId;
    temaId?: string | null;
    ley?: CodigoLeyCanonica;
    leyesSecundarias?: CodigoLeyCanonica[];
    requiereContexto?: boolean;
  }[];
  preguntasReserva?: any[];
  // Registro completo de notas y resaltados para exportación
  resaltadosYNotas?: {
    id: string;
    seccion: string;
    preguntaId?: number;
    opcionId?: string;
    textoSeleccionado: string;
    color: string;
    comentario?: string;
    timestamp: string;
  }[];
  resultado?: ResultadoExamen;
  // Datos de la sección Biblioteca (Almacén de Dudas + Base de Datos de Documentos/Enlaces sin archivos binarios) y recursos de argumentación incluidos en la exportación JSON
  almacenDudas?: ItemAlmacenDuda[];
  bibliotecaDocumentos?: DocumentoBibliotecaItem[];
  subtemasBiblioteca?: string[];
  recursosArgumentacionPorPregunta?: Record<string, RecursoArgumentacionPregunta[]>;
}

export type TipoNormaLegislacion =
  | 'Constitución'
  | 'Estatuto'
  | 'Ley Orgánica'
  | 'Ley'
  | 'Real Decreto Legislativo'
  | 'Real Decreto'
  | 'Ley Autonómica CAM'
  | 'Decreto CAM'
  | 'Orden / Resolución'
  | 'Normativa UE'
  | 'Convenio / Reglamento'
  | 'Otra';

export interface NormaLegislacionItem {
  id: string;
  sigla: string;
  titulo: string;
  tipoNorma: TipoNormaLegislacion;
  ambito: ConvocatoriaAmbito;
  bloqueTematico: string;
  codigoBOE?: string;
  urlBOE: string;
  fechaNorma?: string;
  resumenClave?: string;
  articulosImprescindibles?: string;
  palabrasClaveMatch?: string[];
  bloqueCatalogo?: BloqueCatalogoId;
  codigoCatalogo?: CodigoLeyCanonica;
  esPersonalizada?: boolean;
  fechaCreacion?: string;
}

export type EstadoEstudioTema = 'pendiente' | 'en_estudio' | 'dominado';

export interface TemaTemarioOficialItem {
  id: string;
  oposicion: 'AGE' | 'CAM';
  bloqueId: string;
  bloqueNumero: string;
  bloqueNombre: string;
  numeroTema: number;
  titulo: string;
  descripcionBreve?: string;
  leyesIds: string[];
  palabrasClaveMatch?: string[];
  bloqueCatalogo?: BloqueCatalogoId;
  esPersonalizado?: boolean;
}

export interface ProgresoTemaUsuario {
  estado: EstadoEstudioTema;
  notas?: string;
  ultimaRevisionISO?: string;
  favorito?: boolean;
}

export interface NotasNormaUsuario {
  favorito?: boolean;
  notas?: string;
}


