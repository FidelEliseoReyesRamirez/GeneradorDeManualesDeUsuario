(() => {
  if (window.__grabadorManualInstalado) return;
  window.__grabadorManualInstalado = true;

  const CLAVE_ESTADO = 'manual_estado';
  let grabandoActivo = false;
  let pausadoActivo = false;
  let totalPasos = 0;
  let ultimoRegistroMs = 0;
  let barraEl = null;

  function limpiarTexto(texto) {
    return String(texto || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 70);
  }

  function obtenerEtiquetaElemento(el) {
    if (!el) return '';
    const aria = limpiarTexto(el.getAttribute?.('aria-label'));
    if (aria) return aria;
    const title = limpiarTexto(el.getAttribute?.('title'));
    if (title) return title;
    const placeholder = limpiarTexto(el.getAttribute?.('placeholder'));
    if (placeholder) return placeholder;
    const alt = limpiarTexto(el.getAttribute?.('alt'));
    if (alt) return alt;
    if (el.id) {
      const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      const txtLbl = limpiarTexto(lbl?.textContent);
      if (txtLbl) return txtLbl;
    }
    const texto = limpiarTexto(el.innerText || el.textContent);
    return texto || '';
  }

  function describirInteraccion(el, tipo) {
    const objetivo =
      el?.closest?.(
        'button, a, [role="button"], [role="tab"], [role="menuitem"], input, select, textarea, label',
      ) || el;

    const tag = (objetivo?.tagName || '').toLowerCase();
    const role = (objetivo?.getAttribute?.('role') || '').toLowerCase();
    const etiqueta = obtenerEtiquetaElemento(objetivo);
    const nombre = etiqueta ? `«${etiqueta}»` : 'este elemento';

    if (tipo === 'enter') {
      return 'Presiona la tecla «Enter» para confirmar y pasar al siguiente paso.';
    }

    if (tipo === 'input') {
      const valor = limpiarTexto(objetivo?.value);
      const tipoInput = (objetivo?.getAttribute?.('type') || '').toLowerCase();
      if (tipoInput === 'password') {
        return `Ingresa tu contraseña en el campo ${nombre} y continúa al siguiente paso.`;
      }
      if (valor) {
        return `Escribe «${valor}» en el campo ${nombre} para completar este dato.`;
      }
      return `Completa el campo ${nombre} y avanza al siguiente campo.`;
    }

    if (tipo === 'select') {
      const opcion =
        limpiarTexto(objetivo?.options?.[objetivo.selectedIndex]?.text) || '';
      return opcion
        ? `Selecciona la opción «${opcion}» en ${nombre} y continúa.`
        : `Despliega ${nombre} y elige la opción deseada.`;
    }

    if (tag === 'a') {
      return `Haz clic en el enlace ${nombre} para abrir esa sección.`;
    }
    if (tag === 'button' || role === 'button') {
      if (/siguiente|continuar|avanzar|guardar|enviar|confirmar/i.test(etiqueta)) {
        return `Presiona el botón ${nombre} para avanzar al siguiente paso.`;
      }
      if (/buscar|filtrar/i.test(etiqueta)) {
        return `Presiona el botón ${nombre} para ejecutar la búsqueda.`;
      }
      return `Presiona el botón ${nombre} para realizar esta acción.`;
    }
    if (role === 'tab') {
      return `Haz clic en la pestaña ${nombre} para cambiar de vista.`;
    }
    if (role === 'menuitem') {
      return `Selecciona «${etiqueta || 'la opción'}» en el menú para continuar.`;
    }
    if (tag === 'input' || tag === 'textarea') {
      const tipoInput = (objetivo?.getAttribute?.('type') || '').toLowerCase();
      if (tipoInput === 'checkbox' || tipoInput === 'radio') {
        return `Marca la opción ${nombre} antes de continuar.`;
      }
      return `Haz clic en el campo ${nombre} para ingresar información.`;
    }

    return etiqueta
      ? `Haz clic en ${nombre} y sigue con el siguiente paso.`
      : 'Haz clic en el área señalada para continuar.';
  }

  function mostrarDestelloVisual(x, y) {
    const anillo = document.createElement('div');
    anillo.style.cssText = [
      'position:fixed',
      `left:${x - 18}px`,
      `top:${y - 18}px`,
      'width:36px',
      'height:36px',
      'border-radius:50%',
      'border:3px solid #DC2626',
      'background:rgba(220,38,38,0.18)',
      'pointer-events:none',
      'z-index:2147483647',
      'transition:transform 260ms ease-out, opacity 260ms ease-out',
    ].join(';');
    document.documentElement.appendChild(anillo);
    requestAnimationFrame(() => {
      anillo.style.transform = 'scale(1.4)';
      anillo.style.opacity = '0';
    });
    setTimeout(() => anillo.remove(), 300);
  }

  function actualizarBarraFlotante() {
    if (!grabandoActivo) {
      if (barraEl) {
        barraEl.remove();
        barraEl = null;
      }
      return;
    }

    if (!barraEl && document.body) {
      barraEl = document.createElement('div');
      barraEl.id = '__grabador-barra-flotante';
      barraEl.style.cssText = [
        'position:fixed',
        'bottom:18px',
        'right:18px',
        'z-index:2147483647',
        'display:flex',
        'align-items:center',
        'gap:8px',
        'padding:8px 12px',
        'border-radius:999px',
        'background:#0f172a',
        'color:#f8fafc',
        'border:1px solid #334155',
        'box-shadow:0 8px 24px rgba(0,0,0,0.35)',
        'font-family:Arial,sans-serif',
        'font-size:12px',
        'font-weight:700',
      ].join(';');
      document.body.appendChild(barraEl);
    }

    if (!barraEl) return;

    barraEl.innerHTML = '';

    const estadoSpan = document.createElement('span');
    estadoSpan.textContent = pausadoActivo
      ? `⏸ Pausado (${totalPasos})`
      : `● Grabando (${totalPasos})`;
    estadoSpan.style.color = pausadoActivo ? '#fbbf24' : '#f87171';
    barraEl.appendChild(estadoSpan);

    const btnPausa = document.createElement('button');
    btnPausa.textContent = pausadoActivo ? 'Reanudar' : 'Pausar';
    btnPausa.style.cssText =
      'cursor:pointer;border:none;border-radius:99px;padding:5px 10px;background:#1e293b;color:#f8fafc;font-size:11px;font-weight:700;';
    btnPausa.addEventListener('click', (ev) => {
      ev.stopPropagation();
      chrome.runtime.sendMessage({ tipo: 'PAUSAR_REANUDAR' });
    });
    barraEl.appendChild(btnPausa);

    const btnCap = document.createElement('button');
    btnCap.textContent = '+ Captura';
    btnCap.style.cssText =
      'cursor:pointer;border:none;border-radius:99px;padding:5px 10px;background:#0d9488;color:#ffffff;font-size:11px;font-weight:700;';
    btnCap.addEventListener('click', (ev) => {
      ev.stopPropagation();
      enviarPaso({
        descripcion: 'Revisa esta pantalla antes de continuar al siguiente paso.',
      });
    });
    barraEl.appendChild(btnCap);

    const btnStop = document.createElement('button');
    btnStop.textContent = 'Finalizar';
    btnStop.style.cssText =
      'cursor:pointer;border:none;border-radius:99px;padding:5px 10px;background:#0284c7;color:#ffffff;font-size:11px;font-weight:700;';
    btnStop.addEventListener('click', (ev) => {
      ev.stopPropagation();
      chrome.runtime.sendMessage({ tipo: 'DETENER_GRABACION' }, () => {
        chrome.runtime.sendMessage({ tipo: 'ABRIR_EDITOR' });
      });
    });
    barraEl.appendChild(btnStop);
  }

  function obtenerBbox(el) {
    const objetivo =
      el?.closest?.(
        'button, a, [role="button"], [role="tab"], [role="menuitem"], input, select, textarea, label',
      ) || el;
    if (!objetivo?.getBoundingClientRect) return null;
    const r = objetivo.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    return {
      left: Math.round(r.left),
      top: Math.round(r.top),
      width: Math.round(r.width),
      height: Math.round(r.height),
    };
  }

  function obtenerRectsSensibles() {
    const rects = [];
    document
      .querySelectorAll('input[type="password"], [data-sensible="true"]')
      .forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width > 4 && r.height > 4) {
          rects.push({
            left: Math.round(r.left),
            top: Math.round(r.top),
            width: Math.round(r.width),
            height: Math.round(r.height),
          });
        }
      });
    return rects;
  }

  function enviarPaso(evento) {
    if (barraEl) barraEl.style.display = 'none';
    const blurRects = obtenerRectsSensibles();
    try {
      chrome.runtime.sendMessage(
        {
          tipo: 'REGISTRAR_PASO',
          evento: {
            ...evento,
            blurRects,
            url: window.location.href,
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
          },
        },
        () => {
          if (barraEl) barraEl.style.display = 'flex';
          if (typeof evento.x === 'number' && typeof evento.y === 'number') {
            mostrarDestelloVisual(evento.x, evento.y);
          }
        },
      );
    } catch {
      if (barraEl) barraEl.style.display = 'flex';
    }
  }

  function sincronizar(estado) {
    grabandoActivo = Boolean(estado?.grabando);
    pausadoActivo = Boolean(estado?.pausado);
    totalPasos = estado?.pasos?.length || 0;
    actualizarBarraFlotante();
  }

  chrome.storage.local.get(CLAVE_ESTADO, (res) => {
    sincronizar(res?.[CLAVE_ESTADO]);
  });

  chrome.storage.onChanged.addListener((cambios, area) => {
    if (area === 'local' && cambios[CLAVE_ESTADO]) {
      sincronizar(cambios[CLAVE_ESTADO].newValue);
    }
  });

  // Capturar en pointerdown (antes de que onClick abra modales con animación o navegue)
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isTrusted || e.button !== 0 || !grabandoActivo || pausadoActivo) return;
      if (barraEl && barraEl.contains(e.target)) return;

      const ahora = Date.now();
      if (ahora - ultimoRegistroMs < 300) return;
      ultimoRegistroMs = ahora;

      const x = e.clientX;
      const y = e.clientY;
      const bbox = obtenerBbox(e.target);
      const descripcion = describirInteraccion(e.target, 'click');
      enviarPaso({ x, y, bbox, descripcion });
    },
    true,
  );

  document.addEventListener(
    'change',
    (e) => {
      if (!e.isTrusted || !grabandoActivo || pausadoActivo) return;
      const el = e.target;
      const tag = (el?.tagName || '').toLowerCase();
      if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') return;

      const rect = el.getBoundingClientRect();
      const x = Math.round(rect.left + rect.width / 2);
      const y = Math.round(rect.top + rect.height / 2);
      const bbox = obtenerBbox(el);
      const campoKey = `${tag}:${el.id || el.name || el.getAttribute('placeholder') || el.getAttribute('aria-label') || 'campo'}`;
      const descripcion = describirInteraccion(
        el,
        tag === 'select' ? 'select' : 'input',
      );
      enviarPaso({ x, y, bbox, descripcion, campoKey });
    },
    true,
  );

  document.addEventListener(
    'keydown',
    (e) => {
      if (!e.isTrusted || !grabandoActivo || pausadoActivo) return;
      if (e.key !== 'Enter') return;
      const ahora = Date.now();
      if (ahora - ultimoRegistroMs < 250) return;
      ultimoRegistroMs = ahora;
      enviarPaso({ descripcion: describirInteraccion(e.target, 'enter') });
    },
    true,
  );
})();
