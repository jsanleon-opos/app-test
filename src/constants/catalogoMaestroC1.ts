import {
  ConvocatoriaAmbito,
  NormaLegislacionItem,
  TemaTemarioOficialItem,
} from '../types';
import {
  LEGISLACION_OFICIAL_C1_CATALOGO,
  TEMARIOS_OFICIALES_C1,
} from './legislacionYTemarioData';

/**
 * CATÁLOGO MAESTRO C1 (AGE / CAM) — CONECTADO EN VIVO CON LEGISLACIÓN Y TEMARIO
 *
 * - Mantiene todos los bloques oficiales (`B1`–`B6` + `CAM`) y códigos canónicos base.
 * - Vincula y sincroniza dinámicamente todas las normas y temas definidos o editados
 *   en la sección "Legislación y Temario" (`LEGISLACION_OFICIAL_C1_CATALOGO`,
 *   `c1_legislacion_personalizada`, `TEMARIOS_OFICIALES_C1`, `c1_temas_personalizados`).
 * - 100% retrocompatible con copias de seguridad v3.8.
 */

export type BloqueCatalogoId = 'B1' | 'B2' | 'B3' | 'B4' | 'B5' | 'B6' | 'CAM';

export type CodigoLeyBase =
  // B1: Organización del Estado y AGE
  | 'CE'
  | 'L50_97'
  | 'LRJSP_ORG'
  | 'LOTC'
  | 'UE'
  // B2: Organización de Oficinas Públicas y Políticas Públicas
  | 'LTAIBG'
  | 'LOPDGDD'
  | 'RD203'
  | 'RD1708'
  | 'IGUALDAD'
  | 'ATENCION'
  // B3: Derecho Administrativo General
  | 'LPAC'
  | 'LRJSP'
  | 'LCSP'
  | 'LJCA'
  // B4: Gestión de Personal
  | 'TREBEP'
  | 'RD364'
  | 'RD365'
  | 'L53_84'
  | 'CONV_IV'
  | 'SS'
  | 'LPRL'
  // B5: Gestión Financiera
  | 'LGP'
  | 'LOEPSF'
  | 'LGS'
  | 'LPGE'
  // B6: Informática Básica y Ofimática
  | 'INF_T1_BASICA'
  | 'INF_T2_WINDOWS'
  | 'INF_T3_EXPLORADOR'
  | 'INF_T4_WORD'
  | 'INF_T5_EXCEL'
  | 'INF_T6_ACCESS'
  | 'INF_T7_OUTLOOK'
  | 'INF_T8_INTERNET'
  | 'INF_T10_M365'
  // CAM: Normativa específica Comunidad de Madrid
  | 'EA_CAM'
  | 'L1_83'
  | 'L9_90'
  | 'L1_86'
  // Respaldo genérico seguro
  | 'OTRAS';

/**
 * Incluye todos los códigos base con autocompletado y admite de forma extensible
 * cualquier norma oficial o personalizada definida en Legislación y Temario.
 */
export type CodigoLeyCanonica = CodigoLeyBase | (string & {});

export interface BloqueCatalogoDef {
  id: BloqueCatalogoId;
  nombre: string;
  nombreCorto: string;
  descripcion: string;
  orden: number;
  icon: string;
  esInformatica?: boolean;
  esCAM?: boolean;
  /** Bloque temático predeterminado en Legislación y Temario */
  bloqueTematicoLegislacion: string;
  badgeClass: string;
  activePillClass: string;
}

export const BLOQUES_OFICIALES_CATALOGO: BloqueCatalogoDef[] = [
  {
    id: 'B1',
    nombre: 'Bloque I · Organización del Estado y AGE',
    nombreCorto: 'B1 · Estado y AGE',
    descripcion: 'Constitución, Gobierno, Organización AGE, LOTC y Unión Europea',
    orden: 1,
    icon: 'fa-landmark-dome',
    bloqueTematicoLegislacion: 'Organización del Estado y UE',
    badgeClass:
      'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-800',
    activePillClass: 'bg-sky-600 text-white border-sky-600',
  },
  {
    id: 'B2',
    nombre: 'Bloque II · Oficinas Públicas y Políticas Públicas',
    nombreCorto: 'B2 · Oficinas y Políticas',
    descripcion: 'Transparencia, LOPDGDD, RD 203/2021, Archivos, Igualdad y Atención Ciudadana',
    orden: 2,
    icon: 'fa-building-shield',
    bloqueTematicoLegislacion: 'Atención al Ciudadano, Transparencia y Datos',
    badgeClass:
      'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-200 dark:border-teal-800',
    activePillClass: 'bg-teal-600 text-white border-teal-600',
  },
  {
    id: 'B3',
    nombre: 'Bloque III · Derecho Administrativo General',
    nombreCorto: 'B3 · Derecho Admvo.',
    descripcion: 'LPAC (Ley 39/2015), LRJSP (Ley 40/2015), LCSP (Ley 9/2017) y LJCA',
    orden: 3,
    icon: 'fa-scale-balanced',
    bloqueTematicoLegislacion: 'Derecho Administrativo y Procedimiento',
    badgeClass:
      'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-800',
    activePillClass: 'bg-blue-600 text-white border-blue-600',
  },
  {
    id: 'B4',
    nombre: 'Bloque IV · Gestión de Personal',
    nombreCorto: 'B4 · Personal / RRHH',
    descripcion: 'TREBEP, RD 364/1995, RD 365/1995, Incompatibilidades, IV Convenio y SS/MUFACE',
    orden: 4,
    icon: 'fa-users-gear',
    bloqueTematicoLegislacion: 'Función Pública y Gestión de Personal',
    badgeClass:
      'bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/60 dark:text-purple-200 dark:border-purple-800',
    activePillClass: 'bg-purple-600 text-white border-purple-600',
  },
  {
    id: 'B5',
    nombre: 'Bloque V · Gestión Financiera',
    nombreCorto: 'B5 · Gestión Financiera',
    descripcion: 'LGP (Ley 47/2003), LOEPSF (LO 2/2012), LGS (Subvenciones) y LPGE',
    orden: 5,
    icon: 'fa-coins',
    bloqueTematicoLegislacion: 'Gestión Financiera y Presupuestos',
    badgeClass:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800',
    activePillClass: 'bg-emerald-600 text-white border-emerald-600',
  },
  {
    id: 'B6',
    nombre: 'Bloque VI · Informática Básica y Ofimática',
    nombreCorto: 'B6 · Informática',
    descripcion: 'Hardware/SO, Windows, Explorador, Word, Excel, Access, Outlook, Internet y M365',
    orden: 6,
    icon: 'fa-laptop-code',
    esInformatica: true,
    bloqueTematicoLegislacion: 'Administración Electrónica e Informática',
    badgeClass:
      'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-800',
    activePillClass: 'bg-indigo-600 text-white border-indigo-600',
  },
  {
    id: 'CAM',
    nombre: 'Comunidad de Madrid · Normativa Autonómica',
    nombreCorto: 'CAM · Normativa Madrid',
    descripcion: 'Estatuto de Autonomía, Ley 1/1983, Ley 9/1990 Hacienda y Ley 1/1986 Función Pública',
    orden: 7,
    icon: 'fa-star',
    esCAM: true,
    bloqueTematicoLegislacion: 'Organización y Régimen CAM',
    badgeClass:
      'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800',
    activePillClass: 'bg-rose-600 text-white border-rose-600',
  },
];

export const BLOQUES_CATALOGO_POR_ID: Record<BloqueCatalogoId, BloqueCatalogoDef> =
  BLOQUES_OFICIALES_CATALOGO.reduce(
    (acc, b) => {
      acc[b.id] = b;
      return acc;
    },
    {} as Record<BloqueCatalogoId, BloqueCatalogoDef>
  );

export interface LeyCatalogoDef {
  codigo: CodigoLeyCanonica;
  nombre: string;
  nombreCorto: string;
  etiquetaBOE: string;
  bloquePorDefecto: BloqueCatalogoId;
  esInformatica?: boolean;
  esCAM?: boolean;
  esPersonalizada?: boolean;
  normaLegislacionId?: string;
  codigoBOE?: string;
  urlBOE?: string;
  aliases: string[];
  patronesRegex: RegExp[];
  temasSugeridos: string[];
}

