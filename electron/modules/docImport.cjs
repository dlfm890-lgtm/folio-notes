const fs = require('fs');
const path = require('path');
const { inspectPdfBufferSecurity } = require('./pdfSecurity.cjs');

const MAX_PDF_PAGES = 500;

const MAX_ARCHIVE_FILE_BYTES = 80 * 1024 * 1024; // 80 MB input archive cap
const MAX_ZIP_ENTRIES = 1500;
const MAX_SINGLE_ENTRY_BYTES = 25 * 1024 * 1024; // 25 MB single XML/image entry cap
const MAX_TOTAL_EXTRACTED_BYTES = 120 * 1024 * 1024; // 120 MB total extracted cap (Zip Bomb guard)

async function openZipArchiveSafely(filePath) {
  const st = fs.statSync(filePath);
  if (st.size > MAX_ARCHIVE_FILE_BYTES) {
    throw new Error(`문서 파일 용량이 너무 큽니다 (최대 80MB 허용, 현재 ${(st.size / 1048576).toFixed(1)}MB).`);
  }
  const JSZip = require('jszip');
  const buf = fs.readFileSync(filePath);
  const zip = await JSZip.loadAsync(buf);
  const entryNames = Object.keys(zip.files);
  if (entryNames.length > MAX_ZIP_ENTRIES) {
    throw new Error(`압축 문서 내부 항목 수가 비정상적으로 많습니다 (${entryNames.length}개 · Zip Bomb 보호 차단).`);
  }
  return { zip, budget: { totalBytes: 0 } };
}

async function readZipEntrySafely(entry, format, budget) {
  if (!entry) return format === 'string' ? '' : Buffer.alloc(0);
  const declaredSize = Number(entry._data && entry._data.uncompressedSize);
  if (Number.isFinite(declaredSize) && declaredSize > MAX_SINGLE_ENTRY_BYTES) {
    throw new Error(`문서 내부 단일 항목 크기가 허용 한도(25MB)를 초과했습니다.`);
  }
  if (Number.isFinite(declaredSize) && budget.totalBytes + declaredSize > MAX_TOTAL_EXTRACTED_BYTES) {
    throw new Error(`문서 압축 해제 총량이 허용 한도(120MB)를 초과했습니다 (Zip Bomb 보호 차단).`);
  }
  const data = await entry.async(format);
  const actualBytes = format === 'string' ? Buffer.byteLength(data, 'utf8') : data.length;
  if (actualBytes > MAX_SINGLE_ENTRY_BYTES) {
    throw new Error(`문서 내부 단일 항목 크기가 허용 한도(25MB)를 초과했습니다.`);
  }
  budget.totalBytes += actualBytes;
  if (budget.totalBytes > MAX_TOTAL_EXTRACTED_BYTES) {
    throw new Error(`문서 압축 해제 총량이 허용 한도(120MB)를 초과했습니다 (Zip Bomb 보호 차단).`);
  }
  return data;
}

function sanitizeAltLabel(rawName) {
  return path.basename(String(rawName || 'image')).replace(/[\[\]()\r\n]/g, '').slice(0, 64) || 'image';
}

function unescapeXmlEntities(str) {
  const entities = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
  return String(str || '').replace(/&(#x[\da-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (match, token) => {
    if (!token.startsWith('#')) return entities[token] ?? match;
    const value = token[1].toLowerCase() === 'x' ? parseInt(token.slice(2), 16) : Number(token.slice(1));
    return value <= 0x10ffff && !(value >= 0xd800 && value <= 0xdfff) ? String.fromCodePoint(value) : match;
  });
}

