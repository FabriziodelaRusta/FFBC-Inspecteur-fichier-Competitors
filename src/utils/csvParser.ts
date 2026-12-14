export type DelimiterOption = 'auto' | ',' | ';' | '\t' | '|';

export interface UniqueValueEntry {
  value: string;
  count: number;
  percentage: number;
  isEmpty: boolean;
  isWhitespaceOnly: boolean;
}

export interface ColumnSummary {
  index: number;
  name: string;
  hasEmptyHeader: boolean;
  totalRows: number;
  emptyCount: number;
  whitespaceOnlyCount: number;
  nonEmptyCount: number;
  uniqueCount: number;
  uniqueValues: UniqueValueEntry[];
}

export interface ParsedCsvResult {
  fileName: string;
  fileSize: number;
  encoding: string;
  detectedDelimiter: ',' | ';' | '\t' | '|';
  usedDelimiter: ',' | ';' | '\t' | '|';
  totalFileLines: number;
  dataRowCount: number;
  columnCount: number;
  columns: ColumnSummary[];
  headers: string[];
  rows: string[][];
}

const CANDIDATE_DELIMITERS: Array<',' | ';' | '\t' | '|'> = [';', ',', '\t', '|'];

export function formatDelimiterLabel(delimiter: ',' | ';' | '\t' | '|'): string {
  switch (delimiter) {
    case ';':
      return 'Point-virgule (;)';
    case ',':
      return 'Virgule (,)';
    case '\t':
      return 'Tabulation (Tab)';
    case '|':
      return 'Barre verticale (|)';
  }
}

export async function decodeFileBuffer(file: File): Promise<{ text: string; encoding: string }> {
  const buffer = await file.arrayBuffer();
  try {
    const utf8 = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    return { text: stripBom(utf8), encoding: 'UTF-8' };
  } catch {
    const win1252 = new TextDecoder('windows-1252').decode(buffer);
    return { text: stripBom(win1252), encoding: 'Windows-1252 / ISO-8859-1' };
  }
}

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/**
 * Counts fields on the first N physical/logical lines for each candidate delimiter
 * and selects the one with the strongest consistent column structure (> 1 column).
 */
export function detectDelimiter(text: string): ',' | ';' | '\t' | '|' {
  const sampleText = text.slice(0, 64 * 1024);
  let bestDelimiter: ',' | ';' | '\t' | '|' = ';';
  let bestScore = -1;

  for (const delim of CANDIDATE_DELIMITERS) {
    const rows = parseRawCsv(sampleText, delim, 30);
    if (rows.length === 0) continue;

    const counts = rows.map((r) => r.length);
    const headerLen = counts[0] ?? 1;
    if (headerLen <= 1) continue;

    const freq = new Map<number, number>();
    for (const c of counts) {
      freq.set(c, (freq.get(c) ?? 0) + 1);
    }

    let modalCount = headerLen;
    let modalFreq = 0;
    for (const [colLen, f] of freq.entries()) {
      if (colLen > 1 && f > modalFreq) {
        modalFreq = f;
        modalCount = colLen;
      }
    }

    const consistency = modalFreq / counts.length;
    const score = consistency * 1000 + modalCount;

    if (score > bestScore) {
      bestScore = score;
      bestDelimiter = delim;
    }
  }

  if (bestScore < 0) {
    // Fallback heuristic on first line occurrence count
    const firstLine = sampleText.split(/\r?\n/)[0] ?? '';
    let maxHits = 0;
    let fallback: ',' | ';' | '\t' | '|' = ',';
    for (const delim of CANDIDATE_DELIMITERS) {
      const hits = firstLine.split(delim).length - 1;
      if (hits > maxHits) {
        maxHits = hits;
        fallback = delim;
      }
    }
    return fallback;
  }

  return bestDelimiter;
}

/**
 * RFC-4180 compliant CSV parser handling quoted newlines, escaped quotes (""),
 * and CRLF/LF/CR line endings.
 */