export const CATALOGO_LEYES_MAESTRO: LeyCatalogoDef[] = [
  // ===================== B1: ORGANIZACIÓN DEL ESTADO Y AGE =====================
  {
    codigo: 'CE',
    nombre: 'Constitución Española de 1978',
    nombreCorto: 'CE 1978',
    etiquetaBOE: 'Constitución Española de 1978',
    bloquePorDefecto: 'B1',
    normaLegislacionId: 'ce-1978',
    codigoBOE: 'BOE-A-1978-31229',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1978-31229',
    aliases: ['ce', 'constitucion', 'constitucion espanola', 'ce 1978', 'carta magna'],
    patronesRegex: [
      /\bconstituci[oó]n\s+espa[ñn]ola\b/i,
      /\b(?:art(?:[ií]culo)?s?\.?\s*\d+[\w.\-\s,y]*?\s+de\s+la\s+ce|c\.?e\.?\s*(?:de\s+)?1978|\bce\b)\b/i,
      /\b(?:derechos\s+fundamentales|recurso\s+de\s+amparo|defensor\s+del\s+pueblo|cortes\s+generales|corona|poder\s+judicial|estado\s+auton[oó]mico)\b/i,
    ],
    temasSugeridos: ['age_b1_t1', 'age_b1_t2', 'age_b1_t3', 'age_b1_t4', 'age_b1_t5', 'age_b1_t8', 'cam_b1_t1'],
  },
  {
    codigo: 'L50_97',
    nombre: 'Ley 50/1997, del Gobierno',
    nombreCorto: 'Ley 50/1997',
    etiquetaBOE: 'Ley 50/1997, de 27 de noviembre, del Gobierno',
    bloquePorDefecto: 'B1',
    normaLegislacionId: 'ley-50-1997',
    codigoBOE: 'BOE-A-1997-25336',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1997-25336',
    aliases: ['l50_97', 'ley 50/1997', 'ley del gobierno', '50/1997', 'lgob'],
    patronesRegex: [
      /\bley\s+50\/1997\b/i,
      /\b50\/1997\b/i,
      /\bley\s+del\s+gobierno\b/i,
      /\b(?:consejo\s+de\s+ministros|gobierno\s+en\s+funciones|comisiones\s+delegadas\s+del\s+gobierno|secretarios\s+de\s+estado)\b/i,
    ],
    temasSugeridos: ['age_b1_t6'],
  },
  {
    codigo: 'LRJSP_ORG',
    nombre: 'Organización de la AGE (Título I LRJSP)',
    nombreCorto: 'Org. AGE',
    etiquetaBOE: 'Ley 40/2015, de 1 de octubre, LRJSP (Organización AGE)',
    bloquePorDefecto: 'B1',
    codigoBOE: 'BOE-A-2015-10566',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2015-10566',
    aliases: ['lrjsp_org', 'organizacion age', 'administracion general del estado', 'titulo i lrjsp', 'age org'],
    patronesRegex: [
      /\blrjsp[_\s-]?org\b/i,
      /\borganizaci[oó]n\s+(?:de\s+la\s+)?(?:age|administraci[oó]n\s+general\s+del\s+estado)\b/i,
      /\b(?:subsecretarios?|secretarios?\s+generales?\s+t[eé]cnicos?|directores?\s+generales?|delegados?\s+del\s+gobierno|subdelegados?\s+del\s+gobierno|administraci[oó]n\s+perif[eé]rica|sector\s+p[uú]blico\s+institucional)\b/i,
    ],
    temasSugeridos: ['age_b1_t7', 'age_b1_t9'],
  },
  {
    codigo: 'LOTC',
    nombre: 'Ley Orgánica 2/1979, del Tribunal Constitucional',
    nombreCorto: 'LOTC',
    etiquetaBOE: 'Ley Orgánica 2/1979, de 3 de octubre, del Tribunal Constitucional',
    bloquePorDefecto: 'B1',
    normaLegislacionId: 'lo-2-1979',
    codigoBOE: 'BOE-A-1979-23709',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1979-23709',
    aliases: ['lotc', 'lo 2/1979', 'tribunal constitucional', '2/1979'],
    patronesRegex: [
      /\blotc\b/i,
      /\b(?:ley\s+org[aá]nica|lo)\s*2\/1979\b/i,
      /\btribunal\s+constitucional\b/i,
    ],
    temasSugeridos: ['age_b1_t2'],
  },
  {
    codigo: 'UE',
    nombre: 'Unión Europea (TUE, TFUE e Instituciones)',
    nombreCorto: 'Unión Europea',
    etiquetaBOE: 'Tratados de la Unión Europea (TUE / TFUE)',
    bloquePorDefecto: 'B1',
    normaLegislacionId: 'tratados-ue',
    aliases: ['ue', 'union europea', 'tue', 'tfue', 'derecho comunitario', 'parlamento europeo', 'comision europea'],
    patronesRegex: [
      /\buni[oó]n\s+europea\b/i,
      /\b(?:tue|tfue|tratado\s+de\s+lisboa|parlamento\s+europeo|comisi[oó]n\s+europea|consejo\s+europeo|tjue|directivas?\s+europeas?|reglamentos?\s+europeos?)\b/i,
    ],
    temasSugeridos: ['age_b1_t11'],
  },

  // ===================== B2: OFICINAS Y POLÍTICAS PÚBLICAS =====================
  {
    codigo: 'LTAIBG',
    nombre: 'Ley 19/2013, de Transparencia, Acceso y Buen Gobierno',
    nombreCorto: 'LTAIBG 19/2013',
    etiquetaBOE: 'Ley 19/2013, de 9 de diciembre, de Transparencia (LTAIBG)',
    bloquePorDefecto: 'B2',
    normaLegislacionId: 'ley-19-2013',
    codigoBOE: 'BOE-A-2013-12887',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2013-12887',
    aliases: ['ltaibg', 'ley 19/2013', '19/2013', 'transparencia', 'buen gobierno', 'portal de transparencia'],
    patronesRegex: [
      /\bltaibg\b/i,
      /\bley\s+19\/2013\b/i,
      /\b19\/2013\b/i,
      /\b(?:transparencia,\s+acceso\s+a\s+la\s+informaci[oó]n|portal\s+de\s+(?:la\s+)?transparencia|consejo\s+de\s+transparencia\s+y\s+buen\s+gobierno|publicidad\s+activa)\b/i,
    ],
    temasSugeridos: ['age_b2_t2', 'cam_b1_t5'],
  },
  {
    codigo: 'LOPDGDD',
    nombre: 'LO 3/2018, Protección de Datos y Garantía de Derechos Digitales (y RGPD)',
    nombreCorto: 'LOPDGDD / RGPD',
    etiquetaBOE: 'Ley Orgánica 3/2018, de 5 de diciembre, LOPDGDD',
    bloquePorDefecto: 'B2',
    normaLegislacionId: 'lo-3-2018',
    codigoBOE: 'BOE-A-2018-16673',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673',
    aliases: ['lopdgdd', 'lo 3/2018', '3/2018', 'rgpd', 'proteccion de datos', 'aepd', 'dpd'],
    patronesRegex: [
      /\blopdgdd\b/i,
      /\b(?:ley\s+org[aá]nica|lo)\s*3\/2018\b/i,
      /\b3\/2018\b/i,
      /\brgpd\b/i,
      /\b(?:protecci[oó]n\s+de\s+datos|delegado\s+de\s+protecci[oó]n\s+de\s+datos|agencia\s+espa[ñn]ola\s+de\s+protecci[oó]n\s+de\s+datos)\b/i,
    ],
    temasSugeridos: ['age_b2_t4', 'cam_b1_t5'],
  },
  {
    codigo: 'RD203',
    nombre: 'RD 203/2021, Reglamento de Actuación y Funcionamiento Electrónico',
    nombreCorto: 'RD 203/2021',
    etiquetaBOE: 'Real Decreto 203/2021, de 30 de marzo, de Administración Electrónica',
    bloquePorDefecto: 'B2',
    normaLegislacionId: 'rd-203-2021',
    codigoBOE: 'BOE-A-2021-5032',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2021-5032',
    aliases: ['rd203', 'rd 203/2021', '203/2021', 'administracion electronica', 'reglamento electronico'],
    patronesRegex: [
      /\brd\s*203\/2021\b/i,
      /\breal\s+decreto\s+203\/2021\b/i,
      /\b203\/2021\b/i,
      /\b(?:punto\s+de\s+acceso\s+general\s+electr[oó]nico|carpeta\s+ciudadana|actuaci[oó]n\s+y\s+funcionamiento\s+del\s+sector\s+p[uú]blico\s+por\s+medios\s+electr[oó]nicos)\b/i,
    ],
    temasSugeridos: ['age_b2_t1', 'age_b3_t7'],
  },
  {
    codigo: 'RD1708',
    nombre: 'RD 1708/2011, Sistema Español de Archivos',
    nombreCorto: 'RD 1708/2011',
    etiquetaBOE: 'Real Decreto 1708/2011, de 18 de noviembre, de Archivos',
    bloquePorDefecto: 'B2',
    normaLegislacionId: 'rd-1708-2011',
    codigoBOE: 'BOE-A-2011-18541',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2011-18541',
    aliases: ['rd1708', 'rd 1708/2011', '1708/2011', 'archivos', 'sistema espanol de archivos', 'archivo electronico'],
    patronesRegex: [
      /\brd\s*1708\/2011\b/i,
      /\breal\s+decreto\s+1708\/2011\b/i,
      /\b1708\/2011\b/i,
      /\b(?:sistema\s+espa[ñn]ol\s+de\s+archivos|archivo\s+de\s+oficina|archivo\s+central|archivo\s+intermedio|archivo\s+hist[oó]rico|expurgo\s+documental)\b/i,
    ],
    temasSugeridos: ['age_b2_t3'],
  },
  {
    codigo: 'IGUALDAD',
    nombre: 'Igualdad Efectiva y Violencia de Género (LO 3/2007 y LO 1/2004)',
    nombreCorto: 'Igualdad / VdG',
    etiquetaBOE: 'Ley Orgánica 3/2007, de Igualdad y LO 1/2004, de Violencia de Género',
    bloquePorDefecto: 'B2',
    normaLegislacionId: 'lo-3-2007',
    codigoBOE: 'BOE-A-2007-6115',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2007-6115',
    aliases: ['igualdad', 'lo 3/2007', '3/2007', 'lo 1/2004', '1/2004', 'violencia de genero', 'dependencia', 'ley 39/2006'],
    patronesRegex: [
      /\b(?:ley\s+org[aá]nica|lo)\s*3\/2007\b/i,
      /\b(?:ley\s+org[aá]nica|lo)\s*1\/2004\b/i,
      /\b3\/2007\b/i,
      /\b1\/2004\b/i,
      /\b(?:igualdad\s+efectiva\s+de\s+mujeres\s+y\s+hombres|violencia\s+de\s+g[eé]nero|acoso\s+sexual|planes\s+de\s+igualdad|ley\s+39\/2006|promoci[oó]n\s+de\s+la\s+autonom[ií]a\s+personal)\b/i,
    ],
    temasSugeridos: ['age_b2_t4', 'age_b1_t10', 'cam_b1_t6'],
  },
  {
    codigo: 'ATENCION',
    nombre: 'Atención al Ciudadano y Calidad (RD 208/1996 y RD 951/2005)',
    nombreCorto: 'Atención / Calidad',
    etiquetaBOE: 'RD 208/1996 (Atención Ciudadana) y RD 951/2005 (Calidad)',
    bloquePorDefecto: 'B2',
    normaLegislacionId: 'rd-208-1996',
    codigoBOE: 'BOE-A-1996-4997',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1996-4997',
    aliases: ['atencion', 'rd 208/1996', '208/1996', 'rd 951/2005', '951/2005', 'cartas de servicios', 'quejas y sugerencias', 'atencion al ciudadano'],
    patronesRegex: [
      /\b(?:rd|real\s+decreto)\s*208\/1996\b/i,
      /\b(?:rd|real\s+decreto)\s*951\/2005\b/i,
      /\b208\/1996\b/i,
      /\b951\/2005\b/i,
      /\b(?:cartas\s+de\s+servicios|quejas\s+y\s+sugerencias|informaci[oó]n\s+administrativa\s+y\s+atenci[oó]n\s+al\s+ciudadano|oficinas\s+de\s+asistencia\s+en\s+materia\s+de\s+registros)\b/i,
    ],
    temasSugeridos: ['age_b2_t1', 'age_b2_t3'],
  },

  // ===================== B3: DERECHO ADMINISTRATIVO GENERAL =====================
  {
    codigo: 'LPAC',
    nombre: 'Ley 39/2015, del Procedimiento Administrativo Común (LPACAP)',
    nombreCorto: 'LPAC 39/2015',
    etiquetaBOE: 'Ley 39/2015, de 1 de octubre, del Procedimiento Administrativo Común (LPACAP)',
    bloquePorDefecto: 'B3',
    normaLegislacionId: 'ley-39-2015',
    codigoBOE: 'BOE-A-2015-10565',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2015-10565',
    aliases: ['lpac', 'lpacap', 'ley 39/2015', '39/2015', 'procedimiento administrativo'],
    patronesRegex: [
      /\blpac(?:ap)?\b/i,
      /\bley\s+39\/2015\b/i,
      /\b39\/2015\b/i,
      /\bprocedimiento\s+administrativo\s+com[uú]n\b/i,
      /\b(?:silencio\s+administrativo|recurso\s+de\s+alzada|recurso\s+(?:potestativo\s+de\s+)?reposici[oó]n|recurso\s+extraordinario\s+de\s+revisi[oó]n|caducidad\s+del\s+procedimiento|nulidad\s+de\s+pleno\s+derecho|anulabilidad|notificaci[oó]n\s+infructuosa)\b/i,
    ],
    temasSugeridos: ['age_b3_t2', 'age_b3_t3', 'age_b3_t4', 'cam_b2_t2', 'cam_b2_t3', 'cam_b2_t4'],
  },
  {
    codigo: 'LRJSP',
    nombre: 'Ley 40/2015, de Régimen Jurídico del Sector Público (LRJSP)',
    nombreCorto: 'LRJSP 40/2015',
    etiquetaBOE: 'Ley 40/2015, de 1 de octubre, de Régimen Jurídico del Sector Público (LRJSP)',
    bloquePorDefecto: 'B3',
    normaLegislacionId: 'ley-40-2015',
    codigoBOE: 'BOE-A-2015-10566',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2015-10566',
    aliases: ['lrjsp', 'ley 40/2015', '40/2015', 'regimen juridico del sector publico', 'responsabilidad patrimonial', 'potestad sancionadora'],
    patronesRegex: [
      /\blrjsp\b/i,
      /\bley\s+40\/2015\b/i,
      /\b40\/2015\b/i,
      /\br[eé]gimen\s+jur[ií]dico\s+del\s+sector\s+p[uú]blico\b/i,
      /\b(?:responsabilidad\s+patrimonial|potestad\s+sancionadora|encomienda\s+de\s+gesti[oó]n|avocaci[oó]n|delegaci[oó]n\s+de\s+competencias|abstenci[oó]n\s+y\s+recusaci[oó]n|[oó]rganos\s+colegiados|convenios\s+administrativos)\b/i,
    ],
    temasSugeridos: ['age_b3_t1', 'age_b3_t5', 'cam_b2_t1', 'cam_b2_t5'],
  },
  {
    codigo: 'LCSP',
    nombre: 'Ley 9/2017, de Contratos del Sector Público (LCSP)',
    nombreCorto: 'LCSP 9/2017',
    etiquetaBOE: 'Ley 9/2017, de 8 de noviembre, de Contratos del Sector Público (LCSP)',
    bloquePorDefecto: 'B3',
    normaLegislacionId: 'ley-9-2017',
    codigoBOE: 'BOE-A-2017-12902',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2017-12902',
    aliases: ['lcsp', 'ley 9/2017', '9/2017', 'contratos del sector publico', 'contratacion publica'],
    patronesRegex: [
      /\blcsp\b/i,
      /\bley\s+9\/2017\b/i,
      /\b9\/2017\b/i,
      /\bcontratos?\s+del\s+sector\s+p[uú]blico\b/i,
      /\b(?:contrato\s+menor|procedimiento\s+abierto\s+simplificado|mesa\s+de\s+contrataci[oó]n|recurso\s+especial\s+en\s+materia\s+de\s+contrataci[oó]n|sara|regulaci[oó]n\s+armonizada|garant[ií]a\s+definitiva|valor\s+estimado\s+del\s+contrato|pliego\s+de\s+cl[aá]usulas)\b/i,
    ],
    temasSugeridos: ['age_b3_t6', 'cam_b2_t6'],
  },
  {
    codigo: 'LJCA',
    nombre: 'Ley 29/1998, Jurisdicción Contencioso-Administrativa (LJCA)',
    nombreCorto: 'LJCA 29/1998',
    etiquetaBOE: 'Ley 29/1998, de 13 de julio, de la Jurisdicción Contencioso-Administrativa (LJCA)',
    bloquePorDefecto: 'B3',
    normaLegislacionId: 'ley-29-1998',
    codigoBOE: 'BOE-A-1998-16718',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1998-16718',
    aliases: ['ljca', 'ley 29/1998', '29/1998', 'contencioso administrativo', 'contencioso-administrativa'],
    patronesRegex: [
      /\bljca\b/i,
      /\bley\s+29\/1998\b/i,
      /\b29\/1998\b/i,
      /\bjurisdicci[oó]n\s+contencioso[\s-]administrativa\b/i,
      /\brecurso\s+contencioso[\s-]administrativo\b/i,
    ],
    temasSugeridos: ['age_b3_t4', 'cam_b2_t4'],
  },

  // ===================== B4: GESTIÓN DE PERSONAL =====================
  {
    codigo: 'TREBEP',
    nombre: 'RDL 5/2015, Estatuto Básico del Empleado Público (TREBEP)',
    nombreCorto: 'TREBEP 5/2015',
    etiquetaBOE: 'Real Decreto Legislativo 5/2015, de 30 de octubre, TREBEP',
    bloquePorDefecto: 'B4',
    normaLegislacionId: 'rdl-5-2015',
    codigoBOE: 'BOE-A-2015-11719',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2015-11719',
    aliases: ['trebep', 'ebep', 'rdl 5/2015', 'rdleg 5/2015', '5/2015', 'estatuto basico del empleado publico', 'funcion publica'],
    patronesRegex: [
      /\b(?:tr)?ebep\b/i,
      /\b(?:rdl|rdleg|real\s+decreto\s+legislativo)\s*5\/2015\b/i,
      /\b5\/2015\b/i,
      /\bestatuto\s+b[aá]sico\s+del\s+empleado\s+p[uú]blico\b/i,
      /\b(?:personal\s+eventual|funcionario\s+interino|permisos?\s+de\s+los\s+funcionarios|r[eé]gimen\s+disciplinario|faltas\s+muy\s+graves|carrera\s+horizontal|trienios|grado\s+personal)\b/i,
    ],
    temasSugeridos: ['age_b4_t1', 'age_b4_t2', 'age_b4_t3', 'age_b4_t5', 'age_b4_t6', 'age_b4_t7', 'cam_b3_t1', 'cam_b3_t2'],
  },
  {
    codigo: 'RD364',
    nombre: 'RD 364/1995, Reglamento General de Ingreso y Provisión de Puestos',
    nombreCorto: 'RD 364/1995',
    etiquetaBOE: 'Real Decreto 364/1995, de 10 de marzo, de Ingreso y Provisión de Puestos',
    bloquePorDefecto: 'B4',
    normaLegislacionId: 'rd-364-1995',
    codigoBOE: 'BOE-A-1995-8729',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1995-8729',
    aliases: ['rd364', 'rd 364/1995', '364/1995', 'provision de puestos', 'ingreso y provision'],
    patronesRegex: [
      /\b(?:rd|real\s+decreto)\s*364\/1995\b/i,
      /\b364\/1995\b/i,
      /\b(?:provisi[oó]n\s+de\s+puestos\s+de\s+trabajo|comisi[oó]n\s+de\s+servicios|adscripci[oó]n\s+provisional|libre\s+designaci[oó]n|concurso\s+de\s+m[eé]ritos|consolidaci[oó]n\s+del?\s+grado)\b/i,
    ],
    temasSugeridos: ['age_b4_t3', 'age_b4_t4'],
  },
  {
    codigo: 'RD365',
    nombre: 'RD 365/1995, Reglamento de Situaciones Administrativas',
    nombreCorto: 'RD 365/1995',
    etiquetaBOE: 'Real Decreto 365/1995, de 10 de marzo, de Situaciones Administrativas',
    bloquePorDefecto: 'B4',
    normaLegislacionId: 'rd-365-1995',
    codigoBOE: 'BOE-A-1995-8730',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1995-8730',
    aliases: ['rd365', 'rd 365/1995', '365/1995', 'situaciones administrativas', 'excedencia', 'servicios especiales'],
    patronesRegex: [
      /\b(?:rd|real\s+decreto)\s*365\/1995\b/i,
      /\b365\/1995\b/i,
      /\b(?:situaciones\s+administrativas|excedencia\s+voluntaria|excedencia\s+por\s+inter[eé]s\s+particular|excedencia\s+por\s+cuidado\s+de\s+familiares|servicios\s+especiales|expectativa\s+de\s+destino|excedencia\s+forzosa)\b/i,
    ],
    temasSugeridos: ['age_b4_t5'],
  },
  {
    codigo: 'L53_84',
    nombre: 'Ley 53/1984, de Incompatibilidades del Personal al Servicio de las AAPP',
    nombreCorto: 'Ley 53/1984',
    etiquetaBOE: 'Ley 53/1984, de 26 de diciembre, de Incompatibilidades',
    bloquePorDefecto: 'B4',
    normaLegislacionId: 'ley-53-1984',
    codigoBOE: 'BOE-A-1985-151',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1985-151',
    aliases: ['l53_84', 'ley 53/1984', '53/1984', 'incompatibilidades', 'rd 598/1985'],
    patronesRegex: [
      /\bley\s+53\/1984\b/i,
      /\b53\/1984\b/i,
      /\b(?:rd|real\s+decreto)\s*598\/1985\b/i,
      /\bincompatibilidades\s+del\s+personal\b/i,
      /\bcompatibilidad\s+de\s+(?:actividades|puestos)\b/i,
    ],
    temasSugeridos: ['age_b4_t6'],
  },
  {
    codigo: 'CONV_IV',
    nombre: 'IV Convenio Único del Personal Laboral de la AGE',
    nombreCorto: 'IV Convenio',
    etiquetaBOE: 'IV Convenio Único para el personal laboral de la AGE',
    bloquePorDefecto: 'B4',
    normaLegislacionId: 'iv-convenio-unico',
    codigoBOE: 'BOE-A-2019-7414',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2019-7414',
    aliases: ['conv_iv', 'iv convenio', 'convenio unico', 'personal laboral', 'estatuto de los trabajadores'],
    patronesRegex: [
      /\biv\s+convenio\s+(?:colectivo\s+)?[uú]nico\b/i,
      /\bconvenio\s+[uú]nico\b/i,
      /\bpersonal\s+laboral\s+de\s+la\s+age\b/i,
    ],
    temasSugeridos: ['age_b4_t2', 'age_b4_t8'],
  },
  {
    codigo: 'SS',
    nombre: 'Seguridad Social, Clases Pasivas y MUFACE (LGSS / RDL 8/2015)',
    nombreCorto: 'SS / MUFACE',
    etiquetaBOE: 'RDL 8/2015 (LGSS) y RDL 4/2000 (MUFACE / Clases Pasivas)',
    bloquePorDefecto: 'B4',
    normaLegislacionId: 'rdl-8-2015',
    codigoBOE: 'BOE-A-2015-11724',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2015-11724',
    aliases: ['ss', 'lgss', 'seguridad social', 'muface', 'clases pasivas', 'rdl 8/2015', 'rdl 4/2000'],
    patronesRegex: [
      /\b(?:lgss|rdl\s*8\/2015|real\s+decreto\s+legislativo\s+8\/2015|8\/2015)\b/i,
      /\b(?:muface|rdl\s*4\/2000|clases\s+pasivas|seguridad\s+social|incapacidad\s+temporal|jubilaci[oó]n\s+forzosa|cotizaci[oó]n\s+social)\b/i,
    ],
    temasSugeridos: ['age_b4_t8'],
  },
  {
    codigo: 'LPRL',
    nombre: 'Ley 31/1995, de Prevención de Riesgos Laborales (LPRL)',
    nombreCorto: 'LPRL 31/1995',
    etiquetaBOE: 'Ley 31/1995, de 8 de noviembre, de Prevención de Riesgos Laborales (LPRL)',
    bloquePorDefecto: 'B4',
    normaLegislacionId: 'ley-31-1995',
    codigoBOE: 'BOE-A-1995-24292',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1995-24292',
    aliases: ['lprl', 'ley 31/1995', '31/1995', 'prevencion de riesgos laborales'],
    patronesRegex: [/\blprl\b/i, /\bley\s+31\/1995\b/i, /\bprevenci[oó]n\s+de\s+riesgos\s+laborales\b/i],
    temasSugeridos: ['age_b4_t7', 'cam_b3_t3'],
  },

  // ===================== B5: GESTIÓN FINANCIERA =====================
  {
    codigo: 'LGP',
    nombre: 'Ley 47/2003, General Presupuestaria (LGP)',
    nombreCorto: 'LGP 47/2003',
    etiquetaBOE: 'Ley 47/2003, de 26 de noviembre, General Presupuestaria (LGP)',
    bloquePorDefecto: 'B5',
    normaLegislacionId: 'ley-47-2003',
    codigoBOE: 'BOE-A-2003-21614',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2003-21614',
    aliases: ['lgp', 'ley 47/2003', '47/2003', 'general presupuestaria', 'gestion presupuestaria', 'pagos a justificar', 'anticipos de caja fija'],
    patronesRegex: [
      /\blgp\b/i,
      /\bley\s+47\/2003\b/i,
      /\b47\/2003\b/i,
      /\bley\s+general\s+presupuestaria\b/i,
      /\b(?:documento\s+(?:rc|ad|adok|ok)|retenci[oó]n\s+de\s+cr[eé]dito|anticipos?\s+de\s+caja\s+fija|pagos?\s+a\s+justificar|cr[eé]ditos?\s+extraordinarios?|suplementos?\s+de\s+cr[eé]dito|transferencias?\s+de\s+cr[eé]dito|generaci[oó]n\s+de\s+cr[eé]dito|incorporaci[oó]n\s+de\s+remanentes|gastos\s+plurianuales|igae|intervenci[oó]n\s+general)\b/i,
    ],
    temasSugeridos: ['age_b5_t1', 'age_b5_t2', 'age_b5_t3', 'age_b5_t4', 'age_b5_t5'],
  },
  {
    codigo: 'LOEPSF',
    nombre: 'LO 2/2012, de Estabilidad Presupuestaria y Sostenibilidad Financiera',
    nombreCorto: 'LOEPSF 2/2012',
    etiquetaBOE: 'Ley Orgánica 2/2012, de 27 de abril, de Estabilidad Presupuestaria (LOEPSF)',
    bloquePorDefecto: 'B5',
    normaLegislacionId: 'lo-2-2012',
    codigoBOE: 'BOE-A-2012-5730',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2012-5730',
    aliases: ['loepsf', 'lo 2/2012', '2/2012', 'estabilidad presupuestaria', 'regla de gasto', 'techo de gasto'],
    patronesRegex: [
      /\bloepsf\b/i,
      /\b(?:ley\s+org[aá]nica|lo)\s*2\/2012\b/i,
      /\b2\/2012\b/i,
      /\b(?:estabilidad\s+presupuestaria|sostenibilidad\s+financiera|regla\s+de\s+gasto|techo\s+de\s+gasto|airef)\b/i,
    ],
    temasSugeridos: ['age_b5_t1', 'age_b5_t2'],
  },
  {
    codigo: 'LGS',
    nombre: 'Ley 38/2003, General de Subvenciones (LGS)',
    nombreCorto: 'LGS 38/2003',
    etiquetaBOE: 'Ley 38/2003, de 17 de noviembre, General de Subvenciones (LGS)',
    bloquePorDefecto: 'B5',
    normaLegislacionId: 'ley-38-2003',
    codigoBOE: 'BOE-A-2003-20977',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2003-20977',
    aliases: ['lgs', 'ley 38/2003', '38/2003', 'subvenciones', 'general de subvenciones', 'bdns'],
    patronesRegex: [
      /\blgs\b/i,
      /\bley\s+38\/2003\b/i,
      /\b38\/2003\b/i,
      /\bley\s+general\s+de\s+subvenciones\b/i,
      /\b(?:reintegro\s+de\s+subvenciones|base\s+de\s+datos\s+nacional\s+de\s+subvenciones|bdns|concurrencia\s+competitiva\s+de\s+subvenciones)\b/i,
    ],
    temasSugeridos: ['age_b5_t4', 'cam_b4_t3'],
  },
  {
    codigo: 'LPGE',
    nombre: 'Ley de Presupuestos Generales del Estado (LPGE / Retribuciones / Modificaciones)',
    nombreCorto: 'LPGE',
    etiquetaBOE: 'Ley de Presupuestos Generales del Estado (LPGE)',
    bloquePorDefecto: 'B5',
    aliases: ['lpge', 'pge', 'presupuestos generales del estado', 'retribuciones funcionarios', 'nomina', 'indemnizaciones por razon del servicio', 'rd 462/2002'],
    patronesRegex: [
      /\blpge\b/i,
      /\bpresupuestos\s+generales\s+del\s+estado\b/i,
      /\b(?:rd|real\s+decreto)\s*462\/2002\b/i,
      /\b(?:indemnizaciones\s+por\s+raz[oó]n\s+del\s+servicio|retribuciones\s+b[aá]sicas\s+y\s+complementarias|complemento\s+de\s+destino|complemento\s+espec[ií]fico|pagas\s+extraordinarias)\b/i,
    ],
    temasSugeridos: ['age_b5_t1', 'age_b5_t3', 'age_b5_t5', 'age_b4_t7'],
  },

  // ===================== B6: INFORMÁTICA BÁSICA Y OFIMÁTICA =====================
  {
    codigo: 'INF_T4_WORD',
    nombre: 'Informática · Procesador de textos Microsoft Word',
    nombreCorto: 'Word (B6)',
    etiquetaBOE: 'Ofimática C1: Procesador de textos Word 365',
    bloquePorDefecto: 'B6',
    esInformatica: true,
    aliases: ['inf_t4_word', 'word', 'microsoft word', 'word 365', 'procesador de textos', 'combinacion de correspondencia'],
    patronesRegex: [
      /\binf_t4_word\b/i,
      /\b(?:microsoft\s+)?word(?:\s*365|\s*2019|\s*2021)?\b/i,
      /\b(?:combinaci[oó]n\s+de\s+correspondencia|saltos?\s+de\s+secci[oó]n|tabla\s+de\s+contenido\s+en\s+word|procesador\s+de\s+textos|\.docx|\.dotx)\b/i,
    ],
    temasSugeridos: ['age_b6_t3', 'cam_b5_t2'],
  },
  {
    codigo: 'INF_T5_EXCEL',
    nombre: 'Informática · Hojas de cálculo Microsoft Excel',
    nombreCorto: 'Excel (B6)',
    etiquetaBOE: 'Ofimática C1: Hojas de cálculo Excel 365',
    bloquePorDefecto: 'B6',
    esInformatica: true,
    aliases: ['inf_t5_excel', 'excel', 'microsoft excel', 'excel 365', 'hojas de calculo', 'tablas dinamicas'],
    patronesRegex: [
      /\binf_t5_excel\b/i,
      /\b(?:microsoft\s+)?excel(?:\s*365|\s*2019|\s*2021)?\b/i,
      /\b(?:hojas?\s+de\s+c[aá]lculo|tablas?\s+din[aá]micas?|buscarv|buscarx|sumar\.si|contar\.si|si\.error|desref|indice\s+y\s+coincidir|referencia\s+absoluta|formato\s+condicional|\.xlsx)\b/i,
    ],
    temasSugeridos: ['age_b6_t4', 'cam_b5_t2'],
  },
  {
    codigo: 'INF_T6_ACCESS',
    nombre: 'Informática · Bases de datos Microsoft Access',
    nombreCorto: 'Access (B6)',
    etiquetaBOE: 'Ofimática C1: Bases de datos Access 365',
    bloquePorDefecto: 'B6',
    esInformatica: true,
    aliases: ['inf_t6_access', 'access', 'microsoft access', 'access 365', 'bases de datos', 'sql access'],
    patronesRegex: [
      /\binf_t6_access\b/i,
      /\b(?:microsoft\s+)?access(?:\s*365|\s*2019|\s*2021)?\b/i,
      /\b(?:bases?\s+de\s+datos\s+relacionales?|integridad\s+referencial|clave\s+principal|clave\s+for[aá]nea|consultas?\s+de\s+acci[oó]n|formularios?\s+e\s+informes|\.accdb)\b/i,
    ],
    temasSugeridos: ['age_b6_t5', 'cam_b5_t2'],
  },
  {
    codigo: 'INF_T7_OUTLOOK',
    nombre: 'Informática · Correo electrónico y Microsoft Outlook',
    nombreCorto: 'Outlook (B6)',
    etiquetaBOE: 'Ofimática C1: Correo electrónico Outlook 365',
    bloquePorDefecto: 'B6',
    esInformatica: true,
    aliases: ['inf_t7_outlook', 'outlook', 'microsoft outlook', 'correo electronico', 'imap', 'pop3', 'smtp'],
    patronesRegex: [
      /\binf_t7_outlook\b/i,
      /\b(?:microsoft\s+)?outlook(?:\s*365)?\b/i,
      /\b(?:correo\s+electr[oó]nico|protocolo\s+(?:imap|pop3|smtp)|copia\s+oculta|\bcco\b|archivo\s+\.pst|\.ost)\b/i,
    ],
    temasSugeridos: ['age_b6_t6', 'cam_b5_t3'],
  },
  {
    codigo: 'INF_T3_EXPLORADOR',
    nombre: 'Informática · Explorador de archivos y gestión documental local',
    nombreCorto: 'Explorador (B6)',
    etiquetaBOE: 'Informática C1: Explorador de Windows',
    bloquePorDefecto: 'B6',
    esInformatica: true,
    aliases: ['inf_t3_explorador', 'explorador de windows', 'explorador de archivos', 'sistema de archivos', 'ntfs'],
    patronesRegex: [
      /\binf_t3_explorador\b/i,
      /\bexplorador\s+de\s+(?:windows|archivos)\b/i,
      /\b(?:acceso\s+r[aá]pido\s+de\s+windows|sistema\s+de\s+archivos\s+(?:ntfs|fat32|exfat)|rutas?\s+de\s+archivo|papelera\s+de\s+reciclaje)\b/i,
    ],
    temasSugeridos: ['age_b6_t2', 'cam_b5_t1'],
  },
  {
    codigo: 'INF_T2_WINDOWS',
    nombre: 'Informática · Sistema Operativo Windows 10 / Windows 11',
    nombreCorto: 'Windows (B6)',
    etiquetaBOE: 'Informática C1: Sistema Operativo Windows 10 / 11',
    bloquePorDefecto: 'B6',
    esInformatica: true,
    aliases: ['inf_t2_windows', 'windows', 'windows 10', 'windows 11', 'sistema operativo', 'administrador de tareas'],
    patronesRegex: [
      /\binf_t2_windows\b/i,
      /\bwindows\s*(?:10|11)\b/i,
      /\b(?:sistema\s+operativo\s+windows|administrador\s+de\s+tareas|panel\s+de\s+control|bitlocker|windows\s+defender|atajos?\s+de\s+windows|barra\s+de\s+tareas|escritorios?\s+virtuales?)\b/i,
    ],
    temasSugeridos: ['age_b6_t2', 'cam_b5_t1'],
  },
  {
    codigo: 'INF_T8_INTERNET',
    nombre: 'Informática · Redes, Internet, Navegadores y Ciberseguridad',
    nombreCorto: 'Internet / Red (B6)',
    etiquetaBOE: 'Informática C1: La Red Internet y Ciberseguridad',
    bloquePorDefecto: 'B6',
    esInformatica: true,
    aliases: ['inf_t8_internet', 'internet', 'redes', 'tcp/ip', 'http', 'https', 'dns', 'ciberseguridad', 'navegadores'],
    patronesRegex: [
      /\binf_t8_internet\b/i,
      /\b(?:la\s+red\s+internet|protocolo\s+(?:tcp\/ip|http|https|ftp|dns|dhcp)|direcci[oó]n\s+ip(?:v4|v6)?|navegador(?:es)?\s+web|certificado\s+digital|phishing|ransomware|malware|firewall|vpn|proxy|cookies)\b/i,
    ],
    temasSugeridos: ['age_b6_t6', 'cam_b5_t3'],
  },
  {
    codigo: 'INF_T10_M365',
    nombre: 'Informática · Microsoft 365, OneDrive, Teams y Colaboración',
    nombreCorto: 'Microsoft 365 (B6)',
    etiquetaBOE: 'Ofimática C1: Microsoft 365, OneDrive y Teams',
    bloquePorDefecto: 'B6',
    esInformatica: true,
    aliases: ['inf_t10_m365', 'microsoft 365', 'm365', 'office 365', 'onedrive', 'sharepoint', 'teams', 'copilot'],
    patronesRegex: [
      /\binf_t10_m365\b/i,
      /\b(?:microsoft\s*365|office\s*365|\bm365\b|onedrive|sharepoint|microsoft\s+teams|power\s+bi|power\s+automate)\b/i,
    ],
    temasSugeridos: ['age_b6_t3', 'age_b6_t6', 'cam_b5_t2'],
  },
  {
    codigo: 'INF_T1_BASICA',
    nombre: 'Informática · Informática Básica (Hardware, Memoria, CPU, Representación)',
    nombreCorto: 'Inf. Básica (B6)',
    etiquetaBOE: 'Informática C1: Informática Básica y Hardware',
    bloquePorDefecto: 'B6',
    esInformatica: true,
    aliases: ['inf_t1_basica', 'informatica basica', 'hardware', 'software', 'cpu', 'memoria ram', 'perifericos', 'ofimatica'],
    patronesRegex: [
      /\binf_t1_basica\b/i,
      /\binform[aá]tica\s+b[aá]sica\b/i,
      /\b(?:arquitectura\s+de\s+von\s+neumann|memoria\s+(?:ram|rom|cach[eé]|virtual)|unidad\s+aritm[eé]tico[\s-]l[oó]gica|\balu\b|microprocesador|perif[eé]ricos?\s+de\s+entrada|disco\s+(?:ssd|hdd|nvme)|sistema\s+binario|ascii|unicode|software\s+libre|bios|uefi)\b/i,
    ],
    temasSugeridos: ['age_b6_t1', 'cam_b5_t1'],
  },

  // ===================== CAM: NORMATIVA ESPECÍFICA COMUNIDAD DE MADRID =====================
  {
    codigo: 'EA_CAM',
    nombre: 'LO 3/1983, Estatuto de Autonomía de la Comunidad de Madrid',
    nombreCorto: 'Estatuto CAM',
    etiquetaBOE: 'Ley Orgánica 3/1983, de 25 de febrero, Estatuto de Autonomía de la CAM',
    bloquePorDefecto: 'CAM',
    esCAM: true,
    normaLegislacionId: 'lo-3-1983-cam',
    codigoBOE: 'BOE-A-1983-6317',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1983-6317',
    aliases: ['ea_cam', 'estatuto cam', 'estatuto de autonomia de madrid', 'lo 3/1983', '3/1983'],
    patronesRegex: [
      /\bea_cam\b/i,
      /\b(?:ley\s+org[aá]nica|lo)\s*3\/1983\b/i,
      /\bestatuto\s+de\s+autonom[ií]a\s+de\s+la\s+comunidad\s+de\s+madrid\b/i,
      /\basamblea\s+de\s+madrid\b/i,
    ],
    temasSugeridos: ['cam_b1_t2'],
  },
  {
    codigo: 'L1_83',
    nombre: 'Ley 1/1983, de Gobierno y Administración de la Comunidad de Madrid',
    nombreCorto: 'Ley 1/1983 CAM',
    etiquetaBOE: 'Ley 1/1983, de 13 de diciembre, de Gobierno y Administración de la CAM',
    bloquePorDefecto: 'CAM',
    esCAM: true,
    normaLegislacionId: 'ley-1-1983-cam',
    codigoBOE: 'BOE-A-1984-2652',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1984-2652',
    aliases: ['l1_83', 'ley 1/1983', '1/1983', 'gobierno y administracion cam', 'consejo de gobierno cam'],
    patronesRegex: [
      /\bl1_83\b/i,
      /\bley\s+1\/1983\b/i,
      /\bgobierno\s+y\s+administraci[oó]n\s+de\s+la\s+comunidad\s+de\s+madrid\b/i,
    ],
    temasSugeridos: ['cam_b1_t3', 'cam_b1_t4'],
  },
  {
    codigo: 'L9_90',
    nombre: 'Ley 9/1990, Reguladora de la Hacienda de la Comunidad de Madrid',
    nombreCorto: 'Ley 9/1990 CAM',
    etiquetaBOE: 'Ley 9/1990, de 8 de noviembre, Reguladora de la Hacienda de la CAM',
    bloquePorDefecto: 'CAM',
    esCAM: true,
    normaLegislacionId: 'ley-9-1990-cam',
    codigoBOE: 'BOE-A-1991-3152',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1991-3152',
    aliases: ['l9_90', 'ley 9/1990', '9/1990', 'hacienda cam', 'hacienda de la comunidad de madrid'],
    patronesRegex: [
      /\bl9_90\b/i,
      /\bley\s+9\/1990\b/i,
      /\bhacienda\s+de\s+la\s+comunidad\s+de\s+madrid\b/i,
    ],
    temasSugeridos: ['cam_b4_t1', 'cam_b4_t2'],
  },
  {
    codigo: 'L1_86',
    nombre: 'Ley 1/1986, de la Función Pública de la Comunidad de Madrid',
    nombreCorto: 'Ley 1/1986 CAM',
    etiquetaBOE: 'Ley 1/1986, de 10 de abril, de la Función Pública de la CAM',
    bloquePorDefecto: 'CAM',
    esCAM: true,
    normaLegislacionId: 'ley-1-1986-cam',
    codigoBOE: 'BOE-A-1986-12316',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1986-12316',
    aliases: ['l1_86', 'ley 1/1986', '1/1986', 'funcion publica cam', 'funcion publica de la comunidad de madrid'],
    patronesRegex: [
      /\bl1_86\b/i,
      /\bley\s+1\/1986\b/i,
      /\bfunci[oó]n\s+p[uú]blica\s+de\s+la\s+comunidad\s+de\s+madrid\b/i,
    ],
    temasSugeridos: ['cam_b3_t1', 'cam_b3_t2'],
  },

  // ===================== RESPALDO GENÉRICO SEGURO =====================
  {
    codigo: 'OTRAS',
    nombre: 'Otras normas o materias transversales C1',
    nombreCorto: 'Otras',
    etiquetaBOE: 'Legislación consolidada en www.boe.es',
    bloquePorDefecto: 'B3',
    aliases: ['otras', 'otra', 'general', 'transversal', 'varias'],
    patronesRegex: [],
    temasSugeridos: [],
  },
];

