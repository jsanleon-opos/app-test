import React from 'react';

export interface LeyBOEInfo {
  clave: string;
  nombre: string;
  sigla: string;
  idBOE: string;
  urlBOE: string;
  /** Patrones para detectar la norma en campos `norma` o títulos (sin flag /g para evitar estado mutable) */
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

export const CATALOGO_LEYES_BOE: LeyBOEInfo[] = [
  {
    clave: 'lpac_39_2015',
    nombre: 'Ley 39/2015, de 1 de octubre, del Procedimiento Administrativo Común',
    sigla: 'Ley 39/2015',
    idBOE: 'BOE-A-2015-10565',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2015-10565',
    patrones: [
      /\bLey\s+39\/2015(?:\s*,\s*de\s+1\s+de\s+octubre)?\b/i,
      /\bLPACAP\b/i,
      /\bLPAC\b/i,
      /(?<![0-9/])39\/2015\b/,
    ],
    patronesTexto: [
      /\bLey\s+39\/2015(?:\s*,\s*de\s+1\s+de\s+octubre)?\b/i,
      /\bLPACAP\b/i,
      /\bLPAC\b/i,
    ],
  },
  {
    clave: 'lrjsp_40_2015',
    nombre: 'Ley 40/2015, de 1 de octubre, de Régimen Jurídico del Sector Público',
    sigla: 'Ley 40/2015',
    idBOE: 'BOE-A-2015-10566',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2015-10566',
    patrones: [
      /\bLey\s+40\/2015(?:\s*,\s*de\s+1\s+de\s+octubre)?\b/i,
      /\bLRJSP\b/i,
      /(?<![0-9/])40\/2015\b/,
    ],
    patronesTexto: [
      /\bLey\s+40\/2015(?:\s*,\s*de\s+1\s+de\s+octubre)?\b/i,
      /\bLRJSP\b/i,
    ],
  },
  {
    clave: 'rd_203_2021',
    nombre: 'Real Decreto 203/2021, de 30 de marzo, Reglamento de actuación y funcionamiento del sector público por medios electrónicos',
    sigla: 'RD 203/2021',
    idBOE: 'BOE-A-2021-5032',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2021-5032',
    patrones: [
      /\b(?:Real\s+Decreto|R\.?D\.?)\s+203\/2021\b/i,
      /(?<![0-9/])203\/2021\b/,
    ],
    patronesTexto: [
      /\b(?:Real\s+Decreto|R\.?D\.?)\s+203\/2021\b/i,
    ],
  },
  {
    clave: 'trebep_5_2015',
    nombre: 'Real Decreto Legislativo 5/2015, del Estatuto Básico del Empleado Público',
    sigla: 'TREBEP',
    idBOE: 'BOE-A-2015-11719',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2015-11719',
    patrones: [
      /\bTREBEP\b/i,
      /\bEBEP\b/i,
      /\b(?:Real\s+Decreto\s+Legislativo|R\.?D\.?\.?L\.?|RDLeg\.?)\s+5\/2015\b/i,
      /\bEstatuto\s+B[áa]sico\s+del\s+Empleado\s+P[úu]blico\b/i,
      /(?<![0-9/])5\/2015\b/,
    ],
    patronesTexto: [
      /\bReal\s+Decreto\s+Legislativo\s+5\/2015\b/i,
      /\b(?:R\.?D\.?L\.?|RDLeg\.?)\s+5\/2015\b/i,
      /\bEstatuto\s+B[áa]sico\s+del\s+Empleado\s+P[úu]blico\b/i,
      /\bTREBEP\b/i,
      /\bEBEP\b/i,
    ],
  },
  {
    clave: 'rd_364_1995',
    nombre: 'Real Decreto 364/1995, de 10 de marzo (Ingreso y Provisión AGE)',
    sigla: 'RD 364/1995',
    idBOE: 'BOE-A-1995-8729',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1995-8729',
    patrones: [
      /\b(?:Real\s+Decreto|R\.?D\.?)\s+364\/1995\b/i,
      /(?<![0-9/])364\/1995\b/,
    ],
    patronesTexto: [
      /\b(?:Real\s+Decreto|R\.?D\.?)\s+364\/1995\b/i,
    ],
  },
  {
    clave: 'rd_365_1995',
    nombre: 'Real Decreto 365/1995, de 10 de marzo (Situaciones Administrativas AGE)',
    sigla: 'RD 365/1995',
    idBOE: 'BOE-A-1995-7451',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1995-7451',
    patrones: [
      /\b(?:Real\s+Decreto|R\.?D\.?)\s+365\/1995\b/i,
      /(?<![0-9/])365\/1995\b/,
    ],
    patronesTexto: [
      /\b(?:Real\s+Decreto|R\.?D\.?)\s+365\/1995\b/i,
    ],
  },
  {
    clave: 'rd_33_1986',
    nombre: 'Real Decreto 33/1986, de 10 de enero, Reglamento de Régimen Disciplinario de los Funcionarios de la AGE',
    sigla: 'RD 33/1986',
    idBOE: 'BOE-A-1986-1216',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1986-1216',
    patrones: [
      /\b(?:Real\s+Decreto|R\.?D\.?)\s+33\/1986\b/i,
      /(?<![0-9/])33\/1986\b/,
    ],
    patronesTexto: [
      /\b(?:Real\s+Decreto|R\.?D\.?)\s+33\/1986\b/i,
    ],
  },
  {
    clave: 'ley_53_1984',
    nombre: 'Ley 53/1984, de 26 de diciembre, de Incompatibilidades del Personal al Servicio de las Administraciones Públicas',
    sigla: 'Ley 53/1984',
    idBOE: 'BOE-A-1985-151',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1985-151',
    patrones: [
      /\bLey\s+53\/1984\b/i,
      /(?<![0-9/])53\/1984\b/,
    ],
    patronesTexto: [
      /\bLey\s+53\/1984\b/i,
    ],
  },
  {
    clave: 'ley_30_1984',
    nombre: 'Ley 30/1984, de 2 de agosto, de Medidas para la Reforma de la Función Pública',
    sigla: 'Ley 30/1984',
    idBOE: 'BOE-A-1984-17387',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1984-17387',
    patrones: [
      /\bLey\s+30\/1984\b/i,
      /(?<![0-9/])30\/1984\b/,
    ],
    patronesTexto: [
      /\bLey\s+30\/1984\b/i,
    ],
  },
  {
    clave: 'lopdgdd_3_2018',
    nombre: 'Ley Orgánica 3/2018, de 5 de diciembre, de Protección de Datos (LOPDGDD)',
    sigla: 'LO 3/2018 LOPDGDD',
    idBOE: 'BOE-A-2018-16673',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673',
    patrones: [
      /\b(?:Ley\s+Org[áa]nica|L\.?O\.?|Ley)\s+3\/2018\b/i,
      /\bLOPDGDD\b/i,
      /(?<![0-9/])3\/2018\b/,
    ],
    patronesTexto: [
      /\b(?:Ley\s+Org[áa]nica|L\.?O\.?|Ley)\s+3\/2018\b/i,
      /\bLOPDGDD\b/i,
    ],
  },
  {
    clave: 'lcsp_9_2017',
    nombre: 'Ley 9/2017, de 8 de noviembre, de Contratos del Sector Público (LCSP)',
    sigla: 'Ley 9/2017 LCSP',
    idBOE: 'BOE-A-2017-12902',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2017-12902',
    patrones: [
      /\bLey\s+9\/2017\b/i,
      /\bLCSP\b/i,
      /(?<![0-9/])9\/2017\b/,
    ],
    patronesTexto: [
      /\bLey\s+9\/2017\b/i,
      /\bLCSP\b/i,
    ],
  },
  {
    clave: 'lgp_47_2003',
    nombre: 'Ley 47/2003, de 26 de noviembre, General Presupuestaria',
    sigla: 'Ley 47/2003 LGP',
    idBOE: 'BOE-A-2003-21618',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2003-21618',
    patrones: [
      /\bLey\s+47\/2003\b/i,
      /\bLGP\b/,
      /\bLey\s+General\s+Presupuestaria\b/i,
      /(?<![0-9/])47\/2003\b/,
    ],
    patronesTexto: [
      /\bLey\s+47\/2003\b/i,
      /\bLey\s+General\s+Presupuestaria\b/i,
      /\bLGP\b/,
    ],
  },
  {
    clave: 'loepsf_2_2012',
    nombre: 'Ley Orgánica 2/2012, de 27 de abril, de Estabilidad Presupuestaria y Sostenibilidad Financiera',
    sigla: 'LO 2/2012 LOEPSF',
    idBOE: 'BOE-A-2012-5730',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2012-5730',
    patrones: [
      /\b(?:Ley\s+Org[áa]nica|L\.?O\.?|Ley)\s+2\/2012\b/i,
      /\bLOEPSF\b/i,
      /\bEstabilidad\s+Presupuestaria(?:\s+y\s+Sostenibilidad\s+Financiera)?\b/i,
      /(?<![0-9/])2\/2012\b/,
    ],
    patronesTexto: [
      /\b(?:Ley\s+Org[áa]nica|L\.?O\.?|Ley)\s+2\/2012\b/i,
      /\bLOEPSF\b/i,
    ],
  },
  {
    clave: 'lgs_38_2003',
    nombre: 'Ley 38/2003, de 17 de noviembre, General de Subvenciones',
    sigla: 'Ley 38/2003 LGS',
    idBOE: 'BOE-A-2003-20977',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2003-20977',
    patrones: [
      /\bLey\s+38\/2003\b/i,
      /\bLey\s+General\s+de\s+Subvenciones\b/i,
      /(?<![0-9/])38\/2003\b/,
    ],
    patronesTexto: [
      /\bLey\s+38\/2003\b/i,
      /\bLey\s+General\s+de\s+Subvenciones\b/i,
    ],
  },
  {
    clave: 'ley_gobierno_50_1997',
    nombre: 'Ley 50/1997, de 27 de noviembre, del Gobierno',
    sigla: 'Ley 50/1997',
    idBOE: 'BOE-A-1997-25336',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1997-25336',
    patrones: [
      /\bLey\s+50\/1997\b/i,
      /\bLey\s+del\s+Gobierno\b/i,
      /(?<![0-9/])50\/1997\b/,
    ],
    patronesTexto: [
      /\bLey\s+50\/1997\b/i,
      /\bLey\s+del\s+Gobierno\b/i,
    ],
  },
  {
    clave: 'transparencia_19_2013',
    nombre: 'Ley 19/2013, de 9 de diciembre, de transparencia y buen gobierno',
    sigla: 'Ley 19/2013',
    idBOE: 'BOE-A-2013-12887',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2013-12887',
    patrones: [
      /\bLey\s+19\/2013\b/i,
      /(?<![0-9/])19\/2013\b/,
    ],
    patronesTexto: [
      /\bLey\s+19\/2013\b/i,
    ],
  },
  {
    clave: 'ljca_29_1998',
    nombre: 'Ley 29/1998, de 13 de julio, reguladora de la Jurisdicción Contencioso-administrativa',
    sigla: 'Ley 29/1998 LJCA',
    idBOE: 'BOE-A-1998-16801',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1998-16801',
    patrones: [
      /\bLey\s+29\/1998\b/i,
      /\bLJCA\b/i,
      /(?<![0-9/])29\/1998\b/,
    ],
    patronesTexto: [
      /\bLey\s+29\/1998\b/i,
      /\bLJCA\b/i,
    ],
  },
  {
    clave: 'lopj_6_1985',
    nombre: 'Ley Orgánica 6/1985, de 1 de julio, del Poder Judicial (LOPJ)',
    sigla: 'LO 6/1985 LOPJ',
    idBOE: 'BOE-A-1985-12666',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1985-12666',
    patrones: [
      /\b(?:Ley\s+Org[áa]nica|L\.?O\.?)\s+6\/1985\b/i,
      /\bLOPJ\b/i,
      /(?<![0-9/])6\/1985\b/,
    ],
    patronesTexto: [
      /\b(?:Ley\s+Org[áa]nica|L\.?O\.?)\s+6\/1985\b/i,
      /\bLOPJ\b/i,
    ],
  },
  {
    clave: 'lotc_2_1979',
    nombre: 'Ley Orgánica 2/1979, de 3 de octubre, del Tribunal Constitucional',
    sigla: 'LO 2/1979 LOTC',
    idBOE: 'BOE-A-1979-23709',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1979-23709',
    patrones: [
      /\b(?:Ley\s+Org[áa]nica|L\.?O\.?)\s+2\/1979\b/i,
      /\bLOTC\b/i,
      /(?<![0-9/])2\/1979\b/,
    ],
    patronesTexto: [
      /\b(?:Ley\s+Org[áa]nica|L\.?O\.?)\s+2\/1979\b/i,
      /\bLOTC\b/i,
    ],
  },
  {
    clave: 'defensor_pueblo_3_1981',
    nombre: 'Ley Orgánica 3/1981, de 6 de abril, del Defensor del Pueblo',
    sigla: 'LO 3/1981',
    idBOE: 'BOE-A-1981-10325',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1981-10325',
    patrones: [
      /\b(?:Ley\s+Org[áa]nica|L\.?O\.?)\s+3\/1981\b/i,
      /(?<![0-9/])3\/1981\b/,
    ],
    patronesTexto: [
      /\b(?:Ley\s+Org[áa]nica|L\.?O\.?)\s+3\/1981\b/i,
    ],
  },
  {
    clave: 'tribunal_cuentas_2_1982',
    nombre: 'Ley Orgánica 2/1982, de 12 de mayo, del Tribunal de Cuentas',
    sigla: 'LO 2/1982',
    idBOE: 'BOE-A-1982-11584',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1982-11584',
    patrones: [
      /\b(?:Ley\s+Org[áa]nica|L\.?O\.?)\s+2\/1982\b/i,
      /(?<![0-9/])2\/1982\b/,
    ],
    patronesTexto: [
      /\b(?:Ley\s+Org[áa]nica|L\.?O\.?)\s+2\/1982\b/i,
    ],
  },
  {
    clave: 'igualdad_3_2007',
    nombre: 'Ley Orgánica 3/2007, de 22 de marzo, para la igualdad efectiva de mujeres y hombres',
    sigla: 'LO 3/2007 Igualdad',
    idBOE: 'BOE-A-2007-6115',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2007-6115',
    patrones: [
      /\b(?:Ley\s+Org[áa]nica|L\.?O\.?|Ley)\s+3\/2007\b/i,
      /\bLOIEMH\b/i,
      /(?<![0-9/])3\/2007\b/,
    ],
    patronesTexto: [
      /\b(?:Ley\s+Org[áa]nica|L\.?O\.?|Ley)\s+3\/2007\b/i,
      /\bLOIEMH\b/i,
    ],
  },
  {
    clave: 'violencia_genero_1_2004',
    nombre: 'Ley Orgánica 1/2004, de 28 de diciembre, de Medidas de Protección Integral contra la Violencia de Género',
    sigla: 'LO 1/2004',
    idBOE: 'BOE-A-2004-21760',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2004-21760',
    patrones: [
      /\b(?:Ley\s+Org[áa]nica|L\.?O\.?|Ley)\s+1\/2004\b/i,
      /(?<![0-9/])1\/2004\b/,
    ],
    patronesTexto: [
      /\b(?:Ley\s+Org[áa]nica|L\.?O\.?|Ley)\s+1\/2004\b/i,
    ],
  },
  {
    clave: 'ley_4_2023_lgtbi',
    nombre: 'Ley 4/2023, de 28 de febrero, para la igualdad real y efectiva de las personas trans y para la garantía de los derechos de las personas LGTBI',
    sigla: 'Ley 4/2023',
    idBOE: 'BOE-A-2023-5366',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2023-5366',
    patrones: [
      /\bLey\s+4\/2023\b/i,
      /(?<![0-9/])4\/2023\b/,
    ],
    patronesTexto: [
      /\bLey\s+4\/2023\b/i,
    ],
  },
  {
    clave: 'prl_31_1995',
    nombre: 'Ley 31/1995, de 8 de noviembre, de Prevención de Riesgos Laborales',
    sigla: 'Ley 31/1995 PRL',
    idBOE: 'BOE-A-1995-24292',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1995-24292',
    patrones: [
      /\bLey\s+31\/1995\b/i,
      /\bLPRL\b/i,
      /(?<![0-9/])31\/1995\b/,
    ],
    patronesTexto: [
      /\bLey\s+31\/1995\b/i,
      /\bLPRL\b/i,
    ],
  },
  {
    clave: 'lrbrl_7_1985',
    nombre: 'Ley 7/1985, de 2 de abril, Reguladora de las Bases del Régimen Local',
    sigla: 'Ley 7/1985 LRBRL',
    idBOE: 'BOE-A-1985-5392',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1985-5392',
    patrones: [
      /\bLey\s+7\/1985\b/i,
      /\bLRBRL\b/i,
      /(?<![0-9/])7\/1985\b/,
    ],
    patronesTexto: [
      /\bLey\s+7\/1985\b/i,
      /\bLRBRL\b/i,
    ],
  },
  {
    clave: 'rd_208_1996',
    nombre: 'Real Decreto 208/1996, de 9 de febrero, por el que se regulan los servicios de información administrativa y atención al ciudadano',
    sigla: 'RD 208/1996',
    idBOE: 'BOE-A-1996-4997',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1996-4997',
    patrones: [
      /\b(?:Real\s+Decreto|R\.?D\.?)\s+208\/1996\b/i,
      /(?<![0-9/])208\/1996\b/,
    ],
    patronesTexto: [
      /\b(?:Real\s+Decreto|R\.?D\.?)\s+208\/1996\b/i,
    ],
  },
  {
    clave: 'rd_1708_2011_archivos',
    nombre: 'Real Decreto 1708/2011, de 18 de noviembre, por el que se establece el Sistema Español de Archivos',
    sigla: 'RD 1708/2011 Archivos',
    idBOE: 'BOE-A-2011-18541',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2011-18541',
    patrones: [
      /\b(?:Real\s+Decreto|R\.?D\.?)\s+1708\/2011\b/i,
      /\bSistema\s+Espa[ñn]ol\s+de\s+Archivos\b/i,
      /(?<![0-9/])1708\/2011\b/,
    ],
    patronesTexto: [
      /\b(?:Real\s+Decreto|R\.?D\.?)\s+1708\/2011\b/i,
      /\bSistema\s+Espa[ñn]ol\s+de\s+Archivos\b/i,
    ],
  },
  {
    clave: 'rd_366_2007_accesibilidad',
    nombre: 'Real Decreto 366/2007, de 16 de marzo, de condiciones de accesibilidad y no discriminación de las personas con discapacidad en sus relaciones con la AGE',
    sigla: 'RD 366/2007 Accesibilidad',
    idBOE: 'BOE-A-2007-6567',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2007-6567',
    patrones: [
      /\b(?:Real\s+Decreto|R\.?D\.?)\s+366\/2007\b/i,
      /(?<![0-9/])366\/2007\b/,
    ],
    patronesTexto: [
      /\b(?:Real\s+Decreto|R\.?D\.?)\s+366\/2007\b/i,
    ],
  },
  {
    clave: 'rd_951_2005_calidad',
    nombre: 'Real Decreto 951/2005, de 29 de julio, por el que se establece el marco general para la mejora de la calidad en la Administración General del Estado',
    sigla: 'RD 951/2005 Calidad AGE',
    idBOE: 'BOE-A-2005-14836',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2005-14836',
    patrones: [
      /\b(?:Real\s+Decreto|R\.?D\.?)\s+951\/2005\b/i,
      /(?<![0-9/])951\/2005\b/,
    ],
    patronesTexto: [
      /\b(?:Real\s+Decreto|R\.?D\.?)\s+951\/2005\b/i,
    ],
  },
  {
    clave: 'iv_convenio_colectivo_age',
    nombre: 'IV Convenio colectivo único para el personal laboral de la Administración General del Estado',
    sigla: 'IV Convenio Colectivo Personal Laboral AGE',
    idBOE: 'BOE-A-2019-7414',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2019-7414',
    patrones: [
      /\bIV\s+Convenio\s+(?:Colectivo\s+)?[ÚU]nico(?:\s+para\s+el\s+personal\s+laboral\s+de\s+la\s+AGE)?\b/i,
      /\bIV\s+Convenio\s+Colectivo\s+(?:de\s+)?Personal\s+Laboral(?:\s+AGE)?\b/i,
      /\bConvenio\s+[ÚU]nico\s+(?:para\s+el\s+)?[Pp]ersonal\s+[Ll]aboral\b/i,
    ],
    patronesTexto: [
      /\bIV\s+Convenio\s+(?:Colectivo\s+)?[ÚU]nico(?:\s+para\s+el\s+personal\s+laboral\s+de\s+la\s+AGE)?\b/i,
      /\bIV\s+Convenio\s+Colectivo\s+(?:de\s+)?Personal\s+Laboral(?:\s+AGE)?\b/i,
      /\bConvenio\s+[ÚU]nico\s+(?:para\s+el\s+)?[Pp]ersonal\s+[Ll]aboral\b/i,
    ],
  },
  {
    clave: 'et_2_2015',
    nombre: 'Real Decreto Legislativo 2/2015, de 23 de octubre, del Estatuto de los Trabajadores',
    sigla: 'Estatuto de los Trabajadores',
    idBOE: 'BOE-A-2015-11430',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430',
    patrones: [
      /\b(?:Real\s+Decreto\s+Legislativo|R\.?D\.?L\.?|RDLeg\.?)\s+2\/2015\b/i,
      /\bEstatuto\s+de\s+los\s+Trabajadores\b/i,
    ],
    patronesTexto: [
      /\b(?:Real\s+Decreto\s+Legislativo|R\.?D\.?L\.?|RDLeg\.?)\s+2\/2015\b/i,
      /\bEstatuto\s+de\s+los\s+Trabajadores\b/i,
    ],
  },
  {
    clave: 'lgss_8_2015',
    nombre: 'Real Decreto Legislativo 8/2015, de 30 de octubre, Ley General de la Seguridad Social',
    sigla: 'RDL 8/2015 LGSS',
    idBOE: 'BOE-A-2015-11724',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-2015-11724',
    patrones: [
      /\b(?:Real\s+Decreto\s+Legislativo|R\.?D\.?L\.?|RDLeg\.?)\s+8\/2015\b/i,
      /\bLey\s+General\s+de\s+la\s+Seguridad\s+Social\b/i,
      /\bLGSS\b/,
    ],
    patronesTexto: [
      /\b(?:Real\s+Decreto\s+Legislativo|R\.?D\.?L\.?|RDLeg\.?)\s+8\/2015\b/i,
      /\bLey\s+General\s+de\s+la\s+Seguridad\s+Social\b/i,
      /\bLGSS\b/,
    ],
  },
  {
    clave: 'estatuto_cam_3_1983',
    nombre: 'Ley Orgánica 3/1983, de Estatuto de Autonomía de la Comunidad de Madrid',
    sigla: 'Estatuto Autonomía CAM',
    idBOE: 'BOE-A-1983-6317',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1983-6317',
    patrones: [
      /\bEstatuto\s+de\s+Autonom[íi]a\s+(?:de\s+la\s+Comunidad\s+de\s+Madrid|CAM|de\s+Madrid)\b/i,
      /\b(?:Ley\s+Org[áa]nica|L\.?O\.?)\s+3\/1983\b/i,
    ],
    patronesTexto: [
      /\bEstatuto\s+de\s+Autonom[íi]a\s+(?:de\s+la\s+Comunidad\s+de\s+Madrid|CAM|de\s+Madrid)\b/i,
      /\b(?:Ley\s+Org[áa]nica|L\.?O\.?)\s+3\/1983\b/i,
    ],
  },
  {
    clave: 'gobierno_cam_1_1983',
    nombre: 'Ley 1/1983, de Gobierno y Administración de la Comunidad de Madrid',
    sigla: 'Ley 1/1983 CAM',
    idBOE: 'BOE-A-1983-34139',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1983-34139',
    patrones: [
      /\bLey\s+1\/1983\b/i,
    ],
    patronesTexto: [
      /\bLey\s+1\/1983\b/i,
    ],
  },
  {
    clave: 'funcion_publica_cam_1_1986',
    nombre: 'Ley 1/1986, de la Función Pública de la Comunidad de Madrid',
    sigla: 'Ley 1/1986 CAM',
    idBOE: 'BOE-A-1986-13612',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1986-13612',
    patrones: [
      /\bLey\s+1\/1986\b/i,
    ],
    patronesTexto: [
      /\bLey\s+1\/1986\b/i,
    ],
  },
  {
    clave: 'hacienda_cam_9_1990',
    nombre: 'Ley 9/1990, Reguladora de la Hacienda de la Comunidad de Madrid',
    sigla: 'Ley 9/1990 CAM',
    idBOE: 'BOE-A-1991-3837',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1991-3837',
    patrones: [
      /\bLey\s+9\/1990\b/i,
    ],
    patronesTexto: [
      /\bLey\s+9\/1990\b/i,
    ],
  },
  {
    clave: 'ce_1978',
    nombre: 'Constitución Española de 1978',
    sigla: 'CE',
    idBOE: 'BOE-A-1978-31229',
    urlBOE: 'https://www.boe.es/buscar/act.php?id=BOE-A-1978-31229',
    patrones: [
      /\bConstituci[óo]n\s+Espa[ñn]ola(?:\s+de\s+1978)?\b/i,
      /\bConstituci[óo]n\b(?!\s+(?:de\s+la\s+Rep[úu]blica|de\s+18|de\s+1931|europea))/i,
      /\bC\.?E\.?(?:\s+de\s+1978)?\b/,
    ],
    patronesTexto: [
      /\bConstituci[óo]n\s+Espa[ñn]ola(?:\s+de\s+1978)?\b/i,
      /\bConstituci[óo]n\b(?!\s+(?:de\s+la\s+Rep[úu]blica|de\s+18|de\s+1931|europea))/i,
      /\bC\.?E\.?(?:\s+de\s+1978)?\b/,
    ],
  },
];

const BOE_ACT_URL_REGEX = /^https:\/\/www\.boe\.es\/buscar\/act\.php\?id=BOE-[A-Z0-9-]+/i;

/**
 * Busca la información oficial del BOE de una ley a partir de un texto o nombre de norma.
 */
export function buscarLeyEnCatalogo(texto: string): LeyBOEInfo | null {
  if (!texto || !texto.trim()) return null;
  for (const ley of CATALOGO_LEYES_BOE) {
    for (const pat of ley.patrones) {
      pat.lastIndex = 0;
      if (pat.test(texto)) {
        return ley;
      }
    }
  }
  return null;
}

/**
 * Extrae el número de artículo base (ej. "Artículo 21.1" -> "21", "107.2" -> "107") para el ancla #a<num> del BOE consolidado.
 */
export function extraerNumeroArticuloBOE(articulo: string = '', permitirNumeroSuelto: boolean = true): string | null {
  const limpio = (articulo || '').trim();
  if (!limpio) return null;

  const conPrefijo = limpio.match(/\b(?:art[íi]culos?|arts?\.?)\s*(\d+)/i);
  if (conPrefijo && conPrefijo[1]) {
    return conPrefijo[1];
  }

  if (permitirNumeroSuelto) {
    // Ej.: "21", "21.1", "21.1.a)", "26 bis"
    const soloNumero = limpio.match(/^(\d+)(?:\.\d+)*(?:\s*(?:bis|ter|qu[áa]ter|quinquies|sexies|septies|octies))?(?:\s*\.?\s*[a-z]\))?$/i);
    if (soloNumero && soloNumero[1]) {
      return soloNumero[1];
    }
  }

