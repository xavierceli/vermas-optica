import { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';
import { IconoMarca, IconoClinica, IconoPedidos, IconoRecall, IconoInventario } from './componentes/Iconos.jsx';
import SelectorPropuestasDiseno from './componentes/SelectorPropuestasDiseno.jsx';

const CLAVE_RECUPERACION = 'vermas_cambio_clave';

const detectarRecuperacion = () => {
  if (typeof window === 'undefined') return false;
  return window.location.hash.includes('type=recovery')
    || sessionStorage.getItem(CLAVE_RECUPERACION) !== null;
};

export default function Login({ dispositivo, entrarSinConexion }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [cargando, setCargando] = useState(false);
  const [modoNuevaClave] = useState(detectarRecuperacion);
  const [mensaje, setMensaje] = useState(() => (modoNuevaClave
    ? { texto: 'Crea tu nueva contraseña para volver a ingresar.', tipo: 'warning' }
    : { texto: '', tipo: '' }));
  
  const [modoRecuperar, setModoRecuperar] = useState(false);
  const [nuevaClave, setNuevaClave] = useState('');
  const [confirmarClave, setConfirmarClave] = useState('');
  // Ver la contraseña mientras se escribe evita el error tipico de la app: entrar
  // con la clave mal tecleada y pensar que el sistema falla.
  const [verPassword, setVerPassword] = useState(false);
  const [verNuevaClave, setVerNuevaClave] = useState(false);

  const [pinLocal, setPinLocal] = useState('');
  const [verPin, setVerPin] = useState(false);
  const [desbloqueando, setDesbloqueando] = useState(false);

  const manejarDesbloqueoLocal = async (e) => {
    e.preventDefault();
    if (!entrarSinConexion) return;
    setDesbloqueando(true);
    const resultado = await entrarSinConexion(pinLocal);
    setDesbloqueando(false);
    setPinLocal('');
    if (resultado?.ok) return;
    if (resultado?.bloqueado) {
      const minutos = resultado?.minutos;
      setMensaje({
        texto: minutos
          ? `Demasiados intentos. Podrás volver a intentarlo en ${minutos} minuto(s). Tus datos siguen guardados.`
          : 'Demasiados intentos. Espera unos minutos antes de volver a intentar.',
        tipo: 'error'
      });
      return;
    }
    if (resultado?.restantes !== undefined) {
      setMensaje({ texto: `PIN incorrecto. Le quedan ${resultado.restantes} intento(s).`, tipo: 'error' });
      return;
    }
    if (resultado?.error) setMensaje({ texto: resultado.error, tipo: 'error' });
  };

  useEffect(() => {
    if (window.location.hash.includes('type=recovery')) {
      sessionStorage.setItem(CLAVE_RECUPERACION, '1');
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  const manejarLogin = async (e) => {
    e.preventDefault();
    setCargando(true);
    setMensaje({ texto: '', tipo: '' });
    
    if (!navigator.onLine) {
      setCargando(false);
      return setMensaje({ texto: '⚠️ Sin conexión a internet. El inicio de sesión requiere internet para validar tus credenciales en el servidor. Si ya tenías sesión abierta en este equipo, simplemente recarga para trabajar con la bóveda local.', tipo: 'warning' });
    }
    
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    } catch (error) {
      const textoError = String(error?.message || '').toLowerCase();
      const esErrorRed = textoError.includes('fetch') || textoError.includes('network');
      if (esErrorRed) {
        setMensaje({ texto: 'Se perdió la conexión durante el inicio de sesión. Revisa tu internet e intenta de nuevo.', tipo: 'warning' });
      } else {
        setMensaje({ texto: 'Credenciales incorrectas. Verifica tu correo o contraseña.', tipo: 'error' });
      }
    } finally {
      setCargando(false);
    }
  };

  const recuperarContrasena = async (e) => {
    e.preventDefault();
    if (!email) {
      setMensaje({ texto: 'Por favor, ingresa tu correo para enviarte el enlace.', tipo: 'warning' });
      return;
    }
    
    if (!navigator.onLine) {
      return setMensaje({ texto: '⚠️ Sin conexión a internet. El enlace de recuperación se envía por correo electrónico. Reconéctate e intenta de nuevo.', tipo: 'warning' });
    }
    
    setCargando(true);
    setMensaje({ texto: '', tipo: '' });
    
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin, 
      });
      if (error) throw error;
      
      setMensaje({ texto: '¡Listo! Revisa tu bandeja de entrada o correo no deseado para crear tu nueva clave.', tipo: 'success' });
      
      setTimeout(() => {
        setModoRecuperar(false);
        setMensaje({ texto: '', tipo: '' });
      }, 5000);
      
    } catch (error) {
      console.error("Error en recuperación:", error);
      const textoError = String(error?.message || '').toLowerCase();
      
      if (textoError.includes('fetch') || textoError.includes('network')) {
        setMensaje({ texto: 'Se perdió la conexión. Revisa tu internet e intenta de nuevo.', tipo: 'warning' });
      } else if (textoError.includes('rate') || textoError.includes('limit')) {
        setMensaje({ texto: 'Por seguridad, solo se puede solicitar el enlace periódicamente. Espera unos minutos e intenta de nuevo.', tipo: 'warning' });
      } else {
        setMensaje({ texto: 'Error: ' + (error?.message || 'No se pudo procesar la solicitud'), tipo: 'error' });
      }
    } finally {
      setCargando(false);
    }
  };

  const guardarNuevaClave = async (e) => {
    e.preventDefault();
    if (nuevaClave.length < 6) {
      return setMensaje({ texto: 'La contraseña debe tener al menos 6 caracteres.', tipo: 'warning' });
    }
    if (nuevaClave !== confirmarClave) {
      return setMensaje({ texto: 'Las contraseñas no coinciden.', tipo: 'warning' });
    }
    
    setCargando(true);
    setMensaje({ texto: '', tipo: '' });
    
    try {
      const { error } = await supabase.auth.updateUser({ password: nuevaClave });
      if (error) throw error;
      
      sessionStorage.removeItem('vermas_cambio_clave');
      setMensaje({ texto: '¡Contraseña actualizada! Entrando al sistema...', tipo: 'success' });
      
      setTimeout(() => window.location.reload(), 1500);
    } catch (error) {
      setMensaje({ texto: 'Error al actualizar: ' + error.message, tipo: 'error' });
    } finally {
      setCargando(false);
    }
  };

  return (
    <main id="contenido" className="min-h-screen flex items-center justify-center bg-[#eef4f5] p-4 sm:p-6 relative">
      <SelectorPropuestasDiseno flotante />
      <div className="bg-white rounded-3xl shadow-[0_24px_60px_-15px_rgba(15,118,110,0.14)] w-full max-w-5xl overflow-hidden grid grid-cols-1 lg:grid-cols-2 border border-teal-900/10">
        {/* Columna izquierda: formulario */}
        <div className="p-6 sm:p-11 flex flex-col justify-center">
          <div className="mb-6 sm:mb-8">
            <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-teal-50/90 border border-teal-200/80 text-teal-800 text-xs font-extrabold tracking-wide mb-4">
              <IconoMarca className="w-5 h-5 text-teal-700" />
              <span>VER+ ÓPTICA</span>
              <span className="text-teal-400">•</span>
              <span className="text-teal-700 font-bold">Suite Clínica</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              {modoNuevaClave ? 'Crear Nueva Contraseña' : modoRecuperar ? 'Recuperación de Acceso' : 'Bienvenido a tu consulta'}
            </h1>
            <p className="text-slate-600 font-medium text-xs sm:text-sm mt-1.5 leading-relaxed">
              {modoNuevaClave
                ? 'Define tu nueva clave segura para continuar.'
                : modoRecuperar
                ? 'Te enviaremos un enlace a tu correo para restablecer tu clave.'
                : 'Ingresa tus credenciales para gestionar pacientes, taller y punto de venta.'}
            </p>
          </div>

          {mensaje.texto && (
            <div className={`p-3.5 sm:p-4 rounded-xl mb-6 text-xs sm:text-sm font-bold text-center ${
              mensaje.tipo === 'error' ? 'bg-red-50 text-red-700 border border-red-200' :
              mensaje.tipo === 'warning' ? 'bg-amber-50 text-amber-800 border border-amber-200' :
              'bg-emerald-50 text-emerald-800 border border-emerald-200'
            }`}>
              {mensaje.texto}
            </div>
          )}

          {modoNuevaClave ? (
            <form onSubmit={guardarNuevaClave} className="space-y-4 sm:space-y-5">
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label htmlFor="nueva-clave" className="block text-xs sm:text-sm font-bold text-slate-800">Nueva Contraseña</label>
                  <button
                    type="button"
                    onClick={() => setVerNuevaClave(v => !v)}
                    aria-pressed={verNuevaClave}
                    title={verNuevaClave ? 'Ocultar las contraseñas' : 'Mostrar las contraseñas'}
                    className="text-xs text-teal-700 hover:text-teal-900 font-bold transition-colors py-1"
                  >
                    {verNuevaClave ? 'Ocultar contraseñas' : 'Ver contraseñas'}
                  </button>
                </div>
                <input
                  id="nueva-clave"
                  type={verNuevaClave ? 'text' : 'password'}
                  value={nuevaClave}
                  onChange={(e) => setNuevaClave(e.target.value)}
                  className="w-full p-2.5 sm:p-3 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50 focus:bg-white transition-all font-semibold text-slate-900 text-sm"
                  placeholder="Mínimo 6 caracteres"
                  required
                />
              </div>
              <div>
                <label htmlFor="confirmar-clave" className="block text-xs sm:text-sm font-bold text-slate-800 mb-1">Confirmar Contraseña</label>
                <input
                  id="confirmar-clave"
                  type={verNuevaClave ? 'text' : 'password'}
                  value={confirmarClave}
                  onChange={(e) => setConfirmarClave(e.target.value)}
                  className="w-full p-2.5 sm:p-3 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50 focus:bg-white transition-all font-semibold text-slate-900 text-sm"
                  placeholder="Repite la nueva contraseña"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={cargando}
                className={`w-full p-3 rounded-xl font-black text-white shadow-md transition-all text-sm sm:text-base ${cargando ? 'bg-slate-400 cursor-not-allowed' : 'bg-slate-900 hover:bg-slate-800 active:scale-95'}`}
              >
                {cargando ? 'Guardando...' : '🔐 Guardar Nueva Contraseña'}
              </button>
            </form>
          ) : (
            <form onSubmit={modoRecuperar ? recuperarContrasena : manejarLogin} className="space-y-4 sm:space-y-5">
              <div>
                <label htmlFor="login-email" className="block text-xs sm:text-sm font-bold text-slate-800 mb-1">Correo Electrónico</label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value.toLowerCase())}
                  className="w-full p-2.5 sm:p-3 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50 focus:bg-white transition-all font-semibold text-slate-900 text-sm"
                  placeholder="tu@correo.com"
                  required
                />
              </div>

              {!modoRecuperar && (
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label htmlFor="login-password" className="block text-xs sm:text-sm font-bold text-slate-800">Contraseña</label>
                    <button
                      type="button"
                      onClick={() => { setModoRecuperar(true); setMensaje({ texto: '', tipo: '' }); }}
                      className="text-xs text-teal-700 hover:text-teal-900 font-bold transition-colors py-1"
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={verPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full p-2.5 sm:p-3 pr-16 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50 focus:bg-white transition-all font-semibold text-slate-900 text-sm"
                      placeholder="••••••••"
                      required={!modoRecuperar}
                    />
                    <button
                      type="button"
                      onClick={() => setVerPassword(v => !v)}
                      aria-pressed={verPassword}
                      title={verPassword ? 'Ocultar la contraseña' : 'Mostrar la contraseña'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 h-8 px-2.5 rounded-lg text-[11px] font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-colors"
                    >
                      {verPassword ? 'Ocultar' : 'Ver'}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={cargando}
                className={`w-full p-3.5 rounded-xl font-black text-white shadow-md transition-all text-sm sm:text-base ${cargando ? 'bg-slate-400 cursor-not-allowed' : modoRecuperar ? 'bg-amber-700 hover:bg-amber-800 active:scale-95' : 'bg-teal-700 hover:bg-teal-800 shadow-teal-900/15 active:scale-95'}`}
              >
                {cargando ? 'Procesando...' : modoRecuperar ? 'Enviar Enlace de Recuperación' : 'Ingresar al Sistema'}
              </button>
            </form>
          )}

          {modoRecuperar && !modoNuevaClave && (
            <div className="mt-5 text-center">
              <button
                type="button"
                onClick={() => { setModoRecuperar(false); setMensaje({ texto: '', tipo: '' }); }}
                className="text-xs sm:text-sm font-bold text-slate-600 hover:text-slate-900 transition-colors py-1"
              >
                🔙 Volver al inicio de sesión
              </button>
            </div>
          )}

          {dispositivo?.enrolado && !modoNuevaClave && (
            <div className="mt-6 pt-6 border-t border-dashed border-slate-300">
              <p className="text-center text-xs text-slate-600 font-medium mb-3">
                ¿Sin internet? Entra con el PIN configurado en este dispositivo.
              </p>
              <form onSubmit={manejarDesbloqueoLocal} className="space-y-2">
                <input
                  id="pin-local"
                  aria-label="PIN de acceso sin conexión, de 4 a 8 dígitos"
                  type={verPin ? 'text' : 'password'}
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={8}
                  value={pinLocal}
                  onChange={(e) => setPinLocal(e.target.value.replace(/\D/g, ''))}
                  placeholder="PIN de 4 a 8 dígitos"
                  className="w-full p-2.5 sm:p-3 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50 text-center tracking-[0.4em] font-bold text-slate-900 text-sm"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={desbloqueando || pinLocal.length < 4}
                    className="flex-1 py-2.5 rounded-xl font-bold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 transition-colors text-xs sm:text-sm"
                  >
                    {desbloqueando ? 'Abriendo…' : 'Entrar sin conexión'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setVerPin(v => !v)}
                    className="px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors"
                  >
                    {verPin ? 'Ocultar' : 'Ver'}
                  </button>
                </div>
              </form>
              <p className="text-[11px] text-slate-500 text-center mt-2 font-medium">
                Solo abre los datos guardados en este equipo. No accede al servidor.
              </p>
            </div>
          )}
        </div>

        {/* Columna derecha: panel informativo Clínico Moderno */}
        <div className="hidden lg:flex flex-col justify-between p-11 bg-gradient-to-br from-teal-950 via-teal-900 to-slate-900 text-white relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-emerald-400/10 blur-3xl"
          />
          <div className="relative z-10">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-extrabold uppercase tracking-widest text-teal-200 mb-4">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              Arquitectura Clínica y Óptica
            </span>
            <h2 className="text-3xl font-black leading-tight mb-3 tracking-tight">
              Precisión optométrica y control comercial unificados.
            </h2>
            <p className="text-teal-100/85 text-sm leading-relaxed">
              Expediente refractivo completo, asistente óptico en punto de venta, trazabilidad de taller, seguimiento anual por WhatsApp y operación continua sin conexión.
            </p>
          </div>

          <div className="relative z-10 grid grid-cols-2 gap-3.5 my-8">
            {[
              { Icono: IconoClinica, titulo: 'Gabinete Clínico', desc: 'Refracción, queratometría, optotipos y evolución' },
              { Icono: IconoPedidos, titulo: 'POS y Asistente Óptico', desc: 'Sugerencia por dioptría, combos y cobros' },
              { Icono: IconoInventario, titulo: 'Taller e Inventario', desc: 'Órdenes de montaje, entregas y rotación' },
              { Icono: IconoRecall, titulo: 'Recall y Offline Seguro', desc: 'Recordatorios WhatsApp y bóveda local' },
            ].map((mod) => {
              const IconoMod = mod.Icono;
              return (
                <div key={mod.titulo} className="bg-white/[0.08] backdrop-blur-xs border border-white/10 rounded-2xl p-4 space-y-1.5">
                  <div className="w-8 h-8 rounded-xl bg-teal-400/15 border border-teal-300/20 flex items-center justify-center text-teal-200">
                    <IconoMod className="w-4 h-4" />
                  </div>
                  <p className="text-xs font-black text-white pt-0.5">{mod.titulo}</p>
                  <p className="text-[11px] text-teal-100/75 leading-snug">{mod.desc}</p>
                </div>
              );
            })}
          </div>

          <div className="relative z-10 flex items-center justify-between text-xs text-teal-200/70 font-semibold pt-3 border-t border-white/10">
            <span>VER+ ÓPTICA</span>
            <span>Sincronización cifrada multi-equipo</span>
          </div>
        </div>
      </div>
    </main>
  );
}
