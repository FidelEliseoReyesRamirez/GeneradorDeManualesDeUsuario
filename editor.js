const CLAVE_ESTADO = 'manual_estado';
const CLAVE_HISTORIAL = 'manuales_historial';

const tituloManual = document.getElementById('tituloManual');
const autorManual = document.getElementById('autorManual');
const listaPasos = document.getElementById('listaPasos');
const btnAgregarSeccion = document.getElementById('btnAgregarSeccion');
const btnAgregarNota = document.getElementById('btnAgregarNota');
const btnRedactarFormal = document.getElementById('btnRedactarFormal');
const btnGuardarHist = document.getElementById('btnGuardarHist');
const btnVerHist = document.getElementById('btnVerHist');
const btnDocx = document.getElementById('btnDocx');
const btnPngTodos = document.getElementById('btnPngTodos');
const btnMarkdown = document.getElementById('btnMarkdown');
const btnImprimir = document.getElementById('btnImprimir');
const btnLimpiarTodo = document.getElementById('btnLimpiarTodo');

const modalDibujo = document.getElementById('modalDibujo');
const canvas = document.getElementById('canvasEditor');
const ctx = canvas.getContext('2d');
const colorPicker = document.getElementById('colorPicker');
const btnDeshacerDibujo = document.getElementById('btnDeshacerDibujo');
const btnRestaurarOrig = document.getElementById('btnRestaurarOrig');
const btnGuardarDibujo = document.getElementById('btnGuardarDibujo');
const btnCerrarDibujo = document.getElementById('btnCerrarDibujo');

const modalHistorial = document.getElementById('modalHistorial');
const listaHistorial = document.getElementById('listaHistorial');
const btnCerrarHist = document.getElementById('btnCerrarHist');

const SUGERENCIAS_PASO = [
  'Presiona el siguiente botón para continuar.',
  'Verifica que la información mostrada sea correcta.',
  'Haz clic aquí para abrir la siguiente pantalla.',
  'Completa los datos requeridos y guarda los cambios.',
];

let estadoActual = {
  grabando: false,
  pausado: false,
  tituloManual: 'Manual de Usuario',
  autorManual: '',
  pasos: [],
};
let pasoEditandoIdx = -1;
let herramienta = 'circulo';
let historialCanvas = [];
let dibujando = false;
let startX = 0;
let startY = 0;
let snapshotAntesTrazo = null;

async function guardar() {
  estadoActual.pasos.forEach((p, idx) => {
    p.numero = idx + 1;
  });
  await chrome.storage.local.set({ [CLAVE_ESTADO]: estadoActual });
}

function descargarBlob(nombre, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function descargarDataUrl(nombre, dataUrl) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = nombre;
  a.click();
}

function generarZoomClic(dataUrl, clicRel) {
  return new Promise((resolve) => {
    if (!dataUrl || !clicRel) return resolve(dataUrl);
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      const cropW = Math.round(w * 0.55);
      const cropH = Math.round(h * 0.55);
      const cx = Math.round(clicRel.xRel * w);
      const cy = Math.round(clicRel.yRel * h);
      const sx = Math.max(0, Math.min(w - cropW, cx - Math.round(cropW / 2)));
      const sy = Math.max(0, Math.min(h - cropH, cy - Math.round(cropH / 2)));

      const c = document.createElement('canvas');
      c.width = cropW;
      c.height = cropH;
      c.getContext('2d').drawImage(img, sx, sy, cropW, cropH, 0, 0, cropW, cropH);
      resolve(c.toDataURL('image/png'));
    };
    img.src = dataUrl;
  });
}