export const LEYES_CATALOGO_POR_CODIGO: Record<string, LeyCatalogoDef> =
  CATALOGO_LEYES_MAESTRO.reduce(
    (acc, item) => {
      acc[item.codigo] = item;
      return acc;
    },
    {} as Record<string, LeyCatalogoDef>
  );

export const CODIGOS_BLOQUE_VALIDOS = new Set<BloqueCatalogoId>(
  BLOQUES_OFICIALES_CATALOGO.map((b) => b.id)
);

export const CODIGOS_LEY_VALIDOS = new Set<string>(
  CATALOGO_LEYES_MAESTRO.map((l) => l.codigo)
);

export interface TemaCatalogoItem {
  id: string;
  ambito: 'AGE' | 'CAM';
  bloque: BloqueCatalogoId;
  numero: number;
  titulo: string;
  palabrasClaveMatch: string[];
  leyesIds: string[];
  esPersonalizado?: boolean;
}

function normalizarSimple(str: string): string {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function escaparRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function mapearBloqueTemarioAId(
  ambito: 'AGE' | 'CAM',
  bloqueIdRaw: string,
  bloqueExplicito?: BloqueCatalogoId
): BloqueCatalogoId {
  if (bloqueExplicito && CODIGOS_BLOQUE_VALIDOS.has(bloqueExplicito)) {
    return bloqueExplicito;
  }
  if (ambito === 'CAM') return 'CAM';
  const b = (bloqueIdRaw || '').toLowerCase();
  if (b === 'age_b1' || b === 'bloque_1_age' || b === 'b1') return 'B1';
  if (b === 'age_b2' || b === 'bloque_2_age' || b === 'b2') return 'B2';
  if (b === 'age_b3' || b === 'bloque_3_age' || b === 'b3') return 'B3';
  if (b === 'age_b4' || b === 'bloque_4_age' || b === 'b4') return 'B4';
  if (b === 'age_b5' || b === 'bloque_5_age' || b === 'b5') return 'B5';
  if (b === 'age_b6' || b === 'bloque_6_age' || b === 'b6') return 'B6';
  return 'B3';
}

/**
 * Traduce un bloque temático de la sección "Legislación y Temario" al Bloque Oficial C1.
 */
export function mapearBloqueLegislacionACatalogo(
  bloqueTematico?: string,
  ambito?: ConvocatoriaAmbito,
  bloqueExplicito?: BloqueCatalogoId
): BloqueCatalogoId {
  if (bloqueExplicito && CODIGOS_BLOQUE_VALIDOS.has(bloqueExplicito)) {
    return bloqueExplicito;
  }
  const plano = normalizarSimple(bloqueTematico || '');
  if (plano.includes('cam') || ambito === 'CAM') return 'CAM';
  if (plano.includes('estado') || plano.includes('ue') || plano.includes('constitucion')) return 'B1';
  if (
    plano.includes('atencion') ||
    plano.includes('transparencia') ||
    plano.includes('datos') ||
    plano.includes('igualdad') ||
    plano.includes('discapacidad') ||
    plano.includes('dependencia') ||
    plano.includes('archivo')
  ) {
    return 'B2';
  }
  if (plano.includes('personal') || plano.includes('funcion publica')) return 'B4';
  if (plano.includes('financiera') || plano.includes('presupuesto') || plano.includes('subvencion')) {
    return 'B5';
  }
  if (plano.includes('informatica') || plano.includes('ofimatica')) return 'B6';
  if (plano.includes('electronica')) return 'B2';
  if (plano.includes('contrato') || plano.includes('administrativo') || plano.includes('procedimiento')) {
    return 'B3';
  }
  return 'B3';
}

/**
 * Resuelve el código canónico de una norma de "Legislación y Temario", enlazándola
 * con el código base si corresponde o generando un código estable único si es adicional/personalizada.
 */
export function resolverCodigoCatalogoDeNorma(norma: NormaLegislacionItem): CodigoLeyCanonica {
  if (norma.codigoCatalogo && norma.codigoCatalogo.trim()) {
    return norma.codigoCatalogo.trim().toUpperCase();
  }

  // 1. Enlace directo por normaLegislacionId o código BOE
  for (const base of CATALOGO_LEYES_MAESTRO) {
    if (base.codigo === 'OTRAS') continue;
    if (base.normaLegislacionId && base.normaLegislacionId === norma.id) {
      return base.codigo;
    }
    if (norma.codigoBOE && base.codigoBOE && norma.codigoBOE.toUpperCase() === base.codigoBOE.toUpperCase()) {
      return base.codigo;
    }
  }

  // 2. Enlace por coincidencia de sigla/título con el catálogo base
  const textoNorma = `${norma.sigla || ''} ${norma.titulo || ''}`;
  const planoNorma = normalizarSimple(textoNorma);
  for (const base of CATALOGO_LEYES_MAESTRO) {
    if (base.codigo === 'OTRAS' || base.codigo === 'LRJSP_ORG') continue;
    if (base.aliases.some((a) => a === normalizarSimple(norma.sigla || ''))) {
      return base.codigo;
    }
    // Coincidencia de número de ley exacto (ej. 39/2015, 47/2003, 9/2017)
    const numBase = `${base.nombre} ${base.nombreCorto}`.match(/\b\d+\/\d{4}\b/);
    const numNorma = textoNorma.match(/\b\d+\/\d{4}\b/);
    if (numBase && numNorma && numBase[0] === numNorma[0]) {
      // Evitar colisionar leyes CAM con estatales si difieren en ámbito
      const esCamNorma = norma.ambito === 'CAM' || planoNorma.includes('madrid');
      if (Boolean(base.esCAM) === esCamNorma) {
        return base.codigo;
      }
    }
  }

  // 3. Código estable derivado del ID/sigla para normas adicionales o personalizadas
  const slug = (norma.id || norma.sigla || 'NORMA')
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 26);
  return `NORM_${slug || 'CUSTOM'}`;
}

