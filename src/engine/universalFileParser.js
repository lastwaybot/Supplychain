const SUPPORTED_EXTENSIONS = ["csv", "xlsx", "xls", "pdf", "docx", "json"];

function getExtension(fileName = "") {
  const parts = fileName.toLowerCase().split(".");
  return parts.length > 1 ? parts.pop() : "";
}

function splitDelimitedLine(line, delimiter) {
  if (delimiter === "spaces") {
    return line
      .trim()
      .split(/\s{2,}/)
      .map((cell) => cell.trim())
      .filter((c) => c.length > 0);
  }
  return line.split(delimiter).map((cell) => cell.trim().replace(/^["']|["']$/g, ""));
}

function isInlineKeyValueLine(line) {
  const parts = line
    .split(/[;|,]/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 2) return false;
  const kvCount = parts.filter((p) =>
    /^[A-Za-z][A-Za-z0-9 _()-]{0,32}\s*[:=]\s*.+$/.test(p),
  ).length;
  return kvCount >= 2 && kvCount >= Math.ceil(parts.length * 0.7);
}

function isSameHeaderRow(cells, headers) {
  if (cells.length !== headers.length) return false;
  const normCells = cells.map((c) => c.trim().toLowerCase());
  const normHeaders = headers.map((h) => h.trim().toLowerCase());
  return normCells.every((c, idx) => c === normHeaders[idx]);
}

function detectDelimiter(lines) {
  const sample = lines.slice(0, 12);
  const inlineKvLines = sample.filter(isInlineKeyValueLine).length;
  if (inlineKvLines >= Math.max(1, Math.floor(sample.length * 0.4))) {
    return null;
  }

  const candidates = [",", "\t", "|", ";"];
  let best = null;
  let bestScore = 0;

  for (const delim of candidates) {
    const counts = sample.map((line) => splitDelimitedLine(line, delim).length);
    const multiCol = counts.filter((c) => c >= 2);
    if (multiCol.length >= Math.max(2, Math.floor(sample.length * 0.4))) {
      const avg = multiCol.reduce((a, b) => a + b, 0) / multiCol.length;
      const score = multiCol.length * avg;
      if (score > bestScore) {
        bestScore = score;
        best = delim;
      }
    }
  }

  if (best) return best;

  const spaceCounts = sample.map((line) => splitDelimitedLine(line, "spaces").length);
  if (spaceCounts.filter((c) => c >= 2).length >= 2) {
    return "spaces";
  }
  return null;
}

function parseKeyValueLines(lines) {
  const rows = [];
  let current = {};

  for (const line of lines) {
    const pairs = line
      .split(/[;|,]/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (pairs.length >= 2 && pairs.every((p) => p.includes(":") || p.includes("="))) {
      const row = {};
      for (const pair of pairs) {
        const idx = pair.includes(":") ? pair.indexOf(":") : pair.indexOf("=");
        const key = pair.slice(0, idx).trim();
        const val = pair.slice(idx + 1).trim();
        if (key) row[key] = val;
      }
      if (Object.keys(row).length >= 2) rows.push(row);
      continue;
    }

    const kvMatch = line.match(/^([A-Za-z][A-Za-z0-9 _()-]{1,40})\s*[:=]\s*(.+)$/);
    if (kvMatch) {
      const key = kvMatch[1].trim();
      const val = kvMatch[2].trim();
      if (current[key] !== undefined && Object.keys(current).length >= 2) {
        rows.push(current);
        current = {};
      }
      current[key] = val;
    } else if (Object.keys(current).length >= 2) {
      rows.push(current);
      current = {};
    }
  }

  if (Object.keys(current).length >= 2) {
    rows.push(current);
  }
  return rows;
}

export function parseStructuredText(text) {
  const lines = String(text || "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { rawRows: [], rawLineCount: 0 };
  }

  const delimiter = detectDelimiter(lines);
  if (delimiter) {
    const parsedLines = lines
      .map((line) => splitDelimitedLine(line, delimiter))
      .filter((cells) => cells.length >= 2);

    if (parsedLines.length >= 2) {
      const headerIdx = parsedLines.findIndex(
        (cells) => cells.filter((c) => /[A-Za-z]/.test(c)).length >= Math.ceil(cells.length / 2),
      );
      const startIdx = headerIdx >= 0 ? headerIdx : 0;
      const headers = parsedLines[startIdx].map((h, i) => h || `Column_${i + 1}`);
      const rawRows = [];

      for (let i = startIdx + 1; i < parsedLines.length; i++) {
        const cells = parsedLines[i];
        if (cells.length < 2) continue;
        if (isSameHeaderRow(cells, headers)) continue;
        const row = {};
        headers.forEach((header, colIdx) => {
          row[header] = cells[colIdx] ?? "";
        });
        rawRows.push(row);
      }
      if (rawRows.length > 0) {
        return { rawRows, rawLineCount: lines.length };
      }
    }
  }

  const kvRows = parseKeyValueLines(lines);
  return { rawRows: kvRows, rawLineCount: lines.length };
}

async function parseCsvFile(file) {
  if (typeof Worker === "undefined") {
    const { parseCsv } = await import("./parseCsv.js");
    return parseCsv(file);
  }
  const worker = new Worker(new URL("./csvParser.worker.js", import.meta.url), { type: "module" });
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => {
      if (data.error) reject(new Error(data.error));
      else resolve(data.result);
    };
    worker.onerror = () =>
      reject(new Error("The CSV parser could not start. Reload and try again."));
    worker.onmessageerror = () => reject(new Error("The CSV parser could not read the file."));
    worker.postMessage(file);
  }).finally(() => worker.terminate());
}

async function parseExcelFile(file, ext) {
  const XLSX = await import("xlsx");
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error("The Excel workbook contains no readable worksheets.");
  }
  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: "" });
  return {
    rawRows,
    detectedFormat: ext === "xls" ? "Excel (.xls)" : "Excel (.xlsx)",
    rawLineCount: rawRows.length + 1,
  };
}

