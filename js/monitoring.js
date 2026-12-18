import { initNavigation } from './main.js';
import { loadDataset, getSettings, saveSettings } from './store.js';
import { analyzeEncounters } from './cpa-tcpa.js';
import { createShipMap } from './map.js';
import { setupPlayback } from './playback.js';

const $ = id => document.getElementById(id);
initNavigation();
let activeMap;
let dataset;
let settings = getSettings();

function message(text, isError = false) {
  $('map-message').textContent = text;
  $('map-message').classList.toggle('error', isError);
}

function update() {
  if (!dataset || !activeMap) return;
  const encounters = analyzeEncounters(dataset.ships, settings);
  activeMap.render(dataset.ships, encounters, { tcpaSeconds: settings.tcpa * 60 });
  $('map-dataset').textContent = dataset.meta.fileName;
  $('map-title').textContent = dataset.meta.fileName;
  $('map-ship-count').textContent = dataset.ships.length;
  $('map-risk-count').textContent = encounters.length;
  message(`${dataset.ships.length} kapal ditampilkan. ${dataset.ships.filter(ship => !ship.velocity).length} kapal tanpa vektor gerak tidak ikut analisis CPA/TCPA.`);
}

function updateSettings() {
  settings = { cpa: Number($('cpa-input').value), tcpa: Number($('tcpa-input').value) };
  $('cpa-label').textContent = settings.cpa.toFixed(1);
  $('tcpa-label').textContent = settings.tcpa;
  saveSettings(settings);
  update();
}

try {
  activeMap = createShipMap('ship-map');
  $('cpa-input').value = settings.cpa;
  $('tcpa-input').value = settings.tcpa;
  $('cpa-label').textContent = settings.cpa.toFixed(1);
  $('tcpa-label').textContent = settings.tcpa;
  dataset = await loadDataset();
  if (dataset) {
    update();
    activeMap.fitShips();
    setupPlayback(dataset.ships, timestamp => activeMap.updatePlayback(timestamp));
    const requestedMmsi = new URLSearchParams(location.search).get('mmsi');
    if (requestedMmsi) {
      const requestedShip = dataset.ships.find(ship => ship.id === requestedMmsi);
      if (requestedShip) {
        $('ship-search').value = requestedMmsi;
        activeMap.locate(requestedMmsi);
      } else {
        message(`MMSI ${requestedMmsi} tidak ditemukan pada dataset aktif.`, true);
      }
    }
  } else {
    $('map-dataset').textContent = 'Belum ada dataset';
    $('map-title').textContent = 'Belum ada data';
    message('Belum ada dataset. Unggah CSV pada halaman Data AIS; data contoh tidak dimuat otomatis.');
    $('ship-search').disabled = true;
    $('search-ship').disabled = true;
    $('fit-ships').disabled = true;
    setupPlayback([], () => {});
  }
} catch (error) {
  message(`Peta atau dataset gagal dimuat: ${error.message}`, true);
  console.error('Gagal menginisialisasi halaman monitoring:', error);
}

$('cpa-input').addEventListener('input', updateSettings);
$('tcpa-input').addEventListener('input', updateSettings);
$('fit-ships').addEventListener('click', () => activeMap?.fitShips());
$('ship-search').addEventListener('keydown', event => {
  if (event.key === 'Enter') $('search-ship').click();
});
$('search-ship').addEventListener('click', () => {
  const query = $('ship-search').value.trim().toLowerCase();
  if (!query || !dataset) return;
  const ship = dataset.ships.find(item => item.id.toLowerCase() === query)
    || dataset.ships.find(item => item.id.toLowerCase().includes(query) || item.name.toLowerCase().includes(query));
  if (!ship || !activeMap.locate(ship.id)) message(`Kapal "${$('ship-search').value}" tidak ditemukan.`, true);
  else message(`Menampilkan ${ship.name} (MMSI ${ship.id}).`);
});
$('toggle-tracks').addEventListener('change', event => {
  activeMap?.setLayerVisibility('tracks', event.target.checked);
});
$('toggle-vectors').addEventListener('change', event => activeMap?.setLayerVisibility('vectors', event.target.checked));
$('toggle-risks').addEventListener('change', event => activeMap?.setLayerVisibility('risks', event.target.checked));
$('toggle-heat').addEventListener('change', event => {
  if (!window.L?.heatLayer) {
    message('Library heatmap tidak tersedia. Periksa koneksi internet lalu muat ulang halaman.', true);
    event.target.checked = false;
    return;
  }
  activeMap?.setLayerVisibility('heat', event.target.checked);
});
window.addEventListener('resize', () => activeMap?.resize());
