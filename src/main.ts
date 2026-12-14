import './style.css';
import { Ui } from './ui/ui';

const ui = new Ui(document.getElementById('app')!);
ui.showTitle();
(window as unknown as { holdout: Ui }).holdout = ui;

// Install like an app: cache this build for offline practice runs and quick updates (scripts/sw.js).
if (import.meta.env.PROD && import.meta.env.MODE !== 'artifact' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => { /* no offline copy, that's all */ }); });
}
