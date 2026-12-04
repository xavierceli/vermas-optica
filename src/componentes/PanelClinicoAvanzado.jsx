import { useState, useRef, useEffect } from 'react';
import { safeString } from '../utilidades';

const DIAGNOSTICOS_CIE10 = [
  { codigo: 'H52.1', nombre: 'Miopía' },
  { codigo: 'H52.0', nombre: 'Hipermetropía' },
  { codigo: 'H52.2', nombre: 'Astigmatismo' },
  { codigo: 'H52.4', nombre: 'Presbicia' },
  { codigo: 'H04.1', nombre: 'Síndrome de ojo seco' },
  { codigo: 'H10.1', nombre: 'Conjuntivitis alérgica aguda' },
  { codigo: 'H40.0', nombre: 'Sospecha de glaucoma' },
  { codigo: 'H25.9', nombre: 'Catarata senil no especificada' },
];

const PILDORAS_INDICACIONES = [
  'Uso permanente',
  'Solo para ver de lejos',
  'Solo para lectura y cerca',
  'Uso en computadora y pantallas',
  'Antirreflejante recomendado',
  'Filtro de luz azul',
  'Descansos 20-20-20 frente a pantallas',
  'Lubricante ocular sin conservantes',
];

const COLORES_DIBUJO = [
  { hex: '#dc2626', label: 'Rojo (vasos / hemorragia)' },
  { hex: '#16a34a', label: 'Verde (tinción fluoresceína)' },
  { hex: '#2563eb', label: 'Azul (edema)' },
  { hex: '#475569', label: 'Gris (opacidad / cicatriz)' },
  { hex: '#92400e', label: 'Café (pigmento)' },
];

