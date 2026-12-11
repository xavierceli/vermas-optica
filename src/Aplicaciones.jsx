import { useState, useMemo } from 'react';
import { safeNum } from './utilidades';
import { IconoAplicaciones } from './componentes/Iconos.jsx';

const pasosDioptrias = (val) => {
  const n = safeNum(val);
  return (Math.round(n * 4) / 4).toFixed(2);
};

export default function Aplicaciones() {
  const [herramienta, setHerramienta] = useState('transposicion');

  // Transposicion
  const [esf, setEsf] = useState('-2.00');
  const [cil, setCil] = useState('-1.25');
  const [eje, setEje] = useState('90');

  // Lente de contacto (vertice + LARS)
  const [lcEsf, setLcEsf] = useState('-6.50');
  const [lcCil, setLcCil] = useState('-1.50');
  const [lcEje, setLcEje] = useState('180');
  const [verticeMm, setVerticeMm] = useState('12');
  const [rotacionDir, setRotacionDir] = useState('izq');
  const [rotacionGrados, setRotacionGrados] = useState('10');

  // Add orientativa por edad
  const [edadPac, setEdadPac] = useState('45');

  const transposicion = useMemo(() => {
    const e = safeNum(esf);
    const c = safeNum(cil);
    let ax = parseInt(eje, 10);
    if (!Number.isFinite(ax) || ax < 1) ax = 180;
    if (ax > 180) ax = ((ax - 1) % 180) + 1;

    const nuevaEsf = e + c;
    const nuevoCil = -c;
    const nuevoEje = ax <= 90 ? ax + 90 : ax - 90;
    const eqEsferico = e + c / 2;

    return {
      esfera: `${nuevaEsf >= 0 ? '+' : ''}${pasosDioptrias(nuevaEsf)}`,
      cilindro: `${nuevoCil >= 0 ? '+' : ''}${pasosDioptrias(nuevoCil)}`,
      eje: c === 0 ? '—' : `${nuevoEje}°`,
      eqEsferico: `${eqEsferico >= 0 ? '+' : ''}${pasosDioptrias(eqEsferico)}`
    };
  }, [esf, cil, eje]);

  const contacto = useMemo(() => {
    const d = safeNum(verticeMm) / 1000;
    const compensar = (poder) => {
      if (Math.abs(poder) < 4) return poder;
      const denom = 1 - d * poder;
      if (denom === 0) return poder;
      return poder / denom;
    };

    const e = safeNum(lcEsf);
    const c = safeNum(lcCil);
    const mer1 = e;
    const mer2 = e + c;

    const lcMer1 = compensar(mer1);
    const lcMer2 = compensar(mer2);
    const lcEsfRes = lcMer1;
    const lcCilRes = lcMer2 - lcMer1;

    const ejeBase = parseInt(lcEje, 10) || 180;
    const rot = parseInt(rotacionGrados, 10) || 0;
    let ejeLars = rotacionDir === 'izq' ? ejeBase + rot : ejeBase - rot;
    while (ejeLars <= 0) ejeLars += 180;
    while (ejeLars > 180) ejeLars -= 180;

    return {
      esfera: `${lcEsfRes >= 0 ? '+' : ''}${pasosDioptrias(lcEsfRes)}`,
      cilindro: `${lcCilRes >= 0 ? '+' : ''}${pasosDioptrias(lcCilRes)}`,
      ejeOriginal: `${ejeBase}°`,
      ejeLars: `${ejeLars}°`,
      aplicaVertice: Math.abs(mer1) >= 4 || Math.abs(mer2) >= 4
    };
  }, [lcEsf, lcCil, lcEje, verticeMm, rotacionDir, rotacionGrados]);

  const addSugerida = useMemo(() => {
    const ed = safeNum(edadPac);
    if (ed < 40) return 'Sin adición habitual (< 40 años)';
    if (ed <= 43) return '+0.75 a +1.00 D';
    if (ed <= 47) return '+1.25 a +1.50 D';
    if (ed <= 52) return '+1.75 a +2.00 D';
    if (ed <= 57) return '+2.25 D';
    return '+2.50 a +3.00 D';
  }, [edadPac]);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200/90 p-5 sm:p-6">
        <span className="text-[11px] font-black uppercase tracking-widest text-teal-700 block mb-0.5">
          Herramientas de Gabinete
        </span>
        <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
          <IconoAplicaciones className="w-5 h-5 text-teal-700 shrink-0" />
          <span>Calculadoras y Pruebas Clínicas Rápidas</span>
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
          Apoyo inmediato en consulta y mostrador (100 % disponibles sin conexión a internet).
        </p>

        <div className="flex flex-wrap gap-2 mt-4">
          {[
            { id: 'transposicion', label: 'Transposición de Receta' },
            { id: 'contacto', label: 'Lente de Contacto y Regla LARS' },
            { id: 'agudeza', label: 'Equivalencias AV y Adición' },
            { id: 'amsler', label: 'Rejilla de Amsler' }
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setHerramienta(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                herramienta === tab.id ? 'bg-teal-700 text-white shadow-sm' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {herramienta === 'transposicion' && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <h3 className="font-black text-slate-900 text-base">Receta de entrada</h3>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Esfera</label>
                <input type="number" step="0.25" value={esf} onChange={e => setEsf(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl font-bold text-slate-900 bg-slate-50" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Cilindro</label>
                <input type="number" step="0.25" value={cil} onChange={e => setCil(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl font-bold text-slate-900 bg-slate-50" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Eje (°)</label>
                <input type="number" min="1" max="180" value={eje} onChange={e => setEje(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl font-bold text-slate-900 bg-slate-50" />
              </div>
            </div>
          </div>

          <div className="bg-slate-900 text-white rounded-2xl p-5 flex flex-col justify-center space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-teal-300">Resultado transpuesto</p>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="bg-white/10 rounded-xl p-3">
                <p className="text-[11px] text-slate-300">Esfera</p>
                <p className="text-xl font-black mt-1 tabular-nums">{transposicion.esfera}</p>
              </div>
              <div className="bg-white/10 rounded-xl p-3">
                <p className="text-[11px] text-slate-300">Cilindro</p>
                <p className="text-xl font-black mt-1 tabular-nums">{transposicion.cilindro}</p>
              </div>
              <div className="bg-white/10 rounded-xl p-3">
                <p className="text-[11px] text-slate-300">Eje</p>
                <p className="text-xl font-black mt-1 tabular-nums">{transposicion.eje}</p>
              </div>
            </div>
            <p className="text-xs text-slate-300 pt-1">
              Equivalente esférico: <strong className="text-white">{transposicion.eqEsferico} D</strong>
            </p>
          </div>
        </div>
      )}

      {herramienta === 'contacto' && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <h3 className="font-black text-slate-900 text-base">Refracción en armazón y rotación</h3>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Esfera (D)</label>
                <input type="number" step="0.25" value={lcEsf} onChange={e => setLcEsf(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl font-bold text-slate-900 bg-slate-50" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Cilindro (D)</label>
                <input type="number" step="0.25" value={lcCil} onChange={e => setLcCil(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl font-bold text-slate-900 bg-slate-50" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Eje (°)</label>
                <input type="number" min="1" max="180" value={lcEje} onChange={e => setLcEje(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl font-bold text-slate-900 bg-slate-50" />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Dist. vértice (mm)</label>
                <input type="number" min="8" max="16" value={verticeMm} onChange={e => setVerticeMm(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl font-bold text-slate-900 bg-slate-50" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Rotación marca</label>
                <select value={rotacionDir} onChange={e => setRotacionDir(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl font-bold text-slate-900 bg-slate-50">
                  <option value="izq">Izquierda (Sumar)</option>
                  <option value="der">Derecha (Restar)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Grados (°)</label>
                <input type="number" min="0" max="45" value={rotacionGrados} onChange={e => setRotacionGrados(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl font-bold text-slate-900 bg-slate-50" />
              </div>
            </div>
          </div>

          <div className="bg-slate-900 text-white rounded-2xl p-5 space-y-3 flex flex-col justify-center">
            <p className="text-xs font-bold uppercase tracking-wider text-teal-300">Lente de contacto sugerido (redondeado a 0.25 D)</p>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="bg-white/10 rounded-xl p-3">
                <p className="text-[11px] text-slate-300">Esfera LC</p>
                <p className="text-xl font-black mt-1 tabular-nums">{contacto.esfera}</p>
              </div>
              <div className="bg-white/10 rounded-xl p-3">
                <p className="text-[11px] text-slate-300">Cilindro LC</p>
                <p className="text-xl font-black mt-1 tabular-nums">{contacto.cilindro}</p>
              </div>
              <div className="bg-white/10 rounded-xl p-3">
                <p className="text-[11px] text-slate-300">Eje LARS</p>
                <p className="text-xl font-black mt-1 tabular-nums">{contacto.ejeLars}</p>
              </div>
            </div>
            <p className="text-xs text-slate-300">
              {contacto.aplicaVertice
                ? `Compensación al vértice aplicada (${verticeMm} mm).`
                : 'En poderes menores a ±4.00 D no suele requerirse compensación al vértice.'}
            </p>
          </div>
        </div>
      )}

      {herramienta === 'agudeza' && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h3 className="font-black text-slate-900 text-base mb-3">Equivalencias de Agudeza Visual</h3>
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2">Snellen (pies)</th>
                  <th className="py-2">Decimal</th>
                  <th className="py-2">LogMAR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-bold text-slate-800">
                {[
                  ['20/20', '1.00', '0.00'],
                  ['20/25', '0.80', '0.10'],
                  ['20/30', '0.67', '0.18'],
                  ['20/40', '0.50', '0.30'],
                  ['20/50', '0.40', '0.40'],
                  ['20/70', '0.29', '0.54'],
                  ['20/100', '0.20', '0.70'],
                  ['20/200', '0.10', '1.00']
                ].map(([s, d, l]) => (
                  <tr key={s}>
                    <td className="py-1.5">{s}</td>
                    <td className="py-1.5">{d}</td>
                    <td className="py-1.5">{l}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-4">
            <h3 className="font-black text-slate-900 text-base">Guía orientativa de Adición por edad</h3>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Edad del paciente (años)</label>
              <input type="number" min="20" max="90" value={edadPac} onChange={e => setEdadPac(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl font-bold text-slate-900 bg-slate-50" />
            </div>
            <div className="bg-teal-50 border border-teal-200 rounded-2xl p-4">
              <p className="text-xs font-bold text-teal-800 uppercase">Adición orientativa (40 cm)</p>
              <p className="text-2xl font-black text-teal-950 mt-1">{addSugerida}</p>
            </div>
          </div>
        </div>
      )}

      {herramienta === 'amsler' && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 flex flex-col items-center text-center space-y-4">
          <div>
            <h3 className="font-black text-slate-900 text-base">Rejilla de Amsler (Tamizaje Macular)</h3>
            <p className="text-xs text-slate-500 mt-1">Pide al paciente mirar el punto central a 30–35 cm con un ojo tapado a la vez.</p>
          </div>
          <svg viewBox="0 0 200 200" className="w-64 h-64 sm:w-80 sm:h-80 border-2 border-slate-900 bg-white">
            {Array.from({ length: 19 }, (_, idx) => {
              const pos = (idx + 1) * 10;
              return (
                <g key={pos}>
                  <line x1={pos} y1="0" x2={pos} y2="200" stroke="#1e293b" strokeWidth="0.7" />
                  <line x1="0" y1={pos} x2="200" y2={pos} stroke="#1e293b" strokeWidth="0.7" />
                </g>
              );
            })}
            <circle cx="100" cy="100" r="3" fill="#0f172a" />
          </svg>
        </div>
      )}
    </div>
  );
}
