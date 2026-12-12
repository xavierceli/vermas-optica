import { useState, useMemo } from 'react';

const OPCIONES_PERSONALES = ['Ninguno', 'Diabetes', 'Hipertensión', 'Alergias', 'Tiroides', 'Migraña'];
const OPCIONES_OCULARES = [
  'Ninguno',
  'Cirugía ocular',
  'Glaucoma',
  'Cataratas',
  'Retinopatía',
  'Estrabismo',
  'Queratocono',
  'Miopía / Astigmatismo alto',
];
const OPCIONES_HABITOS = [
  'Ninguno',
  'Alergia a medicamentos',
  'Uso prolongado de pantallas',
  'Lentes de contacto previos',
  'Conducción nocturna',
];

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
  intentosGuardado = 0,
}) {
  const [modoExpediente, setModoExpediente] = useState(esMenor ? 'menor_pediatrico' : 'adulto');
  const [busquedaTutor, setBusquedaTutor] = useState('');

  const modoActivo = !esMenor
    ? 'adulto'
    : modoExpediente === 'menor_simple'
    ? 'menor_simple'
    : 'menor_pediatrico';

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
        <span className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">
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
                className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition ${
                  activo
                    ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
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
      {/* Selector de 3 modos de expediente clínico */}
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

      {/* Bloque Tutor / Persona Responsable (solo menores) */}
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

      {/* Antecedentes rápidos (1 clic) */}
      <div className="space-y-3">
        {renderPildoras('Personales generales', 'personales', OPCIONES_PERSONALES)}
        {renderPildoras('Oculares / Visuales', 'oculares', OPCIONES_OCULARES)}
        {renderPildoras('Medicamentos y hábitos', 'habitos', OPCIONES_HABITOS)}
      </div>
    </div>
  );
}