export const TEMAS_CATALOGO_MAESTRO: TemaCatalogoItem[] = TEMARIOS_OFICIALES_C1.map((tema) => {
  const ambito: 'AGE' | 'CAM' = tema.oposicion === 'CAM' ? 'CAM' : 'AGE';
  return {
    id: tema.id,
    ambito,
    bloque: mapearBloqueTemarioAId(ambito, tema.bloqueId, tema.bloqueCatalogo),
    numero: tema.numeroTema,
    titulo: tema.titulo,
    palabrasClaveMatch: tema.palabrasClaveMatch || [],
    leyesIds: tema.leyesIds || [],
  };
});

export const TEMAS_CATALOGO_POR_ID: Record<string, TemaCatalogoItem> =
  TEMAS_CATALOGO_MAESTRO.reduce(
    (acc, t) => {
      acc[t.id] = t;
      return acc;
    },
    {} as Record<string, TemaCatalogoItem>
  );

// ============================================================================
// REGISTRO DINÁMICO SINCRONIZADO EN VIVO CON "LEGISLACIÓN Y TEMARIO" (CON CACHÉ O(1))
// ============================================================================

let registroLegislacionPersonalizada: NormaLegislacionItem[] = [];
let registroTemasPersonalizados: TemaTemarioOficialItem[] = [];