export function parseRawCsv(
  input: string,
  delimiter: ',' | ';' | '\t' | '|',
  maxRows?: number
): string[][] {
  const text = stripBom(input);
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  const len = text.length;
  for (let i = 0; i < len; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < len && text[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"' && currentField.length === 0) {
      inQuotes = true;
      continue;
    }

    if (ch === delimiter) {
      currentRow.push(currentField);
      currentField = '';
      continue;
    }

    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && i + 1 < len && text[i + 1] === '\n') {
        i++;
      }
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';

      if (maxRows !== undefined && rows.length >= maxRows) {
        return rows;
      }
      continue;
    }

    currentField += ch;
  }

  // Push last field/row if file didn't end right after a newline
  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  return rows;
}

export function analyzeCsvText(options: {
  text: string;
  fileName: string;
  fileSize: number;
  encoding?: string;
  delimiterOption?: DelimiterOption;
  trimValues?: boolean;
}): ParsedCsvResult {
  const {
    text,
    fileName,
    fileSize,
    encoding = 'UTF-8',
    delimiterOption = 'auto',
    trimValues = false,
  } = options;

  const cleanText = stripBom(text);
  const detectedDelimiter = detectDelimiter(cleanText);
  const usedDelimiter = delimiterOption === 'auto' ? detectedDelimiter : delimiterOption;

  const rawRows = parseRawCsv(cleanText, usedDelimiter);

  if (rawRows.length === 0) {
    return {
      fileName,
      fileSize,
      encoding,
      detectedDelimiter,
      usedDelimiter,
      totalFileLines: 0,
      dataRowCount: 0,
      columnCount: 0,
      columns: [],
      headers: [],
      rows: [],
    };
  }

  const headerRow = rawRows[0];
  const rawDataRows = rawRows.slice(1);

  // Filter out completely blank lines (single empty cell when CSV has >1 column, or trailing blank line)
  const dataRows = rawDataRows.filter((row) => {
    if (headerRow.length > 1 && row.length === 1 && row[0] === '') {
      return false;
    }
    return true;
  });

  // Determine max columns across header and data rows
  let columnCount = headerRow.length;
  for (const row of dataRows) {
    if (row.length > columnCount) {
      columnCount = row.length;
    }
  }

  const headers: string[] = [];
  for (let c = 0; c < columnCount; c++) {
    const rawHeader = headerRow[c] ?? '';
    headers.push(rawHeader.trim());
  }

  const dataRowCount = dataRows.length;
  const totalFileLines = dataRowCount + 1;

  const columns: ColumnSummary[] = [];

  for (let c = 0; c < columnCount; c++) {
    const rawHeaderName = headerRow[c] ?? '';
    const trimmedHeader = rawHeaderName.trim();
    const hasEmptyHeader = trimmedHeader === '';
    const displayName = hasEmptyHeader ? `Colonne ${c + 1} (sans nom)` : rawHeaderName;

    const counts = new Map<string, number>();

    for (let r = 0; r < dataRowCount; r++) {
      const cellRaw = dataRows[r][c] ?? '';
      const val = trimValues ? cellRaw.trim() : cellRaw;
      counts.set(val, (counts.get(val) ?? 0) + 1);
    }

    const emptyCount = counts.get('') ?? 0;
    let whitespaceOnlyCount = 0;

    const uniqueValues: UniqueValueEntry[] = [];
    for (const [value, count] of counts.entries()) {
      const isEmpty = value === '';
      const isWhitespaceOnly = !isEmpty && value.trim() === '';
      if (isWhitespaceOnly) {
        whitespaceOnlyCount += count;
      }
      uniqueValues.push({
        value,
        count,
        percentage: dataRowCount > 0 ? (count / dataRowCount) * 100 : 0,
        isEmpty,
        isWhitespaceOnly,
      });
    }

    // Sort by occurrence count descending, then empty last/first?
    // Sorting strictly by occurrence count descending (then alphabetical) keeps top frequencies immediately visible.
    uniqueValues.sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      if (a.isEmpty !== b.isEmpty) return a.isEmpty ? 1 : -1;
      return a.value.localeCompare(b.value, 'fr', { sensitivity: 'base' });
    });

    columns.push({
      index: c,
      name: displayName,
      hasEmptyHeader,
      totalRows: dataRowCount,
      emptyCount,
      whitespaceOnlyCount,
      nonEmptyCount: dataRowCount - emptyCount,
      uniqueCount: uniqueValues.length,
      uniqueValues,
    });
  }

  return {
    fileName,
    fileSize,
    encoding,
    detectedDelimiter,
    usedDelimiter,
    totalFileLines,
    dataRowCount,
    columnCount,
    columns,
    headers,
    rows: dataRows,
  };
}

