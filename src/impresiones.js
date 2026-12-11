import { safeString, safeNum, calcularCerca, generarDiagnosticos } from './utilidades';
import { esc } from './escape';
import { calcularTotal, calcularSaldo, calcularMontoDescuento } from './reglas';
import { mostrarAviso } from './avisos';

const txt = valor => esc(safeString(valor));
const env = (typeof import.meta !== 'undefined' && import.meta.env) ? import.meta.env : {};
const OPTOMETRA_NOMBRE = safeString(env.VITE_OPTOMETRA_NOMBRE).trim() || 'Darwin Xavier Celi';
const OPTOMETRA_REGISTRO = safeString(env.VITE_OPTOMETRA_REGISTRO).trim() || 'Optómetra | Reg. 2250-2024-8005219';
const pvpFixed = val => Number(val || 0).toFixed(2);

const LOGO_MARCA_SVG = `<svg width="30" height="30" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="1.5" y="1.5" width="25" height="25" rx="7" fill="#f0fdfa" stroke="#0f766e" stroke-width="1.8"/><path d="M6.2 14C8.1 10.1 10.9 8.2 14 8.2C17.1 8.2 19.9 10.1 21.8 14C19.9 17.9 17.1 19.8 14 19.8C10.9 19.8 8.1 17.9 6.2 14Z" stroke="#0f766e" stroke-width="1.8" stroke-linejoin="round"/><path d="M14 11.4V16.6M11.4 14H16.6" stroke="#0f766e" stroke-width="2" stroke-linecap="round"/></svg>`;

const ESPERA_MAX_SIN_LOAD_MS = 2500;

const alCargar = (win, fn) => {
  let salvavidas = null;
  const imprimir = () => {
    try { fn(); } catch (e) { console.error(e); }
    if (salvavidas !== null) { clearTimeout(salvavidas); salvavidas = null; }
  };
  try {
    if (win.document.readyState === 'complete') { imprimir(); return; }
    win.addEventListener('load', imprimir, { once: true });
    salvavidas = setTimeout(() => {
      console.warn('[impresion] La ventana no terminó de cargar a tiempo; se imprime igualmente.');
      imprimir();
    }, ESPERA_MAX_SIN_LOAD_MS);
  } catch (e) { console.error(e); }
};

