import { useEffect, useMemo, useState } from 'react';
import { safeString } from '../utilidades.js';
import { LIMITE_QUERATOMETRIA, esQueratometriaAlta } from '../reglas.js';

const DISTANCIAS_TRABAJO = [
  { id: '40', label: '40 cm', descuento: 2.5 },
  { id: '50', label: '50 cm', descuento: 2.0 },
  { id: '57', label: '57 cm', descuento: 1.75 },
  { id: '67', label: '67 cm', descuento: 1.5 },
  { id: '100', label: '1 m', descuento: 1.0 },
];

const CUALIDADES_REFLEJO = [
  'Reflejo estable',
  'Reflejo tenue',
  'Poca colaboración',
  'Con cicloplejía',
];

const OPCIONES_MEM = [
  '-1.00', '-0.75', '-0.50', '-0.25', '0.00',
  '+0.25', '+0.50', '+0.75', '+1.00', '+1.25', '+1.50', '+1.75', '+2.00',
];

const MATERIALES_LENTE = [
  'CR-39',
  'Policarbonato',
  'Trivex',
  'Alto índice 1.60',
  'Alto índice 1.67',
  'Alto índice 1.74',
  'Cristal',
];

const TRATAMIENTOS_LENTE = [
  'Ninguno / Blanco',
  'Antirreflejante',
  'Filtro de luz azul',
  'Fotocromático',
  'Polarizado',
];

const DISENOS_LENTE = [
  'Monofocal',
  'Bifocal flat-top',
  'Bifocal invisible',
  'Progresivo',
  'Ocupacional',
  'Lente de contacto',
];

const ANTIGUEDADES_LENTE = [
  'Menos de 1 año',
  '1 año',
  '2 años',
  '3 años',
  '4 años o más',
];

const formatearDioptria = (num) => {
  if (Number.isNaN(num)) return '';
  if (Math.abs(num) < 0.001) return '0.00';
  return `${num > 0 ? '+' : ''}${num.toFixed(2)}`;
};

const evaluarRangoMEM = (valStr) => {
  const limpio = safeString(valStr).trim();
  if (!limpio) return null;
  const num = parseFloat(limpio);
  if (Number.isNaN(num)) return null;
  if (num >= 0.25 && num <= 0.75) {
    return { normal: true, texto: 'Normal (+0.25 a +0.75 D)' };
  }
  if (num > 0.75) {
    return {
      normal: false,
      texto: 'Lag alto (> +0.75 D) — sugiere insuficiencia acomodativa o necesidad de Add',
    };
  }
  return {
    normal: false,
    texto: 'Lead / exceso acomodativo (< +0.25 D) — revisar hipercorrección negativa o espasmo',
  };
};

