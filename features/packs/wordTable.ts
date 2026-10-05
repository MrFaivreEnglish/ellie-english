// Turns the text of a spreadsheet export (CSV, semicolon CSV or TSV) into the tab-separated
// word list the lesson form uses: "english<tab>translation", one word per line.

const HEADER_WORDS = new Set([
  'english', 'anglais', 'word', 'words', 'mot', 'mots', 'term', 'vocabulary', 'vocabulaire',
  'french', 'francais', 'français', 'translation', 'traduction', 'meaning', 'definition',
]);

const detectDelimiter = (text: string): string => {
  const firstLines = text.split(/\r?\n/).filter((line) => line.trim()).slice(0, 5).join('\n');
  const counts: Array<[string, number]> = [
    ['\t', (firstLines.match(/\t/g) ?? []).length],
    [';', (firstLines.match(/;/g) ?? []).length],
    [',', (firstLines.match(/,/g) ?? []).length],
  ];
  // A tab wins if present, then a semicolon, then a comma: the same order as the paste box.
  const best = counts.find(([, count]) => count > 0);
  return best ? best[0] : ',';
};

// A small CSV reader: quoted cells may contain the delimiter, quotes ("" = ") and line breaks.
export const parseDelimited = (text: string, delimiter: string): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
};

const looksLikeHeader = (row: string[]) => {
  const cells = row.slice(0, 2).map((cell) => cell.trim().toLowerCase());
  return cells.length >= 2 && cells.every((cell) => HEADER_WORDS.has(cell));
};

export const tableToWordText = (rawText: string): string => {
  const text = rawText.replace(/^﻿/, '');
  const rows = parseDelimited(text, detectDelimiter(text));
  const usable = rows.filter((row) => row[0]?.trim() && row[1]?.trim());
  const body = usable.length && looksLikeHeader(usable[0]) ? usable.slice(1) : usable;
  // Tabs inside a cell would break the format, so they become spaces.
  const clean = (cell: string) => cell.replace(/[\t\r\n]+/g, ' ').trim();
  return body.map((row) => `${clean(row[0])}\t${clean(row[1])}`).join('\n');
};
