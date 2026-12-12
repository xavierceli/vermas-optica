import { useState, useEffect, useRef, useMemo, Fragment } from 'react';
import { safeString, calcularCerca, buscarPacientesEnSupabase } from './utilidades';
import { LIMITE_QUERATOMETRIA, esQueratometriaAlta } from './reglas';
import { buscarCoincidenciasPacientes, datosParaCompletarPaciente } from './fichaClinica';
import { ETIQUETAS_CAMPOS, refraccionFaltante } from './validacion';
import { normalizeCedula } from './localRepository';
import BloqueTutorYAntecedentes from './componentes/BloqueTutorYAntecedentes.jsx';
import PanelClinicoAvanzado from './componentes/PanelClinicoAvanzado.jsx';
import CartillaLecturaModal from './componentes/CartillaLecturaModal.jsx';
import BloqueCalculoYRetinoscopia from './componentes/BloqueCalculoYRetinoscopia.jsx';
import SelectorDioptriasModal from './componentes/SelectorDioptriasModal.jsx';
import { formatearAVLejos, formatearAVCerca } from './utilidades/agudezaVisual.js';
import {
  calcularEsMenorEdad,
  guardarTutorYAntecedentesPaciente,
} from './servicios/sincronizacionBloque1';

const PESTANAS_CLINICA = [
  { id: 'entrevista', num: 1, label: 'Entrevista' },
  { id: 'agudeza', num: 2, label: 'Agudeza visual' },
  { id: 'refraccion', num: 3, label: 'Refracción' },
  { id: 'binocular', num: 4, label: 'Visión binocular', opcional: true },
  { id: 'pruebas', num: 5, label: 'Pruebas visuales', opcional: true },
  { id: 'salud', num: 6, label: 'Salud ocular', opcional: true },
  { id: 'receta', num: 7, label: 'Lentes y receta' },
];

const claseQueratometria = (alta) =>
  `w-14 p-1 border rounded outline-none text-center text-sm font-bold focus:ring-1 focus:ring-teal-500 ${
    alta ? 'border-red-500 bg-red-50 text-red-700' : 'border-gray-300 text-gray-900'
  }`;

const etiqueta = (ojo, concepto) =>
  `${concepto} ${ojo === 'od' ? 'ojo derecho' : 'ojo izquierdo'}`;

const irAlCampoClinico = (nombre) => {
  if (!nombre) return;
  setTimeout(() => {
    const campo = document.querySelector(`input[name="${nombre}"], textarea[name="${nombre}"]`);
    if (!campo) return;
    campo.scrollIntoView({ block: 'center', behavior: 'smooth' });
    campo.focus({ preventScroll: true });
  }, 50);
};

const CAMPOS_REFRACCION = Object.keys(ETIQUETAS_CAMPOS);

const pestanaDeCampo = (nombreCampo) => {
  if (!nombreCampo) return 'entrevista';
  if (
    [
      'nombre',
      'cedula',
      'fecha',
      'fecha_nacimiento',
      'telefono',
      'correo',
      'alias',
      'antecedentes',
    ].includes(nombreCampo)
  ) {
    return 'entrevista';
  }
  if (nombreCampo.startsWith('av') || nombreCampo.startsWith('lenso_')) return 'agudeza';
  if (nombreCampo === 'notas_clinicas') return 'receta';
  return 'refraccion';
};

const formatearDioptria = (num) => {
  if (Number.isNaN(num)) return '';
  if (Math.abs(num) < 0.001) return '0.00';
  return `${num > 0 ? '+' : ''}${num.toFixed(2)}`;
};

const BotonCopiarColumnaOI = ({ onClick, concepto }) => (
  <button
    type="button"
    onClick={onClick}
    title={`Copiar ${concepto} de OD a OI`}
    className="block w-full text-[9px] font-bold text-teal-800 bg-teal-50/80 hover:bg-teal-100 border-t border-teal-200/70 py-0.5 leading-none transition-colors"
  >
    ↓ OI
  </button>
);

const resumenEquivalenciasLejos = (val) => {
  const limpio = safeString(val).trim();
  if (!limpio) return undefined;
  return `Snellen: ${formatearAVLejos(limpio, 'snellen')} | Decimal: ${formatearAVLejos(limpio, 'decimal')} | LogMAR: ${formatearAVLejos(limpio, 'logmar')}`;
};

const resumenEquivalenciasCerca = (val) => {
  const limpio = safeString(val).trim();
  if (!limpio) return undefined;
  return `Jaeger: ${formatearAVCerca(limpio, 'jaeger')} | Decimal: ${formatearAVCerca(limpio, 'decimal')} | LogMAR: ${formatearAVCerca(limpio, 'logmar')}`;
};

const CeldaDioptriaConSelector = ({
  tipo,
  ojo,
  nombreCampo,
  etiquetaAria,
  valor,
  manejarCambio,
  claseInputRef,
  onAbrirSelector,
  extraClase = '',
  children,
}) => (
  <td className="border-r p-0 align-top">
    <div className="flex items-stretch">
      <input
        name={nombreCampo}
        aria-label={etiquetaAria}
        value={safeString(valor)}
        onChange={manejarCambio}
        className={claseInputRef(nombreCampo, `focus:bg-blue-50 text-gray-900 ${extraClase}`)}
      />
      <button
        type="button"
        onClick={() =>
          onAbrirSelector({
            tipo,
            ojo,
            nombreCampo,
            valorActual: safeString(valor),
          })
        }
        title={`Abrir cuadrícula rápida de ${tipo}`}
        aria-label={`Selector rápido de ${etiquetaAria}`}
        className="px-1.5 bg-slate-50 hover:bg-teal-100 text-slate-500 hover:text-teal-900 border-l border-slate-200 text-[10px] font-black transition-colors shrink-0"
      >
        ▾
      </button>
    </div>
    {children}
  </td>
);

const FilaRefraccionPura = ({
  ojo,
  label,
  paciente,
  manejarCambio,
  claseInputRef,
  onCopiarCampoAOI,
  onAbrirSelector,
}) => (
  <tr className={ojo === 'od' ? 'border-b hover:bg-gray-50' : 'hover:bg-gray-50'}>
    <td className="p-2 border-r font-extrabold text-center bg-gray-50 text-gray-800">{label}</td>
    <CeldaDioptriaConSelector
      tipo="esfera"
      ojo={ojo}
      nombreCampo={`esfera_${ojo}`}
      etiquetaAria={etiqueta(ojo, 'Esfera')}
      valor={paciente[`esfera_${ojo}`]}
      manejarCambio={manejarCambio}
      claseInputRef={claseInputRef}
      onAbrirSelector={onAbrirSelector}
      extraClase="font-bold"
    >
      {ojo === 'od' && <BotonCopiarColumnaOI concepto="esfera" onClick={() => onCopiarCampoAOI('esfera')} />}
    </CeldaDioptriaConSelector>

    <CeldaDioptriaConSelector
      tipo="cilindro"
      ojo={ojo}
      nombreCampo={`cilindro_${ojo}`}
      etiquetaAria={etiqueta(ojo, 'Cilindro')}
      valor={paciente[`cilindro_${ojo}`]}
      manejarCambio={manejarCambio}
      claseInputRef={claseInputRef}
      onAbrirSelector={onAbrirSelector}
      extraClase="font-bold"
    >
      {ojo === 'od' && <BotonCopiarColumnaOI concepto="cilindro" onClick={() => onCopiarCampoAOI('cilindro')} />}
    </CeldaDioptriaConSelector>

    <CeldaDioptriaConSelector
      tipo="eje"
      ojo={ojo}
      nombreCampo={`eje_${ojo}`}
      etiquetaAria={etiqueta(ojo, 'Eje')}
      valor={paciente[`eje_${ojo}`]}
      manejarCambio={manejarCambio}
      claseInputRef={claseInputRef}
      onAbrirSelector={onAbrirSelector}
    >
      {ojo === 'od' && <BotonCopiarColumnaOI concepto="eje" onClick={() => onCopiarCampoAOI('eje')} />}
    </CeldaDioptriaConSelector>

    <CeldaDioptriaConSelector
      tipo="adicion"
      ojo={ojo}
      nombreCampo={`adicion_${ojo}`}
      etiquetaAria={etiqueta(ojo, 'Adición')}
      valor={paciente[`adicion_${ojo}`]}
      manejarCambio={manejarCambio}
      claseInputRef={claseInputRef}
      onAbrirSelector={onAbrirSelector}
    >
      {ojo === 'od' && <BotonCopiarColumnaOI concepto="adición" onClick={() => onCopiarCampoAOI('adicion')} />}
    </CeldaDioptriaConSelector>

    <CeldaDioptriaConSelector
      tipo="dnp"
      ojo={ojo}
      nombreCampo={`dnp_${ojo}`}
      etiquetaAria={etiqueta(ojo, 'Distancia naso-pupilar')}
      valor={paciente[`dnp_${ojo}`]}
      manejarCambio={manejarCambio}
      claseInputRef={claseInputRef}
      onAbrirSelector={onAbrirSelector}
    >
      {ojo === 'od' && <BotonCopiarColumnaOI concepto="DNP" onClick={() => onCopiarCampoAOI('dnp')} />}
    </CeldaDioptriaConSelector>

    <td className="border-r p-0 align-top">
      <input
        name={`altura_${ojo}`}
        aria-label={etiqueta(ojo, 'Altura pupilar')}
        value={safeString(paciente[`altura_${ojo}`])}
        onChange={manejarCambio}
        className={claseInputRef(`altura_${ojo}`, 'focus:bg-blue-50 text-gray-900')}
      />
      {ojo === 'od' && <BotonCopiarColumnaOI concepto="altura" onClick={() => onCopiarCampoAOI('altura')} />}
    </td>

    <td className="border-r p-0 bg-teal-50/20 align-middle">
      <input
        readOnly
        aria-label={etiqueta(ojo, 'Cerca, suma de esfera y adición, calculado')}
        value={calcularCerca(paciente[`esfera_${ojo}`], paciente[`adicion_${ojo}`])}
        className="w-full p-2 bg-transparent outline-none focus:ring-2 focus:ring-teal-500 font-bold text-center text-teal-900"
        title="Calculado automáticamente"
      />
    </td>

    <td className="border-r p-0 bg-blue-50/20 align-middle">
      <input
        name={`avcl_${ojo}`}
        aria-label={etiqueta(ojo, 'Agudeza visual de lejos con corrección')}
        value={safeString(paciente[`avcl_${ojo}`])}
        onChange={manejarCambio}
        title={resumenEquivalenciasLejos(paciente[`avcl_${ojo}`])}
        placeholder="20/20"
        className={claseInputRef(`avcl_${ojo}`, 'focus:bg-blue-100 bg-transparent font-semibold text-blue-900')}
      />
    </td>

    <td className="p-0 bg-blue-50/20 align-middle">
      <input
        name={`avcc_${ojo}`}
        aria-label={etiqueta(ojo, 'Agudeza visual de cerca con corrección')}
        value={safeString(paciente[`avcc_${ojo}`])}
        onChange={manejarCambio}
        title={resumenEquivalenciasCerca(paciente[`avcc_${ojo}`])}
        placeholder="J1"
        className={claseInputRef(`avcc_${ojo}`, 'focus:bg-blue-100 bg-transparent font-semibold text-blue-900')}
      />
    </td>
  </tr>
);