async function parsePdfFile(file) {
  const pdfjsLib = await import("pdfjs-dist");
  if (typeof window !== "undefined" && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
    const workerMod = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
  }

  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;
  const positionedLines = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const rowsByY = new Map();

    for (const item of content.items) {
      const str = typeof item.str === "string" ? item.str.trim() : "";
      if (!str) continue;
      const y = Math.round((item.transform?.[5] ?? 0) / 3) * 3;
      const x = item.transform?.[4] ?? 0;
      if (!rowsByY.has(y)) rowsByY.set(y, []);
      rowsByY.get(y).push({ x, str });
    }

    const sortedYs = Array.from(rowsByY.keys()).sort((a, b) => b - a);
    for (const y of sortedYs) {
      const lineItems = rowsByY.get(y).sort((a, b) => a.x - b.x);
      positionedLines.push(lineItems);
    }
  }

  if (positionedLines.length === 0) {
    throw new Error(
      "No selectable text was found in this PDF. Scanned or image-only PDFs are not supported—please upload a text-based PDF, CSV, Excel, DOCX, or JSON file.",
    );
  }

  // Try positional column alignment first so missing cells in aligned PDF tables are preserved
  const headerLineIdx = positionedLines.findIndex(
    (items) =>
      items.length >= 2 &&
      items.filter((it) => /[A-Za-z]/.test(it.str)).length >= Math.ceil(items.length / 2) &&
      !isInlineKeyValueLine(items.map((it) => it.str).join(" ")),
  );

  if (headerLineIdx >= 0) {
    const headerItems = positionedLines[headerLineIdx];
    const headers = headerItems.map((it, idx) => it.str || `Column_${idx + 1}`);
    const colXs = headerItems.map((it) => it.x);
    const alignedRows = [];

    for (let i = headerLineIdx + 1; i < positionedLines.length; i++) {
      const items = positionedLines[i];
      const rowCells = Array(headers.length).fill("");
      for (const item of items) {
        let bestCol = 0;
        let bestDist = Infinity;
        for (let c = 0; c < colXs.length; c++) {
          const dist = Math.abs(item.x - colXs[c]);
          if (dist < bestDist) {
            bestDist = dist;
            bestCol = c;
          }
        }
        rowCells[bestCol] = rowCells[bestCol] ? `${rowCells[bestCol]} ${item.str}` : item.str;
      }
      const nonEmpty = rowCells.filter((c) => c.trim().length > 0).length;
      if (nonEmpty < 2) continue;
      if (isSameHeaderRow(rowCells, headers)) continue;
      const row = {};
      headers.forEach((h, idx) => {
        row[h] = rowCells[idx];
      });
      alignedRows.push(row);
    }

    if (alignedRows.length > 0) {
      return { rawRows: alignedRows, detectedFormat: "PDF", rawLineCount: positionedLines.length };
    }
  }

  const allLines = positionedLines.map((items) => items.map((i) => i.str).join("  "));
  const { rawRows, rawLineCount } = parseStructuredText(allLines.join("\n"));
  if (rawRows.length === 0) {
    throw new Error(
      "Text was extracted from the PDF, but no recognizable tabular or order records were found. Ensure columns are separated by commas, tabs, pipes, or aligned spacing.",
    );
  }

  return { rawRows, detectedFormat: "PDF", rawLineCount };
}

