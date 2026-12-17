const fs = require('fs');
const zlib = require('zlib');

const MAX_PDF_SCAN_FILE_BYTES = 80 * 1024 * 1024; // 80 MB
const MAX_ZLIB_STREAM_OUT_BYTES = 4 * 1024 * 1024; // 4 MB per ObjStm stream
const MAX_ZLIB_TOTAL_OUT_BYTES = 16 * 1024 * 1024; // 16 MB total across ObjStm streams

/**
 * Check whether buffer starts with `%PDF-` within the first 1024 bytes (PDF 1.7/2.0 spec).
 */
function hasValidPdfMagicHeader(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 8) return false;
  const head = buf.subarray(0, Math.min(1024, buf.length)).toString('latin1');
  return head.includes('%PDF-');
}

/**
 * Quick 1KB magic-header check from disk without reading the whole PDF into memory.
 */
function hasValidPdfMagicHeaderFile(filePath) {
  let fd = null;
  try {
    fd = fs.openSync(filePath, 'r');
    const headBuf = Buffer.alloc(1024);
    const bytesRead = fs.readSync(fd, headBuf, 0, 1024, 0);
    return hasValidPdfMagicHeader(headBuf.subarray(0, bytesRead));
  } catch {
    return false;
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }
  }
}

/**
 * Decode PDF Name hex escapes such as `/J#61vaScript` -> `/JavaScript`
 * so attackers cannot evade static dictionary detection via `#xx` encoding.
 */