const FilaLensometria = ({ ojo, label, paciente, manejarCambio }) => (
  <tr className={ojo === 'od' ? 'border-b hover:bg-gray-50' : 'hover:bg-gray-50'}>
    <td className="p-1.5 border-r font-extrabold bg-gray-50 text-gray-800">{label}</td>
    <td className="border-r p-0"><input name={`lenso_esf_${ojo}`} aria-label={etiqueta(ojo, 'Lensometría esfera')} value={safeString(paciente[`lenso_esf_${ojo}`])} onChange={manejarCambio} className="w-full p-2 outline-none focus:ring-2 focus:ring-teal-500 text-center focus:bg-teal-50 text-gray-900" /></td>
    <td className="border-r p-0"><input name={`lenso_cil_${ojo}`} aria-label={etiqueta(ojo, 'Lensometría cilindro')} value={safeString(paciente[`lenso_cil_${ojo}`])} onChange={manejarCambio} className="w-full p-2 outline-none focus:ring-2 focus:ring-teal-500 text-center focus:bg-teal-50 text-gray-900" /></td>
    <td className="border-r p-0"><input name={`lenso_eje_${ojo}`} aria-label={etiqueta(ojo, 'Lensometría eje')} value={safeString(paciente[`lenso_eje_${ojo}`])} onChange={manejarCambio} className="w-full p-2 outline-none focus:ring-2 focus:ring-teal-500 text-center focus:bg-teal-50 text-gray-900" /></td>
    <td className="border-r p-0"><input name={`lenso_add_${ojo}`} aria-label={etiqueta(ojo, 'Lensometría adición')} value={safeString(paciente[`lenso_add_${ojo}`])} onChange={manejarCambio} className="w-full p-2 outline-none focus:ring-2 focus:ring-teal-500 text-center focus:bg-teal-50 text-gray-900" /></td>
    <td className="border-r p-0 bg-blue-50/30"><input name={`lenso_avl_${ojo}`} aria-label={etiqueta(ojo, 'Lensometría agudeza de lejos')} value={safeString(paciente[`lenso_avl_${ojo}`])} onChange={manejarCambio} placeholder="20/20" className="w-full p-2 bg-transparent outline-none focus:ring-2 focus:ring-teal-500 text-center focus:bg-blue-100 font-semibold text-blue-900" /></td>
    <td className="p-0 bg-blue-50/30"><input name={`lenso_avc_${ojo}`} aria-label={etiqueta(ojo, 'Lensometría agudeza de cerca')} value={safeString(paciente[`lenso_avc_${ojo}`])} onChange={manejarCambio} placeholder="J1" className="w-full p-2 bg-transparent outline-none focus:ring-2 focus:ring-teal-500 text-center focus:bg-blue-100 font-semibold text-blue-900" /></td>
  </tr>
);

const BloqueAutoRef = ({ ojo, label, paciente, manejarCambio }) => (
  <Fragment>
    <tr className="border-b hover:bg-gray-50">
      <td className="p-1.5 border-r font-extrabold bg-gray-50 text-gray-800" rowSpan="2">{label}</td>
      <td className="border-r p-0"><input name={`auto_esf_${ojo}`} aria-label={etiqueta(ojo, 'Autorrefractometría esfera')} value={safeString(paciente[`auto_esf_${ojo}`])} onChange={manejarCambio} className="w-full p-2 outline-none focus:ring-2 focus:ring-teal-500 text-center focus:bg-teal-50 border-b border-gray-100 text-gray-900" /></td>
      <td className="border-r p-0"><input name={`auto_cil_${ojo}`} aria-label={etiqueta(ojo, 'Autorrefractometría cilindro')} value={safeString(paciente[`auto_cil_${ojo}`])} onChange={manejarCambio} className="w-full p-2 outline-none focus:ring-2 focus:ring-teal-500 text-center focus:bg-teal-50 border-b border-gray-100 text-gray-900" /></td>
      <td className="p-0"><input name={`auto_eje_${ojo}`} aria-label={etiqueta(ojo, 'Autorrefractometría eje')} value={safeString(paciente[`auto_eje_${ojo}`])} onChange={manejarCambio} className="w-full p-2 outline-none focus:ring-2 focus:ring-teal-500 text-center focus:bg-teal-50 border-b border-gray-100 text-gray-900" /></td>
    </tr>
    <tr className={ojo === 'od' ? 'border-b hover:bg-gray-50' : 'hover:bg-gray-50'}>
      <td className="border-r p-0"><input name={`auto_esf_${ojo}_2`} aria-label={etiqueta(ojo, 'Autorrefractometría esfera, segunda medida')} value={safeString(paciente[`auto_esf_${ojo}_2`])} onChange={manejarCambio} className="w-full p-2 outline-none focus:ring-2 focus:ring-teal-500 text-center focus:bg-teal-50 text-gray-900" /></td>
      <td className="border-r p-0"><input name={`auto_cil_${ojo}_2`} aria-label={etiqueta(ojo, 'Autorrefractometría cilindro, segunda medida')} value={safeString(paciente[`auto_cil_${ojo}_2`])} onChange={manejarCambio} className="w-full p-2 outline-none focus:ring-2 focus:ring-teal-500 text-center focus:bg-teal-50 text-gray-900" /></td>
      <td className="p-0"><input name={`auto_eje_${ojo}_2`} aria-label={etiqueta(ojo, 'Autorrefractometría eje, segunda medida')} value={safeString(paciente[`auto_eje_${ojo}_2`])} onChange={manejarCambio} className="w-full p-2 outline-none focus:ring-2 focus:ring-teal-500 text-center focus:bg-teal-50 text-gray-900" /></td>
    </tr>
  </Fragment>
);