// Cachés en memoria del catálogo activo (invalidadas automáticamente al sincronizar cambios)
let cacheNormasActivas: NormaLegislacionItem[] | null = null;
let cacheTemasActivos: TemaCatalogoItem[] | null = null;
let cacheMapaTemasActivo: Record<string, TemaCatalogoItem> | null = null;
let cacheCatalogoLeyesActivo: LeyCatalogoDef[] | null = null;
let cacheMapaLeyesActivo: Record<string, LeyCatalogoDef> | null = null;

function invalidarCacheCatalogoActivo(): void {
  cacheNormasActivas = null;
  cacheTemasActivos = null;
  cacheMapaTemasActivo = null;
  cacheCatalogoLeyesActivo = null;
  cacheMapaLeyesActivo = null;
}

export function sincronizarCatalogoDesdeLegislacionYTemario(
  legislacionPersonalizada: NormaLegislacionItem[] = [],
  temasPersonalizados: TemaTemarioOficialItem[] = []
): void {
  const nuevaLegis = Array.isArray(legislacionPersonalizada) ? legislacionPersonalizada : [];
  const nuevosTemas = Array.isArray(temasPersonalizados) ? temasPersonalizados : [];
  if (
    nuevaLegis === registroLegislacionPersonalizada &&
    nuevosTemas === registroTemasPersonalizados &&
    cacheCatalogoLeyesActivo !== null
  ) {
    return;
  }
  registroLegislacionPersonalizada = nuevaLegis;
  registroTemasPersonalizados = nuevosTemas;
  invalidarCacheCatalogoActivo();
}