async function readOfficeXml(entry, budget, prefix, namespace) {
  const bytes = await readZipEntrySafely(entry, 'nodebuffer', budget);
  const encoding = bytes[0] === 0xfe || (bytes[0] === 0 && bytes[1] === 60) ? 'utf-16be'
    : bytes[0] === 0xff || (bytes[0] === 60 && bytes[1] === 0) ? 'utf-16le' : 'utf-8';
  let xml = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  const aliases = [...xml.matchAll(/\bxmlns:([\w.-]+)=["']([^"']+)["']/g)]
    .filter(([, alias, uri]) => alias !== prefix && namespace.test(uri))
    .map(([, alias]) => alias);
  for (const alias of new Set(aliases)) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const name = new RegExp(`(<\\/?|\\s)${escaped}:(?=[\\w.-]+(?:[\\s/>=]))`, 'g');
    xml = xml.replace(/<[^>]+>/g, tag => tag.replace(name, '$1' + prefix + ':'));
  }
  return xml;
}

const hpXml = (entry, budget) => readOfficeXml(entry, budget, 'hp', /hancom\.co\.kr\/hwpml\/\d+\/paragraph/);
const wordXml = (entry, budget) => readOfficeXml(entry, budget, 'w', /wordprocessingml\/(?:2006\/)?main$/);

function wordParagraphText(xml) {
  return Array.from(xml.matchAll(/<w:t\b[^>]*?\/>|<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:(tab|br|cr)\b[^>]*\/>/g), ([, text, control]) =>
    control ? (control === 'tab' ? ' ' : '\n') : unescapeXmlEntities(text)
  ).join('').trim();
}

async function extractLegacyWordMarkdown(filePath) {
  if (process.platform !== 'darwin') throw new Error('이 환경에서는 .doc 대신 .docx를 가져올 수 있습니다.');
  const stat = await fs.promises.stat(filePath);
  if (stat.size > MAX_ARCHIVE_FILE_BYTES) throw new Error('Word 파일이 80MB를 초과합니다.');
  const { execFile } = require('node:child_process');
  const { promisify } = require('node:util');
  const { stdout } = await promisify(execFile)('/usr/bin/textutil',
    ['-convert', 'txt', '-stdout', '-format', 'doc', '-noload', '-encoding', 'UTF-8', path.resolve(filePath)],
    { timeout: 15000, maxBuffer: MAX_SINGLE_ENTRY_BYTES });
  return stdout.replace(/\r\n?/g, '\n').trim();
}

async function extractHwpMarkdown(filePath) {
  const stat = await fs.promises.stat(filePath);
  if (stat.size > MAX_ARCHIVE_FILE_BYTES) throw new Error('HWP 파일이 80MB를 초과합니다.');
  const cfb = require('cfb');
  const file = cfb.read(await fs.promises.readFile(filePath), { type: 'buffer' });
  const header = cfb.find(file, '/FileHeader')?.content;
  if (!header || Buffer.from(header).subarray(0, 17).toString() !== 'HWP Document File') {
    throw new Error('HWP 5.0 문서 형식을 확인할 수 없습니다.');
  }
  const flags = Buffer.from(header).readUInt32LE(36);
  if (flags & 0x16) throw new Error('암호·배포용·DRM HWP는 본문을 읽을 수 없습니다.');
  const inflate = require('zlib').inflateRawSync;
  const sections = file.FullPaths.map((name, i) => [name, file.FileIndex[i]])
    .filter(([name]) => /\/BodyText\/Section\d+$/i.test(name))
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
  const paragraphs = [];
  let total = 0;
  for (const [, entry] of sections) {
    const source = Buffer.from(entry.content);
    const data = flags & 1 ? inflate(source, { maxOutputLength: MAX_SINGLE_ENTRY_BYTES }) : source;
    total += data.length;
    if (data.length > MAX_SINGLE_ENTRY_BYTES || total > MAX_TOTAL_EXTRACTED_BYTES) throw new Error('HWP 본문이 처리 한도를 초과했습니다.');
    for (let offset = 0; offset + 4 <= data.length;) {
      const record = data.readUInt32LE(offset);
      offset += 4;
      let size = record >>> 20;
      if (size === 0xfff) {
        if (offset + 4 > data.length) throw new Error('HWP 레코드가 손상되었습니다.');
        size = data.readUInt32LE(offset);
        offset += 4;
      }
      if (offset + size > data.length) throw new Error('HWP 레코드가 손상되었습니다.');
      if ((record & 0x3ff) === 67) {
        let text = '';
        for (let i = offset; i + 1 < offset + size;) {
          const code = data.readUInt16LE(i);
          if (code >= 32) text += String.fromCharCode(code);
          else if (code === 9) text += ' ';
          else if (code === 10) text += '\n';
          i += (code >= 1 && code <= 9 || code >= 11 && code <= 12 || code >= 14 && code <= 23) ? 16 : 2;
        }
        if (text.trim()) paragraphs.push(text.trim());
      }
      offset += size;
    }
  }
  return paragraphs.join('\n\n');
}

