import type { SlideDescriptor } from '../types/presentation';
import '../styles/image-guide.css';

interface GuideActions {
  goTo(index: number): void;
  fullscreen(): void;
  settings(): void;
  blocked(): boolean;
}

function button(text: string, title: string, action: () => void): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = text;
  el.title = title;
  el.setAttribute('aria-label', title);
  el.onclick = () => { el.blur(); action(); };
  return el;
}

const pageNumber = (n: number) => String(n).padStart(2, '0');

/** 只有使用 guide 的圖片簡報才掛載。圖面檢視使用原圖，避免放大 GPU 的縮圖。 */
export class ImageGuide {
  private readonly bar = document.createElement('nav');
  private readonly dialog = document.createElement('dialog');
  private readonly title = document.createElement('span');
  private readonly counter = button('', '投影片總覽', () => this.overview());
  private readonly prev = button('‹', '上一頁', () => this.actions.goTo(this.index - 1));
  private readonly next = button('›', '下一頁', () => this.actions.goTo(this.index + 1));
  private readonly fullscreen = button('全螢幕', '切換全螢幕 (F)', () => this.actions.fullscreen());
  private readonly originalTitle = document.title;
  private index = 0;
  private resize?: ResizeObserver;

  constructor(
    private readonly shell: HTMLElement,
    private readonly slides: SlideDescriptor[],
    private readonly actions: GuideActions,
    deckTitle: string,
  ) {
    document.title = deckTitle;
    this.bar.className = 'guide-bar';
    this.bar.setAttribute('aria-label', '投影片導覽');
    this.title.className = 'guide-topic';
    this.title.setAttribute('aria-live', 'polite');
    const group = (...children: HTMLElement[]) => {
      const row = document.createElement('div');
      row.append(...children);
      this.bar.append(row);
    };
    this.counter.className = 'guide-counter';
    group(button('總覽', '投影片總覽 (G)', () => this.overview()), this.title);
    group(this.prev, this.counter, this.next);
    group(
      button('放大', '放大圖面 (Z)', () => this.detail()),
      button('設定', '放映設定 (H)', () => this.actions.settings()),
      this.fullscreen,
    );
    this.dialog.className = 'guide-dialog';
    this.dialog.onclick = (e) => { if (e.target === this.dialog) this.dialog.close(); };
    this.dialog.onclose = () => {
      if (this.dialog.open) return;
      this.resize?.disconnect();
      this.dialog.replaceChildren();
    };
    this.shell.append(this.bar, this.dialog);
    this.shell.classList.add('with-guide');
    document.addEventListener('keydown', this.keydown);
    document.addEventListener('fullscreenchange', this.refreshFullscreen);
    this.refreshFullscreen();
  }

  get isOpen(): boolean { return this.dialog.open; }

  close(): boolean {
    if (!this.dialog.open) return false;
    this.dialog.close();
    return true;
  }

  dispose(): void {
    this.resize?.disconnect();
    this.close();
    this.dialog.remove();
    this.bar.remove();
    this.shell.classList.remove('with-guide');
    document.title = this.originalTitle;
    document.removeEventListener('keydown', this.keydown);
    document.removeEventListener('fullscreenchange', this.refreshFullscreen);
  }

  private readonly refreshFullscreen = (): void => {
    this.fullscreen.textContent = document.fullscreenElement ? '退出全螢幕' : '全螢幕';
  };

