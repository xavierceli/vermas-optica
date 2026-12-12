import { safeString } from '../utilidades.js';

const escaparHtml = (texto) =>
  safeString(texto)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const generarSvgAmsler = (estadoOjo = {}) => {
  const alterado = Boolean(estadoOjo.alterado);
  const tipo = safeString(estadoOjo.tipo).toLowerCase();
  const cuadrante = safeString(estadoOjo.cuadrante).toLowerCase();

  let cx = 110;
  let cy = 110;
  if (cuadrante.includes('superior')) cy = 72;
  if (cuadrante.includes('inferior')) cy = 148;
  if (cuadrante.includes('nasal') || cuadrante.includes('izquierd')) cx = 74;
  if (cuadrante.includes('temporal') || cuadrante.includes('derech')) cx = 146;

  const lineas = [];
  for (let i = 0; i <= 20; i += 1) {
    const pos = 10 + i * 10;
    const grosor = i === 0 || i === 20 || i === 10 ? 1.2 : 0.65;
    lineas.push(`<line x1="${pos}" y1="10" x2="${pos}" y2="210" stroke="#334155" stroke-width="${grosor}" />`);
    lineas.push(`<line x1="10" y1="${pos}" x2="210" y2="${pos}" stroke="#334155" stroke-width="${grosor}" />`);
  }

  let marcaAlteracion = '';
  if (alterado) {
    if (tipo.includes('metamorf') || tipo.includes('ondul') || tipo.includes('torcid')) {
      marcaAlteracion = `
        <path d="M ${cx - 28} ${cy - 14} Q ${cx - 14} ${cy - 24}, ${cx} ${cy - 14} T ${cx + 28} ${cy - 14}" fill="none" stroke="#dc2626" stroke-width="2.4" />
        <path d="M ${cx - 28} ${cy} Q ${cx - 14} ${cy + 10}, ${cx} ${cy} T ${cx + 28} ${cy}" fill="none" stroke="#dc2626" stroke-width="2.4" />
        <path d="M ${cx - 28} ${cy + 14} Q ${cx - 14} ${cy + 4}, ${cx} ${cy + 14} T ${cx + 28} ${cy + 14}" fill="none" stroke="#dc2626" stroke-width="2.4" />
      `;
    } else {
      marcaAlteracion = `
        <circle cx="${cx}" cy="${cy}" r="24" fill="rgba(220, 38, 38, 0.24)" stroke="#dc2626" stroke-width="2" stroke-dasharray="4 3" />
      `;
    }
  }

  return `
    <svg viewBox="0 0 220 220" width="190" height="190" style="background:#fff;border:1.5px solid #cbd5e1;border-radius:10px;display:block;margin:0 auto;">
      ${lineas.join('')}
      ${marcaAlteracion}
      <circle cx="110" cy="110" r="3.8" fill="#0f172a" />
    </svg>
  `;
};

const generarSvgCampoVisual = (puntos = []) => {
  const circulos = (puntos || [])
    .map((p) => {
      const x = 110 + (Number(p.xDeg) || 0) * 2.9;
      const y = 110 - (Number(p.yDeg) || 0) * 2.9;
      let fill = '#16a34a'; // visto
      if (p.estado === 'relativo') fill = '#f59e0b';
      if (p.estado === 'escotoma') fill = '#dc2626';
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5.5" fill="${fill}" stroke="#ffffff" stroke-width="1" />`;
    })
    .join('');

  return `
    <svg viewBox="0 0 220 220" width="190" height="190" style="background:#f8fafc;border:1.5px solid #cbd5e1;border-radius:999px;display:block;margin:0 auto;">
      <circle cx="110" cy="110" r="88" fill="none" stroke="#cbd5e1" stroke-dasharray="3 3" />
      <circle cx="110" cy="110" r="58" fill="none" stroke="#cbd5e1" stroke-dasharray="3 3" />
      <circle cx="110" cy="110" r="29" fill="none" stroke="#cbd5e1" stroke-dasharray="3 3" />
      <line x1="110" y1="12" x2="110" y2="208" stroke="#94a3b8" stroke-width="1" />
      <line x1="12" y1="110" x2="208" y2="110" stroke="#94a3b8" stroke-width="1" />
      ${circulos}
      <circle cx="110" cy="110" r="3.5" fill="#0f172a" />
    </svg>
  `;
};