export function buildColumnSummaryForRows(
  rows: string[][],
  baseColumn: ColumnSummary,
  trimValues: boolean
): ColumnSummary {
  const counts = new Map<string, number>();
  const totalRows = rows.length;

  for (let r = 0; r < totalRows; r++) {
    const cellRaw = rows[r][baseColumn.index] ?? '';
    const val = trimValues ? cellRaw.trim() : cellRaw;
    counts.set(val, (counts.get(val) ?? 0) + 1);
  }

  const emptyCount = counts.get('') ?? 0;
  let whitespaceOnlyCount = 0;

  const uniqueValues: UniqueValueEntry[] = [];
  for (const [value, count] of counts.entries()) {
    const isEmpty = value === '';
    const isWhitespaceOnly = !isEmpty && value.trim() === '';
    if (isWhitespaceOnly) {
      whitespaceOnlyCount += count;
    }
    uniqueValues.push({
      value,
      count,
      percentage: totalRows > 0 ? (count / totalRows) * 100 : 0,
      isEmpty,
      isWhitespaceOnly,
    });
  }

  uniqueValues.sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    if (a.isEmpty !== b.isEmpty) return a.isEmpty ? 1 : -1;
    return a.value.localeCompare(b.value, 'fr', { sensitivity: 'base' });
  });

  return {
    ...baseColumn,
    totalRows,
    emptyCount,
    whitespaceOnlyCount,
    nonEmptyCount: totalRows - emptyCount,
    uniqueCount: uniqueValues.length,
    uniqueValues,
  };
}

export const SAMPLE_COMPETITORS_CSV = `competitor_id;competitor_name;country;segment;pricing_model;status;website;contact_email;notes
CMP-001;Apex Sports Europe;France;Equipement;Abonnement;Actif;https://apex-sports.fr;contact@apex-sports.fr;Leader historique
CMP-002;Nordic Gear;Suisse;Equipement;Licence;Actif;https://nordicgear.ch;;Pas d'email public
CMP-003;Veloce Pro;France;Services;Abonnement;Actif;https://veloce-pro.fr;info@veloce-pro.fr;
CMP-004;Krono Distribution;Belgique;Distribution;Commission;En observation;;support@krono.be;Site en refonte
CMP-005;Atlas Fitness;France;Equipement;Abonnement;Actif;https://atlas-fit.fr;hello@atlas-fit.fr;
CMP-006;Delta Club;Espagne;Services;;Inactif;https://deltaclub.es;;Modèle tarifaire non renseigné
CMP-007;Horizon Athletix;Belgique;Distribution;Commission;Actif;https://horizon-ath.be;team@horizon-ath.be;
CMP-008;Pulse Studio;France;Services;Abonnement;Actif;https://pulsestudio.fr;;
CMP-009;Terra Sport;Allemagne;Equipement;Licence;Inactif;;;Fermé en 2025
CMP-010;Veloce Pro;France;Services;Abonnement;Actif;https://veloce-pro.fr;info@veloce-pro.fr;Doublon volontaire pour test
CMP-011;Summit Lab;Suisse;;Freemium;Actif;https://summitlab.ch;bonjour@summitlab.ch;Segment manquant
CMP-012;Nova Performance;France;Equipement;Abonnement;Actif;https://novaperf.fr;contact@novaperf.fr;
CMP-013;Rive Gauche Gym;France;Services;Abonnement;En observation;;accueil@rgg.fr;
CMP-014;EuroTrack;Belgique;Distribution;Commission;Actif;https://eurotrack.be;;
CMP-015;Optima Santé;Luxembourg;Services;;Actif;https://optima.lu;info@optima.lu;
CMP-016;Kinetix Flow;France;Equipement;Freemium;Inactif;https://kinetix.fr;;
CMP-017;Boreal Club;Suisse;Services;Abonnement;Actif;;;
CMP-018;Zenith Arena;France;;Licence;Actif;https://zenith-arena.fr;contact@zenith-arena.fr;Segment manquant
`;
