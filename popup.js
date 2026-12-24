const badgeEstado = document.getElementById('badgeEstado');
const inputTitulo = document.getElementById('inputTitulo');
const txtContador = document.getElementById('txtContador');
const btnGrabar = document.getElementById('btnGrabar');
const btnPausar = document.getElementById('btnPausar');
const btnDetener = document.getElementById('btnDetener');
const btnEditor = document.getElementById('btnEditor');
const btnLimpiar = document.getElementById('btnLimpiar');

function render(estado) {
  inputTitulo.value = estado.tituloManual || 'Manual de Usuario';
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

chrome.runtime.sendMessage({ tipo: 'OBTENER_ESTADO' }, (res) => {
  if (res?.ok) render(res.estado);
});

btnGrabar.addEventListener('click', () => {
  chrome.runtime.sendMessage(
    {
      tipo: 'INICIAR_GRABACION',
      tituloManual: inputTitulo.value.trim() || 'Manual de Usuario',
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
