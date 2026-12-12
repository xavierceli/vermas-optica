import { useMemo, useState } from 'react';
import { safeString } from '../utilidades.js';
import {
  PARCHES_GRISES_CONTRASTE,
  PX_POR_MM_CSS_DEFECTO,
  REGLA_VERIFICACION_MM,
  TARJETA_ISO_ALTO_MM,
  TARJETA_ISO_ANCHO_MM,
  calcularFontSizeCercaPx,
  guardarPantallasCalibradas,
  huellaEntornoPantalla,
  leerPantallasCalibradas,
  obtenerPantallaActiva,
  seleccionarPantallaActiva,
} from '../utilidades/calibracionPantalla.js';

const PASOS_ASISTENTE = [
  { num: 1, titulo: '1. Nombre' },
  { num: 2, titulo: '2. Tarjeta y ajuste fino' },
  { num: 3, titulo: '3. Regla' },
  { num: 4, titulo: '4. Distancia' },
  { num: 5, titulo: '5. Grises' },
];

const DISTANCIAS_RAPIDAS = [
  { label: '3 m', cm: 300 },
  { label: '4 m', cm: 400 },
  { label: '5 m', cm: 500 },
  { label: '6 m', cm: 600 },
  { label: '90 cm (cerca)', cm: 90 },
];

