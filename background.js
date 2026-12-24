const CLAVE_ESTADO = 'manual_estado';
let ultimaUrlNavegada = '';
let ultimoCambioUrlMs = 0;

async function obtenerEstado() {
  const res = await chrome.storage.local.get(CLAVE_ESTADO);
  return (
    res[CLAVE_ESTADO] ?? {
      grabando: false,
      pausado: false,
      tituloManual: 'Manual de Usuario',
      autorManual: '',
      colorMarcador: '#DC2626',
      mostrarNumero: true,
      autoBlur: true,
      logoDataUrl: '',
      pasos: [],
    }
  );
}

async function guardarEstado(estado) {
  await chrome.storage.local.set({ [CLAVE_ESTADO]: estado });
  await actualizarBadge(estado);
}

async function actualizarBadge(estado) {
  if (estado.grabando && estado.pausado) {
    await chrome.action.setBadgeText({ text: 'II' });
    await chrome.action.setBadgeBackgroundColor({ color: '#D97706' });
  } else if (estado.grabando) {
    await chrome.action.setBadgeText({
      text: String(estado.pasos.length || 'REC'),
    });
    await chrome.action.setBadgeBackgroundColor({ color: '#DC2626' });
  } else {
    await chrome.action.setBadgeText({
      text: estado.pasos.length > 0 ? String(estado.pasos.length) : '',
    });
    await chrome.action.setBadgeBackgroundColor({ color: '#0F3A5D' });
  }
}

async function inyectarEnPestanaActiva() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (
      tab?.id &&
      tab.url &&
      !tab.url.startsWith('chrome://') &&
      !tab.url.startsWith('chrome-extension://')
    ) {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js'],
      });
      return tab;
    }
  } catch {
    // Pestaña restringida o ya inyectada
  }
  return null;
}

async function capturarPestana(windowId) {
  try {
    return await chrome.tabs.captureVisibleTab(
      windowId ?? chrome.windows.WINDOW_ID_CURRENT,
      { format: 'png' },
    );
  } catch {
    try {
      return await chrome.tabs.captureVisibleTab(null, { format: 'png' });
    } catch {
      return null;
    }
  }
}

