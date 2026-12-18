import { initNavigation } from './main.js';
import { loadDataset, getSettings, saveSettings } from './store.js';
import { analyzeEncounters, formatTimeToCpa, metersToNm } from './cpa-tcpa.js';
import { downloadCsv } from './export.js';

const $ = id => document.getElementById(id);
initNavigation();
let dataset = null;
let encounters = [];
let settings = getSettings();
let selectedPair = null;

function render() {
  if (!dataset) return;
  encounters = analyzeEncounters(dataset.ships, settings, true);
  const danger = encounters.filter(item => item.level === 'danger');
  const warning = encounters.filter(item => item.level === 'warn');
  $('risk-cpa-label').textContent = settings.cpa.toFixed(1);
  $('risk-tcpa-label').textContent = settings.tcpa;
  $('risk-cpa').value = settings.cpa;
  $('risk-tcpa').value = settings.tcpa;
  $('pair-total').textContent = encounters.length;
  $('risk-danger-count').textContent = danger.length;
  $('risk-warning-count').textContent = warning.length;
  $('risk-safe-count').textContent = encounters.filter(item => item.level === 'safe').length;
  $('risk-data-name').textContent = dataset.meta.fileName;
  const filter = $('risk-filter').value;
  const visible = encounters.filter(item => filter === 'all' || item.level === filter);
  const selected = visible.find(item => `${item.a.id}:${item.b.id}` === selectedPair)
    || visible.find(item => item.level !== 'safe') || visible[0] || null;
  selectedPair = selected ? `${selected.a.id}:${selected.b.id}` : null;
  $('risk-rows').innerHTML = visible.length ? visible.map(item => {
    const category = item.level === 'danger' ? 'Bahaya' : item.level === 'warn' ? 'Waspada' : 'Aman';
    const reason = item.level === 'safe'
      ? 'CPA/TCPA berada di luar ambang bahaya dan waspada'
      : item.rawTcpa < 0
        ? 'Jarak saat ini di bawah ambang CPA; kapal saling menjauh'
        : item.level === 'danger'
          ? `CPA < ${settings.cpa.toFixed(1)} NM dan TCPA ≤ ${settings.tcpa} menit`
          : `CPA < ${(settings.cpa * 2).toFixed(1)} NM dan TCPA ≤ ${(settings.tcpa * 1.5).toFixed(0)} menit`;
    const badge = item.level === 'danger' ? 'badge-danger' : item.level === 'warn' ? 'badge-warn' : 'badge-safe';
    const index = encounters.indexOf(item);
    return `<tr data-encounter-index="${index}" tabindex="0" aria-label="Pilih pasangan ${escapeHtml(item.a.name)} dan ${escapeHtml(item.b.name)}"><td><span class="badge ${badge}">${category}</span></td><td><b>${escapeHtml(item.a.name)}</b><br><span class="muted">${escapeHtml(item.a.id)}</span></td><td><b>${escapeHtml(item.b.name)}</b><br><span class="muted">${escapeHtml(item.b.id)}</span></td><td>${metersToNm(item.distance).toFixed(2)} NM</td><td>${metersToNm(item.cpa).toFixed(2)} NM</td><td>${formatTimeToCpa(item)}</td><td>${reason}</td></tr>`;
  }).join('') : `<tr><td colspan="7" class="empty-state">${encounters.length ? 'Tidak ada pasangan pada kategori filter ini.' : 'Tidak ada pasangan kapal yang melewati batas risiko saat ini.'}</td></tr>`;
  drawPrediction(selected);
}

const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

