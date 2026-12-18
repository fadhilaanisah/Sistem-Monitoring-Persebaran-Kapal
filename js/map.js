import { projectedPosition, metersToNm } from './cpa-tcpa.js';

const COLORS = { danger: '#ff6670', warn: '#f2bb59', safe: '#55d5bd' };
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

export function createShipMap(element, compact = false) {
  if (!window.L) throw new Error('Leaflet belum tersedia. Periksa koneksi internet lalu muat ulang halaman.');
  const map = window.L.map(element, { zoomControl: true }).setView([-7.15, 112.75], 9);
  const street = window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>', maxZoom: 19
  }).addTo(map);
  if (!compact) {
    const sea = window.L.tileLayer('https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenSeaMap', maxZoom: 18
    }).addTo(map);
    const satellite = window.L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      attribution: 'Tiles &copy; Esri', maxZoom: 18
    });
    window.L.control.layers({ 'Peta jalan (OpenStreetMap)': street, 'Citra satelit (Esri)': satellite }, { 'Tanda laut (OpenSeaMap)': sea }, { collapsed: true }).addTo(map);
  }
  const tracks = window.L.layerGroup().addTo(map);
  const vectors = window.L.layerGroup().addTo(map);
  const riskLines = window.L.layerGroup().addTo(map);
  const markers = window.L.layerGroup().addTo(map);
  const heat = window.L.heatLayer ? window.L.heatLayer([], { radius: 24, blur: 20, maxZoom: 12 }) : null;
  const markerById = new Map();
  const layers = { tracks, vectors, risks: riskLines, markers, heat };
  let ships = [];

  function markerIcon(ship) {
    const color = COLORS[ship.level || 'safe'];
    const moving = ship.velocity && ship.sog >= 0.3 && ship.course !== null;
    const shape = moving
      ? `<g transform="rotate(${ship.course} 11 11)"><path d="M11 2L17 20L11 16L5 20Z" fill="${color}" stroke="#fff" stroke-width="1.3" stroke-linejoin="round"/></g>`
      : `<circle cx="11" cy="11" r="5" fill="${ship.velocity ? color : 'none'}" stroke="${ship.velocity ? '#fff' : color}" stroke-width="1.6"/>`;
    return window.L.divIcon({ className: 'ship-marker', html: `<svg width="22" height="22" viewBox="0 0 22 22">${shape}</svg>`, iconSize: [22, 22], iconAnchor: [11, 11] });
  }

  function popupContent(ship, encounters) {
    const count = encounters.filter(encounter => encounter.a.id === ship.id || encounter.b.id === ship.id).length;
    return `<div class="ship-popup"><b>${escapeHtml(ship.name)}</b><br>MMSI ${escapeHtml(ship.id)}${ship.type ? `<br>Tipe ${escapeHtml(ship.type)}` : ''}<br>Posisi ${ship.lat.toFixed(5)}, ${ship.lon.toFixed(5)}<br>SOG ${ship.sog ?? '—'} kn · COG ${ship.course === null ? '—' : `${Math.round(ship.course)}°`}${ship.velocity ? '' : '<br><i>Vektor gerak tidak tersedia</i>'}<br>Pasangan berisiko: ${count}<br><a href="detail-kapal.html?mmsi=${encodeURIComponent(ship.id)}">Buka detail kapal →</a></div>`;
  }

  function render(datasetShips, encounters, options = {}) {
    ships = datasetShips;
    [tracks, vectors, riskLines, markers].forEach(layer => layer.clearLayers());
    markerById.clear();
    if (heat) heat.setLatLngs(ships.map(ship => [ship.lat, ship.lon, 0.65]));
    const risky = new Set();
    const riskyEncounters = encounters.filter(encounter => encounter.level !== 'safe');
    riskyEncounters.forEach(encounter => {
      risky.add(encounter.a.id);
      risky.add(encounter.b.id);
      window.L.polyline([[encounter.a.lat, encounter.a.lon], [encounter.b.lat, encounter.b.lon]], {
        color: COLORS[encounter.level], weight: encounter.level === 'danger' ? 2.2 : 1.4, dashArray: '4 6'
      }).addTo(riskLines);
    });
    ships.forEach(ship => {
      if (ship.track.length > 1) window.L.polyline(ship.track.map(point => [point.lat, point.lon]), {
        color: '#78a3ad', weight: 1.4, opacity: 0.65
      }).addTo(tracks);
      if (risky.has(ship.id) && ship.velocity) {
        const predicted = projectedPosition(ship, options.tcpaSeconds || 1200);
        window.L.polyline([[ship.lat, ship.lon], predicted], {
          color: COLORS[ship.level], weight: 1.6, opacity: 0.85, dashArray: '6 5'
        }).addTo(vectors);
      }
      const marker = window.L.marker([ship.lat, ship.lon], { icon: markerIcon(ship), zIndexOffset: ship.level === 'danger' ? 1000 : ship.level === 'warn' ? 500 : 0 })
        .bindPopup(popupContent(ship, riskyEncounters))
        .addTo(markers);
      markerById.set(ship.id, marker);
    });
    if (ships.length && options.fit) fitShips();
  }

  function fitShips() {
    if (!ships.length) return;
    map.fitBounds(ships.map(ship => [ship.lat, ship.lon]), { padding: [35, 35], maxZoom: 12 });
  }

  function updatePlayback(timestamp) {
    ships.forEach(ship => {
      const marker = markerById.get(ship.id);
      if (!marker || !ship.track.length) return;
      const point = ship.track.reduce((previous, current) => {
        if (current.time === null || current.time > timestamp) return previous;
        return !previous || current.time > previous.time ? current : previous;
      }, null);
      if (point) marker.setLatLng([point.lat, point.lon]);
    });
  }

  function locate(id) {
    const ship = ships.find(item => item.id === id);
    const marker = markerById.get(id);
    if (!ship || !marker) return false;
    map.setView(marker.getLatLng(), Math.max(map.getZoom(), 12));
    marker.openPopup();
    return true;
  }

  function resize() {
    setTimeout(() => map.invalidateSize(), 100);
  }
  function setLayerVisibility(name, visible) {
    const layer = layers[name];
    if (!layer) return;
    if (visible && !map.hasLayer(layer)) layer.addTo(map);
    if (!visible && map.hasLayer(layer)) map.removeLayer(layer);
  }
  if (compact) setTimeout(() => map.invalidateSize(), 150);
  return { map, render, fitShips, updatePlayback, locate, resize, setLayerVisibility, metersToNm };
}