export const imprimirInforme = (item) => {
  try {
    const diagnosticos = generarDiagnosticos(item).join(' - ') || 'Evaluación Optométrica Regular';
    const win = window.open('', '_blank');
    if (!win) {
      mostrarAviso('El navegador bloqueó la ventana de impresión. Habilita las ventanas emergentes para continuar.', 'warning');
      return;
    }

    win.document.write(`
      <!DOCTYPE html>
      <html translate="no">
        <head>
          <meta charset="utf-8">
          <title>Informe - ${txt(item?.nombre || 'Paciente')}</title>
          <style>
            @page { 
              size: A4 portrait; 
              margin: 12mm 15mm 10mm 15mm; 
            }
            * { box-sizing: border-box; }
            html, body {
              height: 100%;
              margin: 0;
              padding: 0;
            }
            body { 
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; 
              color: #1e293b; 
              font-size: 11px; 
              line-height: 1.35;
              display: flex;
              flex-direction: column;
              justify-content: space-between;
              min-height: 98vh;
            }
            .content-wrapper {
              flex: 1;
              display: flex;
              flex-direction: column;
              justify-content: space-between;
            }
            .header { 
              display: flex;
              justify-content: space-between;
              align-items: center;
              border-bottom: 2.5px solid #0f766e; 
              padding-bottom: 10px; 
              margin-bottom: 14px; 
            }
            .brand { display: flex; align-items: center; gap: 10px; }
            .header h1 { 
              color: #0f766e; 
              margin: 0; 
              font-size: 20px; 
              letter-spacing: 1.2px;
              font-weight: 900;
            }
            .brand-sub { margin: 1px 0 0; font-size: 9.5px; color: #475569; font-weight: 600; letter-spacing: 0.4px; }
            .doc-badge {
              background: #f0fdfa;
              border: 1px solid #99f6e4;
              color: #0f766e;
              padding: 5px 11px;
              border-radius: 8px;
              font-size: 10.5px;
              text-transform: uppercase;
              letter-spacing: 1px;
              font-weight: 800;
            }
            .info-card {
              display: grid;
              grid-template-columns: 2fr 1.1fr 1fr;
              gap: 10px;
              background-color: #f8fafc;
              border: 1px solid #cbd5e1;
              border-left: 4px solid #0f766e;
              border-radius: 8px;
              padding: 9px 13px;
              margin-bottom: 13px;
            }
            .info-item strong { color: #0f766e; display: block; font-size: 9px; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 2px; }
            .info-item span { font-weight: 800; color: #0f172a; font-size: 11.5px; }
            
            .section { margin-bottom: 12px; page-break-inside: avoid; }
            .section h3 { 
              color: #0f766e; 
              border-bottom: 1px solid #e2e8f0; 
              padding-bottom: 3px; 
              margin: 0 0 6px 0; 
              font-size: 10.5px;
              text-transform: uppercase;
              letter-spacing: 0.7px;
              font-weight: 800;
            }
            table { width: 100%; border-collapse: collapse; text-align: center; font-size: 11px; font-variant-numeric: tabular-nums; }
            th, td { border: 1px solid #cbd5e1; padding: 5.5px 6px; }
            th { background-color: #f1f5f9; color: #334155; font-weight: 800; font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.3px; }
            td strong { color: #0f766e; }
            
            .text-box { 
              background: #f8fafc; 
              padding: 7px 10px; 
              border: 1px solid #cbd5e1; 
              font-size: 11px; 
              border-radius: 5px; 
              font-weight: 700;
              color: #0f172a;
            }
            .recs-box {
              background: #fafaf9;
              border: 1px solid #e2e8f0;
              border-radius: 5px;
              padding: 7px 10px;
              font-size: 10.5px;
              color: #334155;
              line-height: 1.45;
            }
            .nota-importante {
              font-size: 9px;
              color: #64748b;
              text-align: justify;
              line-height: 1.3;
              margin-top: 6px;
            }

            .firma-area {
              margin-top: 18px;
              padding-top: 55px;
              text-align: center;
              page-break-inside: avoid;
            }
            .firma-line { 
              border-top: 1.5px solid #334155; 
              width: 250px; 
              margin: 0 auto; 
              padding-top: 5px; 
              font-weight: 800; 
              font-size: 12px; 
              color: #0f172a;
              text-transform: uppercase;
              letter-spacing: 0.5px;
            }
            .firma-sub { 
              margin: 2px 0 0; 
              font-size: 10px; 
              color: #475569; 
              font-weight: 600;
            }
          </style>
        </head>
        <body>
          <div class="content-wrapper">
            <div>
              <div class="header">
                <div class="brand">
                  ${LOGO_MARCA_SVG}
                  <div>
                    <h1>VER+ ÓPTICA</h1>
                    <p class="brand-sub">Salud Visual, Optometría y Contactología</p>
                  </div>
                </div>
                <div class="doc-badge">Informe Optométrico</div>
              </div>
              
              <div class="info-card">
                <div class="info-item">
                  <strong>Nombre del Paciente</strong>
                  <span>${txt(item?.nombre) || '-'}</span>
                </div>
                <div class="info-item">
                  <strong>Cédula de Identidad</strong>
                  <span>${txt(item?.cedula) || '-'}</span>
                </div>
                <div class="info-item">
                  <strong>Fecha de Examen</strong>
                  <span>${txt(item?.fecha) || '-'}</span>
                </div>
              </div>

              <div class="section">
                <h3>Lensometría (RX Anterior)</h3>
                <table>
                  <tr><th>Ojo</th><th>Esfera</th><th>Cilindro</th><th>Eje</th><th>Add</th><th>A.V.L</th><th>A.V.C</th></tr>
                  <tr><td><strong>OD</strong></td><td>${txt(item?.lenso_esf_od) || '-'}</td><td>${txt(item?.lenso_cil_od) || '-'}</td><td>${txt(item?.lenso_eje_od) || '-'}</td><td>${txt(item?.lenso_add_od) || '-'}</td><td>${txt(item?.lenso_avl_od) || '-'}</td><td>${txt(item?.lenso_avc_od) || '-'}</td></tr>
                  <tr><td><strong>OI</strong></td><td>${txt(item?.lenso_esf_oi) || '-'}</td><td>${txt(item?.lenso_cil_oi) || '-'}</td><td>${txt(item?.lenso_eje_oi) || '-'}</td><td>${txt(item?.lenso_add_oi) || '-'}</td><td>${txt(item?.lenso_avl_oi) || '-'}</td><td>${txt(item?.lenso_avc_oi) || '-'}</td></tr>
                </table>
              </div>

              <div class="section">
                <h3>Agudeza Visual (Sin Corrección)</h3>
                <table>
                  <tr><th>Ojo</th><th>A.V.S.L (Lejos)</th><th>A.V.S.C (Cerca)</th></tr>
                  <tr><td><strong>OD</strong></td><td>${txt(item?.avsl_od) || '-'}</td><td>${txt(item?.avsc_od) || '-'}</td></tr>
                  <tr><td><strong>OI</strong></td><td>${txt(item?.avsl_oi) || '-'}</td><td>${txt(item?.avsc_oi) || '-'}</td></tr>
                </table>
              </div>

              <div class="section">
                <h3>Refracción Final Prescrita</h3>
                <table>
                  <tr><th>Ojo</th><th>Esfera</th><th>Cilindro</th><th>Eje</th><th>Add</th><th>DNP</th><th>Cerca (Add)</th><th>A.V.C.L</th><th>A.V.C.C</th></tr>
                  <tr><td><strong>OD</strong></td><td>${txt(item?.esfera_od) || '-'}</td><td>${txt(item?.cilindro_od) || '-'}</td><td>${txt(item?.eje_od) || '-'}</td><td>${txt(item?.adicion_od) || '-'}</td><td>${txt(item?.dnp_od) || '-'}</td><td>${txt(calcularCerca(item?.esfera_od, item?.adicion_od)) || '-'}</td><td>${txt(item?.avcl_od) || '-'}</td><td>${txt(item?.avcc_od) || '-'}</td></tr>
                  <tr><td><strong>OI</strong></td><td>${txt(item?.esfera_oi) || '-'}</td><td>${txt(item?.cilindro_oi) || '-'}</td><td>${txt(item?.eje_oi) || '-'}</td><td>${txt(item?.adicion_oi) || '-'}</td><td>${txt(item?.dnp_oi) || '-'}</td><td>${txt(calcularCerca(item?.esfera_oi, item?.adicion_oi)) || '-'}</td><td>${txt(item?.avcl_oi) || '-'}</td><td>${txt(item?.avcc_oi) || '-'}</td></tr>
                </table>
              </div>

              <div class="section">
                <h3>Diagnóstico</h3>
                <div class="text-box">${txt(diagnosticos)}</div>
              </div>

              <div class="section">
                <h3>Recomendaciones y Conclusiones</h3>
                <div class="recs-box">
                  Utilizar la corrección óptica prescrita, de acuerdo con la fórmula indicada en el presente informe.<br>
                  Incluir tratamientos de lentes como Antirreflejo y Protección UV.<br>
                  Uso de Lágrimas Artificiales sin conservantes cada 4/6 H.<br><br>
                  La fórmula óptica consignada corresponde al estado refractivo del paciente al momento de la evaluación. Se aconseja realizar controles periódicos.
                </div>
                <div class="nota-importante">
                  <strong>Nota Importante:</strong> Se recomienda verificar las medidas de la refracción final al momento de la elaboración de los lentes para garantizar la precisión y la adaptación visual del paciente. Se expide el presente documento a solicitud del interesado, para los fines pertinentes.
                </div>
              </div>
            </div>

            <div class="firma-area">
              <div class="firma-line">${txt(OPTOMETRA_NOMBRE)}</div>
              <p class="firma-sub">${txt(OPTOMETRA_REGISTRO)}</p>
            </div>
          </div>
        </body>
      </html>
    `);
    win.document.close();
    alCargar(win, () => win.print());
  } catch(e) { console.error(e); }
};