function regenerarImagenConNumero(paso, numeroEtiqueta) {
  return new Promise((resolve) => {
    if (!paso.imagenOriginal) return resolve(paso.imagen);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const cctx = c.getContext('2d');
      cctx.drawImage(img, 0, 0);

      const color = paso.colorMarcador || '#DC2626';
      const vw = paso.viewport?.w || c.width;
      const vh = paso.viewport?.h || c.height;
      const scaleX = c.width / vw;
      const scaleY = c.height / vh;

      if (paso.bbox && paso.bbox.width > 4 && paso.bbox.height > 4) {
        cctx.strokeStyle = color;
        cctx.lineWidth = Math.max(3, Math.round(3 * scaleX));
        cctx.strokeRect(
          Math.round(paso.bbox.left * scaleX) - 4,
          Math.round(paso.bbox.top * scaleY) - 4,
          Math.round(paso.bbox.width * scaleX) + 8,
          Math.round(paso.bbox.height * scaleY) + 8,
        );
      }

      if (paso.clicRel) {
        const cx = Math.round(paso.clicRel.xRel * c.width);
        const cy = Math.round(paso.clicRel.yRel * c.height);
        const radio = Math.max(18, Math.round(22 * scaleX));
        cctx.beginPath();
        cctx.arc(cx, cy, radio + 10, 0, Math.PI * 2);
        cctx.fillStyle = `${color}38`;
        cctx.fill();
        cctx.beginPath();
        cctx.arc(cx, cy, radio, 0, Math.PI * 2);
        cctx.lineWidth = Math.max(4, Math.round(4 * scaleX));
        cctx.strokeStyle = color;
        cctx.stroke();

        const txt = String(numeroEtiqueta ?? '').trim();
        if (txt) {
          const badgeR = Math.max(13, Math.round(14 * scaleX));
          const bx = Math.min(c.width - badgeR - 4, cx + radio);
          const by = Math.max(badgeR + 4, cy - radio);
          cctx.beginPath();
          cctx.arc(bx, by, badgeR, 0, Math.PI * 2);
          cctx.fillStyle = color;
          cctx.fill();
          cctx.lineWidth = 2;
          cctx.strokeStyle = '#FFFFFF';
          cctx.stroke();
          cctx.fillStyle = '#FFFFFF';
          cctx.font = `bold ${Math.max(14, Math.round(15 * scaleX))}px Arial, sans-serif`;
          cctx.textAlign = 'center';
          cctx.textBaseline = 'middle';
          cctx.fillText(txt, bx, by + 1);
        }
      }
      resolve(c.toDataURL('image/png'));
    };
    img.src = paso.imagenOriginal;
  });
}

