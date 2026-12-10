// input.ts — cross-platform input: keyboard + mouse + touch.
import type { InputSample } from '../../../shared/src/types.ts';
import { clampMag } from '../../../shared/src/math.ts';

export interface InputOptions {
  sensitivity: number;
  onLockChange?: (locked: boolean) => void;
  onPing?: (x: number, z: number) => void;
}

export class InputManager {
  private keys = new Set<string>();
  private mouseDX = 0;
  private mouseDY = 0;
  private lockActive = false;
  private shouldFire = false;
  private adsHeld = false;
  private pingQueued = false;
  private el: HTMLElement;
  opts: InputOptions;
  touchMode = false;

  private joy = { id: -1, ox: 0, oy: 0, x: 0, y: 0, active: false };
  private look = { id: -1, x: 0, y: 0, active: false };
  private tFire = false;
  private tAds = false;
  private tJump = false;
  private tCrouch = false;
  private tUse = false;
  private tSprint = false;
  private tThrowOnce = false;
  private joyBase?: HTMLDivElement;
  private joyKnob?: HTMLDivElement;
  private pingFn?: (x: number, z: number) => void;

  constructor(el: HTMLElement, opts: InputOptions) {
    this.el = el;
    this.opts = opts;
    this.touchMode = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    this.pingFn = opts.onPing;
  }

