import React, { useMemo, useState } from 'react';
import {
  BloqueCatalogoId,
  CodigoLeyCanonica,
  ConvocatoriaAmbito,
  ExamenCompleto,
  NormaLegislacionItem,
  TemaTemarioOficialItem,
} from '../types';
import {
  BLOQUES_OFICIALES_CATALOGO,
  obtenerCatalogoLeyesActivo,
  obtenerTemasCatalogoActivo,
  sincronizarCatalogoDesdeLegislacionYTemario,
} from '../constants/catalogoMaestroC1';
import {
  ReglaRepartoTest,
  TipoReglaReparto,
  generarTestConfigurablePorReparto,
  obtenerInventarioCatalogoBanco,
} from '../utils/catalogoMigrator';

interface GeneradorTestConfigurableModalProps {
  bancoExamenes: ExamenCompleto[];
  legislacionPersonalizada?: NormaLegislacionItem[];
  temasPersonalizados?: TemaTemarioOficialItem[];
  onCerrar: () => void;
  onGuardarEnBanco: (examen: ExamenCompleto) => void;
  onGuardarEIniciar?: (examen: ExamenCompleto) => void;
}

function crearIdRegla(): string {
  return `regla-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export const GeneradorTestConfigurableModal: React.FC<GeneradorTestConfigurableModalProps> = ({
  bancoExamenes,
  legislacionPersonalizada,
  temasPersonalizados,
  onCerrar,
  onGuardarEnBanco,
  onGuardarEIniciar,
}) => {
  const catalogoLeyesActivo = useMemo(
    () => obtenerCatalogoLeyesActivo(legislacionPersonalizada, temasPersonalizados),
    [legislacionPersonalizada, temasPersonalizados]
  );

  const temasCatalogoActivo = useMemo(
    () => obtenerTemasCatalogoActivo(temasPersonalizados),
    [temasPersonalizados]
  );

  const [titulo, setTitulo] = useState('');
  const [ambito, setAmbito] = useState<ConvocatoriaAmbito>('AGE');
  const [totalPreguntas, setTotalPreguntas] = useState<number>(70);
  const [reservasOpcionales, setReservasOpcionales] = useState<number>(0);
  const [excluirRequiereContexto, setExcluirRequiereContexto] = useState<boolean>(true);
  const [autocompletarFaltantes, setAutocompletarFaltantes] = useState<boolean>(false);
  const [reglas, setReglas] = useState<ReglaRepartoTest[]>(() => [
    { id: crearIdRegla(), tipo: 'bloque', clave: 'B1', cantidad: 8 },
    { id: crearIdRegla(), tipo: 'bloque', clave: 'B2', cantidad: 6 },
    { id: crearIdRegla(), tipo: 'bloque', clave: 'B3', cantidad: 12 },
    { id: crearIdRegla(), tipo: 'bloque', clave: 'B4', cantidad: 8 },
    { id: crearIdRegla(), tipo: 'bloque', clave: 'B5', cantidad: 6 },
    { id: crearIdRegla(), tipo: 'bloque', clave: 'B6', cantidad: 30 },
  ]);
  const [avisosGeneracion, setAvisosGeneracion] = useState<string[]>([]);

  const inventario = useMemo(() => {
    if (legislacionPersonalizada || temasPersonalizados) {
      sincronizarCatalogoDesdeLegislacionYTemario(
        legislacionPersonalizada || [],
        temasPersonalizados || []
      );
    }
    return obtenerInventarioCatalogoBanco(bancoExamenes, {
      excluirRequiereContexto,
    });
  }, [bancoExamenes, excluirRequiereContexto, legislacionPersonalizada, temasPersonalizados]);

  const disponibilidadDeRegla = (tipo: TipoReglaReparto, clave: string): number => {
    if (tipo === 'bloque') {
      return inventario.porBloque[clave as BloqueCatalogoId] || 0;
    }
    if (tipo === 'ley') {
      return inventario.porLey[clave as CodigoLeyCanonica] || 0;
    }
    return inventario.porTema[clave] || 0;
  };

  const sumaReglas = useMemo(
    () => reglas.reduce((acc, r) => acc + (Number.isFinite(r.cantidad) ? Math.max(0, r.cantidad) : 0), 0),
    [reglas]
  );

  const aplicarPreset = (
    preset: 'age_70_oficial' | 'solo_leg_70' | 'solo_inf_30' | 'transversal_20' | 'vacio'
  ) => {
    setAvisosGeneracion([]);
    if (preset === 'age_70_oficial') {
      setAmbito('AGE');
      setTotalPreguntas(70);
      setReservasOpcionales(5);
      setReglas([
        { id: crearIdRegla(), tipo: 'bloque', clave: 'B1', cantidad: 8 },
        { id: crearIdRegla(), tipo: 'bloque', clave: 'B2', cantidad: 6 },
        { id: crearIdRegla(), tipo: 'bloque', clave: 'B3', cantidad: 12 },
        { id: crearIdRegla(), tipo: 'bloque', clave: 'B4', cantidad: 8 },
        { id: crearIdRegla(), tipo: 'bloque', clave: 'B5', cantidad: 6 },
        { id: crearIdRegla(), tipo: 'bloque', clave: 'B6', cantidad: 30 },
      ]);
    } else if (preset === 'solo_leg_70') {
      setAmbito('AGE');
      setTotalPreguntas(70);
      setReservasOpcionales(0);
      setReglas([
        { id: crearIdRegla(), tipo: 'bloque', clave: 'B1', cantidad: 14 },
        { id: crearIdRegla(), tipo: 'bloque', clave: 'B2', cantidad: 10 },
        { id: crearIdRegla(), tipo: 'bloque', clave: 'B3', cantidad: 20 },
        { id: crearIdRegla(), tipo: 'bloque', clave: 'B4', cantidad: 14 },
        { id: crearIdRegla(), tipo: 'bloque', clave: 'B5', cantidad: 12 },
      ]);
    } else if (preset === 'solo_inf_30') {
      setAmbito('AGE');
      setTotalPreguntas(30);
      setReservasOpcionales(0);
      setReglas([{ id: crearIdRegla(), tipo: 'bloque', clave: 'B6', cantidad: 30 }]);
    } else if (preset === 'transversal_20') {
      setAmbito('AGE');
      setTotalPreguntas(20);
      setReservasOpcionales(0);
      setReglas([
        { id: crearIdRegla(), tipo: 'ley', clave: 'LPAC', cantidad: 5 },
        { id: crearIdRegla(), tipo: 'ley', clave: 'LCSP', cantidad: 5 },
        { id: crearIdRegla(), tipo: 'ley', clave: 'TREBEP', cantidad: 5 },
        { id: crearIdRegla(), tipo: 'ley', clave: 'LGP', cantidad: 5 },
      ]);
    } else {
      setReglas([]);
    }
  };

  const agregarRegla = (tipoInicial: TipoReglaReparto = 'ley', claveInicial?: string) => {
    let clave = claveInicial || '';
    if (!clave) {
      if (tipoInicial === 'bloque') {
        clave = 'B3';
      } else if (tipoInicial === 'ley') {
        const primeraDisponible = catalogoLeyesActivo.find(
          (l) => (inventario.porLey[l.codigo] || 0) > 0
        );
        clave = primeraDisponible?.codigo || 'LPAC';
      } else {
        const primerTema = temasCatalogoActivo.find(
          (t) => (inventario.porTema[t.id] || 0) > 0
        );
        clave = primerTema?.id || 'age_b3_t2';
      }
    }
    const restante = Math.max(1, totalPreguntas - sumaReglas);
    const disp = disponibilidadDeRegla(tipoInicial, clave);
    const cantidadInicial = Math.min(restante, Math.max(1, disp > 0 ? Math.min(disp, 10) : 5));
    setReglas((prev) => [
      ...prev,
      { id: crearIdRegla(), tipo: tipoInicial, clave, cantidad: cantidadInicial },
    ]);
  };

  const actualizarRegla = (id: string, cambios: Partial<ReglaRepartoTest>) => {
    setReglas((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const next = { ...r, ...cambios };
        if (cambios.tipo && cambios.tipo !== r.tipo && !cambios.clave) {
          if (cambios.tipo === 'bloque') next.clave = 'B3';
          else if (cambios.tipo === 'ley') next.clave = 'LPAC';
          else {
            const primerTema =
              temasCatalogoActivo.find((t) => (inventario.porTema[t.id] || 0) > 0)?.id ||
              'age_b3_t2';
            next.clave = primerTema;
          }
        }
        return next;
      })
    );
  };

  const eliminarRegla = (id: string) => {
    setReglas((prev) => prev.filter((r) => r.id !== id));
  };

  const ejecutarGeneracion = (iniciarInmediato: boolean) => {
    if (legislacionPersonalizada || temasPersonalizados) {
      sincronizarCatalogoDesdeLegislacionYTemario(
        legislacionPersonalizada || [],
        temasPersonalizados || []
      );
    }
    const res = generarTestConfigurablePorReparto(bancoExamenes, {
      titulo: titulo.trim() || undefined,
      ambito,
      totalPreguntas,
      reservasOpcionales,
      excluirRequiereContexto,
      autocompletarFaltantes,
      reglas,
    });

    if (!res.examen) {
      setAvisosGeneracion(
        res.advertencias.length > 0
          ? res.advertencias
          : ['No se encontraron preguntas elegibles para generar el test.']
      );
      return;
    }

    if (iniciarInmediato && onGuardarEIniciar) {
      onGuardarEIniciar(res.examen);
    } else {
      onGuardarEnBanco(res.examen);
    }
    onCerrar();
  };

  const leyesOrdenadasConStock = useMemo(() => {
    return [...catalogoLeyesActivo].sort((a, b) => {
      const ca = inventario.porLey[a.codigo] || 0;
      const cb = inventario.porLey[b.codigo] || 0;
      if (cb !== ca) return cb - ca;
      return a.nombreCorto.localeCompare(b.nombreCorto);
    });
  }, [catalogoLeyesActivo, inventario]);

  const temasOrdenadosConStock = useMemo(() => {
    return [...temasCatalogoActivo].sort((a, b) => {
      const ca = inventario.porTema[a.id] || 0;
      const cb = inventario.porTema[b.id] || 0;
      if (cb !== ca) return cb - ca;
      return a.id.localeCompare(b.id);
    });
  }, [temasCatalogoActivo, inventario]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white dark:bg-slate-900 border-2 border-indigo-300 dark:border-indigo-800 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Cabecera */}
        <div className="px-4 sm:px-6 py-3.5 bg-gradient-to-r from-indigo-700 via-indigo-600 to-blue-700 text-white flex items-center justify-between gap-3 shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-white/15 text-[10px] font-mono font-black uppercase tracking-wider">
                Generador Configurable C1
              </span>
              <span className="text-[11px] font-mono text-indigo-100">
                Pool elegible: {inventario.totalElegiblesUnicas} preguntas únicas
              </span>
            </div>
            <h3 className="text-sm sm:text-base font-black mt-0.5">
              Crear Test de {totalPreguntas} preguntas con reparto exacto por Bloque, Ley o Tema
            </h3>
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

        {/* Cuerpo */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Inventario rápido por Bloques */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10.5px] font-mono font-black uppercase text-slate-500 dark:text-slate-400">
                Stock disponible en el Banco (haz clic en un bloque para añadir regla)
              </span>
              {excluirRequiereContexto && inventario.totalExcluidasPorContexto > 0 && (
                <span className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-300">
                  <i className="fa-solid fa-shield-halved mr-1"></i>
                  {inventario.totalExcluidasPorContexto} preg. de supuesto excluidas (`requiereContexto: true`)
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {BLOQUES_OFICIALES_CATALOGO.map((b) => {
                const count = inventario.porBloque[b.id] || 0;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => agregarRegla('bloque', b.id)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 ${b.badgeClass} hover:brightness-95`}
                    title={`Añadir regla para ${b.nombre} (${count} disponibles)`}
                  >
                    <span className="font-mono font-black">{b.id}</span>
                    <span className="opacity-80">{count}p</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Presets rápidos */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-mono font-black uppercase text-slate-400 mr-1">
              Plantillas:
            </span>
            <button
              type="button"
              onClick={() => aplicarPreset('age_70_oficial')}
              className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold cursor-pointer"
            >
              AGE C1 Oficial (70p: 40 Leg + 30 Inf)
            </button>
            <button
              type="button"
              onClick={() => aplicarPreset('solo_leg_70')}
              className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 text-blue-800 dark:text-blue-200 border border-blue-200 dark:border-blue-800 text-[11px] font-bold cursor-pointer"
            >
              Solo Legislación (70p)
            </button>
            <button
              type="button"
              onClick={() => aplicarPreset('solo_inf_30')}
              className="px-2.5 py-1 rounded-lg bg-violet-50 dark:bg-violet-950/60 hover:bg-violet-100 text-violet-800 dark:text-violet-200 border border-violet-200 dark:border-violet-800 text-[11px] font-bold cursor-pointer"
            >
              Informática B6 (30p)
            </button>
            <button
              type="button"
              onClick={() => aplicarPreset('transversal_20')}
              className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold cursor-pointer"
            >
              Mixto 4 Leyes (20p)
            </button>
            <button
              type="button"
              onClick={() => aplicarPreset('vacio')}
              className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[11px] font-bold cursor-pointer"
            >
              Limpiar reglas
            </button>
          </div>

          {/* Parámetros generales */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <div className="md:col-span-5">
              <label className="block text-[10px] font-mono font-black uppercase text-slate-500 mb-1">
                Título del test (opcional)
              </label>
              <input
                type="text"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder={`Test Configurable (${totalPreguntas}p) · Reparto exacto`}
                className="w-full py-1.5 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-[10px] font-mono font-black uppercase text-slate-500 mb-1">
                Total preguntas
              </label>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={totalPreguntas}
                  onChange={(e) =>
                    setTotalPreguntas(Math.max(1, Math.min(200, parseInt(e.target.value, 10) || 1)))
                  }
                  className="w-20 py-1.5 px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-mono font-black text-slate-800 dark:text-slate-100"
                />
                {[20, 30, 70].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setTotalPreguntas(n)}
                    className={`px-2 py-1.5 rounded-lg text-[10.5px] font-mono font-bold border cursor-pointer ${
                      totalPreguntas === n
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="block text-[10px] font-mono font-black uppercase text-slate-500 mb-1">
                Reservas (0-5)
              </label>
              <input
                type="number"
                min={0}
                max={5}
                value={reservasOpcionales}
                onChange={(e) =>
                  setReservasOpcionales(Math.max(0, Math.min(5, parseInt(e.target.value, 10) || 0)))
                }
                className="w-full py-1.5 px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-mono font-bold text-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-[10px] font-mono font-black uppercase text-slate-500 mb-1">
                Ámbito
              </label>
              <select
                value={ambito}
                onChange={(e) => setAmbito(e.target.value as ConvocatoriaAmbito)}
                className="w-full py-1.5 px-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                <option value="AGE">AGE</option>
                <option value="CAM">CAM</option>
                <option value="AMBOS">AGE + CAM</option>
              </select>
            </div>
          </div>

          {/* Opciones de filtrado */}
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={excluirRequiereContexto}
                onChange={(e) => setExcluirRequiereContexto(e.target.checked)}
                className="rounded accent-indigo-600"
              />
              <span>Excluir preguntas que requieren contexto de supuesto (`requiereContexto: false`)</span>
            </label>
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={autocompletarFaltantes}
                onChange={(e) => setAutocompletarFaltantes(e.target.checked)}
                className="rounded accent-indigo-600"
              />
              <span>Autocompletar faltantes con el resto del banco</span>
            </label>
          </div>

          {/* Constructor de reglas exactas */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h4 className="text-xs font-black uppercase tracking-wide text-slate-700 dark:text-slate-200">
                  Reglas de reparto exacto ({reglas.length})
                </h4>
                <span
                  className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-black border ${
                    sumaReglas === totalPreguntas
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : sumaReglas > totalPreguntas
                      ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                      : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                  }`}
                >
                  Asignadas: {sumaReglas} / {totalPreguntas}
                </span>
                {reglas.length > 0 && sumaReglas !== totalPreguntas && sumaReglas > 0 && (
                  <button
                    type="button"
                    onClick={() => setTotalPreguntas(sumaReglas)}
                    className="text-[10.5px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    Ajustar total a {sumaReglas}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => agregarRegla('bloque')}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                >
                  + Bloque
                </button>
                <button
                  type="button"
                  onClick={() => agregarRegla('ley')}
                  className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold cursor-pointer"
                >
                  + Ley / Informática
                </button>
                <button
                  type="button"
                  onClick={() => agregarRegla('tema')}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold cursor-pointer"
                >
                  + Tema oficial
                </button>
              </div>
            </div>

            {reglas.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
                Sin reglas específicas: se extraerán hasta <strong>{totalPreguntas}</strong> preguntas aleatorias únicas de todo el banco elegible. Añade reglas arriba para fijar un reparto exacto.
              </div>
            ) : (
              <div className="space-y-1.5">
                {reglas.map((regla) => {
                  const disp = disponibilidadDeRegla(regla.tipo, regla.clave);
                  const suficiente = disp >= regla.cantidad;
                  return (
                    <div
                      key={regla.id}
                      className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700"
                    >
                      <select
                        value={regla.tipo}
                        onChange={(e) =>
                          actualizarRegla(regla.id, { tipo: e.target.value as TipoReglaReparto })
                        }
                        className="py-1.5 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 w-28 shrink-0"
                      >
                        <option value="bloque">Bloque</option>
                        <option value="ley">Ley / Inf.</option>
                        <option value="tema">Tema</option>
                      </select>

                      <select
                        value={regla.clave}
                        onChange={(e) => actualizarRegla(regla.id, { clave: e.target.value })}
                        className="flex-1 min-w-[200px] py-1.5 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                      >
                        {regla.tipo === 'bloque' &&
                          BLOQUES_OFICIALES_CATALOGO.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.nombreCorto} ({inventario.porBloque[b.id] || 0} disp.)
                            </option>
                          ))}
                        {regla.tipo === 'ley' &&
                          leyesOrdenadasConStock.map((l) => (
                            <option key={l.codigo} value={l.codigo}>
                              [{l.bloquePorDefecto}] {l.codigo.startsWith('NORM_') ? '' : `${l.codigo} · `}
                              {l.nombreCorto}{l.esPersonalizada ? ' ★' : ''} (
                              {inventario.porLey[l.codigo] || 0} disp.)
                            </option>
                          ))}
                        {regla.tipo === 'tema' &&
                          temasOrdenadosConStock.map((t) => (
                            <option key={t.id} value={t.id}>
                              [{t.bloque}] {t.id} · T{t.numero} {t.titulo.slice(0, 40)}{t.esPersonalizado ? ' ★' : ''} (
                              {inventario.porTema[t.id] || 0} disp.)
                            </option>
                          ))}
                      </select>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <input
                          type="number"
                          min={1}
                          max={200}
                          value={regla.cantidad}
                          onChange={(e) =>
                            actualizarRegla(regla.id, {
                              cantidad: Math.max(1, parseInt(e.target.value, 10) || 1),
                            })
                          }
                          className="w-16 py-1.5 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono font-black text-center text-slate-800 dark:text-slate-100"
                        />
                        <span
                          className={`px-2 py-1 rounded-lg font-mono text-[10.5px] font-bold border whitespace-nowrap ${
                            suficiente
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                          }`}
                          title={
                            suficiente
                              ? `Hay ${disp} preguntas disponibles para esta regla`
                              : `Solo hay ${disp} preguntas disponibles en el Banco para esta regla`
                          }
                        >
                          disp: {disp}
                        </span>
                        <button
                          type="button"
                          onClick={() => eliminarRegla(regla.id)}
                          className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center transition-colors cursor-pointer"
                          title="Quitar regla"
                        >
                          <i className="fa-solid fa-trash-can text-[11px]"></i>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {avisosGeneracion.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-1">
              {avisosGeneracion.map((av, idx) => (
                <p key={idx} className="font-semibold">
                  <i className="fa-solid fa-triangle-exclamation mr-1.5 text-amber-600"></i>
                  {av}
                </p>
              ))}
            </div>
          )}
        </div>

        {/* Pie */}
        <div className="px-4 sm:px-6 py-3 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Las preguntas se seleccionan sin duplicados y heredan su catalogación `bloque / temaId / ley`.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCerrar}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 text-xs font-bold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={inventario.totalElegiblesUnicas === 0}
              onClick={() => ejecutarGeneracion(false)}
              className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 disabled:opacity-45 text-xs font-black cursor-pointer flex items-center gap-1.5"
            >
              <i className="fa-solid fa-floppy-disk text-[11px]"></i>
              <span>Guardar en Banco</span>
            </button>
            {onGuardarEIniciar && (
              <button
                type="button"
                disabled={inventario.totalElegiblesUnicas === 0}
                onClick={() => ejecutarGeneracion(true)}
                className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white text-xs font-black shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                <i className="fa-solid fa-play text-[10px]"></i>
                <span>Generar e Iniciar</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
