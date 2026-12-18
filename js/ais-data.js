import { initNavigation } from './main.js';
import { deleteDataset, loadDataset, saveDataset } from './store.js';

const $ = id => document.getElementById(id);
const KNOT_TO_MPS = 0.514444;
const MAX_FILE_SIZE = 900 * 1024 * 1024;
const ALIASES = {
  mmsi: ['mmsi'], lat: ['lat', 'latitude'], lon: ['lon', 'lng', 'long', 'longitude'],
  sog: ['sog', 'speedoverground', 'speed', 'speedknots'], cog: ['cog', 'courseoverground', 'course'],
  hdg: ['heading', 'trueheading', 'hdg'], name: ['vesselname', 'shipname', 'name'],
  type: ['vesseltype', 'shiptype', 'type'], time: ['basedatetime', 'timestamp', 'datetime', 'time', 'postime']
};
const normalize = value => String(value).toLowerCase().replace(/[^a-z0-9]/g, '');
const numeric = value => {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
};

function parseTime(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const text = String(value).trim();
  if (/^\d+(\.\d+)?$/.test(text)) {
    const number = Number(text);
    return number < 1e11 ? number * 1000 : number;
  }
  const legacy = text.match(/^(\d{2})\/(\d{2})\/(\d{4})[ T](\d{2}):(\d{2}):?(\d{2})?/);
  const timestamp = legacy
    ? Date.UTC(+legacy[3], +legacy[2] - 1, +legacy[1], +legacy[4], +legacy[5], +(legacy[6] || 0))
    : Date.parse(text.replace(' ', 'T'));
  return Number.isFinite(timestamp) ? timestamp : null;
}

function createDataset(rows, fields, fileName, source) {
  if (!rows.length || !fields.length) throw new Error('File kosong atau tidak memiliki baris data.');
  const normalizedHeaders = fields.map(normalize);
  const columns = {};
  Object.entries(ALIASES).forEach(([key, aliases]) => {
    const index = normalizedHeaders.findIndex(header => aliases.includes(header));
    if (index >= 0) columns[key] = fields[index];
  });
  if (!columns.mmsi || !columns.lat || !columns.lon) {
    throw new Error(`Kolom wajib MMSI, LAT, dan LON tidak ditemukan. Kolom terbaca: ${fields.join(', ')}`);
  }

  const byMmsi = new Map();
  let invalidCount = 0;
  let validCount = 0;
  const validRows = [];
  const timestamps = [];
  const latitudes = [];
  const longitudes = [];
  rows.forEach((row, index) => {
    const lat = numeric(row[columns.lat]);
    const lon = numeric(row[columns.lon]);
    const mmsi = String(row[columns.mmsi] ?? '').trim();
    if (!mmsi || lat === null || lon === null || Math.abs(lat) > 90 || Math.abs(lon) > 180 || (lat === 0 && lon === 0)) {
      invalidCount++;
      return;
    }
    validCount++;
    const time = columns.time ? parseTime(row[columns.time]) : null;
    const sogRaw = numeric(row[columns.sog]);
    const cogRaw = numeric(row[columns.cog]);
    const hdgRaw = numeric(row[columns.hdg]);
    const point = {
      time, index, lat, lon,
      sog: sogRaw !== null && sogRaw >= 0 && sogRaw < 102.3 ? sogRaw : null,
      cog: cogRaw !== null && cogRaw >= 0 && cogRaw < 360 ? cogRaw : null,
      heading: hdgRaw !== null && hdgRaw >= 0 && hdgRaw < 360 ? hdgRaw : null,
      name: String(row[columns.name] ?? '').trim(),
      type: String(row[columns.type] ?? '').trim()
    };
    if (!byMmsi.has(mmsi)) byMmsi.set(mmsi, []);
    byMmsi.get(mmsi).push(point);
    if (time !== null) timestamps.push(time);
    latitudes.push(lat);
    longitudes.push(lon);
    if (validRows.length < 500) validRows.push(row);
  });
  if (!byMmsi.size) throw new Error('Data tidak memiliki baris dengan MMSI dan koordinat yang valid.');
  const ships = Array.from(byMmsi, ([mmsi, points]) => {
    points.sort((a, b) => ((a.time ?? -Infinity) - (b.time ?? -Infinity)) || a.index - b.index);
    const latest = points[points.length - 1];
    const course = latest.cog ?? latest.heading;
    let velocity = null;
    if (latest.sog !== null) {
      if (latest.sog < 0.3) velocity = [0, 0];
      else if (course !== null) {
        const radians = course * Math.PI / 180;
        velocity = [latest.sog * KNOT_TO_MPS * Math.sin(radians), latest.sog * KNOT_TO_MPS * Math.cos(radians)];
      }
    }
    return {
      id: mmsi, name: latest.name || `MMSI ${mmsi}`, type: latest.type,
      lat: latest.lat, lon: latest.lon, time: latest.time, sog: latest.sog,
      course, heading: latest.heading, velocity,
      track: points.map(point => ({ lat: point.lat, lon: point.lon, time: point.time, sog: point.sog, course: point.cog ?? point.heading }))
    };
  });
  const dataset = {
    meta: {
      fileName, source, uploadedAt: Date.now(), rowCount: rows.length, validCount, invalidCount,
      uniqueCount: ships.length, fields, preview: validRows,
      minTime: timestamps.length ? timestamps.reduce((minimum, value) => Math.min(minimum, value), Infinity) : null,
      maxTime: timestamps.length ? timestamps.reduce((maximum, value) => Math.max(maximum, value), -Infinity) : null,
      minLat: latitudes.reduce((minimum, value) => Math.min(minimum, value), Infinity),
      maxLat: latitudes.reduce((maximum, value) => Math.max(maximum, value), -Infinity),
      minLon: longitudes.reduce((minimum, value) => Math.min(minimum, value), Infinity),
      maxLon: longitudes.reduce((maximum, value) => Math.max(maximum, value), -Infinity)
    },
    ships
  };
  return dataset;
}