function extractRowsFromHtmlTables(html) {
  if (!html || typeof DOMParser === "undefined") return [];
  const doc = new DOMParser().parseFromString(html, "text/html");
  const tables = Array.from(doc.querySelectorAll("table"));
  const rows = [];

  for (const table of tables) {
    const trs = Array.from(table.querySelectorAll("tr"));
    if (trs.length < 2) continue;
    const headerCells = Array.from(trs[0].querySelectorAll("th, td")).map(
      (cell, idx) => cell.textContent?.trim() || `Column_${idx + 1}`,
    );
    if (headerCells.length < 2) continue;

    for (let i = 1; i < trs.length; i++) {
      const cells = Array.from(trs[i].querySelectorAll("td, th")).map(
        (cell) => cell.textContent?.trim() || "",
      );
      if (cells.filter(Boolean).length < 2) continue;
      if (isSameHeaderRow(cells, headerCells)) continue;
      const row = {};
      headerCells.forEach((h, idx) => {
        row[h] = cells[idx] ?? "";
      });
      rows.push(row);
    }
  }
  return rows;
}

async function parseDocxFile(file) {
  const mammoth = await import("mammoth");
  const buffer = await file.arrayBuffer();

  if (typeof mammoth.convertToHtml === "function") {
    const htmlResult = await mammoth.convertToHtml({ arrayBuffer: buffer });
    const tableRows = extractRowsFromHtmlTables(htmlResult?.value || "");
    if (tableRows.length > 0) {
      return { rawRows: tableRows, detectedFormat: "DOCX", rawLineCount: tableRows.length + 1 };
    }
  }

  const result = await mammoth.extractRawText({ arrayBuffer: buffer });
  const text = result?.value || "";
  if (!text.trim()) {
    throw new Error("The Word document appears to be empty or contains no extractable text.");
  }
  const { rawRows, rawLineCount } = parseStructuredText(text);
  if (rawRows.length === 0) {
    throw new Error(
      "No recognizable tabular or key-value supply chain records were found in this DOCX file.",
    );
  }
  return { rawRows, detectedFormat: "DOCX", rawLineCount };
}

async function parseJsonFile(file) {
  const text = await file.text();
  if (!text.trim()) {
    throw new Error("The JSON file is empty.");
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Invalid JSON syntax. Please check the file formatting and try again.");
  }

  let rawRows = [];
  if (Array.isArray(parsed)) {
    rawRows = parsed;
  } else if (parsed && typeof parsed === "object") {
    const arrayKey = Object.keys(parsed).find((k) => Array.isArray(parsed[k]));
    if (arrayKey) {
      rawRows = parsed[arrayKey];
    } else {
      rawRows = [parsed];
    }
  }

  rawRows = rawRows.filter((r) => r && typeof r === "object" && !Array.isArray(r));
  if (rawRows.length === 0) {
    throw new Error("JSON file did not contain an array of supply chain record objects.");
  }

  return { rawRows, detectedFormat: "JSON", rawLineCount: rawRows.length };
}

export async function parseUniversalFile(file) {
  if (!file) {
    throw new Error("No file selected.");
  }
  const ext = getExtension(file.name);
  if (!SUPPORTED_EXTENSIONS.includes(ext)) {
    throw new Error(
      `Unsupported file format ".${ext || "unknown"}". Please upload a .csv, .xlsx, .xls, .pdf, .docx, or .json file.`,
    );
  }

  let parsed;
  if (ext === "csv") parsed = await parseCsvFile(file);
  else if (ext === "xlsx" || ext === "xls") parsed = await parseExcelFile(file, ext);
  else if (ext === "pdf") parsed = await parsePdfFile(file);
  else if (ext === "docx") parsed = await parseDocxFile(file);
  else parsed = await parseJsonFile(file);

  if (!parsed.rawRows || parsed.rawRows.length === 0) {
    throw new Error(`No data rows could be extracted from ${file.name}.`);
  }

  return parsed;
}
