const METERS_PER_DEGREE = 111195;
const METERS_PER_NM = 1852;
const RANK = { safe: 0, warn: 1, danger: 2 };

export function analyzePair(a, b, settings) {
  if (!a?.velocity || !b?.velocity) return null;
  const meanLat = (a.lat + b.lat) / 2 * Math.PI / 180;
  const dx = (b.lon - a.lon) * Math.cos(meanLat) * METERS_PER_DEGREE;
  const dy = (b.lat - a.lat) * METERS_PER_DEGREE;
  const distance = Math.hypot(dx, dy);
  const vx = b.velocity[0] - a.velocity[0];
  const vy = b.velocity[1] - a.velocity[1];
  const speedSquared = vx * vx + vy * vy;
  const rawTcpa = speedSquared < 1e-9 ? -1 : -(dx * vx + dy * vy) / speedSquared;
  const tcpa = Math.max(rawTcpa, 0);
  const cpa = tcpa > 0 ? Math.hypot(dx + vx * tcpa, dy + vy * tcpa) : distance;
  const cpaLimit = settings.cpa * METERS_PER_NM;
  const tcpaLimit = settings.tcpa * 60;
  let level = 'safe';
  if (cpa < cpaLimit && tcpa <= tcpaLimit) level = rawTcpa < 0 ? 'warn' : 'danger';
  else if (rawTcpa >= 0 && cpa < cpaLimit * 2 && tcpa <= tcpaLimit * 1.5) level = 'warn';
  return { a, b, distance, cpa, tcpa, rawTcpa, level };
}

export function analyzeEncounters(ships, settings, includeSafe = false) {
  const neighborhood = 30 * METERS_PER_NM;
  const moving = ships.filter(ship => ship.velocity);
  const encounters = [];
  ships.forEach(ship => { ship.level = 'safe'; });

  for (let i = 0; i < moving.length; i++) {
    for (let j = i + 1; j < moving.length; j++) {
      const a = moving[i];
      const b = moving[j];
      if (Math.abs(b.lat - a.lat) * METERS_PER_DEGREE > neighborhood) continue;
      const meanLat = (a.lat + b.lat) / 2 * Math.PI / 180;
      const dx = (b.lon - a.lon) * Math.cos(meanLat) * METERS_PER_DEGREE;
      const dy = (b.lat - a.lat) * METERS_PER_DEGREE;
      if (Math.hypot(dx, dy) > neighborhood) continue;
      const encounter = analyzePair(a, b, settings);
      if (!encounter) continue;
      const { level } = encounter;
      if (level === 'safe' && !includeSafe) continue;
      encounters.push(encounter);
      if (level !== 'safe') {
        if (RANK[level] > RANK[a.level]) a.level = level;
        if (RANK[level] > RANK[b.level]) b.level = level;
      }
    }
  }
  encounters.sort((a, b) => RANK[b.level] - RANK[a.level] || a.tcpa - b.tcpa);
  return encounters;
}

export function projectedPosition(ship, seconds) {
  const latitude = ship.lat + ship.velocity[1] * seconds / METERS_PER_DEGREE;
  const cosine = Math.cos(ship.lat * Math.PI / 180);
  const longitude = ship.lon + ship.velocity[0] * seconds / (METERS_PER_DEGREE * cosine);
  return [latitude, longitude];
}

export function formatTimeToCpa(encounter) {
  if (encounter.rawTcpa < 0) return 'Menjauh';
  const minutes = Math.floor(encounter.tcpa / 60);
  const seconds = Math.round(encounter.tcpa % 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export const metersToNm = meters => meters / METERS_PER_NM;