function render() {
  tituloManual.value = estadoActual.tituloManual || 'Manual de Usuario';
  autorManual.value = estadoActual.autorManual || '';
  listaPasos.innerHTML = '';

  if (!estadoActual.pasos || estadoActual.pasos.length === 0) {
    listaPasos.innerHTML =
      '<div class="vacio">Aún no hay pasos capturados. Abre el ícono de la extensión, presiona <b>Iniciar captura</b> y haz clic en cualquier página web.</div>';
    return;
  }

  let numPasoVisible = 0;
  estadoActual.pasos.forEach((paso, idx) => {
    const esSeccion = paso.tipo === 'seccion';
    if (!esSeccion) numPasoVisible += 1;

    const card = document.createElement('div');
    card.className = esSeccion ? 'paso-seccion' : 'paso';

    const hdr = document.createElement('div');
    hdr.className = 'paso-hdr';
    const izqHdr = document.createElement('div');
    izqHdr.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;';
    izqHdr.innerHTML = `<span class="paso-num">${esSeccion ? 'SECCIÓN' : `Paso ${numPasoVisible}`}</span>`;

    if (!esSeccion && paso.imagenOriginal && paso.clicRel) {
      const lblNum = document.createElement('span');
      lblNum.textContent = 'Nº en captura:';
      lblNum.style.cssText = 'font-size:12px;color:#475569;font-weight:700;';
      const inpNum = document.createElement('input');
      inpNum.type = 'text';
      inpNum.maxLength = 4;
      inpNum.placeholder = 'Sin Nº';
      inpNum.value = paso.mostrarNumero === false ? '' : String(paso.numeroEtiqueta ?? paso.numero ?? numPasoVisible);
      inpNum.style.cssText = 'width:58px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;font-weight:700;text-align:center;';
      inpNum.addEventListener('change', async () => {
        const val = inpNum.value.trim();
        paso.numeroEtiqueta = val;
        paso.mostrarNumero = val.length > 0;
        paso.imagen = await regenerarImagenConNumero(paso, val);
        paso.imagenCompleta = paso.imagen;
        paso.zoomActivo = false;
        await guardar();
        render();
      });
      izqHdr.appendChild(lblNum);
      izqHdr.appendChild(inpNum);
    }

    hdr.appendChild(izqHdr);

    const acciones = document.createElement('div');
    acciones.className = 'paso-acciones';

    if (idx > 0) {
      const btnUp = document.createElement('button');
      btnUp.textContent = '↑ Subir';
      btnUp.addEventListener('click', async () => {
        [estadoActual.pasos[idx - 1], estadoActual.pasos[idx]] = [
          estadoActual.pasos[idx],
          estadoActual.pasos[idx - 1],
        ];
        await guardar();
        render();
      });
      acciones.appendChild(btnUp);
    }

    if (idx < estadoActual.pasos.length - 1) {
      const btnDown = document.createElement('button');
      btnDown.textContent = '↓ Bajar';
      btnDown.addEventListener('click', async () => {
        [estadoActual.pasos[idx + 1], estadoActual.pasos[idx]] = [
          estadoActual.pasos[idx],
          estadoActual.pasos[idx + 1],
        ];
        await guardar();
        render();
      });
      acciones.appendChild(btnDown);
    }

    if (paso.imagen) {
      if (paso.clicRel) {
        const btnZoom = document.createElement('button');
        btnZoom.className = 'btn-indigo';
        btnZoom.textContent = paso.zoomActivo ? '🖼 Completa' : '🔍 Zoom clic';
        btnZoom.addEventListener('click', async () => {
          if (!paso.imagenCompleta) paso.imagenCompleta = paso.imagen;
          if (paso.zoomActivo) {
            paso.imagen = paso.imagenCompleta;
            paso.zoomActivo = false;
          } else {
            paso.imagen = await generarZoomClic(paso.imagenCompleta, paso.clicRel);
            paso.zoomActivo = true;
          }
          await guardar();
          render();
        });
        acciones.appendChild(btnZoom);
      }

      const btnAnotar = document.createElement('button');
      btnAnotar.className = 'btn-amber';
      btnAnotar.textContent = '✏ Dibujar / Censurar';
      btnAnotar.addEventListener('click', () => abrirEditorImagen(idx));
      acciones.appendChild(btnAnotar);

      const btnPng = document.createElement('button');
      btnPng.className = 'btn-teal';
      btnPng.textContent = '⬇ PNG';
      btnPng.addEventListener('click', () => {
        descargarDataUrl(`paso-${String(idx + 1).padStart(2, '0')}.png`, paso.imagen);
      });
      acciones.appendChild(btnPng);
    }

    const btnDel = document.createElement('button');
    btnDel.className = 'btn-danger';
    btnDel.textContent = 'Quitar';
    btnDel.addEventListener('click', async () => {
      estadoActual.pasos.splice(idx, 1);
      await guardar();
      render();
    });
    acciones.appendChild(btnDel);

    hdr.appendChild(acciones);

    const inputDesc = document.createElement('input');
    inputDesc.className = 'paso-desc';
    inputDesc.type = 'text';
    inputDesc.value = paso.descripcion || '';
    inputDesc.addEventListener('change', async () => {
      paso.descripcion = inputDesc.value.trim();
      await guardar();
    });

    card.appendChild(hdr);
    card.appendChild(inputDesc);

    if (!esSeccion) {
      const sugWrap = document.createElement('div');
      sugWrap.className = 'sugerencias';
      SUGERENCIAS_PASO.forEach((sug) => {
        const chip = document.createElement('button');
        chip.className = 'chip-sug';
        chip.textContent = `+ ${sug}`;
        chip.addEventListener('click', async () => {
          inputDesc.value = sug;
          paso.descripcion = sug;
          await guardar();
        });
        sugWrap.appendChild(chip);
      });
      card.appendChild(sugWrap);
    }

    const urlDiv = document.createElement('div');
    urlDiv.className = 'paso-url';
    urlDiv.textContent = paso.url || '';

    if (paso.url) card.appendChild(urlDiv);

    if (paso.imagen) {
      const img = document.createElement('img');
      img.className = 'paso-img';
      img.src = paso.imagen;
      img.alt = `Captura paso ${numPasoVisible}`;
      card.appendChild(img);
    }

    listaPasos.appendChild(card);
  });
}

