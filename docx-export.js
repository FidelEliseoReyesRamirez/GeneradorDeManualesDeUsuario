/**
 * Exportador nativo .docx (OpenXML) en JavaScript puro para navegador,
 * sin dependencias externas. Empaqueta archivos con método ZIP STORE + CRC32.
 */
(function () {
  const tablaCrc = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tablaCrc[i] = c >>> 0;
  }

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = tablaCrc[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function escXml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function u16(val) {
    const b = new Uint8Array(2);
    new DataView(b.buffer).setUint16(0, val, true);
    return b;
  }

  function u32(val) {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, val, true);
    return b;
  }

  function strBytes(str) {
    return new TextEncoder().encode(str);
  }

  function dataUrlABytes(dataUrl) {
    const base64 = dataUrl.split(',')[1] || '';
    const bin = atob(base64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  function leerDimensionesPng(bytes) {
    if (bytes.length < 24) return { w: 1280, h: 720 };
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { w: dv.getUint32(16, false), h: dv.getUint32(20, false) };
  }

  function crearZip(entradas) {
    const locales = [];
    const centrales = [];
    let offset = 0;

    for (const ent of entradas) {
      const nombreBytes = strBytes(ent.nombre);
      const data = typeof ent.contenido === 'string' ? strBytes(ent.contenido) : ent.contenido;
      const crc = crc32(data);
      const size = data.length;

      const localHdr = [
        u32(0x04034b50), u16(20), u16(0), u16(0), u16(0), u16(0),
        u32(crc), u32(size), u32(size), u16(nombreBytes.length), u16(0), nombreBytes, data,
      ];
      let localLen = 0;
      for (const p of localHdr) localLen += p.length;
      const localBuf = new Uint8Array(localLen);
      let pos = 0;
      for (const p of localHdr) { localBuf.set(p, pos); pos += p.length; }
      locales.push(localBuf);

      const cenHdr = [
        u32(0x02014b50), u16(20), u16(20), u16(0), u16(0), u16(0), u16(0),
        u32(crc), u32(size), u32(size), u16(nombreBytes.length), u16(0), u16(0),
        u16(0), u16(0), u32(0), u32(offset), nombreBytes,
      ];
      let cenLen = 0;
      for (const p of cenHdr) cenLen += p.length;
      const cenBuf = new Uint8Array(cenLen);
      pos = 0;
      for (const p of cenHdr) { cenBuf.set(p, pos); pos += p.length; }
      centrales.push(cenBuf);

      offset += localLen;
    }

    let cenTotal = 0;
    for (const c of centrales) cenTotal += c.length;
    const eocd = [
      u32(0x06054b50), u16(0), u16(0), u16(entradas.length), u16(entradas.length),
      u32(cenTotal), u32(offset), u16(0),
    ];

    let total = offset + cenTotal;
    for (const e of eocd) total += e.length;
    const out = new Uint8Array(total);
    let p = 0;
    for (const l of locales) { out.set(l, p); p += l.length; }
    for (const c of centrales) { out.set(c, p); p += c.length; }
    for (const e of eocd) { out.set(e, p); p += e.length; }
    return new Blob([out], {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
  }

  window.exportarManualDocx = function exportarManualDocx(manual) {
    const titulo = manual.tituloManual || 'Manual de Usuario';
    const autor = manual.autorManual || 'Usuario';
    const fecha = new Date().toLocaleDateString('es-BO', {
      year: 'numeric', month: 'long', day: 'numeric',
    });

    const rels = [
      '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
    ];
    const medias = [];
    const cuerpo = [];

    // Portada con logo opcional
    if (manual.logoDataUrl && manual.logoDataUrl.startsWith('data:image/')) {
      const logoBytes = dataUrlABytes(manual.logoDataUrl);
      const extLogo = manual.logoDataUrl.includes('image/jpeg') ? 'jpg' : 'png';
      const logoNombre = `logo-portada.${extLogo}`;
      rels.push(`<Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${logoNombre}"/>`);
      medias.push({ nombre: `word/media/${logoNombre}`, contenido: logoBytes });
      const lcx = 1600000;
      const lcy = 1600000;
      cuerpo.push(`<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="800" w:after="240"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${lcx}" cy="${lcy}"/><wp:docPr id="999" name="${logoNombre}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="999" name="${logoNombre}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdLogo" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${lcx}" cy="${lcy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`);
    }

    cuerpo.push(`<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="600" w:after="200"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="0F3A5D"/><w:sz w:val="48"/></w:rPr><w:t>${escXml(titulo)}</w:t></w:r></w:p>`);
    cuerpo.push(`<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="120"/></w:pPr><w:r><w:rPr><w:color w:val="0D9488"/><w:sz w:val="26"/></w:rPr><w:t>Manual de Usuario Paso a Paso</w:t></w:r></w:p>`);
    cuerpo.push(`<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="80"/></w:pPr><w:r><w:rPr><w:color w:val="475569"/><w:sz w:val="22"/></w:rPr><w:t>Autor: ${escXml(autor)}  |  Fecha: ${escXml(fecha)}</w:t></w:r></w:p>`);
    const pasosSolo = (manual.pasos || []).filter((p) => p.tipo !== 'seccion');
    const secciones = (manual.pasos || []).filter((p) => p.tipo === 'seccion');
    cuerpo.push(`<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="400"/></w:pPr><w:r><w:rPr><w:color w:val="475569"/><w:sz w:val="20"/></w:rPr><w:t>Total de pasos: ${pasosSolo.length}</w:t></w:r></w:p>`);
    cuerpo.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');

    // Índice automático si existen secciones
    if (secciones.length > 0) {
      cuerpo.push('<w:p><w:pPr><w:spacing w:after="140"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="0F3A5D"/><w:sz w:val="32"/></w:rPr><w:t>Índice de Contenidos</w:t></w:r></w:p>');
      secciones.forEach((sec, sIdx) => {
        cuerpo.push(`<w:p><w:pPr><w:spacing w:after="80"/></w:pPr><w:r><w:rPr><w:color w:val="334155"/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${sIdx + 1}. ${escXml(sec.descripcion)}</w:t></w:r></w:p>`);
      });
      cuerpo.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
    }

    let numPaso = 0;
    (manual.pasos || []).forEach((paso, idx) => {
      if (paso.tipo === 'seccion') {
        cuerpo.push(
          `<w:p><w:pPr><w:keepNext/><w:spacing w:before="320" w:after="120"/><w:pBdr><w:bottom w:val="single" w:sz="12" w:space="4" w:color="0F3A5D"/></w:pBdr></w:pPr><w:r><w:rPr><w:b/><w:color w:val="0F3A5D"/><w:sz w:val="32"/></w:rPr><w:t xml:space="preserve">${escXml(paso.descripcion)}</w:t></w:r></w:p>`,
        );
        return;
      }
      numPaso += 1;
      cuerpo.push(
        `<w:p><w:pPr><w:keepNext/><w:spacing w:before="220" w:after="80"/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="4" w:color="0D9488"/></w:pBdr></w:pPr><w:r><w:rPr><w:b/><w:color w:val="0F3A5D"/><w:sz w:val="28"/></w:rPr><w:t xml:space="preserve">Paso ${numPaso}: ${escXml(paso.descripcion)}</w:t></w:r></w:p>`,
      );
      if (paso.url) {
        cuerpo.push(
          `<w:p><w:pPr><w:keepNext/><w:spacing w:after="80"/></w:pPr><w:r><w:rPr><w:i/><w:color w:val="64748B"/><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve">URL: ${escXml(paso.url)}</w:t></w:r></w:p>`,
        );
      }
      if (paso.imagen && paso.imagen.startsWith('data:image/png')) {
        const rid = `rIdImg${idx + 1}`;
        const fname = `paso-${idx + 1}.png`;
        const bytes = dataUrlABytes(paso.imagen);
        const { w, h } = leerDimensionesPng(bytes);
        const maxCx = 5900000;
        const cx = maxCx;
        const cy = Math.round(maxCx * (h / Math.max(1, w)));
        rels.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${fname}"/>`);
        medias.push({ nombre: `word/media/${fname}`, contenido: bytes });
        cuerpo.push(`<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="200"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${idx + 1}" name="${fname}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${idx + 1}" name="${fname}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`);
      }
    });

    const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${cuerpo.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>`;
    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>`;
    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
    const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
    const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`;
    const coreXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${escXml(titulo)}</dc:title><dc:creator>${escXml(autor)}</dc:creator><cp:lastModifiedBy>${escXml(autor)}</cp:lastModifiedBy></cp:coreProperties>`;

    return crearZip([
      { nombre: '[Content_Types].xml', contenido: contentTypes },
      { nombre: '_rels/.rels', contenido: rootRels },
      { nombre: 'docProps/core.xml', contenido: coreXml },
      { nombre: 'word/styles.xml', contenido: stylesXml },
      { nombre: 'word/_rels/document.xml.rels', contenido: docRels },
      { nombre: 'word/document.xml', contenido: docXml },
      ...medias,
    ]);
  };
})();