const BloqueQueratometria = ({ ojo, label, paciente, manejarCambio }) => {
  const k1 = parseFloat(paciente[`k1_d_${ojo}`]);
  const k2 = parseFloat(paciente[`k2_d_${ojo}`]);
  const eje1 = parseFloat(paciente[`eje_k1_${ojo}`]);
  const eje2 = parseFloat(paciente[`eje_k2_${ojo}`]);
  const k1Valido = !isNaN(k1) && k1 > 30 && k1 < 60;
  const k2Valido = !isNaN(k2) && k2 > 30 && k2 < 60;
  const k1Alta = esQueratometriaAlta(paciente, `k1_d_${ojo}`);
  const k2Alta = esQueratometriaAlta(paciente, `k2_d_${ojo}`);

  const k1mm = k1Valido ? (337.5 / k1).toFixed(2) : '';
  const k2mm = k2Valido ? (337.5 / k2).toFixed(2) : '';
  const astig = k1Valido && k2Valido ? Math.abs(k2 - k1).toFixed(2) : '';

  const ejeAstig =
    k1Valido && k2Valido
      ? k1 <= k2
        ? safeString(paciente[`eje_k1_${ojo}`])
        : safeString(paciente[`eje_k2_${ojo}`])
      : '';

  let perpendiculares = true;
  if (!isNaN(eje1) && !isNaN(eje2)) {
    let diff = Math.abs(eje1 - eje2) % 180;
    if (diff > 90) diff = 180 - diff;
    perpendiculares = Math.abs(diff - 90) <= 5;
  }

  return (
    <Fragment>
      <tr className={ojo === 'od' ? 'border-b' : 'border-b border-t-2 border-gray-300'}>
        <td className="p-1 border-r font-extrabold bg-gray-50 text-sm text-gray-800" rowSpan="3">{label}</td>
        <td className="border-r border-b p-2">
          <div className="flex justify-between items-center gap-1">
            <span className="text-xs font-bold text-gray-700">K1(pla)</span>
            <input name={`k1_d_${ojo}`} aria-label={etiqueta(ojo, 'Queratometría K1 en dioptrías')} value={safeString(paciente[`k1_d_${ojo}`])} onChange={manejarCambio} className={claseQueratometria(k1Alta)} aria-invalid={k1Alta} aria-describedby={k1Alta ? `alerta-k1-${ojo}` : undefined} title={k1Alta ? `Valor alto: supera ${LIMITE_QUERATOMETRIA.toFixed(2)} D` : ''} />
            {k1Alta && <span id={`alerta-k1-${ojo}`} role="status" className="text-[9px] font-black text-red-600">ALTA</span>}
          </div>
        </td>
        <td className="border-r border-b p-2 bg-gray-50">
          <div className="flex justify-between items-center gap-1">
            <span className="text-xs font-bold text-gray-700">K1</span>
            <input readOnly aria-label={etiqueta(ojo, 'Radio de curvatura K1, calculado como 337.5 dividido para K1')} value={k1mm} className="w-14 p-1 bg-transparent outline-none focus:ring-2 focus:ring-teal-500 font-black text-gray-900 text-center text-sm" title="Calculado: 337.5 / K1" />
          </div>
        </td>
        <td className="border-r border-b p-2">
          <div className="flex justify-between items-center gap-1">
            <span className="text-xs font-bold text-gray-700">Rad1</span>
            <input name={`eje_k1_${ojo}`} aria-label={etiqueta(ojo, 'Eje de K1')} value={safeString(paciente[`eje_k1_${ojo}`])} onChange={manejarCambio} className="w-14 p-1 border border-gray-300 rounded outline-none text-center text-sm font-bold focus:ring-1 focus:ring-teal-500 text-gray-900" placeholder="°" />
          </div>
        </td>
        <td className="p-1" rowSpan="3">
          <textarea name={`obs_k_${ojo}`} aria-label={etiqueta(ojo, 'Observaciones de queratometría')} value={safeString(paciente[`obs_k_${ojo}`])} onChange={manejarCambio} className="w-full h-full min-h-[90px] p-2 border border-gray-300 rounded outline-none resize-none text-xs bg-gray-50 focus:bg-white focus:ring-1 focus:ring-teal-500 text-gray-800" placeholder="Notas..."></textarea>
        </td>
      </tr>
      <tr className="border-b">
        <td className="border-r border-b p-2">
          <div className="flex justify-between items-center gap-1">
            <span className="text-xs font-bold text-gray-700">K2(cur)</span>
            <input name={`k2_d_${ojo}`} aria-label={etiqueta(ojo, 'Queratometría K2 en dioptrías')} value={safeString(paciente[`k2_d_${ojo}`])} onChange={manejarCambio} className={claseQueratometria(k2Alta)} aria-invalid={k2Alta} aria-describedby={k2Alta ? `alerta-k2-${ojo}` : undefined} title={k2Alta ? `Valor alto: supera ${LIMITE_QUERATOMETRIA.toFixed(2)} D` : ''} />
            {k2Alta && <span id={`alerta-k2-${ojo}`} role="status" className="text-[9px] font-black text-red-600">ALTA</span>}
          </div>
        </td>
        <td className="border-r border-b p-2 bg-gray-50">
          <div className="flex justify-between items-center gap-1">
            <span className="text-xs font-bold text-gray-700">K2</span>
            <input readOnly aria-label={etiqueta(ojo, 'Radio de curvatura K2, calculado como 337.5 dividido para K2')} value={k2mm} className="w-14 p-1 bg-transparent outline-none focus:ring-2 focus:ring-teal-500 font-black text-gray-900 text-center text-sm" title="Calculado: 337.5 / K2" />
          </div>
        </td>
        <td className="border-r border-b p-2">
          <div className="flex justify-between items-center gap-1">
            <span className="text-xs font-bold text-gray-700">Rad2</span>
            <input name={`eje_k2_${ojo}`} aria-label={etiqueta(ojo, 'Eje de K2')} value={safeString(paciente[`eje_k2_${ojo}`])} onChange={manejarCambio} className={`w-14 p-1 border rounded outline-none text-center text-sm font-bold focus:ring-1 focus:ring-teal-500 text-gray-900 ${perpendiculares ? 'border-gray-300' : 'border-amber-400 bg-amber-50'}`} placeholder="°" title={perpendiculares ? '' : 'Aviso: Rad1 y Rad2 no son perpendiculares (deberían diferir ~90°) — revisa la lectura'} />
          </div>
        </td>
      </tr>
      <tr className="bg-teal-50/40">
        <td className="border-r p-2">
          <div className="flex justify-between items-center gap-1">
            <span className="text-xs font-black text-teal-900">Ast.Cor</span>
            <input readOnly aria-label={etiqueta(ojo, 'Astigmatismo corneal, diferencia entre K2 y K1')} value={astig} className="w-14 p-1 bg-white border border-teal-400 rounded outline-none focus:ring-2 focus:ring-teal-500 font-black text-teal-900 text-center text-sm shadow-sm" title="Calculado: |K2 - K1|" />
          </div>
        </td>
        <td className="border-r p-2 bg-gray-50"></td>
        <td className="border-r p-2">
          <div className="flex justify-between items-center gap-1">
            <span className="text-xs font-bold text-gray-700">Eje</span>
            <input readOnly aria-label={etiqueta(ojo, 'Eje del astigmatismo, meridiano más plano')} value={ejeAstig} className="w-14 p-1 bg-white border border-teal-400 rounded outline-none focus:ring-2 focus:ring-teal-500 font-black text-teal-900 text-center text-sm shadow-sm" title="Calculado: eje del meridiano más plano" />
          </div>
        </td>
      </tr>
    </Fragment>
  );
};

