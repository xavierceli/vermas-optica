import { useState, useEffect, useMemo, useRef } from 'react';
import { safeNum, safeString, buscarPacientesEnSupabase } from './utilidades';
import { nombreDelMes, nombreCortoDelMes } from './fechas.js';
import { hoyISO } from './fichaClinica';
import { calcularTotal, calcularSaldo } from './reglas';
import { calcularAnaliticaPeriodos, calcularConversionYRotacion, prefijoDelMesActual } from './estadisticas';
import { localDb, createUuid, nowIso } from './localDb';
import { supabase } from './supabaseClient';
import { mostrarAviso } from './avisos';
import { guardarTutorYAntecedentesPaciente } from './servicios/sincronizacionBloque1';
import { IconoClinica, IconoPedidos, IconoHistorial, IconoAgenda } from './componentes/Iconos.jsx';
import AyudaInfo from './componentes/AyudaInfo.jsx';

function fechaLargaEspanol() {
  try {
    const texto = new Intl.DateTimeFormat('es-EC', {
      timeZone: 'America/Guayaquil',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date());
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  } catch {
    return hoyISO();
  }
}

export default function Dashboard({
  stats,
  historial,
  pedidos,
  inventario,
  onIrA,
  onNuevaConsulta,
  onVentaDirecta,
  onAbrirPedido,
  onRegistrarPacienteRapido,
}) {
  const [periodo, setPeriodo] = useState('total');
  const [metaMensual, setMetaMensual] = useState(3000);
  const [editandoMeta, setEditandoMeta] = useState(false);
  const [metaInput, setMetaInput] = useState('3000');

  const [citasHoy, setCitasHoy] = useState([]);
  const [modalPacienteRapido, setModalPacienteRapido] = useState(false);

  // Modal previo al punto de venta: "Venta sin examen" vs "Venta ligada a examen"
  const [modalTipoVenta, setModalTipoVenta] = useState(false);
  const [tipoVentaModo, setTipoVentaModo] = useState('sin_examen'); // 'sin_examen' | 'ligada_examen'
  const [buscarPacVenta, setBuscarPacVenta] = useState('');
  const [pacientesLocalesCache, setPacientesLocalesCache] = useState([]);
  const [pacientesNubeVenta, setPacientesNubeVenta] = useState([]);
  const [pacienteVentaSeleccionado, setPacienteVentaSeleccionado] = useState(null);
  const [examenVentaSeleccionado, setExamenVentaSeleccionado] = useState(null);
  const timerBusqVentaRef = useRef(null);

  const [pacTipo, setPacTipo] = useState('adulto');
  const [pacRapidoNombre, setPacRapidoNombre] = useState('');
  const [pacRapidoCedula, setPacRapidoCedula] = useState('');
  const [pacRapidoTel, setPacRapidoTel] = useState('');
  const [pacRapidoCorreo, setPacRapidoCorreo] = useState('');
  const [pacRapidoNac, setPacRapidoNac] = useState('');
  const [pacEdadAprox, setPacEdadAprox] = useState('');
  const [pacSexo, setPacSexo] = useState('');
  const [pacCaptacion, setPacCaptacion] = useState('');
  const [pacReferidoPor, setPacReferidoPor] = useState('');
  const [pacTelFamiliar, setPacTelFamiliar] = useState(false);
  const [pacParentescoFamiliar, setPacParentescoFamiliar] = useState('Madre');
  const [tutorRapidoNombre, setTutorRapidoNombre] = useState('');
  const [tutorRapidoParentesco, setTutorRapidoParentesco] = useState('Madre');
  const [tutorRapidoTel, setTutorRapidoTel] = useState('');
  const [erroresRapido, setErroresRapido] = useState({});
  const [guardandoRapido, setGuardandoRapido] = useState(false);

  const hoy = hoyISO();

  useEffect(() => {
    let activo = true;
    localDb.meta.get('meta_mensual_ventas')
      .then((row) => {
        if (!activo) return;
        const v = safeNum(row?.value);
        if (v > 0) {
          setMetaMensual(v);
          setMetaInput(String(v));
        }
      })
      .catch(() => {});

    localDb.meta.get('agenda_citas_cache')
      .then((row) => {
        if (!activo) return;
        const lista = Array.isArray(row?.value) ? row.value : [];
        setCitasHoy(lista.filter((c) => safeString(c?.fecha) === hoy && c?.estado !== 'Cancelada'));
      })
      .catch(() => {});

    if (navigator.onLine) {
      supabase
        .from('citas_agenda')
        .select('*')
        .eq('fecha', hoy)
        .order('hora', { ascending: true })
        .then(({ data, error }) => {
          if (!activo || error || !Array.isArray(data)) return;
          setCitasHoy(data.filter((c) => c?.estado !== 'Cancelada'));
        })
        .catch(() => {});
    }

    return () => {
      activo = false;
      if (timerBusqVentaRef.current) clearTimeout(timerBusqVentaRef.current);
    };
  }, [hoy]);

  const manejarCambioBusquedaVenta = (valor) => {
    setBuscarPacVenta(valor);
    if (timerBusqVentaRef.current) clearTimeout(timerBusqVentaRef.current);
    const q = safeString(valor).trim();
    if (q.length < 2 || !navigator.onLine) {
      setPacientesNubeVenta([]);
      return;
    }
    timerBusqVentaRef.current = setTimeout(async () => {
      try {
        const res = await buscarPacientesEnSupabase(q);
        if (Array.isArray(res)) {
          setPacientesNubeVenta(res.filter((r) => safeString(r?.nombre) !== 'CONSUMIDOR FINAL'));
        }
      } catch {
        /* silencioso */
      }
    }, 300);
  };

  useEffect(() => {
    if (!modalTipoVenta) return undefined;
    let activo = true;
    localDb.patients
      .toArray()
      .then((rows) => {
        if (activo && Array.isArray(rows)) setPacientesLocalesCache(rows);
      })
      .catch(() => {});
    return () => {
      activo = false;
    };
  }, [modalTipoVenta]);

  const candidatosPacienteVenta = useMemo(() => {
    if (!modalTipoVenta) return [];
    const q = safeString(buscarPacVenta).trim().toLowerCase();
    const mapa = new Map();

    const agregarRegistro = (reg, esExamen = false) => {
      if (!reg) return;
      const ced = safeString(reg.cedula).trim();
      const nom = safeString(reg.nombre).trim();
      const tel = safeString(reg.telefono).trim();
      const correo = safeString(reg.correo).trim();
      if (!nom && !ced) return;
      if (nom.toUpperCase() === 'CONSUMIDOR FINAL') return;

      if (q) {
        const coincide =
          nom.toLowerCase().includes(q) ||
          ced.toLowerCase().includes(q) ||
          tel.toLowerCase().includes(q) ||
          safeString(reg.folio || reg.id).toLowerCase().includes(q);
        if (!coincide) return;
      }

      const clave = (ced || nom).toLowerCase();
      if (!mapa.has(clave)) {
        mapa.set(clave, {
          clave,
          patient_id: reg.patient_id || reg.paciente_id || reg.id || '',
          nombre: nom || 'Paciente',
          cedula: ced || 'S/C',
          telefono: tel,
          correo,
          examenes: esExamen ? [reg] : [],
        });
      } else {
        const actual = mapa.get(clave);
        if (!actual.telefono && tel) actual.telefono = tel;
        if (!actual.correo && correo) actual.correo = correo;
        if (esExamen) {
          const yaExiste = actual.examenes.some((ex) => ex.id && ex.id === reg.id);
          if (!yaExiste) actual.examenes.push(reg);
        }
      }
    };

    for (const reg of historial || []) agregarRegistro(reg, true);
    for (const reg of pacientesNubeVenta || []) agregarRegistro(reg, true);
    for (const pac of pacientesLocalesCache || []) agregarRegistro(pac, false);

    const lista = Array.from(mapa.values());
    if (tipoVentaModo === 'ligada_examen') {
      return lista.filter((p) => p.examenes.length > 0).slice(0, 8);
    }
    return lista.slice(0, 8);
  }, [modalTipoVenta, historial, pacientesLocalesCache, pacientesNubeVenta, buscarPacVenta, tipoVentaModo]);

  const abrirSelectorVenta = () => {
    setTipoVentaModo('sin_examen');
    setBuscarPacVenta('');
    setPacientesNubeVenta([]);
    setPacienteVentaSeleccionado(null);
    setExamenVentaSeleccionado(null);
    setModalTipoVenta(true);
  };

  const seleccionarPacienteParaVenta = (pac) => {
    setPacienteVentaSeleccionado(pac);
    const examenesOrdenados = [...(pac.examenes || [])].sort((a, b) =>
      safeString(b?.fecha).localeCompare(safeString(a?.fecha))
    );
    setExamenVentaSeleccionado(examenesOrdenados[0] || null);
  };

  const continuarAlPuntoDeVenta = () => {
    if (tipoVentaModo === 'ligada_examen') {
      if (!pacienteVentaSeleccionado || !examenVentaSeleccionado) {
        return mostrarAviso('Selecciona un paciente y un examen finalizado para continuar.', 'warning');
      }
      setModalTipoVenta(false);
      const datosVentaLigada = {
        ...examenVentaSeleccionado,
        patient_id: pacienteVentaSeleccionado.patient_id || examenVentaSeleccionado.patient_id || '',
        paciente_id: pacienteVentaSeleccionado.patient_id || examenVentaSeleccionado.paciente_id || '',
        nombre: pacienteVentaSeleccionado.nombre,
        cedula: pacienteVentaSeleccionado.cedula === 'S/C' ? '' : pacienteVentaSeleccionado.cedula,
        telefono: pacienteVentaSeleccionado.telefono || examenVentaSeleccionado.telefono || '',
        correo: pacienteVentaSeleccionado.correo || examenVentaSeleccionado.correo || '',
        _venta_ligada_examen: true,
        _folio_examen: examenVentaSeleccionado.folio || examenVentaSeleccionado.id || '',
      };
      if (typeof onVentaDirecta === 'function') {
        onVentaDirecta(datosVentaLigada);
      } else {
        navegar('pedidos_form');
      }
      return;
    }

    setModalTipoVenta(false);
    const datosVentaSinExamen = pacienteVentaSeleccionado
      ? {
          patient_id: pacienteVentaSeleccionado.patient_id || '',
          paciente_id: pacienteVentaSeleccionado.patient_id || '',
          nombre: pacienteVentaSeleccionado.nombre,
          cedula: pacienteVentaSeleccionado.cedula === 'S/C' ? '' : pacienteVentaSeleccionado.cedula,
          telefono: pacienteVentaSeleccionado.telefono || '',
          correo: pacienteVentaSeleccionado.correo || '',
          _sin_examen: true,
        }
      : { _sin_examen: true };

    if (typeof onVentaDirecta === 'function') {
      onVentaDirecta(datosVentaSinExamen);
    } else {
      navegar('pedidos_form');
    }
  };

  const guardarMetaMensual = async (e) => {
    e.preventDefault();
    const val = Math.max(100, safeNum(metaInput));
    setMetaMensual(val);
    setEditandoMeta(false);
    await localDb.meta.put({ key: 'meta_mensual_ventas', value: val, updatedAt: nowIso() });
  };

  const aplicarEdadAproxRapida = () => {
    const anios = parseInt(pacEdadAprox, 10);
    if (Number.isNaN(anios) || anios < 0 || anios > 120) return;
    const ahora = new Date();
    const anio = ahora.getFullYear() - anios;
    const mes = String(ahora.getMonth() + 1).padStart(2, '0');
    const dia = String(Math.min(ahora.getDate(), 28)).padStart(2, '0');
    setPacRapidoNac(`${anio}-${mes}-${dia}`);
    setPacTipo(anios < 18 ? 'menor' : 'adulto');
    setErroresRapido((prev) => ({ ...prev, tutorNombre: false, tutorTel: false }));
  };

  const limpiarModalRapido = () => {
    setPacTipo('adulto');
    setPacRapidoNombre('');
    setPacRapidoCedula('');
    setPacRapidoTel('');
    setPacRapidoCorreo('');
    setPacRapidoNac('');
    setPacEdadAprox('');
    setPacSexo('');
    setPacCaptacion('');
    setPacReferidoPor('');
    setPacTelFamiliar(false);
    setTutorRapidoNombre('');
    setTutorRapidoParentesco('Madre');
    setTutorRapidoTel('');
    setErroresRapido({});
  };

  const procesarPacienteRapido = async (destino) => {
    const nombre = safeString(pacRapidoNombre).trim();
    const tutorNom = safeString(tutorRapidoNombre).trim();
    const tutorTelefono = safeString(tutorRapidoTel).trim();
    const nuevosErrores = {};

    if (!nombre) nuevosErrores.nombre = true;
    if (pacTipo === 'menor') {
      if (!tutorNom) nuevosErrores.tutorNombre = true;
      if (!tutorTelefono) nuevosErrores.tutorTel = true;
    }

    if (Object.keys(nuevosErrores).length > 0) {
      setErroresRapido(nuevosErrores);
      if (!nombre) {
        return mostrarAviso('Completa este campo: Nombre completo del paciente.', 'warning');
      }
      return mostrarAviso('Completa este campo: Nombre y teléfono del tutor responsable.', 'warning');
    }

    setErroresRapido({});
    setGuardandoRapido(true);
    try {
      const id = createUuid();
      const cedulaFinal = safeString(pacRapidoCedula).trim() || `PAC-${id.slice(0, 6).toUpperCase()}`;
      const telefonoFinal = safeString(pacRapidoTel).trim() || tutorTelefono;
      const referidoLimpio = pacCaptacion === 'Recomendación' ? safeString(pacReferidoPor).trim() : '';
      const notaRegistro = [
        'Registro rápido desde Inicio',
        pacSexo ? `Sexo: ${pacSexo}` : '',
        pacCaptacion ? `Captación: ${pacCaptacion}` : '',
        referidoLimpio ? `Recomendado por: ${referidoLimpio}` : '',
        pacTelFamiliar ? `Tel. familiar (${pacParentescoFamiliar})` : '',
        destino === 'pendiente_examen' ? 'PENDIENTE DE EXAMEN' : '',
      ]
        .filter(Boolean)
        .join(' • ');

      const datosPaciente = {
        id,
        fecha: hoy,
        cedula: cedulaFinal,
        nombre,
        telefono: telefonoFinal,
        correo: safeString(pacRapidoCorreo).trim(),
        fecha_nacimiento: pacRapidoNac || '',
        es_menor: pacTipo === 'menor',
        tutor_nombre: pacTipo === 'menor' ? tutorNom : '',
        tutor_parentesco: pacTipo === 'menor' ? tutorRapidoParentesco : '',
        tutor_telefono: pacTipo === 'menor' ? tutorTelefono : '',
        medio_captacion: pacCaptacion || '',
        referido_por: referidoLimpio,
        notas_clinicas: notaRegistro,
        alias: referidoLimpio ? `Ref: ${referidoLimpio}` : pacCaptacion || '',
      };

      if (pacTipo === 'menor') {
        await guardarTutorYAntecedentesPaciente({
          pacienteId: cedulaFinal,
          esMenor: true,
          tutorNombre: tutorNom,
          tutorParentesco: tutorRapidoParentesco,
          tutorTelefono,
          tutorCorreo: safeString(pacRapidoCorreo).trim(),
          datosPediatricos: {},
          antecedentesEstructurados: {},
        }).catch(() => {});
      }

      if (typeof onRegistrarPacienteRapido === 'function') {
        await onRegistrarPacienteRapido(datosPaciente, destino);
      } else {
        await localDb.patients.put({
          id: datosPaciente.id,
          cedula: datosPaciente.cedula,
          nombre: datosPaciente.nombre,
          telefono: datosPaciente.telefono,
          correo: datosPaciente.correo,
          fecha_nacimiento: datosPaciente.fecha_nacimiento,
          updatedAt: nowIso(),
        });
      }

      limpiarModalRapido();
      setModalPacienteRapido(false);

      if (destino === 'ir_examen') {
        if (typeof onNuevaConsulta === 'function') {
          onNuevaConsulta(datosPaciente);
        } else {
          navegar('nueva_medicion');
        }
      } else if (destino === 'pendiente_examen') {
        mostrarAviso(`"${nombre}" guardado y dejado pendiente de examen.`, 'success');
      } else {
        mostrarAviso(`Paciente "${nombre}" registrado correctamente.`, 'success');
      }
    } catch (err) {
      mostrarAviso('No se pudo registrar el paciente: ' + (err?.message || 'Error'), 'error');
    } finally {
      setGuardandoRapido(false);
    }
  };

  const resumenOperativo = useMemo(() => {
    const consultas = Array.isArray(historial) ? historial : [];
    const ventas = Array.isArray(pedidos) ? pedidos : [];

    const consultasHoy = consultas.filter((c) => safeString(c?.fecha).slice(0, 10) === hoy).length;

    const ventasActivas = ventas.filter((v) => safeString(v?.estado).trim().toLowerCase() !== 'anulado');
    const ventasHoy = ventasActivas.filter((v) => safeString(v?.fecha_venta || v?.fecha).slice(0, 10) === hoy);
    const totalVentasHoy = ventasHoy.reduce(
      (acc, v) => acc + calcularTotal(v?.venta ?? v?.total ?? 0, v?.descuento || 0),
      0
    );
    const cobradoHoy = ventasHoy.reduce(
      (acc, v) => acc + Math.min(calcularTotal(v?.venta ?? v?.total ?? 0, v?.descuento || 0), Math.max(0, safeNum(v?.abono))),
      0
    );

    const enLaboratorio = ventasActivas.filter((v) => safeString(v?.estado).trim().toLowerCase() === 'en laboratorio').length;
    const listosEntrega = ventasActivas.filter((v) => {
      const est = safeString(v?.estado).trim().toLowerCase();
      return est.includes('listo') || est.includes('terminado');
    }).length;
    const porCobrar = ventasActivas.filter((v) => calcularSaldo(safeNum(v?.venta), v?.descuento, safeNum(v?.abono)) > 0.01).length;

    const recientes = [...ventasActivas]
      .sort((a, b) => safeString(b?.fecha_venta || b?.fecha).localeCompare(safeString(a?.fecha_venta || a?.fecha)))
      .slice(0, 5);

    return {
      consultasHoy,
      cantidadVentasHoy: ventasHoy.length,
      totalVentasHoy,
      cobradoHoy,
      enLaboratorio,
      listosEntrega,
      porCobrar,
      recientes,
    };
  }, [historial, pedidos, hoy]);

  const { topArmazones, topLentes, topTratamientos, alertasStock } = useMemo(() => {
    const armazonesVendidos = {};
    const lentesVendidos = {};
    const tratamientos = {
      'AR Verde': 0,
      'AR Azul': 0,
      'Filtro Azul': 0,
      'Fotocromático': 0,
      'Transition': 0,
      'Tinturado': 0,
    };

    const fuenteVentas = Array.isArray(pedidos) ? pedidos : (historial || []);
    const pedidosVistos = new Set();

    for (const item of fuenteVentas) {
      if (!item) continue;

      const estadoVenta = safeString(item.estado).trim().toLowerCase();
      if (estadoVenta === 'anulado') continue;

      const tieneVentaActiva =
        (estadoVenta !== '' && estadoVenta !== 'ninguno') ||
        safeNum(item.venta) > 0 ||
        Boolean(safeString(item.pedido_id).trim());
      if (!tieneVentaActiva) continue;

      const claveVenta = safeString(item.pedido_id).trim() || safeString(item.id).trim();
      if (claveVenta) {
        if (pedidosVistos.has(claveVenta)) continue;
        pedidosVistos.add(claveVenta);
      }

      const codArmazon = safeString(item.codigo_armazon).toUpperCase().trim();
      if (codArmazon && codArmazon !== '2905') {
        armazonesVendidos[codArmazon] = (armazonesVendidos[codArmazon] || 0) + 1;
      }

      const tipoLente = safeString(item.tipo_lente).trim();
      if (tipoLente) {
        lentesVendidos[tipoLente] = (lentesVendidos[tipoLente] || 0) + 1;
      }

      if (item.tratam_ar === 'SI') tratamientos['AR Verde'] += 1;
      if (item.tratam_ar_azul === 'SI') tratamientos['AR Azul'] += 1;
      if (item.tratam_azul === 'SI') tratamientos['Filtro Azul'] += 1;
      if (item.tratam_foto === 'SI') tratamientos['Fotocromático'] += 1;
      if (item.tratam_trans === 'SI') tratamientos['Transition'] += 1;
      if (item.tratam_tinturado === 'SI') tratamientos['Tinturado'] += 1;
    }

    return {
      topArmazones: Object.entries(armazonesVendidos).sort((a, b) => b[1] - a[1]).slice(0, 5),
      topLentes: Object.entries(lentesVendidos).sort((a, b) => b[1] - a[1]),
      topTratamientos: Object.entries(tratamientos).filter((t) => t[1] > 0).sort((a, b) => b[1] - a[1]),
      alertasStock: (inventario || []).filter(
        (i) => i && !i.archived_at && (i.categoria || i.tipo_producto) === 'Accesorio' && safeNum(i.stock) <= 2
      ),
    };
  }, [historial, pedidos, inventario]);

  const analiticaPeriodos = useMemo(
    () => calcularAnaliticaPeriodos({ pedidos, historial, mesActual: prefijoDelMesActual() }),
    [pedidos, historial]
  );

  const conversionYRotacion = useMemo(
    () => calcularConversionYRotacion({ pedidos, historial, inventario, mesActual: prefijoDelMesActual(), hoy }),
    [pedidos, historial, inventario, hoy]
  );

  const metricasVisibles = useMemo(() => {
    const base = { ...analiticaPeriodos, ...(stats || {}) };
    if (periodo === 'mes') {
      return {
        titulo: `Mes Actual (${nombreDelMes()})`,
        ingresos: base.ingresosMes ?? base.ventasMes ?? 0,
        cobrado: base.cobradoMes ?? 0,
        porCobrar: base.porCobrarMes ?? 0,
        consultas: base.consultasMes ?? 0,
        vendidos: base.lentesVendidosMes ?? 0,
      };
    }
    if (periodo === 'anio') {
      return {
        titulo: `Año Actual (${new Date().getFullYear()})`,
        ingresos: base.ingresosAnio ?? 0,
        cobrado: base.cobradoAnio ?? 0,
        porCobrar: base.porCobrarAnio ?? 0,
        consultas: base.consultasAnio ?? 0,
        vendidos: base.lentesVendidosAnio ?? 0,
      };
    }
    return {
      titulo: 'Histórico Total',
      ingresos: base.ingresosTotales ?? base.ventasTotal ?? 0,
      cobrado: base.totalCobrado ?? 0,
      porCobrar: base.porCobrar ?? base.abonosPendientes ?? 0,
      consultas: base.totalConsultas ?? base.total ?? 0,
      vendidos: base.lentesVendidos ?? 0,
    };
  }, [analiticaPeriodos, stats, periodo]);

  const navegar = (vista) => {
    if (typeof onIrA === 'function') onIrA(vista);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 sm:p-6 space-y-5 sm:space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <span className="text-xs font-extrabold uppercase tracking-widest text-teal-700">
              OPERACIÓN • VER+ ÓPTICA
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-0.5">
              Hola, Xavier
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
              {fechaLargaEspanol()}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navegar('seguimiento_pacientes')}
              className="px-3.5 py-2 rounded-xl border border-teal-200 bg-teal-50/70 hover:bg-teal-100 text-teal-900 text-xs font-bold"
            >
              Recall WhatsApp
            </button>
            <button
              type="button"
              onClick={() => navegar('seguimiento_entregas')}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold"
            >
              Entregas ({resumenOperativo.listosEntrega} listas)
            </button>
            <button
              type="button"
              onClick={() => navegar('caja')}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold"
            >
              Caja diaria
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => navegar('pedidos_lista')}
            className="text-left bg-slate-50 hover:bg-white hover:border-slate-300 border border-slate-200 rounded-2xl p-3.5 sm:p-4 min-h-28 transition-all duration-150 focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            <p className="text-[13px] font-bold text-slate-600 uppercase tracking-wide">Ventas de hoy</p>
            <p className="text-2xl sm:text-3xl font-black tabular-nums text-slate-900 mt-1">
              {resumenOperativo.cantidadVentasHoy}
            </p>
            <p className="text-xs font-bold text-teal-700 mt-1 tabular-nums">
              ${resumenOperativo.totalVentasHoy.toFixed(2)} vendido · ${resumenOperativo.cobradoHoy.toFixed(2)} cobrado
            </p>
          </button>

          <button
            type="button"
            onClick={() => navegar('agenda')}
            className="text-left bg-slate-50 hover:bg-white hover:border-slate-300 border border-slate-200 rounded-2xl p-3.5 sm:p-4 min-h-28 transition-all duration-150 focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            <p className="text-[13px] font-bold text-slate-600 uppercase tracking-wide">Citas de hoy</p>
            <p className="text-2xl sm:text-3xl font-black tabular-nums text-slate-900 mt-1">
              {citasHoy.length}
            </p>
            <p className="text-xs font-semibold text-slate-500 mt-1">en la agenda</p>
          </button>

          <button
            type="button"
            onClick={() => navegar('ordenes_lab')}
            className="text-left bg-amber-50/70 hover:bg-amber-50 border border-amber-200 rounded-2xl p-3.5 sm:p-4 min-h-28 transition-all duration-150 focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <p className="text-[13px] font-bold text-amber-800 uppercase tracking-wide">En laboratorio</p>
            <p className="text-2xl sm:text-3xl font-black tabular-nums text-amber-900 mt-1">
              {resumenOperativo.enLaboratorio}
            </p>
            <p className="text-xs font-semibold text-amber-700 mt-1">
              {resumenOperativo.listosEntrega} listo(s) para entrega
            </p>
          </button>

          <button
            type="button"
            onClick={() => navegar('pedidos_lista')}
            className="text-left bg-rose-50/70 hover:bg-rose-50 border border-rose-200 rounded-2xl p-3.5 sm:p-4 min-h-28 transition-all duration-150 focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <p className="text-[13px] font-bold text-rose-800 uppercase tracking-wide">Por cobrar</p>
            <p className="text-2xl sm:text-3xl font-black tabular-nums text-rose-900 mt-1">
              {resumenOperativo.porCobrar}
            </p>
            <p className="text-xs font-semibold text-rose-700 mt-1">pedidos con saldo</p>
          </button>
        </div>

        <div>
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-3">
            ¿Qué quieres hacer hoy?
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={abrirSelectorVenta}
              className="flex flex-col justify-between gap-2 p-3.5 min-h-20 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs sm:text-sm shadow-xs transition-all duration-150 text-left focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-500"
            >
              <IconoPedidos className="w-4 h-4 text-teal-200" />
              <span>Venta rápida</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setErroresRapido({});
                setModalPacienteRapido(true);
              }}
              className="flex flex-col justify-between gap-2 p-3.5 min-h-20 rounded-2xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-bold text-xs sm:text-sm shadow-2xs transition-all duration-150 text-left focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-500"
            >
              <IconoHistorial className="w-4 h-4 text-indigo-600" />
              <span>Paciente rápido</span>
            </button>

            <button
              type="button"
              onClick={() => navegar('pago_servicios')}
              className="flex flex-col justify-between gap-2 p-3.5 min-h-20 rounded-2xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-bold text-xs sm:text-sm shadow-2xs transition-all duration-150 text-left focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-500"
            >
              <IconoPedidos className="w-4 h-4 text-emerald-600" />
              <span>Registrar pago</span>
            </button>

            <button
              type="button"
              onClick={() => navegar('agenda')}
              className="flex flex-col justify-between gap-2 p-3.5 min-h-20 rounded-2xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-bold text-xs sm:text-sm shadow-2xs transition-all duration-150 text-left focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-500"
            >
              <IconoAgenda className="w-4 h-4 text-sky-600" />
              <span>Nueva cita</span>
            </button>

            <button
              type="button"
              onClick={() => navegar('ordenes_lab')}
              className="flex flex-col justify-between gap-2 p-3.5 min-h-20 rounded-2xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-bold text-xs sm:text-sm shadow-2xs transition-all duration-150 text-left focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-500"
            >
              <IconoClinica className="w-4 h-4 text-amber-600" />
              <span>Orden laboratorio</span>
            </button>

            <button
              type="button"
              onClick={() => (onNuevaConsulta ? onNuevaConsulta() : navegar('nueva_medicion'))}
              className="flex flex-col justify-between gap-2 p-3.5 min-h-20 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs sm:text-sm shadow-sm transition-all duration-150 text-left focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-500"
            >
              <IconoClinica className="w-4 h-4 text-white" />
              <span>Nuevo examen</span>
            </button>
          </div>
        </div>
      </div>

      {/* Modal previo: ¿Cómo registrarás esta venta? */}
      {modalTipoVenta && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4 overflow-y-auto"
          onClick={(e) => e.target === e.currentTarget && setModalTipoVenta(false)}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl p-6 space-y-4 my-auto">
            <div className="flex justify-between items-start gap-2">
              <div className="flex items-center gap-2">
                <div>
                  <h3 className="font-black text-slate-900 text-lg">¿Cómo registrarás esta venta?</h3>
                  <p className="text-xs text-slate-500">
                    Elige si es una venta sin examen o vinculada a un examen finalizado del paciente.
                  </p>
                </div>
                <AyudaInfo
                  titulo="Tipo de Venta"
                  texto="Venta sin examen sirve para accesorios, gotas, líquidos o ventas a Público en general. Venta ligada a examen vincula una receta clínica para enviarla al laboratorio óptico."
                  posicion="derecha"
                />
              </div>
              <button
                type="button"
                onClick={() => setModalTipoVenta(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setTipoVentaModo('sin_examen');
                  setExamenVentaSeleccionado(null);
                }}
                className={`text-left p-4 rounded-xl border-2 transition ${
                  tipoVentaModo === 'sin_examen'
                    ? 'border-slate-900 bg-slate-50'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <p className="font-black text-slate-900 text-sm">Venta sin examen</p>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Puedes elegir un paciente o dejarlo como <strong>Público en general</strong>. Nunca irá a Órdenes de laboratorio.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setTipoVentaModo('ligada_examen');
                  if (pacienteVentaSeleccionado) {
                    seleccionarPacienteParaVenta(pacienteVentaSeleccionado);
                  }
                }}
                className={`text-left p-4 rounded-xl border-2 transition ${
                  tipoVentaModo === 'ligada_examen'
                    ? 'border-teal-700 bg-teal-50/50'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <p className="font-black text-slate-900 text-sm">Venta ligada a examen</p>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Requiere elegir al paciente y uno de sus exámenes finalizados. Quedará disponible para laboratorio.
                </p>
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="buscar-pac-venta" className="block text-xs font-bold text-slate-700">
                  {tipoVentaModo === 'ligada_examen' ? 'Buscar paciente (obligatorio)' : 'Buscar paciente (opcional)'}
                </label>
                {pacienteVentaSeleccionado && (
                  <button
                    type="button"
                    onClick={() => {
                      setPacienteVentaSeleccionado(null);
                      setExamenVentaSeleccionado(null);
                      setBuscarPacVenta('');
                    }}
                    className="text-[11px] font-bold text-rose-700 hover:underline"
                  >
                    ✕ Quitar paciente ({pacienteVentaSeleccionado.nombre})
                  </button>
                )}
              </div>

              <input
                id="buscar-pac-venta"
                type="text"
                value={buscarPacVenta}
                onChange={(e) => manejarCambioBusquedaVenta(e.target.value)}
                placeholder="Escribe nombre, cédula o teléfono..."
                className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900 outline-none focus:bg-white focus:ring-2 focus:ring-teal-500"
              />

              {/* Listado de pacientes desplegado en ambos modos */}
              {(buscarPacVenta.trim().length > 0 || tipoVentaModo === 'ligada_examen') && (
                <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl bg-white shadow-inner">
                  {candidatosPacienteVenta.length > 0 ? (
                    candidatosPacienteVenta.map((pac) => {
                      const seleccionado = pacienteVentaSeleccionado?.clave === pac.clave;
                      return (
                        <button
                          key={pac.clave}
                          type="button"
                          onClick={() => seleccionarPacienteParaVenta(pac)}
                          className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 text-xs transition ${
                            seleccionado ? 'bg-teal-50' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div>
                            <p className="font-black text-slate-900 text-sm">{pac.nombre}</p>
                            <p className="text-slate-500">
                              {pac.cedula}
                              {pac.telefono ? ` • 📞 ${pac.telefono}` : ''}
                              {pac.examenes.length > 0 ? ` • ${pac.examenes.length} examen(es)` : ''}
                            </p>
                          </div>
                          <span
                            className={`px-2.5 py-1 rounded-full font-bold shrink-0 ${
                              seleccionado ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {seleccionado ? 'Seleccionado' : 'Elegir'}
                          </span>
                        </button>
                      );
                    })
                  ) : (
                    <p className="p-4 text-center text-xs text-slate-500">
                      {tipoVentaModo === 'ligada_examen'
                        ? 'No se encontraron pacientes con exámenes registrados.'
                        : 'No se encontraron pacientes con ese nombre, cédula o teléfono.'}
                    </p>
                  )}
                </div>
              )}

              {tipoVentaModo === 'ligada_examen' && pacienteVentaSeleccionado && (
                <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-teal-950">Examen finalizado más reciente</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-[11px] font-bold">
                      Disponible para laboratorio
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(pacienteVentaSeleccionado.examenes || []).map((ex, idx) => {
                      const activo = examenVentaSeleccionado === ex;
                      return (
                        <button
                          key={ex.id || idx}
                          type="button"
                          onClick={() => setExamenVentaSeleccionado(ex)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                            activo
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          {safeString(ex.fecha).slice(0, 10) || 'Examen'} • OD {safeString(ex.esfera_od) || '0'}/{safeString(ex.cilindro_od) || '0'}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {tipoVentaModo === 'sin_examen' && pacienteVentaSeleccionado && (
                <div className="rounded-xl bg-teal-50 border border-teal-200 px-3.5 py-2.5 text-xs text-teal-950 font-semibold">
                  Cliente seleccionado: <strong>{pacienteVentaSeleccionado.nombre}</strong> ({pacienteVentaSeleccionado.cedula}). Se cargarán sus datos de facturación en el punto de venta.
                </div>
              )}

              {tipoVentaModo === 'sin_examen' && !pacienteVentaSeleccionado && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900 font-medium">
                  Si continúas sin elegir paciente, se registrará como <strong>Público en general</strong>. No aparecerá en Órdenes de laboratorio.
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setModalTipoVenta(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={continuarAlPuntoDeVenta}
                disabled={tipoVentaModo === 'ligada_examen' && !examenVentaSeleccionado}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-40"
              >
                Continuar al punto de venta
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h3 className="font-black text-slate-900 text-base">Ventas recientes</h3>
              <p className="text-xs text-slate-500">Últimas operaciones registradas</p>
            </div>
            <button
              type="button"
              onClick={() => navegar('pedidos_lista')}
              className="text-xs font-bold text-teal-700 hover:text-teal-900"
            >
              Ver ventas →
            </button>
          </div>
          {resumenOperativo.recientes.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {resumenOperativo.recientes.map((v, i) => {
                const saldo = calcularSaldo(safeNum(v?.venta), v?.descuento, safeNum(v?.abono));
                return (
                  <div key={v.pedido_id || v.id || i} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 text-sm truncate">{safeString(v.nombre) || 'Cliente'}</p>
                      <p className="text-xs text-slate-500">
                        {safeString(v.fecha_venta || v.fecha).slice(0, 10)} • {safeString(v.estado) || 'En laboratorio'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <p className="font-black text-slate-900 text-sm tabular-nums">${safeNum(v.venta).toFixed(2)}</p>
                        <p className={`text-[11px] font-bold ${saldo > 0.01 ? 'text-rose-600' : 'text-emerald-700'}`}>
                          {saldo > 0.01 ? `Saldo: $${saldo.toFixed(2)}` : 'Finalizado'}
                        </p>
                      </div>
                      {onAbrirPedido && (
                        <button
                          type="button"
                          onClick={() => onAbrirPedido(v)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
                        >
                          Abrir
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-slate-500 py-8 text-center">No hay ventas recientes registradas.</p>
          )}
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h3 className="font-black text-slate-900 text-base">Citas de hoy</h3>
              <p className="text-xs text-slate-500">Agenda actual del día ({hoy})</p>
            </div>
            <button
              type="button"
              onClick={() => navegar('agenda')}
              className="text-xs font-bold text-teal-700 hover:text-teal-900"
            >
              Ver agenda →
            </button>
          </div>

          {citasHoy.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {citasHoy.slice(0, 5).map((c) => (
                <div key={c.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="px-2 py-1 rounded-lg bg-slate-900 text-white text-xs font-black tabular-nums shrink-0">
                      {c.hora}
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 text-sm truncate">{c.paciente_nombre}</p>
                      <p className="text-xs text-slate-500 truncate">{c.motivo}</p>
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-teal-50 text-teal-800 border border-teal-200 shrink-0">
                    {c.estado || 'Pendiente'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center space-y-2">
              <p className="text-sm text-slate-500 font-medium">No hay citas para hoy.</p>
              <button
                type="button"
                onClick={() => navegar('agenda')}
                className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
              >
                + Agendar cita
              </button>
            </div>
          )}
        </div>
      </div>

      {alertasStock.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6">
          <h3 className="font-black text-slate-900 text-base mb-3">Alertas de Stock Bajo</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {alertasStock.map((item) => (
              <div key={item.id} className="bg-red-50 border border-red-200 px-3 py-2.5 rounded-xl text-xs">
                <span className="font-black text-slate-900 block uppercase">{safeString(item.nombre_accesorio) || 'Accesorio sin nombre'}</span>
                <span className="text-slate-600 font-medium">{safeString(item.caracteristica)}</span>
                <span className="text-red-700 font-black block mt-1">Quedan: {item.stock}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {(() => {
        const ingresosMes = safeNum(stats?.ingresosMes ?? stats?.ventasMes ?? analiticaPeriodos.ingresosMes);
        const porcentaje = Math.min(100, Math.round((ingresosMes / Math.max(1, metaMensual)) * 100));
        const ahora = new Date();
        const diaActual = ahora.getDate();
        const diasMes = new Date(ahora.getFullYear(), ahora.getMonth() + 1, 0).getDate();
        const esperadoHoy = (metaMensual / diasMes) * diaActual;
        const proyeccion = diaActual > 0 ? (ingresosMes / diaActual) * diasMes : ingresosMes;
        const faltante = Math.max(0, metaMensual - ingresosMes);
        return (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-3">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
              <div>
                <h3 className="font-black text-slate-900 text-base">🎯 Meta de Ventas — {nombreDelMes()}</h3>
                <p className="text-xs text-slate-500 font-medium">
                  Día {diaActual} de {diasMes} • Esperado al día de hoy: <strong>${esperadoHoy.toFixed(0)}</strong> • Proyección de cierre: <strong>${proyeccion.toFixed(0)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditandoMeta((v) => !v)}
                className="text-xs font-bold text-teal-700 hover:text-teal-900"
              >
                {editandoMeta ? 'Cancelar' : '✏️ Ajustar meta'}
              </button>
            </div>

            {editandoMeta && (
              <form onSubmit={guardarMetaMensual} className="flex flex-wrap gap-2 items-center bg-slate-50 p-3 rounded-xl border border-slate-200">
                <label htmlFor="meta-input" className="text-xs font-bold text-slate-700">Meta del mes ($):</label>
                <input
                  id="meta-input"
                  type="number"
                  min="100"
                  step="50"
                  value={metaInput}
                  onChange={(e) => setMetaInput(e.target.value)}
                  className="p-1.5 border border-slate-300 rounded-lg text-sm font-bold text-slate-900 w-32 bg-white"
                />
                <button type="submit" className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold">
                  Guardar
                </button>
              </form>
            )}

            <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
              <div
                className={`h-full transition-all ${porcentaje >= 100 ? 'bg-emerald-600' : ingresosMes >= esperadoHoy ? 'bg-teal-600' : 'bg-amber-500'}`}
                style={{ width: `${porcentaje}%` }}
              />
            </div>

            <div className="flex flex-wrap justify-between text-xs font-bold text-slate-700">
              <span>Llevas: <strong className="text-slate-900">${ingresosMes.toFixed(2)}</strong> ({porcentaje}%)</span>
              <span>{faltante > 0 ? `Faltan $${faltante.toFixed(2)} para la meta de $${metaMensual.toFixed(0)}` : `🎉 ¡Meta de $${metaMensual.toFixed(0)} alcanzada!`}</span>
            </div>
          </div>
        );
      })()}

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-5">
          <div>
            <h3 className="font-black text-slate-900 text-base sm:text-lg">Analítica Financiera y Comercial</h3>
            <p className="text-xs text-slate-500 font-medium">{metricasVisibles.titulo}</p>
          </div>
          <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200 self-start sm:self-auto">
            <button type="button" onClick={() => setPeriodo('mes')} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${periodo === 'mes' ? 'bg-teal-700 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>Este Mes ({nombreCortoDelMes()})</button>
            <button type="button" onClick={() => setPeriodo('anio')} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${periodo === 'anio' ? 'bg-teal-700 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>Este Año</button>
            <button type="button" onClick={() => setPeriodo('total')} className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${periodo === 'total' ? 'bg-teal-700 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>Histórico</button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
            <p className="text-xs font-bold text-slate-500 uppercase">Ventas Totales</p>
            <p className="text-2xl font-black tabular-nums text-teal-700 mt-1">${safeNum(metricasVisibles.ingresos).toFixed(2)}</p>
          </div>
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
            <p className="text-xs font-bold text-slate-500 uppercase">Dinero Cobrado</p>
            <p className="text-2xl font-black tabular-nums text-emerald-700 mt-1">${safeNum(metricasVisibles.cobrado).toFixed(2)}</p>
          </div>
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
            <p className="text-xs font-bold text-slate-500 uppercase">Por Cobrar</p>
            <p className="text-2xl font-black tabular-nums text-rose-600 mt-1">${safeNum(metricasVisibles.porCobrar).toFixed(2)}</p>
          </div>
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
            <p className="text-xs font-bold text-slate-500 uppercase">Consultas / Ventas</p>
            <p className="text-2xl font-black tabular-nums text-slate-900 mt-1">{metricasVisibles.consultas} <span className="text-sm font-bold text-slate-500">/ {metricasVisibles.vendidos} ped.</span></p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
            <h4 className="font-bold text-slate-900 mb-3 text-sm">👓 Top 5 Armazones</h4>
            {topArmazones.length > 0 ? (
              <ul className="space-y-2">
                {topArmazones.map((item, index) => (
                  <li key={index} className="flex justify-between items-center bg-white p-2 rounded-lg border border-slate-200 text-xs">
                    <span className="font-bold text-slate-800">{index + 1}. {item[0]}</span>
                    <span className="text-purple-800 font-black">{item[1]} ud.</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-slate-500 text-xs text-center py-4">Sin datos aún.</p>
            )}
          </div>

          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
            <h4 className="font-bold text-slate-900 mb-3 text-sm">✨ Tratamientos Solicitados</h4>
            {topTratamientos.length > 0 ? (
              <ul className="space-y-2">
                {topTratamientos.map((item, index) => (
                  <li key={index} className="flex justify-between items-center bg-white p-2 rounded-lg border border-slate-200 text-xs">
                    <span className="font-bold text-slate-800">{item[0]}</span>
                    <span className="text-teal-800 font-black">{item[1]} ped.</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-slate-500 text-xs text-center py-4">Sin tratamientos registrados.</p>
            )}
          </div>

          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
            <h4 className="font-bold text-slate-900 mb-3 text-sm">🔬 Tipos de Lente</h4>
            {topLentes.length > 0 ? (
              <ul className="space-y-2">
                {topLentes.map((item, index) => (
                  <li key={index} className="flex justify-between items-center bg-white p-2 rounded-lg border border-slate-200 text-xs">
                    <span className="font-bold text-slate-800">{item[0]}</span>
                    <span className="text-indigo-800 font-black">{item[1]} rec.</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-slate-500 text-xs text-center py-4">Sin datos de lentes aún.</p>
            )}
          </div>
        </div>
      </div>

      {/* Panel: Conversión Examen -> Venta y Armazones sin Rotación */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-teal-700">
                Desempeño Clínico-Comercial
              </span>
              <h3 className="font-black text-slate-900 text-base mt-0.5">
                Conversión Examen → Venta de Lentes
              </h3>
              <p className="text-xs text-slate-500">
                Pacientes evaluados con refracción que adquirieron sus lentes en VER+ Óptica
              </p>
            </div>
            <button
              type="button"
              onClick={() => navegar('seguimiento_pacientes')}
              className="px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-bold shrink-0"
            >
              Recuperar recetas →
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-teal-50/60 border border-teal-200/80 p-3.5">
              <p className="text-[11px] font-bold uppercase text-teal-800">Este mes ({nombreCortoDelMes()})</p>
              <p className="text-2xl font-black text-teal-950 tabular-nums mt-1">
                {conversionYRotacion.tasaConversionMes}%
              </p>
              <p className="text-xs text-teal-800/90 font-medium mt-0.5">
                {conversionYRotacion.convertidosMes} de {conversionYRotacion.examinadosMes} pacientes examinados
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <p className="text-[11px] font-bold uppercase text-slate-500">Histórico acumulado</p>
              <p className="text-2xl font-black text-slate-900 tabular-nums mt-1">
                {conversionYRotacion.tasaConversionTotal}%
              </p>
              <p className="text-xs text-slate-600 font-medium mt-0.5">
                {conversionYRotacion.recetasSinCompraTotal} receta(s) sin pedido asociado
              </p>
            </div>
          </div>

          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
            <div
              className="h-full bg-teal-600 transition-all"
              style={{ width: `${Math.min(100, conversionYRotacion.tasaConversionTotal)}%` }}
            />
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700">
                Rotación de Catálogo (+90 días)
              </span>
              <h3 className="font-black text-slate-900 text-base mt-0.5">
                Armazones Estancados en Vitrina
              </h3>
              <p className="text-xs text-slate-500">
                Modelos con existencias sin ventas recientes ideales para armar Combos Promocionales
              </p>
            </div>
            <button
              type="button"
              onClick={() => navegar('precios')}
              className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold shrink-0"
            >
              Crear combo →
            </button>
          </div>

          {conversionYRotacion.armazonesEstancados.length > 0 ? (
            <>
              <div className="flex items-center justify-between text-xs bg-amber-50/70 border border-amber-200 rounded-xl px-3.5 py-2">
                <span className="font-bold text-amber-950">
                  {conversionYRotacion.armazonesEstancados.length} modelo(s) con rotación lenta
                </span>
                <span className="font-black text-amber-900 tabular-nums">
                  Capital en vitrina: ${conversionYRotacion.capitalEstancado.toFixed(2)}
                </span>
              </div>
              <div className="divide-y divide-slate-100 max-h-36 overflow-y-auto">
                {conversionYRotacion.armazonesEstancados.slice(0, 5).map((arm) => (
                  <div key={arm.id || arm.codigo} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-black text-slate-900">{arm.codigo}</span>
                      <span className="text-slate-500 ml-2 truncate">{arm.descripcion}</span>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <span className="font-bold text-slate-800">{arm.stock} ud.</span>
                      <span className="text-amber-800 font-black ml-2">${arm.valor.toFixed(2)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="rounded-xl bg-emerald-50/60 border border-emerald-200 p-4 text-xs text-emerald-900 font-semibold">
              Excelente rotación: no se detectan armazones estancados con más de 90 días sin movimiento.
            </div>
          )}
        </div>
      </div>

      {modalPacienteRapido && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4 overflow-y-auto"
          onClick={(e) => e.target === e.currentTarget && setModalPacienteRapido(false)}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl p-6 space-y-4 my-auto">
            <div className="flex justify-between items-start gap-2">
              <div>
                <h3 className="font-black text-slate-900 text-lg">Captura rápida de paciente</h3>
                <p className="text-xs text-slate-500">
                  Regístralo en el historial y elige si deseas dejarlo en espera o pasar directo al examen.
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setPacTipo('adulto');
                    setErroresRapido((prev) => ({ ...prev, tutorNombre: false, tutorTel: false }));
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                    pacTipo === 'adulto' ? 'bg-slate-900 text-white' : 'text-slate-600'
                  }`}
                >
                  Adulto
                </button>
                <button
                  type="button"
                  onClick={() => setPacTipo('menor')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                    pacTipo === 'menor' ? 'bg-indigo-600 text-white' : 'text-slate-600'
                  }`}
                >
                  Menor
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="pac-rap-nombre" className="block text-xs font-bold text-slate-700 mb-1">
                  Nombre completo *
                </label>
                <input
                  id="pac-rap-nombre"
                  type="text"
                  value={pacRapidoNombre}
                  onChange={(e) => {
                    setPacRapidoNombre(e.target.value);
                    if (erroresRapido.nombre) setErroresRapido((prev) => ({ ...prev, nombre: false }));
                  }}
                  placeholder="Ej. Carlos Andrade"
                  className={`w-full p-2.5 border rounded-xl text-sm font-semibold text-slate-900 ${
                    erroresRapido.nombre
                      ? 'border-rose-500 bg-rose-50 focus:ring-rose-500'
                      : 'border-slate-300 bg-slate-50'
                  }`}
                />
              </div>

              <div>
                <label htmlFor="pac-rap-cedula" className="block text-xs font-bold text-slate-700 mb-1">
                  Cédula / ID
                </label>
                <input
                  id="pac-rap-cedula"
                  type="text"
                  value={pacRapidoCedula}
                  onChange={(e) => setPacRapidoCedula(e.target.value)}
                  placeholder="17..."
                  className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="pac-rap-tel" className="block text-xs font-bold text-slate-700 mb-1">
                  Teléfono / WhatsApp (+593)
                </label>
                <input
                  id="pac-rap-tel"
                  type="tel"
                  value={pacRapidoTel}
                  onChange={(e) => setPacRapidoTel(e.target.value)}
                  placeholder="099..."
                  className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="pac-rap-nac" className="block text-xs font-bold text-slate-700 mb-1">
                  Fecha de nacimiento
                </label>
                <input
                  id="pac-rap-nac"
                  type="date"
                  value={pacRapidoNac}
                  onChange={(e) => setPacRapidoNac(e.target.value)}
                  className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="pac-rap-edad" className="block text-xs font-bold text-slate-700 mb-1">
                  O edad aproximada
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="pac-rap-edad"
                    type="number"
                    min="0"
                    max="120"
                    value={pacEdadAprox}
                    onChange={(e) => setPacEdadAprox(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        aplicarEdadAproxRapida();
                      }
                    }}
                    placeholder="Ej. 35"
                    className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={aplicarEdadAproxRapida}
                    className="px-3 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold"
                  >
                    Aplicar
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="pac-rap-sexo" className="block text-xs font-bold text-slate-700 mb-1">
                  Sexo
                </label>
                <select
                  id="pac-rap-sexo"
                  value={pacSexo}
                  onChange={(e) => setPacSexo(e.target.value)}
                  className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900"
                >
                  <option value="">Sin especificar</option>
                  <option value="Femenino">Femenino</option>
                  <option value="Masculino">Masculino</option>
                </select>
              </div>

              <div>
                <label htmlFor="pac-rap-captacion" className="block text-xs font-bold text-slate-700 mb-1">
                  Medio de captación
                </label>
                <select
                  id="pac-rap-captacion"
                  value={pacCaptacion}
                  onChange={(e) => {
                    const nuevo = e.target.value;
                    setPacCaptacion(nuevo);
                    if (nuevo !== 'Recomendación') setPacReferidoPor('');
                  }}
                  className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-sm text-slate-900"
                >
                  <option value="">Seleccionar...</option>
                  <option value="Recomendación">Recomendación</option>
                  <option value="Redes sociales">Redes sociales</option>
                  <option value="Publicidad">Publicidad</option>
                  <option value="Ubicación">Ubicación / Local</option>
                </select>
              </div>

              {pacCaptacion === 'Recomendación' && (
                <div className="sm:col-span-2">
                  <label htmlFor="pac-rap-referido" className="block text-xs font-bold text-indigo-950 mb-1">
                    ¿Quién te lo recomendó?
                  </label>
                  <input
                    id="pac-rap-referido"
                    type="text"
                    value={pacReferidoPor}
                    onChange={(e) => setPacReferidoPor(e.target.value)}
                    placeholder="Nombre del paciente o persona que refiere..."
                    className="w-full p-2.5 border border-indigo-300 rounded-xl bg-indigo-50/40 text-sm text-slate-900"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPacTelFamiliar((v) => !v)}
                className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                  pacTelFamiliar
                    ? 'bg-indigo-50 text-indigo-900 border-indigo-300'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                {pacTelFamiliar ? '✓ Número familiar compartible' : '👨‍👩‍👧 Usar número familiar'}
              </button>
              {pacTelFamiliar && (
                <select
                  aria-label="Parentesco del teléfono familiar"
                  value={pacParentescoFamiliar}
                  onChange={(e) => setPacParentescoFamiliar(e.target.value)}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                >
                  <option value="Madre">Madre</option>
                  <option value="Padre">Padre</option>
                  <option value="Esposa / Esposo">Esposa / Esposo</option>
                  <option value="Hija / Hijo">Hija / Hijo</option>
                </select>
              )}
            </div>

            {pacTipo === 'menor' && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 space-y-2.5">
                <p className="text-xs font-bold text-indigo-950">Persona responsable / Tutor legal</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <input
                      type="text"
                      aria-label="Nombre del tutor"
                      value={tutorRapidoNombre}
                      onChange={(e) => {
                        setTutorRapidoNombre(e.target.value);
                        if (erroresRapido.tutorNombre) setErroresRapido((prev) => ({ ...prev, tutorNombre: false }));
                      }}
                      placeholder="Nombre del tutor *"
                      className={`w-full p-2 border rounded-xl bg-white text-xs text-slate-900 ${
                        erroresRapido.tutorNombre ? 'border-rose-500 bg-rose-50' : 'border-slate-300'
                      }`}
                    />
                    {erroresRapido.tutorNombre && (
                      <p className="text-[11px] font-bold text-rose-600 mt-0.5">Completa este campo</p>
                    )}
                  </div>
                  <select
                    aria-label="Parentesco del tutor"
                    value={tutorRapidoParentesco}
                    onChange={(e) => setTutorRapidoParentesco(e.target.value)}
                    className="p-2 border border-slate-300 rounded-xl bg-white text-xs text-slate-900 self-start"
                  >
                    <option value="Madre">Madre</option>
                    <option value="Padre">Padre</option>
                    <option value="Tutor legal">Tutor legal</option>
                    <option value="Abuelo/a">Abuelo/a</option>
                  </select>
                  <div>
                    <input
                      type="tel"
                      aria-label="Teléfono del tutor"
                      value={tutorRapidoTel}
                      onChange={(e) => {
                        setTutorRapidoTel(e.target.value);
                        if (erroresRapido.tutorTel) setErroresRapido((prev) => ({ ...prev, tutorTel: false }));
                      }}
                      placeholder="Teléfono tutor *"
                      className={`w-full p-2 border rounded-xl bg-white text-xs text-slate-900 ${
                        erroresRapido.tutorTel ? 'border-rose-500 bg-rose-50' : 'border-slate-300'
                      }`}
                    />
                    {erroresRapido.tutorTel && (
                      <p className="text-[11px] font-bold text-rose-600 mt-0.5">Completa este campo</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-between items-center gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setModalPacienteRapido(false)}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700"
              >
                Cancelar
              </button>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={guardandoRapido}
                  onClick={() => procesarPacienteRapido('solo_guardar')}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold disabled:opacity-50"
                >
                  Solo guardar
                </button>
                <button
                  type="button"
                  disabled={guardandoRapido}
                  onClick={() => procesarPacienteRapido('pendiente_examen')}
                  className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-50"
                >
                  Guardar y dejar pendiente
                </button>
                <button
                  type="button"
                  disabled={guardandoRapido}
                  onClick={() => procesarPacienteRapido('ir_examen')}
                  className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold disabled:opacity-50"
                >
                  Guardar y realizar examen
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
