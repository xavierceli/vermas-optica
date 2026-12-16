import { useState, useEffect, useRef, useMemo, lazy, Suspense } from 'react';
import { safeString, calcularCerca, buscarPacientesEnSupabase } from './utilidades';
import { buscarCoincidenciasPacientes, datosParaCompletarPaciente } from './fichaClinica';
import { ETIQUETAS_CAMPOS, refraccionFaltante } from './validacion';
import { normalizeCedula } from './localRepository';
import BloqueTutorYAntecedentes, {
  SelectorTipoExpediente,
} from './componentes/BloqueTutorYAntecedentes.jsx';
import AyudaInfo from './componentes/AyudaInfo.jsx';
import PanelClinicoAvanzado from './componentes/PanelClinicoAvanzado.jsx';
import BloqueCalculoYRetinoscopia from './componentes/BloqueCalculoYRetinoscopia.jsx';
import SelectorDioptriasModal from './componentes/SelectorDioptriasModal.jsx';
import { formatearAVLejos, formatearAVCerca } from './utilidades/agudezaVisual.js';
import {
  calcularEsMenorEdad,
  guardarTutorYAntecedentesPaciente,
} from './servicios/sincronizacionBloque1';

const CartillaLecturaModal = lazy(() => import('./componentes/CartillaLecturaModal.jsx'));
const ModalesRefraccionApoyo = lazy(() => import('./componentes/ModalesRefraccionApoyo.jsx'));
const ModalesVisionBinocular = lazy(() => import('./componentes/ModalesVisionBinocular.jsx'));
const ModalesPruebasVisuales = lazy(() => import('./componentes/ModalesPruebasVisuales.jsx'));

const PESTANAS_CLINICA = [
  {
    id: 'entrevista',
    num: 1,
    label: 'Entrevista',
    ayuda: 'Datos de identificación del paciente, tipo de expediente, representante (si es menor), motivo de consulta y antecedentes médicos/oculares.',
  },
  {
    id: 'agudeza',
    num: 2,
    label: 'Agudeza visual',
    ayuda: 'Medición de agudeza visual de lejos y cerca sin corrección (S/C), agujero estenopeico, lensometría de lentes en uso y agudeza con corrección (C/C).',
  },
  {
    id: 'refraccion',
    num: 3,
    label: 'Refracción',
    ayuda: 'Fórmula óptica final (esfera, cilindro, eje, adición, DNP y altura pupilar) junto con retinoscopia, queratometría y conversión a lentes de contacto.',
  },
  {
    id: 'binocular',
    num: 4,
    label: 'Visión binocular',
    opcional: true,
    ayuda: 'Evaluación de alineamiento ocular (Cover Test, Hirschberg), motilidad, punto próximo de convergencia (PPC), estereopsis y acomodación.',
  },
  {
    id: 'pruebas',
    num: 5,
    label: 'Pruebas visuales',
    opcional: true,
    ayuda: 'Tests funcionales digitales y manuales: Sensibilidad al contraste, Visión de color (Ishihara), Rejilla de Amsler, Campo visual, Cartilla de lectura y Ojo seco.',
  },
  {
    id: 'salud',
    num: 6,
    label: 'Salud ocular',
    opcional: true,
    ayuda: 'Registro de biomicroscopía de segmento anterior, presión intraocular (PIO) y fondo de ojo.',
  },
  {
    id: 'receta',
    num: 7,
    label: 'Lentes y receta',
    ayuda: 'Diagnóstico clínico CIE-10, indicaciones al paciente, recomendaciones de material/tratamiento óptico y emisión de receta.',
  },
];

const MOTIVOS_CONSULTA_RAPIDOS = [
  'Control visual anual',
  'Visión borrosa de lejos',
  'Visión borrosa de cerca / lectura',
  'Cefalea / cansancio visual',
  'Ardor / lagrimeo / ojo seco',
  'Lentes rotos o perdidos',
];

const etiqueta = (ojo, concepto) =>
  `${concepto} ${ojo === 'od' ? 'ojo derecho' : ojo === 'oi' ? 'ojo izquierdo' : 'ambos ojos'}`;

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

const irAlCampoClinico = (nombre, cambiarPestana) => {
  if (!nombre) return;
  setTimeout(() => {
    if (typeof cambiarPestana === 'function') {
      cambiarPestana(pestanaDeCampo(nombre));
    }
    setTimeout(() => {
      const campo = document.querySelector(`input[name="${nombre}"], textarea[name="${nombre}"]`);
      if (!campo) return;
      campo.scrollIntoView({ block: 'center', behavior: 'smooth' });
      campo.focus({ preventScroll: true });
    }, 40);
  }, 0);
};

const CAMPOS_REFRACCION = Object.keys(ETIQUETAS_CAMPOS);

const primerCampoFaltanteDe = (actual = {}) => {
  if (!safeString(actual.nombre).trim()) return 'nombre';
  if (!safeString(actual.cedula).trim()) return 'cedula';
  return CAMPOS_REFRACCION.find((c) => !safeString(actual[c]).trim());
};

const detectarTipoDocumento = (docStr = '') => {
  const limpio = safeString(docStr).trim();
  if (!limpio) return 'cedula';
  if (/^\d{13}$/.test(limpio)) return 'ruc';
  if (/[a-zA-Z-]/.test(limpio) && !limpio.toUpperCase().startsWith('PAC-')) return 'pasaporte';
  return 'cedula';
};

const calcularEdadExactaDesdeISO = (fechaISO) => {
  if (!fechaISO) return null;
  const partes = String(fechaISO).split('-');
  if (partes.length !== 3) return null;
  const anio = parseInt(partes[0], 10);
  const mes = parseInt(partes[1], 10) - 1;
  const dia = parseInt(partes[2], 10);
  if (Number.isNaN(anio) || Number.isNaN(mes) || Number.isNaN(dia)) return null;
  const hoy = new Date();
  let edad = hoy.getFullYear() - anio;
  if (hoy.getMonth() < mes || (hoy.getMonth() === mes && hoy.getDate() < dia)) {
    edad -= 1;
  }
  return edad >= 0 ? edad : null;
};