// --- EDITOR VISUAL CANVAS ---
function cargarImagenEnCanvas(src) {
  const img = new Image();
  img.onload = () => {
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    ctx.drawImage(img, 0, 0);
    historialCanvas = [ctx.getImageData(0, 0, canvas.width, canvas.height)];
  };
  img.src = src;
}

function abrirEditorImagen(idx) {
  pasoEditandoIdx = idx;
  const paso = estadoActual.pasos[idx];
  if (!paso?.imagen) return;
  modalDibujo.classList.add('abierto');
  cargarImagenEnCanvas(paso.imagen);
}

document.querySelectorAll('.tool-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tool-btn').forEach((b) => b.classList.remove('activo'));
    btn.classList.add('activo');
    herramienta = btn.dataset.tool;
  });
});

function coordsCanvas(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * canvas.width,
    y: ((e.clientY - rect.top) / rect.height) * canvas.height,
  };
}

function dibujarFlecha(x1, y1, x2, y2, color) {
  const headlen = Math.max(16, canvas.width * 0.015);
  const angle = Math.atan2(y2 - y1, x2 - x1);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(4, canvas.width * 0.004);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - headlen * Math.cos(angle - Math.PI / 6), y2 - headlen * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(x2 - headlen * Math.cos(angle + Math.PI / 6), y2 - headlen * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
}

function aplicarBlurRect(x, y, w, h) {
  const rx = Math.max(0, Math.round(Math.min(x, x + w)));
  const ry = Math.max(0, Math.round(Math.min(y, y + h)));
  const rw = Math.min(canvas.width - rx, Math.round(Math.abs(w)));
  const rh = Math.min(canvas.height - ry, Math.round(Math.abs(h)));
  if (rw < 4 || rh < 4) return;
  const temp = document.createElement('canvas');
  temp.width = rw;
  temp.height = rh;
  const tctx = temp.getContext('2d');
  tctx.filter = 'blur(12px)';
  tctx.drawImage(canvas, rx, ry, rw, rh, 0, 0, rw, rh);
  ctx.drawImage(temp, rx, ry);
}

canvas.addEventListener('mousedown', (e) => {
  const pos = coordsCanvas(e);
  if (herramienta === 'texto') {
    const txt = prompt('Escribe el texto de la etiqueta:');
    if (!txt) return;
    const size = Math.max(20, Math.round(canvas.width * 0.018));
    ctx.font = `bold ${size}px Arial, sans-serif`;
    const w = ctx.measureText(txt).width + 16;
    const h = size + 14;
    ctx.fillStyle = colorPicker.value;
    ctx.fillRect(pos.x, pos.y - h + 6, w, h);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(txt, pos.x + 8, pos.y);
    historialCanvas.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    return;
  }
  dibujando = true;
  startX = pos.x;
  startY = pos.y;
  snapshotAntesTrazo = ctx.getImageData(0, 0, canvas.width, canvas.height);
});

canvas.addEventListener('mousemove', (e) => {
  if (!dibujando || !snapshotAntesTrazo) return;
  const pos = coordsCanvas(e);
  ctx.putImageData(snapshotAntesTrazo, 0, 0);
  const color = colorPicker.value;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(4, canvas.width * 0.004);

  if (herramienta === 'circulo') {
    const rx = Math.abs(pos.x - startX) / 2;
    const ry = Math.abs(pos.y - startY) / 2;
    ctx.beginPath();
    ctx.ellipse((startX + pos.x) / 2, (startY + pos.y) / 2, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (herramienta === 'rect') {
    ctx.strokeRect(startX, startY, pos.x - startX, pos.y - startY);
  } else if (herramienta === 'flecha') {
    dibujarFlecha(startX, startY, pos.x, pos.y, color);
  } else if (herramienta === 'blur') {
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = '#334155';
    ctx.strokeRect(startX, startY, pos.x - startX, pos.y - startY);
    ctx.setLineDash([]);
  }
});

canvas.addEventListener('mouseup', (e) => {
  if (!dibujando) return;
  dibujando = false;
  const pos = coordsCanvas(e);
  if (herramienta === 'blur' && snapshotAntesTrazo) {
    ctx.putImageData(snapshotAntesTrazo, 0, 0);
    aplicarBlurRect(startX, startY, pos.x - startX, pos.y - startY);
  }
  historialCanvas.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
  snapshotAntesTrazo = null;
});

btnDeshacerDibujo.addEventListener('click', () => {
  if (historialCanvas.length <= 1) return;
  historialCanvas.pop();
  ctx.putImageData(historialCanvas[historialCanvas.length - 1], 0, 0);
});

btnRestaurarOrig.addEventListener('click', () => {
  const paso = estadoActual.pasos[pasoEditandoIdx];
  if (paso?.imagenOriginal) cargarImagenEnCanvas(paso.imagenOriginal);
});

btnGuardarDibujo.addEventListener('click', async () => {
  if (pasoEditandoIdx >= 0 && estadoActual.pasos[pasoEditandoIdx]) {
    estadoActual.pasos[pasoEditandoIdx].imagen = canvas.toDataURL('image/png');
    estadoActual.pasos[pasoEditandoIdx].imagenCompleta = estadoActual.pasos[pasoEditandoIdx].imagen;
    estadoActual.pasos[pasoEditandoIdx].zoomActivo = false;
    await guardar();
    render();
  }
  modalDibujo.classList.remove('abierto');
});

btnCerrarDibujo.addEventListener('click', () => modalDibujo.classList.remove('abierto'));

// --- HISTORIAL ---
async function cargarHistorial() {
  const res = await chrome.storage.local.get(CLAVE_HISTORIAL);
  return Array.isArray(res[CLAVE_HISTORIAL]) ? res[CLAVE_HISTORIAL] : [];
}

async function renderHistorial() {
  const hist = await cargarHistorial();
  listaHistorial.innerHTML = '';
  if (hist.length === 0) {
    listaHistorial.innerHTML = '<div class="vacio">No hay manuales guardados en el historial todavía.</div>';
    return;
  }
  hist.forEach((item, idx) => {
    const row = document.createElement('div');
    row.className = 'hist-item';
    row.innerHTML = `<div><strong>${item.tituloManual || 'Sin título'}</strong><div style="font-size:12px;color:#64748b;">${item.pasos?.length || 0} pasos · ${new Date(item.guardadoEn).toLocaleString('es-BO')}</div></div>`;
    const btns = document.createElement('div');
    btns.style.display = 'flex';
    btns.style.gap = '6px';

    const btnAbrir = document.createElement('button');
    btnAbrir.className = 'btn-primary';
    btnAbrir.textContent = 'Abrir';
    btnAbrir.addEventListener('click', async () => {
      estadoActual = {
        grabando: false,
        pausado: false,
        tituloManual: item.tituloManual,
        autorManual: item.autorManual || '',
        pasos: item.pasos || [],
      };
      await guardar();
      render();
      modalHistorial.classList.remove('abierto');
    });

    const btnBorrar = document.createElement('button');
    btnBorrar.className = 'btn-danger';
    btnBorrar.textContent = 'Eliminar';
    btnBorrar.addEventListener('click', async () => {
      hist.splice(idx, 1);
      await chrome.storage.local.set({ [CLAVE_HISTORIAL]: hist });
      renderHistorial();
    });

    btns.appendChild(btnAbrir);
    btns.appendChild(btnBorrar);
    row.appendChild(btns);
    listaHistorial.appendChild(row);
  });
}

btnGuardarHist.addEventListener('click', async () => {
  if (!estadoActual.pasos?.length) return;
  const hist = await cargarHistorial();
  hist.unshift({
    id: `${Date.now()}`,
    tituloManual: estadoActual.tituloManual || 'Manual de Usuario',
    autorManual: estadoActual.autorManual || '',
    pasos: estadoActual.pasos,
    guardadoEn: new Date().toISOString(),
  });
  await chrome.storage.local.set({ [CLAVE_HISTORIAL]: hist.slice(0, 20) });
  alert('Manual guardado en el historial.');
});

btnVerHist.addEventListener('click', async () => {
  await renderHistorial();
  modalHistorial.classList.add('abierto');
});

btnCerrarHist.addEventListener('click', () => modalHistorial.classList.remove('abierto'));

// --- ACCIONES GLOBALES ---
tituloManual.addEventListener('change', async () => {
  estadoActual.tituloManual = tituloManual.value.trim() || 'Manual de Usuario';
  await guardar();
});

autorManual.addEventListener('change', async () => {
  estadoActual.autorManual = autorManual.value.trim();
  await guardar();
});

function formalizarTextoPaso(texto) {
  let t = String(texto || '').trim();
  if (!t) return t;
  t = t
    .replace(/^Haz clic en /i, 'Seleccione ')
    .replace(/^Presiona el botón /i, 'Haga clic en el botón ')
    .replace(/^Presiona la tecla /i, 'Pulse la tecla ')
    .replace(/^Escribe /i, 'Ingrese ')
    .replace(/^Completa el campo /i, 'Complete el campo ')
    .replace(/^Selecciona /i, 'Seleccione ')
    .replace(/^Ingresa a la pantalla /i, 'Acceda a la pantalla ')
    .replace(/^Se abre la pantalla /i, 'El sistema mostrará la pantalla ')
    .replace(/^Revisa esta pantalla /i, 'Verifique la información mostrada en pantalla ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

btnAgregarSeccion.addEventListener('click', async () => {
  const titulo = prompt('Nombre de la sección o capítulo:');
  if (!titulo) return;
  estadoActual.pasos.unshift({
    id: `${Date.now()}-sec`,
    tipo: 'seccion',
    numero: 1,
    descripcion: titulo.trim(),
    url: '',
    marcaTiempo: new Date().toISOString(),
    imagen: null,
  });
  await guardar();
  render();
});

btnRedactarFormal.addEventListener('click', async () => {
  estadoActual.pasos.forEach((p) => {
    if (p.tipo !== 'seccion') {
      p.descripcion = formalizarTextoPaso(p.descripcion);
    }
  });
  await guardar();
  render();
});

btnAgregarNota.addEventListener('click', async () => {
  const texto = prompt('Escribe la indicación o nota para este paso:');
  if (!texto) return;
  estadoActual.pasos.push({
    id: `${Date.now()}-nota`,
    numero: estadoActual.pasos.length + 1,
    descripcion: texto.trim(),
    url: '',
    marcaTiempo: new Date().toISOString(),
    imagen: null,
  });
  await guardar();
  render();
});

btnPngTodos.addEventListener('click', () => {
  estadoActual.pasos.forEach((p, idx) => {
    if (p.imagen) {
      setTimeout(() => {
        descargarDataUrl(`paso-${String(idx + 1).padStart(2, '0')}.png`, p.imagen);
      }, idx * 200);
    }
  });
});

btnDocx.addEventListener('click', () => {
  const blob = window.exportarManualDocx(estadoActual);
  const slug = (estadoActual.tituloManual || 'manual').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  descargarBlob(`${slug}.docx`, blob);
});

btnMarkdown.addEventListener('click', () => {
  const titulo = estadoActual.tituloManual || 'Manual de Usuario';
  const md = [
    `# ${titulo}`,
    '',
    ...(estadoActual.pasos || []).flatMap((p, i) => [
      `## Paso ${i + 1}: ${p.descripcion}`,
      p.url ? `> URL: ${p.url}` : '',
      p.imagen ? `![Paso ${i + 1}](${p.imagen})` : '',
      '',
    ]),
  ].join('\n');
  const slug = titulo.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  descargarBlob(`${slug}.md`, new Blob([md], { type: 'text/markdown;charset=utf-8' }));
});

btnImprimir.addEventListener('click', () => window.print());

btnLimpiarTodo.addEventListener('click', async () => {
  estadoActual = { grabando: false, pausado: false, tituloManual: 'Manual de Usuario', autorManual: '', pasos: [] };
  await guardar();
  render();
});

chrome.storage.local.get(CLAVE_ESTADO, (res) => {
  if (res[CLAVE_ESTADO]) estadoActual = res[CLAVE_ESTADO];
  render();
});