function construirTemasCatalogo(customLista: TemaTemarioOficialItem[]): TemaCatalogoItem[] {
  const mapa = new Map<string, TemaTemarioOficialItem>();
  for (const t of TEMARIOS_OFICIALES_C1) {
    mapa.set(t.id, t);
  }
  for (const tc of customLista) {
    if (tc && tc.id) {
      mapa.set(tc.id, tc);
    }
  }
  return Array.from(mapa.values()).map((tema) => {
    const ambito: 'AGE' | 'CAM' = tema.oposicion === 'CAM' ? 'CAM' : 'AGE';
    return {
      id: tema.id,
      ambito,
      bloque: mapearBloqueTemarioAId(ambito, tema.bloqueId, tema.bloqueCatalogo),
      numero: tema.numeroTema,
      titulo: tema.titulo,
      palabrasClaveMatch: tema.palabrasClaveMatch || [],
      leyesIds: tema.leyesIds || [],
      esPersonalizado: tema.esPersonalizado,
    };
  });
}

/**
 * Devuelve todos los temas activos fusionando `TEMARIOS_OFICIALES_C1` con los temas
 * editados o añadidos por el usuario en "Legislación y Temario".
 */
export function obtenerTemasCatalogoActivo(
  temasPersonalizados?: TemaTemarioOficialItem[]
): TemaCatalogoItem[] {
  const usaRegistroGlobal =
    temasPersonalizados === undefined || temasPersonalizados === registroTemasPersonalizados;
  if (usaRegistroGlobal) {
    if (!cacheTemasActivos) {
      cacheTemasActivos = construirTemasCatalogo(registroTemasPersonalizados);
    }
    return cacheTemasActivos;
  }
  return construirTemasCatalogo(Array.isArray(temasPersonalizados) ? temasPersonalizados : []);
}