export const imprimirRecetaSimple = (item) => {
  try {
    const win = window.open('', '_blank');
    if (!win) {
      mostrarAviso('El navegador bloqueó la ventana de impresión. Habilita las ventanas emergentes para continuar.', 'warning');
      return;
    }

    win.document.write(`
      <!DOCTYPE html>
      <html translate="no">
        <head>
          <meta charset="utf-8">
          <title>Receta - ${txt(item?.nombre || 'Paciente')}</title>
          <style>
            @page { size: A5 landscape; margin: 8mm 12mm; }
            * { box-sizing: border-box; }
            body { 
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; 
              color: #1e293b; 
              margin: 0; 
              padding: 10px 20px; 
              font-size: 12px; 
            }
            .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0f766e; padding-bottom: 8px; margin-bottom: 12px; }
            .brand { display: flex; align-items: center; gap: 8px; }
            .header h1 { margin: 0; font-size: 20px; font-weight: 900; letter-spacing: 1.2px; color: #0f766e; }
            .brand-sub { margin: 1px 0 0; font-size: 9px; color: #64748b; font-weight: 600; }
            .title { background: #f0fdfa; border: 1px solid #99f6e4; color: #0f766e; padding: 4px 10px; border-radius: 6px; text-transform: uppercase; letter-spacing: 1px; font-size: 10px; font-weight: 800; }
            .meta { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 12px; font-size: 11px; background: #f8fafc; border: 1px solid #cbd5e1; border-left: 3.5px solid #0f766e; border-radius: 6px; padding: 7px 12px; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 14px; text-align: center; font-variant-numeric: tabular-nums; }
            th, td { border: 1px solid #cbd5e1; padding: 7px 10px; font-size: 13px; }
            th { background-color: #f1f5f9; font-weight: 800; font-size: 10px; text-transform: uppercase; color: #334155; letter-spacing: 0.4px; }
            .bold { font-weight: 800; font-size: 13.5px; color: #0f172a; }
            .label { font-weight: 800; color: #0f766e; }
            .firma { margin-top: 22px; text-align: center; }
            .firma-line { border-top: 1.5px solid #334155; width: 210px; margin: 0 auto; padding-top: 4px; font-weight: 800; font-size: 11px; color: #0f172a; }
            .firma-reg { margin: 1px 0 0; font-size: 9.5px; color: #64748b; font-weight: 600; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="brand">
              ${LOGO_MARCA_SVG}
              <div>
                <h1>VER+ ÓPTICA</h1>
                <p class="brand-sub">Fórmula Optométrica Prescrita</p>
              </div>
            </div>
            <div class="title">Receta Oftálmica</div>
          </div>
          <div class="meta">
            <div><strong>Paciente:</strong> ${txt(item?.nombre || '-')}</div>
            ${item?.cedula ? `<div><strong>Cédula:</strong> ${txt(item.cedula)}</div>` : ''}
            <div><strong>Fecha:</strong> ${txt(item?.fecha || '-')}</div>
          </div>
          <table>
            <tr><th style="width: 20%;">Ojo</th><th>Esfera</th><th>Cilindro</th><th>Eje</th><th>Adición</th><th>DNP (mm)</th></tr>
            <tr><td class="label">OD (Derecho)</td><td class="bold">${txt(item?.esfera_od) || '-'}</td><td class="bold">${txt(item?.cilindro_od) || '-'}</td><td class="bold">${txt(item?.eje_od) || '-'}</td><td class="bold">${txt(item?.adicion_od) || '-'}</td><td class="bold">${txt(item?.dnp_od) || '-'}</td></tr>
            <tr><td class="label">OI (Izquierdo)</td><td class="bold">${txt(item?.esfera_oi) || '-'}</td><td class="bold">${txt(item?.cilindro_oi) || '-'}</td><td class="bold">${txt(item?.eje_oi) || '-'}</td><td class="bold">${txt(item?.adicion_oi) || '-'}</td><td class="bold">${txt(item?.dnp_oi) || '-'}</td></tr>
          </table>
          <div class="firma">
            <div class="firma-line">${txt(OPTOMETRA_NOMBRE)}</div>
            <p class="firma-reg">${txt(OPTOMETRA_REGISTRO)}</p>
          </div>
        </body>
      </html>
    `);
    win.document.close();
    alCargar(win, () => win.print());
  } catch(e) { console.error(e); }
};