export default function PanelClinicoAvanzado({
  setPaciente,
  onTransponer,
  onCopiarODaOI,
}) {
  const [pestana, setPestana] = useState('refraccion_extra');
  const [busquedaCie, setBusquedaCie] = useState('');
  const [copaDiscoOD, setCopaDiscoOD] = useState(0.3);
  const [copaDiscoOI, setCopaDiscoOI] = useState(0.3);
  const [colorPincel, setColorPincel] = useState('#dc2626');
  const [dibujando, setDibujando] = useState(false);
  const canvasRef = useRef(null);

  const [binocular, setBinocular] = useState({
    coverLejos: 'Ortoforia',
    coverCerca: 'Ortoforia',
    ppc: '6 cm (Normal)',
    motilidad: 'Versiones y ducciones completas',
    estereopsis: '40 seg arco',
  });

  const dibujarBaseOjos = useCallbackCanvas(canvasRef);

  useEffect(() => {
    if (pestana === 'salud_ocular') {
      dibujarBaseOjos();
    }
  }, [pestana, dibujarBaseOjos]);

  const agregarTextoANotas = (fragmento) => {
    setPaciente((prev) => {
      const actual = safeString(prev.notas_clinicas).trim();
      if (actual.includes(fragmento)) return prev;
      const nuevo = actual ? `${actual} | ${fragmento}` : fragmento;
      return { ...prev, notas_clinicas: nuevo };
    });
  };

  const sugerenciasCie = DIAGNOSTICOS_CIE10.filter((d) => {
    const q = busquedaCie.trim().toLowerCase();
    if (!q) return true;
    return d.codigo.toLowerCase().includes(q) || d.nombre.toLowerCase().includes(q);
  });

  const iniciarTrazo = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const ctx = canvas.getContext('2d');
    ctx.strokeStyle = colorPincel;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    setDibujando(true);
  };

  const moverTrazo = (e) => {
    if (!dibujando) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const ctx = canvas.getContext('2d');
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const terminarTrazo = () => {
    setDibujando(false);
  };

  const alertaGlaucoma = copaDiscoOD >= 0.6 || copaDiscoOI >= 0.6;

  return (
    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/30 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-black text-indigo-950">
            Herramientas Clínicas Avanzadas (Estilo Clarya)
          </h3>
          <p className="text-xs text-slate-600">
            Atajos de refracción, visión binocular, diagrama ocular + Copa/Disco y receta CIE-10.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'refraccion_extra', label: 'Atajos RX' },
            { id: 'binocular', label: 'Visión Binocular' },
            { id: 'salud_ocular', label: 'Salud Ocular y Copa/Disco' },
            { id: 'cie10', label: 'Diagnóstico CIE-10 e Indicaciones' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setPestana(t.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                pestana === t.id
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Pestana 1: Atajos de Refraccion */}
      {pestana === 'refraccion_extra' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-600">
            <strong className="text-slate-900 block">Acciones rápidas sobre la tabla de refracción:</strong>
            Transpone cilindros entre signo negativo y positivo o copia la fórmula de OD hacia OI en 1 clic.
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onTransponer('od')}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800"
            >
              ⇄ Transponer OD
            </button>
            <button
              type="button"
              onClick={() => onTransponer('oi')}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800"
            >
              ⇄ Transponer OI
            </button>
            <button
              type="button"
              onClick={onCopiarODaOI}
              className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold"
            >
              OI igual que OD
            </button>
          </div>
        </div>
      )}

      {/* Pestana 2: Vision Binocular */}
      {pestana === 'binocular' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Cover Test Lejos</label>
              <select
                value={binocular.coverLejos}
                onChange={(e) => setBinocular({ ...binocular, coverLejos: e.target.value })}
                className="w-full p-2 border border-slate-300 rounded-lg"
              >
                <option value="Ortoforia">Ortoforia</option>
                <option value="Exoforia leve">Exoforia leve</option>
                <option value="Endoforia leve">Endoforia leve</option>
                <option value="Exotropia">Exotropia</option>
                <option value="Endotropia">Endotropia</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Cover Test Cerca</label>
              <select
                value={binocular.coverCerca}
                onChange={(e) => setBinocular({ ...binocular, coverCerca: e.target.value })}
                className="w-full p-2 border border-slate-300 rounded-lg"
              >
                <option value="Ortoforia">Ortoforia</option>
                <option value="Exoforia fisiológica (4-6 Δ)">Exoforia fisiológica (4-6 Δ)</option>
                <option value="Insuficiencia convergencia">Insuficiencia convergencia</option>
                <option value="Exceso convergencia">Exceso convergencia</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">PPC (Punto Próximo)</label>
              <input
                type="text"
                value={binocular.ppc}
                onChange={(e) => setBinocular({ ...binocular, ppc: e.target.value })}
                className="w-full p-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Motilidad Ocular</label>
              <input
                type="text"
                value={binocular.motilidad}
                onChange={(e) => setBinocular({ ...binocular, motilidad: e.target.value })}
                className="w-full p-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Estereopsis</label>
              <input
                type="text"
                value={binocular.estereopsis}
                onChange={(e) => setBinocular({ ...binocular, estereopsis: e.target.value })}
                className="w-full p-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                agregarTextoANotas(
                  `Binocular: CT Lejos ${binocular.coverLejos}, CT Cerca ${binocular.coverCerca}, PPC ${binocular.ppc}, Estereopsis ${binocular.estereopsis}`
                )
              }
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
            >
              + Incorporar a Notas Clínicas
            </button>
          </div>
        </div>
      )}

      {/* Pestana 3: Salud Ocular, Dibujo y Copa/Disco */}
      {pestana === 'salud_ocular' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-7 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">Esquema ocular dibujable (OD / OI)</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {COLORES_DIBUJO.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      title={c.label}
                      onClick={() => setColorPincel(c.hex)}
                      className={`w-5 h-5 rounded-full border-2 ${
                        colorPincel === c.hex ? 'border-slate-900 scale-110' : 'border-white'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                  <button
                    type="button"
                    onClick={dibujarBaseOjos}
                    className="ml-2 px-2.5 py-1 rounded-lg border border-slate-300 text-[11px] font-bold text-slate-700"
                  >
                    Limpiar esquema
                  </button>
                </div>
              </div>
              <canvas
                ref={canvasRef}
                width={440}
                height={180}
                onMouseDown={iniciarTrazo}
                onMouseMove={moverTrazo}
                onMouseUp={terminarTrazo}
                onMouseLeave={terminarTrazo}
                className="w-full h-44 rounded-xl border border-slate-300 bg-slate-50 cursor-crosshair"
              />
            </div>

            <div className="lg:col-span-5 space-y-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <p className="text-xs font-black text-slate-900">Excavación Copa / Disco (Nervio Óptico)</p>
              <div>
                <div className="flex justify-between text-xs font-bold mb-1">
                  <span>OD Copa/Disco:</span>
                  <span className={copaDiscoOD >= 0.6 ? 'text-rose-700' : 'text-slate-900'}>{copaDiscoOD.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0.1"
                  max="0.9"
                  step="0.05"
                  value={copaDiscoOD}
                  onChange={(e) => setCopaDiscoOD(Number(e.target.value))}
                  className="w-full"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs font-bold mb-1">
                  <span>OI Copa/Disco:</span>
                  <span className={copaDiscoOI >= 0.6 ? 'text-rose-700' : 'text-slate-900'}>{copaDiscoOI.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0.1"
                  max="0.9"
                  step="0.05"
                  value={copaDiscoOI}
                  onChange={(e) => setCopaDiscoOI(Number(e.target.value))}
                  className="w-full"
                />
              </div>
              {alertaGlaucoma && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-300 text-[11px] font-bold text-rose-900">
                  ⚠️ Excavación alta (≥ 0.60): vigilar glaucoma y correlacionar con PIO, campo visual y OCT.
                </div>
              )}
              <button
                type="button"
                onClick={() =>
                  agregarTextoANotas(`Fondo de ojo: Copa/Disco OD ${copaDiscoOD.toFixed(2)}, OI ${copaDiscoOI.toFixed(2)}`)
                }
                className="w-full py-2 rounded-lg bg-slate-900 text-white text-xs font-bold"
              >
                + Guardar Copa/Disco en Notas
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pestana 4: Diagnostico CIE-10 e Indicaciones */}
      {pestana === 'cie10' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-800">Diagnóstico CIE-10 (1 clic para agregar a la consulta)</label>
            <input
              type="text"
              value={busquedaCie}
              onChange={(e) => setBusquedaCie(e.target.value)}
              placeholder="Filtrar CIE-10 (ej. Miopía, Astigmatismo, H52)…"
              className="w-full sm:w-80 px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {sugerenciasCie.map((d) => (
                <button
                  key={d.codigo}
                  type="button"
                  onClick={() => agregarTextoANotas(`Dx CIE-10: ${d.codigo} ${d.nombre}`)}
                  className="px-3 py-1 rounded-full text-xs font-bold bg-indigo-50 text-indigo-900 border border-indigo-200 hover:bg-indigo-100"
                >
                  + {d.codigo} {d.nombre}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <span className="block text-xs font-bold text-slate-800">Indicaciones rápidas para el paciente</span>
            <div className="flex flex-wrap gap-1.5">
              {PILDORAS_INDICACIONES.map((ind) => (
                <button
                  key={ind}
                  type="button"
                  onClick={() => agregarTextoANotas(ind)}
                  className="px-3 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-800 border border-slate-200 hover:bg-teal-50 hover:border-teal-300"
                >
                  + {ind}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function useCallbackCanvas(canvasRef) {
  return () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;

    // OD
    ctx.beginPath();
    ctx.arc(115, 92, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(115, 92, 24, 0, Math.PI * 2);
    ctx.stroke();

    // OI
    ctx.beginPath();
    ctx.arc(325, 92, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(325, 92, 24, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#334155';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('OD', 105, 20);
    ctx.fillText('OI', 316, 20);
  };
}