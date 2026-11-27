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
