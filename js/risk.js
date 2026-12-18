import { initNavigation } from './main.js';
import { loadDataset, getSettings, saveSettings } from './store.js';
import { analyzeEncounters, analyzePair, formatTimeToCpa, metersToNm } from './cpa-tcpa.js';
import { createShipMap } from './map.js';
import { downloadCsv } from './export.js';

const $ = id => document.getElementById(id);
initNavigation();
let dataset = null;
let encounters = [];
let settings = getSettings();
let selectedPair = null;
let currentEncounter = null;
let pairMap = null;
let emptyPlotMessage = 'Pilih dua kapal untuk menghitung jarak CPA/TCPA dan klasifikasi risiko.';
let emptyPlotCategory = 'Pilih pasangan';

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
  $('risk-rows').innerHTML = visible.length ? visible.map(item => {
    const category = item.level === 'danger' ? 'Bahaya' : item.level === 'warn' ? 'Waspada' : 'Aman';
    const reason = riskReason(item);
    const badge = item.level === 'danger' ? 'badge-danger' : item.level === 'warn' ? 'badge-warn' : 'badge-safe';
    const index = encounters.indexOf(item);
    const active = `${item.a.id}:${item.b.id}` === selectedPair ? ' selected-pair' : '';
    return `<tr class="${active.trim()}" data-encounter-index="${index}" tabindex="0" aria-label="Pilih pasangan ${escapeHtml(item.a.name)} dan ${escapeHtml(item.b.name)}"><td><span class="badge ${badge}">${category}</span></td><td><b>${escapeHtml(item.a.name)}</b><br><span class="muted">${escapeHtml(item.a.id)}</span></td><td><b>${escapeHtml(item.b.name)}</b><br><span class="muted">${escapeHtml(item.b.id)}</span></td><td>${metersToNm(item.distance).toFixed(2)} NM</td><td>${metersToNm(item.cpa).toFixed(2)} NM</td><td>${formatTimeToCpa(item)}</td><td>${reason}</td></tr>`;
  }).join('') : `<tr><td colspan="7" class="empty-state">${encounters.length ? 'Tidak ada pasangan pada kategori filter ini.' : 'Tidak ada pasangan kapal yang melewati batas risiko saat ini.'}</td></tr>`;
  updateSelectedPair();
}

const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

function riskReason(encounter) {
  if (encounter.level === 'safe') return 'CPA/TCPA berada di luar ambang bahaya dan waspada';
  if (encounter.rawTcpa < 0) return 'Jarak saat ini dekat; kapal saling menjauh';
  return encounter.level === 'danger'
    ? `CPA < ${settings.cpa.toFixed(1)} NM dan TCPA ≤ ${settings.tcpa} menit`
    : `CPA < ${(settings.cpa * 2).toFixed(1)} NM dan TCPA ≤ ${(settings.tcpa * 1.5).toFixed(0)} menit`;
}

function setCategory(label, level = '') {
  $('plot-category').textContent = label;
  $('plot-category').className = `dataset-pill ${level ? `plot-${level === 'danger' ? 'danger' : level === 'warn' ? 'warning' : 'safe'}` : ''}`.trim();
}