export const imprimirOrdenTrabajo = (item) => {
  try {
    const win = window.open('', '_blank');
    if (!win) {
      mostrarAviso('El navegador bloqueó la ventana de impresión. Habilita las ventanas emergentes para continuar.', 'warning');
      return;
    }
    
    let tratList = [];
    if (item?.tratam_ninguno === 'SI') tratList.push('NINGUNO / BLANCO');
    if (item?.tratam_ar === 'SI') tratList.push('Antirreflejo Verde');
    if (item?.tratam_ar_azul === 'SI') tratList.push('Antirreflejo Azul');
    if (item?.tratam_azul === 'SI') tratList.push('Filtro Azul');
    if (item?.tratam_foto === 'SI') tratList.push(`Fotocromático ${item?.tratam_foto_nota ? '(' + txt(item.tratam_foto_nota) + ')' : ''}`);
    if (item?.tratam_trans === 'SI') tratList.push(`Transition ${item?.tratam_trans_nota ? '(' + txt(item.tratam_trans_nota) + ')' : ''}`);
    if (item?.tratam_tinturado === 'SI') tratList.push(`Tinturado ${item?.tratam_tinturado_nota ? '(' + txt(item.tratam_tinturado_nota) + ')' : ''}`);

    const tratHTML = tratList.length > 0 
        ? tratList.map(t => `<span class="tag-item">${t}</span>`).join('') 
        : `<span style="color: #64748b; font-style: italic;">Ninguno especificado</span>`;

    win.document.write(`
      <!DOCTYPE html>
      <html translate="no">
        <head>
          <meta charset="utf-8">
          <title>Orden Laboratorio - ${txt(item?.nombre || 'Paciente')}</title>
          <style>
            @page { size: A4 portrait; margin: 8mm 12mm; }
            * { box-sizing: border-box; }
            body { 
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; 
              color: #0f172a; 
              margin: 0; 
              padding: 0; 
              font-size: 11px; 
              line-height: 1.35;
            }
            .header { 
              display: flex; 
              justify-content: space-between; 
              align-items: center; 
              border-bottom: 2.5px solid #0f766e; 
              padding-bottom: 8px; 
              margin-bottom: 12px; 
            }
            .brand { display: flex; align-items: center; gap: 9px; }
            .header h1 { margin: 0; font-size: 18px; font-weight: 900; letter-spacing: 1px; color: #0f766e; }
            .header p { margin: 1px 0 0; font-size: 10px; font-weight: 700; text-transform: uppercase; color: #475569; }
            .folio-box { background: #f0fdfa; border: 1px solid #99f6e4; color: #0f766e; padding: 4px 10px; border-radius: 6px; font-weight: 800; font-size: 10.5px; }
            .row { display: flex; gap: 12px; margin-bottom: 10px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 7px; padding: 7px 11px; }
            .field { flex: 1; display: flex; gap: 5px; align-items: baseline; }
            .label { font-weight: 700; color: #0f766e; font-size: 10px; text-transform: uppercase; }
            .value { font-weight: 800; font-size: 12px; color: #0f172a; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 12px; text-align: center; font-variant-numeric: tabular-nums; }
            th, td { border: 1px solid #94a3b8; padding: 5.5px; }
            th { background-color: #f1f5f9; font-size: 10px; font-weight: 800; text-transform: uppercase; color: #1e293b; }
            td { font-weight: 800; font-size: 12.5px; }
            .section-title { font-weight: 800; margin: 10px 0 4px 0; font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; color: #0f766e; }
            .grid-opciones { display: flex; align-items: flex-start; margin-bottom: 7px; gap: 10px; }
            .grid-opciones .section-title { width: 140px; margin: 0; flex-shrink: 0; }
            .box-group { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; }
            .tag-item { background: #f0fdfa; border: 1px solid #99f6e4; color: #0f766e; border-radius: 5px; padding: 2px 7px; font-weight: 800; font-size: 10.5px; }
            .obs-box { border: 1px solid #94a3b8; background: #f8fafc; border-radius: 6px; min-height: 44px; width: 100%; margin-top: 4px; padding: 7px 9px; font-weight: 700; font-size: 11.5px; }
            .footer-contacto { text-align: center; font-size: 10px; color: #334155; margin-top: 22px; border-top: 1.5px solid #cbd5e1; padding-top: 6px; font-weight: 800; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="brand">
              ${LOGO_MARCA_SVG}
              <div><h1>VER+ ÓPTICA</h1><p>Orden Técnica de Laboratorio y Montaje</p></div>
            </div>
            <div class="folio-box">ORD-${txt(safeString(item?.pedido_id || item?.id).slice(0, 6).toUpperCase() || 'TALLER')}</div>
          </div>
          <div class="row">
            <div class="field" style="flex:2;"><span class="label">Paciente:</span> <span class="value">${txt(item?.nombre || '-')}</span></div>
            <div class="field"><span class="label">Fecha:</span> <span class="value">${txt(item?.fecha || '-')}</span></div>
          </div>
          <table>
            <tr><th style="background: #fff; border: none; width: 10%;"></th><th>Esfera</th><th>Cilindro</th><th>Eje</th><th>DNP</th><th>Adición</th><th>Altura</th></tr>
            <tr><td style="font-weight: bold; border-left: 1px solid #000;">O.D.</td><td>${txt(item?.esfera_od) || '-'}</td><td>${txt(item?.cilindro_od) || '-'}</td><td>${txt(item?.eje_od) || '-'}</td><td>${txt(item?.dnp_od) || '-'}</td><td>${txt(item?.adicion_od) || '-'}</td><td>${txt(item?.altura_od) || '-'}</td></tr>
            <tr><td style="font-weight: bold; border-left: 1px solid #000;">O.I.</td><td>${txt(item?.esfera_oi) || '-'}</td><td>${txt(item?.cilindro_oi) || '-'}</td><td>${txt(item?.eje_oi) || '-'}</td><td>${txt(item?.dnp_oi) || '-'}</td><td>${txt(item?.adicion_oi) || '-'}</td><td>${txt(item?.altura_oi) || '-'}</td></tr>
          </table>
          
          <div class="grid-opciones">
            <div class="section-title">Lente / Material:</div>
            <div class="box-group">
               <div><span class="label">Tipo:</span> <span class="value">${txt(item?.tipo_lente) || '_________________'}</span></div>
               <div><span class="label">Material/Luna:</span> <span class="value">${item?.material_lente === 'Otros' ? txt(item?.material_nota || '') : (txt(item?.material_lente) || '_________________')}</span></div>
            </div>
          </div>

          <div class="grid-opciones">
            <div class="section-title">Tratamientos:</div>
            <div class="box-group">
              ${tratHTML}
            </div>
          </div>

          <div class="grid-opciones">
            <div class="section-title">Armazón:</div>
            <div class="box-group">
               <div><span class="label">Cod:</span> <span class="value">${item?.codigo_armazon === '2905' ? 'DEL PACIENTE' : (txt(item?.codigo_armazon) || '_______')}</span></div>
               <div><span class="label">Tipo:</span> <span class="value">${txt(item?.tipo_armazon) || '_______'}</span></div>
            </div>
          </div>

          <div class="section-title">Medidas del Armazón:</div>
          <table>
            <tr><th>Horizontal</th><th>Puente</th><th>Vertical</th><th>Diám. Diagonal</th></tr>
            <tr><td style="height:22px;">${txt(item?.param_horizontal) || '-'}</td><td>${txt(item?.param_puente) || '-'}</td><td>${txt(item?.param_vertical) || '-'}</td><td>${txt(item?.param_diagonal) || '-'}</td></tr>
          </table>

          <div class="section-title">Observaciones / Notas del Pedido:</div>
          <div class="obs-box">${txt(item?.notas) || ''}</div>
          
          <div class="footer-contacto">
            OPT. XAVIER CELI • TEL: 0999911209 / 0988503206 • XAVIERCELI@ICLOUD.COM
          </div>
        </body>
      </html>
    `);
    win.document.close();
    alCargar(win, () => win.print());
  } catch(e) { console.error(e); }
};

