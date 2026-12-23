import React, { useMemo, useState } from 'react';
import {
  BloqueCatalogoId,
  CodigoLeyCanonica,
  ExamenCompleto,
  NormaLegislacionItem,
  PreguntaExamen,
  TemaTemarioOficialItem,
} from '../types';
import {
  BLOQUES_CATALOGO_POR_ID,
  BLOQUES_OFICIALES_CATALOGO,
  obtenerCatalogoLeyesActivo,
  obtenerLeyesDeBloque,
  obtenerMapaLeyesActivo,
  obtenerTemasCatalogoActivo,
  obtenerTemasDeBloque,
  sincronizarCatalogoDesdeLegislacionYTemario,
} from '../constants/catalogoMaestroC1';
import {
  migrarCatalogacionExamen,
  sincronizarCamposLegacyDesdeCatalogacion,
} from '../utils/catalogoMigrator';

interface CatalogacionDosNivelesModalProps {
  examen: ExamenCompleto;
  legislacionPersonalizada?: NormaLegislacionItem[];
  temasPersonalizados?: TemaTemarioOficialItem[];
  onCerrar: () => void;
  onGuardar: (examenActualizado: ExamenCompleto) => void;
}

export const CatalogacionDosNivelesModal: React.FC<CatalogacionDosNivelesModalProps> = ({
  examen,
  legislacionPersonalizada,
  temasPersonalizados,
  onCerrar,
  onGuardar,
}) => {
  const catalogoLeyesActivo = useMemo(
    () => obtenerCatalogoLeyesActivo(legislacionPersonalizada, temasPersonalizados),
    [legislacionPersonalizada, temasPersonalizados]
  );

  const mapaLeyesActivo = useMemo(
    () => obtenerMapaLeyesActivo(legislacionPersonalizada, temasPersonalizados),
    [legislacionPersonalizada, temasPersonalizados]
  );

  const temasCatalogoActivo = useMemo(
    () => obtenerTemasCatalogoActivo(temasPersonalizados),
    [temasPersonalizados]
  );

  const examenInicial = useMemo(() => {
    if (legislacionPersonalizada || temasPersonalizados) {
      sincronizarCatalogoDesdeLegislacionYTemario(
        legislacionPersonalizada || [],
        temasPersonalizados || []
      );
    }
    return migrarCatalogacionExamen(examen);
  }, [examen, legislacionPersonalizada, temasPersonalizados]);

  const [bloqueExamen, setBloqueExamen] = useState<BloqueCatalogoId>(
    examenInicial.bloque || 'B3'
  );
  const [leyesVinculadasExamen, setLeyesVinculadasExamen] = useState<CodigoLeyCanonica[]>(() => {
    const lista = Array.from(
      new Set<CodigoLeyCanonica>([
        ...(examenInicial.leyPrincipal ? [examenInicial.leyPrincipal] : []),
        ...(Array.isArray(examenInicial.leyesCanonicas) ? examenInicial.leyesCanonicas : []),
      ])
    ).filter(Boolean);
    return lista.length > 0 ? lista : ['LPAC'];
  });
  const [temaExamen, setTemaExamen] = useState<string>(examenInicial.temaId || '');
  const [preguntas, setPreguntas] = useState<PreguntaExamen[]>(() =>
    examenInicial.preguntas.map((p) => ({ ...p }))
  );
  const [sincronizarBOE, setSincronizarBOE] = useState<boolean>(true);
  const [busquedaPregunta, setBusquedaPregunta] = useState('');
  const [filtroBloquePregunta, setFiltroBloquePregunta] = useState<'todos' | BloqueCatalogoId>('todos');
  const [soloSinTema, setSoloSinTema] = useState(false);

  // Resumen agregado en vivo desde las preguntas
  const resumenAgregado = useMemo(() => {
    const bloques = new Map<BloqueCatalogoId, number>();
    const leyes = new Map<CodigoLeyCanonica, number>();
    let independientes = 0;
    let conContexto = 0;
    let conTema = 0;

    preguntas.forEach((p) => {
      if (p.bloque) bloques.set(p.bloque, (bloques.get(p.bloque) || 0) + 1);
      if (p.ley) leyes.set(p.ley, (leyes.get(p.ley) || 0) + 1);
      if (p.requiereContexto) conContexto++;
      else independientes++;
      if (p.temaId) conTema++;
    });

    return {
      bloques: Array.from(bloques.entries()).sort((a, b) => b[1] - a[1]),
      leyes: Array.from(leyes.entries()).sort((a, b) => b[1] - a[1]),
      independientes,
      conContexto,
      conTema,
    };
  }, [preguntas]);

  const preguntasFiltradas = useMemo(() => {
    const q = busquedaPregunta.trim().toLowerCase();
    return preguntas.filter((p) => {
      if (filtroBloquePregunta !== 'todos' && p.bloque !== filtroBloquePregunta) return false;
      if (soloSinTema && p.temaId) return false;
      if (q) {
        const nombreLey = p.ley ? mapaLeyesActivo[p.ley]?.nombreCorto || '' : '';
        const hayTexto =
          (p.enunciado || '').toLowerCase().includes(q) ||
          (p.ley || '').toLowerCase().includes(q) ||
          nombreLey.toLowerCase().includes(q) ||
          (p.temaId || '').toLowerCase().includes(q) ||
          String(p.id).includes(q);
        if (!hayTexto) return false;
      }
      return true;
    });
  }, [preguntas, busquedaPregunta, filtroBloquePregunta, soloSinTema, mapaLeyesActivo]);

  const actualizarPregunta = (
    idxEnOriginal: number,
    cambios: Partial<PreguntaExamen>
  ) => {
    setPreguntas((prev) =>
      prev.map((p, i) => (i === idxEnOriginal ? { ...p, ...cambios } : p))
    );
  };

  const handleCambiarLeyPregunta = (idxEnOriginal: number, nuevaLey: CodigoLeyCanonica) => {
    const def = mapaLeyesActivo[nuevaLey];
    actualizarPregunta(idxEnOriginal, {
      ley: nuevaLey,
      ...(def && nuevaLey !== 'OTRAS' ? { bloque: def.bloquePorDefecto } : {}),
    });
  };

  const leyPrincipalExamen: CodigoLeyCanonica = leyesVinculadasExamen[0] || 'LPAC';

  const handleAgregarLeyVinculada = (nuevaLey: CodigoLeyCanonica) => {
    if (!nuevaLey) return;
    setLeyesVinculadasExamen((prev) => {
      if (prev.includes(nuevaLey)) return prev;
      // Si la única ley actual era el comodín 'OTRAS', sustituirla por la ley concreta
      if (prev.length === 1 && prev[0] === 'OTRAS' && nuevaLey !== 'OTRAS') {
        return [nuevaLey];
      }
      return [...prev, nuevaLey];
    });
  };

  const handleQuitarLeyVinculada = (codigo: CodigoLeyCanonica) => {
    setLeyesVinculadasExamen((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((c) => c !== codigo);
    });
  };

  const handleEstablecerLeyPrincipal = (codigo: CodigoLeyCanonica) => {
    setLeyesVinculadasExamen((prev) => {
      if (!prev.includes(codigo)) return [codigo, ...prev];
      return [codigo, ...prev.filter((c) => c !== codigo)];
    });
  };

  const aplicarNivel1ATodas = () => {
    const secundarias = leyesVinculadasExamen.slice(1);
    setPreguntas((prev) =>
      prev.map((p) => ({
        ...p,
        bloque: bloqueExamen,
        ley: leyPrincipalExamen,
        leyesSecundarias: secundarias.length > 0 ? secundarias : undefined,
        temaId: temaExamen ? temaExamen : p.temaId ?? null,
      }))
    );
  };

  const autoDetectarTodo = () => {
    if (legislacionPersonalizada || temasPersonalizados) {
      sincronizarCatalogoDesdeLegislacionYTemario(
        legislacionPersonalizada || [],
        temasPersonalizados || []
      );
    }
    const limpio: ExamenCompleto = {
      ...examen,
      bloque: undefined,
      bloquesIncluidos: undefined,
      leyPrincipal: undefined,
      leyesCanonicas: undefined,
      temaId: undefined,
      preguntas: preguntas.map((p) => ({
        ...p,
        bloque: undefined,
        ley: undefined,
        temaId: undefined,
        leyesSecundarias: undefined,
      })),
    };
    const reMigrado = migrarCatalogacionExamen(limpio);
    setBloqueExamen(reMigrado.bloque || 'B3');
    const detectadas = Array.from(
      new Set<CodigoLeyCanonica>([
        ...(reMigrado.leyPrincipal ? [reMigrado.leyPrincipal] : []),
        ...(Array.isArray(reMigrado.leyesCanonicas) ? reMigrado.leyesCanonicas : []),
      ])
    ).filter(Boolean);
    setLeyesVinculadasExamen(detectadas.length > 0 ? detectadas : ['LPAC']);
    setTemaExamen(reMigrado.temaId || '');
    setPreguntas(reMigrado.preguntas);
  };

  const marcarTodasRequiereContexto = (valor: boolean) => {
    setPreguntas((prev) => prev.map((p) => ({ ...p, requiereContexto: valor })));
  };

  const handleGuardar = () => {
    if (legislacionPersonalizada || temasPersonalizados) {
      sincronizarCatalogoDesdeLegislacionYTemario(
        legislacionPersonalizada || [],
        temasPersonalizados || []
      );
    }
    const leyesFinales: CodigoLeyCanonica[] =
      leyesVinculadasExamen.length > 0 ? leyesVinculadasExamen : ['OTRAS'];
    const examenActualizado = sincronizarCamposLegacyDesdeCatalogacion(
      {
        ...examen,
        bloque: bloqueExamen,
        bloquesIncluidos: [bloqueExamen],
        leyPrincipal: leyesFinales[0],
        leyesCanonicas: leyesFinales,
        temaId: temaExamen || null,
        preguntas,
      },
      {
        actualizarEtiquetasBOE: sincronizarBOE,
        preservarNivelExamenExplicitamente: true,
      }
    );
    onGuardar(examenActualizado);
  };

  const leyesDelBloqueExamen = useMemo(
    () => obtenerLeyesDeBloque(bloqueExamen, legislacionPersonalizada, temasPersonalizados),
    [bloqueExamen, legislacionPersonalizada, temasPersonalizados]
  );
  const temasDelBloqueExamen = useMemo(
    () => obtenerTemasDeBloque(bloqueExamen, temasPersonalizados),
    [bloqueExamen, temasPersonalizados]
  );

  const formatearEtiquetaLey = (l: { codigo: string; nombreCorto: string; esPersonalizada?: boolean }) => {
    const prefijo = l.codigo.startsWith('NORM_') ? '' : `${l.codigo} · `;
    return `${prefijo}${l.nombreCorto}${l.esPersonalizada ? ' ★' : ''}`;
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white dark:bg-slate-900 border-2 border-indigo-300 dark:border-indigo-800 rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Cabecera */}
        <div className="px-4 sm:px-6 py-3.5 bg-gradient-to-r from-indigo-600 to-slate-800 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-white/15 text-[10px] font-mono font-black uppercase tracking-wider">
                Catalogación 2 Niveles · v3.8+
              </span>
              <span className="text-[11px] font-mono text-indigo-100">
                {preguntas.length} preguntas
              </span>
            </div>
            <h3 className="text-sm sm:text-base font-black truncate mt-0.5">{examen.titulo}</h3>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title="Cerrar"
          >
            <i className="fa-solid fa-xmark text-sm"></i>
          </button>
        </div>

        {/* Cuerpo scrollable */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* NIVEL 1: EXAMEN / SUPUESTO */}
          <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-slate-800/80 border border-indigo-200 dark:border-indigo-900/70 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-mono font-black uppercase">
                  Nivel 1 · Examen / Supuesto
                </span>
                <span className="text-[11px] text-slate-600 dark:text-slate-300 font-semibold">
                  Herencia por defecto y etiquetas de filtro rápido
                </span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={aplicarNivel1ATodas}
                  className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                  title="Propaga el Bloque, Ley principal y Tema seleccionados a todas las preguntas"
                >
                  <i className="fa-solid fa-angles-down text-[10px]"></i>
                  <span>Aplicar a todas</span>
                </button>
                <button
                  type="button"
                  onClick={autoDetectarTodo}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                  title="Recalcula Bloque, Ley y Tema de cada pregunta desde el catálogo maestro"
                >
                  <i className="fa-solid fa-wand-magic-sparkles text-amber-500 text-[10px]"></i>
                  <span>Auto-detectar</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[10px] font-black uppercase font-mono text-slate-500 dark:text-slate-400 mb-1">
                  Bloque único del test
                </label>
                <select
                  value={bloqueExamen}
                  onChange={(e) => setBloqueExamen(e.target.value as BloqueCatalogoId)}
                  className="w-full py-1.5 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                >
                  {BLOQUES_OFICIALES_CATALOGO.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.nombreCorto}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase font-mono text-slate-500 dark:text-slate-400 mb-1">
                  Leyes / Materias vinculadas ({leyesVinculadasExamen.length})
                </label>
                <select
                  value=""
                  onChange={(e) => {
                    const val = e.target.value as CodigoLeyCanonica;
                    if (val) handleAgregarLeyVinculada(val);
                  }}
                  className="w-full py-1.5 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                >
                  <option value="">+ Añadir ley o materia vinculada...</option>
                  <optgroup label={`Recomendadas en ${bloqueExamen}`}>
                    {leyesDelBloqueExamen.map((l) => {
                      const yaVinculada = leyesVinculadasExamen.includes(l.codigo);
                      return (
                        <option key={l.codigo} value={l.codigo} disabled={yaVinculada}>
                          {yaVinculada ? '✓ ' : ''}
                          {formatearEtiquetaLey(l)}
                        </option>
                      );
                    })}
                  </optgroup>
                  <optgroup label="Todo el catálogo (Legislación y Temario)">
                    {catalogoLeyesActivo.map((l) => {
                      const yaVinculada = leyesVinculadasExamen.includes(l.codigo);
                      return (
                        <option key={`all-${l.codigo}`} value={l.codigo} disabled={yaVinculada}>
                          {yaVinculada ? '✓ ' : ''}[{l.bloquePorDefecto}] {formatearEtiquetaLey(l)}
                        </option>
                      );
                    })}
                  </optgroup>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase font-mono text-slate-500 dark:text-slate-400 mb-1">
                  Tema oficial (`temaId`, opcional)
                </label>
                <select
                  value={temaExamen}
                  onChange={(e) => setTemaExamen(e.target.value)}
                  className="w-full py-1.5 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                >
                  <option value="">Sin asignar (null / transversal)</option>
                  <optgroup label={`Temas de ${bloqueExamen}`}>
                    {temasDelBloqueExamen.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.id} · T{t.numero} {t.titulo.slice(0, 48)}{t.esPersonalizado ? ' ★' : ''}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Todos los temas C1 AGE / CAM">
                    {temasCatalogoActivo.map((t) => (
                      <option key={`all-${t.id}`} value={t.id}>
                        [{t.bloque}] {t.id} · T{t.numero} {t.titulo.slice(0, 42)}{t.esPersonalizado ? ' ★' : ''}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
            </div>

            {/* Chips de leyes vinculadas al test (permite 2 o más leyes bajo un solo bloque) */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[10px] font-mono font-bold uppercase text-slate-500 dark:text-slate-400 mr-0.5">
                Vinculadas:
              </span>
              {leyesVinculadasExamen.map((codigo, idx) => {
                const def = mapaLeyesActivo[codigo];
                const esPrincipal = idx === 0;
                const etiqueta = def ? formatearEtiquetaLey(def) : codigo;
                return (
                  <span
                    key={codigo}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                      esPrincipal
                        ? 'bg-indigo-600 text-white border-indigo-700 shadow-2xs'
                        : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border-indigo-200 dark:border-indigo-800'
                    }`}
                  >
                    {esPrincipal ? (
                      <span
                        className="text-[9.5px] font-mono uppercase px-1 py-0.2 rounded bg-white/20 text-white"
                        title="Ley principal del test"
                      >
                        Principal
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleEstablecerLeyPrincipal(codigo)}
                        className="text-slate-400 hover:text-amber-500 transition-colors cursor-pointer"
                        title="Marcar como ley principal del test"
                      >
                        <i className="fa-regular fa-star text-[10px]"></i>
                      </button>
                    )}
                    <span>{etiqueta}</span>
                    {leyesVinculadasExamen.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleQuitarLeyVinculada(codigo)}
                        className={`ml-0.5 w-4 h-4 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                          esPrincipal
                            ? 'hover:bg-white/25 text-white/90'
                            : 'hover:bg-rose-100 dark:hover:bg-rose-950/60 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400'
                        }`}
                        title="Desvincular esta ley del test"
                      >
                        <i className="fa-solid fa-xmark text-[9.5px]"></i>
                      </button>
                    )}
                  </span>
                );
              })}
            </div>

            {/* Resumen agregado en vivo */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-indigo-200/70 dark:border-slate-700">
              <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                <span className="font-mono font-bold text-slate-500 uppercase">Asignado:</span>
                <span
                  className={`px-2 py-0.5 rounded-md border font-mono font-bold ${
                    BLOQUES_CATALOGO_POR_ID[bloqueExamen]?.badgeClass || ''
                  }`}
                >
                  Bloque único: {bloqueExamen}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 font-mono font-semibold text-indigo-700 dark:text-indigo-300">
                  Leyes: {leyesVinculadasExamen.length}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono font-semibold text-slate-600 dark:text-slate-300">
                  Indep. para test 70p: {resumenAgregado.independientes}/{preguntas.length}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono font-semibold text-slate-600 dark:text-slate-300">
                  Con temaId: {resumenAgregado.conTema}/{preguntas.length}
                </span>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => marcarTodasRequiereContexto(false)}
                  className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold cursor-pointer"
                  title="Permite usar todas las preguntas en el generador de tests de 70p"
                >
                  Todas independientes
                </button>
                <button
                  type="button"
                  onClick={() => marcarTodasRequiereContexto(true)}
                  className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800 text-[10px] font-bold cursor-pointer"
                  title="Marca todas como dependientes del relato del supuesto"
                >
                  Todas con contexto
                </button>
              </div>
            </div>
          </div>

          {/* NIVEL 2: PREGUNTA POR PREGUNTA */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-slate-800 dark:bg-slate-100 text-white dark:text-slate-900 text-[10px] font-mono font-black uppercase">
                  Nivel 2 · Pregunta a pregunta
                </span>
                <span className="text-[11px] text-slate-500 font-semibold">
                  Mostrando {preguntasFiltradas.length} de {preguntas.length}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={busquedaPregunta}
                  onChange={(e) => setBusquedaPregunta(e.target.value)}
                  placeholder="Filtrar pregunta o código..."
                  className="py-1 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 w-44"
                />
                <select
                  value={filtroBloquePregunta}
                  onChange={(e) => setFiltroBloquePregunta(e.target.value as any)}
                  className="py-1 px-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  <option value="todos">Todos los bloques</option>
                  {BLOQUES_OFICIALES_CATALOGO.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.id}
                    </option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={soloSinTema}
                    onChange={(e) => setSoloSinTema(e.target.checked)}
                    className="rounded accent-indigo-600"
                  />
                  <span>Sin temaId</span>
                </label>
              </div>
            </div>

            <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800 text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                    <th className="py-2 px-2.5 w-12">#</th>
                    <th className="py-2 px-2.5 min-w-[210px]">Enunciado</th>
                    <th className="py-2 px-2 w-28">Bloque</th>
                    <th className="py-2 px-2 w-40">Ley / Materia</th>
                    <th className="py-2 px-2 w-44">Tema (`temaId`)</th>
                    <th className="py-2 px-2 w-28 text-center">Contexto</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {preguntasFiltradas.map((p) => {
                    const idxOriginal = preguntas.indexOf(p);
                    const bloqueP = p.bloque || 'B3';
                    const temasSugeridosP = obtenerTemasDeBloque(bloqueP, temasPersonalizados);
                    return (
                      <tr
                        key={`${p.id}-${idxOriginal}`}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="py-2 px-2.5 font-mono font-bold text-[11px] text-slate-500 whitespace-nowrap">
                          {p.esReserva ? `R${p.numeroReserva || ''}` : p.id}
                        </td>
                        <td className="py-2 px-2.5">
                          <p
                            className="text-[11.5px] text-slate-800 dark:text-slate-200 line-clamp-2 leading-snug"
                            title={p.enunciado}
                          >
                            {p.enunciado}
                          </p>
                          {p.leyesSecundarias && p.leyesSecundarias.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {p.leyesSecundarias.map((sec) => (
                                <span
                                  key={sec}
                                  className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-[9.5px] font-mono text-slate-500 dark:text-slate-400"
                                >
                                  +{mapaLeyesActivo[sec]?.nombreCorto || sec}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-2">
                          <select
                            value={bloqueP}
                            onChange={(e) =>
                              actualizarPregunta(idxOriginal, {
                                bloque: e.target.value as BloqueCatalogoId,
                              })
                            }
                            className="w-full py-1 px-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-mono font-bold text-slate-800 dark:text-slate-100"
                          >
                            {BLOQUES_OFICIALES_CATALOGO.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.id}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 px-2">
                          <select
                            value={p.ley || 'OTRAS'}
                            onChange={(e) =>
                              handleCambiarLeyPregunta(
                                idxOriginal,
                                e.target.value as CodigoLeyCanonica
                              )
                            }
                            className="w-full py-1 px-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-800 dark:text-slate-100"
                          >
                            {catalogoLeyesActivo.map((l) => (
                              <option key={l.codigo} value={l.codigo}>
                                {formatearEtiquetaLey(l)}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 px-2">
                          <select
                            value={p.temaId || ''}
                            onChange={(e) =>
                              actualizarPregunta(idxOriginal, {
                                temaId: e.target.value ? e.target.value : null,
                              })
                            }
                            className="w-full py-1 px-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-200"
                          >
                            <option value="">null (sin tema)</option>
                            <optgroup label={`Temas ${bloqueP}`}>
                              {temasSugeridosP.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.id} · T{t.numero} {t.titulo.slice(0, 26)}{t.esPersonalizado ? ' ★' : ''}
                                </option>
                              ))}
                            </optgroup>
                            <optgroup label="Otros temas">
                              {temasCatalogoActivo
                                .filter((t) => t.bloque !== bloqueP)
                                .map((t) => (
                                  <option key={t.id} value={t.id}>
                                    [{t.bloque}] {t.id} · T{t.numero}
                                  </option>
                                ))}
                            </optgroup>
                          </select>
                        </td>
                        <td className="py-2 px-2 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              actualizarPregunta(idxOriginal, {
                                requiereContexto: !p.requiereContexto,
                              })
                            }
                            className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                              p.requiereContexto
                                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700'
                                : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700'
                            }`}
                            title={
                              p.requiereContexto
                                ? 'Requiere el texto del supuesto (excluida por defecto de tests de 70p)'
                                : 'Pregunta autocontenida (elegible para tests configurables de 70p)'
                            }
                          >
                            {p.requiereContexto ? 'Supuesto' : 'Indep.'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Pie */}
        <div className="px-4 sm:px-6 py-3 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={sincronizarBOE}
              onChange={(e) => setSincronizarBOE(e.target.checked)}
              className="rounded accent-indigo-600"
            />
            <span>Sincronizar también `leyesBOEAplicadas` (retrocompatible v3.8)</span>
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCerrar}
              className="px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 text-xs font-bold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleGuardar}
              className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-xs cursor-pointer flex items-center gap-1.5"
            >
              <i className="fa-solid fa-floppy-disk text-[11px]"></i>
              <span>Guardar catalogación</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