function demoRows() {
  const now = Date.now();
  const rows = [];
  const vessels = [
    { mmsi: '525000101', name: 'Sinar Bahari', lat: -7.08, lon: 112.700, sog: 10, cog: 90, type: 'Cargo' },
    { mmsi: '525000102', name: 'Mutiara Timur', lat: -7.08, lon: 112.706, sog: 10, cog: 270, type: 'Tanker' },
    { mmsi: '525000103', name: 'Bintang Laut', lat: -7.19, lon: 112.83, sog: 11, cog: 0, type: 'Passenger' },
    { mmsi: '525000104', name: 'Samudra Jaya', lat: -7.04, lon: 112.96, sog: 9, cog: 270, type: 'Cargo' },
    { mmsi: '525000105', name: 'KM Nusantara', lat: -7.28, lon: 112.72, sog: 7, cog: 45, type: 'Fishing' },
    { mmsi: '525000106', name: 'Dharma Ferry', lat: -7.30, lon: 112.88, sog: 14, cog: 350, type: 'Passenger' },
    { mmsi: '525000107', name: 'Pelita Madura', lat: -7.11, lon: 112.57, sog: 8, cog: 115, type: 'Tug' },
    { mmsi: '525000108', name: 'Tirta Kencana', lat: -7.23, lon: 112.99, sog: 0, cog: 0, type: 'Cargo' }
  ];
  vessels.forEach(vessel => {
    for (let step = 0; step < 8; step++) {
      const secondsAgo = (7 - step) * 300;
      const angle = vessel.cog * Math.PI / 180;
      const distance = vessel.sog * KNOT_TO_MPS * secondsAgo;
      const lat = vessel.lat - distance * Math.cos(angle) / 111195;
      const lon = vessel.lon - distance * Math.sin(angle) / (111195 * Math.cos(vessel.lat * Math.PI / 180));
      rows.push({
        MMSI: vessel.mmsi, BaseDateTime: new Date(now - secondsAgo * 1000).toISOString(),
        LAT: lat.toFixed(6), LON: lon.toFixed(6), SOG: vessel.sog, COG: vessel.cog,
        Heading: vessel.cog, VesselName: vessel.name, VesselType: vessel.type
      });
    }
  });
  return rows;
}

function message(text, type = '') {
  const element = $('data-message');
  element.textContent = text;
  element.className = `inline-message ${type}`;
}

function formatTime(time) {
  return time === null ? '—' : new Date(time).toLocaleString('id-ID');
}

