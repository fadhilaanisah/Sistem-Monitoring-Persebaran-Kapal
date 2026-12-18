import { initNavigation } from './main.js';
import { loadDataset, getSettings } from './store.js';
import { analyzeEncounters, formatTimeToCpa, metersToNm } from './cpa-tcpa.js';
import { createShipMap } from './map.js';

const $ = id => document.getElementById(id);
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
initNavigation();
let dataset = null;
let detailMap = null;

function drawSpeed(ship) {
  const canvas = $('speed-chart');
  const context = canvas.getContext('2d');
  const points = ship.track.filter(point => point.sog !== null);
  $('speed-empty').hidden = points.length > 1;
  canvas.hidden = points.length <= 1;
  if (points.length <= 1) return;
  const width = canvas.clientWidth;
  const height = 210;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  context.scale(ratio, ratio);
  const values = points.map(point => point.sog);
  const max = Math.max(values.reduce((largest, value) => Math.max(largest, value), 0), 1);
  const padding = { top: 14, right: 12, bottom: 24, left: 28 };
  const graphWidth = width - padding.left - padding.right;
  const graphHeight = height - padding.top - padding.bottom;
  context.strokeStyle = '#294650';
  context.lineWidth = 1;
  context.font = '10px DM Sans';
  context.fillStyle = '#91a9ad';
  for (let tick = 0; tick <= 2; tick++) {
    const y = padding.top + graphHeight * tick / 2;
    context.beginPath();
    context.moveTo(padding.left, y);
    context.lineTo(width - padding.right, y);
    context.stroke();
    context.fillText((max * (1 - tick / 2)).toFixed(0), 4, y + 3);
  }
  context.strokeStyle = '#55d5bd';
  context.lineWidth = 2;
  context.beginPath();
  points.forEach((point, index) => {
    const x = padding.left + graphWidth * index / (points.length - 1);
    const y = padding.top + graphHeight * (1 - point.sog / max);
    if (!index) context.moveTo(x, y); else context.lineTo(x, y);
  });
  context.stroke();
  context.fillStyle = '#55d5bd';
  points.forEach((point, index) => {
    const x = padding.left + graphWidth * index / (points.length - 1);
    const y = padding.top + graphHeight * (1 - point.sog / max);
    context.beginPath(); context.arc(x, y, 2.8, 0, Math.PI * 2); context.fill();
  });
}

function showShip(id) {
  const ship = dataset.ships.find(item => item.id === id);
  if (!ship) return;
  const encounters = analyzeEncounters(dataset.ships, getSettings()).filter(item => item.a.id === id || item.b.id === id);
  $('detail-name').textContent = ship.name;
  $('detail-mmsi').textContent = `MMSI ${ship.id}`;
  $('detail-position').textContent = `${ship.lat.toFixed(5)}, ${ship.lon.toFixed(5)}`;
  $('detail-time').textContent = `Pengamatan terakhir ${ship.time === null ? 'tidak tersedia' : new Date(ship.time).toLocaleString('id-ID')}`;
  $('detail-sog').textContent = ship.sog === null ? '—' : ship.sog.toFixed(1);
  $('detail-course').textContent = `${ship.course === null ? '—' : `${Math.round(ship.course)}°`} / ${ship.heading === null ? '—' : `${Math.round(ship.heading)}°`}`;
  $('detail-type').textContent = `Tipe kapal ${ship.type || 'tidak diketahui'}`;
  $('detail-points').textContent = ship.track.length;
  $('open-monitoring').href = `monitoring.html?mmsi=${encodeURIComponent(ship.id)}`;
  $('ship-risks').innerHTML = encounters.length ? encounters.map(item => {
    const other = item.a.id === id ? item.b : item.a;
    return `<tr><td><a href="detail-kapal.html?mmsi=${encodeURIComponent(other.id)}">${escapeHtml(other.name)}<br><span class="muted">${escapeHtml(other.id)}</span></a></td><td><span class="badge ${item.level === 'danger' ? 'badge-danger' : 'badge-warn'}">${item.level === 'danger' ? 'Bahaya' : 'Waspada'}</span></td><td>${metersToNm(item.distance).toFixed(2)} NM</td><td>${metersToNm(item.cpa).toFixed(2)} NM</td><td>${formatTimeToCpa(item)}</td></tr>`;
  }).join('') : '<tr><td colspan="5" class="empty-state">Tidak ada pasangan berisiko untuk kapal ini dengan ambang aktif.</td></tr>';
  detailMap.render([ship], [], { fit: true });
  drawSpeed(ship);
}

try {
  dataset = await loadDataset();
  if (dataset) {
    $('ship-select').innerHTML = '<option value="">Pilih kapal…</option>' + dataset.ships
      .slice().sort((a, b) => a.name.localeCompare(b.name)).map(ship => `<option value="${escapeHtml(ship.id)}">${escapeHtml(ship.name)} · ${escapeHtml(ship.id)}</option>`).join('');
    detailMap = createShipMap('detail-map', true);
    $('ship-select').addEventListener('change', event => {
      if (event.target.value) showShip(event.target.value);
    });
    const queryId = new URLSearchParams(location.search).get('mmsi');
    if (queryId && dataset.ships.some(ship => ship.id === queryId)) {
      $('ship-select').value = queryId;
      showShip(queryId);
    } else if (dataset.ships.length === 1) {
      $('ship-select').value = dataset.ships[0].id;
      showShip(dataset.ships[0].id);
    }
  } else {
    $('detail-name').textContent = 'Belum ada dataset AIS';
    $('ship-risks').innerHTML = '<tr><td colspan="5" class="empty-state">Unggah dataset pada halaman Data AIS untuk melihat detail kapal.</td></tr>';
  }
} catch (error) {
  $('detail-name').textContent = `Dataset gagal dimuat: ${error.message}`;
  console.error('Gagal memuat detail kapal:', error);
}
window.addEventListener('resize', () => {
  if (dataset && $('ship-select').value) drawSpeed(dataset.ships.find(ship => ship.id === $('ship-select').value));
  detailMap?.resize();
});
