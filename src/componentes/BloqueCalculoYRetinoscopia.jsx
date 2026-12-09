import { useMemo, useState } from 'react';
import { safeString } from '../utilidades.js';

const DISTANCIAS_TRABAJO = [
  { id: '40', label: '40 cm', dioptrias: 2.5 },
  { id: '50', label: '50 cm', dioptrias: 2.0 },
  { id: '57', label: '57 cm', dioptrias: 1.75 },
  { id: '67', label: '67 cm', dioptrias: 1.5 },
  { id: '100', label: '1 m', dioptrias: 1.0 },
];

const NOTAS_RETINOSCOPIA = [
  'Reflejo estable',
  'Reflejo tenue',
  'Poca colaboración',
  'Con cicloplejia',
];

const OPCIONES_MEM = ['-0.25', '0.00', '+0.25', '+0.50', '+0.75', '+1.00', '+1.25'];

const BASES_PRISMA = ['UP', 'DOWN', 'IN', 'OUT'];

const formatearDioptria = (num) => {
  if (Number.isNaN(num)) return '';
  if (Math.abs(num) < 0.001) return '0.00';
  return `${num > 0 ? '+' : ''}${num.toFixed(2)}`;
};

const redondearCuarto = (valor) => Math.round(valor * 4) / 4;

const compensarVertice = (dioptria, distanciaMm = 12) => {
  if (Number.isNaN(dioptria) || Math.abs(dioptria) < 4.0) return dioptria;
  const dMetros = distanciaMm / 1000;
  const compensada = dioptria / (1 - dMetros * dioptria);
  return redondearCuarto(compensada);
};

const calcularLenteContactoOjo = (esfStr, cilStr, ejeStr) => {
  const esf = parseFloat(esfStr);
  const cil = parseFloat(cilStr);
  const eje = safeString(ejeStr).trim();

  if (Number.isNaN(esf) && Number.isNaN(cil)) {
    return { esf: '—', cil: '—', eje: '—', compensado: false };
  }

  const esfBase = Number.isNaN(esf) ? 0 : esf;
  const cilBase = Number.isNaN(cil) ? 0 : cil;

  const mer1 = compensarVertice(esfBase);
  const mer2 = compensarVertice(esfBase + cilBase);
  const nuevoCil = redondearCuarto(mer2 - mer1);
  const compensado =
    Math.abs(mer1 - esfBase) >= 0.01 || Math.abs(nuevoCil - cilBase) >= 0.01;

  return {
    esf: formatearDioptria(mer1),
    cil: Math.abs(nuevoCil) < 0.001 ? '0.00' : formatearDioptria(nuevoCil),
    eje: Math.abs(nuevoCil) < 0.001 ? '—' : eje || '—',
    compensado,
  };
};

const interpretarMEM = (valorStr) => {
  const limpio = safeString(valorStr).trim();
  if (!limpio) return null;
  const num = parseFloat(limpio);
  if (Number.isNaN(num)) return null;
  if (num >= 0.25 && num <= 0.75) {
    return { texto: 'Normal (+0.25 a +0.75 D)', tono: 'emerald' };
  }
  if (num >= 1.0) {
    return { texto: 'Retraso alto (posible insuficiencia acomodativa)', tono: 'rose' };
  }
  return { texto: 'Adelanto (posible exceso acomodativo)', tono: 'rose' };
};