const construirBloqueCentralHtml = (tipoVisual, datosVisuales, alterado) => {
  if (tipoVisual === 'amsler') {
    const od = datosVisuales.od || {};
    const oi = datosVisuales.oi || {};
    return `
      <div class="grid-2">
        <div class="card">
          <div class="card-head">
            <strong>Ojo derecho (OD)</strong>
            <span class="pill ${od.alterado ? 'pill-bad' : 'pill-ok'}">${od.alterado ? 'Alterado' : 'Normal'}</span>
          </div>
          ${generarSvgAmsler(od)}
          <p class="card-note">${escaparHtml(od.detalle || 'Líneas rectas, punto central visible y cuatro esquinas íntegras.')}</p>
        </div>
        <div class="card">
          <div class="card-head">
            <strong>Ojo izquierdo (OI)</strong>
            <span class="pill ${oi.alterado ? 'pill-bad' : 'pill-ok'}">${oi.alterado ? 'Alterado' : 'Normal'}</span>
          </div>
          ${generarSvgAmsler(oi)}
          <p class="card-note">${escaparHtml(oi.detalle || 'Líneas rectas, punto central visible y cuatro esquinas íntegras.')}</p>
        </div>
      </div>
      <div class="legend">
        <span><i style="background:#dc2626"></i> Líneas torcidas o mancha macular</span>
        <span>• Evaluado a 40 cm, un ojo a la vez</span>
      </div>
    `;
  }

  if (tipoVisual === 'color') {
    const renderColumnaLaminas = (titulo, lista = [], aciertos = 0) => `
      <div class="card">
        <div class="card-head">
          <strong>${escaparHtml(titulo)}</strong>
          <span class="pill ${aciertos < 8 ? 'pill-bad' : 'pill-ok'}">${aciertos}/10</span>
        </div>
        <div class="laminas-list">
          ${lista
            .map(
              (item) => `
              <div class="lamina-row">
                <span>Lámina ${item.numero} <em>(esperado: ${escaparHtml(item.esperado)})</em></span>
                <strong class="${item.acerto ? 'txt-ok' : 'txt-bad'}">${item.acerto ? '✓ La encontró' : `✗ Vio: ${escaparHtml(item.respuesta || 'Nada')}`}</strong>
              </div>`
            )
            .join('')}
        </div>
      </div>
    `;
    return `
      <div class="grid-2">
        ${renderColumnaLaminas('Ojo derecho (OD)', datosVisuales.odLaminas || [], datosVisuales.odAciertos || 0)}
        ${renderColumnaLaminas('Ojo izquierdo (OI)', datosVisuales.oiLaminas || [], datosVisuales.oiAciertos || 0)}
      </div>
    `;
  }

  if (tipoVisual === 'campo') {
    const od = datosVisuales.od || {};
    const oi = datosVisuales.oi || {};
    return `
      <div class="grid-2">
        <div class="card">
          <div class="card-head">
            <strong>Ojo derecho (OD)</strong>
            <span class="pill ${od.alterado ? 'pill-bad' : 'pill-ok'}">${od.vistos || 0}/${od.total || 16} puntos</span>
          </div>
          ${generarSvgCampoVisual(od.puntos || [])}
          <p class="card-note">${escaparHtml(od.detalle || '4 cuadrantes íntegros hasta 30°')}</p>
        </div>
        <div class="card">
          <div class="card-head">
            <strong>Ojo izquierdo (OI)</strong>
            <span class="pill ${oi.alterado ? 'pill-bad' : 'pill-ok'}">${oi.vistos || 0}/${oi.total || 16} puntos</span>
          </div>
          ${generarSvgCampoVisual(oi.puntos || [])}
          <p class="card-note">${escaparHtml(oi.detalle || '4 cuadrantes íntegros hasta 30°')}</p>
        </div>
      </div>
      <div class="legend">
        <span><i style="background:#16a34a"></i> Visto</span>
        <span><i style="background:#f59e0b"></i> Déficit relativo</span>
        <span><i style="background:#dc2626"></i> Escotoma</span>
      </div>
    `;
  }

  if (tipoVisual === 'ojo_seco') {
    const preguntas = datosVisuales.preguntas || [];
    return `
      <div class="card">
        <div class="card-head">
          <strong>Tus respuestas (última semana)</strong>
          <span class="pill ${alterado ? 'pill-bad' : 'pill-ok'}">${datosVisuales.puntaje || 0} / 100 pts</span>
        </div>
        <div class="laminas-list">
          ${preguntas
            .map(
              (p) => `
              <div class="lamina-row">
                <span>${escaparHtml(p.pregunta)}</span>
                <strong>${escaparHtml(p.respuestaLabel)}</strong>
              </div>`
            )
            .join('')}
        </div>
      </div>
    `;
  }

  const filas = datosVisuales.filas || [];
  return `
    <div class="card">
      <table class="tbl">
        <thead>
          <tr>
            <th>Ojo</th>
            <th>Medida</th>
            <th>Referencia</th>
            <th>Estado</th>
          </tr>
        </thead>
        <tbody>
          ${filas
            .map(
              (f) => `
              <tr>
                <td><strong>${escaparHtml(f.ojo)}</strong></td>
                <td><code>${escaparHtml(f.valor)}</code></td>
                <td>${escaparHtml(f.referencia)}</td>
                <td><span class="pill ${f.alterado ? 'pill-bad' : 'pill-ok'}">${escaparHtml(f.estado)}</span></td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;
};

