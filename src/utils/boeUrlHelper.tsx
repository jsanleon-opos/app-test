import React from 'react';

export interface LeyBOEInfo {
  clave: string;
  nombre: string;
  sigla: string;
  idBOE: string;
  urlBOE: string;
  /** Patrones prioritarios por tipo y número/año exacto de la norma (sin flag /g) */
  patronesNumericos: RegExp[];
  /** Patrones secundarios por siglas o denominación oficial completa (sin flag /g) */
  patronesSigla?: RegExp[];
  /** Lista combinada retrocompatible (numéricos primero, luego siglas/títulos) */
  patrones: RegExp[];
  /** Patrones específicos para resaltar menciones explícitas de la norma dentro de texto libre */
  patronesTexto?: RegExp[];
}

export interface ContextoEnlaceBOE {
  norma?: string;
  articulo?: string;
  urlBOE?: string;
  /** Texto adicional (por ejemplo, el enunciado de la pregunta) para inferir la norma si `norma` es genérica */
  textoRespaldo?: string;
  /** Si es true y el texto no incluye enlace a ningún artículo concreto, añade al final un enlace directo al artículo en el BOE consolidado */
  mostrarEnlaceArticuloSiFalta?: boolean;
}

export interface NormativaRevisionResuelta {
  /** Texto limpio de la norma a mostrar en cabecera, bloque 1 y tooltips */
  normaMostrar: string;
  /** Identificador verificado BOE-A-... solo si pertenece al diccionario oficial verificado; null si no */
  codigoBOE: string | null;
  /** URL consolidada BOE con ancla entera (#aN) si está verificada, o búsqueda en Google site:boe.es si no */
  urlBOE: string;
  /** Texto del artículo/disposición a mostrar si existe */
  articuloMostrar: string;
  /** Número entero de artículo (sin decimales ni letras) para ancla #aN; null si no hay artículo o es Disposición */
  numeroArticuloEntero: string | null;
  /** True si corresponde a una norma verificada del diccionario oficial BOE */
  esVerificadaBOE: boolean;
  /** Entrada del catálogo verificado si se encontró */
  leyVerificada: LeyBOEInfo | null;
}

export interface PreguntaParaRevisionBOE {
  enunciado?: string;
  leyesRelacionadas?: string[];
  justificacionLegal?: {
    norma?: string;
    articulo?: string;
    fundamento?: string;
    codigoBOE?: string;
    urlBOE?: string;
  };
}

function crearEntradaLeyBOE(config: {
  clave: string;
  nombre: string;
  sigla: string;
  idBOE: string;
  patronesNumericos: RegExp[];
  patronesSigla?: RegExp[];
  patronesTexto?: RegExp[];
}): LeyBOEInfo {
  const patronesSigla = config.patronesSigla || [];
  const patrones = [...config.patronesNumericos, ...patronesSigla];
  return {
    clave: config.clave,
    nombre: config.nombre,
    sigla: config.sigla,
    idBOE: config.idBOE,
    urlBOE: `https://www.boe.es/buscar/act.php?id=${config.idBOE}`,
    patronesNumericos: config.patronesNumericos,
    patronesSigla,
    patrones,
    patronesTexto: config.patronesTexto || patrones,
  };
}