function buildMarkdownTable(rows) {
  if (!rows || rows.length === 0) return '';
  const colCount = Math.max(...rows.map((r) => r.length));
  if (colCount === 0) return '';
  const normalized = rows.map((r) => {
    const padded = [...r];
    while (padded.length < colCount) padded.push('');
    return padded.map((cell) => String(cell || '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim());
  });
  const header = `| ${normalized[0].join(' | ')} |`;
  const sep = `| ${normalized[0].map(() => '---').join(' | ')} |`;
  const body = normalized.slice(1).map((r) => `| ${r.join(' | ')} |`);
  return [header, sep, ...body].join('\n');
}

async function extractHwpxMarkdown(filePath, vaultPath) {
  const { zip, budget } = await openZipArchiveSafely(filePath);
  const sectionNames = Object.keys(zip.files)
    .filter((name) => /^Contents\/section\d+\.xml$/i.test(name))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const extractParagraphText = (xmlChunk) => {
    const normalized = xmlChunk
      .replace(/<hp:lineBreak\s*\/>/gi, '\n')
      .replace(/<hp:tab\b[^>]*\/>/gi, ' ');
    const tMatches = normalized.match(/<hp:t\b[^>]*?\/>|<hp:t\b[^>]*>([\s\S]*?)<\/hp:t>/g) || [];
    return tMatches
      .map((t) => unescapeXmlEntities(t.replace(/<[^>]+>/g, '')))
      .join('')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  };

  const blocks = [];
  const footnotes = [];
  const endnotes = [];
  const memos = [];

  for (const secName of sectionNames) {
    let xml = await hpXml(zip.files[secName], budget);

    xml = xml.replace(/<hp:footNote\b[\s\S]*?<\/hp:footNote>/g, (fnXml) => {
      const fnParas = fnXml.match(/<hp:p\b[\s\S]*?<\/hp:p>/g) || [fnXml];
      const text = fnParas.map((p) => extractParagraphText(p)).filter(Boolean).join(' ').trim();
      if (!text) return '';
      const num = footnotes.length + 1;
      footnotes.push(`[^${num}]: ${text}`);
      return `<hp:t>[^${num}]</hp:t>`;
    });

    xml = xml.replace(/<hp:endNote\b[\s\S]*?<\/hp:endNote>/g, (enXml) => {
      const enParas = enXml.match(/<hp:p\b[\s\S]*?<\/hp:p>/g) || [enXml];
      const text = enParas.map((p) => extractParagraphText(p)).filter(Boolean).join(' ').trim();
      if (!text) return '';
      const num = endnotes.length + 1;
      endnotes.push(`${num}. ${text}`);
      return `<hp:t>[미주 ${num}]</hp:t>`;
    });

    xml = xml.replace(/<hp:memo\b[\s\S]*?<\/hp:memo>/g, (mXml) => {
      const mParas = mXml.match(/<hp:p\b[\s\S]*?<\/hp:p>/g) || [mXml];
      const text = mParas.map((p) => extractParagraphText(p)).filter(Boolean).join(' ').trim();
      if (text) memos.push(`- ${text}`);
      return '';
    });

    const tableMap = new Map();
    let tableIdx = 0;
    const xmlWithTableTokens = xml.replace(/<hp:tbl\b[\s\S]*?<\/hp:tbl>/g, (tblXml) => {
      const trMatches = tblXml.match(/<hp:tr\b[\s\S]*?<\/hp:tr>/g) || [];
      const rows = [];
      for (const trXml of trMatches) {
        const tcMatches = trXml.match(/<hp:tc\b[\s\S]*?<\/hp:tc>/g) || [];
        const rowCells = tcMatches.map((tcXml) => {
          const cellParas = tcXml.match(/<hp:p\b[\s\S]*?<\/hp:p>/g) || [tcXml];
          return cellParas
            .map((cp) => extractParagraphText(cp))
            .filter(Boolean)
            .join(' ');
        });
        if (rowCells.some(Boolean)) rows.push(rowCells);
      }
      const token = `@@FOLIO_HWPX_TABLE_${tableIdx++}@@`;
      tableMap.set(token, buildMarkdownTable(rows));
      return `<hp:p><hp:t>${token}</hp:t></hp:p>`;
    });

    const pMatches = xmlWithTableTokens.match(/<hp:p\b[\s\S]*?<\/hp:p>/g) || [];
    for (const pXml of pMatches) {
      const line = extractParagraphText(pXml);
      if (!line) continue;
      if (tableMap.has(line)) {
        const mdTbl = tableMap.get(line);
        if (mdTbl) blocks.push(mdTbl);
        continue;
      }
      blocks.push(line);
    }
  }

  if (footnotes.length > 0) {
    blocks.push('---', '## 각주 (Footnotes)', ...footnotes);
  }
  if (endnotes.length > 0) {
    blocks.push('---', '## 미주 (Endnotes)', ...endnotes);
  }
  if (memos.length > 0) {
    blocks.push('---', '## 메모 / 주석 (Comments)', ...memos);
  }

  if (vaultPath) {
    const imgEntries = Object.keys(zip.files).filter((n) =>
      /^BinData\/.+\.(png|jpg|jpeg|gif|webp)$/i.test(n)
    );
    for (const imgName of imgEntries.slice(0, 12)) {
      try {
        const imgBuf = await readZipEntrySafely(zip.files[imgName], 'nodebuffer', budget);
        const ext = path.extname(imgName).toLowerCase() || '.png';
        const outName = `hwpx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}${ext}`;
        fs.writeFileSync(path.join(vaultPath, '_assets', outName), imgBuf);
        blocks.push(`![${sanitizeAltLabel(imgName)}](_assets/${outName})`);
      } catch {
        // ignore single image extraction error
      }
    }
  }

  return blocks.join('\n\n');
}

async function extractDocxMarkdown(filePath, vaultPath) {
  const { zip, budget } = await openZipArchiveSafely(filePath);
  const docEntry = zip.files['word/document.xml'];
  if (!docEntry) return '';
  const xml = await wordXml(docEntry, budget);

  const parseDocxXmlToBlocks = (xmlStr) => {
    const tableMap = new Map();
    let tableIdx = 0;
    const withTokens = xmlStr.replace(/<w:tbl\b[\s\S]*?<\/w:tbl>/g, (tblXml) => {
      const trMatches = tblXml.match(/<w:tr\b[\s\S]*?<\/w:tr>/g) || [];
      const rows = [];
      for (const trXml of trMatches) {
        const tcMatches = trXml.match(/<w:tc\b[\s\S]*?<\/w:tc>/g) || [];
        const rowCells = tcMatches.map((tcXml) => {
          const cellParas = tcXml.match(/<w:p\b[\s\S]*?<\/w:p>/g) || [tcXml];
          return cellParas
            .map((cp) => {
              return wordParagraphText(cp);
            })
            .filter(Boolean)
            .join(' ');
        });
        if (rowCells.some(Boolean)) rows.push(rowCells);
      }
      const token = `@@FOLIO_DOCX_TABLE_${tableIdx++}@@`;
      tableMap.set(token, buildMarkdownTable(rows));
      return `<w:p><w:t>${token}</w:t></w:p>`;
    });

    const out = [];
    const pMatches = withTokens.match(/<w:p\b[\s\S]*?<\/w:p>/g) || [];
    for (const pXml of pMatches) {
      const annotatedP = pXml
        .replace(/<w:footnoteReference\b[^>]*w:id="(\d+)"[^>]*\/>/gi, '<w:t>[^$1]</w:t>')
        .replace(/<w:endnoteReference\b[^>]*w:id="(\d+)"[^>]*\/>/gi, '<w:t>[미주 $1]</w:t>');
      const text = wordParagraphText(annotatedP);
      if (!text) continue;
      if (tableMap.has(text)) {
        const mdTbl = tableMap.get(text);
        if (mdTbl) out.push(mdTbl);
        continue;
      }
      const styleMatch = pXml.match(/<w:pStyle\s+w:val="([^"]+)"/i);
      const styleVal = (styleMatch?.[1] || '').toLowerCase();
      const isList = /<w:numPr\b/.test(pXml);
      if (styleVal.includes('heading1') || styleVal === '1' || styleVal === 'title') {
        out.push(`# ${text}`);
      } else if (styleVal.includes('heading2') || styleVal === '2') {
        out.push(`## ${text}`);
      } else if (styleVal.includes('heading3') || styleVal === '3') {
        out.push(`### ${text}`);
      } else if (isList) {
        out.push(`- ${text}`);
      } else {
        out.push(text);
      }
    }
    return out;
  };

  const blocks = parseDocxXmlToBlocks(xml);

  const extractWordNotes = (noteXml, tagName, prefixFn) => {
    const items = [];
    const rx = new RegExp(`<w:${tagName}\\b([^>]*)>([\\s\\S]*?)<\\/w:${tagName}>`, 'gi');
    let m;
    while ((m = rx.exec(noteXml)) !== null) {
      const attrs = m[1] || '';
      const idMatch = attrs.match(/w:id="([^"]+)"/i);
      const id = idMatch ? idMatch[1] : '';
      if (id === '-1' || id === '0') continue;
      const authorMatch = attrs.match(/w:author="([^"]+)"/i);
      const author = authorMatch ? unescapeXmlEntities(authorMatch[1]) : '';
      const text = parseDocxXmlToBlocks(m[2]).join(' ').trim();
      if (text) items.push(prefixFn(id, author, text));
    }
    return items;
  };

  const footnotesEntry = zip.files['word/footnotes.xml'];
  if (footnotesEntry) {
    try {
      const fnXml = await wordXml(footnotesEntry, budget);
      const fnItems = extractWordNotes(fnXml, 'footnote', (id, _a, t) => `[^${id || '?'}]: ${t}`);
      if (fnItems.length > 0) {
        blocks.push('---', '## 각주 (Footnotes)', ...fnItems);
      }
    } catch {
      // ignore footnotes parse failure
    }
  }

  const endnotesEntry = zip.files['word/endnotes.xml'];
  if (endnotesEntry) {
    try {
      const enXml = await wordXml(endnotesEntry, budget);
      const enItems = extractWordNotes(enXml, 'endnote', (id, _a, t) => `${id || '-'}. ${t}`);
      if (enItems.length > 0) {
        blocks.push('---', '## 미주 (Endnotes)', ...enItems);
      }
    } catch {
      // ignore endnotes parse failure
    }
  }

  const commentsEntry = zip.files['word/comments.xml'];
  if (commentsEntry) {
    try {
      const cmXml = await wordXml(commentsEntry, budget);
      const cmItems = extractWordNotes(
        cmXml,
        'comment',
        (_id, author, t) => `- ${author ? `**${author}**: ` : ''}${t}`
      );
      if (cmItems.length > 0) {
        blocks.push('---', '## 메모 / 주석 (Comments)', ...cmItems);
      }
    } catch {
      // ignore comments parse failure
    }
  }

  if (vaultPath) {
    const imgEntries = Object.keys(zip.files).filter((n) =>
      /^word\/media\/.+\.(png|jpg|jpeg|gif|webp)$/i.test(n)
    );
    for (const imgName of imgEntries.slice(0, 12)) {
      try {
        const imgBuf = await readZipEntrySafely(zip.files[imgName], 'nodebuffer', budget);
        const ext = path.extname(imgName).toLowerCase() || '.png';
        const outName = `docx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}${ext}`;
        fs.writeFileSync(path.join(vaultPath, '_assets', outName), imgBuf);
        blocks.push(`![${sanitizeAltLabel(imgName)}](_assets/${outName})`);
      } catch {
        // ignore single image extraction error
      }
    }
  }

  return blocks.join('\n\n');
}

