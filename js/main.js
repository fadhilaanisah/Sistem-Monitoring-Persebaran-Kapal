import { loadDataset } from './store.js';

const MENU = [
  { id: 'dashboard', label: 'Dashboard', icon: '⌂', href: 'index.html' },
  { id: 'monitoring', label: 'Monitoring Kapal', icon: '⌖', href: 'pages/monitoring.html' },
  { id: 'data', label: 'Data AIS', icon: '▤', href: 'pages/data-ais.html' },
  { id: 'risk', label: 'Analisis Risiko', icon: '◉', href: 'pages/analisis-risiko.html' },
  { id: 'detail', label: 'Detail Kapal', icon: '船', href: 'pages/detail-kapal.html' },
  { id: 'docs', label: 'Dokumentasi', icon: '▧', href: 'pages/dokumentasi.html' }
];

export function initNavigation() {
  const sidebar = document.getElementById('sidebar');
  if (!sidebar) return;
  const isPage = location.pathname.toLowerCase().split('/').includes('pages');
  sidebar.innerHTML = `
    <a class="brand" href="${isPage ? '../index.html' : 'index.html'}"><span class="brand-mark">船</span><span class="brand-name">AIS Monitor<small>MARITIME INTELLIGENCE</small></span></a>
    <p class="nav-label">MENU UTAMA</p>
    <nav class="side-nav" aria-label="Navigasi utama">${MENU.map(item => {
      const href = isPage ? (item.href.startsWith('pages/') ? item.href.slice(6) : `../${item.href}`) : item.href;
      const active = document.body.dataset.page === item.id ? ' active' : '';
      return `<a class="${active.trim()}" href="${href}"${active ? ' aria-current="page"' : ''}><span class="nav-icon" aria-hidden="true">${item.icon}</span><span>${item.label}</span></a>`;
    }).join('')}</nav>
    <div class="side-bottom"><strong>Dataset lokal</strong><span>Data tersimpan hanya di browser ini.</span><div class="data-state"><i id="nav-status-dot" class="status-dot offline"></i><span id="nav-dataset-status">Memeriksa dataset…</span></div></div>`;
  loadDataset().then(dataset => {
    const status = document.getElementById('nav-dataset-status');
    const dot = document.getElementById('nav-status-dot');
    if (status) status.textContent = dataset ? `${dataset.meta.uniqueCount} kapal tersedia` : 'Belum ada dataset';
    if (dot && dataset) dot.classList.remove('offline');
  }).catch(error => {
    const status = document.getElementById('nav-dataset-status');
    if (status) status.textContent = 'Penyimpanan tidak tersedia';
    console.error('Gagal memeriksa dataset IndexedDB:', error);
  });
}

initNavigation();