function decodePdfNameHexEscapes(latin1Text) {
  return latin1Text.replace(/\/([A-Za-z0-9#._+-]{2,80})/g, (full, body) => {
    if (!body.includes('#')) return full;
    const decoded = body.replace(/#([0-9a-fA-F]{2})/g, (_m, hex) =>
      String.fromCharCode(parseInt(hex, 16))
    );
    return `/${decoded}`;
  });
}

/**
 * Extract decompressed text from FlateDecode Object Streams (`/ObjStm` or dictionary streams)
 * with strict memory bounds so zlib bombs inside PDF streams can never OOM.
 */
function extractBoundedFlateDictionaries(buf) {
  const raw = buf.toString('latin1');
  const chunks = [];
  let totalOut = 0;

  // Inspect compressed streams when `/ObjStm` or `/Filter /FlateDecode` is present
  const streamRegex = /<<([\s\S]{1,1200}?)>>\s*stream\r?\n/g;
  let match;
  let scannedCount = 0;

  while ((match = streamRegex.exec(raw)) !== null && scannedCount < 120) {
    const dictRaw = decodePdfNameHexEscapes(match[1]);
    if (!/\/FlateDecode\b/.test(dictRaw)) continue;
    // Skip pure image streams (`/Subtype /Image`) to keep scanning instantaneous on heavy PDFs
    if (/\/Subtype\s*\/Image\b/.test(dictRaw)) continue;

    const streamStart = match.index + match[0].length;
    const endIdx = raw.indexOf('endstream', streamStart);
    if (endIdx === -1) break;

    let streamEnd = endIdx;
    if (raw[streamEnd - 1] === '\n') streamEnd -= 1;
    if (raw[streamEnd - 1] === '\r') streamEnd -= 1;
    if (streamEnd <= streamStart || streamEnd - streamStart > 4 * 1024 * 1024) continue;

    scannedCount += 1;
    const compressedSlice = buf.subarray(streamStart, streamEnd);
    try {
      const inflated = zlib.unzipSync(compressedSlice, {
        maxOutputLength: MAX_ZLIB_STREAM_OUT_BYTES,
      });
      // Only keep streams that actually contain PDF dictionary/name tokens (`/`)
      const text = inflated.toString('latin1');
      if (text.includes('/')) {
        chunks.push(text);
        totalOut += inflated.length;
        if (totalOut >= MAX_ZLIB_TOTAL_OUT_BYTES) break;
      }
    } catch {
      // Ignore corrupt or non-zlib stream
    }
  }

  return chunks.join('\n');
}

const CRITICAL_PDF_RULES = [
  {
    id: 'javascript',
    pattern: /\/(?:JavaScript|JS)(?=[\s/<(\[\]>])/g,
    label: '내장 JavaScript 실행 코드 (/JavaScript)',
  },
  {
    id: 'launch',
    pattern: /\/Launch(?=[\s/<(\[\]>])/g,
    label: '외부 프로그램·명령어 실행 액션 (/Launch)',
  },
  {
    id: 'richmedia',
    pattern: /\/RichMedia(?=[\s/<(\[\]>])/g,
    label: '임베디드 플래시/3D 리치미디어 (/RichMedia)',
  },
  {
    id: 'xfa',
    pattern: /\/XFA(?=[\s/<(\[\]>])/g,
    label: '동적 XFA 스크립트 폼 (/XFA)',
  },
  {
    id: 'submitform',
    pattern: /\/(?:SubmitForm|ImportData)(?=[\s/<(\[\]>])/g,
    label: '외부 서버 자동 데이터 전송 (/SubmitForm)',
  },
  {
    id: 'gotor',
    pattern: /\/(?:GoToE|GoToR)(?=[\s/<(\[\]>])/g,
    label: '외부 원격 문서/파일 실행 참조 (/GoToR·/GoToE)',
  },
];

const DANGEROUS_URI_REGEX =
  /\/URI\s*\(\s*(javascript:|file:\/\/|smb:\/\/|ms-msdt:|search-ms:|cmd:|powershell:|vbscript:)/i;

/**
 * Statically inspect a PDF buffer for malicious active content, obfuscated dictionary tags,
 * compressed `/ObjStm` payloads, and dangerous URI protocols.
 */
function inspectPdfBufferSecurity(buf) {
  if (!Buffer.isBuffer(buf)) {
    return {
      safe: false,
      validHeader: false,
      criticalFindings: ['유효한 PDF 데이터가 아닙니다.'],
      warningFindings: [],
    };
  }

  if (buf.length > MAX_PDF_SCAN_FILE_BYTES) {
    return {
      safe: false,
      validHeader: false,
      criticalFindings: [`PDF 용량이 보안 검사 한도(80MB)를 초과했습니다.`],
      warningFindings: [],
    };
  }

  if (!hasValidPdfMagicHeader(buf)) {
    return {
      safe: false,
      validHeader: false,
      criticalFindings: ['유효한 PDF 파일 시그니처(%PDF-)가 없습니다 (확장자 위장 파일 차단).'],
      warningFindings: [],
    };
  }

  // Strip binary stream payloads from top-level scan so random JPEG bytes never trigger false positives,
  // while separately inflating non-image FlateDecode /ObjStm streams!
  const rawLatin1 = buf.toString('latin1');
  const nonStreamSkeleton = rawLatin1.replace(/stream\r?\n[\s\S]*?endstream/g, 'stream\nendstream');
  const inflatedDicts = extractBoundedFlateDictionaries(buf);
  const normalizedCorpus = decodePdfNameHexEscapes(`${nonStreamSkeleton}\n${inflatedDicts}`);

  const criticalFindings = [];
  const warningFindings = [];

  for (const rule of CRITICAL_PDF_RULES) {
    rule.pattern.lastIndex = 0;
    if (rule.pattern.test(normalizedCorpus)) {
      criticalFindings.push(rule.label);
    }
  }

  const uriMatch = normalizedCorpus.match(DANGEROUS_URI_REGEX);
  if (uriMatch) {
    criticalFindings.push(`위험 외부 프로토콜 링크 (${uriMatch[1]})`);
  }

  if (/\/(?:EmbeddedFiles|EF)(?=[\s/<(\[\]>])/.test(normalizedCorpus)) {
    warningFindings.push('PDF 내부에 숨겨진 첨부파일 포함 (/EmbeddedFiles)');
  }

  if (/\/AA(?=[\s/<(\[\]>])/.test(normalizedCorpus)) {
    warningFindings.push('자동 트리거 보조 액션 포함 (/AA)');
  }

  return {
    safe: criticalFindings.length === 0,
    validHeader: true,
    criticalFindings,
    warningFindings,
  };
}

function inspectPdfFileSecurity(filePath) {
  const st = fs.statSync(filePath);
  if (st.size > MAX_PDF_SCAN_FILE_BYTES) {
    return {
      safe: false,
      validHeader: false,
      criticalFindings: [`PDF 용량이 보안 검사 한도(80MB)를 초과했습니다.`],
      warningFindings: [],
    };
  }
  const buf = fs.readFileSync(filePath);
  return inspectPdfBufferSecurity(buf);
}

module.exports = {
  MAX_PDF_SCAN_FILE_BYTES,
  hasValidPdfMagicHeader,
  hasValidPdfMagicHeaderFile,
  decodePdfNameHexEscapes,
  inspectPdfBufferSecurity,
  inspectPdfFileSecurity,
};
