import { useState } from 'react';

const GUIAS = [
  {
    id: 'paciente',
    titulo: 'Cómo capturar un paciente',
    subtitulo: '5 pasos · El expediente: de él salen sus exámenes y sus ventas.',
    vistaInicial: 'historial',
    icono: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5" aria-hidden="true">
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <line x1="19" y1="8" x2="19" y2="14" />
        <line x1="22" y1="11" x2="16" y2="11" />
      </svg>
    ),
    pasos: [
      { titulo: 'Abre el Directorio de Pacientes', texto: 'Estás en Historial. Aquí ves el buscador y las tarjetas de tus pacientes.', vista: 'historial' },
      { titulo: 'Busca primero por cédula o nombre', texto: 'Escribe al menos 2 letras en el buscador para comprobar si el paciente ya existe y evitar duplicados.', vista: 'historial' },
      { titulo: 'Pulsa "Registrar Nuevo Paciente"', texto: 'Si no aparece, usa el botón verde arriba a la derecha para abrir una ficha nueva.', vista: 'historial' },
      { titulo: 'Completa sus datos de contacto', texto: 'Ingresa cédula, nombre completo, teléfono (para WhatsApp) y fecha de nacimiento.', vista: 'nueva_medicion' },
      { titulo: 'Guarda el expediente', texto: 'Pulsa Guardar en la barra inferior. Desde su expediente podrás crear exámenes y ventas en 1 clic.', vista: 'nueva_medicion' }
    ]
  },
  {
    id: 'examen',
    titulo: 'Cómo capturar un examen',
    subtitulo: '5 pasos · Del motivo a la receta, con atajos para ir rápido.',
    vistaInicial: 'historial',
    icono: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5" aria-hidden="true">
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    ),
    pasos: [
      { titulo: 'Elige el paciente', texto: 'En Historial busca al paciente o crea uno nuevo para iniciar su evaluación clínica.', vista: 'historial' },
      { titulo: 'Revisa anamnesis y motivo', texto: 'En Clínica anota el motivo de consulta, antecedentes y agudeza visual inicial.', vista: 'nueva_medicion' },
      { titulo: 'Registra la refracción (OD / OI)', texto: 'Llena Esfera, Cilindro, Eje, DIP y Adición. El sistema valida campos faltantes antes de guardar.', vista: 'nueva_medicion' },
      { titulo: 'Apóyate en Aplicaciones si lo necesitas', texto: 'En el menú lateral tienes Transposición, Lente de Contacto (LARS) y Rejilla de Amsler.', vista: 'aplicaciones' },
      { titulo: 'Guarda e imprime la receta', texto: 'Al guardar, desde Historial puedes imprimir la receta optométrica o pasar directo a vender.', vista: 'historial' }
    ]
  },
  {
    id: 'venta',
    titulo: 'Cómo realizar una venta',
    subtitulo: '5 pasos · Del paciente al ticket: productos, fecha de entrega y cobro.',
    vistaInicial: 'pedidos_lista',
    icono: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5" aria-hidden="true">
        <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
        <line x1="3" y1="6" x2="21" y2="6" />
        <path d="M16 10a4 4 0 0 1-8 0" />
      </svg>
    ),
    pasos: [
      { titulo: 'Inicia desde Pedidos o un Paciente', texto: 'Usa "Nueva Venta Directa" aquí en Pedidos o abre el pedido desde la tarjeta del paciente.', vista: 'pedidos_lista' },
      { titulo: 'Selecciona armazón, luna o Combo', texto: 'Elige un armazón del Inventario, material y tratamientos (o aplica un Combo promocional).', vista: 'pedidos_lista' },
      { titulo: 'Verifica el precio automático', texto: 'El total se calcula según tu Tarifario y respeta descuentos o precios cerrados de Combo.', vista: 'pedidos_lista' },
      { titulo: 'Registra el abono y comprobante', texto: 'Ingresa el monto abonado, forma de pago y adjunta la foto del comprobante si aplica.', vista: 'pedidos_lista' },
      { titulo: 'Imprime el recibo y controla tu Caja', texto: 'Imprime el ticket del cliente y revisa el ingreso del día en la pestaña Caja.', vista: 'caja' }
    ]
  },
  {
    id: 'laboratorio',
    titulo: 'Cómo realizar una orden de laboratorio',
    subtitulo: '5 pasos · De la venta con examen a la orden que se manda al laboratorio.',
    vistaInicial: 'pedidos_lista',
    icono: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5" aria-hidden="true">
        <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
        <rect x="8" y="2" width="8" height="4" rx="1" />
        <line x1="8" y1="11" x2="16" y2="11" />
        <line x1="8" y1="15" x2="13" y2="15" />
      </svg>
    ),
    pasos: [
      { titulo: 'Parte de un pedido con medidas', texto: 'En Pedidos, asegúrate de que el pedido tenga las medidas de receta (OD / OI) completas.', vista: 'pedidos_lista' },
      { titulo: 'Revisa parámetros del armazón', texto: 'Dentro del pedido ("Ver / Editar") anota las medidas del armazón y observaciones para taller.', vista: 'pedidos_lista' },
      { titulo: 'Imprime la Orden de Laboratorio', texto: 'Usa el botón "Orden Lab" en la tarjeta del pedido para imprimir la hoja técnica de taller.', vista: 'pedidos_lista' },
      { titulo: 'Actualiza el progreso en la barra', texto: 'Cambia el estado de "En laboratorio" a "Listo para entrega" cuando recibas los lentes.', vista: 'pedidos_lista' },
      { titulo: 'Entrega al paciente', texto: 'Al entregar, marca "Entregado" y confirma el saldo pendiente si aún queda por cobrar.', vista: 'pedidos_lista' }
    ]
  }
];

