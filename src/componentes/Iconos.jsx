const IconoBase = ({ children, className = 'w-4 h-4 shrink-0', ...props }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
    {...props}
  >
    {children}
  </svg>
);

export const IconoInicio = (p) => (
  <IconoBase {...p}><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></IconoBase>
);
export const IconoPedidos = (p) => (
  <IconoBase {...p}><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" /><line x1="3" y1="6" x2="21" y2="6" /><path d="M16 10a4 4 0 0 1-8 0" /></IconoBase>
);
export const IconoCaja = (p) => (
  <IconoBase {...p}><rect x="2" y="5" width="20" height="14" rx="2" /><line x1="2" y1="10" x2="22" y2="10" /><circle cx="16" cy="14.5" r="1.2" /></IconoBase>
);
export const IconoAgenda = (p) => (
  <IconoBase {...p}><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></IconoBase>
);
export const IconoHistorial = (p) => (
  <IconoBase {...p}><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><rect x="8" y="2" width="8" height="4" rx="1" /><line x1="8" y1="11" x2="16" y2="11" /><line x1="8" y1="15" x2="13" y2="15" /></IconoBase>
);
export const IconoClinica = (p) => (
  <IconoBase {...p}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></IconoBase>
);
export const IconoInventario = (p) => (
  <IconoBase {...p}><circle cx="6.5" cy="14" r="3.5" /><circle cx="17.5" cy="14" r="3.5" /><path d="M10 14h4" /><path d="M3 14l2-6h2" /><path d="M21 14l-2-6h-2" /></IconoBase>
);
export const IconoTarifario = (p) => (
  <IconoBase {...p}><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" /><line x1="7" y1="7" x2="7.01" y2="7" /></IconoBase>
);
export const IconoAplicaciones = (p) => (
  <IconoBase {...p}><rect x="4" y="2" width="16" height="20" rx="2" /><line x1="8" y1="6" x2="16" y2="6" /><line x1="8" y1="10" x2="10" y2="10" /><line x1="14" y1="10" x2="16" y2="10" /><line x1="8" y1="14" x2="10" y2="14" /><line x1="14" y1="14" x2="16" y2="14" /><line x1="8" y1="18" x2="16" y2="18" /></IconoBase>
);
export const IconoSalir = (p) => (
  <IconoBase {...p}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></IconoBase>
);
export const IconoBuscar = (p) => (
  <IconoBase {...p}><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></IconoBase>
);
export const IconoDescargar = (p) => (
  <IconoBase {...p}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></IconoBase>
);
export const IconoMas = (p) => (
  <IconoBase {...p}><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></IconoBase>
);
export const IconoImprimir = (p) => (
  <IconoBase {...p}><polyline points="6 9 6 2 18 2 18 9" /><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><rect x="6" y="14" width="12" height="8" /></IconoBase>
);
export const IconoEditar = (p) => (
  <IconoBase {...p}><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" /></IconoBase>
);
export const IconoBorrar = (p) => (
  <IconoBase {...p}><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6" /><path d="M14 11v6" /></IconoBase>
);
export const IconoMarca = ({ className = 'w-6 h-6 shrink-0', ...props }) => (
  <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true" {...props}>
    <rect x="2" y="2" width="24" height="24" rx="7" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.8" />
    <path d="M6.2 14C8.1 10.1 10.9 8.2 14 8.2C17.1 8.2 19.9 10.1 21.8 14C19.9 17.9 17.1 19.8 14 19.8C10.9 19.8 8.1 17.9 6.2 14Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M14 11.4V16.6M11.4 14H16.6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);
export const IconoLaboratorio = (p) => (
  <IconoBase {...p}><path d="M9 3h6" /><path d="M10 3v5.4l-4.6 7.8A2 2 0 0 0 7.1 19h9.8a2 2 0 0 0 1.7-2.8L14 8.4V3" /><path d="M8 14h8" /></IconoBase>
);
export const IconoEntregas = (p) => (
  <IconoBase {...p}><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" /><path d="m3.3 7 8.7 5 8.7-5" /><path d="M12 22V12" /><path d="m15.5 15.5 1.5 1.5 3-3" /></IconoBase>
);
export const IconoServicios = (p) => (
  <IconoBase {...p}><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" /><path d="M9 8h6" /><path d="M9 12h6" /><path d="M9 16h4" /></IconoBase>
);
export const IconoExamenDia = (p) => (
  <IconoBase {...p}><path d="M3 12h4l2.5-6 4 12 2.5-6H21" /></IconoBase>
);
export const IconoOptotipos = (p) => (
  <IconoBase {...p}><rect x="3" y="3" width="18" height="14" rx="2" /><path d="M10 7h4M10 10h3M10 13h4M10 7v6" /><path d="M8 21h8M12 17v4" /></IconoBase>
);
export const IconoRecall = (p) => (
  <IconoBase {...p}><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" /><path d="M9.5 12l1.8 1.8 3.5-3.6" /></IconoBase>
);
export const IconoColapsar = ({ colapsado = false, ...p }) => (
  <IconoBase {...p}>
    <rect x="3" y="3" width="18" height="18" rx="2.5" />
    <line x1="9" y1="3" x2="9" y2="21" />
    {colapsado ? <polyline points="13 9 16 12 13 15" /> : <polyline points="15 9 12 12 15 15" />}
  </IconoBase>
);
export const IconoChispa = (p) => (
  <IconoBase {...p}><path d="m12 3 1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z" /><path d="m19 16 .9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1z" /></IconoBase>
);
