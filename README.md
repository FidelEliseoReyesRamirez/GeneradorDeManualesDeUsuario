# Grabador de Pantalla — Generador de Manuales de Usuario

Extensión de navegador (**Manifest V3**) que captura pantallas automáticamente en cada clic, escritura o cambio de pantalla, genera descripciones paso a paso en español y permite editar, anotar y exportar manuales de usuario profesionales sin depender de servicios externos.

---

## Características principales

- **Captura automática por interacción:** Registra cada clic (con marco exacto alrededor del botón/campo, círculo e insignia numerada en el color que elijas), escritura en formularios (agrupada por campo), selección en listas, tecla `Enter` y cambios de página/URL.
- **Auto-censura de contraseñas:** Difumina automáticamente campos `type="password"` y elementos sensibles antes de guardar la captura.
- **Personalización previa:** Configura título, autor, color del marcador y logo institucional para la portada desde el popup antes de iniciar.
- **Secciones e índice automático:** Agrega capítulos en el editor y genera un índice automático en el `.docx`.
- **Redacción formal:** Botón **`✨ Redactar formal`** para estandarizar automáticamente el tono institucional de todos los pasos.
- **Mini-barra flotante en pantalla:** Permite **Pausar / Reanudar**, tomar **`+ Captura`** manual y **Finalizar** directamente desde la página (se oculta automáticamente durante la captura).
- **Descripciones guiadas en español:** Redacta indicaciones claras según el elemento (*"Presiona el botón «Siguiente» para avanzar al siguiente paso"*, *"Escribe «...» en el campo «...»"*) e incluye sugerencias rápidas editables.
- **Editor visual de anotaciones:** Dibuja **Círculos**, **Rectángulos**, **Flechas**, **Texto** y aplica **Difuminado (*Blur*)** para censurar datos sensibles antes de exportar, con soporte para **Deshacer** y **Restaurar original**.
- **Zoom inteligente al clic:** Alterna cada paso entre **pantalla completa** y **recorte ampliado** enfocado en el elemento donde hiciste clic.
- **Historial de manuales:** Guarda hasta 20 manuales en `chrome.storage.local` para reabrirlos o editarlos más adelante.
- **Exportación múltiple 100% local:**
  - **Word nativo (`.docx`)** con portada, autor, fecha, pasos numerados e imágenes incrustadas.
  - **PNG individual por paso** o **descarga masiva de todos los pasos en PNG**.
  - **Markdown (`.md`)** y **PDF** (mediante impresión limpia).

---

## Atajos de teclado

| Atajo | Acción |
| --- | --- |
| `Alt + Shift + P` | Pausar o reanudar la grabación |
| `Alt + Shift + C` | Tomar captura manual rápida |

---

## Instalación en Chrome / Edge / Brave

1. Clona o descarga este repositorio.
2. Abre `chrome://extensions` (o `edge://extensions` / `brave://extensions`).
3. Activa el **Modo de desarrollador** en la esquina superior derecha.
4. Haz clic en **Cargar descomprimida** (*Load unpacked*) y selecciona la carpeta del proyecto.
5. Fija el ícono **Grabador de Pantalla** en la barra del navegador, presiona **Iniciar captura** y comienza a navegar.

---

## Estructura del proyecto

```text
├── manifest.json     # Configuración Manifest V3, permisos y atajos
├── background.js     # Service worker: captura de pestañas, anotación de clics y navegación
├── content.js        # Detector de interacciones, mini-barra flotante y descripciones automáticas
├── popup.html / .js  # Panel rápido de inicio, pausa y conteo de pasos
├── editor.html / .js # Editor paso a paso, zoom al clic, historial y canvas de figuras/blur
├── docx-export.js    # Generador nativo de archivos .docx (OpenXML) sin dependencias
└── README.md
```