function drawPrediction(encounter) {
  const canvas = $('risk-plot');
  const context = canvas.getContext('2d');
  const width = canvas.clientWidth;
  const height = 230;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  context.scale(ratio, ratio);
  context.clearRect(0, 0, width, height);
  if (!encounter) {
    $('plot-category').textContent = 'Belum ada pasangan';
    $('plot-caption').textContent = 'Unggah dataset dengan pasangan kapal dalam radius pemeriksaan untuk melihat prediksi.';
    return;
  }
  const a = encounter.a;
  const b = encounter.b;
  const meanLatitude = (a.lat + b.lat) / 2 * Math.PI / 180;
  const startB = [(b.lon - a.lon) * Math.cos(meanLatitude) * 111195, (b.lat - a.lat) * 111195];
  const seconds = encounter.rawTcpa < 0 ? 0 : encounter.tcpa;
  const startA = [0, 0];
  const endA = [a.velocity[0] * seconds, a.velocity[1] * seconds];
  const endB = [startB[0] + b.velocity[0] * seconds, startB[1] + b.velocity[1] * seconds];
  const points = [startA, startB, endA, endB];
  let minX = Math.min(...points.map(point => point[0]));
  let maxX = Math.max(...points.map(point => point[0]));
  let minY = Math.min(...points.map(point => point[1]));
  let maxY = Math.max(...points.map(point => point[1]));
  if (maxX - minX < 100) { minX -= 50; maxX += 50; }
  if (maxY - minY < 100) { minY -= 50; maxY += 50; }
  const padding = 36;
  const scale = Math.min((width - padding * 2) / (maxX - minX), (height - padding * 2) / (maxY - minY));
  const mapPoint = point => [
    (width - (maxX - minX) * scale) / 2 + (point[0] - minX) * scale,
    height - ((height - (maxY - minY) * scale) / 2 + (point[1] - minY) * scale)
  ];
  context.strokeStyle = '#294650';
  context.lineWidth = 1;
  context.setLineDash([3, 5]);
  context.beginPath();
  context.moveTo(padding, height / 2);
  context.lineTo(width - padding, height / 2);
  context.moveTo(width / 2, padding);
  context.lineTo(width / 2, height - padding);
  context.stroke();
  context.setLineDash([]);
  [[startA, endA, '#55d5bd'], [startB, endB, '#8bbde0']].forEach(([start, end, color]) => {
    const from = mapPoint(start);
    const to = mapPoint(end);
    context.strokeStyle = color;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(from[0], from[1]);
    context.lineTo(to[0], to[1]);
    context.stroke();
    [from, to].forEach((point, index) => {
      context.fillStyle = color;
      context.beginPath();
      context.arc(point[0], point[1], index ? 5 : 4, 0, Math.PI * 2);
      context.fill();
    });
  });
  $('plot-category').textContent = encounter.level === 'danger' ? 'BAHAYA' : encounter.level === 'warn' ? 'WASPADA' : 'AMAN';
  $('plot-category').className = `dataset-pill ${encounter.level === 'danger' ? 'plot-danger' : encounter.level === 'warn' ? 'plot-warning' : 'plot-safe'}`;
  $('plot-caption').textContent = `${a.name} ↔ ${b.name} · CPA ${metersToNm(encounter.cpa).toFixed(2)} NM · TCPA ${formatTimeToCpa(encounter)}. Diagram lokal berskala relatif; titik ujung menunjukkan posisi pada waktu CPA.`;
}

try {
  dataset = await loadDataset();
  if (dataset) {
    $('risk-cpa').value = settings.cpa;
    $('risk-tcpa').value = settings.tcpa;
    render();
  } else {
    $('risk-rows').innerHTML = '<tr><td colspan="7" class="empty-state">Belum ada dataset. Impor CSV pada halaman Data AIS. Data contoh tidak digunakan otomatis.</td></tr>';
    drawPrediction(null);
  }
} catch (error) {
  $('risk-rows').innerHTML = `<tr><td colspan="7" class="empty-state">Dataset gagal dibaca: ${escapeHtml(error.message)}</td></tr>`;
  drawPrediction(null);
  console.error('Gagal membaca data analisis:', error);
}
$('risk-cpa').addEventListener('input', () => {
  settings.cpa = Number($('risk-cpa').value);
  saveSettings(settings);
  render();
});
$('risk-tcpa').addEventListener('input', () => {
  settings.tcpa = Number($('risk-tcpa').value);
  saveSettings(settings);
  render();
});
$('risk-filter').addEventListener('change', render);
$('risk-rows').addEventListener('click', event => {
  const row = event.target.closest('tr[data-encounter-index]');
  if (!row) return;
  const encounter = encounters[Number(row.dataset.encounterIndex)];
  if (!encounter) return;
  selectedPair = `${encounter.a.id}:${encounter.b.id}`;
  drawPrediction(encounter);
});
$('risk-rows').addEventListener('keydown', event => {
  if (event.key === 'Enter' || event.key === ' ') event.target.closest('tr[data-encounter-index]')?.click();
});
window.addEventListener('resize', () => {
  const selected = encounters.find(item => `${item.a.id}:${item.b.id}` === selectedPair);
  drawPrediction(selected || null);
});
$('export-analysis').addEventListener('click', () => {
  try {
    downloadCsv('analisis_risiko_ais.csv', encounters, [
      { label: 'kategori', value: item => item.level === 'danger' ? 'Bahaya' : item.level === 'warn' ? 'Waspada' : 'Aman' },
      { label: 'nama_kapal_a', value: item => item.a.name },
      { label: 'mmsi_a', value: item => item.a.id },
      { label: 'nama_kapal_b', value: item => item.b.name },
      { label: 'mmsi_b', value: item => item.b.id },
      { label: 'jarak_saat_ini_nm', value: item => metersToNm(item.distance).toFixed(3) },
      { label: 'cpa_nm', value: item => metersToNm(item.cpa).toFixed(3) },
      { label: 'tcpa_menit', value: item => item.rawTcpa < 0 ? '' : (item.tcpa / 60).toFixed(2) },
      { label: 'batas_cpa_nm', value: () => settings.cpa },
      { label: 'batas_tcpa_menit', value: () => settings.tcpa }
    ]);
  } catch (error) {
    window.alert(error.message);
  }
});