export default function BloqueCalculoYRetinoscopia({
  paciente = {},
  onAplicarRetinoscopia,
  onActualizarCampo,
}) {
  const [abierto, setAbierto] = useState(true);
  const [distanciaId, setDistanciaId] = useState('57');
  const [retino, setRetino] = useState({
    esf_od: '',
    cil_od: '',
    eje_od: '',
    esf_oi: '',
    cil_oi: '',
    eje_oi: '',
    nota: 'Reflejo estable',
  });
  const [mem, setMem] = useState({ od: '', oi: '' });
  const [prisma, setPrisma] = useState({
    valor_od: '',
    base_od: 'IN',
    valor_oi: '',
    base_oi: 'IN',
  });
  const [ojoDominante, setOjoDominante] = useState(
    safeString(paciente?.ojo_dominante).trim()
  );

  const distanciaObj = useMemo(
    () => DISTANCIAS_TRABAJO.find((d) => d.id === distanciaId) || DISTANCIAS_TRABAJO[2],
    [distanciaId]
  );

  const graduaciones = useMemo(() => {
    const construirOjo = (ojo) => {
      const esf = parseFloat(paciente?.[`esfera_${ojo}`]);
      const cil = parseFloat(paciente?.[`cilindro_${ojo}`]);
      const eje = safeString(paciente?.[`eje_${ojo}`]).trim() || '—';
      const add = parseFloat(paciente?.[`adicion_${ojo}`]);

      const tieneEsf = !Number.isNaN(esf);
      const tieneCil = !Number.isNaN(cil);
      const tieneAdd = !Number.isNaN(add) && Math.abs(add) > 0.001;

      const esfLejos = tieneEsf ? formatearDioptria(esf) : '—';
      const cilFmt = tieneCil ? formatearDioptria(cil) : '—';
      const esfCerca = tieneEsf
        ? formatearDioptria(esf + (tieneAdd ? add : 0))
        : tieneAdd
        ? formatearDioptria(add)
        : '—';

      return {
        lejos: `${esfLejos} ${cilFmt !== '—' ? cilFmt : ''} ${eje !== '—' ? `x ${eje}°` : ''}`.trim(),
        cerca: `${esfCerca} ${cilFmt !== '—' ? cilFmt : ''} ${eje !== '—' ? `x ${eje}°` : ''}`.trim(),
        bifocal: `${esfLejos} ${cilFmt !== '—' ? cilFmt : ''} ${eje !== '—' ? `x ${eje}°` : ''} | ADD ${
          tieneAdd ? formatearDioptria(add) : '—'
        }`.trim(),
        contacto: calcularLenteContactoOjo(
          paciente?.[`esfera_${ojo}`],
          paciente?.[`cilindro_${ojo}`],
          paciente?.[`eje_${ojo}`]
        ),
      };
    };

    return {
      od: construirOjo('od'),
      oi: construirOjo('oi'),
    };
  }, [paciente]);

  const retinoNeta = useMemo(() => {
    const calcularOjo = (ojo) => {
      const bruta = parseFloat(retino[`esf_${ojo}`]);
      if (Number.isNaN(bruta)) return '';
      return formatearDioptria(bruta - distanciaObj.dioptrias);
    };
    return {
      od: calcularOjo('od'),
      oi: calcularOjo('oi'),
    };
  }, [retino, distanciaObj]);

  const pasarNetoARx = () => {
    if (typeof onAplicarRetinoscopia !== 'function') return;
    onAplicarRetinoscopia({
      esfera_od: retinoNeta.od || safeString(paciente?.esfera_od),
      cilindro_od: safeString(retino.cil_od).trim() || safeString(paciente?.cilindro_od),
      eje_od: safeString(retino.eje_od).trim() || safeString(paciente?.eje_od),
      esfera_oi: retinoNeta.oi || safeString(paciente?.esfera_oi),
      cilindro_oi: safeString(retino.cil_oi).trim() || safeString(paciente?.cilindro_oi),
      eje_oi: safeString(retino.eje_oi).trim() || safeString(paciente?.eje_oi),
    });
  };

  const cambiarOjoDominante = (ojo) => {
    const siguiente = ojoDominante === ojo ? '' : ojo;
    setOjoDominante(siguiente);
    if (typeof onActualizarCampo === 'function') {
      onActualizarCampo('ojo_dominante', siguiente);
    }
  };

  const actualizarPrisma = (campo, valor) => {
    const actualizado = { ...prisma, [campo]: valor };
    setPrisma(actualizado);
    if (typeof onActualizarCampo === 'function') {
      const resumenOD = actualizado.valor_od ? `OD ${actualizado.valor_od}Δ ${actualizado.base_od}` : '';
      const resumenOI = actualizado.valor_oi ? `OI ${actualizado.valor_oi}Δ ${actualizado.base_oi}` : '';
      onActualizarCampo('prisma_rx', [resumenOD, resumenOI].filter(Boolean).join(' · '));
    }
  };

  const interpMemOD = interpretarMEM(mem.od);
  const interpMemOI = interpretarMEM(mem.oi);

  return (
    <div className="border border-slate-200 rounded-2xl bg-slate-50/70 overflow-hidden">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        className="w-full px-4 py-3 bg-slate-100/80 hover:bg-slate-100 flex items-center justify-between text-left transition-colors"
      >
        <div>
          <span className="text-xs sm:text-sm font-black text-slate-900">
            🧮 Graduación Calculada, Retinoscopia, MEM y Ojo Dominante
          </span>
          <span className="block text-[11px] text-slate-500">
            Cálculo automático lejos/cerca/bifocal/lente de contacto, compensación de distancia de trabajo y prisma
          </span>
        </div>
        <span className="text-xs font-bold text-teal-800 px-2.5 py-1 rounded-lg bg-white border border-slate-200">
          {abierto ? 'Ocultar' : 'Mostrar'}
        </span>
      </button>

      {abierto && (
        <div className="p-4 space-y-5">
          {/* 4 tarjetas de graduacion calculada */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <h4 className="text-xs font-black uppercase tracking-wide text-slate-700">
                Graduación calculada en tiempo real
              </h4>
              <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                Sincronizada con la medición
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1 shadow-2xs">
                <span className="text-[11px] font-bold text-slate-500 block">Lente de visión lejana</span>
                <p className="text-slate-900 font-semibold">
                  <strong>OD:</strong> {graduaciones.od.lejos}
                </p>
                <p className="text-slate-900 font-semibold">
                  <strong>OI:</strong> {graduaciones.oi.lejos}
                </p>
              </div>

              <div className="bg-white border border-teal-200 rounded-xl p-3 space-y-1 shadow-2xs">
                <span className="text-[11px] font-bold text-teal-800 block">Lente de visión cercana</span>
                <p className="text-slate-900 font-semibold">
                  <strong>OD:</strong> {graduaciones.od.cerca}
                </p>
                <p className="text-slate-900 font-semibold">
                  <strong>OI:</strong> {graduaciones.oi.cerca}
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1 shadow-2xs">
                <span className="text-[11px] font-bold text-indigo-800 block">Bifocal / progresivo</span>
                <p className="text-slate-900 font-semibold">
                  <strong>OD:</strong> {graduaciones.od.bifocal}
                </p>
                <p className="text-slate-900 font-semibold">
                  <strong>OI:</strong> {graduaciones.oi.bifocal}
                </p>
              </div>

              <div className="bg-white border border-blue-200 rounded-xl p-3 space-y-1 shadow-2xs">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold text-blue-800">Lente de contacto</span>
                  {(graduaciones.od.contacto.compensado || graduaciones.oi.contacto.compensado) && (
                    <span className="text-[10px] font-bold bg-blue-50 text-blue-800 px-1.5 py-0.5 rounded">
                      Vértice 12 mm
                    </span>
                  )}
                </div>
                <p className="text-slate-900 font-semibold">
                  <strong>OD:</strong> {graduaciones.od.contacto.esf}{' '}
                  {graduaciones.od.contacto.cil !== '0.00' && graduaciones.od.contacto.cil !== '—'
                    ? `${graduaciones.od.contacto.cil} x ${graduaciones.od.contacto.eje}°`
                    : ''}
                </p>
                <p className="text-slate-900 font-semibold">
                  <strong>OI:</strong> {graduaciones.oi.contacto.esf}{' '}
                  {graduaciones.oi.contacto.cil !== '0.00' && graduaciones.oi.contacto.cil !== '—'
                    ? `${graduaciones.oi.contacto.cil} x ${graduaciones.oi.contacto.eje}°`
                    : ''}
                </p>
              </div>
            </div>
          </div>

          {/* Retinoscopia + MEM + Prisma y Ojo Dominante */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
            {/* Retinoscopia */}
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h5 className="font-black text-slate-900">🔦 Retinoscopia y distancia de trabajo</h5>
                <button
                  type="button"
                  onClick={pasarNetoARx}
                  className="px-2.5 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-bold text-[11px]"
                >
                  Pasar neto a Rx
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-600 font-semibold mr-1">Distancia:</span>
                {DISTANCIAS_TRABAJO.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDistanciaId(d.id)}
                    className={`px-2.5 py-1 rounded-lg font-bold border ${
                      distanciaId === d.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-teal-800 font-medium">
                Se descuentan <strong>{distanciaObj.dioptrias.toFixed(2)} D</strong> de la esfera bruta en el cálculo.
              </p>

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-center border-collapse">
                  <thead className="bg-slate-50 text-slate-700 border-b">
                    <tr>
                      <th className="p-1.5 border-r w-10">Ojo</th>
                      <th className="p-1.5 border-r">ESF bruta</th>
                      <th className="p-1.5 border-r">CIL</th>
                      <th className="p-1.5 border-r">EJE</th>
                      <th className="p-1.5 bg-teal-50 text-teal-900">ESF neta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {['od', 'oi'].map((ojo) => (
                      <tr key={ojo} className={ojo === 'od' ? 'border-b' : ''}>
                        <td className="p-1.5 border-r font-extrabold bg-slate-50 uppercase">{ojo}</td>
                        <td className="p-0 border-r">
                          <input
                            type="text"
                            aria-label={`Retinoscopia esfera bruta ${ojo.toUpperCase()}`}
                            value={retino[`esf_${ojo}`]}
                            onChange={(e) => setRetino((p) => ({ ...p, [`esf_${ojo}`]: e.target.value }))}
                            placeholder="+1.50"
                            className="w-full p-1.5 text-center outline-none focus:bg-blue-50 text-slate-900 font-semibold"
                          />
                        </td>
                        <td className="p-0 border-r">
                          <input
                            type="text"
                            aria-label={`Retinoscopia cilindro ${ojo.toUpperCase()}`}
                            value={retino[`cil_${ojo}`]}
                            onChange={(e) => setRetino((p) => ({ ...p, [`cil_${ojo}`]: e.target.value }))}
                            placeholder="-0.50"
                            className="w-full p-1.5 text-center outline-none focus:bg-blue-50 text-slate-900 font-semibold"
                          />
                        </td>
                        <td className="p-0 border-r">
                          <input
                            type="text"
                            aria-label={`Retinoscopia eje ${ojo.toUpperCase()}`}
                            value={retino[`eje_${ojo}`]}
                            onChange={(e) => setRetino((p) => ({ ...p, [`eje_${ojo}`]: e.target.value }))}
                            placeholder="180"
                            className="w-full p-1.5 text-center outline-none focus:bg-blue-50 text-slate-900"
                          />
                        </td>
                        <td className="p-1.5 bg-teal-50/60 font-black text-teal-900">
                          {retinoNeta[ojo] || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-600 font-semibold">Reflejo:</span>
                {NOTAS_RETINOSCOPIA.map((nota) => (
                  <button
                    key={nota}
                    type="button"
                    onClick={() => setRetino((p) => ({ ...p, nota }))}
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                      retino.nota === nota
                        ? 'bg-teal-100 text-teal-900 border-teal-300'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    {nota}
                  </button>
                ))}
              </div>
            </div>

            {/* MEM + Prisma + Ojo Dominante */}
            <div className="lg:col-span-6 space-y-3">
              {/* MEM */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h5 className="font-black text-slate-900">👁️ MEM (retinoscopia dinámica)</h5>
                  <span className="text-[11px] text-slate-500">Rango normal: +0.25 a +0.75 D</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="mem-od" className="block font-bold text-slate-700 mb-1">
                      MEM OD
                    </label>
                    <select
                      id="mem-od"
                      value={mem.od}
                      onChange={(e) => setMem((p) => ({ ...p, od: e.target.value }))}
                      className="w-full p-2 rounded-lg border border-slate-300 bg-slate-50 text-slate-900 font-bold"
                    >
                      <option value="">-- Seleccionar --</option>
                      {OPCIONES_MEM.map((op) => (
                        <option key={op} value={op}>
                          {op} D
                        </option>
                      ))}
                    </select>
                    {interpMemOD && (
                      <p
                        className={`mt-1 text-[11px] font-bold ${
                          interpMemOD.tono === 'emerald' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {interpMemOD.texto}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="mem-oi" className="block font-bold text-slate-700 mb-1">
                      MEM OI
                    </label>
                    <select
                      id="mem-oi"
                      value={mem.oi}
                      onChange={(e) => setMem((p) => ({ ...p, oi: e.target.value }))}
                      className="w-full p-2 rounded-lg border border-slate-300 bg-slate-50 text-slate-900 font-bold"
                    >
                      <option value="">-- Seleccionar --</option>
                      {OPCIONES_MEM.map((op) => (
                        <option key={op} value={op}>
                          {op} D
                        </option>
                      ))}
                    </select>
                    {interpMemOI && (
                      <p
                        className={`mt-1 text-[11px] font-bold ${
                          interpMemOI.tono === 'emerald' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {interpMemOI.texto}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Prisma + Ojo Dominante */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="block font-black text-slate-900">🔺 Prisma y Base</span>
                  {['od', 'oi'].map((ojo) => (
                    <div key={ojo} className="flex items-center gap-1.5">
                      <span className="font-extrabold uppercase text-slate-700 w-7">{ojo}</span>
                      <input
                        type="text"
                        aria-label={`Prisma ${ojo.toUpperCase()} en dioptrías prismáticas`}
                        value={prisma[`valor_${ojo}`]}
                        onChange={(e) => actualizarPrisma(`valor_${ojo}`, e.target.value)}
                        placeholder="0.00 Δ"
                        className="w-20 p-1.5 rounded-lg border border-slate-300 bg-slate-50 text-center font-bold text-slate-900"
                      />
                      <select
                        aria-label={`Base de prisma ${ojo.toUpperCase()}`}
                        value={prisma[`base_${ojo}`]}
                        onChange={(e) => actualizarPrisma(`base_${ojo}`, e.target.value)}
                        className="p-1.5 rounded-lg border border-slate-300 bg-slate-50 font-bold text-slate-800"
                      >
                        {BASES_PRISMA.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <span className="block font-black text-slate-900">🎯 Ojo dominante</span>
                  <div className="flex gap-2">
                    {[
                      { id: 'OD', label: 'OD Derecho' },
                      { id: 'OI', label: 'OI Izquierdo' },
                    ].map((op) => (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() => cambiarOjoDominante(op.id)}
                        className={`flex-1 py-2 px-2.5 rounded-xl font-bold border transition ${
                          ojoDominante === op.id
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {op.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Toca otra vez para quitarlo. Útil para progresivos y lentes de contacto.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}