/**
 * Extract readable Markdown from PDF using actively maintained `unpdf`
 * (powered by official Mozilla PDF.js, replacing unmaintained `pdf-parse`).
 */
async function extractPdfMarkdown(filePath) {
  const st = fs.statSync(filePath);
  if (st.size > MAX_ARCHIVE_FILE_BYTES) {
    throw new Error(`PDF 파일 용량이 너무 큽니다 (최대 80MB 허용, 현재 ${(st.size / 1048576).toFixed(1)}MB).`);
  }
  const buf = fs.readFileSync(filePath);
  const scan = inspectPdfBufferSecurity(buf);
  if (!scan.safe) {
    throw new Error(`악성 의심 PDF 차단됨: ${scan.criticalFindings.join(', ')}`);
  }

  const { extractText, getDocumentProxy } = await import('unpdf');
  const pdf = await getDocumentProxy(new Uint8Array(buf), {
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
  });

  let raw = '';
  let truncatedPagesNote = '';
  try {
    const totalPages = Number(pdf.numPages) || 0;
    if (totalPages <= MAX_PDF_PAGES) {
      const { text } = await extractText(pdf, { mergePages: true });
      raw = String(text || '').replace(/\r\n/g, '\n');
    } else {
      const pageTexts = [];
      for (let i = 1; i <= MAX_PDF_PAGES; i++) {
        const page = await pdf.getPage(i);
        const tc = await page.getTextContent();
        const pageStr = (tc.items || [])
          .map((item) => (typeof item.str === 'string' ? item.str : ''))
          .join(' ');
        if (pageStr.trim()) pageTexts.push(pageStr);
        if (typeof page.cleanup === 'function') page.cleanup();
      }
      raw = pageTexts.join('\n\n');
      truncatedPagesNote = `\n\n*(보안 및 메모리 보호를 위해 전체 ${totalPages}페이지 중 앞 ${MAX_PDF_PAGES}페이지만 추출했습니다.)*`;
    }
  } finally {
    if (pdf && typeof pdf.destroy === 'function') {
      await pdf.destroy().catch(() => {});
    }
  }
  const lines = raw.split('\n');
  const blocks = [];
  let currentPara = '';

  const flushPara = () => {
    const clean = currentPara.replace(/\s{2,}/g, ' ').trim();
    if (clean) blocks.push(clean);
    currentPara = '';
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (/^-?\s*\d{1,4}\s*-?$/.test(line)) {
      flushPara();
      continue;
    }
    if (!line) {
      flushPara();
      continue;
    }
    if (/^[•▪▸◦‣]\s*/.test(line)) {
      flushPara();
      blocks.push(`- ${line.replace(/^[•▪▸◦‣]\s*/, '').trim()}`);
      continue;
    }
    if (
      /^(제\s*\d+\s*[장절편]|[IVX]+\.\s+|\d+\.\s+[가-힣A-Za-z]|Abstract|Introduction|Conclusion|References|서론|본론|결론|참고문헌)/i.test(
        line
      ) &&
      line.length < 70
    ) {
      flushPara();
      blocks.push(`## ${line}`);
      continue;
    }
    if (!currentPara) {
      currentPara = line;
    } else if (/[.!?다요음됨함:]$/.test(currentPara) && line.length > 25) {
      flushPara();
      currentPara = line;
    } else if (currentPara.endsWith('-')) {
      currentPara = currentPara.slice(0, -1) + line;
    } else {
      currentPara = `${currentPara} ${line}`;
    }
  }
  flushPara();
  return `${blocks.join('\n\n')}${truncatedPagesNote}`;
}

module.exports = {
  unescapeXmlEntities,
  buildMarkdownTable,
  extractLegacyWordMarkdown,
  extractHwpMarkdown,
  extractHwpxMarkdown,
  extractDocxMarkdown,
  extractPdfMarkdown,
};
