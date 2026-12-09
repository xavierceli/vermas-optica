import { useState, useMemo } from 'react';

const OPCIONES_PERSONALES = ['Ninguno', 'Diabetes', 'Hipertensión', 'Alergias', 'Tiroides', 'Migraña'];
const OPCIONES_OCULARES = ['Ninguno', 'Cirugía ocular', 'Glaucoma', 'Cataratas', 'Retinopatía', 'Estrabismo'];
const OPCIONES_HABITOS = ['Ninguno', 'Alergia a medicamentos', 'Uso prolongado de pantallas', 'Lentes de contacto previos'];

export default function BloqueTutorYAntecedentes({
  esMenor,
  onToggleEsMenor,
  tutor,
  onChangeTutor,
  datosPediatricos,
  onChangeDatosPediatricos,
  antecedentes,
  onChangeAntecedentes,
  historial = [],
  onAplicarFechaNacimiento,
  onActualizarCampoPaciente,
  intentosGuardado = 0,
}) {
  const [modoExpediente, setModoExpediente] = useState(esMenor ? 'menor_pediatrico' : 'adulto');
  const [edadAproximada, setEdadAproximada] = useState('');
  const [usarTelefonoFamiliar, setUsarTelefonoFamiliar] = useState(false);
  const [parentescoTelefono, setParentescoTelefono] = useState('Madre');
  const [busquedaTutor, setBusquedaTutor] = useState('');
  const [medioCaptacion, setMedioCaptacion] = useState('');
  const [referidoPor, setReferidoPor] = useState('');
  const [sexoPaciente, setSexoPaciente] = useState('');
  const [direccionPaciente, setDireccionPaciente] = useState('');

  const modoActivo = !esMenor ? 'adulto' : modoExpediente === 'menor_simple' ? 'menor_simple' : 'menor_pediatrico';

  const tutorSinNombre = Boolean(esMenor && intentosGuardado > 0 && !String(tutor?.nombre || '').trim());
  const tutorSinTelefono = Boolean(esMenor && intentosGuardado > 0 && !String(tutor?.telefono || '').trim());

  const seleccionarModo = (nuevoModo) => {
    setModoExpediente(nuevoModo);
    if (nuevoModo === 'adulto') {
      onToggleEsMenor(false);
    } else {
      onToggleEsMenor(true);
    }
  };

  const aplicarEdadAproximada = () => {
    const anios = parseInt(edadAproximada, 10);
    if (Number.isNaN(anios) || anios < 0 || anios > 120) return;
    const hoy = new Date();
    const anioNac = hoy.getFullYear() - anios;
    const mes = String(hoy.getMonth() + 1).padStart(2, '0');
    const dia = String(Math.min(hoy.getDate(), 28)).padStart(2, '0');
    const fechaISO = `${anioNac}-${mes}-${dia}`;
    if (typeof onAplicarFechaNacimiento === 'function') {
      onAplicarFechaNacimiento(fechaISO);
    }
    if (anios < 18) {
      seleccionarModo(anios <= 12 ? 'menor_pediatrico' : 'menor_simple');
    } else {
      seleccionarModo('adulto');
    }
  };

  const tutoresCoincidentes = useMemo(() => {
    const q = busquedaTutor.trim().toLowerCase();
    if (q.length < 2) return [];
    const vistos = new Set();
    const lista = [];
    for (const p of historial || []) {
      if (!p || !p.nombre || p.nombre === 'CONSUMIDOR FINAL') continue;
      const clave = `${p.cedula || ''}_${p.nombre}`.toLowerCase();
      if (vistos.has(clave)) continue;
      const coincide =
        String(p.nombre || '').toLowerCase().includes(q) ||
        String(p.cedula || '').toLowerCase().includes(q) ||
        String(p.telefono || '').toLowerCase().includes(q);
      if (coincide) {
        vistos.add(clave);
        lista.push(p);
      }
      if (lista.length >= 5) break;
    }
    return lista;
  }, [historial, busquedaTutor]);

  const seleccionarTutorExistente = (pac) => {
    onChangeTutor({
      ...(tutor || {}),
      nombre: pac.nombre || '',
      telefono: pac.telefono || tutor?.telefono || '',
      correo: pac.correo || tutor?.correo || '',
      cedula: pac.cedula || '',
    });
    setBusquedaTutor('');
  };

  const alternarPildora = (grupo, etiqueta) => {
    const actuales = Array.isArray(antecedentes?.[grupo]) ? antecedentes[grupo] : [];
    let siguientes;
    if (etiqueta === 'Ninguno') {
      siguientes = actuales.includes('Ninguno') ? [] : ['Ninguno'];
    } else {
      const sinNinguno = actuales.filter((item) => item !== 'Ninguno');
      siguientes = sinNinguno.includes(etiqueta)
        ? sinNinguno.filter((item) => item !== etiqueta)
        : [...sinNinguno, etiqueta];
    }
    onChangeAntecedentes({
      ...(antecedentes || {}),
      [grupo]: siguientes,
    });
  };

  const renderPildoras = (titulo, grupo, opciones) => {
    const seleccionados = Array.isArray(antecedentes?.[grupo]) ? antecedentes[grupo] : [];
    return (
      <div className="space-y-1.5">
        <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
          {titulo}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {opciones.map((opcion) => {
            const activo = seleccionados.includes(opcion);
            return (
              <button
                key={opcion}
                type="button"
                onClick={() => alternarPildora(grupo, opcion)}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition ${
                  activo
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {opcion}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Selector de 3 modos de expediente estilo Clarya */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
        <div>
          <p className="text-sm font-bold text-slate-900">Tipo de expediente clínico</p>
          <p className="text-xs text-slate-500">
            Elige si el paciente es adulto, menor con tutor o menor con interrogatorio pediátrico completo.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {[
            { id: 'adulto', titulo: 'Adulto', desc: '18 años o más' },
            { id: 'menor_simple', titulo: 'Menor', desc: 'Con tutor, sin ficha pediátrica' },
            { id: 'menor_pediatrico', titulo: 'Menor pediátrico', desc: 'Con tutor e interrogatorio pediátrico' },
          ].map((op) => {
            const activo = modoActivo === op.id;
            return (
              <button
                key={op.id}
                type="button"
                onClick={() => seleccionarModo(op.id)}
                className={`p-3 rounded-xl border text-left transition ${
                  activo
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                    : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-100/70'
                }`}
              >
                <strong className="block text-xs sm:text-sm font-black">{op.titulo}</strong>
                <span className={`text-[11px] ${activo ? 'text-slate-300' : 'text-slate-500'}`}>
                  {op.desc}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Datos demograficos complementarios + Edad aproximada + Numero familiar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div>
            <label htmlFor="pac-edad-aprox" className="block text-xs font-bold text-slate-700 mb-1">
              O calcular por edad aproximada
            </label>
            <div className="flex gap-1.5">
              <input
                id="pac-edad-aprox"
                type="number"
                min="0"
                max="120"
                value={edadAproximada}
                onChange={(e) => setEdadAproximada(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    aplicarEdadAproximada();
                  }
                }}
                placeholder="Ej. 35"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900"
              />
              <button
                type="button"
                onClick={aplicarEdadAproximada}
                className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold shrink-0"
              >
                Aplicar
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="pac-sexo" className="block text-xs font-bold text-slate-700 mb-1">
              Sexo
            </label>
            <select
              id="pac-sexo"
              value={sexoPaciente}
              onChange={(e) => {
                setSexoPaciente(e.target.value);
                if (typeof onActualizarCampoPaciente === 'function') {
                  onActualizarCampoPaciente('sexo', e.target.value);
                }
              }}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900"
            >
              <option value="">Sin especificar</option>
              <option value="Femenino">Femenino</option>
              <option value="Masculino">Masculino</option>
            </select>
          </div>

          <div>
            <label htmlFor="pac-captacion" className="block text-xs font-bold text-slate-700 mb-1">
              Medio de captación
            </label>
            <select
              id="pac-captacion"
              value={medioCaptacion}
              onChange={(e) => {
                const nuevo = e.target.value;
                setMedioCaptacion(nuevo);
                if (nuevo !== 'Recomendación') {
                  setReferidoPor('');
                  if (typeof onActualizarCampoPaciente === 'function') {
                    onActualizarCampoPaciente('referido_por', '');
                  }
                }
                if (typeof onActualizarCampoPaciente === 'function') {
                  onActualizarCampoPaciente('medio_captacion', nuevo);
                }
              }}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900"
            >
              <option value="">Seleccionar...</option>
              <option value="Recomendación">Recomendación</option>
              <option value="Redes sociales">Redes sociales</option>
              <option value="Publicidad">Publicidad / Campaña</option>
              <option value="Ubicación">Ubicación / Pasaba por el local</option>
              <option value="Otro">Otro</option>
            </select>
          </div>

          <div>
            <label htmlFor="pac-direccion" className="block text-xs font-bold text-slate-700 mb-1">
              Dirección / Sector
            </label>
            <input
              id="pac-direccion"
              type="text"
              value={direccionPaciente}
              onChange={(e) => {
                setDireccionPaciente(e.target.value);
                if (typeof onActualizarCampoPaciente === 'function') {
                  onActualizarCampoPaciente('direccion', e.target.value);
                }
              }}
              placeholder="Ej. La Carolina, Quito"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900"
            />
          </div>
        </div>

        {medioCaptacion === 'Recomendación' && (
          <div className="max-w-md">
            <label htmlFor="pac-referido-por" className="block text-xs font-bold text-indigo-950 mb-1">
              ¿Quién te lo recomendó?
            </label>
            <input
              id="pac-referido-por"
              type="text"
              value={referidoPor}
              onChange={(e) => {
                setReferidoPor(e.target.value);
                if (typeof onActualizarCampoPaciente === 'function') {
                  onActualizarCampoPaciente('referido_por', e.target.value);
                }
              }}
              placeholder="Nombre del paciente o persona que refiere..."
              className="w-full rounded-xl border border-indigo-300 bg-indigo-50/40 px-3 py-2 text-sm text-slate-900"
            />
          </div>
        )}

        {/* Telefono familiar compartible */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setUsarTelefonoFamiliar((v) => !v)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                usarTelefonoFamiliar
                  ? 'bg-indigo-50 text-indigo-900 border-indigo-300'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {usarTelefonoFamiliar ? '✓ Usando número familiar compartible' : '👨‍👩‍👧 Usar número familiar'}
            </button>
            {usarTelefonoFamiliar && (
              <select
                aria-label="Parentesco del número familiar"
                value={parentescoTelefono}
                onChange={(e) => setParentescoTelefono(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
              >
                <option value="Madre">Madre</option>
                <option value="Padre">Padre</option>
                <option value="Esposa / Esposo">Esposa / Esposo</option>
                <option value="Hija / Hijo">Hija / Hijo</option>
                <option value="Hermana / Hermano">Hermana / Hermano</option>
                <option value="Abuela / Abuelo">Abuela / Abuelo</option>
                <option value="Otro">Otro</option>
              </select>
            )}
          </div>
          <span className="text-[11px] text-slate-500">
            Varios familiares pueden compartir el mismo número de WhatsApp (+593).
          </span>
        </div>
      </div>

      {/* Bloque Tutor / Persona Responsable */}
      {esMenor && (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
            <h4 className="text-sm font-bold text-indigo-950">
              Persona responsable / Tutor legal
            </h4>
            <div className="relative w-full sm:w-80">
              <input
                type="text"
                aria-label="Buscar si el tutor ya es paciente"
                value={busquedaTutor}
                onChange={(e) => setBusquedaTutor(e.target.value)}
                placeholder="🔍 ¿El tutor ya es paciente? Búscalo..."
                className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs text-slate-900"
              />
              {tutoresCoincidentes.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-indigo-200 rounded-xl shadow-lg z-30 divide-y divide-slate-100">
                  {tutoresCoincidentes.map((pac) => (
                    <button
                      key={pac.id || pac.cedula}
                      type="button"
                      onClick={() => seleccionarTutorExistente(pac)}
                      className="w-full text-left px-3 py-2 text-xs hover:bg-indigo-50 flex justify-between"
                    >
                      <strong className="text-slate-900">{pac.nombre}</strong>
                      <span className="text-indigo-700 font-mono">{pac.telefono || pac.cedula}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nombre completo del tutor *
              </label>
              <input
                type="text"
                aria-invalid={tutorSinNombre}
                value={tutor?.nombre || ''}
                onChange={(e) => onChangeTutor({ ...(tutor || {}), nombre: e.target.value })}
                placeholder="Ej. María Fernanda Gómez"
                className={`w-full rounded-xl border px-3 py-2 text-sm ${
                  tutorSinNombre ? 'border-rose-500 bg-rose-50' : 'border-slate-300 bg-white'
                }`}
              />
              {tutorSinNombre && (
                <p className="text-[11px] font-bold text-rose-600 mt-0.5">Completa este campo</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Parentesco *
              </label>
              <select
                value={tutor?.parentesco || 'Madre'}
                onChange={(e) => onChangeTutor({ ...(tutor || {}), parentesco: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="Madre">Madre</option>
                <option value="Padre">Padre</option>
                <option value="Tutor legal">Tutor legal</option>
                <option value="Abuela / Abuelo">Abuela / Abuelo</option>
                <option value="Hermana / Hermano">Hermana / Hermano</option>
                <option value="Otro">Otro</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Teléfono / WhatsApp del tutor (+593) *
              </label>
              <input
                type="tel"
                aria-invalid={tutorSinTelefono}
                value={tutor?.telefono || ''}
                onChange={(e) => onChangeTutor({ ...(tutor || {}), telefono: e.target.value })}
                placeholder="0999999999"
                className={`w-full rounded-xl border px-3 py-2 text-sm ${
                  tutorSinTelefono ? 'border-rose-500 bg-rose-50' : 'border-slate-300 bg-white'
                }`}
              />
              {tutorSinTelefono && (
                <p className="text-[11px] font-bold text-rose-600 mt-0.5">Completa este campo</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Teléfono alterno
              </label>
              <input
                type="tel"
                value={tutor?.telefonoAlterno || ''}
                onChange={(e) => onChangeTutor({ ...(tutor || {}), telefonoAlterno: e.target.value })}
                placeholder="Opcional"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Correo electrónico del tutor
              </label>
              <input
                type="email"
                value={tutor?.correo || ''}
                onChange={(e) => onChangeTutor({ ...(tutor || {}), correo: e.target.value })}
                placeholder="tutor@correo.com"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Identificación / Cédula del tutor
              </label>
              <input
                type="text"
                value={tutor?.cedula || ''}
                onChange={(e) => onChangeTutor({ ...(tutor || {}), cedula: e.target.value })}
                placeholder="Opcional"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          {modoActivo === 'menor_pediatrico' && (
            <div className="pt-2 border-t border-indigo-200/70">
              <h5 className="text-xs font-bold uppercase tracking-wide text-indigo-900 mb-2">
                Datos pediátricos básicos
              </h5>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tipo de parto</label>
                  <select
                    value={datosPediatricos?.tipoParto || 'Normal'}
                    onChange={(e) =>
                      onChangeDatosPediatricos({ ...(datosPediatricos || {}), tipoParto: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="Normal">Normal / Eutócico</option>
                    <option value="Cesárea">Cesárea</option>
                    <option value="Prematuro">Prematuro</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Desarrollo psicomotor
                  </label>
                  <input
                    type="text"
                    value={datosPediatricos?.desarrollo || ''}
                    onChange={(e) =>
                      onChangeDatosPediatricos({ ...(datosPediatricos || {}), desarrollo: e.target.value })
                    }
                    placeholder="Acorde a la edad"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Observaciones perinatales
                  </label>
                  <input
                    type="text"
                    value={datosPediatricos?.observaciones || ''}
                    onChange={(e) =>
                      onChangeDatosPediatricos({
                        ...(datosPediatricos || {}),
                        observaciones: e.target.value,
                      })
                    }
                    placeholder="Incubadora, oxígeno, etc."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
        <h4 className="text-sm font-bold text-slate-900">Antecedentes rápidos (1 clic)</h4>
        {renderPildoras('Personales generales', 'personales', OPCIONES_PERSONALES)}
        {renderPildoras('Oculares / Visuales', 'oculares', OPCIONES_OCULARES)}
        {renderPildoras('Medicamentos y hábitos', 'habitos', OPCIONES_HABITOS)}
      </div>
    </div>
  );
}