  return null;
}

/**
 * Construye una URL consolidada del BOE apuntando al artículo concreto (#a<numero>) si se proporciona.
 */
export function construirUrlBOEConArticulo(urlBaseBOE: string, numeroArticulo?: string | null): string {
  const baseSinAncla = urlBaseBOE.split('#')[0];
  if (numeroArticulo && BOE_ACT_URL_REGEX.test(baseSinAncla)) {
    return `${baseSinAncla}#a${numeroArticulo}`;
  }
  return urlBaseBOE;
}

/**
 * Resuelve la URL consolidada del BOE para una norma y opcionalmente un artículo concreto (#a<num>).
 */
export function obtenerUrlBOEParaNorma(
  norma: string = '',
  articulo: string = '',
  fallbackUrl?: string
): string {
  const numArt =
    extraerNumeroArticuloBOE(articulo, true) ||
    extraerNumeroArticuloBOE(norma, false);

  const texto = `${norma} ${articulo}`.trim();
  const leyDetectada = buscarLeyEnCatalogo(texto);

  // 1. Priorizar ley identificada en el catálogo oficial consolidado
  if (leyDetectada) {
    if (numArt) {
      return construirUrlBOEConArticulo(leyDetectada.urlBOE, numArt);
    }
    // Si fallbackUrl corresponde a la misma ley y ya incluye ancla (#...), conservarla
    if (fallbackUrl && fallbackUrl.startsWith(leyDetectada.urlBOE) && fallbackUrl.includes('#')) {
      return fallbackUrl;
    }
    return leyDetectada.urlBOE;
  }

  // 2. Si fallbackUrl es una URL consolidada real del BOE (act.php?id=BOE-...), añadir ancla de artículo si falta
  if (fallbackUrl && BOE_ACT_URL_REGEX.test(fallbackUrl)) {
    if (numArt) {
      return construirUrlBOEConArticulo(fallbackUrl, numArt);
    }
    return fallbackUrl;
  }

  // 3. Si fallbackUrl es una URL concreta del BOE (no la portada genérica https://www.boe.es)
  if (
    fallbackUrl &&
    fallbackUrl.startsWith('https://www.boe.es/') &&
    fallbackUrl.replace(/\/+$/, '') !== 'https://www.boe.es'
  ) {
    return fallbackUrl;
  }

  if (!texto) return 'https://www.boe.es';

  // 4. Búsqueda directa oficial en el BOE
  return `https://www.boe.es/buscar/boe.php?campo%5B0%5D=DOC&dato%5B0%5D=${encodeURIComponent(norma || texto)}`;
}

