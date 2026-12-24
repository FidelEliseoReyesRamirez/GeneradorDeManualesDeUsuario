const CLAVE_PREFS = 'manual_preferencias';
const badgeEstado = document.getElementById('badgeEstado');
const inputTitulo = document.getElementById('inputTitulo');
const inputAutor = document.getElementById('inputAutor');
const chkMostrarNumero = document.getElementById('chkMostrarNumero');
const chkAutoBlur = document.getElementById('chkAutoBlur');
const inputLogo = document.getElementById('inputLogo');
const logoPreview = document.getElementById('logoPreview');
const btnQuitarLogo = document.getElementById('btnQuitarLogo');
const txtContador = document.getElementById('txtContador');
const btnGrabar = document.getElementById('btnGrabar');
const btnPausar = document.getElementById('btnPausar');
const btnDetener = document.getElementById('btnDetener');
const btnEditor = document.getElementById('btnEditor');
const btnLimpiar = document.getElementById('btnLimpiar');

let prefs = {
  colorMarcador: '#DC2626',
  autorManual: '',
  mostrarNumero: true,
  autoBlur: true,
  logoDataUrl: '',
};

async function guardarPrefs() {
  await chrome.storage.local.set({ [CLAVE_PREFS]: prefs });
}

function pintarPrefs() {
  inputAutor.value = prefs.autorManual || '';
  chkMostrarNumero.checked = prefs.mostrarNumero !== false;
  chkAutoBlur.checked = prefs.autoBlur !== false;
  document.querySelectorAll('.swatch').forEach((s) => {
    s.classList.toggle('activo', s.dataset.color === prefs.colorMarcador);
  });
  if (prefs.logoDataUrl) {
    logoPreview.src = prefs.logoDataUrl;
    logoPreview.style.display = 'block';
    btnQuitarLogo.style.display = 'inline-block';
  } else {
    logoPreview.style.display = 'none';
    btnQuitarLogo.style.display = 'none';
  }
}

function render(estado) {
  inputTitulo.value = estado.tituloManual || 'Manual de Usuario';
  if (estado.autorManual && !prefs.autorManual) {
    inputAutor.value = estado.autorManual;
  }
  const total = estado.pasos?.length || 0;
  txtContador.textContent =
    total === 1 ? '1 paso capturado' : `${total} pasos capturados`;

  if (estado.grabando && estado.pausado) {
    badgeEstado.textContent = 'PAUSADO';
    badgeEstado.className = 'estado pause';
    btnGrabar.style.display = 'none';
    btnPausar.style.display = 'block';
    btnPausar.textContent = '▶ Reanudar captura';
    btnDetener.style.display = 'block';
  } else if (estado.grabando) {
    badgeEstado.textContent = 'GRABANDO';
    badgeEstado.className = 'estado rec';
    btnGrabar.style.display = 'none';
    btnPausar.style.display = 'block';
    btnPausar.textContent = '⏸ Pausar captura';
    btnDetener.style.display = 'block';
  } else {
    badgeEstado.textContent = 'Listo';
    badgeEstado.className = 'estado';
    btnGrabar.style.display = 'block';
    btnPausar.style.display = 'none';
    btnDetener.style.display = 'none';
  }
}

chrome.storage.local.get(CLAVE_PREFS, (res) => {
  if (res[CLAVE_PREFS]) prefs = { ...prefs, ...res[CLAVE_PREFS] };
  pintarPrefs();
});

chrome.runtime.sendMessage({ tipo: 'OBTENER_ESTADO' }, (res) => {
  if (res?.ok) render(res.estado);
});

document.querySelectorAll('.swatch').forEach((s) => {
  s.addEventListener('click', () => {
    prefs.colorMarcador = s.dataset.color;
    pintarPrefs();
    void guardarPrefs();
  });
});

inputAutor.addEventListener('change', () => {
  prefs.autorManual = inputAutor.value.trim();
  void guardarPrefs();
});

chkMostrarNumero.addEventListener('change', () => {
  prefs.mostrarNumero = chkMostrarNumero.checked;
  void guardarPrefs();
});

chkAutoBlur.addEventListener('change', () => {
  prefs.autoBlur = chkAutoBlur.checked;
  void guardarPrefs();
});

inputLogo.addEventListener('change', () => {
  const file = inputLogo.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    prefs.logoDataUrl = String(reader.result || '');
    pintarPrefs();
    void guardarPrefs();
  };
  reader.readAsDataURL(file);
});

btnQuitarLogo.addEventListener('click', () => {
  prefs.logoDataUrl = '';
  pintarPrefs();
  void guardarPrefs();
});

btnGrabar.addEventListener('click', async () => {
  prefs.autorManual = inputAutor.value.trim();
  await guardarPrefs();
  chrome.runtime.sendMessage(
    {
      tipo: 'INICIAR_GRABACION',
      tituloManual: inputTitulo.value.trim() || 'Manual de Usuario',
      autorManual: prefs.autorManual,
      colorMarcador: prefs.colorMarcador,
      mostrarNumero: prefs.mostrarNumero,
      autoBlur: prefs.autoBlur,
      logoDataUrl: prefs.logoDataUrl,
    },
    (res) => {
      if (res?.ok) {
        render(res.estado);
        window.close();
      }
    },
  );
});

btnPausar.addEventListener('click', () => {
  chrome.runtime.sendMessage({ tipo: 'PAUSAR_REANUDAR' }, (res) => {
    if (res?.ok) render(res.estado);
  });
});

btnDetener.addEventListener('click', () => {
  chrome.runtime.sendMessage({ tipo: 'DETENER_GRABACION' }, (res) => {
    if (res?.ok) {
      render(res.estado);
      chrome.tabs.create({ url: chrome.runtime.getURL('editor.html') });
      window.close();
    }
  });
});

btnEditor.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('editor.html') });
  window.close();
});

btnLimpiar.addEventListener('click', () => {
  chrome.runtime.sendMessage({ tipo: 'LIMPIAR_PASOS' }, (res) => {
    if (res?.ok) render(res.estado);
  });
});
