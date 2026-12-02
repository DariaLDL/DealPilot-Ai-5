/** Escape CSV fields and neutralize spreadsheet formulas without altering stored data. */
export function exportCsv(headers: string[], rows: unknown[][]): string {
  const cell = (value: unknown) => {
    let text = value === null || value === undefined ? '' : String(value);
    if (/^[\s]*[=+@\-\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  return '\uFEFF' + [headers, ...rows].map((row) => row.map(cell).join(';')).join('\r\n');
}

export function saveCsv(filename: string, headers: string[], rows: unknown[][]): void {
  const href = URL.createObjectURL(new Blob([exportCsv(headers, rows)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = href; link.download = filename; link.hidden = true;
  link.addEventListener('click', (event) => event.stopPropagation());
  document.body.appendChild(link);
  try { link.click(); } finally { link.remove(); window.setTimeout(() => URL.revokeObjectURL(href), 60000); }
}
