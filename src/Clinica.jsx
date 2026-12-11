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
import { formatearAVLejos, formatearAVCerca } from './utilidades/agudezaVisual.js';
import {
  calcularEsMenorEdad,
  guardarTutorYAntecedentesPaciente,
} from './servicios/sincronizacionBloque1';

const claseQueratometria = alta => `w-14 p-1 border rounded outline-none text-center text-sm font-bold focus:ring-1 focus:ring-teal-500 ${alta ? 'border-red-500 bg-red-50 text-red-700' : 'border-gray-300 text-gray-900'}`;

const etiqueta = (ojo, concepto) => `${concepto} ${ojo === 'od' ? 'ojo derecho' : 'ojo izquierdo'}`;

// Lleva la vista y el cursor a un campo del formulario clinico por su `name`.
const irAlCampoClinico = (nombre) => {
  if (!nombre) return;
  const campo = document.querySelector(`input[name="${nombre}"]`);
  if (!campo) return;
  campo.scrollIntoView({ block: 'center', behavior: 'smooth' });
  campo.focus({ preventScroll: true });
};

const CAMPOS_REFRACCION = Object.keys(ETIQUETAS_CAMPOS);
const primerCampoObligatorioVacio = () => {
  for (const nombre of ['nombre', 'cedula']) {
    const input = document.querySelector(`input[name="${nombre}"]`);
    if (input && !input.value.trim()) return nombre;
  }
  return CAMPOS_REFRACCION.find((campo) => {
    const input = document.querySelector(`input[name="${campo}"]`);
    return input && !input.value.trim();
  });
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

const FilaRefraccion = ({
  ojo,
  label,
  paciente,
  manejarCambio,
  claseInputRef,
  onCopiarCampoAOI,
}) => (
  <tr className={ojo === 'od' ? "border-b hover:bg-gray-50" : "hover:bg-gray-50"}>
    <td className="p-2 border-r font-extrabold text-center bg-gray-50 text-gray-800">{label}</td>
    <td className="border-r p-0">
      <input
        name={`avsl_${ojo}`}
        aria-label={etiqueta(ojo, 'Agudeza visual de lejos sin corrección')}
        value={safeString(paciente[`avsl_${ojo}`])}
        onChange={manejarCambio}
        title={resumenEquivalenciasLejos(paciente[`avsl_${ojo}`])}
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
        className={claseInputRef(`avsc_${ojo}`, 'focus:bg-teal-50 bg-transparent font-medium text-gray-900')}
      />
    </td>
    <td className="border-r p-0">
      <input name={`esfera_${ojo}`} aria-label={etiqueta(ojo, 'Esfera')} value={safeString(paciente[`esfera_${ojo}`])} onChange={manejarCambio} className={claseInputRef(`esfera_${ojo}`, 'focus:bg-blue-50 font-bold text-gray-900')} />
      {ojo === 'od' && <BotonCopiarColumnaOI concepto="esfera" onClick={() => onCopiarCampoAOI('esfera')} />}
    </td>
    <td className="border-r p-0">
      <input name={`cilindro_${ojo}`} aria-label={etiqueta(ojo, 'Cilindro')} value={safeString(paciente[`cilindro_${ojo}`])} onChange={manejarCambio} className={claseInputRef(`cilindro_${ojo}`, 'focus:bg-blue-50 font-bold text-gray-900')} />
      {ojo === 'od' && <BotonCopiarColumnaOI concepto="cilindro" onClick={() => onCopiarCampoAOI('cilindro')} />}
    </td>
    <td className="border-r p-0">
      <input name={`eje_${ojo}`} aria-label={etiqueta(ojo, 'Eje')} value={safeString(paciente[`eje_${ojo}`])} onChange={manejarCambio} className={claseInputRef(`eje_${ojo}`, 'focus:bg-blue-50 text-gray-900')} />
      {ojo === 'od' && <BotonCopiarColumnaOI concepto="eje" onClick={() => onCopiarCampoAOI('eje')} />}
    </td>
    <td className="border-r p-0">
      <input name={`adicion_${ojo}`} aria-label={etiqueta(ojo, 'Adición')} value={safeString(paciente[`adicion_${ojo}`])} onChange={manejarCambio} className={claseInputRef(`adicion_${ojo}`, 'focus:bg-blue-50 text-gray-900')} />
      {ojo === 'od' && <BotonCopiarColumnaOI concepto="adición" onClick={() => onCopiarCampoAOI('adicion')} />}
    </td>
    <td className="border-r p-0">
      <input name={`dnp_${ojo}`} aria-label={etiqueta(ojo, 'Distancia naso-pupilar')} value={safeString(paciente[`dnp_${ojo}`])} onChange={manejarCambio} className={claseInputRef(`dnp_${ojo}`, 'focus:bg-blue-50 text-gray-900')} />
      {ojo === 'od' && <BotonCopiarColumnaOI concepto="DNP" onClick={() => onCopiarCampoAOI('dnp')} />}
    </td>
    <td className="border-r p-0">
      <input name={`altura_${ojo}`} aria-label={etiqueta(ojo, 'Altura pupilar')} value={safeString(paciente[`altura_${ojo}`])} onChange={manejarCambio} className={claseInputRef(`altura_${ojo}`, 'focus:bg-blue-50 text-gray-900')} />
      {ojo === 'od' && <BotonCopiarColumnaOI concepto="altura" onClick={() => onCopiarCampoAOI('altura')} />}
    </td>
    <td className="border-r p-0 bg-teal-50/20"><input readOnly aria-label={etiqueta(ojo, 'Cerca, suma de esfera y adición, calculado')} value={calcularCerca(paciente[`esfera_${ojo}`], paciente[`adicion_${ojo}`])} className="w-full p-2 bg-transparent outline-none focus:ring-2 focus:ring-teal-500 font-bold text-center text-teal-900" title="Calculado automáticamente" /></td>
    <td className="border-r p-0 bg-blue-50/30">
      <input
        name={`avcl_${ojo}`}
        aria-label={etiqueta(ojo, 'Agudeza visual de lejos con corrección')}
        value={safeString(paciente[`avcl_${ojo}`])}
        onChange={manejarCambio}
        title={resumenEquivalenciasLejos(paciente[`avcl_${ojo}`])}
        className={claseInputRef(`avcl_${ojo}`, 'focus:bg-blue-100 bg-transparent font-semibold text-blue-900')}
      />
    </td>
    <td className="p-0 bg-blue-50/30">
      <input
        name={`avcc_${ojo}`}
        aria-label={etiqueta(ojo, 'Agudeza visual de cerca con corrección')}
        value={safeString(paciente[`avcc_${ojo}`])}
        onChange={manejarCambio}
        title={resumenEquivalenciasCerca(paciente[`avcc_${ojo}`])}
        className={claseInputRef(`avcc_${ojo}`, 'focus:bg-blue-100 bg-transparent font-semibold text-blue-900')}
      />
    </td>
  </tr>
);

const FilaLensometria = ({ ojo, label, paciente, manejarCambio }) => (
  <tr className={ojo === 'od' ? "border-b hover:bg-gray-50" : "hover:bg-gray-50"}>
    <td className="p-1.5 border-r font-extrabold bg-gray-50 text-gray-800">{label}</td>
    <td className="border-r p-0"><input name={`lenso_esf_${ojo}`} aria-label={etiqueta(ojo, 'Lensometría esfera')} value={safeString(paciente[`lenso_esf_${ojo}`])} onChange={manejarCambio} className="w-full p-2 outline-none focus:ring-2 focus:ring-teal-500 text-center focus:bg-teal-50 text-gray-900" /></td>
    <td className="border-r p-0"><input name={`lenso_cil_${ojo}`} aria-label={etiqueta(ojo, 'Lensometría cilindro')} value={safeString(paciente[`lenso_cil_${ojo}`])} onChange={manejarCambio} className="w-full p-2 outline-none focus:ring-2 focus:ring-teal-500 text-center focus:bg-teal-50 text-gray-900" /></td>
    <td className="border-r p-0"><input name={`lenso_eje_${ojo}`} aria-label={etiqueta(ojo, 'Lensometría eje')} value={safeString(paciente[`lenso_eje_${ojo}`])} onChange={manejarCambio} className="w-full p-2 outline-none focus:ring-2 focus:ring-teal-500 text-center focus:bg-teal-50 text-gray-900" /></td>
    <td className="border-r p-0"><input name={`lenso_add_${ojo}`} aria-label={etiqueta(ojo, 'Lensometría adición')} value={safeString(paciente[`lenso_add_${ojo}`])} onChange={manejarCambio} className="w-full p-2 outline-none focus:ring-2 focus:ring-teal-500 text-center focus:bg-teal-50 text-gray-900" /></td>
    <td className="border-r p-0 bg-blue-50/30"><input name={`lenso_avl_${ojo}`} aria-label={etiqueta(ojo, 'Lensometría agudeza de lejos')} value={safeString(paciente[`lenso_avl_${ojo}`])} onChange={manejarCambio} className="w-full p-2 bg-transparent outline-none focus:ring-2 focus:ring-teal-500 text-center focus:bg-blue-100 font-semibold text-blue-900" /></td>
    <td className="p-0 bg-blue-50/30"><input name={`lenso_avc_${ojo}`} aria-label={etiqueta(ojo, 'Lensometría agudeza de cerca')} value={safeString(paciente[`lenso_avc_${ojo}`])} onChange={manejarCambio} className="w-full p-2 bg-transparent outline-none focus:ring-2 focus:ring-teal-500 text-center focus:bg-blue-100 font-semibold text-blue-900" /></td>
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
    <tr className={ojo === 'od' ? "border-b hover:bg-gray-50" : "hover:bg-gray-50"}>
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
  const astig = (k1Valido && k2Valido) ? Math.abs(k2 - k1).toFixed(2) : '';

  const ejeAstig = (k1Valido && k2Valido)
    ? (k1 <= k2 ? safeString(paciente[`eje_k1_${ojo}`]) : safeString(paciente[`eje_k2_${ojo}`]))
    : '';

  let perpendiculares = true;
  if (!isNaN(eje1) && !isNaN(eje2)) {
    let diff = Math.abs(eje1 - eje2) % 180;
    if (diff > 90) diff = 180 - diff;
    perpendiculares = Math.abs(diff - 90) <= 5;
  }

  return (
    <Fragment>
      <tr className={ojo === 'od' ? "border-b" : "border-b border-t-2 border-gray-300"}>
        <td className="p-1 border-r font-extrabold bg-gray-50 text-sm text-gray-800" rowSpan="3">{label}</td>
        <td className="border-r border-b p-2">
          <div className="flex justify-between items-center gap-1">
            <span className="text-xs font-bold text-gray-700">K1(pla)</span>
            <input name={`k1_d_${ojo}`} aria-label={etiqueta(ojo, 'Queratometría K1 en dioptrías')} value={safeString(paciente[`k1_d_${ojo}`])} onChange={manejarCambio} className={claseQueratometria(k1Alta)} aria-invalid={k1Alta} aria-describedby={k1Alta ? `alerta-k1-${ojo}` : undefined} title={k1Alta ? `Valor alto: supera ${LIMITE_QUERATOMETRIA.toFixed(2)} D` : ''} />{k1Alta && <span id={`alerta-k1-${ojo}`} role="status" className="text-[9px] font-black text-red-600">ALTA</span>}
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
            <input name={`k2_d_${ojo}`} aria-label={etiqueta(ojo, 'Queratometría K2 en dioptrías')} value={safeString(paciente[`k2_d_${ojo}`])} onChange={manejarCambio} className={claseQueratometria(k2Alta)} aria-invalid={k2Alta} aria-describedby={k2Alta ? `alerta-k2-${ojo}` : undefined} title={k2Alta ? `Valor alto: supera ${LIMITE_QUERATOMETRIA.toFixed(2)} D` : ''} />{k2Alta && <span id={`alerta-k2-${ojo}`} role="status" className="text-[9px] font-black text-red-600">ALTA</span>}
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
  guardando, intentosGuardado = 0
}) {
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

  const [esMenor, setEsMenor] = useState(false);
  const [tutor, setTutor] = useState({ nombre: '', parentesco: 'Madre', telefono: '', correo: '' });
  const [datosPediatricos, setDatosPediatricos] = useState({ tipoParto: 'Normal', desarrollo: '', observaciones: '' });
  const [antecedentesRapidos, setAntecedentesRapidos] = useState({ personales: [], oculares: [], habitos: [] });

  useEffect(() => () => { if (timerNube.current) clearTimeout(timerNube.current); }, []);

  const faltantesRefraccion = refraccionFaltante(paciente);

  const irAlPrimerFaltante = () => irAlCampoClinico(faltantesRefraccion[0]?.campo);

  useEffect(() => {
    if (!intentosGuardado) return;
    irAlCampoClinico(primerCampoObligatorioVacio());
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
      locales: historial || [], nube: listaNube || [], texto
    });
    setSugerenciasCedula(encontradas);
    setMostrarSugerencias(encontradas.length > 0);
    return encontradas;
  };

  const completarDesdeCedula = (texto, encontradas) => {
    if (editandoId) return;
    const clave = normalizeCedula(texto);
    if (!clave) return;
    const exactos = (encontradas || []).filter(h => normalizeCedula(h?.cedula) === clave);
    if (exactos.length !== 1) return;
    const extra = datosParaCompletarPaciente({ paciente: exactos[0], actual: paciente });
    if (!extra) return;
    setPaciente(prev => {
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
            .filter(r => safeString(r?.nombre) !== 'CONSUMIDOR FINAL')
            .filter(r => !borradas.has(normalizeCedula(r?.cedula)))
            .slice(0, 5);
          setSugerenciasNube(nube);
          completarDesdeCedula(val, pintarSugerencias(val, nube));
        } catch { /* silencioso si falla la red */ }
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
      antecedentes: pac.antecedentes || ''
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
      safeString(paciente?.patient_id || paciente?.paciente_id || paciente?.id).trim()
      || normalizeCedula(paciente?.cedula);
    const hayExtras = Boolean(
      esMenor
      || safeString(tutor.nombre).trim()
      || Object.values(datosPediatricos || {}).some(Boolean)
      || Object.values(antecedentesRapidos || {}).some(Boolean)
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
      irAlCampoClinico('esfera_od');
    }
    return res;
  };

  const [visitaSeleccionadaId, setVisitaSeleccionadaId] = useState('');

  const cedulaActual = safeString(paciente?.cedula);
  const visitasAnteriores = useMemo(() => (historial || []).filter(h =>
    safeString(h?.cedula) === cedulaActual && cedulaActual !== '' && safeString(h?.nombre) !== 'CONSUMIDOR FINAL'
  ), [historial, cedulaActual]);

  const cargarVisitaAnterior = (e) => {
    const id = e.target.value;
    setVisitaSeleccionadaId(id);
    if (!id) return;
    const encontrada = visitasAnteriores.find(v => String(v.id) === String(id));
    if (encontrada) {
      setPaciente(prev => ({
        ...prev,
        ...encontrada,
        id: prev.id,
        fecha: prev.fecha,
        cedula: prev.cedula || encontrada.cedula,
        nombre: prev.nombre || encontrada.nombre,
        telefono: prev.telefono || encontrada.telefono,
        correo: prev.correo || encontrada.correo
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

  return (
    <div className="bg-white rounded-2xl shadow-sm p-4 sm:p-8 border border-slate-200 space-y-6 relative pb-10">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b pb-4 gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-gray-900">{editandoId ? 'Editando Medición Clínica' : 'Registrar Nueva Medición Clínica'}</h2>
          <p className="text-xs text-gray-600">Completa los campos clínicos o consulta visitas anteriores del paciente.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
          {editandoId && (
            <button
              type="button"
              disabled={guardando}
              onClick={() => {setEditandoId(null); setPaciente(estadoInicial);}}
              className="bg-gray-500 hover:bg-gray-600 text-white px-4 py-2 rounded-lg font-medium text-sm transition-colors disabled:opacity-50"
            >
              Cancelar
            </button>
          )}
          <button
            type="button"
            onClick={() => guardarPacienteClinico('solo_guardar')}
            disabled={guardando}
            className="px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs sm:text-sm transition-colors disabled:opacity-50"
          >
            Solo guardar
          </button>
          <button
            type="button"
            onClick={() => guardarPacienteClinico('pendiente_examen')}
            disabled={guardando}
            className="px-3.5 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs sm:text-sm transition-colors disabled:opacity-50"
          >
            Guardar y dejar pendiente de examen
          </button>
          <button
            type="button"
            onClick={() => guardarPacienteClinico('realizar_examen')}
            disabled={guardando}
            className={`text-white px-4 py-2.5 rounded-lg font-bold shadow-md transition-all flex items-center justify-center gap-2 text-xs sm:text-sm ${
              guardando
                ? 'bg-gray-400 cursor-not-allowed'
                : 'bg-teal-700 hover:bg-teal-800 active:scale-95'
            }`}
          >
            {guardando ? <><span>⏳</span> Guardando...</> : 'Guardar y realizar el examen'}
          </button>
        </div>
      </div>

      {visitasAnteriores.length > 0 && !editandoId && (
        <div className="bg-blue-50 border border-blue-200 p-4 rounded-xl flex flex-col md:flex-row justify-between items-center gap-3">
          <div>
            <h4 className="font-bold text-blue-900 text-sm">📁 Historial Clínico Previo Encontrado</h4>
            <p className="text-xs text-blue-800">Este paciente ya tiene {visitasAnteriores.length} consulta(s) previa(s) registrada(s).</p>
          </div>
          <div className="flex items-center gap-2 w-full md:w-auto">
            <select aria-label="Ver medidas de consultas anteriores" value={visitaSeleccionadaId} onChange={cargarVisitaAnterior} className="p-2 bg-white border border-blue-300 rounded-lg text-xs font-semibold outline-none focus:ring-2 focus:ring-blue-500 flex-1 md:w-64 text-gray-800">
              <option value="">-- Ver medidas de fechas anteriores --</option>
              {visitasAnteriores.map(v => (
                <option key={v.id} value={v.id}>📅 Fecha: {v.fecha} | Esf OD: {v.esfera_od || '0'} / OI: {v.esfera_oi || '0'}</option>
              ))}
            </select>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-6 gap-4 sm:gap-5 relative">
        <div>
          <label htmlFor="clin-fecha" className="block text-xs sm:text-sm font-bold text-gray-800 mb-1">Fecha</label>
          <input id="clin-fecha" name="fecha" value={safeString(paciente.fecha)} onChange={manejarCambio} type="date" className="w-full p-2 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-gray-900 text-sm" />
        </div>

        <div className="relative" ref={contenedorCedulaRef}>
          <label htmlFor="clin-cedula" className="block text-xs sm:text-sm font-bold text-teal-800 mb-1">Cédula o Nombre</label>
          <input
            id="clin-cedula"
            name="cedula"
            value={safeString(paciente.cedula)}
            onChange={manejarEscrituraCedula}
            onFocus={() => { if(safeString(paciente.cedula).length >= 2) setMostrarSugerencias(true); }}
            onKeyDown={(e) => { if (e.key === 'Escape') setMostrarSugerencias(false); }}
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
              <div aria-hidden="true" className="p-1 bg-teal-100 text-[10px] font-bold text-teal-900 uppercase px-2">Pacientes Coincidentes:</div>
              {sugerenciasCedula.map(s => (
                <button
                  key={s.id}
                  type="button"
                  role="option"
                  aria-selected={false}
                  onClick={() => seleccionarPacienteSugerido(s)}
                  className="w-full p-2 text-left hover:bg-teal-50 focus:bg-teal-50 focus:ring-2 focus:ring-teal-500 outline-none border-b border-gray-100 text-xs flex justify-between items-center gap-2"
                >
                  <span className="font-bold text-gray-900">{s.nombre} {s.alias && <span className="text-gray-600 font-normal italic">({s.alias})</span>}</span>
                  <span className="text-teal-700 font-mono font-bold shrink-0">🆔 {s.cedula}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="md:col-span-2">
          <label htmlFor="clin-nombre" className="block text-xs sm:text-sm font-bold text-gray-800 mb-1">Nombre Completo</label>
          <input id="clin-nombre" name="nombre" value={safeString(paciente.nombre)} onChange={manejarCambio} type="text" className="w-full p-2 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 font-medium text-gray-900 text-sm" />
        </div>
        <div>
          <label htmlFor="clin-nacimiento" className="block text-xs sm:text-sm font-bold text-gray-800 mb-1">F. Nacimiento {edadActual !== '' && <span className="text-teal-700">({edadActual} años)</span>}</label>
          <input id="clin-nacimiento" name="fecha_nacimiento" value={safeString(paciente.fecha_nacimiento)} onChange={manejarCambioConEdad} type="date" className="w-full p-2 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-gray-900 text-sm" />
        </div>
        <div>
          <label htmlFor="clin-telefono" className="block text-xs sm:text-sm font-bold text-gray-800 mb-1">Teléfono</label>
          <input id="clin-telefono" name="telefono" inputMode="tel" value={safeString(paciente.telefono)} onChange={manejarCambio} type="text" className="w-full p-2 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-gray-900 text-sm" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
        <div>
          <label htmlFor="clin-correo" className="block text-xs sm:text-sm font-bold text-gray-800 mb-1">Correo Electrónico</label>
          <input id="clin-correo" name="correo" value={safeString(paciente.correo)} onChange={manejarCambio} type="email" className="w-full p-2 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-gray-900 text-sm" />
        </div>
        <div>
          <label htmlFor="clin-alias" className="block text-xs sm:text-sm font-bold text-gray-800 mb-1">Alias / Referencia <span className="font-normal text-xs text-gray-600">(Opcional)</span></label>
          <input id="clin-alias" name="alias" value={safeString(paciente.alias)} onChange={manejarCambio} type="text" className="w-full p-2 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 placeholder-gray-500 text-gray-900 text-sm" placeholder="Ej: Vecino panadería..." />
        </div>
        <div>
          <label htmlFor="clin-notas_clinicas" className="block text-xs sm:text-sm font-bold text-teal-800 mb-1">Notas Clínicas:</label>
          <input id="clin-notas_clinicas" name="notas_clinicas" value={safeString(paciente.notas_clinicas)} onChange={manejarCambio} type="text" className="w-full p-2 bg-teal-50/30 border border-teal-200 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-gray-900 text-sm" placeholder="Novedades del paciente..." />
        </div>
      </div>

      {/* Expediente Adulto vs Menor Pediatrico + Pildoras rapidas */}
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
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2 border-b pb-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base sm:text-lg font-bold text-teal-900">
              Agudeza Visual y Refracción <span className="text-xs font-normal text-gray-600">(Obligatorios)</span>
            </h3>
            {faltantesRefraccion.length === 0 ? (
              <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-300 px-2 py-0.5 rounded-full">✅ completa</span>
            ) : (
              <button
                type="button"
                onClick={irAlPrimerFaltante}
                title={`Falta escribir: ${faltantesRefraccion.map(f => f.etiqueta).join(', ')}`}
                className="text-[11px] font-bold text-amber-900 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full hover:bg-amber-200 transition-colors"
              >
                ⚠️ faltan {faltantesRefraccion.length}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCartillaAbierta(true)}
              className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold transition-colors"
            >
              📖 Cartilla de lectura
            </button>
            <button
              type="button"
              onClick={igualarAVRefraccionAOD}
              className="px-2.5 py-1 rounded-lg border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-900 text-xs font-bold transition-colors"
            >
              O igual que OD
            </button>

            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 border border-slate-200" role="group" aria-label="Notación de agudeza visual lejana">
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
                    formatoLejos === op.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {op.label}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1 rounded-lg bg-teal-50/70 p-0.5 border border-teal-200" role="group" aria-label="Notación de agudeza visual cercana">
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
                    formatoCerca === op.id ? 'bg-teal-800 text-white' : 'text-teal-800 hover:text-teal-950'
                  }`}
                >
                  {op.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {(cilindroPositivoOD || cilindroPositivoOI) && (
          <div className="mb-2 bg-amber-50 border border-amber-300 rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-amber-950">
              Cilindro positivo en {cilindroPositivoOD && cilindroPositivoOI ? 'OD y OI' : cilindroPositivoOD ? 'OD' : 'OI'}: presiona Transponer para pasarlo a cilindro negativo antes de seguir.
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

        <div className="overflow-x-auto border border-gray-200 rounded-lg shadow-sm">
          <table className="w-full text-left border-collapse bg-white text-xs sm:text-sm min-w-[760px]">
            <thead>
              <tr className="bg-blue-50/70 text-blue-900 border-b">
                <th className="p-2 border-r font-bold w-10 text-center">Ojo</th>
                <th className="p-2 border-r font-semibold">A.V.S.L</th>
                <th className="p-2 border-r font-semibold text-teal-800">A.V.S.C</th>
                <th className="p-2 border-r font-semibold">Esfera</th>
                <th className="p-2 border-r font-semibold">Cilindro</th>
                <th className="p-2 border-r font-semibold">Eje</th>
                <th className="p-2 border-r font-semibold">Add</th>
                <th className="p-2 border-r font-semibold">DNP</th>
                <th className="p-2 border-r font-semibold">Altura</th>
                <th className="p-2 border-r font-semibold text-teal-800" title="Esfera + Adición">CERCA</th>
                <th className="p-2 border-r font-semibold text-blue-800">A.V.C.L</th>
                <th className="p-2 font-semibold text-blue-800">A.V.C.C</th>
              </tr>
            </thead>
            <tbody>
              <FilaRefraccion
                ojo="od"
                label="OD"
                paciente={paciente}
                manejarCambio={manejarCambio}
                claseInputRef={claseInputRef}
                onCopiarCampoAOI={copiarCampoAOI}
              />
              <FilaRefraccion
                ojo="oi"
                label="OI"
                paciente={paciente}
                manejarCambio={manejarCambio}
                claseInputRef={claseInputRef}
                onCopiarCampoAOI={copiarCampoAOI}
              />
              <tr className="bg-slate-50/90 border-t text-xs text-slate-700">
                <td className="p-1.5 border-r font-extrabold text-center bg-slate-100 text-slate-800">AO</td>
                <td className="p-1.5 border-r font-semibold text-center" colSpan="2">
                  AV binocular lejos ({formatoLejos.toUpperCase()}): <strong className="text-slate-900">{resumenAO.lejos}</strong>
                </td>
                <td className="p-1.5 border-r text-center text-[11px] text-slate-500" colSpan="6">
                  S/C = sin corrección · C/C = con corrección · AO = dos ojos · Cerca admite J1–J14 o 0.50–1.00M
                </td>
                <td className="p-1.5 font-semibold text-center" colSpan="3">
                  AV binocular cerca ({formatoCerca.toUpperCase()}): <strong className="text-teal-900">{resumenAO.cerca}</strong>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {resultadosLectura.length > 0 && (
          <div className="mt-2.5 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs space-y-1">
            <p className="font-bold text-slate-800">Cartilla de lectura</p>
            {resultadosLectura.map((r) => (
              <p key={r.id} className="text-slate-600">
                • <strong>{r.ojo}</strong> {r.correccion === 'con_lente' ? 'con lente' : 'sin lente'} a {r.distanciaCm} cm:{' '}
                {r.noLeyo ? (
                  <strong>no leyó</strong>
                ) : (
                  <>
                    <strong>
                      AV de lectura {r.avJaeger} · {r.avSnellen} (Dec {r.avDecimal} · LogMAR {r.avLogmar})
                    </strong>
                    , {r.velocidadMax} ppm
                    {r.aumentoSugerido ? ` · Aumento sugerido: ${r.aumentoSugerido}` : ''}
                  </>
                )}
              </p>
            ))}
          </div>
        )}
      </div>

      {/* Graduacion calculada (lejos, cerca, bifocal, lente de contacto), Retinoscopia, MEM y Ojo Dominante */}
      <BloqueCalculoYRetinoscopia
        paciente={paciente}
        onAplicarRetinoscopia={aplicarRetinoscopiaARx}
        onActualizarCampo={actualizarCampoPaciente}
      />

      {/* Herramientas Clinicas Avanzadas (Transposicion, Binocular, Copa/Disco y CIE-10) */}
      <PanelClinicoAvanzado
        setPaciente={setPaciente}
        onTransponer={transponerOjo}
        onCopiarODaOI={copiarODaOI}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
        <div className="lg:col-span-5 flex flex-col gap-6">
          <div>
            <h3 className="text-sm sm:text-md font-bold text-teal-900 mb-2 border-b pb-1">Lensometría (RX Anterior)</h3>
            <div className="overflow-x-auto border border-gray-200 rounded-lg shadow-sm">
              <table className="w-full text-center border-collapse bg-white text-xs min-w-[340px]">
                <thead>
                  <tr className="bg-gray-100 text-gray-800 border-b">
                    <th className="p-1.5 border-r w-10">Ojo</th>
                    <th className="p-1.5 border-r">Esfera</th>
                    <th className="p-1.5 border-r">Cilindro</th>
                    <th className="p-1.5 border-r">Eje</th>
                    <th className="p-1.5 border-r">Add</th>
                    <th className="p-1.5 border-r text-blue-800">A.V.L</th>
                    <th className="p-1.5 text-blue-800">A.V.C</th>
                  </tr>
                </thead>
                <tbody>
                  <FilaLensometria ojo="od" label="O.D" paciente={paciente} manejarCambio={manejarCambio} />
                  <FilaLensometria ojo="oi" label="O.I" paciente={paciente} manejarCambio={manejarCambio} />
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h3 className="text-sm sm:text-md font-bold text-teal-900 mb-2 border-b pb-1">Autorrefractometría</h3>
            <div className="overflow-x-auto border border-gray-200 rounded-lg shadow-sm">
              <table className="w-full text-center border-collapse bg-white text-xs min-w-[300px]">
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
        </div>

        <div className="lg:col-span-7 flex flex-col gap-4">
          <div>
            <h3 className="text-sm sm:text-md font-bold text-teal-900 mb-2 border-b pb-1">Antecedentes Clínicos</h3>
            <textarea name="antecedentes" aria-label="Antecedentes médicos del paciente" value={safeString(paciente.antecedentes)} onChange={manejarCambio} className="w-full min-h-[60px] p-2 border border-gray-300 rounded-lg outline-none resize-none text-sm focus:ring-2 focus:ring-teal-500 shadow-sm text-gray-900" placeholder="Alergias, cirugías previas, diabetes, hipertensión..."></textarea>
          </div>
          <div>
            <h3 className="text-sm sm:text-md font-bold text-teal-900 mb-2 border-b pb-1">Queratometría</h3>
            <div className="border border-gray-200 rounded-lg shadow-sm bg-white p-2 overflow-x-auto">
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
      </div>

      {/* Barra de guardado: en escritorio se queda pegada al borde inferior */}
      <div className="w-full border-t-2 border-teal-500 mt-6 bg-teal-50/40 p-3 sm:p-4 rounded-xl flex flex-col sm:flex-row justify-end items-center gap-3 sm:gap-4 sm:sticky sm:bottom-0 sm:z-30 sm:bg-white/95 sm:backdrop-blur sm:shadow-[0_-6px_16px_rgba(15,23,42,0.08)]">
        <div className="hidden sm:block mr-auto min-w-0 text-left">
          <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Consulta de</p>
          <p className="text-sm font-black text-gray-900 truncate max-w-[18rem]">
            {safeString(paciente.nombre).trim() || safeString(paciente.cedula).trim() || 'Sin paciente todavía'}
          </p>
        </div>
        {faltantesRefraccion.length > 0 ? (
          <button
            type="button"
            onClick={irAlPrimerFaltante}
            title={`Falta escribir: ${faltantesRefraccion.map(f => f.etiqueta).join(', ')}. Pulsa para ir al primero.`}
            className="w-full sm:w-auto bg-amber-100 border border-amber-300 text-amber-900 px-3 py-2 min-h-10 rounded-lg text-xs font-bold hover:bg-amber-200 transition-colors"
          >
            ⚠️ Faltan {faltantesRefraccion.length} {faltantesRefraccion.length === 1 ? 'dato' : 'datos'} de refracción
          </button>
        ) : (
          <span className="w-full sm:w-auto text-center bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-2 min-h-10 rounded-lg text-xs font-bold flex items-center justify-center">
            ✅ Refracción completa
          </span>
        )}
        {editandoId && (
          <button
            type="button"
            disabled={guardando}
            onClick={() => {setEditandoId(null); setPaciente(estadoInicial);}}
            className="w-full sm:w-auto bg-gray-500 hover:bg-gray-600 text-white px-6 py-3 rounded-xl font-bold transition-colors disabled:opacity-50"
          >
            Cancelar Edición
          </button>
        )}
        <div className="flex flex-wrap gap-2 w-full sm:w-auto justify-end">
          <button
            type="button"
            onClick={() => guardarPacienteClinico('solo_guardar')}
            disabled={guardando}
            className="w-full sm:w-auto px-4 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs sm:text-sm transition-colors disabled:opacity-50"
          >
            Solo guardar
          </button>
          <button
            type="button"
            onClick={() => guardarPacienteClinico('pendiente_examen')}
            disabled={guardando}
            className="w-full sm:w-auto px-4 py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs sm:text-sm transition-colors disabled:opacity-50"
          >
            Guardar y dejar pendiente de examen
          </button>
          <button
            type="button"
            onClick={() => guardarPacienteClinico('realizar_examen')}
            disabled={guardando}
            className={`w-full sm:w-auto text-white px-6 py-3.5 rounded-xl font-black text-sm sm:text-base shadow-xl transition-all flex items-center justify-center gap-2 ${
              guardando
                ? 'bg-gray-400 cursor-not-allowed'
                : 'bg-teal-700 hover:bg-teal-800 active:scale-95 shadow-teal-300'
            }`}
          >
            {guardando ? <><span>⏳</span> Guardando...</> : 'Guardar y realizar el examen'}
          </button>
        </div>
      </div>

      <CartillaLecturaModal
        abierto={cartillaAbierta}
        onCerrar={() => setCartillaAbierta(false)}
        onPasarAlExamen={manejarPasarCartillaAlExamen}
        pacienteNombre={safeString(paciente?.nombre)}
        formatoCercaPreferido={formatoCerca}
      />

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