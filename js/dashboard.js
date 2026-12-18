import { initNavigation } from './main.js';
import { loadDataset, getSettings } from './store.js';
import { analyzeEncounters, formatTimeToCpa, metersToNm } from './cpa-tcpa.js';
import { createShipMap } from './map.js';

const $ = id => document.getElementById(id);
initNavigation();
try {
  const dataset = await loadDataset();
  if (!dataset) {
    $('dataset-status').textContent = 'Unggah CSV atau muat simulasi untuk memulai';
    $('source-name').textContent = 'Belum ada dataset';
    if (window.L) {
      const miniMap = createShipMap('mini-map', true);
      miniMap.map.setView([-7.15, 112.75], 8);
    }
  } else {
    const encounters = analyzeEncounters(dataset.ships, getSettings(), true);
    const danger = encounters.filter(item => item.level === 'danger');
    const warning = encounters.filter(item => item.level === 'warn');
    const safe = encounters.filter(item => item.level === 'safe').length;
    $('ship-count').textContent = dataset.meta.uniqueCount;
    $('danger-count').textContent = danger.length;
    $('warning-count').textContent = warning.length;
    $('source-name').textContent = `${dataset.meta.source === 'simulation' ? 'Simulasi' : 'AIS diunggah'} · ${dataset.meta.fileName}`;
    $('dataset-status').textContent = `${dataset.meta.validCount} baris valid · ${dataset.meta.invalidCount} tidak valid`;
    $('time-range').textContent = dataset.meta.minTime !== null && dataset.meta.maxTime !== null
      ? `${new Date(dataset.meta.minTime).toLocaleDateString('id-ID')} – ${new Date(dataset.meta.maxTime).toLocaleDateString('id-ID')}` : 'Tidak tersedia';
    $('danger-total').textContent = danger.length;
    $('warning-total').textContent = warning.length;
    $('safe-total').textContent = safe;
    const max = Math.max(danger.length, warning.length, safe, 1);
    $('danger-bar').style.width = `${danger.length / max * 100}%`;
    $('warning-bar').style.width = `${warning.length / max * 100}%`;
    $('safe-bar').style.width = `${safe / max * 100}%`;
    $('top-risk').innerHTML = encounters.filter(item => item.level !== 'safe').slice(0, 3).map(item => `<a href="pages/analisis-risiko.html"><span class="badge ${item.level === 'danger' ? 'badge-danger' : 'badge-warn'}">${item.level === 'danger' ? 'BAHAYA' : 'WASPADA'}</span> &nbsp;${item.a.name} — ${item.b.name} · CPA ${metersToNm(item.cpa).toFixed(2)} NM / TCPA ${formatTimeToCpa(item)}</a>`).join('')
      || '<span class="empty-state">Tidak ada pasangan dalam ambang risiko saat ini.</span>';
    if (window.L) {
      const miniMap = createShipMap('mini-map', true);
      miniMap.render(dataset.ships, encounters);
      if (dataset.ships.length) miniMap.fitShips();
    }
    const bounds = dataset.ships.reduce((result, ship) => ({
      minLat: Math.min(result.minLat, ship.lat), maxLat: Math.max(result.maxLat, ship.lat),
      minLon: Math.min(result.minLon, ship.lon), maxLon: Math.max(result.maxLon, ship.lon)
    }), { minLat: Infinity, maxLat: -Infinity, minLon: Infinity, maxLon: -Infinity });
    $('location-summary').textContent = `Area data: ${bounds.minLat.toFixed(3)}°–${bounds.maxLat.toFixed(3)}° lintang, ${bounds.minLon.toFixed(3)}°–${bounds.maxLon.toFixed(3)}° bujur`;
  }
} catch (error) {
  $('dataset-status').textContent = `Gagal membaca dataset: ${error.message}`;
  console.error('Gagal menyiapkan ringkasan dashboard:', error);
}
