/**
 * Zero-dependency CSV price parser supporting standard historical OHLCV exports
 * (Yahoo Finance, Nasdaq, Alpha Vantage, Investing.com) and single-column numeric files.
 */

export interface ParsedCSVResult {
  prices: Float64Array;
  labels: string[];
  columnName: string;
  skippedRows: number;
}

function splitCSVLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function parseNumericPrice(raw: string | undefined): number {
  if (!raw) return NaN;
  const cleaned = raw.replace(/[$,\s]/g, "");
  if (cleaned === "") return NaN;
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? num : NaN;
}

const PREFERRED_PRICE_HEADERS = [
  "close",
  "adj close",
  "adj_close",
  "adjclose",
  "close/last",
  "price",
  "last",
  "value",
  "open",
];

const PREFERRED_DATE_HEADERS = ["date", "timestamp", "time", "datetime"];

export function parsePriceCSV(csvText: string): ParsedCSVResult {
  const rawLines = csvText
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (rawLines.length < 2) {
    throw new Error("CSV must contain at least 2 price rows.");
  }

  const firstRow = splitCSVLine(rawLines[0]);
  const firstRowLower = firstRow.map((cell) => cell.toLowerCase().trim());

  // Determine whether the first row is a header row (contains non-numeric text)
  const hasHeader = firstRow.some((cell) => Number.isNaN(parseNumericPrice(cell)));

  let priceColIdx = -1;
  let dateColIdx = -1;
  let columnName = "Price";
  let dataStartRow = 0;

  if (hasHeader) {
    dataStartRow = 1;
    for (const target of PREFERRED_PRICE_HEADERS) {
      const idx = firstRowLower.findIndex(
        (h) => h === target || h.includes(target)
      );
      if (idx !== -1) {
        priceColIdx = idx;
        columnName = firstRow[idx];
        break;
      }
    }

    for (const target of PREFERRED_DATE_HEADERS) {
      const idx = firstRowLower.findIndex(
        (h) => h === target || h.includes(target)
      );
      if (idx !== -1) {
        dateColIdx = idx;
        break;
      }
    }

    // Fallback: pick first column with numeric values in the second row
    if (priceColIdx === -1 && rawLines.length > 1) {
      const sampleRow = splitCSVLine(rawLines[1]);
      for (let c = sampleRow.length - 1; c >= 0; c--) {
        if (!Number.isNaN(parseNumericPrice(sampleRow[c]))) {
          priceColIdx = c;
          columnName = firstRow[c] || `Col ${c + 1}`;
          break;
        }
      }
    }
  } else {
    // Headerless numeric CSV: use last numeric column
    for (let c = firstRow.length - 1; c >= 0; c--) {
      if (!Number.isNaN(parseNumericPrice(firstRow[c]))) {
        priceColIdx = c;
        columnName = firstRow.length === 1 ? "Column 1" : `Column ${c + 1}`;
        break;
      }
    }
  }

  if (priceColIdx === -1) {
    throw new Error(
      "Could not detect a numeric Close or Price column in the CSV."
    );
  }

  const extractedPrices: number[] = [];
  const extractedLabels: string[] = [];
  let skippedRows = 0;

  for (let r = dataStartRow; r < rawLines.length; r++) {
    const cols = splitCSVLine(rawLines[r]);
    const val = parseNumericPrice(cols[priceColIdx]);
    if (Number.isNaN(val)) {
      skippedRows++;
      continue;
    }
    extractedPrices.push(val);
    extractedLabels.push(
      dateColIdx !== -1 && cols[dateColIdx]
        ? cols[dateColIdx]
        : String(extractedPrices.length - 1)
    );
  }

  if (extractedPrices.length < 2) {
    throw new Error(
      `Found only ${extractedPrices.length} valid numeric rows in "${columnName}". Need at least 2.`
    );
  }

  return {
    prices: Float64Array.from(extractedPrices),
    labels: extractedLabels,
    columnName,
    skippedRows,
  };
}
