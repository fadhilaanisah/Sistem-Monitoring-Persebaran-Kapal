export function downloadCsv(filename, rows, columns) {
  if (!rows.length) throw new Error('Tidak ada baris yang dapat diekspor.');
  const escape = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const csv = [columns.map(column => escape(column.label)).join(','),
    ...rows.map(row => columns.map(column => escape(column.value(row))).join(','))].join('\r\n');
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