function renderDataset(dataset) {
  const meta = dataset?.meta;
  $('dataset-badge').textContent = meta ? `${meta.uniqueCount} kapal tersimpan` : 'Dataset belum dimuat';
  $('dataset-filename').textContent = meta?.fileName || 'Belum ada dataset aktif';
  $('source-badge').textContent = meta ? (meta.source === 'simulation' ? 'SIMULASI' : 'AIS ASLI / REKAMAN') : '—';
  $('row-count').textContent = meta?.rowCount ?? 0;
  $('unique-count').textContent = meta?.uniqueCount ?? 0;
  $('valid-count').textContent = meta?.validCount ?? 0;
  $('invalid-count').textContent = meta?.invalidCount ?? 0;
  $('time-summary').textContent = meta && meta.minTime !== null && meta.maxTime !== null
    ? `${formatTime(meta.minTime)} – ${formatTime(meta.maxTime)}` : 'Tidak tersedia';
  $('lat-summary').textContent = meta ? `${meta.minLat.toFixed(4)}° – ${meta.maxLat.toFixed(4)}°` : '—';
  $('lon-summary').textContent = meta ? `${meta.minLon.toFixed(4)}° – ${meta.maxLon.toFixed(4)}°` : '—';
  $('updated-summary').textContent = meta ? formatTime(meta.uploadedAt) : '—';
  $('preview-count').textContent = meta ? `${Math.min(meta.preview.length, 100)} dari ${meta.validCount} baris valid` : '0 baris ditampilkan';
  const fields = meta?.fields || [];
  $('preview-head').innerHTML = fields.length ? `<tr>${fields.map(field => `<th>${escapeHtml(field)}</th>`).join('')}</tr>` : '';
  $('preview-body').innerHTML = meta?.preview.length
    ? meta.preview.slice(0, 100).map(row => `<tr>${fields.map(field => `<td>${escapeHtml(row[field] ?? '')}</td>`).join('')}</tr>`).join('')
    : '<tr><td class="empty-state">Belum ada baris untuk ditampilkan.</td></tr>';
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

async function importRows(rows, fields, fileName, source) {
  try {
    const dataset = createDataset(rows, fields, fileName, source);
    await saveDataset(dataset);
    renderDataset(dataset);
    message(`${dataset.meta.validCount} baris valid dari ${dataset.meta.rowCount} baris; ${dataset.meta.invalidCount} baris tidak valid. Dataset telah disimpan untuk halaman lain.`, 'success');
  } catch (error) {
    message(error.message || 'Dataset gagal diproses.', 'error');
  }
}

async function parseFile(file) {
  if (!file) return;
  const source = $('source-type').value;
  if (!source) {
    message('Pilih sumber data sebelum mengimpor CSV.', 'error');
    return;
  }
  if (file.size > MAX_FILE_SIZE) {
    message('Ukuran file melebihi batas 900 MB.', 'error');
    return;
  }
  if (!window.Papa) {
    message('Library pembaca CSV belum tersedia. Periksa koneksi internet lalu muat ulang halaman.', 'error');
    return;
  }
  message(`Membaca ${file.name}…`);
  window.Papa.parse(file, {
    header: true, skipEmptyLines: true,
    complete: result => {
      if (result.errors.length) console.warn('Peringatan saat membaca CSV:', result.errors.slice(0, 10));
      importRows(result.data, result.meta.fields || [], file.name, source);
    },
    error: error => message(`Gagal membaca CSV: ${error.message}`, 'error')
  });
}

initNavigation();
loadDataset().then(dataset => {
  renderDataset(dataset);
  if (dataset) message(`Dataset aktif: ${dataset.meta.fileName}. Unggah data baru untuk menggantinya.`);
}).catch(error => message(`Tidak dapat membuka penyimpanan dataset: ${error.message}`, 'error'));

$('csv-file').addEventListener('change', event => parseFile(event.target.files[0]));
const dropZone = $('drop-zone');
['dragenter', 'dragover'].forEach(name => dropZone.addEventListener(name, event => {
  event.preventDefault();
  dropZone.classList.add('drag-over');
}));
['dragleave', 'drop'].forEach(name => dropZone.addEventListener(name, event => {
  event.preventDefault();
  dropZone.classList.remove('drag-over');
}));
dropZone.addEventListener('drop', event => parseFile(event.dataTransfer.files[0]));
$('load-demo').addEventListener('click', () => {
  $('source-type').value = 'simulation';
  const rows = demoRows();
  importRows(rows, Object.keys(rows[0]), 'contoh_ais_simulasi.csv', 'simulation');
});
$('clear-dataset').addEventListener('click', async () => {
  if (!window.confirm('Hapus dataset aktif dari penyimpanan browser?')) return;
  try {
    await deleteDataset();
    renderDataset(null);
    message('Dataset telah dihapus dari browser ini.', 'success');
  } catch (error) {
    message(`Dataset gagal dihapus: ${error.message}`, 'error');
  }
});