export const imprimirRecibo = (item) => {
  try {
    const pVenta = safeNum(item?.venta);
    const pDesc = safeNum(item?.descuento);
    const pAbono = safeNum(item?.abono);
    const descAmount = calcularMontoDescuento(pVenta, pDesc);
    const pFinal = calcularTotal(pVenta, pDesc);
    const pSaldo = calcularSaldo(pVenta, pDesc, pAbono);

    const win = window.open('', '_blank');
    if (!win) {
      mostrarAviso('El navegador bloqueó la ventana de impresión. Habilita las ventanas emergentes para continuar.', 'warning');
      return;
    }

    win.document.write(`
      <!DOCTYPE html>
      <html translate="no">
        <head>
          <meta charset="utf-8">
          <title>Nota de Venta - ${txt(item?.nombre || 'Paciente')}</title>
          <style>
            @page { size: 80mm auto; margin: 4mm; }
            * { box-sizing: border-box; }
            body { 
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; 
              padding: 2px; 
              margin: 0 auto; 
              color: #0f172a; 
              max-width: 76mm; 
              font-size: 11.5px; 
              line-height: 1.38;
              font-variant-numeric: tabular-nums;
            }
            .text-center { text-align: center; }
            .bold { font-weight: 800; }
            .border-b { border-bottom: 1px dashed #64748b; padding-bottom: 7px; margin-bottom: 7px; }
            .row { display: flex; justify-content: space-between; gap: 8px; margin-bottom: 3px; }
            .title { font-size: 16px; letter-spacing: 1px; color: #0f766e; margin: 2px 0; }
            .badge-doc { display: inline-block; margin-top: 4px; padding: 2px 8px; border: 1px solid #0f766e; border-radius: 999px; font-size: 10px; font-weight: 800; color: #0f766e; letter-spacing: 0.6px; }
            .footer { font-size: 9.5px; text-align: center; color: #334155; margin-top: 10px; border-top: 1px dashed #64748b; padding-top: 6px; }
            ul { margin: 0; padding-left: 14px; font-size: 11px; }
          </style>
        </head>
        <body>
          <div class="text-center border-b">
            <div class="title bold">VER+ ÓPTICA</div>
            <div style="font-size: 10.5px; font-weight: 600;">${txt(OPTOMETRA_NOMBRE)}</div>
            <div style="font-size: 10px; color: #475569;">Tel. 0999911209 / 0988503206</div>
            <div class="badge-doc">COMPROBANTE DE PEDIDO</div>
          </div>

          <div class="border-b">
            <div class="row"><span>Fecha:</span> <span>${txt(item?.fecha_venta || item?.fecha)}</span></div>
            <div class="row"><span>Cliente:</span> <span class="bold" style="text-align:right;">${txt(item?.nombre)}</span></div>
            <div class="row"><span>Cédula/RUC:</span> <span>${txt(item?.cedula)}</span></div>
          </div>

          <div class="border-b">
            <div class="bold" style="margin-bottom: 3px; font-size: 10.5px; text-transform: uppercase; color: #0f766e;">Detalle Óptico:</div>
            <ul>
              ${item?.combo_nombre ? `<li><strong>Combo:</strong> ${txt(item.combo_nombre)}</li>` : ''}
              ${item?.codigo_armazon ? `<li>Armazón: ${item.codigo_armazon === '2905' ? 'Propio del Paciente' : txt(item.codigo_armazon)}</li>` : ''}
              ${item?.tipo_lente ? `<li>Lentes: ${txt(item.tipo_lente)}${item?.material_lente ? ` (${txt(item.material_lente)})` : ''}</li>` : ''}
              ${item?.tratam_ar === 'SI' ? '<li>+ Antirreflejo Verde</li>' : ''}
              ${item?.tratam_ar_azul === 'SI' ? '<li>+ Antirreflejo Azul</li>' : ''}
              ${item?.tratam_azul === 'SI' ? '<li>+ Filtro Azul</li>' : ''}
              ${item?.tratam_foto === 'SI' ? '<li>+ Fotocromático</li>' : ''}
              ${item?.tratam_trans === 'SI' ? '<li>+ Transition</li>' : ''}
              ${item?.tratam_tinturado === 'SI' ? '<li>+ Tinturado</li>' : ''}
              ${item?.accesorio_id ? '<li>+ Accesorio Óptico</li>' : ''}
            </ul>
            ${item?.notas ? `<div style="font-size: 10px; margin-top: 5px; color: #334155;"><strong>Obs:</strong> ${txt(item?.notas)}</div>` : ''}
          </div>

          <div class="border-b">
            <div class="row"><span>Subtotal:</span> <span>$${pvpFixed(pVenta)}</span></div>
            ${pDesc > 0 ? `<div class="row"><span>Descuento (${pDesc}%):</span> <span>-$${pvpFixed(descAmount)}</span></div>` : ''}
            <div class="row bold" style="font-size: 14px; margin-top: 4px;"><span>TOTAL A PAGAR:</span> <span>$${pvpFixed(pFinal)}</span></div>
          </div>

          <div class="border-b">
            <div class="row"><span>Forma de Pago:</span> <span>${txt(item?.forma_pago)}</span></div>
            <div class="row"><span>Abono:</span> <span>$${pvpFixed(pAbono)}</span></div>
            <div class="row bold" style="margin-top: 4px;"><span>Saldo Pendiente:</span> <span>$${pvpFixed(pSaldo)}</span></div>
          </div>

          <div class="footer">
            ¡Gracias por confiar en VER+ ÓPTICA para el cuidado de tu salud visual!<br>
            Revisa tus productos al momento de la entrega.
          </div>
        </body>
      </html>
    `);
    win.document.close();
    alCargar(win, () => win.print());
  } catch(e) { console.error(e); }
};