export function obtenerMapaTemasActivo(
  temasPersonalizados?: TemaTemarioOficialItem[]
): Record<string, TemaCatalogoItem> {
  const usaRegistroGlobal =
    temasPersonalizados === undefined || temasPersonalizados === registroTemasPersonalizados;
  if (usaRegistroGlobal && cacheMapaTemasActivo) {
    return cacheMapaTemasActivo;
  }
  const mapa = obtenerTemasCatalogoActivo(temasPersonalizados).reduce(
    (acc, t) => {
      acc[t.id] = t;
      return acc;
    },
    {} as Record<string, TemaCatalogoItem>
  );
  if (usaRegistroGlobal) {
    cacheMapaTemasActivo = mapa;
  }
  return mapa;
}

/**
 * Devuelve todas las normas activas de "Legislación y Temario" (oficiales + editadas + personalizadas).
 */
export function obtenerNormasLegislacionActivas(
  legislacionPersonalizada?: NormaLegislacionItem[]
): NormaLegislacionItem[] {
  const usaRegistroGlobal =
    legislacionPersonalizada === undefined ||
    legislacionPersonalizada === registroLegislacionPersonalizada;
  if (usaRegistroGlobal && cacheNormasActivas) {
    return cacheNormasActivas;
  }
  const customLista = Array.isArray(legislacionPersonalizada)
    ? legislacionPersonalizada
    : registroLegislacionPersonalizada;
  const mapa = new Map<string, NormaLegislacionItem>();
  for (const n of LEGISLACION_OFICIAL_C1_CATALOGO) {
    mapa.set(n.id, n);
  }
  for (const nc of customLista) {
    if (nc && nc.id) {
      mapa.set(nc.id, { ...nc, esPersonalizada: true });
    }
  }
  const resultado = Array.from(mapa.values());
  if (usaRegistroGlobal) {
    cacheNormasActivas = resultado;
  }
  return resultado;
}