export default function ModalesRefraccionApoyo({
  paciente,
  onActualizarCampo,
  onAplicarVariosCampos,
}) {
  const [modalActivo, setModalActivo] = useState(null); // 'rx_anterior' | 'rx_actual' | 'rx_total' | 'retinoscopia' | 'queratometria' | null

  // Estado local complementario (también se sincroniza con notas_clinicas y campos de paciente)
  const [rxAnterior, setRxAnterior] = useState({
    esf_od: '', cil_od: '', eje_od: '', add_od: '',
    esf_oi: '', cil_oi: '', eje_oi: '', add_oi: '',
    fecha: '',
  });

  const [detallesLenteActual, setDetallesLenteActual] = useState({
    dip: '',
    prisma: '',
    material: '',
    tratamiento: '',
    diseno: '',
    antiguedad: '',
  });

  const [rxTotal, setRxTotal] = useState({
    esf_od: '', cil_od: '', eje_od: '', add_od: '',
    esf_oi: '', cil_oi: '', eje_oi: '', add_oi: '',
  });

  const [retino, setRetino] = useState({
    esf_od: '', cil_od: '', eje_od: '',
    esf_oi: '', cil_oi: '', eje_oi: '',
    distanciaId: '57',
    reflejo: 'Reflejo estable',
    mem_od: '',
    mem_oi: '',
  });

  useEffect(() => {
    if (!modalActivo) return undefined;
    const manejarEsc = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setModalActivo(null);
      }
    };
    window.addEventListener('keydown', manejarEsc);
    return () => window.removeEventListener('keydown', manejarEsc);
  }, [modalActivo]);

  // Cálculos de Queratometría
  const k1Od = parseFloat(paciente?.k1_d_od);
  const k2Od = parseFloat(paciente?.k2_d_od);
  const k1Oi = parseFloat(paciente?.k1_d_oi);
  const k2Oi = parseFloat(paciente?.k2_d_oi);

  const k1OdVal = !Number.isNaN(k1Od) && k1Od > 30 && k1Od < 60;
  const k2OdVal = !Number.isNaN(k2Od) && k2Od > 30 && k2Od < 60;
  const k1OiVal = !Number.isNaN(k1Oi) && k1Oi > 30 && k1Oi < 60;
  const k2OiVal = !Number.isNaN(k2Oi) && k2Oi > 30 && k2Oi < 60;

  const astOd = k1OdVal && k2OdVal ? Math.abs(k2Od - k1Od).toFixed(2) : '';
  const astOi = k1OiVal && k2OiVal ? Math.abs(k2Oi - k1Oi).toFixed(2) : '';
  const kAltaOd = esQueratometriaAlta(paciente, 'k1_d_od') || esQueratometriaAlta(paciente, 'k2_d_od');
  const kAltaOi = esQueratometriaAlta(paciente, 'k1_d_oi') || esQueratometriaAlta(paciente, 'k2_d_oi');
  const kPlanaOd = (k1OdVal && k1Od < 40) || (k2OdVal && k2Od < 40);
  const kPlanaOi = (k1OiVal && k1Oi < 40) || (k2OiVal && k2Oi < 40);

  // Cálculos de Retinoscopía neta
  const distanciaObj =
    DISTANCIAS_TRABAJO.find((d) => d.id === retino.distanciaId) || DISTANCIAS_TRABAJO[2];

  const retinoNetaOd = useMemo(() => {
    const bruto = parseFloat(retino.esf_od);
    if (Number.isNaN(bruto)) return '';
    return formatearDioptria(bruto - distanciaObj.descuento);
  }, [retino.esf_od, distanciaObj]);

  const retinoNetaOi = useMemo(() => {
    const bruto = parseFloat(retino.esf_oi);
    if (Number.isNaN(bruto)) return '';
    return formatearDioptria(bruto - distanciaObj.descuento);
  }, [retino.esf_oi, distanciaObj]);

  // Estado de completitud de las 5 tarjetas
  const estadoTarjetas = useMemo(() => {
    const tieneRxAnterior = Boolean(
      safeString(rxAnterior.esf_od).trim() || safeString(rxAnterior.esf_oi).trim()
    );
    const tieneRxActual = Boolean(
      safeString(paciente?.lenso_esf_od).trim() ||
        safeString(paciente?.lenso_esf_oi).trim() ||
        safeString(paciente?.lenso_avl_od).trim() ||
        safeString(paciente?.lenso_avl_oi).trim()
    );
    const tieneRxTotal = Boolean(
      safeString(rxTotal.esf_od).trim() || safeString(rxTotal.esf_oi).trim()
    );
    const tieneRetino = Boolean(
      safeString(retino.esf_od).trim() ||
        safeString(retino.esf_oi).trim() ||
        safeString(paciente?.auto_esf_od).trim() ||
        safeString(paciente?.auto_esf_oi).trim() ||
        safeString(retino.mem_od).trim() ||
        safeString(retino.mem_oi).trim()
    );
    const tieneQuera = Boolean(
      safeString(paciente?.k1_d_od).trim() ||
        safeString(paciente?.k2_d_od).trim() ||
        safeString(paciente?.k1_d_oi).trim() ||
        safeString(paciente?.k2_d_oi).trim() ||
        safeString(paciente?.ojo_dominante).trim()
    );

    return [
      {
        id: 'rx_anterior',
        titulo: 'RX anterior',
        completa: tieneRxAnterior,
        resumen: tieneRxAnterior
          ? `OD ${rxAnterior.esf_od || '0.00'} / OI ${rxAnterior.esf_oi || '0.00'}${rxAnterior.fecha ? ` (${rxAnterior.fecha})` : ''}`
          : 'Opcional · si tiene una receta previa',
      },
      {
        id: 'rx_actual',
        titulo: 'RX actual',
        completa: tieneRxActual,
        resumen: tieneRxActual
          ? `OD ${paciente.lenso_esf_od || '0.00'} ${paciente.lenso_cil_od || ''} · OI ${paciente.lenso_esf_oi || '0.00'} ${paciente.lenso_cil_oi || ''}`.trim()
          : 'Con los que vino hoy y lo que ve con ellos',
      },
      {
        id: 'rx_total',
        titulo: 'RX total',
        completa: tieneRxTotal,
        resumen: tieneRxTotal
          ? `OD ${rxTotal.esf_od || '0.00'} / OI ${rxTotal.esf_oi || '0.00'}`
          : 'Opcional · refracción subjetiva total',
      },
      {
        id: 'retinoscopia',
        titulo: 'Retinoscopía',
        completa: tieneRetino,
        resumen: tieneRetino
          ? `${retinoNetaOd || retinoNetaOi ? `Neta OD ${retinoNetaOd || '—'} · OI ${retinoNetaOi || '—'}` : 'AutoRef / MEM cargado'}`
          : 'Objetiva, autorrefractómetro y MEM',
      },
      {
        id: 'queratometria',
        titulo: 'Queratometría y ojo dominante',
        completa: tieneQuera,
        resumen: tieneQuera
          ? `${k1OdVal && k2OdVal ? `OD ${k1Od.toFixed(2)}/${k2Od.toFixed(2)}` : ''}${k1OiVal && k2OiVal ? ` · OI ${k1Oi.toFixed(2)}/${k2Oi.toFixed(2)}` : ''}${paciente?.ojo_dominante ? ` · Dom: ${paciente.ojo_dominante}` : ''}`
              .replace(/^\s*·\s*/, '') || 'Datos registrados'
          : 'Curvatura corneal K1 / K2 y dominancia',
      },
    ];
  }, [rxAnterior, paciente, rxTotal, retino, retinoNetaOd, retinoNetaOi, k1Od, k2Od, k1Oi, k2Oi, k1OdVal, k2OdVal, k1OiVal, k2OiVal]);

  const totalCompletas = estadoTarjetas.filter((t) => t.completa).length;

  const transponerPar = (esfStr, cilStr, ejeStr) => {
    const esf = parseFloat(esfStr);
    const cil = parseFloat(cilStr);
    const eje = parseInt(ejeStr, 10);
    if (Number.isNaN(esf) || Number.isNaN(cil) || Math.abs(cil) < 0.001) {
      return { esf: esfStr, cil: cilStr, eje: ejeStr };
    }
    return {
      esf: formatearDioptria(esf + cil),
      cil: formatearDioptria(-cil),
      eje: Number.isNaN(eje) ? '' : String(((eje + 90 - 1 + 180) % 180) + 1),
    };
  };

  const aplicarRetinoscopiaNetaARx = () => {
    const cambios = {};
    if (retinoNetaOd) cambios.esfera_od = retinoNetaOd;
    if (safeString(retino.cil_od).trim()) cambios.cilindro_od = retino.cil_od;
    if (safeString(retino.eje_od).trim()) cambios.eje_od = retino.eje_od;

    if (retinoNetaOi) cambios.esfera_oi = retinoNetaOi;
    if (safeString(retino.cil_oi).trim()) cambios.cilindro_oi = retino.cil_oi;
    if (safeString(retino.eje_oi).trim()) cambios.eje_oi = retino.eje_oi;

    const fragmentosNota = [];
    if (retinoNetaOd || retinoNetaOi) {
      fragmentosNota.push(
        `Retinoscopía neta (${distanciaObj.label}): OD ${retinoNetaOd || '—'} ${retino.cil_od || ''} × ${retino.eje_od || '—'}° / OI ${retinoNetaOi || '—'} ${retino.cil_oi || ''} × ${retino.eje_oi || '—'}° (${retino.reflejo})`
      );
    }
    if (retino.mem_od || retino.mem_oi) {
      fragmentosNota.push(`MEM: OD ${retino.mem_od || '—'} / OI ${retino.mem_oi || '—'}`);
    }

    if (fragmentosNota.length > 0) {
      const actual = safeString(paciente?.notas_clinicas).trim();
      const resumenTexto = fragmentosNota.join(' · ');
      if (!actual.includes(resumenTexto)) {
        cambios.notas_clinicas = actual ? `${actual} • ${resumenTexto}` : resumenTexto;
      }
    }

    if (Object.keys(cambios).length > 0 && typeof onAplicarVariosCampos === 'function') {
      onAplicarVariosCampos(cambios);
    }
    setModalActivo(null);
  };

  const guardarDetallesLenteActualEnNotas = () => {
    const partes = [
      detallesLenteActual.dip ? `DIP uso: ${detallesLenteActual.dip} mm` : '',
      detallesLenteActual.prisma ? `Prisma uso: ${detallesLenteActual.prisma}` : '',
      detallesLenteActual.material ? `Material uso: ${detallesLenteActual.material}` : '',
      detallesLenteActual.tratamiento ? `Tratamiento uso: ${detallesLenteActual.tratamiento}` : '',
      detallesLenteActual.diseno ? `Diseño uso: ${detallesLenteActual.diseno}` : '',
      detallesLenteActual.antiguedad ? `Antigüedad: ${detallesLenteActual.antiguedad}` : '',
    ].filter(Boolean);

    if (partes.length > 0) {
      const actual = safeString(paciente?.notas_clinicas).trim();
      const texto = `Lente en uso (${partes.join(', ')})`;
      if (!actual.includes(texto) && typeof onActualizarCampo === 'function') {
        onActualizarCampo('notas_clinicas', actual ? `${actual} • ${texto}` : texto);
      }
    }
    setModalActivo(null);
  };

  const evalMemOd = evaluarRangoMEM(retino.mem_od);
  const evalMemOi = evaluarRangoMEM(retino.mem_oi);

  return (
    <div className="space-y-3 pt-2">
      {/* Encabezado de las 5 tarjetas de apoyo */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-black text-slate-900">
          Lo que tiene y la medición objetiva — en el orden de la consulta
        </h4>
        <span className="text-xs font-bold text-slate-500">
          {totalCompletas} de 5 con datos
        </span>
      </div>

      {/* Rejilla de 5 tarjetas clicables */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {estadoTarjetas.map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={() => setModalActivo(card.id)}
            className={`text-left p-3.5 rounded-2xl border transition flex flex-col justify-between gap-2 hover:shadow-sm ${
              card.completa
                ? 'bg-teal-50/40 border-teal-300 hover:border-teal-500'
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="font-black text-xs sm:text-sm text-slate-900 leading-snug">
                {card.titulo}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                  card.completa
                    ? 'bg-emerald-100 text-emerald-900'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {card.completa ? 'Completa' : 'Falta'}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 line-clamp-2">{card.resumen}</p>
          </button>
        ))}
      </div>

      {/* MODAL 1: RX ANTERIOR */}
      {modalActivo === 'rx_anterior' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="RX anterior"
          onClick={() => setModalActivo(null)}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900">RX anterior</h3>
                <p className="text-xs text-slate-500">
                  Receta histórica previa del paciente para comparar evolución refractiva.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalActivo(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700"
              >
                Listo
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setRxAnterior((prev) => ({
                      ...prev,
                      esf_oi: prev.esf_od,
                      cil_oi: prev.cil_od,
                      eje_oi: prev.eje_od,
                      add_oi: prev.add_od,
                    }))
                  }
                  className="px-3 py-1 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 font-bold text-slate-800"
                >
                  OI = OD
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setRxAnterior((prev) => {
                      const tOd = transponerPar(prev.esf_od, prev.cil_od, prev.eje_od);
                      const tOi = transponerPar(prev.esf_oi, prev.cil_oi, prev.eje_oi);
                      return {
                        ...prev,
                        esf_od: tOd.esf, cil_od: tOd.cil, eje_od: tOd.eje,
                        esf_oi: tOi.esf, cil_oi: tOi.cil, eje_oi: tOi.eje,
                      };
                    })
                  }
                  className="px-3 py-1 rounded-lg border border-teal-300 bg-teal-50 hover:bg-teal-100 font-bold text-teal-900"
                >
                  Transponer
                </button>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-center border-collapse">
                  <thead className="bg-slate-50 border-b text-[11px] text-slate-600 uppercase">
                    <tr>
                      <th className="p-2 border-r w-12">Ojo</th>
                      <th className="p-2 border-r">ESF</th>
                      <th className="p-2 border-r">CIL</th>
                      <th className="p-2 border-r">EJE</th>
                      <th className="p-2">ADD</th>
                    </tr>
                  </thead>
                  <tbody>
                    {['od', 'oi'].map((ojo) => (
                      <tr key={ojo} className={ojo === 'od' ? 'border-b' : ''}>
                        <td className="p-2 border-r font-black bg-slate-50 uppercase">{ojo}</td>
                        {['esf', 'cil', 'eje', 'add'].map((col) => (
                          <td key={col} className="border-r last:border-r-0 p-0">
                            <input
                              type="text"
                              aria-label={`RX anterior ${col} ${ojo}`}
                              value={rxAnterior[`${col}_${ojo}`]}
                              onChange={(e) =>
                                setRxAnterior((prev) => ({
                                  ...prev,
                                  [`${col}_${ojo}`]: e.target.value,
                                }))
                              }
                              className="w-full p-2.5 text-center font-bold text-slate-900 outline-none focus:bg-teal-50"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="max-w-xs">
                <label htmlFor="rx-ant-fecha" className="block font-bold text-slate-700 mb-1">
                  Fecha del RX anterior
                </label>
                <input
                  id="rx-ant-fecha"
                  type="date"
                  value={rxAnterior.fecha}
                  onChange={(e) => setRxAnterior((prev) => ({ ...prev, fecha: e.target.value }))}
                  className="w-full p-2 rounded-xl border border-slate-300 bg-slate-50 font-semibold text-slate-900"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: RX ACTUAL (LENTES EN USO) */}
      {modalActivo === 'rx_actual' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="RX actual"
          onClick={() => setModalActivo(null)}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden my-auto"
          >
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  RX actual (lentes con los que vino hoy)
                </h3>
                <p className="text-xs text-slate-500">
                  Lensometría en uso, agudeza visual con esos lentes y características físicas de las lunas.
                </p>
              </div>
              <button
                type="button"
                onClick={guardarDetallesLenteActualEnNotas}
                className="px-4 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold"
              >
                Guardar y cerrar
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onAplicarVariosCampos?.({
                      lenso_esf_oi: paciente?.lenso_esf_od || '',
                      lenso_cil_oi: paciente?.lenso_cil_od || '',
                      lenso_eje_oi: paciente?.lenso_eje_od || '',
                      lenso_add_oi: paciente?.lenso_add_od || '',
                    })
                  }
                  className="px-3 py-1 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 font-bold text-slate-800"
                >
                  OI = OD
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const tOd = transponerPar(
                      paciente?.lenso_esf_od,
                      paciente?.lenso_cil_od,
                      paciente?.lenso_eje_od
                    );
                    const tOi = transponerPar(
                      paciente?.lenso_esf_oi,
                      paciente?.lenso_cil_oi,
                      paciente?.lenso_eje_oi
                    );
                    onAplicarVariosCampos?.({
                      lenso_esf_od: tOd.esf,
                      lenso_cil_od: tOd.cil,
                      lenso_eje_od: tOd.eje,
                      lenso_esf_oi: tOi.esf,
                      lenso_cil_oi: tOi.cil,
                      lenso_eje_oi: tOi.eje,
                    });
                  }}
                  className="px-3 py-1 rounded-lg border border-teal-300 bg-teal-50 hover:bg-teal-100 font-bold text-teal-900"
                >
                  Transponer
                </button>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-center border-collapse">
                  <thead className="bg-slate-50 border-b text-[11px] text-slate-600 uppercase">
                    <tr>
                      <th className="p-2 border-r w-12">Ojo</th>
                      <th className="p-2 border-r">ESF</th>
                      <th className="p-2 border-r">CIL</th>
                      <th className="p-2 border-r">EJE</th>
                      <th className="p-2 border-r">ADD</th>
                      <th className="p-2 border-r text-blue-800">AV Lejos</th>
                      <th className="p-2 text-blue-800">AV Cerca</th>
                    </tr>
                  </thead>
                  <tbody>
                    {['od', 'oi'].map((ojo) => (
                      <tr key={ojo} className={ojo === 'od' ? 'border-b' : ''}>
                        <td className="p-2 border-r font-black bg-slate-50 uppercase">{ojo}</td>
                        {['esf', 'cil', 'eje', 'add', 'avl', 'avc'].map((col) => {
                          const campo = `lenso_${col}_${ojo}`;
                          return (
                            <td key={col} className="border-r last:border-r-0 p-0">
                              <input
                                type="text"
                                aria-label={`RX actual ${col} ${ojo}`}
                                value={safeString(paciente?.[campo])}
                                onChange={(e) => onActualizarCampo?.(campo, e.target.value)}
                                className="w-full p-2.5 text-center font-bold text-slate-900 outline-none focus:bg-teal-50"
                              />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-3">
                <p className="font-black text-slate-800">Del lente que usa</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">DIP (mm)</label>
                    <input
                      type="text"
                      placeholder="Ej: 62 o 31/31"
                      value={detallesLenteActual.dip}
                      onChange={(e) =>
                        setDetallesLenteActual((prev) => ({ ...prev, dip: e.target.value }))
                      }
                      className="w-full p-2 rounded-xl border border-slate-300 bg-slate-50 font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Prisma</label>
                    <input
                      type="text"
                      placeholder="Ej: 1.5 Δ Base Nasal"
                      value={detallesLenteActual.prisma}
                      onChange={(e) =>
                        setDetallesLenteActual((prev) => ({ ...prev, prisma: e.target.value }))
                      }
                      className="w-full p-2 rounded-xl border border-slate-300 bg-slate-50 font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Material</label>
                    <select
                      value={detallesLenteActual.material}
                      onChange={(e) =>
                        setDetallesLenteActual((prev) => ({ ...prev, material: e.target.value }))
                      }
                      className="w-full p-2 rounded-xl border border-slate-300 bg-slate-50 font-semibold"
                    >
                      <option value="">— Seleccionar —</option>
                      {MATERIALES_LENTE.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Filtro / Tratamiento</label>
                    <select
                      value={detallesLenteActual.tratamiento}
                      onChange={(e) =>
                        setDetallesLenteActual((prev) => ({ ...prev, tratamiento: e.target.value }))
                      }
                      className="w-full p-2 rounded-xl border border-slate-300 bg-slate-50 font-semibold"
                    >
                      <option value="">— Seleccionar —</option>
                      {TRATAMIENTOS_LENTE.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Diseño</label>
                    <select
                      value={detallesLenteActual.diseno}
                      onChange={(e) =>
                        setDetallesLenteActual((prev) => ({ ...prev, diseno: e.target.value }))
                      }
                      className="w-full p-2 rounded-xl border border-slate-300 bg-slate-50 font-semibold"
                    >
                      <option value="">— Seleccionar —</option>
                      {DISENOS_LENTE.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Antigüedad</label>
                    <select
                      value={detallesLenteActual.antiguedad}
                      onChange={(e) =>
                        setDetallesLenteActual((prev) => ({ ...prev, antiguedad: e.target.value }))
                      }
                      className="w-full p-2 rounded-xl border border-slate-300 bg-slate-50 font-semibold"
                    >
                      <option value="">— Seleccionar —</option>
                      {ANTIGUEDADES_LENTE.map((a) => (
                        <option key={a} value={a}>
                          {a}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: RX TOTAL */}
      {modalActivo === 'rx_total' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="RX total"
          onClick={() => setModalActivo(null)}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  RX total (refracción subjetiva total)
                </h3>
                <p className="text-xs text-slate-500">
                  Valor refractivo total antes de cualquier hipocorrección o ajuste de adaptación.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onAplicarVariosCampos?.({
                      esfera_od: rxTotal.esf_od || paciente?.esfera_od,
                      cilindro_od: rxTotal.cil_od || paciente?.cilindro_od,
                      eje_od: rxTotal.eje_od || paciente?.eje_od,
                      adicion_od: rxTotal.add_od || paciente?.adicion_od,
                      esfera_oi: rxTotal.esf_oi || paciente?.esfera_oi,
                      cilindro_oi: rxTotal.cil_oi || paciente?.cilindro_oi,
                      eje_oi: rxTotal.eje_oi || paciente?.eje_oi,
                      adicion_oi: rxTotal.add_oi || paciente?.adicion_oi,
                    });
                    setModalActivo(null);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold"
                >
                  Copiar a RX final
                </button>
                <button
                  type="button"
                  onClick={() => setModalActivo(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700"
                >
                  Cerrar
                </button>
              </div>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-center border-collapse">
                  <thead className="bg-slate-50 border-b text-[11px] text-slate-600 uppercase">
                    <tr>
                      <th className="p-2 border-r w-12">Ojo</th>
                      <th className="p-2 border-r">ESF</th>
                      <th className="p-2 border-r">CIL</th>
                      <th className="p-2 border-r">EJE</th>
                      <th className="p-2">ADD</th>
                    </tr>
                  </thead>
                  <tbody>
                    {['od', 'oi'].map((ojo) => (
                      <tr key={ojo} className={ojo === 'od' ? 'border-b' : ''}>
                        <td className="p-2 border-r font-black bg-slate-50 uppercase">{ojo}</td>
                        {['esf', 'cil', 'eje', 'add'].map((col) => (
                          <td key={col} className="border-r last:border-r-0 p-0">
                            <input
                              type="text"
                              aria-label={`RX total ${col} ${ojo}`}
                              value={rxTotal[`${col}_${ojo}`]}
                              onChange={(e) =>
                                setRxTotal((prev) => ({
                                  ...prev,
                                  [`${col}_${ojo}`]: e.target.value,
                                }))
                              }
                              className="w-full p-2.5 text-center font-bold text-slate-900 outline-none focus:bg-teal-50"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: RETINOSCOPÍA, AUTORREFRACTÓMETRO Y MEM */}
      {modalActivo === 'retinoscopia' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Retinoscopía"
          onClick={() => setModalActivo(null)}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden my-auto"
          >
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  Retinoscopía, Autorrefractómetro y MEM
                </h3>
                <p className="text-xs text-slate-500">
                  Descuento automático por distancia de trabajo y evaluación dinámica MEM (rango normal: +0.25 a +0.75 D).
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={aplicarRetinoscopiaNetaARx}
                  className="px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold"
                >
                  Aplicar esfera neta a RX
                </button>
                <button
                  type="button"
                  onClick={() => setModalActivo(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700"
                >
                  Cerrar
                </button>
              </div>
            </div>

            <div className="p-5 space-y-5 text-xs">
              {/* 1. Retinoscopía Estática */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <span className="font-black text-slate-900">1. Retinoscopía estática (bruta → neta)</span>
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-slate-500 font-semibold mr-1">Distancia:</span>
                    {DISTANCIAS_TRABAJO.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setRetino((prev) => ({ ...prev, distanciaId: d.id }))}
                        className={`px-2.5 py-1 rounded-lg font-bold border ${
                          retino.distanciaId === d.id
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {d.label} (−{d.descuento.toFixed(2)})
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-center border-collapse">
                    <thead className="bg-slate-50 border-b text-[11px] text-slate-600 uppercase">
                      <tr>
                        <th className="p-2 border-r w-12">Ojo</th>
                        <th className="p-2 border-r">ESF Bruta</th>
                        <th className="p-2 border-r bg-teal-50 text-teal-900">ESF Neta</th>
                        <th className="p-2 border-r">CIL</th>
                        <th className="p-2">EJE</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        { ojo: 'od', neta: retinoNetaOd },
                        { ojo: 'oi', neta: retinoNetaOi },
                      ].map(({ ojo, neta }) => (
                        <tr key={ojo} className={ojo === 'od' ? 'border-b' : ''}>
                          <td className="p-2 border-r font-black bg-slate-50 uppercase">{ojo}</td>
                          <td className="border-r p-0">
                            <input
                              type="text"
                              placeholder="-2.00"
                              value={retino[`esf_${ojo}`]}
                              onChange={(e) =>
                                setRetino((prev) => ({ ...prev, [`esf_${ojo}`]: e.target.value }))
                              }
                              className="w-full p-2 text-center font-bold text-slate-900 outline-none focus:bg-blue-50"
                            />
                          </td>
                          <td className="border-r p-2 bg-teal-50/60 font-mono font-black text-teal-950">
                            {neta || '—'}
                          </td>
                          <td className="border-r p-0">
                            <input
                              type="text"
                              placeholder="-0.75"
                              value={retino[`cil_${ojo}`]}
                              onChange={(e) =>
                                setRetino((prev) => ({ ...prev, [`cil_${ojo}`]: e.target.value }))
                              }
                              className="w-full p-2 text-center font-bold text-slate-900 outline-none focus:bg-blue-50"
                            />
                          </td>
                          <td className="p-0">
                            <input
                              type="text"
                              placeholder="180"
                              value={retino[`eje_${ojo}`]}
                              onChange={(e) =>
                                setRetino((prev) => ({ ...prev, [`eje_${ojo}`]: e.target.value }))
                              }
                              className="w-full p-2 text-center font-bold text-slate-900 outline-none focus:bg-blue-50"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-slate-600 mr-1">Reflejo:</span>
                  {CUALIDADES_REFLEJO.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setRetino((prev) => ({ ...prev, reflejo: c }))}
                      className={`px-2.5 py-1 rounded-full font-bold border ${
                        retino.reflejo === c
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Autorrefractómetro */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <span className="font-black text-slate-900 block">2. Autorrefractómetro</span>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-center border-collapse">
                    <thead className="bg-slate-50 border-b text-[11px] text-slate-600 uppercase">
                      <tr>
                        <th className="p-2 border-r w-12">Ojo</th>
                        <th className="p-2 border-r">ESF (SPH)</th>
                        <th className="p-2 border-r">CIL (CYL)</th>
                        <th className="p-2">EJE (AX)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {['od', 'oi'].map((ojo) => (
                        <tr key={ojo} className={ojo === 'od' ? 'border-b' : ''}>
                          <td className="p-2 border-r font-black bg-slate-50 uppercase">{ojo}</td>
                          {['esf', 'cil', 'eje'].map((col) => {
                            const campo = `auto_${col}_${ojo}`;
                            return (
                              <td key={col} className="border-r last:border-r-0 p-0">
                                <input
                                  type="text"
                                  value={safeString(paciente?.[campo])}
                                  onChange={(e) => onActualizarCampo?.(campo, e.target.value)}
                                  className="w-full p-2 text-center font-bold text-slate-900 outline-none focus:bg-teal-50"
                                />
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 3. MEM (Retinoscopía dinámica) */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <span className="font-black text-slate-900">
                    3. MEM (retinoscopía dinámica a 40 cm)
                  </span>
                  <span className="text-[11px] font-bold text-teal-800 bg-teal-50 px-2.5 py-0.5 rounded-full border border-teal-200">
                    Rango normal: +0.25 a +0.75 D
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { ojo: 'od', label: 'Ojo Derecho (OD)', evaluacion: evalMemOd },
                    { ojo: 'oi', label: 'Ojo Izquierdo (OI)', evaluacion: evalMemOi },
                  ].map(({ ojo, label, evaluacion }) => (
                    <div
                      key={ojo}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2"
                    >
                      <div className="flex justify-between items-center">
                        <span className="font-black text-slate-800">{label}</span>
                        <select
                          aria-label={`MEM ${label}`}
                          value={retino[`mem_${ojo}`]}
                          onChange={(e) =>
                            setRetino((prev) => ({ ...prev, [`mem_${ojo}`]: e.target.value }))
                          }
                          className="p-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold text-slate-900"
                        >
                          <option value="">— Sin medir —</option>
                          {OPCIONES_MEM.map((v) => (
                            <option key={v} value={v}>
                              {v} D
                            </option>
                          ))}
                        </select>
                      </div>
                      {evaluacion && (
                        <p
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-lg ${
                            evaluacion.normal
                              ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                              : 'bg-amber-50 text-amber-950 border border-amber-300'
                          }`}
                        >
                          {evaluacion.texto}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: QUERATOMETRÍA Y OJO DOMINANTE */}
      {modalActivo === 'queratometria' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Queratometría y ojo dominante"
          onClick={() => setModalActivo(null)}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden my-auto"
          >
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  Queratometría y ojo dominante
                </h3>
                <p className="text-xs text-slate-500">
                  Rango corneal normal: 41.00 a 46.00 D · Astigmatismo corneal fisiológico: 0.00 a 1.00 D.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalActivo(null)}
                className="px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold"
              >
                Listo
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {(kAltaOd || kAltaOi || kPlanaOd || kPlanaOi) && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 font-bold">
                  {(kAltaOd || kAltaOi) && (
                    <p>
                      ⚠️ K &gt; {LIMITE_QUERATOMETRIA.toFixed(2)} D en{' '}
                      {kAltaOd && kAltaOi ? 'OD y OI' : kAltaOd ? 'OD' : 'OI'} — sospecha de ectasia corneal / queratocono.
                    </p>
                  )}
                  {(kPlanaOd || kPlanaOi) && (
                    <p>
                      ℹ️ K &lt; 40.00 D en {kPlanaOd && kPlanaOi ? 'OD y OI' : kPlanaOd ? 'OD' : 'OI'} — córnea plana (descartar antecedente de cirugía refractiva).
                    </p>
                  )}
                </div>
              )}

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-center border-collapse">
                  <thead className="bg-slate-50 border-b text-[11px] text-slate-600 uppercase">
                    <tr>
                      <th className="p-2 border-r w-12">Ojo</th>
                      <th className="p-2 border-r">K1 (plano D)</th>
                      <th className="p-2 border-r bg-slate-50">Radio K1</th>
                      <th className="p-2 border-r">K2 (curvo D)</th>
                      <th className="p-2 border-r bg-slate-50">Radio K2</th>
                      <th className="p-2 border-r">Eje K1 (°)</th>
                      <th className="p-2 bg-teal-50 text-teal-900">Ast. Corneal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      {
                        ojo: 'od',
                        k1Val: k1OdVal,
                        k2Val: k2OdVal,
                        k1Num: k1Od,
                        k2Num: k2Od,
                        ast: astOd,
                      },
                      {
                        ojo: 'oi',
                        k1Val: k1OiVal,
                        k2Val: k2OiVal,
                        k1Num: k1Oi,
                        k2Num: k2Oi,
                        ast: astOi,
                      },
                    ].map(({ ojo, k1Val, k2Val, k1Num, k2Num, ast }) => (
                      <tr key={ojo} className={ojo === 'od' ? 'border-b' : ''}>
                        <td className="p-2 border-r font-black bg-slate-50 uppercase">{ojo}</td>
                        <td className="border-r p-0">
                          <input
                            type="text"
                            placeholder="43.50"
                            value={safeString(paciente?.[`k1_d_${ojo}`])}
                            onChange={(e) => onActualizarCampo?.(`k1_d_${ojo}`, e.target.value)}
                            className="w-full p-2 text-center font-bold text-slate-900 outline-none focus:bg-teal-50"
                          />
                        </td>
                        <td className="border-r p-2 bg-slate-50 font-mono text-slate-600">
                          {k1Val ? `${(337.5 / k1Num).toFixed(2)} mm` : '—'}
                        </td>
                        <td className="border-r p-0">
                          <input
                            type="text"
                            placeholder="44.25"
                            value={safeString(paciente?.[`k2_d_${ojo}`])}
                            onChange={(e) => onActualizarCampo?.(`k2_d_${ojo}`, e.target.value)}
                            className="w-full p-2 text-center font-bold text-slate-900 outline-none focus:bg-teal-50"
                          />
                        </td>
                        <td className="border-r p-2 bg-slate-50 font-mono text-slate-600">
                          {k2Val ? `${(337.5 / k2Num).toFixed(2)} mm` : '—'}
                        </td>
                        <td className="border-r p-0">
                          <input
                            type="text"
                            placeholder="180"
                            value={safeString(paciente?.[`eje_k1_${ojo}`])}
                            onChange={(e) => onActualizarCampo?.(`eje_k1_${ojo}`, e.target.value)}
                            className="w-full p-2 text-center font-bold text-slate-900 outline-none focus:bg-teal-50"
                          />
                        </td>
                        <td className="p-2 bg-teal-50/60 font-mono font-black text-teal-950">
                          {ast ? `${ast} D` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <span className="font-black text-slate-800">Ojo dominante:</span>
                <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
                  {[
                    { id: 'OD', label: 'Derecho (OD)' },
                    { id: 'OI', label: 'Izquierdo (OI)' },
                  ].map((op) => (
                    <button
                      key={op.id}
                      type="button"
                      onClick={() => onActualizarCampo?.('ojo_dominante', op.id)}
                      className={`px-4 py-1.5 rounded-lg font-bold text-xs transition ${
                        safeString(paciente?.ojo_dominante).toUpperCase() === op.id
                          ? 'bg-teal-700 text-white'
                          : 'text-slate-700 hover:text-slate-950'
                      }`}
                    >
                      {op.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}