function drawPrediction(encounter, emptyMessage = emptyPlotMessage, emptyCategory = emptyPlotCategory) {
  const canvas = $('risk-plot');
  const context = canvas.getContext('2d');
  const width = Math.max(canvas.clientWidth, 1);
  const height = 230;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  context.scale(ratio, ratio);
  context.clearRect(0, 0, width, height);
  if (!encounter) {
    setCategory(emptyCategory);
    $('plot-caption').textContent = emptyMessage;
    return;
  }
  const a = encounter.a;
  const b = encounter.b;
  const meanLatitude = (a.lat + b.lat) / 2 * Math.PI / 180;
  const startB = [(b.lon - a.lon) * Math.cos(meanLatitude) * 111195, (b.lat - a.lat) * 111195];
  const cpaSeconds = encounter.rawTcpa < 0 ? 0 : encounter.tcpa;
  const routeSeconds = cpaSeconds > 0 ? cpaSeconds : settings.tcpa * 60;
  const startA = [0, 0];
  const routeA = [a.velocity[0] * routeSeconds, a.velocity[1] * routeSeconds];
  const routeB = [startB[0] + b.velocity[0] * routeSeconds, startB[1] + b.velocity[1] * routeSeconds];
  const cpaA = [a.velocity[0] * cpaSeconds, a.velocity[1] * cpaSeconds];
  const cpaB = [startB[0] + b.velocity[0] * cpaSeconds, startB[1] + b.velocity[1] * cpaSeconds];
  const midpoint = [(cpaA[0] + cpaB[0]) / 2, (cpaA[1] + cpaB[1]) / 2];
  const points = [startA, startB, routeA, routeB, cpaA, cpaB, midpoint];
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
  [[startA, routeA, '#55d5bd'], [startB, routeB, '#8bbde0']].forEach(([start, end, color]) => {
    const from = mapPoint(start);
    const to = mapPoint(end);
    context.strokeStyle = color;
    context.lineWidth = 2;
    context.setLineDash([6, 4]);
    context.beginPath();
    context.moveTo(from[0], from[1]);
    context.lineTo(to[0], to[1]);
    context.stroke();
    context.setLineDash([]);
    [from, to].forEach(point => {
      context.fillStyle = color;
      context.beginPath(); context.arc(point[0], point[1], 4, 0, Math.PI * 2); context.fill();
    });
  });
  const cpaPointA = mapPoint(cpaA);
  const cpaPointB = mapPoint(cpaB);
  context.strokeStyle = '#f2bb59';
  context.lineWidth = 1.5;
  context.setLineDash([3, 4]);
  context.beginPath(); context.moveTo(cpaPointA[0], cpaPointA[1]); context.lineTo(cpaPointB[0], cpaPointB[1]); context.stroke();
  context.setLineDash([]);
  [cpaPointA, cpaPointB].forEach((point, index) => {
    context.fillStyle = index ? '#8bbde0' : '#55d5bd';
    context.strokeStyle = '#ffffff';
    context.lineWidth = 1.5;
    context.beginPath(); context.arc(point[0], point[1], 5, 0, Math.PI * 2); context.fill(); context.stroke();
  });
  const middlePoint = mapPoint(midpoint);
  context.fillStyle = '#f2bb59';
  context.strokeStyle = '#fff4d2';
  context.lineWidth = 1.5;
  context.beginPath(); context.arc(middlePoint[0], middlePoint[1], 6, 0, Math.PI * 2); context.fill(); context.stroke();
  context.fillStyle = '#ffe096';
  context.font = 'bold 10px DM Sans';
  context.fillText('CPA', middlePoint[0] + 8, middlePoint[1] - 8);
}

