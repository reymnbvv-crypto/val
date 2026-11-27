import './styles/main.css';
import { PresentationApp } from './core/PresentationApp';

function requireElement(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`找不到必要掛載節點 #${id}`);
  }
  return el;
}

const app = new PresentationApp({
  appShellEl: requireElement('app'),
  letterboxEl: requireElement('viewport-letterbox'),
  stageEl: requireElement('stage-frame'),
  slideLayerEl: requireElement('slide-layer'),
  transitionLayerEl: requireElement('transition-layer'),
  curtainEl: requireElement('screen-curtain'),
  hudRootEl: requireElement('hud-root'),
});

void app.boot();

// 生產環境自動註冊離線快取 Service Worker（開演前載入過一次，演講途中斷網仍可穩定放映）
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
      // 受限環境（例如 file://）略過 Service Worker 註冊，不影響主播放器運作
    });
  });
}