export const imprimirEtiqueta = (item) => {
  try {
    const win = window.open('', '_blank', 'width=500,height=300');
    if (!win) {
      mostrarAviso('El navegador bloqueó la ventana de impresión. Habilita las ventanas emergentes para continuar.', 'warning');
      return;
    }

    const codigoPlano = safeString(item?.codigo) || '0000';
    const codigo = txt(codigoPlano);
    const pvp = safeNum(item?.precio).toFixed(2);
    const modelo = txt(item?.tipo_armazon) + ' ' + txt(item?.material);
    const categoria = txt(item?.categoria) || 'Armazones';

    win.document.write(`
      <html translate="no">
        <head>
          <title>Etiqueta ${codigo}</title>
          <style>
            @page { margin: 0; size: 80mm 15mm; }
            body {
              margin: 0; padding: 0;
              font-family: Arial, sans-serif;
              font-size: 7px;
              color: #000;
              width: 80mm; height: 15mm;
              display: flex;
              align-items: center;
              box-sizing: border-box;
            }
            .side {
              width: 35mm; height: 15mm;
              padding: 2px 4px;
              box-sizing: border-box;
              display: flex; flex-direction: column; justify-content: center;
            }
            .bridge { width: 10mm; height: 15mm; }
            .text-line { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-bottom: 1px; }
            .barcode-container { text-align: left; margin-bottom: 1px; margin-left: -2px; }
            .barcode-container svg { height: 6mm !important; width: auto !important; }
            .bold { font-weight: bold; }
          </style>
          <script src="/vendor/JsBarcode.all.min.js"></script>
        </head>
        <body>
          <div class="side">
            <div class="barcode-container"><svg id="barcode"></svg></div>
            <div class="text-line bold" style="font-size: 8px;">PVP $ ${pvp}</div>
            <div class="text-line">VER+ OPTICA</div>
          </div>
          <div class="bridge"></div>
          <div class="side">
            <div class="text-line">${codigo}</div>
            <div class="text-line bold">${modelo}</div>
            <div class="text-line">${categoria}</div>
          </div>
        </body>
      </html>
    `);
    win.document.close();
    alCargar(win, () => {
      try {
        if (typeof win.JsBarcode !== 'function') {
          console.warn('[impresion] El generador de código de barras no está disponible; se imprime sin barras.');
        } else {
          win.JsBarcode('#barcode', codigoPlano, {
            format: 'CODE128',
            displayValue: false,
            height: 25,
            margin: 0,
            width: 1.2
          });
        }
      } catch (e) {
        console.error('[impresion] No se pudo dibujar el código de barras:', e);
      }
      setTimeout(() => { try { win.print(); } catch (e) { console.error(e); } }, 500);
    });
  } catch (e) { console.error(e); }
};