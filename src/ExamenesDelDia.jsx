import { useState, useMemo } from 'react';
import { hoyISO } from './fichaClinica';
import { safeString, calcularEdad } from './utilidades';
import { neutralizarFormula } from './escape';
import { mostrarAviso } from './avisos';
import { IconoClinica, IconoMas, IconoDescargar, IconoBorrar } from './componentes/Iconos.jsx';

export default function ExamenesDelDia({
  historial = [],
  pacienteBorrador = null,
  onRetomarBorrador,
  onDescartarBorrador,
  onIniciarExamenPaciente,
  onNuevoExamen,
  onImportarExamenesLote,
}) {
  const hoy = hoyISO();
  const [busqueda, setBusqueda] = useState('');
  const [modalSelectorPac, setModalSelectorPac] = useState(false);
  const [busquedaPacModal, setBusquedaPacModal] = useState('');

  // Modal Descartar borrador con motivo obligatorio (min 5 caracteres)
  const [modalDescartar, setModalDescartar] = useState(false);
  const [objetivoDescarte, setObjetivoDescarte] = useState(null); // { tipo: 'borrador' | 'pendiente', registro }
  const [motivoDescarte, setMotivoDescarte] = useState('');

  // Modal Importar Examenes CSV / Excel
  const [modalImportar, setModalImportar] = useState(false);
  const [filasImportadas, setFilasImportadas] = useState([]);
  const [importando, setImportando] = useState(false);

  const hayBorradorActivo = Boolean(
    pacienteBorrador &&
      (safeString(pacienteBorrador.nombre).trim() !== '' ||
        safeString(pacienteBorrador.cedula).trim() !== '' ||
        safeString(pacienteBorrador.esfera_od).trim() !== '')
  );

  const examenesHoy = useMemo(() => {
    const q = safeString(busqueda).trim().toLowerCase();
    return (historial || [])
      .filter((r) => r && !r.archived_at && !r.archivedAt)
      .filter((r) => safeString(r.fecha).slice(0, 10) === hoy)
      .filter((r) => {
        if (!q) return true;
        const txt = `${safeString(r.nombre)} ${safeString(r.cedula)} ${safeString(r.notas_clinicas)}`.toLowerCase();
        return txt.includes(q);
      });
  }, [historial, hoy, busqueda]);

  const pendientesExamen = useMemo(
    () =>
      examenesHoy.filter(
        (r) =>
          safeString(r.notas_clinicas).toUpperCase().includes('PENDIENTE DE EXAMEN') ||
          (!safeString(r.esfera_od).trim() && !safeString(r.esfera_oi).trim())
      ),
    [examenesHoy]
  );

  const completadosHoy = useMemo(
    () =>
      examenesHoy.filter(
        (r) =>
          !safeString(r.notas_clinicas).toUpperCase().includes('PENDIENTE DE EXAMEN') &&
          (safeString(r.esfera_od).trim() !== '' || safeString(r.esfera_oi).trim() !== '')
      ),
    [examenesHoy]
  );

  const pacientesUnicosDirectorio = useMemo(() => {
    const q = safeString(busquedaPacModal).trim().toLowerCase();
    const vistos = new Set();
    const lista = [];
    for (const p of historial || []) {
      if (!p || !p.nombre || p.nombre === 'CONSUMIDOR FINAL') continue;
      const clave = `${p.cedula || ''}_${p.nombre}`.toLowerCase();
      if (vistos.has(clave)) continue;
      if (
        q &&
        !safeString(p.nombre).toLowerCase().includes(q) &&
        !safeString(p.cedula).toLowerCase().includes(q) &&
        !safeString(p.telefono).toLowerCase().includes(q)
      ) {
        continue;
      }
      vistos.add(clave);
      lista.push(p);
      if (lista.length >= 15) break;
    }
    return lista;
  }, [historial, busquedaPacModal]);

  const abrirModalDescarte = (tipo, registro = null) => {
    setObjetivoDescarte({ tipo, registro });
    setMotivoDescarte('');
    setModalDescartar(true);
  };

  const confirmarDescarte = async (e) => {
    e.preventDefault();
    const motivo = safeString(motivoDescarte).trim();
    if (motivo.length < 5) {
      return mostrarAviso('Escribe un motivo de al menos 5 caracteres para descartar.', 'warning');
    }
    if (objetivoDescarte?.tipo === 'borrador' && typeof onDescartarBorrador === 'function') {
      await onDescartarBorrador(motivo);
      mostrarAviso('Borrador de examen descartado.', 'success');
    } else if (objetivoDescarte?.tipo === 'pendiente' && typeof onDescartarBorrador === 'function') {
      await onDescartarBorrador(motivo, objetivoDescarte.registro);
      mostrarAviso('Consulta pendiente descartada.', 'success');
    }
    setModalDescartar(false);
    setObjetivoDescarte(null);
    setMotivoDescarte('');
  };

  const descargarPlantillaCSV = () => {
    const encabezados = [
      'fecha',
      'cedula',
      'nombre',
      'telefono',
      'esfera_od',
      'cilindro_od',
      'eje_od',
      'adicion_od',
      'esfera_oi',
      'cilindro_oi',
      'eje_oi',
      'adicion_oi',
      'dnp_od',
      'dnp_oi',
      'notas_clinicas',
    ];
    const ejemplo = [
      hoy,
      '1712345678',
      'María Elena Torres',
      '0991234567',
      '-1.25',
      '-0.50',
      '180',
      '',
      '-1.50',
      '-0.25',
      '175',
      '',
      '31',
      '31',
      'Importado desde archivo',
    ].map((v) => `"${neutralizarFormula(v)}"`);

    const csv = '\uFEFF' + [encabezados.join(','), ejemplo.join(',')].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `plantilla-examenes-vermas-${hoy}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const procesarArchivoCSV = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const texto = String(ev.target?.result || '');
      const lineas = texto
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lineas.length < 2) {
        return mostrarAviso('El archivo CSV debe incluir encabezados y al menos una fila de datos.', 'warning');
      }
      const sep = lineas[0].includes(';') ? ';' : ',';
      const cabeceras = lineas[0].split(sep).map((c) => c.replace(/^"|"$/g, '').trim().toLowerCase());
      const registros = [];
      for (let i = 1; i < lineas.length; i += 1) {
        const cols = lineas[i].split(sep).map((c) => c.replace(/^"|"$/g, '').trim());
        const obj = {};
        cabeceras.forEach((key, idx) => {
          obj[key] = cols[idx] || '';
        });
        if (obj.nombre) {
          registros.push({
            fecha: obj.fecha || hoy,
            cedula: safeString(obj.cedula).trim() || `IMP${String(i).padStart(4, '0')}`,
            nombre: obj.nombre,
            telefono: obj.telefono || '',
            esfera_od: obj.esfera_od || '',
            cilindro_od: obj.cilindro_od || '',
            eje_od: obj.eje_od || '',
            adicion_od: obj.adicion_od || '',
            esfera_oi: obj.esfera_oi || '',
            cilindro_oi: obj.cilindro_oi || '',
            eje_oi: obj.eje_oi || '',
            adicion_oi: obj.adicion_oi || '',
            dnp_od: obj.dnp_od || '',
            dnp_oi: obj.dnp_oi || '',
            notas_clinicas: obj.notas_clinicas || 'Importado desde CSV',
          });
        }
      }
      setFilasImportadas(registros);
    };
    reader.readAsText(file, 'UTF-8');
  };

  const ejecutarImportacion = async () => {
    if (filasImportadas.length === 0) return;
    setImportando(true);
    try {
      if (typeof onImportarExamenesLote === 'function') {
        await onImportarExamenesLote(filasImportadas);
      }
      mostrarAviso(`Se importaron ${filasImportadas.length} examen(es) correctamente.`, 'success');
      setFilasImportadas([]);
      setModalImportar(false);
    } catch (err) {
      mostrarAviso('Error al importar exámenes: ' + (err?.message || 'Error'), 'error');
    } finally {
      setImportando(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Cabecera */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-teal-700">
            CLÍNICA • {hoy}
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 mt-0.5">
            Exámenes del día
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
            Cola de espera, borradores activos y consultas visuales realizadas hoy.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setModalImportar(true)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
          >
            <IconoDescargar className="w-4 h-4" />
            <span>Importar Exámenes</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setBusquedaPacModal('');
              setModalSelectorPac(true);
            }}
            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
          >
            <IconoClinica className="w-4 h-4 text-teal-400" />
            <span>Seleccionar paciente</span>
          </button>
          {typeof onNuevoExamen === 'function' && (
            <button
              type="button"
              onClick={onNuevoExamen}
              className="px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
            >
              <IconoMas className="w-4 h-4" />
              <span>Nuevo examen</span>
            </button>
          )}
        </div>
      </div>

      {/* Borrador activo en curso */}
      {hayBorradorActivo && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-200 text-amber-950 text-[10px] font-black uppercase">
              Borrador activo sin guardar
            </span>
            <h3 className="font-black text-slate-900 text-base mt-1">
              {safeString(pacienteBorrador.nombre) || safeString(pacienteBorrador.cedula) || 'Paciente en evaluación'}
            </h3>
            <p className="text-xs text-slate-600">
              Cédula: {safeString(pacienteBorrador.cedula) || 'Sin especificar'} • Examen visual en progreso
            </p>
          </div>
          <div className="flex gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => abrirModalDescarte('borrador')}
              className="px-3.5 py-2 rounded-xl border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold inline-flex items-center gap-1"
            >
              <IconoBorrar className="w-3.5 h-3.5" />
              <span>Descartar</span>
            </button>
            <button
              type="button"
              onClick={onRetomarBorrador}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black"
            >
              Retomar examen →
            </button>
          </div>
        </div>
      )}

      {/* Buscador */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4">
        <input
          type="text"
          aria-label="Filtrar exámenes del día"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="🔍 Filtrar por nombre o cédula en los exámenes de hoy..."
          className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white text-sm text-slate-900 outline-none focus:ring-2 focus:ring-teal-500"
        />
      </div>

      {/* Dos columnas: Pendientes de examen (cola de espera) y Completados hoy */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-3">
          <div className="flex justify-between items-center border-b border-slate-100 pb-2.5">
            <h3 className="font-black text-slate-900 text-base">
              ⏳ Pendientes de examen ({pendientesExamen.length})
            </h3>
            <span className="text-xs text-slate-500">En sala de espera</span>
          </div>

          {pendientesExamen.length === 0 ? (
            <p className="text-xs sm:text-sm text-slate-500 py-8 text-center">
              No hay pacientes pendientes de examen hoy.
            </p>
          ) : (
            <div className="space-y-2.5">
              {pendientesExamen.map((pac) => (
                <div
                  key={pac.id || pac.cedula}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5"
                >
                  <div>
                    <p className="font-black text-slate-900 text-sm">{pac.nombre}</p>
                    <p className="text-xs text-slate-500">
                      🆔 {pac.cedula} • {calcularEdad(pac.fecha_nacimiento)} años
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => abrirModalDescarte('pendiente', pac)}
                      className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold"
                    >
                      Descartar
                    </button>
                    <button
                      type="button"
                      onClick={() => onIniciarExamenPaciente && onIniciarExamenPaciente(pac)}
                      className="px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold"
                    >
                      Retomar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-3">
          <div className="flex justify-between items-center border-b border-slate-100 pb-2.5">
            <h3 className="font-black text-slate-900 text-base">
              ✅ Realizados hoy ({completadosHoy.length})
            </h3>
            <span className="text-xs text-slate-500">Consultas finalizadas</span>
          </div>

          {completadosHoy.length === 0 ? (
            <p className="text-xs sm:text-sm text-slate-500 py-8 text-center">
              Aún no se han guardado exámenes completos el día de hoy.
            </p>
          ) : (
            <div className="space-y-2.5">
              {completadosHoy.map((pac) => (
                <div
                  key={pac.id || pac.cedula}
                  className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/40 flex justify-between items-center gap-2.5"
                >
                  <div>
                    <p className="font-black text-slate-900 text-sm">{pac.nombre}</p>
                    <p className="text-xs text-slate-600 font-mono">
                      OD: {pac.esfera_od || '0.00'} / {pac.cilindro_od || '0.00'} • OI: {pac.esfera_oi || '0.00'} / {pac.cilindro_oi || '0.00'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onIniciarExamenPaciente && onIniciarExamenPaciente(pac)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold"
                  >
                    Abrir
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modal Seleccionar Paciente para iniciar examen */}
      {modalSelectorPac && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={(e) => e.target === e.currentTarget && setModalSelectorPac(false)}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-black text-slate-900 text-lg">Seleccionar paciente para examen</h3>
              <button
                type="button"
                onClick={() => setModalSelectorPac(false)}
                className="text-slate-400 hover:text-slate-700 font-bold"
              >
                ✕
              </button>
            </div>
            <input
              type="text"
              value={busquedaPacModal}
              onChange={(e) => setBusquedaPacModal(e.target.value)}
              placeholder="Busca por nombre, cédula o teléfono..."
              className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900"
            />
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-64 overflow-y-auto">
              {pacientesUnicosDirectorio.length === 0 ? (
                <p className="p-4 text-xs text-slate-500 text-center">No hay pacientes coincidentes.</p>
              ) : (
                pacientesUnicosDirectorio.map((pac) => (
                  <button
                    key={pac.id || pac.cedula}
                    type="button"
                    onClick={() => {
                      setModalSelectorPac(false);
                      if (typeof onIniciarExamenPaciente === 'function') {
                        onIniciarExamenPaciente(pac);
                      }
                    }}
                    className="w-full text-left p-3 text-xs hover:bg-teal-50 flex justify-between items-center"
                  >
                    <div>
                      <strong className="block text-slate-900 text-sm">{pac.nombre}</strong>
                      <span className="text-slate-500">{pac.cedula} • {pac.telefono || 'Sin teléfono'}</span>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-teal-700 text-white font-bold">
                      Iniciar →
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Descartar borrador con motivo obligatorio */}
      {modalDescartar && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={(e) => e.target === e.currentTarget && setModalDescartar(false)}
        >
          <form onSubmit={confirmarDescarte} className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="font-black text-slate-900 text-lg">Descartar examen</h3>
            <p className="text-xs text-slate-600">
              Indica el motivo por el que se descarta este examen (mínimo 5 caracteres) para dejar registro de auditoría:
            </p>
            <textarea
              value={motivoDescarte}
              onChange={(e) => setMotivoDescarte(e.target.value)}
              placeholder="Ej. Paciente se retiró y reprogramó su consulta..."
              rows={3}
              className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900"
              required
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalDescartar(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
              >
                Confirmar descarte
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Importar Examenes desde Excel / CSV */}
      {modalImportar && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={(e) => e.target === e.currentTarget && setModalImportar(false)}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl p-6 space-y-4">
            <div className="flex justify-between items-start gap-2">
              <div>
                <h3 className="font-black text-slate-900 text-lg">Importar Exámenes desde Excel / CSV</h3>
                <p className="text-xs text-slate-500">
                  Carga consultas históricas desde una plantilla CSV para incorporarlas al expediente de tus pacientes.
                </p>
              </div>
              <button
                type="button"
                onClick={descargarPlantillaCSV}
                className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-bold shrink-0"
              >
                📥 Descargar plantilla CSV
              </button>
            </div>

            <div className="border-2 border-dashed border-slate-300 rounded-xl p-5 text-center bg-slate-50">
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={procesarArchivoCSV}
                className="text-xs text-slate-700"
              />
            </div>

            {filasImportadas.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-teal-800">
                  ✅ {filasImportadas.length} registro(s) listos para importar:
                </p>
                <div className="max-h-44 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 text-xs">
                  {filasImportadas.slice(0, 10).map((f, idx) => (
                    <div key={idx} className="p-2.5 flex justify-between">
                      <strong>{f.nombre} ({f.cedula})</strong>
                      <span className="font-mono text-slate-600">
                        OD {f.esfera_od || '0'} / OI {f.esfera_oi || '0'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setFilasImportadas([]);
                  setModalImportar(false);
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={importando || filasImportadas.length === 0}
                onClick={ejecutarImportacion}
                className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50"
              >
                {importando ? 'Importando…' : `Importar ${filasImportadas.length} examen(es)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}