interface LeyResueltaBase {
  urlBase: string;
  sigla: string;
  nombre: string;
}

function resolverLeyBaseDesdeContexto(contexto?: ContextoEnlaceBOE): LeyResueltaBase | null {
  if (!contexto) return null;

  // 1. Buscar en `norma`
  if (contexto.norma) {
    const ley = buscarLeyEnCatalogo(contexto.norma);
    if (ley) {
      return { urlBase: ley.urlBOE, sigla: ley.sigla, nombre: ley.nombre };
    }
  }

  // 2. Buscar en `urlBOE` si apunta a una norma consolidada (act.php?id=BOE-...)
  if (contexto.urlBOE && BOE_ACT_URL_REGEX.test(contexto.urlBOE)) {
    const base = contexto.urlBOE.split('#')[0];
    const leyPorUrl = CATALOGO_LEYES_BOE.find((l) => l.urlBOE === base);
    if (leyPorUrl) {
      return { urlBase: leyPorUrl.urlBOE, sigla: leyPorUrl.sigla, nombre: leyPorUrl.nombre };
    }
    return {
      urlBase: base,
      sigla: contexto.norma?.trim() || 'BOE consolidado',
      nombre: contexto.norma?.trim() || 'Legislación consolidada del BOE',
    };
  }

  // 3. Buscar en `textoRespaldo` (ej. enunciado de la pregunta)
  if (contexto.textoRespaldo) {
    const ley = buscarLeyEnCatalogo(contexto.textoRespaldo);
    if (ley) {
      return { urlBase: ley.urlBOE, sigla: ley.sigla, nombre: ley.nombre };
    }
  }

  return null;
}