export function abrirReportePruebaVisual({
  tituloPrueba = 'Prueba Visual',
  pacienteNombre = 'Paciente',
  fecha = new Date().toLocaleDateString('es-EC', { day: 'numeric', month: 'long', year: 'numeric' }),
  optometrista = 'VER+ Óptica · Optometría Clínica',
  alterado = false,
  tituloVeredicto = '',
  subtituloVeredicto = '',
  tipoVisual = 'tabla', // 'amsler' | 'color' | 'campo' | 'ojo_seco' | 'contraste' | 'tabla'
  datosVisuales = {},
  queSigue = '',
  queEvalua = '',
  textoWhatsapp = '',
}) {
  const win = window.open('', '_blank', 'noopener,noreferrer');
  if (!win) {
    window.alert('Activa las ventanas emergentes en tu navegador para ver el reporte imprimible.');
    return;
  }

  const bloqueCentralHtml = construirBloqueCentralHtml(tipoVisual, datosVisuales, alterado);

  const mensajeWa = encodeURIComponent(
    textoWhatsapp ||
      `Hola ${pacienteNombre}, te compartimos el resultado de tu prueba de ${tituloPrueba} en VER+ Óptica: ${tituloVeredicto}. ${subtituloVeredicto}`
  );

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Reporte · ${escaparHtml(tituloPrueba)} · ${escaparHtml(pacienteNombre)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: #e2e8f0; color: #0f172a; }
    .topbar { background: #1e293b; color: #fff; padding: 10px 20px; display: flex; justify-content: space-between; align-items: center; position: sticky; top: 0; z-index: 20; }
    .topbar .actions { display: flex; gap: 10px; }
    .btn { border: none; border-radius: 8px; padding: 8px 14px; font-weight: 700; font-size: 13px; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; gap: 6px; }
    .btn-print { background: #334155; color: #fff; }
    .btn-wa { background: #16a34a; color: #fff; }
    .sheet { max-width: 820px; margin: 24px auto; background: #fff; border-radius: 14px; box-shadow: 0 10px 30px rgba(15,23,42,.12); padding: 36px 40px; }
    .brand { font-size: 11px; font-weight: 800; letter-spacing: .08em; color: #0f766e; text-transform: uppercase; }
    .subtag { font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: .06em; margin-top: 10px; }
    h1 { margin: 4px 0 18px; font-size: 26px; font-weight: 900; color: #0f172a; }
    .meta { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; padding: 14px 0; border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; margin-bottom: 20px; font-size: 13px; }
    .meta span { display: block; font-size: 10px; font-weight: 700; text-transform: uppercase; color: #64748b; margin-bottom: 2px; }
    .banner { border-radius: 12px; padding: 16px 18px; margin-bottom: 20px; border: 1.5px solid; }
    .banner-ok { background: #f0fdf4; border-color: #86efac; color: #14532d; }
    .banner-bad { background: #fff1f2; border-color: #fda4af; color: #881337; }
    .banner h2 { margin: 0 0 4px; font-size: 17px; }
    .banner p { margin: 0; font-size: 13px; opacity: .92; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 14px; }
    .card { border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; background: #fff; }
    .card-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; font-size: 14px; }
    .card-note { font-size: 12px; color: #475569; text-align: center; margin: 10px 0 0; }
    .pill { font-size: 11px; font-weight: 800; padding: 3px 9px; border-radius: 999px; }
    .pill-ok { background: #dcfce7; color: #166534; }
    .pill-bad { background: #ffe4e6; color: #9f1239; }
    .legend { display: flex; flex-wrap: wrap; gap: 16px; font-size: 12px; color: #475569; margin-bottom: 18px; }
    .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 999px; margin-right: 5px; }
    .laminas-list { display: flex; flex-direction: column; gap: 6px; font-size: 12.5px; }
    .lamina-row { display: flex; justify-content: space-between; gap: 8px; padding: 5px 8px; border-radius: 7px; background: #f8fafc; }
    .txt-ok { color: #15803d; }
    .txt-bad { color: #be123c; }
    .tbl { width: 100%; border-collapse: collapse; font-size: 13px; }
    .tbl th, .tbl td { padding: 9px 10px; border-bottom: 1px solid #e2e8f0; text-align: left; }
    .tbl th { background: #f8fafc; font-size: 11px; text-transform: uppercase; color: #475569; }
    .info-box { background: #f8fafc; border-radius: 10px; padding: 12px 14px; margin-top: 12px; font-size: 12.5px; line-height: 1.5; color: #334155; }
    .info-box strong { color: #0f172a; }
    .footer { margin-top: 26px; padding-top: 12px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; font-size: 11px; color: #64748b; }
    @media print {
      body { background: #fff; }
      .topbar { display: none; }
      .sheet { box-shadow: none; margin: 0; padding: 16px; max-width: 100%; }
    }
    @media (max-width: 640px) {
      .grid-2, .meta { grid-template-columns: 1fr; }
      .sheet { padding: 20px; margin: 10px; }
    }
  </style>
</head>
<body>
  <div class="topbar">
    <strong>VER+ ÓPTICA · Reporte Clínico</strong>
    <div class="actions">
      <button class="btn btn-print" onclick="window.print()">🖨️ Imprimir / PDF</button>
      <a class="btn btn-wa" href="https://wa.me/?text=${mensajeWa}" target="_blank" rel="noopener noreferrer">💬 Enviar por WhatsApp</a>
    </div>
  </div>
  <main class="sheet">
    <div class="brand">VER+ ÓPTICA · HISTORIA CLÍNICA OPTOMÉTRICA</div>
    <div class="subtag">PRUEBA DIGITAL</div>
    <h1>${escaparHtml(tituloPrueba)}</h1>
    <div class="meta">
      <div><span>Paciente</span><strong>${escaparHtml(pacienteNombre || 'Paciente')}</strong></div>
      <div><span>Fecha</span><strong>${escaparHtml(fecha)}</strong></div>
      <div><span>Optometrista</span><strong>${escaparHtml(optometrista)}</strong></div>
    </div>
    <div class="banner ${alterado ? 'banner-bad' : 'banner-ok'}">
      <h2>${escaparHtml(tituloVeredicto)}</h2>
      <p>${escaparHtml(subtituloVeredicto)}</p>
    </div>
    ${bloqueCentralHtml}
    ${queSigue ? `<div class="info-box"><strong>¿Qué sigue?</strong> ${escaparHtml(queSigue)}</div>` : ''}
    ${queEvalua ? `<div class="info-box"><strong>¿Qué evalúa?</strong> ${escaparHtml(queEvalua)}</div>` : ''}
    <div class="footer">
      <span>Prueba digital de tamizaje clínico; no sustituye la valoración oftalmológica integral.</span>
      <span>${escaparHtml(optometrista)}</span>
    </div>
  </main>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}