  private readonly keydown = (e: KeyboardEvent): void => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || this.actions.blocked()) return;
    if (e.code === 'KeyZ') this.detail();
    if (e.code === 'KeyG') this.overview();
  };

  public select(index: number): void {
    this.index = index;
    this.prev.disabled = index === 0;
    this.next.disabled = index === this.slides.length - 1;
    this.counter.textContent = pageNumber(index + 1) + ' / ' + pageNumber(this.slides.length);
    this.title.textContent = this.slides[index].title ?? '';
    this.bar.style.setProperty('--read', ((index + 1) * 100 / this.slides.length) + '%');
  }

  public attachLinks(layer: HTMLElement): void {
    const slide = this.slides[this.index];
    layer.firstElementChild?.setAttribute('aria-label', slide.title ?? '');
    for (const link of slide.guide?.links ?? []) {
      const [x, y, w, h] = link.box;
      const target = button('', link.label + '（第 ' + link.page + ' 頁）', () => this.actions.goTo(link.page - 1));
      target.className = 'guide-link';
      Object.assign(target.style, { left: x + '%', top: y + '%', width: w + '%', height: h + '%' });
      layer.append(target);
    }
  }

  private open(label: string, content: HTMLElement, controls?: HTMLElement): void {
    this.resize?.disconnect();
    const heading = document.createElement('header');
    const title = document.createElement('strong');
    title.textContent = label;
    heading.append(title, button('關閉', '關閉 (Esc)', () => this.close()));
    this.dialog.setAttribute('aria-label', label);
    this.dialog.classList.toggle('is-detail', !!controls);
    this.dialog.replaceChildren(heading, content);
    if (controls) this.dialog.append(controls);
    this.dialog.showModal();
  }

  private overview(): void {
    const grid = document.createElement('div');
    grid.className = 'guide-grid';
    this.slides.forEach((slide, i) => {
      const label = pageNumber(i + 1) + '　' + slide.title;
      const tile = button(label, label, () => {
        this.close();
        this.actions.goTo(i);
      });
      const img = new Image();
      img.alt = '';
      img.src = slide.src!;
      tile.prepend(img);
      if (i === this.index) tile.setAttribute('aria-current', 'page');
      grid.append(tile);
    });
    this.open('投影片總覽', grid);
    grid.children[this.index].scrollIntoView({ block: 'nearest' });
  }

  private detail(): void {
    const slide = this.slides[this.index];
    const frame = document.createElement('div');
    frame.className = 'guide-scroller';
    const img = new Image();
    img.alt = slide.title ?? '';
    img.src = slide.src!;
    img.draggable = false;
    frame.append(img);
    const controls = document.createElement('footer');
    const scaleLabel = button('', '顯示整頁', () => fit([0, 0, 100, 100]));
    const less = button('−', '縮小', () => changeScale(1 / 1.4));
    const more = button('＋', '放大', () => changeScale(1.4));
    const regions = document.createElement('div');
    const sizes = document.createElement('div');
    sizes.append(less, scaleLabel, more);
    controls.append(regions, sizes);
    let scale = 1;
    let focus: number[] | undefined;

    // 將整張圖或指定矩形置中。直式手機與寬螢幕採用同一組百分比座標。
    const position = (ratio: number, x: number, y: number) => {
      const w = frame.clientWidth;
      const h = frame.clientHeight;
      scale = Math.max(1, Math.min(8, ratio));
      const width = Math.min(w, h * 16 / 9) * scale;
      img.style.width = width + 'px';
      frame.scrollLeft = width * x - w / 2;
      frame.scrollTop = width * 9 / 16 * y - h / 2;
      scaleLabel.textContent = Math.round(scale * 100) + '%';
      less.disabled = scale <= 1;
      more.disabled = scale >= 8;
    };
    const fit = (box: number[]) => {
      focus = box;
      const [x, y, w, h] = box;
      const base = Math.min(frame.clientWidth, frame.clientHeight*16/9);
      const z = Math.min(frame.clientWidth * 100 / w, frame.clientHeight * 16 / 9 * 100 / h) / base;
      position(z, (x + w / 2) / 100, (y + h / 2) / 100);
      Array.from(regions.children).forEach((el, i) =>
        el.setAttribute('aria-pressed', String(slide.guide?.focus?.[i]?.box === box)));
    };
    const changeScale = (factor: number) => {
      focus = undefined;
      for (const el of regions.children) el.setAttribute('aria-pressed','false');
      position(
        scale * factor,
        (frame.scrollLeft + frame.clientWidth / 2) / frame.scrollWidth,
        (frame.scrollTop + frame.clientHeight / 2) / frame.scrollHeight,
      );
    };
    for (const region of slide.guide?.focus ?? []) {
      regions.append(button(region.label, region.label, () => fit(region.box)));
    }
    this.open(pageNumber(this.index + 1) + '　' + slide.title, frame, controls);
    const first = slide.guide?.focus?.[0];
    if (first) fit(first.box);
    else position(2, .5, .5);
    this.resize = new ResizeObserver(() => {
      if (!frame.clientWidth) return;
      if (focus) fit(focus);
      else changeScale(1);
    });
    this.resize.observe(frame);
    // 手機用原生捲動拖移；桌機可按住滑鼠拖曳或用滾輪平移。
    frame.onpointerdown = (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      frame.setPointerCapture(e.pointerId);
      const x = frame.scrollLeft + e.clientX, y = frame.scrollTop + e.clientY;
      frame.onpointermove = (drag) => {
        frame.scrollLeft = x - drag.clientX;
        frame.scrollTop = y - drag.clientY;
      };
      frame.onlostpointercapture = () => { frame.onpointermove = null; };
    };
  }
}