interface MatchLey {
  tipo: 'ley';
  start: number;
  end: number;
  texto: string;
  ley: LeyResueltaBase;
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
      // Evitar cortar en abreviaturas comunes como "art.", "arts.", "núm.", "R.D.", "L.O.", "C.E."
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
 * Detecta artículos concretos y leyes conocidas en un texto y los convierte en enlaces directos
 * a la legislación consolidada del BOE (incluyendo el ancla #a<num> del artículo exacto).
 */
export function renderizarTextoConEnlacesBOE(
  texto: string,
  contexto?: ContextoEnlaceBOE
): React.ReactNode {
  if (!texto) return null;

  const leyContexto = resolverLeyBaseDesdeContexto(contexto);
  const matchesLeyes = encontrarCoincidenciasLeyesEnTexto(texto);
  const matchesArticulos = encontrarCoincidenciasArticulos(texto, matchesLeyes);

  const tokens: TokenEncontrado[] = [...matchesLeyes, ...matchesArticulos].sort(
    (a, b) => a.start - b.start
  );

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

  const resolverLeyParaArticulo = (tokenArt: MatchArticuloGrupo): LeyResueltaBase | null => {
    const { inicio, fin } = obtenerLimitesOracion(texto, tokenArt.start);

    // 1. Ley mencionada en la misma oración antes del artículo (ej. "La Ley 39/2015 establece en su art. 21...")
    const leyesAntesMismaOracion = matchesLeyes.filter(
      (l) => l.start >= inicio && l.end <= tokenArt.start
    );
    if (leyesAntesMismaOracion.length > 0) {
      return leyesAntesMismaOracion[leyesAntesMismaOracion.length - 1].ley;
    }

    // 2. Ley mencionada en la misma oración después del artículo
    const leyesDespuesMismaOracion = matchesLeyes.filter(
      (l) => l.start >= tokenArt.end && l.end <= fin
    );
    if (leyesDespuesMismaOracion.length > 0) {
      return leyesDespuesMismaOracion[0].ley;
    }

    // 3. Ley del contexto de la pregunta (norma / urlBOE / enunciado)
    if (leyContexto) {
      return leyContexto;
    }

    // 4. Ley mencionada anteriormente en el texto (o primera del texto)
    const leyesPrevias = matchesLeyes.filter((l) => l.end <= tokenArt.start);
    if (leyesPrevias.length > 0) {
      return leyesPrevias[leyesPrevias.length - 1].ley;
    }
    if (matchesLeyes.length > 0) {
      return matchesLeyes[0].ley;
    }

    return null;
  };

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

      const leyObjetivo = sigueLeyInmediata
        ? (siguiente as MatchLey).ley
        : resolverLeyParaArticulo(token);

      if (leyObjetivo && refs.length === 1 && sigueLeyInmediata) {
        // Caso 1: "Artículo 21.1 de la Ley 39/2015" -> enlace único directo al artículo concreto en el BOE consolidado
        const leyToken = siguiente as MatchLey;
        const textoCompleto = texto.slice(token.start, leyToken.end);
        const urlArticulo = construirUrlBOEConArticulo(leyObjetivo.urlBase, refs[0].numeroBase);
        elementos.push(
          crearEnlaceBOE(
            textoCompleto,
            urlArticulo,
            `Consultar Artículo ${refs[0].texto} de ${leyObjetivo.sigla} en la legislación consolidada del BOE`,
            true
          )
        );
        seRenderizoEnlaceArticulo = true;
        cursor = leyToken.end;
        i++; // Consumimos también el token de ley
        continue;
      }

      if (leyObjetivo && refs.length >= 1) {
        // Caso 2: Artículo suelto ("artículo 21.1") o lista de artículos ("artículos 47 y 48 [de la Ley 39/2015]")
        if (refs.length === 1) {
          const urlArticulo = construirUrlBOEConArticulo(leyObjetivo.urlBase, refs[0].numeroBase);
          elementos.push(
            crearEnlaceBOE(
              token.texto,
              urlArticulo,
              `Consultar Artículo ${refs[0].texto} de ${leyObjetivo.sigla} en la legislación consolidada del BOE`,
              true
            )
          );
          seRenderizoEnlaceArticulo = true;
        } else {
          // Múltiples artículos: cada número enlaza directamente a su propio #a<num> en el BOE consolidado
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
            const urlArticulo = construirUrlBOEConArticulo(leyObjetivo.urlBase, ref.numeroBase);
            elementos.push(
              crearEnlaceBOE(
                etiqueta,
                urlArticulo,
                `Consultar Artículo ${ref.texto} de ${leyObjetivo.sigla} en la legislación consolidada del BOE`,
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

      // Sin ley resoluble: renderizar texto plano
      elementos.push(
        <React.Fragment key={`plain-art-${keyCounter++}`}>{token.texto}</React.Fragment>
      );
      cursor = token.end;
      continue;
    }

    // Token de ley independiente
    const numArtContexto =
      !matchesArticulos.length &&
      leyContexto &&
      leyContexto.urlBase === token.ley.urlBase
        ? extraerNumeroArticuloBOE(contexto?.articulo, true)
        : null;

    const urlLey = numArtContexto
      ? construirUrlBOEConArticulo(token.ley.urlBase, numArtContexto)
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

  // Garantizar enlace directo al artículo concreto en el BOE consolidado si el texto de la argumentación
  // no incluía mención explícita al artículo pero la pregunta sí tiene norma + artículo en contexto.
  if (!seRenderizoEnlaceArticulo && contexto?.mostrarEnlaceArticuloSiFalta && leyContexto) {
    const numArt =
      extraerNumeroArticuloBOE(contexto.articulo, true) ||
      extraerNumeroArticuloBOE(contexto.norma, false) ||
      extraerNumeroArticuloBOE(contexto.textoRespaldo, false);

    if (numArt) {
      const etiquetaArt = contexto.articulo?.trim()
        ? /\bart/i.test(contexto.articulo)
          ? contexto.articulo.trim()
          : `Art. ${contexto.articulo.trim()}`
        : `Art. ${numArt}`;
      const urlDirecta = construirUrlBOEConArticulo(leyContexto.urlBase, numArt);
      elementos.push(
        <a
          key={`boe-art-fallback-${keyCounter++}`}
          href={urlDirecta}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 ml-1.5 not-italic font-sans text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-100/95 hover:bg-amber-200 dark:bg-amber-900/65 dark:hover:bg-amber-800/85 text-amber-950 dark:text-amber-100 border border-amber-400/90 dark:border-amber-600/80 shadow-2xs transition-all align-baseline cursor-pointer"
          title={`Consultar ${etiquetaArt} de ${leyContexto.sigla} en la legislación consolidada del BOE`}
        >
          <i className="fa-solid fa-book-bookmark text-[10px] text-amber-700 dark:text-amber-300" aria-hidden="true"></i>
          <span>
            {etiquetaArt} · {leyContexto.sigla} (BOE)
          </span>
          <i className="fa-solid fa-arrow-up-right-from-square text-[8.5px] text-amber-700/85 dark:text-amber-300/85" aria-hidden="true"></i>
        </a>
      );
    }
  }

  return elementos;
}