export const CATALOGO_LEYES_BOE: LeyBOEInfo[] = [
  // =========================================================================
  // 26 LEYES VERIFICADAS PRINCIPALES + NORMATIVA CONSOLIDADA ADICIONAL AGE/CAM
  // =========================================================================
  crearEntradaLeyBOE({
    clave: 'lpac_39_2015',
    nombre: 'Ley 39/2015, de 1 de octubre, del Procedimiento Administrativo Común de las Administraciones Públicas',
    sigla: 'Ley 39/2015 (LPACAP)',
    idBOE: 'BOE-A-2015-10565',
    patronesNumericos: [
      /\bLey\s+39\/2015(?:\s*,\s*de\s+1\s+de\s+octubre)?\b/i,
    ],
    patronesSigla: [
      /\bLPACAP\b/i,
      /\bLPAC\b/i,
      /\bProcedimiento\s+Administrativo\s+Com[úu]n\s+de\s+las\s+Administraciones\s+P[úu]blicas\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'lrjsp_40_2015',
    nombre: 'Ley 40/2015, de 1 de octubre, de Régimen Jurídico del Sector Público',
    sigla: 'Ley 40/2015 (LRJSP)',
    idBOE: 'BOE-A-2015-10566',
    patronesNumericos: [
      /\bLey\s+40\/2015(?:\s*,\s*de\s+1\s+de\s+octubre)?\b/i,
    ],
    patronesSigla: [
      /\bLRJSP\b/i,
      /\bLey\s+(?:de\s+|del\s+)?R[ée]gimen\s+Jur[íi]dico\s+del\s+Sector\s+P[úu]blico\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'trebep_5_2015',
    nombre: 'Real Decreto Legislativo 5/2015, de 30 de octubre, Estatuto Básico del Empleado Público (TREBEP)',
    sigla: 'RDL 5/2015 (TREBEP)',
    idBOE: 'BOE-A-2015-11719',
    patronesNumericos: [
      /\b(?:Real\s+Decreto\s+Legislativo|R\.?\s*D\.?\s*Leg\.?|RDLeg\.?|R\.?\s*D\.?\s*L\.?)\s+5\/2015\b/i,
    ],
    patronesSigla: [
      /\bTREBEP\b/i,
      /\bEBEP\b/i,
      /\bEstatuto\s+B[áa]sico\s+del\s+Empleado\s+P[úu]blico\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'lgp_47_2003',
    nombre: 'Ley 47/2003, de 26 de noviembre, General Presupuestaria (LGP)',
    sigla: 'Ley 47/2003 (LGP)',
    idBOE: 'BOE-A-2003-21618',
    patronesNumericos: [
      /\bLey\s+47\/2003\b/i,
    ],
    patronesSigla: [
      /\bLGP\b/,
      /\bLey\s+General\s+Presupuestaria\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'lcsp_9_2017',
    nombre: 'Ley 9/2017, de 8 de noviembre, de Contratos del Sector Público (LCSP)',
    sigla: 'Ley 9/2017 (LCSP)',
    idBOE: 'BOE-A-2017-12902',
    patronesNumericos: [
      /\bLey\s+9\/2017\b/i,
    ],
    patronesSigla: [
      /\bLCSP\b/i,
      /\bLey\s+de\s+Contratos\s+del\s+Sector\s+P[úu]blico\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'lgs_38_2003',
    nombre: 'Ley 38/2003, de 17 de noviembre, General de Subvenciones (LGS)',
    sigla: 'Ley 38/2003 (LGS)',
    idBOE: 'BOE-A-2003-20977',
    patronesNumericos: [
      /\bLey\s+38\/2003\b/i,
    ],
    patronesSigla: [
      /\bLGS\b/,
      /\bLey\s+General\s+de\s+Subvenciones\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'transparencia_19_2013',
    nombre: 'Ley 19/2013, de 9 de diciembre, de transparencia, acceso a la información pública y buen gobierno',
    sigla: 'Ley 19/2013 (Transparencia)',
    idBOE: 'BOE-A-2013-12887',
    patronesNumericos: [
      /\bLey\s+19\/2013\b/i,
    ],
    patronesSigla: [
      /\bLTAIBG\b/i,
      /\bLey\s+de\s+Transparencia(?:,\s*Acceso\s+a\s+la\s+Informaci[óo]n\s+P[úu]blica\s+y\s+Buen\s+Gobierno)?\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'lopdgdd_3_2018',
    nombre: 'Ley Orgánica 3/2018, de 5 de diciembre, de Protección de Datos Personales y garantía de los derechos digitales (LOPDGDD)',
    sigla: 'LO 3/2018 (LOPDGDD)',
    idBOE: 'BOE-A-2018-16673',
    patronesNumericos: [
      /\b(?:Ley\s+Org[áa]nica|L\.?\s*O\.?|Ley)\s+3\/2018\b/i,
    ],
    patronesSigla: [
      /\bLOPDGDD\b/i,
      /\bProtecci[óo]n\s+de\s+Datos\s+Personales\s+y\s+garant[íi]a\s+de\s+los\s+derechos\s+digitales\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'igualdad_3_2007',
    nombre: 'Ley Orgánica 3/2007, de 22 de marzo, para la igualdad efectiva de mujeres y hombres',
    sigla: 'LO 3/2007 (Igualdad)',
    idBOE: 'BOE-A-2007-6115',
    patronesNumericos: [
      /\b(?:Ley\s+Org[áa]nica|L\.?\s*O\.?|Ley)\s+3\/2007\b/i,
    ],
    patronesSigla: [
      /\bLOIEMH\b/i,
      /\bLey\s+(?:Org[áa]nica\s+)?(?:para\s+la\s+)?igualdad\s+efectiva\s+de\s+mujeres\s+y\s+hombres\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'ley_gobierno_50_1997',
    nombre: 'Ley 50/1997, de 27 de noviembre, del Gobierno',
    sigla: 'Ley 50/1997 (Gobierno)',
    idBOE: 'BOE-A-1997-25336',
    patronesNumericos: [
      /\bLey\s+50\/1997\b/i,
    ],
    patronesSigla: [
      /\bLey\s+del\s+Gobierno\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'lrbrl_7_1985',
    nombre: 'Ley 7/1985, de 2 de abril, Reguladora de las Bases del Régimen Local (LBRL)',
    sigla: 'Ley 7/1985 (LBRL)',
    idBOE: 'BOE-A-1985-5392',
    patronesNumericos: [
      /\bLey\s+7\/1985\b/i,
    ],
    patronesSigla: [
      /\bLRBRL\b/i,
      /\bLBRL\b/i,
      /\bLey\s+Reguladora\s+de\s+las\s+Bases\s+del\s+R[ée]gimen\s+Local\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'ley_53_1984',
    nombre: 'Ley 53/1984, de 26 de diciembre, de Incompatibilidades del Personal al Servicio de las Administraciones Públicas',
    sigla: 'Ley 53/1984 (Incompatibilidades)',
    idBOE: 'BOE-A-1985-151',
    patronesNumericos: [
      /\bLey\s+53\/1984\b/i,
    ],
    patronesSigla: [
      /\bLey\s+de\s+Incompatibilidades\s+del\s+Personal\s+al\s+Servicio\s+de\s+las\s+Administraciones\s+P[úu]blicas\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'ley_30_1984',
    nombre: 'Ley 30/1984, de 2 de agosto, de Medidas para la Reforma de la Función Pública',
    sigla: 'Ley 30/1984 (Reforma Función Pública)',
    idBOE: 'BOE-A-1984-17387',
    patronesNumericos: [
      /\bLey\s+30\/1984\b/i,
    ],
    patronesSigla: [
      /\bLMRFP\b/i,
      /\bLey\s+de\s+Medidas\s+para\s+la\s+Reforma\s+de\s+la\s+Funci[óo]n\s+P[úu]blica\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'muface_4_2000',
    nombre: 'Real Decreto Legislativo 4/2000, de 23 de junio, Ley sobre Seguridad Social de los Funcionarios Civiles del Estado (MUFACE)',
    sigla: 'RDL 4/2000 (MUFACE)',
    idBOE: 'BOE-A-2000-12140',
    patronesNumericos: [
      /\b(?:Real\s+Decreto\s+Legislativo|R\.?\s*D\.?\s*Leg\.?|RDLeg\.?|R\.?\s*D\.?\s*L\.?)\s+4\/2000\b/i,
    ],
    patronesSigla: [
      /\bLey\s+sobre\s+Seguridad\s+Social\s+de\s+los\s+Funcionarios\s+Civiles\s+del\s+Estado\b/i,
      /\bTRLSSFC\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'lgss_8_2015',
    nombre: 'Real Decreto Legislativo 8/2015, de 30 de octubre, Ley General de la Seguridad Social (LGSS)',
    sigla: 'RDL 8/2015 (LGSS)',
    idBOE: 'BOE-A-2015-11724',
    patronesNumericos: [
      /\b(?:Real\s+Decreto\s+Legislativo|R\.?\s*D\.?\s*Leg\.?|RDLeg\.?|R\.?\s*D\.?\s*L\.?)\s+8\/2015\b/i,
    ],
    patronesSigla: [
      /\bTRLGSS\b/i,
      /\bLGSS\b/,
      /\bLey\s+General\s+de\s+la\s+Seguridad\s+Social\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'rd_725_1989',
    nombre: 'Real Decreto 725/1989, de 16 de junio, sobre anticipos de Caja fija',
    sigla: 'RD 725/1989 (Anticipos de Caja Fija)',
    idBOE: 'BOE-A-1989-14441',
    patronesNumericos: [
      /\b(?:Real\s+Decreto|R\.?\s*D\.?)\s+725\/1989\b/i,
    ],
    patronesSigla: [],
  }),
  crearEntradaLeyBOE({
    clave: 'rd_640_1987',
    nombre: 'Real Decreto 640/1987, de 8 de mayo, sobre pagos librados «a justificar»',
    sigla: 'RD 640/1987 (Pagos a Justificar)',
    idBOE: 'BOE-A-1987-12158',
    patronesNumericos: [
      /\b(?:Real\s+Decreto|R\.?\s*D\.?)\s+640\/1987\b/i,
    ],
    patronesSigla: [],
  }),
  crearEntradaLeyBOE({
    clave: 'rd_364_1995',
    nombre: 'Real Decreto 364/1995, de 10 de marzo, Reglamento General de Ingreso y Provisión de Puestos de Trabajo de la AGE',
    sigla: 'RD 364/1995 (Ingreso y Provisión)',
    idBOE: 'BOE-A-1995-8729',
    patronesNumericos: [
      /\b(?:Real\s+Decreto|R\.?\s*D\.?)\s+364\/1995\b/i,
    ],
    patronesSigla: [
      /\bReglamento\s+General\s+de\s+Ingreso\s+del\s+Personal\s+y\s+de\s+Provisi[óo]n\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'rd_365_1995',
    nombre: 'Real Decreto 365/1995, de 10 de marzo, Reglamento de Situaciones Administrativas de los Funcionarios Civiles de la AGE',
    sigla: 'RD 365/1995 (Situaciones Administrativas)',
    idBOE: 'BOE-A-1995-8730',
    patronesNumericos: [
      /\b(?:Real\s+Decreto|R\.?\s*D\.?)\s+365\/1995\b/i,
    ],
    patronesSigla: [
      /\bReglamento\s+de\s+Situaciones\s+Administrativas\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'rd_203_2021',
    nombre: 'Real Decreto 203/2021, de 30 de marzo, Reglamento de actuación y funcionamiento del sector público por medios electrónicos',
    sigla: 'RD 203/2021 (Administración Electrónica)',
    idBOE: 'BOE-A-2021-5032',
    patronesNumericos: [
      /\b(?:Real\s+Decreto|R\.?\s*D\.?)\s+203\/2021\b/i,
    ],
    patronesSigla: [
      /\bReglamento\s+de\s+actuaci[óo]n\s+y\s+funcionamiento\s+del\s+sector\s+p[úu]blico\s+por\s+medios\s+electr[óo]nicos\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'rd_951_2005_calidad',
    nombre: 'Real Decreto 951/2005, de 29 de julio, marco general para la mejora de la calidad en la Administración General del Estado',
    sigla: 'RD 951/2005 (Calidad AGE)',
    idBOE: 'BOE-A-2005-14836',
    patronesNumericos: [
      /\b(?:Real\s+Decreto|R\.?\s*D\.?)\s+951\/2005\b/i,
    ],
    patronesSigla: [
      /\bmarco\s+general\s+para\s+la\s+mejora\s+de\s+la\s+calidad\s+en\s+la\s+Administraci[óo]n\s+General\s+del\s+Estado\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'rd_1708_2011_archivos',
    nombre: 'Real Decreto 1708/2011, de 18 de noviembre, por el que se establece el Sistema Español de Archivos',
    sigla: 'RD 1708/2011 (Archivos)',
    idBOE: 'BOE-A-2011-18541',
    patronesNumericos: [
      /\b(?:Real\s+Decreto|R\.?\s*D\.?)\s+1708\/2011\b/i,
    ],
    patronesSigla: [
      /\bSistema\s+Espa[ñn]ol\s+de\s+Archivos\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'rd_208_1996',
    nombre: 'Real Decreto 208/1996, de 9 de febrero, servicios de información administrativa y atención al ciudadano',
    sigla: 'RD 208/1996 (Información Administrativa)',
    idBOE: 'BOE-A-1996-4997',
    patronesNumericos: [
      /\b(?:Real\s+Decreto|R\.?\s*D\.?)\s+208\/1996\b/i,
    ],
    patronesSigla: [],
  }),
  crearEntradaLeyBOE({
    clave: 'rd_462_2002',
    nombre: 'Real Decreto 462/2002, de 24 de mayo, sobre indemnizaciones por razón del servicio',
    sigla: 'RD 462/2002 (Indemnizaciones razón del servicio)',
    idBOE: 'BOE-A-2002-10337',
    patronesNumericos: [
      /\b(?:Real\s+Decreto|R\.?\s*D\.?)\s+462\/2002\b/i,
    ],
    patronesSigla: [],
  }),
  crearEntradaLeyBOE({
    clave: 'orden_1_feb_1996_operatoria_contable',
    nombre: 'Orden de 1 de febrero de 1996, Instrucción de operatoria contable a seguir en la ejecución del gasto del Estado',
    sigla: 'Orden de 1 de febrero de 1996 (Operatoria Contable)',
    idBOE: 'BOE-A-1996-2672',
    patronesNumericos: [
      /\bOrden\s+(?:de\s+)?(?:1|1\s*\.?º?)\s+de\s+febrero\s+de\s+1996\b/i,
      /\bInstrucci[óo]n\s+de\s+operatoria\s+contable(?:\s+a\s+seguir\s+en\s+la\s+ejecuci[óo]n\s+del\s+gasto\s+del\s+Estado)?\b/i,
    ],
    patronesSigla: [],
  }),
  crearEntradaLeyBOE({
    clave: 'ce_1978',
    nombre: 'Constitución Española de 1978',
    sigla: 'CE',
    idBOE: 'BOE-A-1978-31229',
    patronesNumericos: [
      /\bConstituci[óo]n\s+Espa[ñn]ola(?:\s+de\s+1978)?\b/i,
      /\bConstituci[óo]n\s+de\s+1978\b/i,
    ],
    patronesSigla: [
      /\bCarta\s+Magna\b/i,
      /\bC\.E\.(?:\s+de\s+1978)?\b/,
      /\bCE(?:\s+de\s+1978)?\b/,
      /(?:\b(?:art[íi]culos?|arts?\.?)\s*\d+(?:\.\d+)*\s*(?:de\s+la\s+)?|\bde\s+la\s+)Constituci[óo]n\b(?!\s+(?:de\s+(?:la\s+mesa|garant[íi]a|un|una|los|las|comisi[óo]n|[óo]rgano|sociedad|entidad|asociaci[óo]n|fundaci[óo]n|empresa|pleno|junta|tribunal|rep[úu]blica|18|1931)|europea))/i,
    ],
  }),

  // =========================================================================
  // NORMATIVA CONSOLIDADA ADICIONAL VERIFICADA
  // =========================================================================
  crearEntradaLeyBOE({
    clave: 'rd_33_1986',
    nombre: 'Real Decreto 33/1986, de 10 de enero, Reglamento de Régimen Disciplinario de los Funcionarios de la AGE',
    sigla: 'RD 33/1986',
    idBOE: 'BOE-A-1986-1216',
    patronesNumericos: [
      /\b(?:Real\s+Decreto|R\.?\s*D\.?)\s+33\/1986\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'loepsf_2_2012',
    nombre: 'Ley Orgánica 2/2012, de 27 de abril, de Estabilidad Presupuestaria y Sostenibilidad Financiera',
    sigla: 'LO 2/2012 (LOEPSF)',
    idBOE: 'BOE-A-2012-5730',
    patronesNumericos: [
      /\b(?:Ley\s+Org[áa]nica|L\.?\s*O\.?|Ley)\s+2\/2012\b/i,
    ],
    patronesSigla: [
      /\bLOEPSF\b/i,
      /\bEstabilidad\s+Presupuestaria\s+y\s+Sostenibilidad\s+Financiera\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'ljca_29_1998',
    nombre: 'Ley 29/1998, de 13 de julio, reguladora de la Jurisdicción Contencioso-administrativa (LJCA)',
    sigla: 'Ley 29/1998 (LJCA)',
    idBOE: 'BOE-A-1998-16718',
    patronesNumericos: [
      /\bLey\s+29\/1998\b/i,
    ],
    patronesSigla: [
      /\bLJCA\b/i,
      /\bLey\s+reguladora\s+de\s+la\s+Jurisdicci[óo]n\s+Contencioso[\s-]administrativa\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'lopj_6_1985',
    nombre: 'Ley Orgánica 6/1985, de 1 de julio, del Poder Judicial (LOPJ)',
    sigla: 'LO 6/1985 (LOPJ)',
    idBOE: 'BOE-A-1985-12666',
    patronesNumericos: [
      /\b(?:Ley\s+Org[áa]nica|L\.?\s*O\.?)\s+6\/1985\b/i,
    ],
    patronesSigla: [
      /\bLOPJ\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'lotc_2_1979',
    nombre: 'Ley Orgánica 2/1979, de 3 de octubre, del Tribunal Constitucional (LOTC)',
    sigla: 'LO 2/1979 (LOTC)',
    idBOE: 'BOE-A-1979-23709',
    patronesNumericos: [
      /\b(?:Ley\s+Org[áa]nica|L\.?\s*O\.?)\s+2\/1979\b/i,
    ],
    patronesSigla: [
      /\bLOTC\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'defensor_pueblo_3_1981',
    nombre: 'Ley Orgánica 3/1981, de 6 de abril, del Defensor del Pueblo',
    sigla: 'LO 3/1981',
    idBOE: 'BOE-A-1981-10325',
    patronesNumericos: [
      /\b(?:Ley\s+Org[áa]nica|L\.?\s*O\.?)\s+3\/1981\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'tribunal_cuentas_2_1982',
    nombre: 'Ley Orgánica 2/1982, de 12 de mayo, del Tribunal de Cuentas',
    sigla: 'LO 2/1982',
    idBOE: 'BOE-A-1982-11584',
    patronesNumericos: [
      /\b(?:Ley\s+Org[áa]nica|L\.?\s*O\.?)\s+2\/1982\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'violencia_genero_1_2004',
    nombre: 'Ley Orgánica 1/2004, de 28 de diciembre, de Medidas de Protección Integral contra la Violencia de Género',
    sigla: 'LO 1/2004',
    idBOE: 'BOE-A-2004-21760',
    patronesNumericos: [
      /\b(?:Ley\s+Org[áa]nica|L\.?\s*O\.?|Ley)\s+1\/2004\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'ley_4_2023_lgtbi',
    nombre: 'Ley 4/2023, de 28 de febrero, para la igualdad real y efectiva de las personas trans y garantía de los derechos LGTBI',
    sigla: 'Ley 4/2023',
    idBOE: 'BOE-A-2023-5366',
    patronesNumericos: [
      /\bLey\s+4\/2023\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'prl_31_1995',
    nombre: 'Ley 31/1995, de 8 de noviembre, de Prevención de Riesgos Laborales (LPRL)',
    sigla: 'Ley 31/1995 (PRL)',
    idBOE: 'BOE-A-1995-24292',
    patronesNumericos: [
      /\bLey\s+31\/1995\b/i,
    ],
    patronesSigla: [
      /\bLPRL\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'rd_366_2007_accesibilidad',
    nombre: 'Real Decreto 366/2007, de 16 de marzo, condiciones de accesibilidad y no discriminación en la AGE',
    sigla: 'RD 366/2007',
    idBOE: 'BOE-A-2007-6567',
    patronesNumericos: [
      /\b(?:Real\s+Decreto|R\.?\s*D\.?)\s+366\/2007\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'rd_311_2022_ens',
    nombre: 'Real Decreto 311/2022, de 3 de mayo, Esquema Nacional de Seguridad (ENS)',
    sigla: 'RD 311/2022 (ENS)',
    idBOE: 'BOE-A-2022-7191',
    patronesNumericos: [
      /\b(?:Real\s+Decreto|R\.?\s*D\.?)\s+311\/2022\b/i,
    ],
    patronesSigla: [
      /\bEsquema\s+Nacional\s+de\s+Seguridad\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'rd_4_2010_eni',
    nombre: 'Real Decreto 4/2010, de 8 de enero, Esquema Nacional de Interoperabilidad (ENI)',
    sigla: 'RD 4/2010 (ENI)',
    idBOE: 'BOE-A-2010-1331',
    patronesNumericos: [
      /\b(?:Real\s+Decreto|R\.?\s*D\.?)\s+4\/2010\b/i,
    ],
    patronesSigla: [
      /\bEsquema\s+Nacional\s+de\s+Interoperabilidad\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'iv_convenio_colectivo_age',
    nombre: 'IV Convenio colectivo único para el personal laboral de la Administración General del Estado',
    sigla: 'IV Convenio Colectivo Personal Laboral AGE',
    idBOE: 'BOE-A-2019-7414',
    patronesNumericos: [
      /\bIV\s+Convenio\s+(?:Colectivo\s+)?[ÚU]nico(?:\s+para\s+el\s+personal\s+laboral\s+de\s+la\s+AGE)?\b/i,
      /\bIV\s+Convenio\s+Colectivo\s+(?:de\s+)?Personal\s+Laboral(?:\s+AGE)?\b/i,
    ],
    patronesSigla: [
      /\bConvenio\s+[ÚU]nico\s+(?:para\s+el\s+)?[Pp]ersonal\s+[Ll]aboral\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'et_2_2015',
    nombre: 'Real Decreto Legislativo 2/2015, de 23 de octubre, Estatuto de los Trabajadores',
    sigla: 'RDL 2/2015 (ET)',
    idBOE: 'BOE-A-2015-11430',
    patronesNumericos: [
      /\b(?:Real\s+Decreto\s+Legislativo|R\.?\s*D\.?\s*Leg\.?|RDLeg\.?|R\.?\s*D\.?\s*L\.?)\s+2\/2015\b/i,
    ],
    patronesSigla: [
      /\bEstatuto\s+de\s+los\s+Trabajadores\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'estatuto_cam_3_1983',
    nombre: 'Ley Orgánica 3/1983, de Estatuto de Autonomía de la Comunidad de Madrid',
    sigla: 'LO 3/1983 (Estatuto Autonomía CAM)',
    idBOE: 'BOE-A-1983-6317',
    patronesNumericos: [
      /\b(?:Ley\s+Org[áa]nica|L\.?\s*O\.?)\s+3\/1983\b/i,
    ],
    patronesSigla: [
      /\bEstatuto\s+de\s+Autonom[íi]a\s+(?:de\s+la\s+Comunidad\s+de\s+Madrid|CAM|de\s+Madrid)\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'gobierno_cam_1_1983',
    nombre: 'Ley 1/1983, de Gobierno y Administración de la Comunidad de Madrid',
    sigla: 'Ley 1/1983 CAM',
    idBOE: 'BOE-A-1983-34139',
    patronesNumericos: [
      /\bLey\s+1\/1983\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'funcion_publica_cam_1_1986',
    nombre: 'Ley 1/1986, de la Función Pública de la Comunidad de Madrid',
    sigla: 'Ley 1/1986 CAM',
    idBOE: 'BOE-A-1986-13612',
    patronesNumericos: [
      /\bLey\s+1\/1986\b/i,
    ],
  }),
  crearEntradaLeyBOE({
    clave: 'hacienda_cam_9_1990',
    nombre: 'Ley 9/1990, Reguladora de la Hacienda de la Comunidad de Madrid',
    sigla: 'Ley 9/1990 CAM',
    idBOE: 'BOE-A-1991-3837',
    patronesNumericos: [
      /\bLey\s+9\/1990\b/i,
    ],
  }),
];

const BOE_ACT_URL_REGEX = /^https:\/\/www\.boe\.es\/buscar\/act\.php\?id=BOE-[A-Z0-9-]+/i;

/**
 * Regex prioritaria para detectar cualquier mención explícita con tipo y número/año exacto
 * (incluyendo normas no presentes en el diccionario verificado, para evitar falsos positivos).
 */
export const REGEX_NORMA_NUMERICA_EXPLICITA =
  /\b(?:(?:Real\s+Decreto\s+Legislativo|Real\s+Decreto[\s-]+Ley|Real\s+Decreto|R\.?\s*D\.?\s*Leg\.?|RDLeg\.?|R\.?\s*D\.?[\s-]+Ley|R\.?\s*D\.?\s*L\.?|R\.?\s*D\.?|Ley\s+Org[áa]nica|L\.?\s*O\.?|Ley|Decreto)\s+\d+\/\d{4}|Orden\s+[A-Z]{2,6}\/\d+\/\d{4}|Orden\s+(?:de\s+)?\d{1,2}\s*(?:º|°)?\s+de\s+[a-záéíóúñ]+\s+de\s+\d{4})\b/i;

const REGEX_DISPOSICION_LEGAL =
  /\b(?:disposici[óo]n(?:es)?\s+(?:adicional(?:es)?|transitoria(?:s)?|final(?:es)?|derogatoria(?:s)?|[úu]nica)|disp\.?\s*(?:adic\.?|adicional|trans\.?|transitoria|final|derog\.?)|d\.?\s*(?:a|t|f|d)\.?)\b/i;

const REGEX_ARTICULO_CON_PREFIJO = /\b(?:art[íi]culos?|arts?\.?)\s*(\d+)/i;

const REGEX_NORMA_GENERICA_VACIA =
  /^(?:normativa\s+(?:oficial\s+)?(?:boe|aplicable|legal|vigente)|legislaci[óo]n\s+(?:vigente|aplicable|oficial|consolidada)|boe|bolet[íi]n\s+oficial\s+del\s+estado|sin\s+especificar|general|varias|n\/a|-)$/i;

const REGEX_FUNDAMENTO_GENERICO =
  /^(?:fundamentado\s+en\s+(?:el\s+bolet[íi]n|la\s+normativa)|conforme\s+a\s+la\s+normativa\s+legal\s+vigente|sin\s+fundamentaci[óo]n)/i;

/**
 * Construye una búsqueda en Google restringida exclusivamente al dominio oficial del BOE.
 */
export function construirUrlBusquedaGoogleBOE(nombreNorma: string): string {
  const limpio = (nombreNorma || '').trim();
  if (!limpio) {
    return 'https://www.google.com/search?q=site:boe.es';
  }
  return `https://www.google.com/search?q=site:boe.es+${encodeURIComponent(limpio)}`;
}

/**
 * Extrae la primera cita explícita de norma por tipo + número/año (ej. "RD 640/1987", "Real Decreto 999/2024",
 * "RDL 5/2015", "LO 3/2018", "Ley 47/2003", "Orden de 1 de febrero de 1996").
 */
export function extraerMencionNormaGenerica(texto: string): string | null {
  if (!texto || !texto.trim()) return null;
  const m = REGEX_NORMA_NUMERICA_EXPLICITA.exec(texto);
  return m && m[0] ? m[0].trim() : null;
}

/**
 * Busca la información oficial del BOE de una ley a partir de un texto o nombre de norma.
 * Aplica prioridad estricta:
 * 1) Patrón numérico exacto (tipo + número/año), eligiendo la coincidencia más temprana en el texto.
 *    Si existe una cita numérica explícita no catalogada (ej. "RD 999/2024") antes de cualquier ley catalogada,
 *    NO salta a otra sigla aleatoria.
 * 2) Siglas y denominaciones oficiales completas del diccionario verificado.
 */
export function buscarLeyEnCatalogo(texto: string): LeyBOEInfo | null {
  if (!texto || !texto.trim()) return null;

  // Paso 1: Detectar menciones numéricas exactas en orden de aparición
  const regexGlobalNum = new RegExp(REGEX_NORMA_NUMERICA_EXPLICITA.source, 'gi');
  const primeraMencionNumerica = regexGlobalNum.exec(texto);
  if (primeraMencionNumerica && primeraMencionNumerica[0]) {
    const citaExacta = primeraMencionNumerica[0];
    for (const ley of CATALOGO_LEYES_BOE) {
      for (const pat of ley.patronesNumericos) {
        pat.lastIndex = 0;
        if (pat.test(citaExacta)) {
          return ley;
        }
      }
    }
    // Hay una cita numérica explícita (p. ej. "RD 999/1988") que NO está en el catálogo verificado:
    // nunca debemos ignorarla para asignar una ley distinta por sigla o palabra suelta.
    return null;
  }

  // Paso 1b: Comprobar patrones numéricos/títulos especiales del catálogo (ej. Constitución Española de 1978, IV Convenio, Instrucción de operatoria contable)
  let mejorNumerico: { idx: number; ley: LeyBOEInfo } | null = null;
  for (const ley of CATALOGO_LEYES_BOE) {
    for (const pat of ley.patronesNumericos) {
      pat.lastIndex = 0;
      const m = pat.exec(texto);
      if (m && m.index !== undefined) {
        if (!mejorNumerico || m.index < mejorNumerico.idx) {
          mejorNumerico = { idx: m.index, ley };
        }
      }
    }
  }
  if (mejorNumerico) {
    return mejorNumerico.ley;
  }

  // Paso 2: Buscar por siglas o denominaciones oficiales completas (eligiendo la primera en el texto)
  let mejorSigla: { idx: number; ley: LeyBOEInfo } | null = null;
  for (const ley of CATALOGO_LEYES_BOE) {
    const siglas = ley.patronesSigla || [];
    for (const pat of siglas) {
      pat.lastIndex = 0;
      const m = pat.exec(texto);
      if (m && m.index !== undefined) {
        if (!mejorSigla || m.index < mejorSigla.idx) {
          mejorSigla = { idx: m.index, ley };
        }
      }
    }
  }

  return mejorSigla ? mejorSigla.ley : null;
}

/**
 * Comprueba si un texto de referencia corresponde a una Disposición (adicional, transitoria, final, derogatoria)
 * SIN mencionar ningún artículo concreto.
 */
export function esCitaDisposicionSinArticulo(texto: string = ''): boolean {
  const limpio = (texto || '').trim();
  if (!limpio) return false;
  return REGEX_DISPOSICION_LEGAL.test(limpio) && !REGEX_ARTICULO_CON_PREFIJO.test(limpio);
}

/**
 * Extrae el número ENTERO de artículo base (ej. "Art. 10.1" -> "10", "artículo 79.4.a)" -> "79")
 * para el ancla #a<num> del BOE consolidado.
 * Si se cita una Disposición (adicional, transitoria, final, derogatoria) sin número de artículo, devuelve null.
 */
export function extraerNumeroArticuloBOE(articulo: string = '', permitirNumeroSuelto: boolean = true): string | null {
  const limpio = (articulo || '').trim();
  if (!limpio) return null;

  // Si es una Disposición sin mención de artículo, nunca generar ancla #a...
  if (esCitaDisposicionSinArticulo(limpio)) {
    return null;
  }

  const conPrefijo = limpio.match(REGEX_ARTICULO_CON_PREFIJO);
  if (conPrefijo && conPrefijo[1]) {
    return conPrefijo[1];
  }

  if (permitirNumeroSuelto) {
    // Ej.: "10", "10.1", "79.4.a)", "26 bis" -> siempre SOLO los dígitos enteros iniciales
    const soloNumero = limpio.match(
      /^(\d+)(?:\.\d+)*(?:\s*(?:bis|ter|qu[áa]ter|quinquies|sexies|septies|octies))?(?:\s*\.?\s*[a-z]\))?$/i
    );
    if (soloNumero && soloNumero[1]) {
      return soloNumero[1];
    }
  }

  return null;
}

/**
 * Extrae una etiqueta legible del artículo o disposición desde un texto de fundamentación
 * (ej. "Según el art. 10.1 del RD 640/1987" -> "Art. 10.1", "Disposición adicional tercera" -> "Disposición adicional tercera").
 */
function extraerEtiquetaArticuloDeTexto(texto: string = ''): string {
  const limpio = (texto || '').trim();
  if (!limpio) return '';

  const mArt = limpio.match(
    /\b(?:art[íi]culos?|arts?\.?)\s*(\d+(?:\.\d+)*(?:\s*(?:bis|ter|qu[áa]ter|quinquies|sexies|septies|octies))?(?:\s*\.?\s*[a-z]\))?)/i
  );
  if (mArt && mArt[1]) {
    return `Art. ${mArt[1].trim()}`;
  }

  const mDisp = limpio.match(
    /\b(disposici[óo]n\s+(?:adicional|transitoria|final|derogatoria|[úu]nica)(?:\s+(?:[a-záéíóúñ]+|\d+[ªº]?))?)/i
  );
  if (mDisp && mDisp[1]) {
    return mDisp[1].trim();
  }

  return '';
}

/**
 * Construye una URL consolidada del BOE apuntando al artículo entero (#a<numeroEntero>) si se proporciona.
 * Nunca genera anclas con decimales (ej. jamás #a10.1) ni anclas para disposiciones.
 */
export function construirUrlBOEConArticulo(urlBaseBOE: string, numeroArticulo?: string | null): string {
  const baseSinAncla = (urlBaseBOE || '').split('#')[0].trim();
  if (!baseSinAncla) return 'https://www.google.com/search?q=site:boe.es';

  if (numeroArticulo && BOE_ACT_URL_REGEX.test(baseSinAncla)) {
    const soloEntero = numeroArticulo.trim().match(/^(\d+)/);
    if (soloEntero && soloEntero[1]) {
      return `${baseSinAncla}#a${soloEntero[1]}`;
    }
  }
  return baseSinAncla;
}

/**
 * Resuelve la URL oficial del BOE para una norma y opcionalmente un artículo concreto (#a<numEntero>).
 * - Si la norma pertenece al diccionario oficial verificado: devuelve `https://www.boe.es/buscar/act.php?id=BOE-A-...[#aN]`.
 * - Si NO pertenece al diccionario verificado: NUNCA devuelve un código BOE-A falso ni hereda otra ley;
 *   abre una búsqueda en Google restringida al BOE (`https://www.google.com/search?q=site:boe.es+...`).
 */
export function obtenerUrlBOEParaNorma(
  norma: string = '',
  articulo: string = '',
  _fallbackUrl?: string
): string {
  const normaLimpia = (norma || '').trim();
  const articuloLimpio = (articulo || '').trim();

  // Determinar si es Disposición sin artículo
  const esDispSinArt =
    esCitaDisposicionSinArticulo(articuloLimpio) ||
    (!articuloLimpio && esCitaDisposicionSinArticulo(normaLimpia));

  const numArt = esDispSinArt
    ? null
    : extraerNumeroArticuloBOE(articuloLimpio, true) ||
      extraerNumeroArticuloBOE(normaLimpia, false);

  const leyDetectada = buscarLeyEnCatalogo(normaLimpia) || buscarLeyEnCatalogo(`${normaLimpia} ${articuloLimpio}`.trim());

  // 1. Norma verificada en el diccionario oficial del BOE
  if (leyDetectada) {
    return construirUrlBOEConArticulo(leyDetectada.urlBOE, numArt);
  }

  // 2. Norma NO verificada en el diccionario: búsqueda directa restringida en Google a site:boe.es
  const consulta = normaLimpia || articuloLimpio;
  if (!consulta || REGEX_NORMA_GENERICA_VACIA.test(consulta)) {
    return 'https://www.google.com/search?q=site:boe.es';
  }
  return construirUrlBusquedaGoogleBOE(consulta);
}

interface ResultadoDeteccionTexto {
  leyVerificada: LeyBOEInfo | null;
  textoNormaDetectada: string | null;
}

function detectarNormaEnTextoEstricto(texto: string): ResultadoDeteccionTexto | null {
  const limpio = (texto || '').trim();
  if (!limpio) return null;

  // 1. Prioridad absoluta: patrón numérico exacto (tipo + número/año)
  const mencionNumerica = extraerMencionNormaGenerica(limpio);
  if (mencionNumerica) {
    const leyVerificada = buscarLeyEnCatalogo(mencionNumerica);
    if (leyVerificada) {
      return { leyVerificada, textoNormaDetectada: leyVerificada.nombre };
    }
    // Se detectó una norma numérica explícita NO incluida en el diccionario verificado:
    // devolver su nombre exacto SIN código BOE falso y SIN saltar a otra ley.
    return { leyVerificada: null, textoNormaDetectada: mencionNumerica };
  }

  // 2. Siglas / denominación oficial verificada del diccionario
  const leyPorCatalogo = buscarLeyEnCatalogo(limpio);
  if (leyPorCatalogo) {
    return { leyVerificada: leyPorCatalogo, textoNormaDetectada: leyPorCatalogo.nombre };
  }

  return null;
}

/**
 * Fuente única de verdad para las pantallas de revisión/corrección de preguntas.
 * Garantiza coherencia total entre cabecera, badge BOE-A, cuerpo de argumentación y botón "Abrir en BOE".
 *
 * Prioridad estricta (NUNCA hereda el título del test ni leyes del examen padre ni códigos BOE obsoletos):
 *   1.º Texto de "Justificación legal" (`justificacionLegal.fundamento`) de esta pregunta concreta.
 *   2.º Enunciado (`enunciado`) de esta pregunta concreta.
 *   3.º Campo `justificacionLegal.norma` solo si ni el fundamento ni el enunciado citan ninguna norma.
 */
export function resolverNormativaRevisionPregunta(
  pregunta: PreguntaParaRevisionBOE | null | undefined
): NormativaRevisionResuelta {
  if (!pregunta) {
    return {
      normaMostrar: 'Normativa aplicable',
      codigoBOE: null,
      urlBOE: 'https://www.google.com/search?q=site:boe.es',
      articuloMostrar: '',
      numeroArticuloEntero: null,
      esVerificadaBOE: false,
      leyVerificada: null,
    };
  }

  const fundamentoRaw = (pregunta.justificacionLegal?.fundamento || '').trim();
  const fundamentoUtil =
    fundamentoRaw && !REGEX_FUNDAMENTO_GENERICO.test(fundamentoRaw) ? fundamentoRaw : '';
  const enunciadoUtil = (pregunta.enunciado || '').trim();
  const normaGuardadaRaw = (pregunta.justificacionLegal?.norma || '').trim();
  const normaGuardadaUtil =
    normaGuardadaRaw && !REGEX_NORMA_GENERICA_VACIA.test(normaGuardadaRaw) ? normaGuardadaRaw : '';

  // 1.º Justificación legal de esta pregunta concreta
  let deteccion = detectarNormaEnTextoEstricto(fundamentoUtil);

  // 2.º Enunciado de esta pregunta concreta
  if (!deteccion) {
    deteccion = detectarNormaEnTextoEstricto(enunciadoUtil);
  }

  // 3.º Campo norma guardado únicamente si ni fundamento ni enunciado citaron norma alguna
  if (!deteccion && normaGuardadaUtil) {
    deteccion =
      detectarNormaEnTextoEstricto(normaGuardadaUtil) || {
        leyVerificada: null,
        textoNormaDetectada: normaGuardadaUtil,
      };
  }

  // Resolución del artículo / disposición (priorizando cita explícita del fundamento o del campo articulo)
  const articuloGuardado = (pregunta.justificacionLegal?.articulo || '').trim();
  const articuloEnFundamento = extraerEtiquetaArticuloDeTexto(fundamentoUtil);
  const articuloEnEnunciado = extraerEtiquetaArticuloDeTexto(enunciadoUtil);

  // Si el fundamento cita una disposición sin artículo, o el campo artículo es una disposición sin artículo, NO generar #a...
  let articuloMostrar = '';
  let numeroArticuloEntero: string | null = null;

  if (articuloGuardado && !/^(?:art\.?\s*)?(?:s\/n|general|n\/a|-)$/i.test(articuloGuardado)) {
    articuloMostrar = articuloGuardado;
    if (esCitaDisposicionSinArticulo(articuloGuardado)) {
      numeroArticuloEntero = null;
    } else {
      // Si el fundamento cita un artículo explícito y diferente al guardado (ej. dato antiguo envenenado), priorizar el del fundamento
      const numFund = extraerNumeroArticuloBOE(articuloEnFundamento, false);
      const numGuard = extraerNumeroArticuloBOE(articuloGuardado, true);
      if (numFund && numGuard && numFund !== numGuard) {
        articuloMostrar = articuloEnFundamento;
        numeroArticuloEntero = numFund;
      } else {
        numeroArticuloEntero = numGuard || numFund;
      }
    }
  } else if (articuloEnFundamento) {
    articuloMostrar = articuloEnFundamento;
    numeroArticuloEntero = extraerNumeroArticuloBOE(articuloEnFundamento, false);
  } else if (articuloEnEnunciado) {
    articuloMostrar = articuloEnEnunciado;
    numeroArticuloEntero = extraerNumeroArticuloBOE(articuloEnEnunciado, false);
  }

  // Comprobación final de Disposición sin artículo en fundamento si aún no había artículo concreto
  if (!numeroArticuloEntero && esCitaDisposicionSinArticulo(fundamentoUtil) && !articuloMostrar) {
    articuloMostrar = extraerEtiquetaArticuloDeTexto(fundamentoUtil);
  }

  // Caso A: Norma verificada del diccionario oficial del BOE
  if (deteccion?.leyVerificada) {
    const ley = deteccion.leyVerificada;
    return {
      normaMostrar: ley.nombre,
      codigoBOE: ley.idBOE,
      urlBOE: construirUrlBOEConArticulo(ley.urlBOE, numeroArticuloEntero),
      articuloMostrar,
      numeroArticuloEntero,
      esVerificadaBOE: true,
      leyVerificada: ley,
    };
  }

  // Caso B: Norma detectada NO presente en el diccionario verificado (sin código BOE-A falso -> búsqueda Google site:boe.es)
  if (deteccion?.textoNormaDetectada) {
    const textoNorma = deteccion.textoNormaDetectada;
    return {
      normaMostrar: textoNorma,
      codigoBOE: null,
      urlBOE: construirUrlBusquedaGoogleBOE(textoNorma),
      articuloMostrar,
      numeroArticuloEntero,
      esVerificadaBOE: false,
      leyVerificada: null,
    };
  }

  // Caso C: Ninguna norma identificable con certeza
  const consultaFallback = (articuloMostrar || enunciadoUtil.slice(0, 90)).trim();
  return {
    normaMostrar: 'Normativa aplicable',
    codigoBOE: null,
    urlBOE: construirUrlBusquedaGoogleBOE(consultaFallback),
    articuloMostrar,
    numeroArticuloEntero,
    esVerificadaBOE: false,
    leyVerificada: null,
  };
}

export type ObjetivoNormaChip =
  | {
      verificada: true;
      idBOE: string;
      urlBase: string;
      sigla: string;
      nombre: string;
    }
  | {
      verificada: false;
      nombre: string;
      sigla: string;
    };

/**
 * Resuelve la norma base de respaldo de la pregunta ÚNICAMENTE a partir de `contexto.norma`
 * o `contexto.textoRespaldo` (enunciado), ignorando SIEMPRE cualquier `urlBOE` precalculada/obsoleta.
 */
function resolverObjetivoBaseDesdeContexto(contexto?: ContextoEnlaceBOE): ObjetivoNormaChip | null {
  if (!contexto) return null;

  // 1. Buscar estrictamente en `contexto.norma`
  const normaLimpia = (contexto.norma || '').trim();
  if (normaLimpia && !REGEX_NORMA_GENERICA_VACIA.test(normaLimpia)) {
    const det = detectarNormaEnTextoEstricto(normaLimpia);
    if (det?.leyVerificada) {
      return {
        verificada: true,
        idBOE: det.leyVerificada.idBOE,
        urlBase: det.leyVerificada.urlBOE,
        sigla: det.leyVerificada.sigla,
        nombre: det.leyVerificada.nombre,
      };
    }
    const nombreNoVerificada = (det?.textoNormaDetectada || normaLimpia).trim();
    return {
      verificada: false,
      nombre: nombreNoVerificada,
      sigla: nombreNoVerificada,
    };
  }

  // 2. Respaldo exclusivo: enunciado de la pregunta concreta (`textoRespaldo`), nunca `urlBOE` precalculada
  if (contexto.textoRespaldo) {
    const det = detectarNormaEnTextoEstricto(contexto.textoRespaldo);
    if (det?.leyVerificada) {
      return {
        verificada: true,
        idBOE: det.leyVerificada.idBOE,
        urlBase: det.leyVerificada.urlBOE,
        sigla: det.leyVerificada.sigla,
        nombre: det.leyVerificada.nombre,
      };
    }
    if (det?.textoNormaDetectada) {
      return {
        verificada: false,
        nombre: det.textoNormaDetectada,
        sigla: det.textoNormaDetectada,
      };
    }
  }

  return null;
}

/**
 * Construye la URL final de un chip de artículo (`§ Art. X.Y`):
 * - Verifica que `idBOE` pertenezca al diccionario oficial `CATALOGO_LEYES_BOE`.
 * - Normaliza SIEMPRE el ancla al número entero del artículo (`#a10`, `#a79`, nunca `#a10.2` ni `#a79.4`).
 * - Si la norma no está en el diccionario verificado, genera búsqueda en Google restringida a `site:boe.es`.
 */
export function construirUrlChipArticuloBOE(
  objetivo: ObjetivoNormaChip,
  numeroBaseEntero: string,
  textoArticuloOriginal: string = ''
): string {
  const numEnteroMatch = (numeroBaseEntero || '').trim().match(/^(\d+)/);
  const numEntero = numEnteroMatch ? numEnteroMatch[1] : null;

  if (objetivo.verificada) {
    const leyConfirmada = CATALOGO_LEYES_BOE.find((l) => l.idBOE === objetivo.idBOE);
    if (leyConfirmada) {
      return construirUrlBOEConArticulo(leyConfirmada.urlBOE, numEntero);
    }
  }

  const etiquetaArt = (textoArticuloOriginal || '').trim()
    ? `Art. ${textoArticuloOriginal.trim()}`
    : numEntero
    ? `Art. ${numEntero}`
    : '';
  return construirUrlBusquedaGoogleBOE(`${objetivo.nombre} ${etiquetaArt}`.trim());
}

interface MatchLey {
  tipo: 'ley';
  start: number;
  end: number;
  texto: string;
  ley: Extract<ObjetivoNormaChip, { verificada: true }>;
}

interface MatchArticuloGrupo {
  tipo: 'articulo_grupo';
  start: number;
  end: number;
  texto: string;
  prefijo: string;
  cuerpo: string;
}

type TokenEncontrado = MatchLey | MatchArticuloGrupo;

interface MencionNormaVentana {
  start: number;
  end: number;
  esNumerica: boolean;
  objetivo: ObjetivoNormaChip;
}

const ARTICLE_ITEM_PATTERN =
  '\\d+(?:\\.\\d+)*(?:\\s*(?:bis|ter|qu[áa]ter|quinquies|sexies|septies|octies))?(?:\\s*\\.?\\s*[a-z]\\))?';

const UNIDADES_NO_ARTICULO_LOOKAHEAD =
  '(?!\\s*(?:d[íi]as|meses|a[ñn]os|horas|minutos|segundos|euros|€|%|por\\s+ciento|puntos|veces|personas|miembros|vocales|puestos|plazas))';

const ARTICLE_GROUP_REGEX_SOURCE =
  `\\b(art[íi]culos?|arts?\\.?)\\s+(${ARTICLE_ITEM_PATTERN}(?:(?:\\s*,\\s*|\\s+(?:y|e|o|a|al)\\s+)${ARTICLE_ITEM_PATTERN}${UNIDADES_NO_ARTICULO_LOOKAHEAD})*)`;

const CONECTOR_ARTICULO_LEY_REGEX =
  /^\s*(?:,?\s*(?:de\s+la|del|de\s+el|de|en\s+la|en\s+el)\s+(?:citada\s+|referida\s+|misma\s+|propia\s+)?|\s+)$/i;

function extraerReferenciasArticulos(cuerpo: string): Array<{
  start: number;
  end: number;
  texto: string;
  numeroBase: string;
}> {
  const regex = new RegExp(`(${ARTICLE_ITEM_PATTERN})`, 'gi');
  const resultados: Array<{ start: number; end: number; texto: string; numeroBase: string }> = [];
  let m: RegExpExecArray | null;
  while ((m = regex.exec(cuerpo)) !== null) {
    const numMatch = m[1].match(/^(\d+)/);
    if (numMatch && numMatch[1]) {
      resultados.push({
        start: m.index,
        end: m.index + m[1].length,
        texto: m[1],
        numeroBase: numMatch[1],
      });
    }
  }
  return resultados;
}

function encontrarCoincidenciasLeyesEnTexto(texto: string): MatchLey[] {
  const candidatos: MatchLey[] = [];

  for (const ley of CATALOGO_LEYES_BOE) {
    const patrones = ley.patronesTexto || ley.patrones;
    for (const pat of patrones) {
      const flags = pat.flags.includes('g') ? pat.flags : `${pat.flags}g`;
      const regexGlobal = new RegExp(pat.source, flags);
      let m: RegExpExecArray | null;
      while ((m = regexGlobal.exec(texto)) !== null) {
        if (!m[0]) break;
        candidatos.push({
          tipo: 'ley',
          start: m.index,
          end: m.index + m[0].length,
          texto: m[0],
          ley: {
            verificada: true,
            idBOE: ley.idBOE,
            urlBase: ley.urlBOE,
            sigla: ley.sigla,
            nombre: ley.nombre,
          },
        });
      }
    }
  }

  // Ordenar por inicio ascendente y longitud descendente (gana la coincidencia más específica/larga)
  candidatos.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));

  const sinSolapes: MatchLey[] = [];
  for (const cand of candidatos) {
    const solapa = sinSolapes.some((prev) => cand.start < prev.end && cand.end > prev.start);
    if (!solapa) {
      sinSolapes.push(cand);
    }
  }

  return sinSolapes;
}

function encontrarCoincidenciasArticulos(texto: string, leyes: MatchLey[]): MatchArticuloGrupo[] {
  const regex = new RegExp(ARTICLE_GROUP_REGEX_SOURCE, 'gi');
  const resultados: MatchArticuloGrupo[] = [];
  let m: RegExpExecArray | null;

  while ((m = regex.exec(texto)) !== null) {
    const start = m.index;
    const end = m.index + m[0].length;
    const solapaLey = leyes.some((l) => start < l.end && end > l.start);
    if (!solapaLey) {
      resultados.push({
        tipo: 'articulo_grupo',
        start,
        end,
        texto: m[0],
        prefijo: m[1],
        cuerpo: m[2],
      });
    }
  }

  return resultados;
}

function obtenerLimitesOracion(texto: string, pos: number): { inicio: number; fin: number } {
  let inicio = 0;
  for (let i = pos - 1; i >= 0; i--) {
    const ch = texto[i];
    if (ch === '\n' || ch === ';') {
      inicio = i + 1;
      break;
    }
    if (ch === '.' && (i + 1 >= texto.length || /\s/.test(texto[i + 1]))) {
      const previo = texto.slice(Math.max(0, i - 6), i + 1);
      if (!/(?:\barts?\.|\bn[úu]m\.|\bR\.D\.|\bL\.O\.|\bC\.E\.|\bapdo\.)$/i.test(previo)) {
        inicio = i + 1;
        break;
      }
    }
  }

  let fin = texto.length;
  for (let i = pos; i < texto.length; i++) {
    const ch = texto[i];
    if (ch === '\n' || ch === ';') {
      fin = i;
      break;
    }
    if (ch === '.' && (i + 1 >= texto.length || /\s/.test(texto[i + 1]))) {
      const previo = texto.slice(Math.max(0, i - 6), i + 1);
      if (!/(?:\barts?\.|\bn[úu]m\.|\bR\.D\.|\bL\.O\.|\bC\.E\.|\bapdo\.)$/i.test(previo)) {
        fin = i + 1;
        break;
      }
    }
  }

  return { inicio, fin };
}

/**
 * Encuentra todas las menciones de normas en una ventana textual concreta, dando prioridad
 * en solapamientos a los patrones numéricos exactos (catalogados o no) frente a siglas/palabras sueltas.
 */
function encontrarMencionesNormasEnVentana(ventana: string): MencionNormaVentana[] {
  const limpio = ventana || '';
  if (!limpio.trim()) return [];

  const mencionesNumericas: MencionNormaVentana[] = [];
  const regexNumGlobal = new RegExp(
    REGEX_NORMA_NUMERICA_EXPLICITA.source,
    REGEX_NORMA_NUMERICA_EXPLICITA.flags.includes('g')
      ? REGEX_NORMA_NUMERICA_EXPLICITA.flags
      : `${REGEX_NORMA_NUMERICA_EXPLICITA.flags}g`
  );

  let mNum: RegExpExecArray | null;
  while ((mNum = regexNumGlobal.exec(limpio)) !== null) {
    if (!mNum[0]) break;
    const citaExacta = mNum[0].trim();
    const leyVerif = buscarLeyEnCatalogo(citaExacta);
    const objetivo: ObjetivoNormaChip = leyVerif
      ? {
          verificada: true,
          idBOE: leyVerif.idBOE,
          urlBase: leyVerif.urlBOE,
          sigla: leyVerif.sigla,
          nombre: leyVerif.nombre,
        }
      : {
          verificada: false,
          nombre: citaExacta,
          sigla: citaExacta,
        };
    mencionesNumericas.push({
      start: mNum.index,
      end: mNum.index + mNum[0].length,
      esNumerica: true,
      objetivo,
    });
  }

  const mencionesCatalogo: MencionNormaVentana[] = encontrarCoincidenciasLeyesEnTexto(limpio).map(
    (ml) => ({
      start: ml.start,
      end: ml.end,
      esNumerica: false,
      objetivo: ml.ley,
    })
  );

  // Primero fijamos las citas numéricas exactas (sin solapes entre sí)
  mencionesNumericas.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
  const seleccionadas: MencionNormaVentana[] = [];
  for (const cand of mencionesNumericas) {
    const solapa = seleccionadas.some((prev) => cand.start < prev.end && cand.end > prev.start);
    if (!solapa) {
      seleccionadas.push(cand);
    }
  }

  // Después añadimos menciones del catálogo verificado que NO solapen ninguna cita numérica exacta
  for (const cand of mencionesCatalogo) {
    const solapa = seleccionadas.some((prev) => cand.start < prev.end && cand.end > prev.start);
    if (!solapa) {
      seleccionadas.push(cand);
    }
  }

  seleccionadas.sort((a, b) => a.start - b.start);
  return seleccionadas;
}

/**
 * Resuelve de forma individual y contextual la norma correspondiente a una mención de artículo:
 *   1.º Ventana posterior inmediata: hasta 120 caracteres después de la cita del artículo
 *       (dentro de la misma oración y antes de la siguiente cita de artículo).
 *   2.º Ventana anterior inmediata: si no apareció norma detrás, hasta 80 caracteres antes
 *       dentro de la misma oración (eligiendo la mención más cercana al artículo).
 *   3.º Norma principal de la pregunta (`contexto.norma` / enunciado), nunca una ley aleatoria.
 */
export function resolverObjetivoNormaParaArticuloEnTexto(
  texto: string,
  tokenStart: number,
  tokenEnd: number,
  nextArtStart?: number,
  contexto?: ContextoEnlaceBOE
): ObjetivoNormaChip | null {
  const { inicio, fin } = obtenerLimitesOracion(texto, tokenStart);

  // 1.º Ventana posterior de hasta 120 caracteres (acotada a la oración y a la siguiente mención de artículo)
  const limitePost = Math.min(fin, nextArtStart ?? fin, tokenEnd + 120);
  if (limitePost > tokenEnd) {
    const ventanaPost = texto.slice(tokenEnd, limitePost);
    const mencionesPost = encontrarMencionesNormasEnVentana(ventanaPost);
    if (mencionesPost.length > 0) {
      return mencionesPost[0].objetivo;
    }
  }

  // 2.º Ventana anterior de hasta 80 caracteres dentro de la misma oración
  const inicioPre = Math.max(inicio, tokenStart - 80);
  if (tokenStart > inicioPre) {
    const ventanaPre = texto.slice(inicioPre, tokenStart);
    const mencionesPre = encontrarMencionesNormasEnVentana(ventanaPre);
    if (mencionesPre.length > 0) {
      return mencionesPre[mencionesPre.length - 1].objetivo;
    }
  }

  // 3.º Heredar únicamente la norma principal detectada de la pregunta (nunca una ley aleatoria)
  return resolverObjetivoBaseDesdeContexto(contexto);
}

/**
 * Detecta artículos concretos y leyes conocidas en un texto y los convierte en enlaces directos
 * a la legislación consolidada del BOE (incluyendo el ancla #a<numEntero> del artículo exacto),
 * resolviendo cada chip individualmente según su ventana contextual (120 chars después / 80 antes).
 */
export function renderizarTextoConEnlacesBOE(
  texto: string,
  contexto?: ContextoEnlaceBOE
): React.ReactNode {
  if (!texto) return null;

  const objetivoContexto = resolverObjetivoBaseDesdeContexto(contexto);
  const matchesLeyes = encontrarCoincidenciasLeyesEnTexto(texto);
  const matchesArticulos = encontrarCoincidenciasArticulos(texto, matchesLeyes);

  const tokens: TokenEncontrado[] = [...matchesLeyes, ...matchesArticulos].sort(
    (a, b) => a.start - b.start
  );

  // Mapa rápido del inicio del siguiente grupo de artículos para acotar la ventana posterior de 120 chars
  const siguienteInicioArticuloPorPos = new Map<number, number | undefined>();
  for (let idx = 0; idx < matchesArticulos.length; idx++) {
    const actual = matchesArticulos[idx];
    const sig = matchesArticulos[idx + 1];
    siguienteInicioArticuloPorPos.set(actual.start, sig ? sig.start : undefined);
  }

  const elementos: React.ReactNode[] = [];
  let cursor = 0;
  let keyCounter = 0;
  let seRenderizoEnlaceArticulo = false;

  const claseEnlaceArticulo =
    'inline not-italic font-sans font-bold text-[0.92em] px-1.5 py-0.5 mx-0.5 rounded-md bg-amber-100/90 dark:bg-amber-900/55 text-amber-950 dark:text-amber-100 border border-amber-300/90 dark:border-amber-600/80 shadow-2xs hover:bg-amber-200 dark:hover:bg-amber-800/80 hover:border-amber-500 dark:hover:border-amber-400 hover:text-amber-950 dark:hover:text-white transition-all cursor-pointer box-decoration-clone';

  const claseEnlaceLey =
    'inline not-italic font-sans font-bold text-[0.92em] px-1.5 py-0.5 mx-0.5 rounded-md bg-sky-100/85 dark:bg-sky-950/70 text-sky-950 dark:text-sky-100 border border-sky-300/90 dark:border-sky-700/80 shadow-2xs hover:bg-sky-200/90 dark:hover:bg-sky-900/80 hover:border-sky-500 dark:hover:border-sky-400 transition-all cursor-pointer box-decoration-clone';

  const crearEnlaceBOE = (
    etiqueta: string,
    url: string,
    titulo: string,
    esArticulo: boolean
  ) => (
    <a
      key={`boe-link-${keyCounter++}`}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={esArticulo ? claseEnlaceArticulo : claseEnlaceLey}
      title={titulo}
    >
      <i
        className={
          esArticulo
            ? 'fa-solid fa-section text-[10px] text-amber-700 dark:text-amber-300 mr-1'
            : 'fa-solid fa-landmark text-[10px] text-sky-700 dark:text-sky-300 mr-1'
        }
        aria-hidden="true"
      ></i>
      {etiqueta}
      <i
        className={
          esArticulo
            ? 'fa-solid fa-arrow-up-right-from-square text-[8.5px] text-amber-700/80 dark:text-amber-300/80 ml-1'
            : 'fa-solid fa-arrow-up-right-from-square text-[8.5px] text-sky-700/80 dark:text-sky-300/80 ml-1'
        }
        aria-hidden="true"
      ></i>
    </a>
  );

  const construirTituloChipArticulo = (
    objetivo: ObjetivoNormaChip,
    textoArticulo: string
  ): string =>
    objetivo.verificada
      ? `Consultar Artículo ${textoArticulo} de ${objetivo.sigla} en la legislación consolidada del BOE`
      : `Buscar Artículo ${textoArticulo} de ${objetivo.nombre} en BOE (Google)`;

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.start < cursor) continue;

    if (token.start > cursor) {
      elementos.push(
        <React.Fragment key={`txt-${keyCounter++}`}>
          {texto.slice(cursor, token.start)}
        </React.Fragment>
      );
    }

    if (token.tipo === 'articulo_grupo') {
      const refs = extraerReferenciasArticulos(token.cuerpo);
      const siguiente = tokens[i + 1];
      const conectorSiguiente =
        siguiente && siguiente.tipo === 'ley'
          ? texto.slice(token.end, siguiente.start)
          : null;
      const sigueLeyInmediata =
        siguiente !== undefined &&
        siguiente.tipo === 'ley' &&
        conectorSiguiente !== null &&
        CONECTOR_ARTICULO_LEY_REGEX.test(conectorSiguiente);

      const nextArtStart = siguienteInicioArticuloPorPos.get(token.start);
      const objetivoChip: ObjetivoNormaChip | null = sigueLeyInmediata
        ? (siguiente as MatchLey).ley
        : resolverObjetivoNormaParaArticuloEnTexto(
            texto,
            token.start,
            token.end,
            nextArtStart,
            contexto
          );

      if (objetivoChip && refs.length === 1 && sigueLeyInmediata) {
        const leyToken = siguiente as MatchLey;
        const textoCompleto = texto.slice(token.start, leyToken.end);
        const urlArticulo = construirUrlChipArticuloBOE(
          objetivoChip,
          refs[0].numeroBase,
          refs[0].texto
        );
        elementos.push(
          crearEnlaceBOE(
            textoCompleto,
            urlArticulo,
            construirTituloChipArticulo(objetivoChip, refs[0].texto),
            true
          )
        );
        seRenderizoEnlaceArticulo = true;
        cursor = leyToken.end;
        i++;
        continue;
      }

      if (objetivoChip && refs.length >= 1) {
        if (refs.length === 1) {
          const urlArticulo = construirUrlChipArticuloBOE(
            objetivoChip,
            refs[0].numeroBase,
            refs[0].texto
          );
          elementos.push(
            crearEnlaceBOE(
              token.texto,
              urlArticulo,
              construirTituloChipArticulo(objetivoChip, refs[0].texto),
              true
            )
          );
          seRenderizoEnlaceArticulo = true;
        } else {
          const inicioCuerpoEnToken = token.texto.indexOf(token.cuerpo);
          const prefijoConEspacio = token.texto.slice(0, inicioCuerpoEnToken);
          let posCuerpo = 0;

          refs.forEach((ref, idxRef) => {
            if (ref.start > posCuerpo) {
              const separador = token.cuerpo.slice(posCuerpo, ref.start);
              elementos.push(
                <React.Fragment key={`sep-${keyCounter++}`}>{separador}</React.Fragment>
              );
            }
            const etiqueta = idxRef === 0 ? `${prefijoConEspacio}${ref.texto}` : ref.texto;
            const urlArticulo = construirUrlChipArticuloBOE(
              objetivoChip,
              ref.numeroBase,
              ref.texto
            );
            elementos.push(
              crearEnlaceBOE(
                etiqueta,
                urlArticulo,
                construirTituloChipArticulo(objetivoChip, ref.texto),
                true
              )
            );
            seRenderizoEnlaceArticulo = true;
            posCuerpo = ref.end;
          });

          if (posCuerpo < token.cuerpo.length) {
            elementos.push(
              <React.Fragment key={`tail-${keyCounter++}`}>
                {token.cuerpo.slice(posCuerpo)}
              </React.Fragment>
            );
          }
        }
        cursor = token.end;
        continue;
      }

      elementos.push(
        <React.Fragment key={`plain-art-${keyCounter++}`}>{token.texto}</React.Fragment>
      );
      cursor = token.end;
      continue;
    }

    // Token de ley independiente (siempre perteneciente al diccionario verificado)
    const numArtContexto =
      !matchesArticulos.length &&
      !esCitaDisposicionSinArticulo(texto) &&
      objetivoContexto &&
      objetivoContexto.verificada &&
      objetivoContexto.idBOE === token.ley.idBOE
        ? extraerNumeroArticuloBOE(contexto?.articulo, true)
        : null;

    const urlLey = numArtContexto
      ? construirUrlChipArticuloBOE(token.ley, numArtContexto, contexto?.articulo || numArtContexto)
      : token.ley.urlBase;

    const tituloLey = numArtContexto
      ? `Consultar Artículo ${numArtContexto} de ${token.ley.sigla} en la legislación consolidada del BOE`
      : `Consultar ${token.ley.nombre} en la legislación consolidada del BOE`;

    elementos.push(crearEnlaceBOE(token.texto, urlLey, tituloLey, Boolean(numArtContexto)));
    if (numArtContexto) {
      seRenderizoEnlaceArticulo = true;
    }
    cursor = token.end;
  }

  if (cursor < texto.length) {
    elementos.push(
      <React.Fragment key={`end-${keyCounter++}`}>{texto.slice(cursor)}</React.Fragment>
    );
  }

  // Enlace directo al artículo concreto si el texto no citaba artículo pero el contexto sí tiene uno (y no es Disposición)
  if (
    !seRenderizoEnlaceArticulo &&
    contexto?.mostrarEnlaceArticuloSiFalta &&
    objetivoContexto &&
    !esCitaDisposicionSinArticulo(texto)
  ) {
    const numArt =
      extraerNumeroArticuloBOE(contexto.articulo, true) ||
      extraerNumeroArticuloBOE(contexto.norma, false);

    if (numArt) {
      const etiquetaArt = contexto.articulo?.trim()
        ? /\bart/i.test(contexto.articulo)
          ? contexto.articulo.trim()
          : `Art. ${contexto.articulo.trim()}`
        : `Art. ${numArt}`;
      const urlDirecta = construirUrlChipArticuloBOE(objetivoContexto, numArt, etiquetaArt.replace(/^Art\.?\s*/i, ''));
      elementos.push(
        <a
          key={`boe-art-fallback-${keyCounter++}`}
          href={urlDirecta}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 ml-1.5 not-italic font-sans text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-100/95 hover:bg-amber-200 dark:bg-amber-900/65 dark:hover:bg-amber-800/85 text-amber-950 dark:text-amber-100 border border-amber-400/90 dark:border-amber-600/80 shadow-2xs transition-all align-baseline cursor-pointer"
          title={
            objetivoContexto.verificada
              ? `Consultar ${etiquetaArt} de ${objetivoContexto.sigla} en la legislación consolidada del BOE`
              : `Buscar ${etiquetaArt} de ${objetivoContexto.nombre} en BOE (Google)`
          }
        >
          <i className="fa-solid fa-book-bookmark text-[10px] text-amber-700 dark:text-amber-300" aria-hidden="true"></i>
          <span>
            {etiquetaArt} · {objetivoContexto.sigla} {objetivoContexto.verificada ? '(BOE)' : '(Buscar BOE)'}
          </span>
          <i className="fa-solid fa-arrow-up-right-from-square text-[8.5px] text-amber-700/85 dark:text-amber-300/85" aria-hidden="true"></i>
        </a>
      );
    }
  }

  return elementos;
}