async function anotarCaptura(dataUrl, evento, numeroPaso, colorMarcador = '#DC2626', autoBlur = true, mostrarNumero = true) {
  if (!dataUrl || typeof OffscreenCanvas === 'undefined') {
    return dataUrl;
  }
  try {
    const resp = await fetch(dataUrl);
    const blob = await resp.blob();
    const bitmap = await createImageBitmap(blob);

    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);

    if (
      evento.viewportWidth > 0 &&
      evento.viewportHeight > 0
    ) {
      const scaleX = bitmap.width / evento.viewportWidth;
      const scaleY = bitmap.height / evento.viewportHeight;

      // Auto-censura (blur) sobre campos de contraseña / sensibles
      if (autoBlur && Array.isArray(evento.blurRects)) {
        for (const r of evento.blurRects) {
          const rx = Math.max(0, Math.round(r.left * scaleX));
          const ry = Math.max(0, Math.round(r.top * scaleY));
          const rw = Math.min(bitmap.width - rx, Math.round(r.width * scaleX));
          const rh = Math.min(bitmap.height - ry, Math.round(r.height * scaleY));
          if (rw > 4 && rh > 4) {
            ctx.save();
            ctx.filter = 'blur(12px)';
            ctx.drawImage(bitmap, rx, ry, rw, rh, rx, ry, rw, rh);
            ctx.restore();
          }
        }
      }

      // Marco exacto alrededor del botón/campo (Bounding Box)
      if (evento.bbox && evento.bbox.width > 4 && evento.bbox.height > 4) {
        const bx = Math.round(evento.bbox.left * scaleX) - 4;
        const by = Math.round(evento.bbox.top * scaleY) - 4;
        const bw = Math.round(evento.bbox.width * scaleX) + 8;
        const bh = Math.round(evento.bbox.height * scaleY) + 8;
        ctx.save();
        ctx.strokeStyle = colorMarcador;
        ctx.lineWidth = Math.max(3, Math.round(3 * scaleX));
        ctx.strokeRect(bx, by, bw, bh);
        ctx.restore();
      }

      if (typeof evento.x === 'number' && typeof evento.y === 'number') {
        const cx = Math.round(evento.x * scaleX);
        const cy = Math.round(evento.y * scaleY);
        const radio = Math.max(18, Math.round(22 * scaleX));

        ctx.beginPath();
        ctx.arc(cx, cy, radio + 10, 0, Math.PI * 2);
        ctx.fillStyle = `${colorMarcador}38`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(cx, cy, radio, 0, Math.PI * 2);
        ctx.lineWidth = Math.max(4, Math.round(4 * scaleX));
        ctx.strokeStyle = colorMarcador;
        ctx.stroke();

        if (mostrarNumero && numeroPaso !== null && numeroPaso !== undefined && String(numeroPaso) !== '') {
          const badgeR = Math.max(13, Math.round(14 * scaleX));
          const bx = Math.min(bitmap.width - badgeR - 4, cx + radio);
          const by = Math.max(badgeR + 4, cy - radio);
          ctx.beginPath();
          ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
          ctx.fillStyle = colorMarcador;
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#FFFFFF';
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.font = `bold ${Math.max(14, Math.round(15 * scaleX))}px Arial, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(numeroPaso), bx, by + 1);
        }
      }
    }

    const outBlob = await canvas.convertToBlob({ type: 'image/png' });
    const buffer = await outBlob.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return `data:image/png;base64,${btoa(binary)}`;
  } catch {
    return dataUrl;
  }
}

chrome.tabs.onActivated.addListener(async () => {
  const estado = await obtenerEstado();
  if (estado.grabando) {
    await inyectarEnPestanaActiva();
  }
});

// Detectar cambios de pantalla/URL durante la grabación
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'complete' || !tab.active) return;
  if (!tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://')) return;

  const estado = await obtenerEstado();
  if (!estado.grabando || estado.pausado) return;

  await inyectarEnPestanaActiva();

  const ahora = Date.now();
  if (tab.url !== ultimaUrlNavegada && ahora - ultimoCambioUrlMs > 1800) {
    ultimaUrlNavegada = tab.url;
    ultimoCambioUrlMs = ahora;
    const captura = await capturarPestana(tab.windowId);
    if (captura) {
      const numeroPaso = estado.pasos.length + 1;
      estado.pasos.push({
        id: `${ahora}-${numeroPaso}`,
        numero: numeroPaso,
        descripcion: `Se abre la pantalla «${tab.title || tab.url}».`,
        url: tab.url,
        tituloPagina: tab.title || '',
        marcaTiempo: new Date().toISOString(),
        imagenOriginal: captura,
        imagen: captura,
        clicRel: null,
        zoomActivo: false,
      });
      await guardarEstado(estado);
    }
  }
});

// Atajos de teclado globales (Alt+Shift+P y Alt+Shift+C)
chrome.commands.onCommand.addListener(async (command) => {
  const estado = await obtenerEstado();
  if (!estado.grabando) return;

  if (command === 'pausar-reanudar') {
    estado.pausado = !estado.pausado;
    await guardarEstado(estado);
    return;
  }

  if (command === 'captura-rapida' && !estado.pausado) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return;
    const captura = await capturarPestana(tab.windowId);
    if (!captura) return;
    const numeroPaso = estado.pasos.length + 1;
    estado.pasos.push({
      id: `${Date.now()}-${numeroPaso}`,
      numero: numeroPaso,
      descripcion: 'Revisa esta pantalla antes de continuar al siguiente paso.',
      url: tab.url || '',
      tituloPagina: tab.title || '',
      marcaTiempo: new Date().toISOString(),
      imagenOriginal: captura,
      imagen: captura,
      clicRel: null,
      zoomActivo: false,
    });
    await guardarEstado(estado);
  }
});

chrome.runtime.onMessage.addListener((mensaje, sender, sendResponse) => {
  (async () => {
    if (mensaje?.tipo === 'OBTENER_ESTADO') {
      const estado = await obtenerEstado();
      sendResponse({ ok: true, estado });
      return;
    }

    if (mensaje?.tipo === 'INICIAR_GRABACION') {
      const estado = await obtenerEstado();
      estado.grabando = true;
      estado.pausado = false;
      if (mensaje.tituloManual) estado.tituloManual = mensaje.tituloManual;
      if (mensaje.autorManual !== undefined) estado.autorManual = mensaje.autorManual;
      if (mensaje.colorMarcador) estado.colorMarcador = mensaje.colorMarcador;
      if (mensaje.mostrarNumero !== undefined) estado.mostrarNumero = mensaje.mostrarNumero;
      if (mensaje.autoBlur !== undefined) estado.autoBlur = mensaje.autoBlur;
      if (mensaje.logoDataUrl !== undefined) estado.logoDataUrl = mensaje.logoDataUrl;

      const tab = await inyectarEnPestanaActiva();
      if (tab?.url) {
        ultimaUrlNavegada = tab.url;
        ultimoCambioUrlMs = Date.now();
      }
      if (estado.pasos.length === 0 && tab) {
        const capturaInicial = await capturarPestana(tab.windowId);
        if (capturaInicial) {
          estado.pasos.push({
            id: `${Date.now()}-1`,
            numero: 1,
            descripcion: `Ingresa a la pantalla «${tab.title || 'principal'}» para comenzar el proceso.`,
            url: tab.url || '',
            tituloPagina: tab.title || '',
            marcaTiempo: new Date().toISOString(),
            imagenOriginal: capturaInicial,
            imagen: capturaInicial,
            clicRel: null,
            zoomActivo: false,
          });
        }
      }

      await guardarEstado(estado);
      sendResponse({ ok: true, estado });
      return;
    }

    if (mensaje?.tipo === 'PAUSAR_REANUDAR') {
      const estado = await obtenerEstado();
      if (estado.grabando) {
        estado.pausado = !estado.pausado;
        await guardarEstado(estado);
      }
      sendResponse({ ok: true, estado });
      return;
    }

    if (mensaje?.tipo === 'DETENER_GRABACION') {
      const estado = await obtenerEstado();
      estado.grabando = false;
      estado.pausado = false;
      await guardarEstado(estado);
      sendResponse({ ok: true, estado });
      return;
    }

    if (mensaje?.tipo === 'ABRIR_EDITOR') {
      await chrome.tabs.create({ url: chrome.runtime.getURL('editor.html') });
      sendResponse({ ok: true });
      return;
    }

    if (mensaje?.tipo === 'LIMPIAR_PASOS') {
      const estado = {
        grabando: false,
        pausado: false,
        tituloManual: 'Manual de Usuario',
        autorManual: '',
        pasos: [],
      };
      await guardarEstado(estado);
      sendResponse({ ok: true, estado });
      return;
    }

    if (mensaje?.tipo === 'REGISTRAR_PASO') {
      const estado = await obtenerEstado();
      if (!estado.grabando || estado.pausado) {
        sendResponse({ ok: false, motivo: 'no_grabando' });
        return;
      }

      const ev = mensaje.evento ?? {};
      const urlActual = sender?.tab?.url || ev.url || '';
      ultimaUrlNavegada = urlActual;
      ultimoCambioUrlMs = Date.now();

      const captura = await capturarPestana(sender?.tab?.windowId);
      const clicRel =
        typeof ev.x === 'number' &&
        typeof ev.y === 'number' &&
        ev.viewportWidth > 0 &&
        ev.viewportHeight > 0
          ? {
              xRel: Math.max(0, Math.min(1, ev.x / ev.viewportWidth)),
              yRel: Math.max(0, Math.min(1, ev.y / ev.viewportHeight)),
            }
          : null;

      // Agrupación inteligente si se vuelve a escribir en el mismo campo en menos de 10s
      const ultimoPaso = estado.pasos[estado.pasos.length - 1];
      const esMismoCampo =
        ev.campoKey &&
        ultimoPaso?.campoKey === ev.campoKey &&
        ultimoPaso?.url === urlActual &&
        Date.now() - Date.parse(ultimoPaso.marcaTiempo || 0) < 10_000;

      if (esMismoCampo) {
        const imagenAnotada = captura
          ? await anotarCaptura(captura, ev, ultimoPaso.numero, estado.colorMarcador, estado.autoBlur, estado.mostrarNumero !== false)
          : ultimoPaso.imagen;
        ultimoPaso.descripcion = ev.descripcion || ultimoPaso.descripcion;
        ultimoPaso.marcaTiempo = new Date().toISOString();
        if (captura) {
          ultimoPaso.imagenOriginal = captura;
          ultimoPaso.imagen = imagenAnotada;
        }
        if (clicRel) ultimoPaso.clicRel = clicRel;
        await guardarEstado(estado);
        sendResponse({ ok: true, paso: ultimoPaso, total: estado.pasos.length });
        return;
      }

      const numeroPaso = estado.pasos.length + 1;
      const imagenAnotada = captura
        ? await anotarCaptura(captura, ev, numeroPaso, estado.colorMarcador, estado.autoBlur, estado.mostrarNumero !== false)
        : null;

      const nuevoPaso = {
        id: `${Date.now()}-${numeroPaso}`,
        numero: numeroPaso,
        descripcion: ev.descripcion || `Paso ${numeroPaso}`,
        url: urlActual,
        tituloPagina: sender?.tab?.title || '',
        marcaTiempo: new Date().toISOString(),
        campoKey: ev.campoKey || null,
        clicRel,
        bbox: ev.bbox || null,
        viewport: ev.viewportWidth > 0 ? { w: ev.viewportWidth, h: ev.viewportHeight } : null,
        colorMarcador: estado.colorMarcador || '#DC2626',
        mostrarNumero: estado.mostrarNumero !== false,
        zoomActivo: false,
        imagenOriginal: captura,
        imagen: imagenAnotada,
      };

      estado.pasos.push(nuevoPaso);
      await guardarEstado(estado);
      sendResponse({ ok: true, paso: nuevoPaso, total: estado.pasos.length });
      return;
    }
  })();
  return true;
});
