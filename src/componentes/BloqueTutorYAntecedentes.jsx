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
}) {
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
      <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-slate-800">Tipo de expediente clínico</p>
          <p className="text-xs text-slate-500">
            Activa datos del tutor responsable y ficha pediátrica cuando el paciente es menor de 18 años.
          </p>
        </div>
        <div className="inline-flex rounded-xl bg-white p-1 border border-slate-200">
          <button
            type="button"
            onClick={() => onToggleEsMenor(false)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              !esMenor ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Adulto
          </button>
          <button
            type="button"
            onClick={() => onToggleEsMenor(true)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              esMenor ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Menor pediátrico
          </button>
        </div>
      </div>

      {esMenor && (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-4">
          <h4 className="text-sm font-bold text-indigo-950">
            Persona responsable / Tutor legal
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nombre completo del tutor *
              </label>
              <input
                type="text"
                value={tutor?.nombre || ''}
                onChange={(e) => onChangeTutor({ ...(tutor || {}), nombre: e.target.value })}
                placeholder="Ej. María Fernanda Gómez"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Parentesco
              </label>
              <select
                value={tutor?.parentesco || 'Madre'}
                onChange={(e) => onChangeTutor({ ...(tutor || {}), parentesco: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="Madre">Madre</option>
                <option value="Padre">Padre</option>
                <option value="Abuelo/a">Abuelo/a</option>
                <option value="Tutor legal">Tutor legal</option>
                <option value="Otro familiar">Otro familiar</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Teléfono / WhatsApp del tutor (+593) *
              </label>
              <input
                type="tel"
                value={tutor?.telefono || ''}
                onChange={(e) => onChangeTutor({ ...(tutor || {}), telefono: e.target.value })}
                placeholder="0999999999"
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
          </div>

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