export default function Clinica({
  paciente, setPaciente, estadoInicial, editandoId, setEditandoId,
  guardarPacienteClinico: alGuardarPacienteClinico, manejarCambio, edadActual, claseInputRef, historial, cedulasArchivadas,
  guardando, intentosGuardado = 0,
}) {
  const [pestanaActiva, setPestanaActiva] = useState('entrevista');
  const [selectorDioptria, setSelectorDioptria] = useState(null);
  const [mostrarApoyoRefraccion, setMostrarApoyoRefraccion] = useState(false);
  const [traeLentesPrevios, setTraeLentesPrevios] = useState(() =>
    Boolean(
      safeString(paciente?.lenso_esf_od).trim() ||
        safeString(paciente?.lenso_esf_oi).trim() ||
        safeString(paciente?.lenso_cil_od).trim() ||
        safeString(paciente?.lenso_cil_oi).trim() ||
        safeString(paciente?.lenso_avl_od).trim() ||
        safeString(paciente?.lenso_avl_oi).trim()
    )
  );

  const [sugerenciasCedula, setSugerenciasCedula] = useState([]);
  const [mostrarSugerencias, setMostrarSugerencias] = useState(false);
  const [sugerenciasNube, setSugerenciasNube] = useState([]);
  const [formatoLejos, setFormatoLejos] = useState('snellen');
  const [formatoCerca, setFormatoCerca] = useState('jaeger');
  const [cartillaAbierta, setCartillaAbierta] = useState(false);
  const [resultadosLectura, setResultadosLectura] = useState([]);
  const [conflictoLectura, setConflictoLectura] = useState(null);
  const timerNube = useRef(null);
  const contadorPeticion = useRef(0);
  const contenedorCedulaRef = useRef(null);
  const pacienteRef = useRef(paciente);

  useEffect(() => {
    pacienteRef.current = paciente;
  }, [paciente]);

  const [esMenor, setEsMenor] = useState(false);
  const [tutor, setTutor] = useState({ nombre: '', parentesco: 'Madre', telefono: '', correo: '' });
  const [datosPediatricos, setDatosPediatricos] = useState({ tipoParto: 'Normal', desarrollo: '', observaciones: '' });
  const [antecedentesRapidos, setAntecedentesRapidos] = useState({ personales: [], oculares: [], habitos: [] });

  useEffect(() => () => { if (timerNube.current) clearTimeout(timerNube.current); }, []);

  const faltantesRefraccion = refraccionFaltante(paciente);

  const irACampoConPestana = (nombreCampo) => {
    if (!nombreCampo) return;
    setPestanaActiva(pestanaDeCampo(nombreCampo));
    irAlCampoClinico(nombreCampo);
  };

  const irAlPrimerFaltante = () => irACampoConPestana(faltantesRefraccion[0]?.campo);

  useEffect(() => {
    if (!intentosGuardado) return undefined;
    const timer = setTimeout(() => {
      const actual = pacienteRef.current || {};
      if (!safeString(actual.nombre).trim()) {
        setPestanaActiva('entrevista');
        irAlCampoClinico('nombre');
        return;
      }
      if (!safeString(actual.cedula).trim()) {
        setPestanaActiva('entrevista');
        irAlCampoClinico('cedula');
        return;
      }
      const primerVacio = CAMPOS_REFRACCION.find((campo) => !safeString(actual[campo]).trim());
      if (primerVacio) {
        setPestanaActiva(pestanaDeCampo(primerVacio));
        irAlCampoClinico(primerVacio);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [intentosGuardado]);

  useEffect(() => {
    const clickFuera = (e) => {
      if (contenedorCedulaRef.current && !contenedorCedulaRef.current.contains(e.target)) {
        setMostrarSugerencias(false);
      }
    };
    document.addEventListener('mousedown', clickFuera);
    return () => document.removeEventListener('mousedown', clickFuera);
  }, []);

  const pintarSugerencias = (texto, listaNube) => {
    const encontradas = buscarCoincidenciasPacientes({
      locales: historial || [],
      nube: listaNube || [],
      texto,
    });
    setSugerenciasCedula(encontradas);
    setMostrarSugerencias(encontradas.length > 0);
    return encontradas;
  };

  const completarDesdeCedula = (texto, encontradas) => {
    if (editandoId) return;
    const clave = normalizeCedula(texto);
    if (!clave) return;
    const exactos = (encontradas || []).filter((h) => normalizeCedula(h?.cedula) === clave);
    if (exactos.length !== 1) return;
    const extra = datosParaCompletarPaciente({ paciente: exactos[0], actual: paciente });
    if (!extra) return;
    setPaciente((prev) => {
      if (normalizeCedula(prev.cedula) !== clave) return prev;
      const siguiente = { ...prev };
      for (const [campo, valor] of Object.entries(extra)) {
        if (!safeString(prev[campo]).trim()) siguiente[campo] = valor;
      }
      return siguiente;
    });
  };

  const manejarEscrituraCedula = (e) => {
    manejarCambio(e);
    const val = e.target.value.trim();

    completarDesdeCedula(val, pintarSugerencias(val, sugerenciasNube));

    if (timerNube.current) clearTimeout(timerNube.current);
    if (val.length >= 3 && navigator.onLine) {
      const turnoActual = ++contadorPeticion.current;
      timerNube.current = setTimeout(async () => {
        try {
          const resultados = await buscarPacientesEnSupabase(val);
          if (turnoActual !== contadorPeticion.current) return;
          const borradas = new Set((cedulasArchivadas || []).map(normalizeCedula));
          const nube = (resultados || [])
            .filter((r) => safeString(r?.nombre) !== 'CONSUMIDOR FINAL')
            .filter((r) => !borradas.has(normalizeCedula(r?.cedula)))
            .slice(0, 5);
          setSugerenciasNube(nube);
          completarDesdeCedula(val, pintarSugerencias(val, nube));
        } catch {
          /* silencioso si falla la red */
        }
      }, 400);
    } else {
      setSugerenciasNube([]);
    }
  };

  const seleccionarPacienteSugerido = (pac) => {
    setPaciente({
      ...estadoInicial,
      cedula: pac.cedula || '',
      nombre: pac.nombre || '',
      alias: pac.alias || '',
      telefono: pac.telefono || '',
      correo: pac.correo || '',
      fecha_nacimiento: pac.fecha_nacimiento || '',
      antecedentes: pac.antecedentes || '',
    });
    if (pac.fecha_nacimiento) {
      setEsMenor(calcularEsMenorEdad(pac.fecha_nacimiento));
    }
    setSugerenciasNube([]);
    setMostrarSugerencias(false);
  };

  const manejarCambioConEdad = (e) => {
    manejarCambio(e);
    if (e.target.name === 'fecha_nacimiento') {
      setEsMenor(calcularEsMenorEdad(e.target.value));
    }
  };

  const actualizarCampoPaciente = (campo, valor) => {
    setPaciente((prev) => ({
      ...prev,
      [campo]: valor,
    }));
  };

  const actualizarAntecedentesRapidos = (nuevoObj) => {
    setAntecedentesRapidos(nuevoObj);
    const partes = [
      ...(nuevoObj.personales || []),
      ...(nuevoObj.oculares || []),
      ...(nuevoObj.habitos || []),
    ].filter((x) => x !== 'Ninguno');
    if (partes.length > 0) {
      setPaciente((prev) => ({
        ...prev,
        antecedentes: partes.join(', '),
      }));
    }
  };

  const transponerOjo = (ojo) => {
    setPaciente((prev) => {
      const esf = parseFloat(prev[`esfera_${ojo}`]);
      const cil = parseFloat(prev[`cilindro_${ojo}`]);
      const eje = parseInt(prev[`eje_${ojo}`], 10);
      if (Number.isNaN(esf) || Number.isNaN(cil) || Math.abs(cil) < 0.001) return prev;
      const nuevaEsf = esf + cil;
      const nuevoCil = -cil;
      const nuevoEje = Number.isNaN(eje) ? '' : String(((eje + 90 - 1 + 180) % 180) + 1);
      return {
        ...prev,
        [`esfera_${ojo}`]: formatearDioptria(nuevaEsf),
        [`cilindro_${ojo}`]: formatearDioptria(nuevoCil),
        [`eje_${ojo}`]: nuevoEje,
      };
    });
  };

  const copiarCampoAOI = (prefijo) => {
    setPaciente((prev) => ({
      ...prev,
      [`${prefijo}_oi`]: prev[`${prefijo}_od`],
    }));
  };

  const copiarODaOI = () => {
    setPaciente((prev) => ({
      ...prev,
      esfera_oi: prev.esfera_od,
      cilindro_oi: prev.cilindro_od,
      eje_oi: prev.eje_od,
      adicion_oi: prev.adicion_od,
      dnp_oi: prev.dnp_od,
      altura_oi: prev.altura_od,
    }));
  };

  const copiarLensometriaARefraccion = () => {
    setPaciente((prev) => ({
      ...prev,
      esfera_od: prev.lenso_esf_od || prev.esfera_od,
      cilindro_od: prev.lenso_cil_od || prev.cilindro_od,
      eje_od: prev.lenso_eje_od || prev.eje_od,
      adicion_od: prev.lenso_add_od || prev.adicion_od,
      esfera_oi: prev.lenso_esf_oi || prev.esfera_oi,
      cilindro_oi: prev.lenso_cil_oi || prev.cilindro_oi,
      eje_oi: prev.lenso_eje_oi || prev.eje_oi,
      adicion_oi: prev.lenso_add_oi || prev.adicion_oi,
    }));
    setPestanaActiva('refraccion');
  };

  const igualarAVRefraccionAOD = () => {
    setPaciente((prev) => ({
      ...prev,
      avsl_oi: prev.avsl_od,
      avsc_oi: prev.avsc_od,
      avcl_oi: prev.avcl_od,
      avcc_oi: prev.avcc_od,
      esfera_oi: prev.esfera_od,
      cilindro_oi: prev.cilindro_od,
      eje_oi: prev.eje_od,
      adicion_oi: prev.adicion_od,
      dnp_oi: prev.dnp_od,
      altura_oi: prev.altura_od,
    }));
  };

  const aplicarRetinoscopiaARx = (valores) => {
    setPaciente((prev) => ({ ...prev, ...valores }));
  };

  const valorCartillaSegunFormato = (item, formato = formatoCerca) => {
    if (!item || item.noLeyo) return '';
    if (formato === 'decimal') return item.avDecimal;
    if (formato === 'logmar') return item.avLogmar;
    return item.avJaeger;
  };

  const aplicarCamposCartilla = (corridas, formato = formatoCerca) => {
    const cambios = {};
    for (const item of corridas) {
      if (item.noLeyo) continue;
      const valor = valorCartillaSegunFormato(item, formato);
      if (!valor) continue;
      const sufijo = item.correccion === 'con_lente' ? 'avcc' : 'avsc';
      if (item.ojo === 'OD' || item.ojo === 'AO') {
        cambios[`${sufijo}_od`] = valor;
      }
      if (item.ojo === 'OI' || item.ojo === 'AO') {
        cambios[`${sufijo}_oi`] = valor;
      }
    }
    if (Object.keys(cambios).length > 0) {
      setPaciente((prev) => ({ ...prev, ...cambios }));
    }
  };

  const manejarPasarCartillaAlExamen = (corridas, formato = formatoCerca) => {
    if (!Array.isArray(corridas) || corridas.length === 0) {
      setCartillaAbierta(false);
      return;
    }

    setResultadosLectura(corridas);
    setCartillaAbierta(false);

    const conflictos = [];
    for (const item of corridas) {
      if (item.noLeyo) continue;
      const nuevoVal = valorCartillaSegunFormato(item, formato);
      if (!nuevoVal) continue;
      const sufijo = item.correccion === 'con_lente' ? 'avcc' : 'avsc';
      const etiquetaCorr = item.correccion === 'con_lente' ? 'C/C' : 'S/C';
      if ((item.ojo === 'OD' || item.ojo === 'AO') && safeString(paciente?.[`${sufijo}_od`]).trim()) {
        conflictos.push({
          ojo: 'OD',
          etiquetaCorr,
          nuevo: nuevoVal,
          anterior: safeString(paciente?.[`${sufijo}_od`]).trim(),
        });
      }
      if ((item.ojo === 'OI' || item.ojo === 'AO') && safeString(paciente?.[`${sufijo}_oi`]).trim()) {
        conflictos.push({
          ojo: 'OI',
          etiquetaCorr,
          nuevo: nuevoVal,
          anterior: safeString(paciente?.[`${sufijo}_oi`]).trim(),
        });
      }
    }

    if (conflictos.length > 0) {
      setConflictoLectura({ corridas, formato, conflictos });
      return;
    }

    aplicarCamposCartilla(corridas, formato);
  };

  const guardarPacienteClinico = async (modo = 'solo_guardar') => {
    const clavePaciente =
      safeString(paciente?.patient_id || paciente?.paciente_id || paciente?.id).trim() ||
      normalizeCedula(paciente?.cedula);
    const hayExtras = Boolean(
      esMenor ||
        safeString(tutor.nombre).trim() ||
        Object.values(datosPediatricos || {}).some(Boolean) ||
        Object.values(antecedentesRapidos || {}).some(Boolean)
    );
    if (clavePaciente && hayExtras) {
      void guardarTutorYAntecedentesPaciente({
        pacienteId: clavePaciente,
        esMenor,
        tutorNombre: tutor.nombre,
        tutorParentesco: tutor.parentesco,
        tutorTelefono: tutor.telefono,
        tutorCorreo: tutor.correo,
        datosPediatricos,
        antecedentesEstructurados: antecedentesRapidos,
      }).catch(() => {});
    }

    if (modo === 'pendiente_examen') {
      const actualNotas = safeString(paciente?.notas_clinicas).trim();
      if (!actualNotas.toUpperCase().includes('PENDIENTE DE EXAMEN')) {
        setPaciente((prev) => ({
          ...prev,
          notas_clinicas: actualNotas ? `${actualNotas} • PENDIENTE DE EXAMEN` : 'PENDIENTE DE EXAMEN',
        }));
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }

    const res = await alGuardarPacienteClinico();
    if (modo === 'realizar_examen') {
      setPestanaActiva('refraccion');
      irAlCampoClinico('esfera_od');
    }
    return res;
  };

  const [visitaSeleccionadaId, setVisitaSeleccionadaId] = useState('');

  const cedulaActual = safeString(paciente?.cedula);
  const visitasAnteriores = useMemo(
    () =>
      (historial || []).filter(
        (h) =>
          safeString(h?.cedula) === cedulaActual &&
          cedulaActual !== '' &&
          safeString(h?.nombre) !== 'CONSUMIDOR FINAL'
      ),
    [historial, cedulaActual]
  );

  const cargarVisitaAnterior = (e) => {
    const id = e.target.value;
    setVisitaSeleccionadaId(id);
    if (!id) return;
    const encontrada = visitasAnteriores.find((v) => String(v.id) === String(id));
    if (encontrada) {
      setPaciente((prev) => ({
        ...prev,
        ...encontrada,
        id: prev.id,
        fecha: prev.fecha,
        cedula: prev.cedula || encontrada.cedula,
        nombre: prev.nombre || encontrada.nombre,
        telefono: prev.telefono || encontrada.telefono,
        correo: prev.correo || encontrada.correo,
      }));
    }
  };

  const resumenAO = useMemo(() => {
    const odLejos = safeString(paciente?.avcl_od || paciente?.avsl_od).trim();
    const oiLejos = safeString(paciente?.avcl_oi || paciente?.avsl_oi).trim();
    const odCerca = safeString(paciente?.avcc_od || paciente?.avsc_od).trim();
    const oiCerca = safeString(paciente?.avcc_oi || paciente?.avsc_oi).trim();
    return {
      lejos: odLejos || oiLejos ? formatearAVLejos(odLejos || oiLejos, formatoLejos) : '—',
      cerca: odCerca || oiCerca ? formatearAVCerca(odCerca || oiCerca, formatoCerca) : '—',
    };
  }, [paciente, formatoLejos, formatoCerca]);

  const cilindroPositivoOD = parseFloat(paciente?.cilindro_od) > 0.001;
  const cilindroPositivoOI = parseFloat(paciente?.cilindro_oi) > 0.001;

  const idxPestana = PESTANAS_CLINICA.findIndex((p) => p.id === pestanaActiva);
  const pestanaAnterior = idxPestana > 0 ? PESTANAS_CLINICA[idxPestana - 1] : null;
  const pestanaSiguiente =
    idxPestana < PESTANAS_CLINICA.length - 1 ? PESTANAS_CLINICA[idxPestana + 1] : null;

  return (
    <div className="bg-white rounded-2xl shadow-sm p-4 sm:p-6 border border-slate-200 space-y-5 relative pb-10">
      {/* Cabecera compacta estilo Examen Visual */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center border-b border-slate-200 pb-3.5 gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg sm:text-xl font-black text-slate-900">
              {editandoId ? 'Editando Examen Visual' : 'Examen Visual'}
            </h2>
            {(safeString(paciente.nombre).trim() || safeString(paciente.cedula).trim()) && (
              <span className="px-2.5 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-900 font-bold text-xs">
                {safeString(paciente.nombre).trim() || safeString(paciente.cedula).trim()}
                {edadActual !== '' ? ` · ${edadActual} años` : ''}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Flujo clínico paso a paso · navega entre pestañas o usa Siguiente / Anterior.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-end">
          {editandoId && (
            <button
              type="button"
              disabled={guardando}
              onClick={() => {
                setEditandoId(null);
                setPaciente(estadoInicial);
              }}
              className="bg-slate-500 hover:bg-slate-600 text-white px-3.5 py-2 rounded-lg font-bold text-xs transition-colors disabled:opacity-50"
            >
              Cancelar
            </button>
          )}
          <button
            type="button"
            onClick={() => guardarPacienteClinico('solo_guardar')}
            disabled={guardando}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs transition-colors disabled:opacity-50"
          >
            Solo guardar
          </button>
          <button
            type="button"
            onClick={() => guardarPacienteClinico('pendiente_examen')}
            disabled={guardando}
            className="px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition-colors disabled:opacity-50"
          >
            Dejar pendiente
          </button>
          <button
            type="button"
            onClick={() => guardarPacienteClinico('realizar_examen')}
            disabled={guardando}
            className={`text-white px-4 py-2 rounded-lg font-bold shadow-xs transition-all flex items-center justify-center gap-1.5 text-xs ${
              guardando
                ? 'bg-gray-400 cursor-not-allowed'
                : 'bg-teal-700 hover:bg-teal-800 active:scale-95'
            }`}
          >
            {guardando ? <><span>⏳</span> Guardando...</> : 'Guardar y realizar el examen'}
          </button>
        </div>
      </div>

      {/* Barra de 7 pestañas */}
      <nav
        aria-label="Pasos del examen clínico"
        className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 pb-2.5"
      >
        {PESTANAS_CLINICA.map((tab) => {
          const activa = pestanaActiva === tab.id;
          const badgePendiente =
            tab.id === 'refraccion' && faltantesRefraccion.length > 0 ? faltantesRefraccion.length : 0;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPestanaActiva(tab.id)}
              className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition flex items-center gap-1.5 border ${
                activa
                  ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full text-[10px] font-black flex items-center justify-center ${
                  activa ? 'bg-white text-teal-800' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {tab.num}
              </span>
              <span>{tab.label}</span>
              {badgePendiente > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                    activa ? 'bg-amber-300 text-amber-950' : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {badgePendiente}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* PESTAÑA 1: ENTREVISTA */}
      {pestanaActiva === 'entrevista' && (
        <div className="space-y-5">
          {visitasAnteriores.length > 0 && !editandoId && (
            <div className="bg-blue-50 border border-blue-200 p-4 rounded-xl flex flex-col md:flex-row justify-between items-center gap-3">
              <div>
                <h4 className="font-bold text-blue-900 text-sm">📁 Historial Clínico Previo Encontrado</h4>
                <p className="text-xs text-blue-800">
                  Este paciente ya tiene {visitasAnteriores.length} consulta(s) previa(s) registrada(s).
                </p>
              </div>
              <div className="flex items-center gap-2 w-full md:w-auto">
                <select
                  aria-label="Ver medidas de consultas anteriores"
                  value={visitaSeleccionadaId}
                  onChange={cargarVisitaAnterior}
                  className="p-2 bg-white border border-blue-300 rounded-lg text-xs font-semibold outline-none focus:ring-2 focus:ring-blue-500 flex-1 md:w-64 text-gray-800"
                >
                  <option value="">-- Ver medidas de fechas anteriores --</option>
                  {visitasAnteriores.map((v) => (
                    <option key={v.id} value={v.id}>
                      📅 Fecha: {v.fecha} | Esf OD: {v.esfera_od || '0'} / OI: {v.esfera_oi || '0'}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-6 gap-4 relative">
            <div>
              <label htmlFor="clin-fecha" className="block text-xs font-bold text-gray-800 mb-1">
                Fecha
              </label>
              <input
                id="clin-fecha"
                name="fecha"
                value={safeString(paciente.fecha)}
                onChange={manejarCambio}
                type="date"
                className="w-full p-2 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-gray-900 text-sm"
              />
            </div>

            <div className="relative" ref={contenedorCedulaRef}>
              <label htmlFor="clin-cedula" className="block text-xs font-bold text-teal-800 mb-1">
                Cédula o Nombre
              </label>
              <input
                id="clin-cedula"
                name="cedula"
                value={safeString(paciente.cedula)}
                onChange={manejarEscrituraCedula}
                onFocus={() => {
                  if (safeString(paciente.cedula).length >= 2) setMostrarSugerencias(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setMostrarSugerencias(false);
                }}
                type="text"
                className="w-full p-2 bg-teal-50 border border-teal-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 placeholder-teal-700/60 font-bold text-gray-900 text-sm"
                placeholder="Escribe para buscar..."
              />
              {mostrarSugerencias && sugerenciasCedula.length > 0 && (
                <div
                  role="listbox"
                  aria-label="Pacientes coincidentes"
                  className="absolute left-0 right-0 top-full mt-1 bg-white border border-teal-200 rounded-lg shadow-xl z-50 max-h-48 overflow-y-auto"
                >
                  <div
                    aria-hidden="true"
                    className="p-1 bg-teal-100 text-[10px] font-bold text-teal-900 uppercase px-2"
                  >
                    Pacientes Coincidentes:
                  </div>
                  {sugerenciasCedula.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      role="option"
                      aria-selected={false}
                      onClick={() => seleccionarPacienteSugerido(s)}
                      className="w-full p-2 text-left hover:bg-teal-50 focus:bg-teal-50 focus:ring-2 focus:ring-teal-500 outline-none border-b border-gray-100 text-xs flex justify-between items-center gap-2"
                    >
                      <span className="font-bold text-gray-900">
                        {s.nombre}{' '}
                        {s.alias && <span className="text-gray-600 font-normal italic">({s.alias})</span>}
                      </span>
                      <span className="text-teal-700 font-mono font-bold shrink-0">🆔 {s.cedula}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="md:col-span-2">
              <label htmlFor="clin-nombre" className="block text-xs font-bold text-gray-800 mb-1">
                Nombre Completo
              </label>
              <input
                id="clin-nombre"
                name="nombre"
                value={safeString(paciente.nombre)}
                onChange={manejarCambio}
                type="text"
                className="w-full p-2 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 font-medium text-gray-900 text-sm"
              />
            </div>

            <div>
              <label htmlFor="clin-nacimiento" className="block text-xs font-bold text-gray-800 mb-1">
                F. Nacimiento {edadActual !== '' && <span className="text-teal-700">({edadActual} años)</span>}
              </label>
              <input
                id="clin-nacimiento"
                name="fecha_nacimiento"
                value={safeString(paciente.fecha_nacimiento)}
                onChange={manejarCambioConEdad}
                type="date"
                className="w-full p-2 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-gray-900 text-sm"
              />
            </div>

            <div>
              <label htmlFor="clin-telefono" className="block text-xs font-bold text-gray-800 mb-1">
                Teléfono
              </label>
              <input
                id="clin-telefono"
                name="telefono"
                inputMode="tel"
                value={safeString(paciente.telefono)}
                onChange={manejarCambio}
                type="text"
                className="w-full p-2 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-gray-900 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="clin-correo" className="block text-xs font-bold text-gray-800 mb-1">
                Correo Electrónico
              </label>
              <input
                id="clin-correo"
                name="correo"
                value={safeString(paciente.correo)}
                onChange={manejarCambio}
                type="email"
                className="w-full p-2 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-gray-900 text-sm"
              />
            </div>
            <div>
              <label htmlFor="clin-alias" className="block text-xs font-bold text-gray-800 mb-1">
                Alias / Referencia <span className="font-normal text-xs text-gray-600">(Opcional)</span>
              </label>
              <input
                id="clin-alias"
                name="alias"
                value={safeString(paciente.alias)}
                onChange={manejarCambio}
                type="text"
                className="w-full p-2 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 placeholder-gray-500 text-gray-900 text-sm"
                placeholder="Ej: Vecino panadería..."
              />
            </div>
            <div>
              <label htmlFor="clin-notas_clinicas" className="block text-xs font-bold text-teal-800 mb-1">
                Motivo de Consulta / Notas:
              </label>
              <input
                id="clin-notas_clinicas"
                name="notas_clinicas"
                value={safeString(paciente.notas_clinicas)}
                onChange={manejarCambio}
                type="text"
                className="w-full p-2 bg-teal-50/30 border border-teal-200 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-gray-900 text-sm"
                placeholder="Cefalea, visión borrosa de lejos/cerca..."
              />
            </div>
          </div>

          <BloqueTutorYAntecedentes
            esMenor={esMenor}
            onToggleEsMenor={setEsMenor}
            tutor={tutor}
            onChangeTutor={setTutor}
            datosPediatricos={datosPediatricos}
            onChangeDatosPediatricos={setDatosPediatricos}
            antecedentes={antecedentesRapidos}
            onChangeAntecedentes={actualizarAntecedentesRapidos}
            historial={historial}
            onAplicarFechaNacimiento={(fechaISO) =>
              setPaciente((prev) => ({ ...prev, fecha_nacimiento: fechaISO }))
            }
            onActualizarCampoPaciente={actualizarCampoPaciente}
            intentosGuardado={intentosGuardado}
          />

          <div>
            <h3 className="text-sm font-bold text-teal-900 mb-1.5">Antecedentes Médicos y Oculares</h3>
            <textarea
              name="antecedentes"
              aria-label="Antecedentes médicos del paciente"
              value={safeString(paciente.antecedentes)}
              onChange={manejarCambio}
              className="w-full min-h-[68px] p-2.5 border border-gray-300 rounded-xl outline-none resize-none text-sm focus:ring-2 focus:ring-teal-500 text-gray-900"
              placeholder="Alergias, cirugías previas, diabetes, hipertensión, uso de lentes previos..."
            />
          </div>
        </div>
      )}

      {/* PESTAÑA 2: AGUDEZA VISUAL (S/C + Lensometría en uso + C/C) */}
      {pestanaActiva === 'agudeza' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
            <div>
              <h3 className="text-base font-black text-slate-900">Agudeza Visual y Lentes en Uso</h3>
              <p className="text-xs text-slate-500">
                1) Mide AV sin corrección (S/C). 2) Si el paciente llega con lentes, registra su lensometría y AV con sus lentes actuales.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCartillaAbierta(true)}
                className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold transition-colors"
              >
                📖 Cartilla de lectura
              </button>

              <div
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 border border-slate-200"
                role="group"
                aria-label="Notación de agudeza visual lejana"
              >
                <span className="text-[10px] font-bold text-slate-500 px-1">Lejos:</span>
                {[
                  { id: 'snellen', label: 'Snellen' },
                  { id: 'decimal', label: 'Decimal' },
                  { id: 'logmar', label: 'LogMAR' },
                ].map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => setFormatoLejos(op.id)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition ${
                      formatoLejos === op.id
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {op.label}
                  </button>
                ))}
              </div>

              <div
                className="inline-flex items-center gap-1 rounded-lg bg-teal-50/70 p-0.5 border border-teal-200"
                role="group"
                aria-label="Notación de agudeza visual cercana"
              >
                <span className="text-[10px] font-bold text-teal-800 px-1">Cerca:</span>
                {[
                  { id: 'jaeger', label: 'Jaeger / M' },
                  { id: 'decimal', label: 'Decimal' },
                  { id: 'logmar', label: 'LogMAR' },
                ].map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => setFormatoCerca(op.id)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition ${
                      formatoCerca === op.id
                        ? 'bg-teal-800 text-white'
                        : 'text-teal-800 hover:text-teal-950'
                    }`}
                  >
                    {op.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 1. Agudeza Visual Sin Corrección y Con Corrección */}
          <div className="space-y-2">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-700">
              1. Agudeza Visual (Sin Corrección y Con Corrección)
            </h4>
            <div className="overflow-x-auto border border-slate-200 rounded-xl shadow-2xs">
              <table className="w-full text-left border-collapse bg-white text-xs sm:text-sm min-w-[560px]">
                <thead>
                  <tr className="bg-slate-50 text-slate-800 border-b">
                    <th className="p-2.5 border-r font-extrabold w-14 text-center">Ojo</th>
                    <th className="p-2.5 border-r font-bold">A.V.S.L (Lejos S/C)</th>
                    <th className="p-2.5 border-r font-bold text-teal-800">A.V.S.C (Cerca S/C)</th>
                    <th className="p-2.5 border-r font-bold text-blue-800">A.V.C.L (Lejos C/C)</th>
                    <th className="p-2.5 font-bold text-blue-800">A.V.C.C (Cerca C/C)</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { ojo: 'od', label: 'OD' },
                    { ojo: 'oi', label: 'OI' },
                  ].map(({ ojo, label }) => (
                    <tr key={ojo} className={ojo === 'od' ? 'border-b hover:bg-slate-50/60' : 'hover:bg-slate-50/60'}>
                      <td className="p-2.5 border-r font-extrabold text-center bg-slate-50 text-slate-900">
                        {label}
                      </td>
                      <td className="border-r p-0">
                        <input
                          name={`avsl_${ojo}`}
                          aria-label={etiqueta(ojo, 'Agudeza visual de lejos sin corrección')}
                          value={safeString(paciente[`avsl_${ojo}`])}
                          onChange={manejarCambio}
                          title={resumenEquivalenciasLejos(paciente[`avsl_${ojo}`])}
                          placeholder="20/20"
                          className={claseInputRef(`avsl_${ojo}`, 'focus:bg-blue-50 text-gray-900')}
                        />
                      </td>
                      <td className="border-r p-0 bg-teal-50/20">
                        <input
                          name={`avsc_${ojo}`}
                          aria-label={etiqueta(ojo, 'Agudeza visual de cerca sin corrección')}
                          value={safeString(paciente[`avsc_${ojo}`])}
                          onChange={manejarCambio}
                          title={resumenEquivalenciasCerca(paciente[`avsc_${ojo}`])}
                          placeholder="J1 (0.50M)"
                          className={claseInputRef(`avsc_${ojo}`, 'focus:bg-teal-50 bg-transparent font-medium text-gray-900')}
                        />
                      </td>
                      <td className="border-r p-0 bg-blue-50/20">
                        <input
                          name={`avcl_${ojo}`}
                          aria-label={etiqueta(ojo, 'Agudeza visual de lejos con corrección')}
                          value={safeString(paciente[`avcl_${ojo}`])}
                          onChange={manejarCambio}
                          title={resumenEquivalenciasLejos(paciente[`avcl_${ojo}`])}
                          placeholder="20/20"
                          className={claseInputRef(`avcl_${ojo}`, 'focus:bg-blue-100 bg-transparent font-semibold text-blue-900')}
                        />
                      </td>
                      <td className="p-0 bg-blue-50/20">
                        <input
                          name={`avcc_${ojo}`}
                          aria-label={etiqueta(ojo, 'Agudeza visual de cerca con corrección')}
                          value={safeString(paciente[`avcc_${ojo}`])}
                          onChange={manejarCambio}
                          title={resumenEquivalenciasCerca(paciente[`avcc_${ojo}`])}
                          placeholder="J1 (0.50M)"
                          className={claseInputRef(`avcc_${ojo}`, 'focus:bg-blue-100 bg-transparent font-semibold text-blue-900')}
                        />
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 border-t text-xs text-slate-700">
                    <td className="p-2 border-r font-extrabold text-center bg-slate-100">AO</td>
                    <td className="p-2 border-r font-semibold text-center" colSpan="2">
                      Binocular lejos ({formatoLejos.toUpperCase()}):{' '}
                      <strong className="text-slate-900">{resumenAO.lejos}</strong>
                    </td>
                    <td className="p-2 font-semibold text-center" colSpan="2">
                      Binocular cerca ({formatoCerca.toUpperCase()}):{' '}
                      <strong className="text-teal-900">{resumenAO.cerca}</strong>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* 2. Lentes en uso / Lensometría del paciente */}
          <div className="bg-slate-50/80 border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
                  2. ¿El paciente llega con sus lentes en uso? (Lensometría)
                </h4>
                <p className="text-[11px] text-slate-500">
                  Registra la medida de los lentes que trae puestos y la agudeza visual que alcanza con ellos.
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-white p-1 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setTraeLentesPrevios(false)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                    !traeLentesPrevios ? 'bg-slate-800 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  No trae lentes
                </button>
                <button
                  type="button"
                  onClick={() => setTraeLentesPrevios(true)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                    traeLentesPrevios ? 'bg-teal-700 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  👓 Sí, llega con sus lentes
                </button>
              </div>
            </div>

            {traeLentesPrevios && (
              <div className="space-y-2.5">
                <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white">
                  <table className="w-full text-center border-collapse text-xs min-w-[420px]">
                    <thead>
                      <tr className="bg-teal-50/70 text-teal-950 border-b">
                        <th className="p-2 border-r w-12">Ojo</th>
                        <th className="p-2 border-r">Esfera (Uso)</th>
                        <th className="p-2 border-r">Cilindro (Uso)</th>
                        <th className="p-2 border-r">Eje (Uso)</th>
                        <th className="p-2 border-r">Add (Uso)</th>
                        <th className="p-2 border-r text-blue-900">AV Lejos c/lentes</th>
                        <th className="p-2 text-blue-900">AV Cerca c/lentes</th>
                      </tr>
                    </thead>
                    <tbody>
                      <FilaLensometria ojo="od" label="OD" paciente={paciente} manejarCambio={manejarCambio} />
                      <FilaLensometria ojo="oi" label="OI" paciente={paciente} manejarCambio={manejarCambio} />
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap justify-between items-center gap-2 text-[11px] text-slate-600">
                  <span>
                    La agudeza visual medida con sus lentes en uso queda respaldada en <strong>AV Lejos / Cerca c/lentes</strong>.
                  </span>
                  <button
                    type="button"
                    onClick={copiarLensometriaARefraccion}
                    className="px-3 py-1.5 rounded-lg border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-900 font-bold"
                  >
                    Copiar RX en uso → Refracción
                  </button>
                </div>
              </div>
            )}
          </div>

          {resultadosLectura.length > 0 && (
            <div className="bg-teal-50/50 border border-teal-200 rounded-xl px-4 py-3 text-xs space-y-1">
              <p className="font-bold text-teal-950">Resultados registrados de cartilla de lectura:</p>
              {resultadosLectura.map((r) => (
                <p key={r.id} className="text-slate-700">
                  • <strong>{r.ojo}</strong> {r.correccion === 'con_lente' ? 'con lente' : 'sin lente'} a {r.distanciaCm} cm:{' '}
                  {r.noLeyo ? (
                    <strong>no leyó</strong>
                  ) : (
                    <>
                      <strong>
                        AV {r.avJaeger} · {r.avSnellen} (Dec {r.avDecimal} · LogMAR {r.avLogmar})
                      </strong>
                      , {r.velocidadMax} ppm
                      {r.aumentoSugerido ? ` · Add sugerida: ${r.aumentoSugerido}` : ''}
                    </>
                  )}
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PESTAÑA 3: REFRACCIÓN */}
      {pestanaActiva === 'refraccion' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-black text-slate-900">Refracción Subjetiva / Final</h3>
              {faltantesRefraccion.length === 0 ? (
                <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-300 px-2 py-0.5 rounded-full">
                  ✅ completa
                </span>
              ) : (
                <button
                  type="button"
                  onClick={irAlPrimerFaltante}
                  className="text-[11px] font-bold text-amber-900 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full hover:bg-amber-200"
                >
                  ⚠️ faltan {faltantesRefraccion.length}
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={igualarAVRefraccionAOD}
                className="px-2.5 py-1.5 rounded-lg border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-900 text-xs font-bold transition-colors"
              >
                O igual que OD
              </button>
              <button
                type="button"
                onClick={() => setMostrarApoyoRefraccion((v) => !v)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold"
              >
                {mostrarApoyoRefraccion
                  ? '▲ Ocultar AutoRef y Queratometría'
                  : '▼ Autorrefractometría y Queratometría'}
              </button>
            </div>
          </div>

          {(cilindroPositivoOD || cilindroPositivoOI) && (
            <div className="bg-amber-50 border border-amber-300 rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-amber-950">
                Cilindro positivo detectado: puedes transponerlo a cilindro negativo con un clic.
              </span>
              <div className="flex gap-1.5">
                {cilindroPositivoOD && (
                  <button
                    type="button"
                    onClick={() => transponerOjo('od')}
                    className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold"
                  >
                    Transponer OD
                  </button>
                )}
                {cilindroPositivoOI && (
                  <button
                    type="button"
                    onClick={() => transponerOjo('oi')}
                    className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold"
                  >
                    Transponer OI
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Tabla limpia de Refracción con selector rápido ▾ en cada celda + AV final */}
          <div className="overflow-x-auto border border-slate-200 rounded-xl shadow-2xs">
            <table className="w-full text-left border-collapse bg-white text-xs sm:text-sm min-w-[740px]">
              <thead>
                <tr className="bg-blue-50/70 text-blue-950 border-b">
                  <th className="p-2.5 border-r font-extrabold w-12 text-center">Ojo</th>
                  <th className="p-2.5 border-r font-bold">Esfera</th>
                  <th className="p-2.5 border-r font-bold">Cilindro</th>
                  <th className="p-2.5 border-r font-bold">Eje</th>
                  <th className="p-2.5 border-r font-bold">Add</th>
                  <th className="p-2.5 border-r font-bold">DNP</th>
                  <th className="p-2.5 border-r font-bold">Altura</th>
                  <th className="p-2.5 border-r font-bold text-teal-800" title="Esfera + Adición">
                    CERCA
                  </th>
                  <th className="p-2.5 border-r font-bold text-blue-800">A.V.C.L</th>
                  <th className="p-2.5 font-bold text-blue-800">A.V.C.C</th>
                </tr>
              </thead>
              <tbody>
                <FilaRefraccionPura
                  ojo="od"
                  label="OD"
                  paciente={paciente}
                  manejarCambio={manejarCambio}
                  claseInputRef={claseInputRef}
                  onCopiarCampoAOI={copiarCampoAOI}
                  onAbrirSelector={setSelectorDioptria}
                />
                <FilaRefraccionPura
                  ojo="oi"
                  label="OI"
                  paciente={paciente}
                  manejarCambio={manejarCambio}
                  claseInputRef={claseInputRef}
                  onCopiarCampoAOI={copiarCampoAOI}
                  onAbrirSelector={setSelectorDioptria}
                />
              </tbody>
            </table>
          </div>

          {/* 4 Tarjetas de Graduación Calculada + Retinoscopía + MEM + Ojo Dominante */}
          <BloqueCalculoYRetinoscopia
            paciente={paciente}
            onAplicarRetinoscopia={aplicarRetinoscopiaARx}
            onActualizarCampo={actualizarCampoPaciente}
          />

          {/* Tarjeta colapsable de Autorrefractometría y Queratometría */}
          {mostrarApoyoRefraccion && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2 border-t border-slate-200">
              <div className="lg:col-span-5">
                <h4 className="text-xs font-black uppercase text-teal-900 mb-2">Autorrefractometría</h4>
                <div className="overflow-x-auto border border-gray-200 rounded-lg bg-white">
                  <table className="w-full text-center border-collapse text-xs min-w-[300px]">
                    <thead>
                      <tr className="bg-gray-100 text-gray-800 border-b">
                        <th className="p-1.5 border-r w-10">Ojo</th>
                        <th className="p-1.5 border-r">Esfera (SPH)</th>
                        <th className="p-1.5 border-r">Cilindro (CYL)</th>
                        <th className="p-1.5">Eje (AX)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <BloqueAutoRef ojo="od" label="O.D" paciente={paciente} manejarCambio={manejarCambio} />
                      <BloqueAutoRef ojo="oi" label="O.I" paciente={paciente} manejarCambio={manejarCambio} />
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="lg:col-span-7">
                <h4 className="text-xs font-black uppercase text-teal-900 mb-2">Queratometría</h4>
                <div className="border border-gray-200 rounded-lg bg-white p-2 overflow-x-auto">
                  <table className="w-full text-center border-collapse text-xs min-w-[480px]">
                    <thead>
                      <tr className="bg-gray-100 text-gray-800 border-b">
                        <th className="p-2 border-r w-[8%]">Ojo</th>
                        <th className="p-2 border-r w-[27%]">Dioptrías (D)</th>
                        <th className="p-2 border-r w-[20%] bg-gray-50">M/M (Auto)</th>
                        <th className="p-2 border-r w-[20%]">Eje</th>
                        <th className="p-2 w-[25%]">Observaciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      <BloqueQueratometria ojo="od" label="O.D" paciente={paciente} manejarCambio={manejarCambio} />
                      <BloqueQueratometria ojo="oi" label="O.I" paciente={paciente} manejarCambio={manejarCambio} />
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* PESTAÑAS 4, 5, 6 Y 7: VISIÓN BINOCULAR, PRUEBAS VISUALES, SALUD OCULAR Y LENTES/RECETA */}
      {(pestanaActiva === 'binocular' ||
        pestanaActiva === 'pruebas' ||
        pestanaActiva === 'salud' ||
        pestanaActiva === 'receta') && (
        <div className="space-y-4">
          <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-700 flex flex-wrap justify-between items-center gap-2">
            <span>
              Estás en <strong>{PESTANAS_CLINICA.find((t) => t.id === pestanaActiva)?.label}</strong>. Todos los hallazgos que marques se integran automáticamente en las notas clínicas de la consulta.
            </span>
            <span className="font-mono font-bold text-teal-800">
              RX: OD {safeString(paciente.esfera_od) || '0.00'} / {safeString(paciente.cilindro_od) || '0.00'} × {safeString(paciente.eje_od) || '0'}° · OI {safeString(paciente.esfera_oi) || '0.00'} / {safeString(paciente.cilindro_oi) || '0.00'} × {safeString(paciente.eje_oi) || '0'}°
            </span>
          </div>

          <PanelClinicoAvanzado
            setPaciente={setPaciente}
            onTransponer={transponerOjo}
            onCopiarODaOI={copiarODaOI}
          />
        </div>
      )}

      {/* Navegación inferior entre pestañas + Barra de guardado */}
      <div className="w-full border-t-2 border-teal-500 mt-4 bg-teal-50/40 p-3 sm:p-4 rounded-xl flex flex-col sm:flex-row justify-between items-center gap-3 sm:sticky sm:bottom-0 sm:z-30 sm:bg-white/95 sm:backdrop-blur sm:shadow-[0_-6px_16px_rgba(15,23,42,0.08)]">
        <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-start">
          <button
            type="button"
            disabled={!pestanaAnterior}
            onClick={() => pestanaAnterior && setPestanaActiva(pestanaAnterior.id)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs disabled:opacity-40"
          >
            ← {pestanaAnterior ? pestanaAnterior.label : 'Anterior'}
          </button>

          {pestanaSiguiente && (
            <button
              type="button"
              onClick={() => setPestanaActiva(pestanaSiguiente.id)}
              className="px-3.5 py-2 rounded-xl border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-900 font-bold text-xs"
            >
              Siguiente: {pestanaSiguiente.label} →
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
          {faltantesRefraccion.length > 0 ? (
            <button
              type="button"
              onClick={irAlPrimerFaltante}
              title={`Falta escribir: ${faltantesRefraccion.map((f) => f.etiqueta).join(', ')}. Pulsa para ir al primero.`}
              className="w-full sm:w-auto bg-amber-100 border border-amber-300 text-amber-900 px-3 py-2 rounded-lg text-xs font-bold hover:bg-amber-200 transition-colors"
            >
              ⚠️ Faltan {faltantesRefraccion.length} {faltantesRefraccion.length === 1 ? 'dato' : 'datos'} de refracción
            </button>
          ) : (
            <span className="w-full sm:w-auto text-center bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center">
              ✅ Refracción completa
            </span>
          )}

          <button
            type="button"
            onClick={() => guardarPacienteClinico('realizar_examen')}
            disabled={guardando}
            className={`w-full sm:w-auto text-white px-5 py-2.5 rounded-xl font-black text-xs sm:text-sm shadow-md transition-all flex items-center justify-center gap-2 ${
              guardando
                ? 'bg-gray-400 cursor-not-allowed'
                : 'bg-teal-700 hover:bg-teal-800 active:scale-95'
            }`}
          >
            {guardando ? <><span>⏳</span> Guardando...</> : 'Guardar consulta'}
          </button>
        </div>
      </div>

      {/* Selector rápido de dioptrías */}
      <SelectorDioptriasModal
        abierto={Boolean(selectorDioptria)}
        campo={selectorDioptria}
        onCerrar={() => setSelectorDioptria(null)}
        onSeleccionar={(nombreCampo, valor) => actualizarCampoPaciente(nombreCampo, valor)}
      />

      {/* Cartilla de lectura cercana */}
      <CartillaLecturaModal
        abierto={cartillaAbierta}
        onCerrar={() => setCartillaAbierta(false)}
        onPasarAlExamen={manejarPasarCartillaAlExamen}
        pacienteNombre={safeString(paciente?.nombre)}
        formatoCercaPreferido={formatoCerca}
      />

      {/* Confirmación de reemplazo AV cercana */}
      {conflictoLectura && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Reemplazar la AV de cerca"
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-5 space-y-4">
            <h4 className="text-base font-black text-slate-900">¿Reemplazar la AV de cerca?</h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              La cartilla dio{' '}
              <strong>
                {conflictoLectura.conflictos.map((c) => `${c.ojo} cerca ${c.etiquetaCorr} ${c.nuevo}`).join(' · ')}
              </strong>
              , pero ya había{' '}
              <strong>
                {conflictoLectura.conflictos.map((c) => `${c.ojo} cerca ${c.etiquetaCorr} ${c.anterior}`).join(' · ')}
              </strong>
              .
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setConflictoLectura(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs"
              >
                Dejar lo que estaba
              </button>
              <button
                type="button"
                onClick={() => {
                  aplicarCamposCartilla(conflictoLectura.corridas, conflictoLectura.formato);
                  setConflictoLectura(null);
                }}
                className="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs"
              >
                Poner lo de la cartilla
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}