  attach(): void {
    const el = this.el;
    el.addEventListener('keydown', (e) => this.onKey(e, true));
    el.addEventListener('keyup', (e) => this.onKey(e, false));
    el.addEventListener('mousemove', (e) => this.onMouse(e));
    el.addEventListener('mousedown', (e) => this.onMouseBtn(e, true));
    el.addEventListener('mouseup', (e) => this.onMouseBtn(e, false));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      this.lockActive = document.pointerLockElement === el;
      this.opts.onLockChange?.(this.lockActive);
    });
    if (this.touchMode) this.attachTouch(el);
  }

  requestLock(): void {
    (this.el as HTMLElement & { requestPointerLock?: () => void }).requestPointerLock?.();
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    const k = e.code;
    if (down) {
      if (['Space', 'KeyF', 'KeyR', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft'].includes(k)) e.preventDefault();
      if (k === 'Escape') { e.preventDefault(); document.exitPointerLock?.(); }
      if (k === 'KeyQ') { this.keys.add('leanL'); return; }
      if (k === 'KeyE') { this.keys.add('leanR'); return; }
      if (k === 'AltLeft' && this.lockActive) { this.pingQueued = true; return; }
      if (k === 'Digit1') { this.lastSwitch = 0; return; }
      if (k === 'Digit2') { this.lastSwitch = 1; return; }
    } else {
      if (k === 'KeyQ') { this.keys.delete('leanL'); return; }
      if (k === 'KeyE') { this.keys.delete('leanR'); return; }
      if (k === 'AltLeft') this.pingQueued = false;
    }
    if (down) this.keys.add(k);
    else this.keys.delete(k);
  }

  private lastSwitch = -1;
  takeSwitch(): number {
    const s = this.lastSwitch;
    this.lastSwitch = -1;
    return s;
  }

  private onMouse(e: MouseEvent): void {
    if (!this.lockActive) return;
    this.mouseDX += e.movementX;
    this.mouseDY += e.movementY;
  }

  private onMouseBtn(e: MouseEvent, down: boolean): void {
    if (e.button === 0) {
      this.shouldFire = down;
      if (down) this.down = true;
    }
    if (e.button === 2) this.adsHeld = down;
  }

  private down = false;

  private attachTouch(el: HTMLElement): void {
    const style = document.createElement('style');
    style.id = 'zf-touch-style';
    style.textContent = `
      #zf-touch-controls { position:fixed; inset:0; z-index:30; pointer-events:none; touch-action:none; user-select:none; -webkit-user-select:none; }
      #zf-joy-base { position:absolute; width:124px; height:124px; margin:-62px 0 0 -62px; border:2px solid rgba(255,255,255,.42); border-radius:50%; background:rgba(12,18,26,.25); box-shadow:0 2px 12px #0005; display:none; }
      #zf-joy-knob { position:absolute; width:54px; height:54px; left:33px; top:33px; border-radius:50%; background:rgba(225,235,245,.42); border:1px solid #ffffff99; }
      .zf-touch-btn { position:absolute; pointer-events:auto; display:flex; align-items:center; justify-content:center; border:1px solid #ffffff88; border-radius:50%; color:#fff; background:rgba(15,22,30,.58); box-shadow:0 2px 9px #0008; font:700 13px system-ui,sans-serif; text-shadow:0 1px 2px #000; touch-action:none; }
      .zf-touch-btn:active { background:rgba(205,155,65,.82); transform:scale(.94); }
      #zf-fire { width:70px;height:70px;right:20px;bottom:102px;background:rgba(150,45,35,.65);font-size:15px; }
      #zf-ads { width:54px;height:54px;right:100px;bottom:116px; }
      #zf-jump { width:54px;height:54px;right:24px;bottom:188px; }
      #zf-crouch { width:48px;height:48px;right:91px;bottom:190px; }
      #zf-use { width:46px;height:46px;right:158px;bottom:122px; }
      #zf-throw { width:44px;height:44px;right:158px;bottom:180px; }
      #zf-sprint { width:46px;height:46px;left:24px;bottom:22px;border-radius:14px; }
      #zf-slot1 { width:38px;height:38px;right:24px;bottom:270px; }
      #zf-slot2 { width:38px;height:38px;right:72px;bottom:270px; }
      @media (max-width: 430px) {
        #zf-fire { right:12px;bottom:88px; }
        #zf-ads { right:88px;bottom:102px; }
        #zf-jump { right:14px;bottom:168px; }
        #zf-crouch { right:76px;bottom:168px; }
        #zf-use { right:140px;bottom:106px; }
        #zf-throw { right:140px;bottom:160px; }
        #zf-slot1 { right:14px;bottom:242px; }
        #zf-slot2 { right:60px;bottom:242px; }
      }`;
    document.head.appendChild(style);

    const layer = document.createElement('div');
    layer.id = 'zf-touch-controls';
    const base = document.createElement('div');
    base.id = 'zf-joy-base';
    const knob = document.createElement('div');
    knob.id = 'zf-joy-knob';
    base.appendChild(knob);
    layer.appendChild(base);
    this.joyBase = base;
    this.joyKnob = knob;

    const addButton = (id: string, label: string, press: () => void, release: () => void, once = false) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.id = id;
      b.className = 'zf-touch-btn';
      b.textContent = label;
      b.setAttribute('aria-label', label);
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        b.setPointerCapture?.(e.pointerId);
        press();
        if (once) release();
      });
      const end = (e: PointerEvent) => { e.preventDefault(); release(); };
      b.addEventListener('pointerup', end);
      b.addEventListener('pointercancel', end);
      b.addEventListener('lostpointercapture', () => release());
      layer.appendChild(b);
    };

    addButton('zf-fire', 'FIRE', () => { this.tFire = true; }, () => { this.tFire = false; });
    addButton('zf-ads', 'AIM', () => { this.tAds = true; }, () => { this.tAds = false; });
    addButton('zf-jump', 'JUMP', () => { this.tJump = true; }, () => { this.tJump = false; });
    addButton('zf-crouch', 'CROUCH', () => { this.tCrouch = true; }, () => { this.tCrouch = false; });
    addButton('zf-use', 'USE', () => { this.tUse = true; }, () => { this.tUse = false; });
    addButton('zf-throw', 'THROW', () => { this.tThrowOnce = true; }, () => {}, true);
    addButton('zf-sprint', 'RUN', () => { this.tSprint = true; }, () => { this.tSprint = false; });
    addButton('zf-slot1', '1', () => { this.lastSwitch = 0; }, () => {}, true);
    addButton('zf-slot2', '2', () => { this.lastSwitch = 1; }, () => {}, true);
    document.body.appendChild(layer);

    el.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('#zf-ui, #zf-touch-controls')) return;
      if (e.clientX < innerWidth * 0.48 && !this.joy.active && e.clientY > innerHeight * 0.35) {
        this.joy = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY, active: true };
        if (this.joyBase) {
          this.joyBase.style.display = 'block';
          this.joyBase.style.left = `${e.clientX}px`;
          this.joyBase.style.top = `${e.clientY}px`;
        }
        el.setPointerCapture?.(e.pointerId);
      } else if (!this.look.active) {
        this.look = { id: e.pointerId, x: e.clientX, y: e.clientY, active: true };
        el.setPointerCapture?.(e.pointerId);
      }
    });
    el.addEventListener('pointermove', (e) => {
      if (this.joy.active && e.pointerId === this.joy.id) {
        this.joy.x = e.clientX;
        this.joy.y = e.clientY;
        const dx = e.clientX - this.joy.ox;
        const dy = e.clientY - this.joy.oy;
        const len = Math.hypot(dx, dy);
        const scale = len > 46 ? 46 / len : 1;
        if (this.joyKnob) {
          this.joyKnob.style.transform = `translate(${dx * scale}px,${dy * scale}px)`;
        }
      } else if (this.look.active && e.pointerId === this.look.id) {
        this.mouseDX += e.clientX - this.look.x;
        this.mouseDY += e.clientY - this.look.y;
        this.look.x = e.clientX;
        this.look.y = e.clientY;
      }
    });
    const endPointer = (e: PointerEvent) => {
      if (this.joy.active && e.pointerId === this.joy.id) {
        this.joy.active = false;
        this.joy.id = -1;
        if (this.joyBase) this.joyBase.style.display = 'none';
        if (this.joyKnob) this.joyKnob.style.transform = '';
      }
      if (this.look.active && e.pointerId === this.look.id) {
        this.look.active = false;
        this.look.id = -1;
      }
    };
    el.addEventListener('pointerup', endPointer);
    el.addEventListener('pointercancel', endPointer);
  }

  consumeTick(): Omit<InputSample, 'seq'>[] {
    const fire = this.touchMode ? this.tFire : this.shouldFire;
    const ads = this.touchMode ? this.tAds : this.adsHeld;
    const samples: Omit<InputSample, 'seq'>[] = [];
    const k = this.keys;
    let f = 0;
    let s = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) f += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) f -= 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) s -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) s += 1;
    if (this.touchMode && this.joy.active) {
      const dx = this.joy.x - this.joy.ox;
      const dy = this.joy.y - this.joy.oy;
      f = clampMag(-dy / 42, 1);
      s = clampMag(dx / 42, 1);
    }

    const jump = k.has('Space') || (this.touchMode && this.tJump);
    const lean = k.has('leanL') ? -1 : k.has('leanR') ? 1 : 0;
    const sprint = (k.has('ShiftLeft') || (this.touchMode && this.tSprint)) && f > 0;
    const crouch = k.has('KeyC') || (this.touchMode && this.tCrouch);
    const dyaw = clampMag(this.mouseDX * this.opts.sensitivity, 0.5);
    const dpitch = clampMag(this.mouseDY * this.opts.sensitivity, 0.5);
    this.mouseDX = 0;
    this.mouseDY = 0;
    const sw = this.takeSwitch();

    for (let i = 0; i < 8; i++) {
      samples.push({
        mv: { f, s }, dyaw, dpitch, fire, ads,
        sprint: !ads && sprint, crouch, jump: i === 0 && jump, lean,
        switchSlot: i === 0 ? sw : -1,
        use: i === 0 && (k.has('KeyF') || (this.touchMode && this.tUse)),
        throw: i === 0 && (k.has('KeyG') || this.tThrowOnce),
      });
    }
    this.tThrowOnce = false;
    return samples;
  }

  hasPing(): boolean {
    const p = this.pingQueued;
    if (p) this.pingQueued = false;
    return p;
  }

  pollLockClick(): boolean {
    return this.down;
  }
}
