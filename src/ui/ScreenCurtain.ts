import type { CurtainMode } from '../types/presentation';

/**
 * 黑幕（B / .）與白幕（W / ,）獨立遮罩控制器，
 * 讓講者在演講途中能一鍵將投影畫面切換為純黑或純白。
 */
export class ScreenCurtain {
  private readonly el: HTMLElement;
  private mode: CurtainMode = 'none';

  constructor(el: HTMLElement) {
    this.el = el;
    this.syncDom();
  }

  public getMode(): CurtainMode {
    return this.mode;
  }

  public toggle(target: 'black' | 'white'): CurtainMode {
    this.mode = this.mode === target ? 'none' : target;
    this.syncDom();
    return this.mode;
  }

  public clear(): boolean {
    if (this.mode === 'none') return false;
    this.mode = 'none';
    this.syncDom();
    return true;
  }

  private syncDom(): void {
    this.el.dataset.mode = this.mode;
    this.el.setAttribute('aria-hidden', this.mode === 'none' ? 'true' : 'false');
  }
}