export default function CalibracionPantallaModal({
  abierto,
  onCerrar,
  onPantallaSeleccionada,
  iniciarEnAsistente = false,
}) {
  const estadoInicial = useMemo(() => obtenerPantallaActiva(), []);
  const [pantallas, setPantallas] = useState(estadoInicial.todas);
  const [activaId, setActivaId] = useState(estadoInicial.pantalla.id);
  const [modoAsistente, setModoAsistente] = useState(iniciarEnAsistente);
  const [editandoId, setEditandoId] = useState(
    iniciarEnAsistente ? estadoInicial.pantalla.id : null
  );
  const [menuAbiertoId, setMenuAbiertoId] = useState(null);

  const [paso, setPaso] = useState(1);
  const [nombrePantalla, setNombrePantalla] = useState(
    iniciarEnAsistente ? estadoInicial.pantalla.nombre : ''
  );
  const [anchoTarjetaPx, setAnchoTarjetaPx] = useState(() =>
    Math.round(TARJETA_ISO_ANCHO_MM * (estadoInicial.pantalla?.pxPorMm || PX_POR_MM_CSS_DEFECTO))
  );
  const [ajusteFinoTipografico, setAjusteFinoTipografico] = useState(
    estadoInicial.pantalla?.ajusteFinoTipografico || 100
  );
  const [distanciaCm, setDistanciaCm] = useState(
    estadoInicial.pantalla?.distanciaCm || 400
  );
  const [conEspejo, setConEspejo] = useState(
    Boolean(estadoInicial.pantalla?.conEspejo)
  );
  const [umbralGris, setUmbralGris] = useState(
    estadoInicial.pantalla?.umbralGrisPorcentaje || 2
  );

  if (!abierto) return null;

  const pxPorMmActual = Number((anchoTarjetaPx / TARJETA_ISO_ANCHO_MM).toFixed(2));
  const altoTarjetaPx = Math.round(TARJETA_ISO_ALTO_MM * pxPorMmActual);
  const anchoRegla10CmPx = Math.round(REGLA_VERIFICACION_MM * pxPorMmActual);
  const preview1MPx = calcularFontSizeCercaPx(1.0, pxPorMmActual, 'texto', ajusteFinoTipografico);

  const abrirNuevoAsistente = () => {
    setEditandoId(null);
    setNombrePantalla(`Consultorio · Pantalla ${pantallas.length + 1}`);
    setAnchoTarjetaPx(Math.round(TARJETA_ISO_ANCHO_MM * PX_POR_MM_CSS_DEFECTO));
    setAjusteFinoTipografico(100);
    setDistanciaCm(400);
    setConEspejo(false);
    setUmbralGris(2);
    setPaso(1);
    setMenuAbiertoId(null);
    setModoAsistente(true);
  };

  const abrirRecalibrar = (item) => {
    setEditandoId(item.id);
    setNombrePantalla(item.nombre);
    setAnchoTarjetaPx(
      Math.round(TARJETA_ISO_ANCHO_MM * (item.pxPorMm || PX_POR_MM_CSS_DEFECTO))
    );
    setAjusteFinoTipografico(item.ajusteFinoTipografico || 100);
    setDistanciaCm(item.distanciaCm || 400);
    setConEspejo(Boolean(item.conEspejo));
    setUmbralGris(item.umbralGrisPorcentaje || 2);
    setPaso(1);
    setMenuAbiertoId(null);
    setModoAsistente(true);
  };

  const usarEstacion = (id) => {
    const elegida = seleccionarPantallaActiva(id);
    setActivaId(elegida.id);
    setMenuAbiertoId(null);
    if (typeof onPantallaSeleccionada === 'function') {
      onPantallaSeleccionada(elegida);
    }
  };

  const eliminarEstacion = (id) => {
    if (pantallas.length <= 1) return;
    const restantes = pantallas.filter((p) => p.id !== id);
    guardarPantallasCalibradas(restantes);
    setPantallas(restantes);
    setMenuAbiertoId(null);
    if (activaId === id) {
      usarEstacion(restantes[0].id);
    }
  };

  const guardarCalibracion = () => {
    const nombreLimpio = safeString(nombrePantalla).trim() || 'Pantalla calibrada';
    const idFinal = editandoId || `pantalla_${Date.now()}`;
    const registro = {
      id: idFinal,
      nombre: nombreLimpio,
      pxPorMm: pxPorMmActual,
      ajusteFinoTipografico: Number(ajusteFinoTipografico) || 100,
      distanciaCm: Math.max(25, Number(distanciaCm) || 400),
      conEspejo: Boolean(conEspejo),
      umbralGrisPorcentaje: umbralGris,
      huella: huellaEntornoPantalla(),
      actualizadaEn: new Date().toISOString(),
    };

    const actuales = leerPantallasCalibradas();
    const existe = actuales.some((p) => p.id === idFinal);
    const nuevaLista = existe
      ? actuales.map((p) => (p.id === idFinal ? registro : p))
      : [...actuales, registro];

    guardarPantallasCalibradas(nuevaLista);
    const elegida = seleccionarPantallaActiva(idFinal);
    setPantallas(nuevaLista);
    setActivaId(elegida.id);
    setModoAsistente(false);
    if (typeof onPantallaSeleccionada === 'function') {
      onPantallaSeleccionada(elegida);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pantallas calibradas"
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl overflow-hidden my-auto">
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-black text-slate-900">
              {modoAsistente ? 'Calibrar esta pantalla' : 'Pantallas calibradas'}
            </h3>
            <p className="text-xs text-slate-500">
              {modoAsistente
                ? 'Cinco pasos con una tarjeta bancaria y un flexómetro. La calibración queda guardada en esta estación.'
                : 'Cada pantalla que muestra optotipos se calibra una vez (tarjeta, ajuste fino tipográfico, regla y distancia) para que cada letra salga del tamaño exacto.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!modoAsistente ? (
              <button
                type="button"
                onClick={abrirNuevoAsistente}
                className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs shadow-xs"
              >
                + Calibrar esta pantalla
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setModoAsistente(false)}
                className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs"
              >
                ← Volver a pantallas
              </button>
            )}
            <button
              type="button"
              onClick={onCerrar}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs"
            >
              Cerrar
            </button>
          </div>
        </div>

        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 space-y-4">
            {!modoAsistente ? (
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex justify-between items-center text-xs">
                  <span className="font-black text-slate-800">Pantallas de la sucursal</span>
                  <span className="text-slate-500">
                    {pantallas.length} {pantallas.length === 1 ? 'calibrada' : 'calibradas'}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] border-b">
                      <tr>
                        <th className="p-3">Nombre</th>
                        <th className="p-3">Distancia</th>
                        <th className="p-3">Medida</th>
                        <th className="p-3">Ajuste fino</th>
                        <th className="p-3 text-right">Estación</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pantallas.map((item) => {
                        const esActiva = item.id === activaId;
                        return (
                          <tr key={item.id} className="border-b last:border-b-0 hover:bg-slate-50/60">
                            <td className="p-3 font-bold text-slate-900">{item.nombre}</td>
                            <td className="p-3 text-slate-700">
                              {item.distanciaCm >= 100
                                ? `${(item.distanciaCm / 100).toFixed(item.distanciaCm % 100 === 0 ? 0 : 1)} m`
                                : `${item.distanciaCm} cm`}
                              {item.conEspejo ? ' · espejo' : ''}
                            </td>
                            <td className="p-3 font-mono font-semibold text-slate-700">
                              {Number(item.pxPorMm).toFixed(2)} px/mm
                            </td>
                            <td className="p-3 font-semibold text-slate-700">
                              {item.ajusteFinoTipografico || 100}%
                            </td>
                            <td className="p-3 text-right">
                              <div className="inline-flex items-center gap-1.5 relative">
                                {esActiva ? (
                                  <span className="px-2.5 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 font-bold text-[11px]">
                                    ✓ Usada aquí
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => usarEstacion(item.id)}
                                    className="px-2.5 py-1 rounded-full border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-[11px]"
                                  >
                                    Usar en esta estación
                                  </button>
                                )}

                                <button
                                  type="button"
                                  aria-label={`Opciones de ${item.nombre}`}
                                  onClick={() =>
                                    setMenuAbiertoId((prev) => (prev === item.id ? null : item.id))
                                  }
                                  className="px-2 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 font-black text-slate-600"
                                >
                                  ···
                                </button>

                                {menuAbiertoId === item.id && (
                                  <div className="absolute right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-20 w-36 py-1 text-left">
                                    <button
                                      type="button"
                                      onClick={() => abrirRecalibrar(item)}
                                      className="w-full px-3 py-1.5 hover:bg-slate-50 text-slate-800 font-semibold"
                                    >
                                      Recalibrar
                                    </button>
                                    {pantallas.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() => eliminarEstacion(item.id)}
                                        className="w-full px-3 py-1.5 hover:bg-rose-50 text-rose-700 font-semibold"
                                      >
                                        Quitar
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap gap-1.5 border-b border-slate-100 pb-3">
                  {PASOS_ASISTENTE.map((p) => (
                    <button
                      key={p.num}
                      type="button"
                      onClick={() => setPaso(p.num)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                        paso === p.num
                          ? 'bg-teal-700 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {p.titulo}
                    </button>
                  ))}
                </div>

                {paso === 1 && (
                  <div className="space-y-4 text-xs">
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-950">
                      Abre esta página en la pantalla que vas a usar para los optotipos y pon el zoom del navegador al{' '}
                      <strong>100% (Ctrl + 0)</strong>.
                    </div>
                    <div>
                      <label htmlFor="cal-nombre-pantalla" className="block font-bold text-slate-800 mb-1.5">
                        Nombre de la pantalla *
                      </label>
                      <input
                        id="cal-nombre-pantalla"
                        type="text"
                        value={nombrePantalla}
                        onChange={(e) => setNombrePantalla(e.target.value)}
                        placeholder="Ej: Consultorio 1 · AIO 24"
                        className="w-full max-w-md p-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-bold text-sm"
                      />
                    </div>
                  </div>
                )}

                {paso === 2 && (
                  <div className="space-y-4 text-xs">
                    <p className="text-slate-600">
                      Pon una tarjeta bancaria o cédula estándar contra la pantalla, alineada a la esquina superior izquierda del rectángulo, y mueve la barra hasta que coincida exactamente tanto a lo ancho (<strong>85.6 mm</strong>) como a lo alto (<strong>54.0 mm</strong>):
                    </p>

                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col items-start gap-3 overflow-x-auto">
                      <div
                        style={{
                          width: `${anchoTarjetaPx}px`,
                          height: `${altoTarjetaPx}px`,
                        }}
                        className="rounded-xl border-2 border-teal-700 bg-teal-50/70 shadow-xs relative flex flex-col justify-between p-3 text-teal-950 select-none shrink-0"
                      >
                        <div className="flex justify-between items-center text-[10px] font-mono font-bold">
                          <span>0 cm</span>
                          <span>4 cm</span>
                          <span>8.56 cm</span>
                        </div>
                        <div className="text-center">
                          <span className="font-black text-xs block">85.6 × 54.0 mm</span>
                          <span className="text-[10px] text-teal-800">Tarjeta estándar ISO</span>
                        </div>
                        <div className="flex justify-between items-center text-[10px] font-mono text-teal-800">
                          <span>Alto: 5.40 cm</span>
                          <span>{anchoTarjetaPx} × {altoTarjetaPx} px</span>
                        </div>
                      </div>

                      <input
                        type="range"
                        min="200"
                        max="620"
                        value={anchoTarjetaPx}
                        onChange={(e) => setAnchoTarjetaPx(Number(e.target.value))}
                        aria-label="Ajustar tamaño de tarjeta bancaria en pantalla"
                        className="w-full max-w-lg accent-teal-700"
                      />

                      <p className="font-mono font-bold text-slate-800">
                        {anchoTarjetaPx} píxeles = 85.6 mm ·{' '}
                        <span className="text-teal-800">{pxPorMmActual.toFixed(2)} píxeles por milímetro</span>
                      </p>
                    </div>

                    {/* Ajuste fino tipográfico en vivo */}
                    <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-200 space-y-2.5">
                      <div className="flex flex-wrap justify-between items-center gap-2">
                        <label htmlFor="cal-ajuste-fino-tipografico" className="font-bold text-blue-950">
                          Ajuste fino tipográfico (comparado con tu cartilla impresa):
                        </label>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-black text-blue-900">{ajusteFinoTipografico}%</span>
                          {ajusteFinoTipografico !== 100 && (
                            <button
                              type="button"
                              onClick={() => setAjusteFinoTipografico(100)}
                              className="px-2 py-0.5 rounded bg-white border border-blue-300 text-[11px] font-bold text-blue-800"
                            >
                              Restaurar 100%
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        id="cal-ajuste-fino-tipografico"
                        type="range"
                        min="85"
                        max="120"
                        step="1"
                        value={ajusteFinoTipografico}
                        onChange={(e) => setAjusteFinoTipografico(Number(e.target.value))}
                        className="w-full accent-blue-700"
                      />
                      <div className="p-3 rounded-xl bg-white border border-blue-100 text-center">
                        <span className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                          Muestra de referencia 1.00M (1.45 mm de minúscula · {preview1MPx} px)
                        </span>
                        <p
                          style={{ fontSize: `${preview1MPx}px`, lineHeight: 1.4 }}
                          className="font-['Times_New_Roman',Times,serif] text-slate-900"
                        >
                          Cada pieza se convertía en una parte de un traje o un abrigo.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {paso === 3 && (
                  <div className="space-y-4 text-xs">
                    <p className="text-slate-600">
                      Mide esta línea con una regla física. Si da exactamente <strong>10 cm (100 mm)</strong>, la calibración está perfecta. Si no, regresa al paso anterior y ajusta la tarjeta.
                    </p>

                    <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 overflow-x-auto">
                      <div style={{ width: `${anchoRegla10CmPx}px` }} className="shrink-0">
                        <div className="flex items-center">
                          <div className="w-0.5 h-5 bg-slate-900" />
                          <div className="flex-1 h-0.5 bg-slate-900" />
                          <div className="w-0.5 h-5 bg-slate-900" />
                        </div>
                        <div className="flex justify-between text-[10px] font-mono font-bold text-slate-500 mt-1">
                          <span>0</span>
                          <span>2</span>
                          <span>4</span>
                          <span>6</span>
                          <span>8</span>
                          <span>10 cm</span>
                        </div>
                      </div>
                      <p className="font-bold text-slate-800">
                        Esto mide 10 cm ({anchoRegla10CmPx} px a {pxPorMmActual.toFixed(2)} px/mm).
                      </p>
                    </div>
                  </div>
                )}

                {paso === 4 && (
                  <div className="space-y-4 text-xs">
                    <p className="text-slate-600">
                      Mide con un flexómetro de los ojos del paciente a la pantalla. Con espejo, pon la distancia total (pantalla → espejo → paciente).
                    </p>

                    <div className="flex flex-wrap gap-2">
                      {DISTANCIAS_RAPIDAS.map((d) => (
                        <button
                          key={d.cm}
                          type="button"
                          onClick={() => setDistanciaCm(d.cm)}
                          className={`px-3.5 py-2 rounded-xl font-bold border ${
                            Number(distanciaCm) === d.cm
                              ? 'bg-teal-700 text-white border-teal-700'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>

                    <div className="max-w-xs">
                      <label htmlFor="cal-distancia-cm" className="block font-bold text-slate-800 mb-1">
                        Distancia exacta (cm) *
                      </label>
                      <input
                        id="cal-distancia-cm"
                        type="number"
                        min="25"
                        max="1000"
                        value={distanciaCm}
                        onChange={(e) => setDistanciaCm(Number(e.target.value))}
                        className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 font-bold text-slate-900 text-sm"
                      />
                    </div>

                    <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={conEspejo}
                        onChange={(e) => setConEspejo(e.target.checked)}
                        className="mt-0.5 accent-teal-700"
                      />
                      <span>
                        <strong className="text-slate-900 block">Con espejo</strong>
                        <span className="text-slate-500">
                          El paciente ve la pantalla reflejada; los optotipos se invierten horizontalmente.
                        </span>
                      </span>
                    </label>
                  </div>
                )}

                {paso === 5 && (
                  <div className="space-y-4 text-xs">
                    <p className="text-slate-600">
                      Toca los cuadros que alcances a distinguir del fondo blanco. Si no ves los más tenues, sube el brillo o el contraste de la pantalla.
                    </p>

                    <div className="p-5 rounded-2xl bg-white border border-slate-200 grid grid-cols-3 sm:grid-cols-6 gap-3">
                      {PARCHES_GRISES_CONTRASTE.map((parche) => {
                        const seleccionado = umbralGris === parche.porcentaje;
                        return (
                          <button
                            key={parche.id}
                            type="button"
                            onClick={() => setUmbralGris(parche.porcentaje)}
                            className="flex flex-col items-center gap-1.5 group"
                          >
                            <div
                              style={{ backgroundColor: parche.hex }}
                              className={`w-16 h-16 rounded-xl border transition ${
                                seleccionado
                                  ? 'ring-2 ring-teal-700 border-teal-700'
                                  : 'border-slate-200 group-hover:border-slate-400'
                              }`}
                            />
                            <span
                              className={`font-bold ${
                                seleccionado ? 'text-teal-800' : 'text-slate-600'
                              }`}
                            >
                              {parche.porcentaje}%
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <p className="text-slate-700">
                      El más tenue que distingues: <strong>{umbralGris}%</strong>
                    </p>
                  </div>
                )}

                <div className="flex justify-between items-center pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={paso === 1}
                    onClick={() => setPaso((p) => Math.max(1, p - 1))}
                    className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 font-bold text-xs disabled:opacity-40"
                  >
                    Anterior
                  </button>

                  {paso < 5 ? (
                    <button
                      type="button"
                      onClick={() => setPaso((p) => Math.min(5, p + 1))}
                      className="px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs"
                    >
                      Siguiente
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={guardarCalibracion}
                      className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs shadow-xs"
                    >
                      Guardar pantalla
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3 text-xs h-fit">
            <h4 className="font-black text-slate-900">Cómo se calibra</h4>
            <ol className="list-decimal list-inside space-y-2 text-slate-600 leading-relaxed">
              <li>
                Pon el zoom del navegador al <strong>100% (Ctrl + 0)</strong> antes de empezar.
              </li>
              <li>
                Ajusta el rectángulo con una <strong>tarjeta bancaria (85.6 × 54.0 mm)</strong> y usa el <strong>ajuste fino tipográfico</strong> si quieres igualar al milímetro tu cartilla física.
              </li>
              <li>
                Verifica con una regla que la línea dé <strong>10 cm</strong>.
              </li>
              <li>
                Mide con flexómetro la distancia real del paciente a la pantalla y comprueba los <strong>cuadros de grises</strong>.
              </li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}