/**
 * Construye el catálogo de leyes/materias completo en tiempo real integrando:
 * 1) Catálogo maestro base (40 entradas C1 + Informática B6)
 * 2) Todas las normas oficiales de `LEGISLACION_OFICIAL_C1_CATALOGO`
 * 3) Todas las ediciones y nuevas normas añadidas en `legislacionPersonalizada`
 * 4) Relación automática con `temasSugeridos` procedentes del Temario activo
 *
 * El resultado se cachea en memoria (O(1)) hasta que cambie Legislación o Temario.
 */
export function obtenerCatalogoLeyesActivo(
  legislacionPersonalizada?: NormaLegislacionItem[],
  temasPersonalizados?: TemaTemarioOficialItem[]
): LeyCatalogoDef[] {
  const usaRegistroGlobal =
    (legislacionPersonalizada === undefined ||
      legislacionPersonalizada === registroLegislacionPersonalizada) &&
    (temasPersonalizados === undefined || temasPersonalizados === registroTemasPersonalizados);

  if (usaRegistroGlobal && cacheCatalogoLeyesActivo) {
    return cacheCatalogoLeyesActivo;
  }

  const normasActivas = obtenerNormasLegislacionActivas(legislacionPersonalizada);
  const temasActivos = obtenerTemasCatalogoActivo(temasPersonalizados);

  // Mapa inverso: normaId -> temaIds que la referencian en Temario
  const temasPorNormaId = new Map<string, string[]>();
  for (const tema of temasActivos) {
    for (const leyId of tema.leyesIds || []) {
      const lista = temasPorNormaId.get(leyId) || [];
      if (!lista.includes(tema.id)) lista.push(tema.id);
      temasPorNormaId.set(leyId, lista);
    }
  }

  const mapaResultado = new Map<string, LeyCatalogoDef>();

  // 1. Sembrar catálogo base (sin OTRAS todavía para dejar OTRAS al final)
  for (const base of CATALOGO_LEYES_MAESTRO) {
    if (base.codigo === 'OTRAS') continue;
    mapaResultado.set(base.codigo, {
      ...base,
      aliases: [...base.aliases],
      patronesRegex: [...base.patronesRegex],
      temasSugeridos: [...base.temasSugeridos],
    });
  }

  // 2. Fusionar / actualizar con todas las normas de Legislación y Temario
  for (const norma of normasActivas) {
    const codigo = resolverCodigoCatalogoDeNorma(norma);
    const bloqueNorma = mapearBloqueLegislacionACatalogo(
      norma.bloqueTematico,
      norma.ambito,
      norma.bloqueCatalogo
    );
    const temasRelacionadosNorma = temasPorNormaId.get(norma.id) || [];

    const aliasesNorma = Array.from(
      new Set(
        [
          normalizarSimple(codigo),
          normalizarSimple(norma.sigla),
          normalizarSimple(norma.titulo),
          ...(norma.codigoBOE ? [normalizarSimple(norma.codigoBOE)] : []),
          ...(norma.palabrasClaveMatch || []).map(normalizarSimple),
        ].filter((a) => a.length >= 2)
      )
    );

    const existente = mapaResultado.get(codigo);
    const esEditadaUsuario = Boolean(norma.esPersonalizada);

    const patronesNorma: RegExp[] = [];
    if (!existente || esEditadaUsuario) {
      const tokensRegex = [
        norma.sigla,
        norma.codigoBOE,
        ...(norma.palabrasClaveMatch || []),
      ].filter((t): t is string => Boolean(t && t.trim().length >= 3));

      for (const tok of tokensRegex) {
        try {
          patronesNorma.push(new RegExp(`\\b${escaparRegex(tok.trim())}\\b`, 'i'));
        } catch {
          // Ignorar patrones inválidos
        }
      }
    }

    if (existente) {
      mapaResultado.set(codigo, {
        ...existente,
        normaLegislacionId: norma.id,
        esPersonalizada: existente.esPersonalizada || esEditadaUsuario,
        // Si el usuario editó esta norma en Legislación y Temario, sus datos prevalecen
        nombre: esEditadaUsuario ? norma.titulo : existente.nombre,
        nombreCorto: esEditadaUsuario ? norma.sigla : existente.nombreCorto,
        etiquetaBOE: esEditadaUsuario ? `${norma.sigla} · ${norma.titulo}` : existente.etiquetaBOE,
        bloquePorDefecto: esEditadaUsuario || norma.bloqueCatalogo ? bloqueNorma : existente.bloquePorDefecto,
        codigoBOE: norma.codigoBOE || existente.codigoBOE,
        urlBOE: norma.urlBOE || existente.urlBOE,
        aliases: Array.from(new Set([...existente.aliases, ...aliasesNorma])),
        patronesRegex:
          patronesNorma.length > 0
            ? [...existente.patronesRegex, ...patronesNorma]
            : existente.patronesRegex,
        temasSugeridos: Array.from(
          new Set([...existente.temasSugeridos, ...temasRelacionadosNorma])
        ),
      });
    } else {
      mapaResultado.set(codigo, {
        codigo,
        nombre: norma.titulo,
        nombreCorto: norma.sigla,
        etiquetaBOE: `${norma.sigla} · ${norma.titulo}`,
        bloquePorDefecto: bloqueNorma,
        esCAM: bloqueNorma === 'CAM' || norma.ambito === 'CAM',
        esInformatica: bloqueNorma === 'B6',
        esPersonalizada: Boolean(norma.esPersonalizada),
        normaLegislacionId: norma.id,
        codigoBOE: norma.codigoBOE,
        urlBOE: norma.urlBOE,
        aliases: aliasesNorma,
        patronesRegex: patronesNorma,
        temasSugeridos: temasRelacionadosNorma,
      });
    }
  }

  // 3. Añadir OTRAS siempre al final
  const otrasDef = LEYES_CATALOGO_POR_CODIGO['OTRAS'];
  if (otrasDef) {
    mapaResultado.set('OTRAS', otrasDef);
  }

  const resultado = Array.from(mapaResultado.values());
  if (usaRegistroGlobal) {
    cacheCatalogoLeyesActivo = resultado;
  }
  return resultado;
}

export function obtenerMapaLeyesActivo(
  legislacionPersonalizada?: NormaLegislacionItem[],
  temasPersonalizados?: TemaTemarioOficialItem[]
): Record<string, LeyCatalogoDef> {
  const usaRegistroGlobal =
    (legislacionPersonalizada === undefined ||
      legislacionPersonalizada === registroLegislacionPersonalizada) &&
    (temasPersonalizados === undefined || temasPersonalizados === registroTemasPersonalizados);

  if (usaRegistroGlobal && cacheMapaLeyesActivo) {
    return cacheMapaLeyesActivo;
  }

  const mapa = obtenerCatalogoLeyesActivo(legislacionPersonalizada, temasPersonalizados).reduce(
    (acc, item) => {
      acc[item.codigo] = item;
      return acc;
    },
    {} as Record<string, LeyCatalogoDef>
  );

  if (usaRegistroGlobal) {
    cacheMapaLeyesActivo = mapa;
  }
  return mapa;
}

/**
 * Devuelve las leyes del catálogo activo pertenecientes a un bloque concreto.
 */
export function obtenerLeyesDeBloque(
  bloque: BloqueCatalogoId,
  legislacionPersonalizada?: NormaLegislacionItem[],
  temasPersonalizados?: TemaTemarioOficialItem[]
): LeyCatalogoDef[] {
  return obtenerCatalogoLeyesActivo(legislacionPersonalizada, temasPersonalizados).filter(
    (l) => l.bloquePorDefecto === bloque && l.codigo !== 'OTRAS'
  );
}

/**
 * Devuelve los temas activos (`temaId`) asociados a un bloque concreto.
 */
export function obtenerTemasDeBloque(
  bloque: BloqueCatalogoId,
  temasPersonalizados?: TemaTemarioOficialItem[]
): TemaCatalogoItem[] {
  return obtenerTemasCatalogoActivo(temasPersonalizados).filter((t) => t.bloque === bloque);
}

/**
 * Normaliza un posible `temaId` (incluyendo alias cortos como `cam_t1` -> `cam_b1_t1`
 * y cualquier tema añadido en Legislación y Temario).
 */
export function normalizarTemaIdCatalogo(
  raw?: string | null,
  temasPersonalizados?: TemaTemarioOficialItem[]
): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const limpio = raw.trim();
  if (!limpio) return null;

  const mapaActivo = obtenerMapaTemasActivo(temasPersonalizados);
  if (mapaActivo[limpio]) return limpio;

  const lower = limpio.toLowerCase();
  if (mapaActivo[lower]) return lower;

  const temasActivos = obtenerTemasCatalogoActivo(temasPersonalizados);
  const matchCamCorto = lower.match(/^cam_t(\d{1,2})$/);
  if (matchCamCorto) {
    const num = parseInt(matchCamCorto[1], 10);
    const encontrado = temasActivos.find((t) => t.ambito === 'CAM' && t.numero === num);
    if (encontrado) return encontrado.id;
  }

  const matchAgeCorto = lower.match(/^age_b(\d)_t(\d{1,2})$/);
  if (matchAgeCorto) {
    const clave = `age_b${matchAgeCorto[1]}_t${matchAgeCorto[2]}`;
    if (mapaActivo[clave]) return clave;
  }

  return null;
}