export default function GuiaVistazo({ abierta, cerrar, onNavegar }) {
  const [guiaActiva, setGuiaActiva] = useState(null);
  const [pasoIdx, setPasoIdx] = useState(0);

  const iniciarGuia = (guia) => {
    setGuiaActiva(guia);
    setPasoIdx(0);
    if (typeof onNavegar === 'function' && guia.vistaInicial) {
      onNavegar(guia.vistaInicial);
    }
    if (typeof cerrar === 'function') {
      cerrar({ mantenerGuiaFlotante: true });
    }
  };

  const irAPaso = (nuevoIdx) => {
    if (!guiaActiva) return;
    const paso = guiaActiva.pasos[nuevoIdx];
    setPasoIdx(nuevoIdx);
    if (paso?.vista && typeof onNavegar === 'function') {
      onNavegar(paso.vista);
    }
  };

  return (
    <>
      {abierta && (
        <div
          className="fixed inset-0 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && typeof cerrar === 'function') cerrar();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-vistazo"
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden"
          >
            {/* Cabecera */}
            <div className="p-5 sm:p-6 border-b border-slate-100 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 shrink-0">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5" aria-hidden="true">
                    <path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z" />
                    <path d="M19 16l.9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9L19 16z" />
                  </svg>
                </div>
                <div>
                  <h2 id="titulo-vistazo" className="text-lg sm:text-xl font-black text-slate-900">
                    ¿Te damos un vistazo?
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5 leading-relaxed">
                    Elige qué quieres ver: te llevamos paso a paso por la pantalla de verdad. Puedes omitirlo y abrirlo cuando quieras con «Darme un vistazo».
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => typeof cerrar === 'function' && cerrar()}
                aria-label="Cerrar ventana"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            {/* Lista de 4 guias */}
            <div className="p-5 sm:p-6 space-y-3 bg-slate-50/40">
              {GUIAS.map(g => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => iniciarGuia(g)}
                  className="w-full bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-xl p-4 flex items-center justify-between gap-4 text-left transition-all shadow-2xs group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 group-hover:bg-teal-50 group-hover:text-teal-700 transition-colors">
                      {g.icono}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 text-sm sm:text-base">{g.titulo}</p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate sm:whitespace-normal">{g.subtitulo}</p>
                    </div>
                  </div>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 text-slate-400 group-hover:text-slate-700 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true">
                    <line x1="5" y1="12" x2="19" y2="12" />
                    <polyline points="12 5 19 12 12 19" />
                  </svg>
                </button>
              ))}
            </div>

            {/* Pie */}
            <div className="px-5 sm:px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => typeof cerrar === 'function' && cerrar()}
                className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs sm:text-sm font-bold transition-colors"
              >
                Omitir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tarjeta flotante paso a paso mientras recorre la guia */}
      {guiaActiva && (
        <aside
          aria-label="Guía paso a paso"
          className="fixed bottom-4 right-4 z-50 w-80 sm:w-96 bg-white border border-slate-300 rounded-2xl shadow-2xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-[11px] font-black">
              Paso {pasoIdx + 1} de {guiaActiva.pasos.length}
            </span>
            <button
              type="button"
              onClick={() => setGuiaActiva(null)}
              className="text-xs font-bold text-slate-400 hover:text-slate-700"
            >
              Cerrar guía ✕
            </button>
          </div>
          <div>
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wide">{guiaActiva.titulo}</p>
            <h4 className="font-black text-slate-900 text-sm mt-0.5">{guiaActiva.pasos[pasoIdx].titulo}</h4>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">{guiaActiva.pasos[pasoIdx].texto}</p>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={pasoIdx === 0}
              onClick={() => irAPaso(pasoIdx - 1)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              ← Anterior
            </button>
            {pasoIdx < guiaActiva.pasos.length - 1 ? (
              <button
                type="button"
                onClick={() => irAPaso(pasoIdx + 1)}
                className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
              >
                Siguiente →
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setGuiaActiva(null)}
                className="px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold"
              >
                ¡Entendido! ✓
              </button>
            )}
          </div>
        </aside>
      )}
    </>
  );
}
