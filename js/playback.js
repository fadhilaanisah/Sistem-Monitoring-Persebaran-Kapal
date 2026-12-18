export function setupPlayback(ships, onChange) {
  const range = document.getElementById('playback-range');
  const toggle = document.getElementById('playback-toggle');
  const label = document.getElementById('playback-time');
  const times = Array.from(new Set(ships.flatMap(ship => ship.track.map(point => point.time).filter(time => time !== null)))).sort((a, b) => a - b);
  if (!range || !toggle || !label) return () => {};
  if (!times.length) {
    range.disabled = true;
    toggle.disabled = true;
    label.textContent = 'Waktu tidak tersedia';
    return () => {};
  }
  let timer = null;
  range.max = String(times.length - 1);
  range.value = String(times.length - 1);
  toggle.disabled = times.length < 2;
  const update = () => {
    const time = times[Number(range.value)];
    onChange(time);
    label.textContent = new Date(time).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' });
  };
  range.addEventListener('input', update);
  toggle.addEventListener('click', () => {
    if (timer) {
      clearInterval(timer);
      timer = null;
      toggle.textContent = 'Putar jejak';
      return;
    }
    if (+range.value >= times.length - 1) range.value = '0';
    toggle.textContent = 'Jeda playback';
    timer = setInterval(() => {
      if (+range.value >= times.length - 1) {
        clearInterval(timer);
        timer = null;
        toggle.textContent = 'Putar jejak';
        return;
      }
      range.value = String(+range.value + 1);
      update();
    }, 650);
  });
  update();
  return () => {
    if (timer) clearInterval(timer);
  };
}