function updateSelectedPair() {
  if (!dataset || !pairMap) {
    currentEncounter = null;
    emptyPlotMessage = 'Unggah dataset AIS untuk memilih dua kapal dan menjalankan analisis.';
    emptyPlotCategory = 'Belum ada dataset';
    drawPrediction(null);
    return;
  }
  const idA = $('pair-ship-a').value;
  const idB = $('pair-ship-b').value;
  const a = dataset.ships.find(ship => ship.id === idA);
  const b = dataset.ships.find(ship => ship.id === idB);
  if (!a || !b || a.id === b.id) {
    currentEncounter = null;
    selectedPair = null;
    pairMap.render([], [], {});
    emptyPlotMessage = a && b ? 'Pilih dua kapal yang berbeda untuk menghitung jalur.' : 'Pilih dua kapal dari dataset aktif.';
    emptyPlotCategory = a && b ? 'Pilih kapal berbeda' : 'Pilih pasangan';
    drawPrediction(null);
    return;
  }
  selectedPair = `${a.id}:${b.id}`;
  currentEncounter = analyzePair(a, b, settings);
  pairMap.render([a, b], [], { fit: true });
  if (!currentEncounter) {
    pairMap.showEncounterProjection(null);
    emptyPlotMessage = 'CPA/TCPA tidak dapat dihitung karena salah satu kapal tidak memiliki data gerak (SOG/COG) yang valid.';
    emptyPlotCategory = 'Vektor tidak tersedia';
    drawPrediction(null);
  } else {
    pairMap.showEncounterProjection(currentEncounter, settings.tcpa * 60);
    const category = currentEncounter.level === 'danger' ? 'BAHAYA' : currentEncounter.level === 'warn' ? 'WASPADA' : 'AMAN';
    setCategory(category, currentEncounter.level);
    const directionNote = currentEncounter.rawTcpa < 0
      ? 'Kapal saling menjauh; titik CPA menunjukkan jarak terdekat saat ini.'
      : `Waktu menuju CPA ${formatTimeToCpa(currentEncounter)}.`;
    $('plot-caption').textContent = `${a.name} ↔ ${b.name} · ${category}: jarak sekarang ${metersToNm(currentEncounter.distance).toFixed(2)} NM, CPA ${metersToNm(currentEncounter.cpa).toFixed(2)} NM, TCPA ${formatTimeToCpa(currentEncounter)}. ${directionNote} ${riskReason(currentEncounter)}. Titik tengah CPA adalah prediksi, bukan kepastian tabrakan.`;
    drawPrediction(currentEncounter);
  }
  $('risk-rows').querySelectorAll('tr[data-encounter-index]').forEach(row => {
    const item = encounters[Number(row.dataset.encounterIndex)];
    row.classList.toggle('selected-pair', !!item && `${item.a.id}:${item.b.id}` === selectedPair);
  });
}

try {
  pairMap = createShipMap('risk-map');
  dataset = await loadDataset();
  if (dataset) {
    const ships = dataset.ships.slice().sort((a, b) => a.name.localeCompare(b.name));
    const options = '<option value="">Pilih kapal…</option>' + ships
      .map(ship => `<option value="${escapeHtml(ship.id)}">${escapeHtml(ship.name)} · ${escapeHtml(ship.id)}</option>`).join('');
    $('pair-ship-a').innerHTML = options;
    $('pair-ship-b').innerHTML = options;
    if (ships.length) $('pair-ship-a').value = ships[0].id;
    if (ships.length > 1) $('pair-ship-b').value = ships[1].id;
    $('risk-cpa').value = settings.cpa;
    $('risk-tcpa').value = settings.tcpa;
    render();
  } else {
    $('risk-rows').innerHTML = '<tr><td colspan="7" class="empty-state">Belum ada dataset. Impor CSV pada halaman Data AIS. Data contoh tidak digunakan otomatis.</td></tr>';
    emptyPlotMessage = 'Unggah dataset AIS untuk memilih dua kapal dan menjalankan analisis.';
    emptyPlotCategory = 'Belum ada dataset';
    drawPrediction(null);
  }
} catch (error) {
  $('risk-rows').innerHTML = `<tr><td colspan="7" class="empty-state">Dataset gagal dibaca: ${escapeHtml(error.message)}</td></tr>`;
  emptyPlotMessage = `Peta atau dataset gagal dimuat: ${error.message}`;
  emptyPlotCategory = 'Gagal dimuat';
  drawPrediction(null);
  console.error('Gagal membaca data analisis:', error);
}
$('pair-ship-a').addEventListener('change', updateSelectedPair);
$('pair-ship-b').addEventListener('change', updateSelectedPair);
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
  $('pair-ship-a').value = encounter.a.id;
  $('pair-ship-b').value = encounter.b.id;
  updateSelectedPair();
});
$('risk-rows').addEventListener('keydown', event => {
  if (event.key === 'Enter' || event.key === ' ') event.target.closest('tr[data-encounter-index]')?.click();
});
window.addEventListener('resize', () => {
  drawPrediction(currentEncounter, emptyPlotMessage, emptyPlotCategory);
  pairMap?.resize();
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