const generarFechaNacimientoAleatoriaDesdeEdad = (edadAnios) => {
  const edad = parseInt(edadAnios, 10);
  if (Number.isNaN(edad) || edad < 0 || edad > 120) return '';
  const hoy = new Date();
  const anioBase = hoy.getFullYear() - edad;
  const mes = hoy.getMonth();
  const maxDia = new Date(anioBase, mes + 1, 0).getDate();
  const dia = Math.min(hoy.getDate(), maxDia);
  const yyyy = anioBase;
  const mm = String(mes + 1).padStart(2, '0');
  const dd = String(dia).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const formatearDioptria = (num) => {
  if (Number.isNaN(num)) return '';
  if (Math.abs(num) < 0.001) return '0.00';
  return `${num > 0 ? '+' : ''}${num.toFixed(2)}`;
};

const redondearCuarto = (num) => Math.round(num * 4) / 4;

const calcularLCDesdeGafas = (esfStr, cilStr, ejeStr) => {
  const esf = parseFloat(esfStr);
  const cil = parseFloat(cilStr) || 0;
  if (Number.isNaN(esf)) return '—';
  const d = 0.012; // 12 mm distancia al vértice
  const m1 = Math.abs(esf) >= 4 ? redondearCuarto(esf / (1 - d * esf)) : redondearCuarto(esf);
  const p2 = esf + cil;
  const m2 = Math.abs(p2) >= 4 ? redondearCuarto(p2 / (1 - d * p2)) : redondearCuarto(p2);
  const cilLc = redondearCuarto(m2 - m1);
  if (Math.abs(cilLc) < 0.001) return formatearDioptria(m1);
  return `${formatearDioptria(m1)} ${formatearDioptria(cilLc)}${ejeStr ? ` × ${ejeStr}°` : ''}`;
};

const formatearLineaRx = (esfStr, cilStr, ejeStr, addStr = '', incluirAdd = false) => {
  const esf = safeString(esfStr).trim();
  const cil = safeString(cilStr).trim();
  const eje = safeString(ejeStr).trim();
  const add = safeString(addStr).trim();
  if (!esf && !cil) return '—';
  let base = esf || '0.00';
  if (cil && parseFloat(cil) !== 0) {
    base += ` ${cil}${eje ? ` × ${eje}°` : ''}`;
  }
  if (incluirAdd && add) {
    base += ` · Add ${add}`;
  }
  return base;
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

const etiquetaEquivalenciaLejos = (val, formato = 'snellen') => {
  const limpio = safeString(val).trim();
  if (!limpio) return '';
  const conv = formatearAVLejos(limpio, formato);
  if (!conv) return '';
  const prefijo = formato === 'decimal' ? 'Decimal' : formato === 'logmar' ? 'LogMAR' : 'Snellen';
  return `${prefijo} ${conv}`;
};

const etiquetaEquivalenciaCerca = (val, formato = 'jaeger') => {
  const limpio = safeString(val).trim();
  if (!limpio) return '';
  const conv = formatearAVCerca(limpio, formato);
  if (!conv) return '';
  if (formato === 'decimal') return `Decimal ${conv}`;
  if (formato === 'logmar') return `LogMAR ${conv}`;
  return conv;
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

const CargandoModuloClinico = () => (
  <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-500">
    Cargando módulo clínico...
  </div>
);

export default function Clinica({
  paciente, setPaciente, estadoInicial, editandoId, setEditandoId,
  guardarPacienteClinico: alGuardarPacienteClinico, manejarCambio, edadActual, claseInputRef, historial, cedulasArchivadas,
  guardando, intentosGuardado = 0,
}) {
  const [pestanaActiva, setPestanaActiva] = useState('entrevista');
  const [tipoDocumento, setTipoDocumento] = useState(() => detectarTipoDocumento(paciente?.cedula));
  const [edadManual, setEdadManual] = useState('');
  const [usarTelefonoFamiliar, setUsarTelefonoFamiliar] = useState(false);
  const [parentescoTelefono, setParentescoTelefono] = useState('Madre');
  const [selectorDioptria, setSelectorDioptria] = useState(null);
  const [resumenBinocular, setResumenBinocular] = useState({
    alertasRojas: [],
    hallazgosGenerales: [],
  });
  const [resumenPruebas, setResumenPruebas] = useState({
    alertasRojas: [],
    hallazgosGenerales: [],
  });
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
  const [formatoLejos, setFormatoLejos] = useState('decimal');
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
  const [modoExpediente, setModoExpediente] = useState('adulto'); // 'adulto' | 'menor_simple' | 'menor_pediatrico'
  const [tutor, setTutor] = useState({ nombre: '', parentesco: 'Madre', telefono: '', correo: '' });
  const [datosPediatricos, setDatosPediatricos] = useState({ tipoParto: 'Normal', desarrollo: '', observaciones: '' });
  const [antecedentesRapidos, setAntecedentesRapidos] = useState({ personales: [], oculares: [], habitos: [] });

  const sincronizarModoPorEdad = (edadNum) => {
    if (typeof edadNum !== 'number' || Number.isNaN(edadNum)) return;
    if (edadNum < 12) {
      setEsMenor(true);
      setModoExpediente('menor_pediatrico');
    } else if (edadNum < 18) {
      setEsMenor(true);
      setModoExpediente('menor_simple');
    } else {
      setEsMenor(false);
      setModoExpediente('adulto');
    }
  };

  const seleccionarModoExpediente = (nuevoModo) => {
    setModoExpediente(nuevoModo);
    setEsMenor(nuevoModo !== 'adulto');
  };

  useEffect(() => () => { if (timerNube.current) clearTimeout(timerNube.current); }, []);

  const faltantesRefraccion = refraccionFaltante(paciente);

  const irAlPrimerFaltante = () =>
    irAlCampoClinico(faltantesRefraccion[0]?.campo, setPestanaActiva);

  useEffect(() => {
    if (!intentosGuardado) return;
    irAlCampoClinico(primerCampoFaltanteDe(pacienteRef.current), setPestanaActiva);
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
    if (/^\d{13}$/.test(val)) setTipoDocumento('ruc');
    else if (/^\d{10}$/.test(val)) setTipoDocumento('cedula');
    else if (/[a-zA-Z]/.test(val) && !val.toUpperCase().startsWith('PAC-')) setTipoDocumento('pasaporte');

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
    setTipoDocumento(detectarTipoDocumento(pac.cedula));
    setEdadManual('');
    if (pac.fecha_nacimiento) {
      const edadCalc = calcularEdadExactaDesdeISO(pac.fecha_nacimiento);
      if (edadCalc !== null) sincronizarModoPorEdad(edadCalc);
      else setEsMenor(calcularEsMenorEdad(pac.fecha_nacimiento));
    }
    setSugerenciasNube([]);
    setMostrarSugerencias(false);
  };

  const manejarCambioConEdad = (e) => {
    manejarCambio(e);
    if (e.target.name === 'fecha_nacimiento') {
      setEdadManual('');
      const edadCalc = calcularEdadExactaDesdeISO(e.target.value);
      if (edadCalc !== null) sincronizarModoPorEdad(edadCalc);
      else setEsMenor(calcularEsMenorEdad(e.target.value));
    }
  };

  const manejarEscrituraEdad = (e) => {
    const raw = e.target.value.replace(/[^\d]/g, '').slice(0, 3);
    setEdadManual(raw);
    if (!raw) {
      setPaciente((prev) => ({ ...prev, fecha_nacimiento: '' }));
      setEsMenor(false);
      setModoExpediente('adulto');
      return;
    }
    const fechaGenerada = generarFechaNacimientoAleatoriaDesdeEdad(raw);
    if (fechaGenerada) {
      setPaciente((prev) => ({ ...prev, fecha_nacimiento: fechaGenerada }));
      sincronizarModoPorEdad(parseInt(raw, 10));
    }
  };

  const actualizarCampoPaciente = (campo, valor) => {
    setPaciente((prev) => ({
      ...prev,
      [campo]: valor,
    }));
  };

  const aplicarVariosCamposPaciente = (cambios) => {
    if (!cambios || typeof cambios !== 'object') return;
    setPaciente((prev) => ({
      ...prev,
      ...cambios,
    }));
  };

  const alternarMotivoRapido = (motivo) => {
    setPaciente((prev) => {
      const actual = safeString(prev.notas_clinicas).trim();
      const limpio = actual === 'Registro rápido desde Inicio' ? '' : actual;
      const partes = limpio
        ? limpio.split(' • ').map((x) => x.trim()).filter(Boolean)
        : [];
      const existe = partes.includes(motivo);
      const siguientes = existe
        ? partes.filter((x) => x !== motivo)
        : [...partes, motivo];
      return {
        ...prev,
        notas_clinicas: siguientes.join(' • '),
      };
    });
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
      irAlCampoClinico('esfera_od', setPestanaActiva);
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

  const resumenVivo = useMemo(() => {
    const cercaOd = calcularCerca(paciente?.esfera_od, paciente?.adicion_od);
    const cercaOi = calcularCerca(paciente?.esfera_oi, paciente?.adicion_oi);
    return {
      lejosOd: formatearLineaRx(paciente?.esfera_od, paciente?.cilindro_od, paciente?.eje_od),
      lejosOi: formatearLineaRx(paciente?.esfera_oi, paciente?.cilindro_oi, paciente?.eje_oi),
      cercaOd: formatearLineaRx(cercaOd, paciente?.cilindro_od, paciente?.eje_od),
      cercaOi: formatearLineaRx(cercaOi, paciente?.cilindro_oi, paciente?.eje_oi),
      bifocalOd: formatearLineaRx(paciente?.esfera_od, paciente?.cilindro_od, paciente?.eje_od, paciente?.adicion_od, true),
      bifocalOi: formatearLineaRx(paciente?.esfera_oi, paciente?.cilindro_oi, paciente?.eje_oi, paciente?.adicion_oi, true),
      lcOd: calcularLCDesdeGafas(paciente?.esfera_od, paciente?.cilindro_od, paciente?.eje_od),
      lcOi: calcularLCDesdeGafas(paciente?.esfera_oi, paciente?.cilindro_oi, paciente?.eje_oi),
      avOd: `${safeString(paciente?.avsl_od) || '—'} → ${safeString(paciente?.avcl_od) || '—'}`,
      avOi: `${safeString(paciente?.avsl_oi) || '—'} → ${safeString(paciente?.avcl_oi) || '—'}`,
    };
  }, [paciente]);

  const cilindroPositivoOD = parseFloat(paciente?.cilindro_od) > 0.001;
  const cilindroPositivoOI = parseFloat(paciente?.cilindro_oi) > 0.001;

  const idxPestana = PESTANAS_CLINICA.findIndex((p) => p.id === pestanaActiva);
  const pestanaAnterior = idxPestana > 0 ? PESTANAS_CLINICA[idxPestana - 1] : null;
  const pestanaSiguiente =
    idxPestana < PESTANAS_CLINICA.length - 1 ? PESTANAS_CLINICA[idxPestana + 1] : null;

  const notasClinicasTexto = safeString(paciente?.notas_clinicas).trim();
  const tieneDiagnostico = Boolean(
    notasClinicasTexto.toLowerCase().includes('cie') ||
      notasClinicasTexto.toLowerCase().includes('diagnóstico') ||
      notasClinicasTexto.toLowerCase().includes('diagnostico') ||
      safeString(paciente?.esfera_od).trim() ||
      safeString(paciente?.esfera_oi).trim()
  );

  const esCodigoTemporal = safeString(paciente?.cedula).trim().toUpperCase().startsWith('PAC-');
  const placeholderDocumento =
    tipoDocumento === 'ruc'
      ? '13 dígitos (RUC)...'
      : tipoDocumento === 'pasaporte'
      ? 'Nro. Pasaporte...'
      : '10 dígitos o buscar...';

  const valorEdadMostrado = edadActual !== '' ? String(edadActual) : edadManual;

  const renderPanelResumenVivo = () => (
    <aside
      aria-label="Resumen en vivo de la consulta"
      className="xl:col-span-4 bg-slate-50/90 border border-slate-200 rounded-2xl p-4 space-y-3 text-xs xl:sticky xl:top-4"
    >
      <div className="flex items-center justify-between border-b border-slate-200 pb-2">
        <div className="flex items-center gap-1.5">
          <h4 className="font-black text-sm text-slate-900">Resumen en vivo</h4>
          <AyudaInfo
            titulo="Resumen en vivo"
            texto="Calcula en tiempo real la receta de lejos, cerca (esfera + adición), bifocal/progresivo y conversión de lente de contacto por distancia al vértice (12 mm), además de mostrar alertas clínicas en rojo."
            posicion="izquierda"
          />
        </div>
        {safeString(paciente?.ojo_dominante).trim() && (
          <span className="px-2 py-0.5 rounded-full bg-teal-100 text-teal-900 font-bold text-[10px]">
            Dominante: {paciente.ojo_dominante}
          </span>
        )}
      </div>

      <div className="space-y-2.5">
        <div className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-1">
          <span className="text-[11px] font-bold text-slate-500 block">Lente de visión lejana</span>
          <p className="font-mono font-bold text-slate-900">OD · {resumenVivo.lejosOd}</p>
          <p className="font-mono font-bold text-slate-900">OI · {resumenVivo.lejosOi}</p>
        </div>

        <div className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-1">
          <span className="text-[11px] font-bold text-slate-500 block">Lente de visión cercana</span>
          <p className="font-mono font-bold text-teal-900">OD · {resumenVivo.cercaOd}</p>
          <p className="font-mono font-bold text-teal-900">OI · {resumenVivo.cercaOi}</p>
        </div>

        <div className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-1">
          <span className="text-[11px] font-bold text-slate-500 block">Bifocal / progresivo</span>
          <p className="font-mono font-bold text-slate-900">OD · {resumenVivo.bifocalOd}</p>
          <p className="font-mono font-bold text-slate-900">OI · {resumenVivo.bifocalOi}</p>
        </div>

        <div className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-1">
          <span className="text-[11px] font-bold text-slate-500 block">
            Lente de contacto (vértice 12 mm)
          </span>
          <p className="font-mono font-bold text-indigo-900">OD · {resumenVivo.lcOd}</p>
          <p className="font-mono font-bold text-indigo-900">OI · {resumenVivo.lcOi}</p>
        </div>

        <div className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-1">
          <span className="text-[11px] font-bold text-slate-500 block">Agudeza de lejos (S/C → C/C)</span>
          <p className="font-semibold text-slate-800">OD · {resumenVivo.avOd}</p>
          <p className="font-semibold text-slate-800">OI · {resumenVivo.avOi}</p>
        </div>

        {/* Alertas en rojo de Visión Binocular */}
        {(resumenBinocular.alertasRojas.length > 0 || resumenBinocular.hallazgosGenerales.length > 0) && (
          <div
            className={`p-2.5 rounded-xl border space-y-1 ${
              resumenBinocular.alertasRojas.length > 0
                ? 'bg-rose-50/80 border-rose-200'
                : 'bg-white border-slate-200'
            }`}
          >
            <span
              className={`text-[11px] font-bold block ${
                resumenBinocular.alertasRojas.length > 0 ? 'text-rose-800' : 'text-slate-600'
              }`}
            >
              Visión binocular
            </span>
            {resumenBinocular.alertasRojas.map((alerta) => (
              <p key={alerta} className="text-[11px] font-bold text-rose-700 leading-snug">
                • {alerta}
              </p>
            ))}
            {resumenBinocular.hallazgosGenerales.map((hallazgo) => (
              <p key={hallazgo} className="text-[11px] font-semibold text-slate-700 leading-snug">
                • {hallazgo}
              </p>
            ))}
          </div>
        )}

        {/* Alertas en rojo de Pruebas Visuales */}
        {(resumenPruebas.alertasRojas.length > 0 || resumenPruebas.hallazgosGenerales.length > 0) && (
          <div
            className={`p-2.5 rounded-xl border space-y-1 ${
              resumenPruebas.alertasRojas.length > 0
                ? 'bg-rose-50/80 border-rose-200'
                : 'bg-white border-slate-200'
            }`}
          >
            <span
              className={`text-[11px] font-bold block ${
                resumenPruebas.alertasRojas.length > 0 ? 'text-rose-800' : 'text-slate-600'
              }`}
            >
              Pruebas visuales
            </span>
            {resumenPruebas.alertasRojas.map((alerta) => (
              <p key={alerta} className="text-[11px] font-bold text-rose-700 leading-snug">
                • {alerta}
              </p>
            ))}
            {resumenPruebas.hallazgosGenerales.map((hallazgo) => (
              <p key={hallazgo} className="text-[11px] font-semibold text-slate-700 leading-snug">
                • {hallazgo}
              </p>
            ))}
          </div>
        )}

        {/* Avisos en rojo de datos clínicos faltantes */}
        <div className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-1">
          <span className="text-[11px] font-bold text-slate-500 block">Estado clínico</span>
          {!tieneDiagnostico && (
            <p className="text-[11px] font-bold text-rose-700">
              • Falta completar la refracción o el diagnóstico
            </p>
          )}
          {!notasClinicasTexto && (
            <p className="text-[11px] font-bold text-rose-700">
              • Faltan las indicaciones o notas clínicas para el paciente
            </p>
          )}
          {tieneDiagnostico && notasClinicasTexto && (
            <p className="text-[11px] text-slate-700 leading-relaxed">{notasClinicasTexto}</p>
          )}
        </div>
      </div>
    </aside>
  );

  return (
    <div className="bg-white rounded-2xl shadow-sm p-4 sm:p-6 border border-slate-200 space-y-5 relative pb-10">
      {/* Cabecera compacta estilo Examen Visual */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center border-b border-slate-200 pb-3.5 gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg sm:text-xl font-black text-slate-900">
              {editandoId ? 'Editando Examen Visual' : 'Examen Visual'}
            </h2>
            <AyudaInfo
              titulo="Flujo de Examen Visual"
              texto="Organiza la consulta en 7 pasos clínicos. Puedes guardar solo los datos iniciales del paciente, dejar el examen pendiente en sala de espera o guardar y pasar directo a refracción."
              posicion="derecha"
            />
            {(safeString(paciente.nombre).trim() || safeString(paciente.cedula).trim()) && (
              <span className="px-2.5 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-900 font-bold text-xs">
                {safeString(paciente.nombre).trim() || safeString(paciente.cedula).trim()}
                {edadActual !== '' ? ` · ${edadActual} años` : ''}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Flujo clínico paso a paso · pulsa los íconos «?» en cualquier sección para ver ayuda rápida.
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

      {/* Barra de 7 pestañas con ayuda (?) */}
      <nav
        aria-label="Pasos del examen clínico"
        className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 pb-2.5"
      >
        {PESTANAS_CLINICA.map((tab) => {
          const activa = pestanaActiva === tab.id;
          const badgeRefraccion =
            tab.id === 'refraccion' && faltantesRefraccion.length > 0 ? faltantesRefraccion.length : 0;
          const badgeBinocular =
            tab.id === 'binocular' && resumenBinocular.alertasRojas.length > 0
              ? resumenBinocular.alertasRojas.length
              : 0;
          const badgePruebas =
            tab.id === 'pruebas' && resumenPruebas.alertasRojas.length > 0
              ? resumenPruebas.alertasRojas.length
              : 0;

          return (
            <div key={tab.id} className="inline-flex items-center gap-1 shrink-0">
              <button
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
                {badgeRefraccion > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                      activa ? 'bg-amber-300 text-amber-950' : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {badgeRefraccion}
                  </span>
                )}
                {badgeBinocular > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                      activa ? 'bg-rose-200 text-rose-950' : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    !{badgeBinocular}
                  </span>
                )}
                {badgePruebas > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                      activa ? 'bg-rose-200 text-rose-950' : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    !{badgePruebas}
                  </span>
                )}
              </button>
              <AyudaInfo titulo={`${tab.num}. ${tab.label}`} texto={tab.ayuda} />
            </div>
          );
        })}
      </nav>

      {/* PESTAÑA 1: ENTREVISTA REORGANIZADA */}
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

          {/* 1. TIPO DE EXPEDIENTE EN LA PARTE SUPERIOR */}
          <SelectorTipoExpediente
            modoActivo={modoExpediente}
            onSeleccionarModo={seleccionarModoExpediente}
          />

          {/* 2. IDENTIFICACIÓN Y CONTACTO DEL PACIENTE */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <div className="flex items-center gap-1.5">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
                  2. Identificación y contacto del paciente
                </h3>
                <AyudaInfo
                  titulo="Identificación y contacto"
                  texto="Escribe el número de Cédula (10 dígitos), RUC (13 dígitos) o Pasaporte para buscar automáticamente si el paciente ya existe en tu historial local o en la nube."
                  posicion="derecha"
                />
              </div>
              {esCodigoTemporal && (
                <span className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                  Código temporal detectado · puedes reemplazarlo por Cédula, RUC o Pasaporte
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 relative">
              <div className="md:col-span-2">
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

              <div className="md:col-span-3 relative" ref={contenedorCedulaRef}>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <div className="flex items-center gap-1">
                    <label htmlFor="clin-cedula" className="block text-xs font-bold text-teal-800">
                      Documento
                    </label>
                    <AyudaInfo
                      titulo="Tipo de documento"
                      texto="Elige Cédula (10 dígitos), RUC (13 dígitos para facturación con datos) o Pasaporte para pacientes extranjeros."
                    />
                  </div>
                  <div className="inline-flex rounded-md bg-teal-100/70 p-0.5 border border-teal-200">
                    {[
                      { id: 'cedula', label: 'Cédula' },
                      { id: 'ruc', label: 'RUC' },
                      { id: 'pasaporte', label: 'Pasaporte' },
                    ].map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => setTipoDocumento(doc.id)}
                        className={`px-1.5 py-0.2 rounded text-[10px] font-bold transition ${
                          tipoDocumento === doc.id
                            ? 'bg-teal-700 text-white'
                            : 'text-teal-900 hover:bg-teal-200/60'
                        }`}
                      >
                        {doc.label}
                      </button>
                    ))}
                  </div>
                </div>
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
                  inputMode={tipoDocumento === 'pasaporte' ? 'text' : 'numeric'}
                  maxLength={tipoDocumento === 'ruc' ? 13 : tipoDocumento === 'pasaporte' ? 20 : 15}
                  className="w-full p-2 bg-teal-50 border border-teal-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 placeholder-teal-700/60 font-bold text-gray-900 text-sm"
                  placeholder={placeholderDocumento}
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

              <div className="md:col-span-4">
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

              <div className="md:col-span-3">
                <div className="flex items-center gap-1 mb-1">
                  <label htmlFor="clin-nacimiento" className="block text-xs font-bold text-gray-800">
                    F. Nacimiento / Edad
                  </label>
                  <AyudaInfo
                    titulo="Fecha de nacimiento y edad"
                    texto="Si el paciente no recuerda su fecha exacta, escribe solo su edad en años en el cuadro derecho y el sistema calculará una fecha de nacimiento estimada y ajustará el tipo de expediente."
                    posicion="izquierda"
                  />
                </div>
                <div className="flex items-stretch gap-1">
                  <input
                    id="clin-nacimiento"
                    name="fecha_nacimiento"
                    value={safeString(paciente.fecha_nacimiento)}
                    onChange={manejarCambioConEdad}
                    type="date"
                    className="w-full min-w-0 p-2 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-gray-900 text-xs"
                  />
                  <input
                    id="clin-edad"
                    type="text"
                    inputMode="numeric"
                    aria-label="Edad en años (genera fecha de nacimiento estimada)"
                    title="Escribe la edad en años para calcular automáticamente una fecha de nacimiento"
                    placeholder="Edad"
                    value={valorEdadMostrado}
                    onChange={manejarEscrituraEdad}
                    className="w-16 shrink-0 p-2 bg-teal-50/70 border border-teal-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-center font-bold text-teal-950 text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
              <div className="md:col-span-3">
                <div className="flex items-center justify-between gap-1 mb-1">
                  <div className="flex items-center gap-1">
                    <label htmlFor="clin-telefono" className="block text-xs font-bold text-gray-800">
                      Teléfono / WhatsApp
                    </label>
                    <AyudaInfo
                      titulo="Número familiar compartible"
                      texto="Si el paciente no tiene celular propio (niños o adultos mayores), pulsa «Familiar» para registrar el WhatsApp de un familiar y enviar allí sus recetas y avisos."
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setUsarTelefonoFamiliar((v) => !v)}
                    className={`px-1.5 py-0.2 rounded text-[10px] font-bold border transition ${
                      usarTelefonoFamiliar
                        ? 'bg-indigo-100 text-indigo-900 border-indigo-300'
                        : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200/70'
                    }`}
                  >
                    {usarTelefonoFamiliar ? '✓ Familiar' : '👨‍👩‍👧 Familiar'}
                  </button>
                </div>
                <div className="flex gap-1">
                  <input
                    id="clin-telefono"
                    name="telefono" inputMode="tel"
                    value={safeString(paciente.telefono)}
                    onChange={manejarCambio}
                    type="text"
                    placeholder="0999999999"
                    className="w-full min-w-0 p-2 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-gray-900 text-sm"
                  />
                  {usarTelefonoFamiliar && (
                    <select
                      aria-label="Parentesco del número familiar"
                      value={parentescoTelefono}
                      onChange={(e) => setParentescoTelefono(e.target.value)}
                      className="rounded-lg border border-indigo-300 bg-indigo-50/60 px-2 text-xs font-semibold text-indigo-950 shrink-0"
                    >
                      <option value="Madre">Madre</option>
                      <option value="Padre">Padre</option>
                      <option value="Esposa / Esposo">Cónyuge</option>
                      <option value="Hija / Hijo">Hijo/a</option>
                      <option value="Otro">Otro</option>
                    </select>
                  )}
                </div>
              </div>

              <div className="md:col-span-3">
                <label htmlFor="clin-correo" className="block text-xs font-bold text-gray-800 mb-1">
                  Correo Electrónico
                </label>
                <input
                  id="clin-correo"
                  name="correo"
                  value={safeString(paciente.correo)}
                  onChange={manejarCambio}
                  type="email"
                  placeholder="correo@ejemplo.com"
                  className="w-full p-2 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-gray-900 text-sm"
                />
              </div>

              <div className="md:col-span-2">
                <label htmlFor="pac-sexo" className="block text-xs font-bold text-gray-800 mb-1">
                  Sexo
                </label>
                <select
                  id="pac-sexo"
                  value={safeString(paciente.sexo)}
                  onChange={(e) => actualizarCampoPaciente('sexo', e.target.value)}
                  className="w-full p-2 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-gray-900 text-sm"
                >
                  <option value="">Sin especificar</option>
                  <option value="Femenino">Femenino</option>
                  <option value="Masculino">Masculino</option>
                </select>
              </div>

              <div className="md:col-span-4">
                <label htmlFor="pac-direccion" className="block text-xs font-bold text-gray-800 mb-1">
                  Dirección / Sector
                </label>
                <input
                  id="pac-direccion"
                  type="text"
                  value={safeString(paciente.direccion)}
                  onChange={(e) => actualizarCampoPaciente('direccion', e.target.value)}
                  placeholder="Ej. La Carolina, Quito"
                  className="w-full p-2 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-gray-900 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
              <div className="md:col-span-4">
                <div className="flex items-center gap-1 mb-1">
                  <label htmlFor="pac-captacion" className="block text-xs font-bold text-gray-800">
                    Medio de captación
                  </label>
                  <AyudaInfo
                    titulo="Medio de captación"
                    texto="Permite medir qué canal trae más pacientes a tu óptica (recomendación boca a boca, redes sociales, convenios empresariales o ubicación)."
                  />
                </div>
                <select
                  id="pac-captacion"
                  value={safeString(paciente.medio_captacion)}
                  onChange={(e) => {
                    const nuevo = e.target.value;
                    aplicarVariosCamposPaciente({
                      medio_captacion: nuevo,
                      ...(nuevo !== 'Recomendación' ? { referido_por: '' } : {}),
                    });
                  }}
                  className="w-full p-2 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 text-gray-900 text-sm"
                >
                  <option value="">Seleccionar...</option>
                  <option value="Recomendación">Recomendación</option>
                  <option value="Redes sociales">Redes sociales</option>
                  <option value="Publicidad">Publicidad / Campaña</option>
                  <option value="Ubicación">Ubicación / Pasaba por el local</option>
                  <option value="Convenio empresa">Convenio empresa</option>
                  <option value="Otro">Otro</option>
                </select>
              </div>

              {safeString(paciente.medio_captacion) === 'Recomendación' && (
                <div className="md:col-span-4">
                  <label htmlFor="pac-referido-por" className="block text-xs font-bold text-indigo-950 mb-1">
                    ¿Quién te lo recomendó?
                  </label>
                  <input
                    id="pac-referido-por"
                    type="text"
                    value={safeString(paciente.referido_por)}
                    onChange={(e) => actualizarCampoPaciente('referido_por', e.target.value)}
                    placeholder="Nombre del paciente o persona que refiere..."
                    className="w-full p-2 bg-indigo-50/40 border border-indigo-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 text-gray-900 text-sm"
                  />
                </div>
              )}

              <div className={safeString(paciente.medio_captacion) === 'Recomendación' ? 'md:col-span-4' : 'md:col-span-8'}>
                <label htmlFor="clin-alias" className="block text-xs font-bold text-gray-800 mb-1">
                  Alias / Referencia <span className="font-normal text-xs text-gray-500">(Opcional)</span>
                </label>
                <input
                  id="clin-alias"
                  name="alias"
                  value={safeString(paciente.alias)}
                  onChange={manejarCambio}
                  type="text"
                  className="w-full p-2 bg-gray-50 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 placeholder-gray-500 text-gray-900 text-sm"
                  placeholder="Ej: Vecino panadería, empresa, edificio..."
                />
              </div>
            </div>
          </div>

          {/* 3. REPRESENTANTE LEGAL (SI ES MENOR) + ANTECEDENTES RÁPIDOS + MOTIVO */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
            <div className="flex items-center gap-1.5 border-b border-slate-100 pb-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-teal-900">
                3. Motivo de consulta y antecedentes médicos / oculares
              </h3>
              <AyudaInfo
                titulo="Motivo y antecedentes"
                texto="Selecciona con 1 clic los síntomas principales y antecedentes relevantes. Todo lo que marques se añade automáticamente al resumen de la historia clínica."
                posicion="derecha"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="clin-notas_clinicas" className="block text-xs font-bold text-teal-900">
                Motivo de Consulta / Notas clínicas:
              </label>
              <div className="flex flex-wrap gap-1.5">
                {MOTIVOS_CONSULTA_RAPIDOS.map((motivo) => {
                  const activo = safeString(paciente.notas_clinicas).includes(motivo);
                  return (
                    <button
                      key={motivo}
                      type="button"
                      onClick={() => alternarMotivoRapido(motivo)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                        activo
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-teal-50/50 text-teal-900 border-teal-200 hover:bg-teal-100/70'
                      }`}
                    >
                      + {motivo}
                    </button>
                  );
                })}
              </div>
              <input
                id="clin-notas_clinicas"
                name="notas_clinicas"
                value={safeString(paciente.notas_clinicas)}
                onChange={manejarCambio}
                type="text"
                className="w-full p-2.5 bg-teal-50/30 border border-teal-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 text-gray-900 text-sm"
                placeholder="Cefalea, visión borrosa de lejos/cerca, control de lentes..."
              />
            </div>

            <BloqueTutorYAntecedentes
              esMenor={esMenor}
              modoActivo={modoExpediente}
              tutor={tutor}
              onChangeTutor={setTutor}
              datosPediatricos={datosPediatricos}
              onChangeDatosPediatricos={setDatosPediatricos}
              antecedentes={antecedentesRapidos}
              onChangeAntecedentes={actualizarAntecedentesRapidos}
              historial={historial}
              intentosGuardado={intentosGuardado}
            />

            <div className="space-y-1.5">
              <label htmlFor="clin-antecedentes" className="block text-xs font-bold text-slate-800">
                Detalle de Antecedentes Médicos y Oculares
              </label>
              <textarea
                id="clin-antecedentes"
                name="antecedentes"
                aria-label="Antecedentes médicos del paciente"
                value={safeString(paciente.antecedentes)}
                onChange={manejarCambio}
                className="w-full min-h-[68px] p-2.5 border border-gray-300 rounded-xl outline-none resize-none text-sm focus:ring-2 focus:ring-teal-500 text-gray-900"
                placeholder="Alergias, cirugías previas, diabetes, hipertensión, uso de lentes previos..."
              />
            </div>
          </div>
        </div>
      )}

      {/* PESTAÑA 2: AGUDEZA VISUAL CON EQUIVALENCIAS DINÁMICAS DEBAJO DE CADA CAMPO Y FILA AO */}
      {pestanaActiva === 'agudeza' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5">
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="text-base font-black text-slate-900">Agudeza Visual y Lentes en Uso</h3>
                <AyudaInfo
                  titulo="Agudeza Visual y Equivalencias"
                  texto="Escribe la medida en Snellen (ej. 20/40) y debajo de cada celda verás al instante su equivalente en Decimal o LogMAR según el selector «Ver equivalencia en»."
                  posicion="derecha"
                />
              </div>
              <p className="text-xs text-slate-500">
                1) Mide AV sin corrección (S/C), estenopeico y con corrección (C/C). 2) Si trae lentes, registra su lensometría.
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
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 border border-slate-200"
                role="group"
                aria-label="Ver equivalencia de agudeza visual en"
              >
                <span className="text-[11px] font-bold text-slate-500 px-1.5">Ver equivalencia en:</span>
                {[
                  { id: 'snellen', label: 'Snellen' },
                  { id: 'decimal', label: 'Decimal' },
                  { id: 'logmar', label: 'LogMAR' },
                ].map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => {
                      setFormatoLejos(op.id);
                      setFormatoCerca(op.id === 'snellen' ? 'jaeger' : op.id);
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold transition ${
                      formatoLejos === op.id
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {op.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-700">
              1. Agudeza Visual (Lejos, Estenopeico, Cerca y Con Corrección)
            </h4>
            <div className="overflow-x-auto border border-slate-200 rounded-xl shadow-2xs">
              <table className="w-full text-left border-collapse bg-white text-xs sm:text-sm min-w-[680px]">
                <thead>
                  <tr className="bg-slate-50 text-slate-800 border-b">
                    <th className="p-2.5 border-r font-extrabold w-14 text-center">Ojo</th>
                    <th className="p-2.5 border-r font-bold">Lejos · AV sin corrección</th>
                    <th className="p-2.5 border-r font-bold text-indigo-900">Lejos · AV Estenopeico</th>
                    <th className="p-2.5 border-r font-bold text-teal-800">Cerca · AV sin corrección</th>
                    <th className="p-2.5 border-r font-bold text-blue-800">Lejos · AV con corrección</th>
                    <th className="p-2.5 font-bold text-blue-800">Cerca · AV con corrección</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { ojo: 'od', label: 'OD' },
                    { ojo: 'oi', label: 'OI' },
                    { ojo: 'ao', label: 'AO' },
                  ].map(({ ojo, label }) => {
                    const eqAvsl = etiquetaEquivalenciaLejos(paciente[`avsl_${ojo}`], formatoLejos);
                    const eqAvph = etiquetaEquivalenciaLejos(paciente[`avph_${ojo}`], formatoLejos);
                    const eqAvsc = etiquetaEquivalenciaCerca(paciente[`avsc_${ojo}`], formatoCerca);
                    const eqAvcl = etiquetaEquivalenciaLejos(paciente[`avcl_${ojo}`], formatoLejos);
                    const eqAvcc = etiquetaEquivalenciaCerca(paciente[`avcc_${ojo}`], formatoCerca);

                    return (
                      <tr
                        key={ojo}
                        className={`${
                          ojo === 'ao' ? 'bg-slate-50/70' : 'border-b hover:bg-slate-50/60'
                        }`}
                      >
                        <td className="p-2.5 border-r font-extrabold text-center bg-slate-50 text-slate-900 align-middle">
                          {label}
                        </td>

                        {/* Lejos S/C */}
                        <td className="border-r p-1 align-top">
                          <input
                            name={`avsl_${ojo}`}
                            aria-label={etiqueta(ojo, 'Agudeza visual de lejos sin corrección')}
                            value={safeString(paciente[`avsl_${ojo}`])}
                            onChange={manejarCambio}
                            title={resumenEquivalenciasLejos(paciente[`avsl_${ojo}`])}
                            placeholder={ojo === 'ao' ? '20/20' : '20/40'}
                            className={claseInputRef(`avsl_${ojo}`, 'focus:bg-blue-50 text-gray-900 font-bold')}
                          />
                          {eqAvsl && (
                            <span className="block text-center text-[11px] font-semibold text-slate-500 pb-0.5 leading-tight">
                              {eqAvsl}
                            </span>
                          )}
                        </td>

                        {/* Lejos Estenopeico */}
                        <td className="border-r p-1 align-top bg-indigo-50/15">
                          <input
                            name={`avph_${ojo}`}
                            aria-label={etiqueta(ojo, 'Agudeza visual con agujero estenopeico')}
                            value={safeString(paciente[`avph_${ojo}`])}
                            onChange={manejarCambio}
                            title={resumenEquivalenciasLejos(paciente[`avph_${ojo}`])}
                            placeholder="20/20"
                            className={claseInputRef(`avph_${ojo}`, 'focus:bg-indigo-50 bg-transparent text-indigo-950 font-semibold')}
                          />
                          {eqAvph && (
                            <span className="block text-center text-[11px] font-semibold text-indigo-700/80 pb-0.5 leading-tight">
                              {eqAvph}
                            </span>
                          )}
                        </td>

                        {/* Cerca S/C */}
                        <td className="border-r p-1 align-top bg-teal-50/20">
                          <input
                            name={`avsc_${ojo}`}
                            aria-label={etiqueta(ojo, 'Agudeza visual de cerca sin corrección')}
                            value={safeString(paciente[`avsc_${ojo}`])}
                            onChange={manejarCambio}
                            title={resumenEquivalenciasCerca(paciente[`avsc_${ojo}`])}
                            placeholder="J1 (0.50M)"
                            className={claseInputRef(`avsc_${ojo}`, 'focus:bg-teal-50 bg-transparent font-semibold text-gray-900')}
                          />
                          {eqAvsc && (
                            <span className="block text-center text-[11px] font-semibold text-teal-800/85 pb-0.5 leading-tight">
                              {eqAvsc}
                            </span>
                          )}
                        </td>

                        {/* Lejos C/C */}
                        <td className="border-r p-1 align-top bg-blue-50/20">
                          <input
                            name={`avcl_${ojo}`}
                            aria-label={etiqueta(ojo, 'Agudeza visual de lejos con corrección')}
                            value={safeString(paciente[`avcl_${ojo}`])}
                            onChange={manejarCambio}
                            title={resumenEquivalenciasLejos(paciente[`avcl_${ojo}`])}
                            placeholder="20/20"
                            className={claseInputRef(`avcl_${ojo}`, 'focus:bg-blue-100 bg-transparent font-bold text-blue-900')}
                          />
                          {eqAvcl && (
                            <span className="block text-center text-[11px] font-semibold text-blue-800/85 pb-0.5 leading-tight">
                              {eqAvcl}
                            </span>
                          )}
                        </td>

                        {/* Cerca C/C */}
                        <td className="p-1 align-top bg-blue-50/20">
                          <input
                            name={`avcc_${ojo}`}
                            aria-label={etiqueta(ojo, 'Agudeza visual de cerca con corrección')}
                            value={safeString(paciente[`avcc_${ojo}`])}
                            onChange={manejarCambio}
                            title={resumenEquivalenciasCerca(paciente[`avcc_${ojo}`])}
                            placeholder="J1 (0.50M)"
                            className={claseInputRef(`avcc_${ojo}`, 'focus:bg-blue-100 bg-transparent font-bold text-blue-900')}
                          />
                          {eqAvcc && (
                            <span className="block text-center text-[11px] font-semibold text-blue-800/85 pb-0.5 leading-tight">
                              {eqAvcc}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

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

      {/* PESTAÑA 3: REFRACCIÓN + 5 TARJETAS DE APOYO + RESUMEN EN VIVO */}
      {pestanaActiva === 'refraccion' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-black text-slate-900">Refracción Subjetiva / Final</h3>
                <AyudaInfo
                  titulo="Refracción Subjetiva / Final"
                  texto="Ingresa la fórmula final del paciente. Usa el botón «▾» en cada celda para abrir la cuadrícula rápida de dioptrías o «↓ OI» para copiar el valor de OD a OI."
                  posicion="derecha"
                />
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

            <div className="overflow-x-auto border border-slate-200 rounded-xl shadow-2xs">
              <table className="w-full text-left border-collapse bg-white text-xs sm:text-sm min-w-[680px]">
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

            <BloqueCalculoYRetinoscopia
              paciente={paciente}
              onAplicarRetinoscopia={aplicarRetinoscopiaARx}
              onActualizarCampo={actualizarCampoPaciente}
            />

            <Suspense fallback={<CargandoModuloClinico />}>
              <ModalesRefraccionApoyo
                paciente={paciente}
                onActualizarCampo={actualizarCampoPaciente}
                onAplicarVariosCampos={aplicarVariosCamposPaciente}
              />
            </Suspense>
          </div>

          {renderPanelResumenVivo()}
        </div>
      )}

      {/* PESTAÑA 4: VISIÓN BINOCULAR + RESUMEN EN VIVO */}
      {pestanaActiva === 'binocular' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-8">
            <Suspense fallback={<CargandoModuloClinico />}>
              <ModalesVisionBinocular
                edadActual={edadActual}
                onCambiarResumenBinocular={setResumenBinocular}
                notasActuales={paciente?.notas_clinicas}
                onAplicarNotasClinicas={(texto) => actualizarCampoPaciente('notas_clinicas', texto)}
              />
            </Suspense>
          </div>

          {renderPanelResumenVivo()}
        </div>
      )}

      {/* PESTAÑA 5: PRUEBAS VISUALES + RESUMEN EN VIVO */}
      {pestanaActiva === 'pruebas' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-8">
            <Suspense fallback={<CargandoModuloClinico />}>
              <ModalesPruebasVisuales
                pacienteNombre={safeString(paciente?.nombre)}
                resultadosLectura={resultadosLectura}
                onAbrirCartillaLectura={() => setCartillaAbierta(true)}
                onCambiarResumenPruebas={setResumenPruebas}
                notasActuales={paciente?.notas_clinicas}
                onAplicarNotasClinicas={(texto) => actualizarCampoPaciente('notas_clinicas', texto)}
              />
            </Suspense>
          </div>

          {renderPanelResumenVivo()}
        </div>
      )}

      {/* PESTAÑAS 6 Y 7: SALUD OCULAR Y LENTES/RECETA */}
      {(pestanaActiva === 'salud' || pestanaActiva === 'receta') && (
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

      {/* Barra de guardado: en escritorio se queda pegada al borde inferior */}
      <div className="w-full border-t-2 border-teal-500 mt-4 bg-teal-50/40 p-3 sm:p-4 rounded-xl flex flex-col sm:flex-row justify-between items-center gap-3 sm:sticky sm:bottom-0 sm:z-30 sm:bg-white/95 sm:backdrop-blur sm:shadow-[0_-6px_16px_rgba(15,23,42,0.08)]">
        <div className="hidden lg:block min-w-0 text-left">
          <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Consulta de</p>
          <p className="text-xs font-black text-gray-900 truncate max-w-[14rem]">
            {safeString(paciente.nombre).trim() || safeString(paciente.cedula).trim() || 'Sin paciente todavía'}
          </p>
        </div>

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
      {selectorDioptria && (
        <SelectorDioptriasModal
          abierto={Boolean(selectorDioptria)}
          campo={selectorDioptria}
          onCerrar={() => setSelectorDioptria(null)}
          onSeleccionar={(nombreCampo, valor) => actualizarCampoPaciente(nombreCampo, valor)}
        />
      )}

      {/* Cartilla de lectura cercana */}
      {cartillaAbierta && (
        <Suspense fallback={null}>
          <CartillaLecturaModal
            abierto={cartillaAbierta}
            onCerrar={() => setCartillaAbierta(false)}
            onPasarAlExamen={manejarPasarCartillaAlExamen}
            pacienteNombre={safeString(paciente?.nombre)}
            formatoCercaPreferido={formatoCerca}
          />
        </Suspense>
      )}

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