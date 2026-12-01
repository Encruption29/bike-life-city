import type { DialogViewModel } from '../systems/AISystem';

export interface DialogUiCallbacks {
  onNext: () => void;
  onClose: () => void;
  onVendorSnack: () => void;
}

export class DialogUi {
  private container: HTMLDivElement;
  private npcNameEl: HTMLSpanElement;
  private badgeEl: HTMLSpanElement;
  private pageEl: HTMLSpanElement;
  private textEl: HTMLParagraphElement;
  private snackBtn: HTMLButtonElement;
  private nextBtn: HTMLButtonElement;
  private closeBtn: HTMLButtonElement;
  private npcCountPill: HTMLDivElement;

  constructor(callbacks: DialogUiCallbacks) {
    this.container = document.createElement('div');
    this.container.id = 'npc-dialog-box';
    this.container.innerHTML = `
      <div class="npc-dialog-header">
        <div>
          <span id="npc-dialog-name" class="npc-dialog-name">Warga Kota</span>
          <span id="npc-dialog-badge" class="npc-dialog-badge">Warga Ramah</span>
        </div>
        <span id="npc-dialog-page" class="npc-dialog-page">1/2</span>
      </div>
      <p id="npc-dialog-text" class="npc-dialog-text"></p>
      <div class="npc-dialog-actions">
        <button id="npc-btn-snack" class="npc-btn npc-btn-snack" type="button">
          [1] Cicipi Es Teh & Gorengan (+18% Kenyang, +22% Hidrasi)
        </button>
        <div class="npc-dialog-nav">
          <button id="npc-btn-next" class="npc-btn npc-btn-primary" type="button">
            [E] Lanjut
          </button>
          <button id="npc-btn-close" class="npc-btn npc-btn-secondary" type="button">
            [X] Tutup
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(this.container);

    this.npcCountPill = document.createElement('div');
    this.npcCountPill.id = 'npc-status-pill';
    this.npcCountPill.textContent = 'NPC Aktif: 0 • M6';
    document.body.appendChild(this.npcCountPill);

    this.npcNameEl = this.container.querySelector('#npc-dialog-name')!;
    this.badgeEl = this.container.querySelector('#npc-dialog-badge')!;
    this.pageEl = this.container.querySelector('#npc-dialog-page')!;
    this.textEl = this.container.querySelector('#npc-dialog-text')!;
    this.snackBtn = this.container.querySelector('#npc-btn-snack')!;
    this.nextBtn = this.container.querySelector('#npc-btn-next')!;
    this.closeBtn = this.container.querySelector('#npc-btn-close')!;

    this.nextBtn.addEventListener('click', () => callbacks.onNext());
    this.closeBtn.addEventListener('click', () => callbacks.onClose());
    this.snackBtn.addEventListener('click', () => callbacks.onVendorSnack());
  }

  public update(vm: DialogViewModel | null, activeNpcCount: number): void {
    this.npcCountPill.textContent = `NPC Aktif: ${activeNpcCount} • M6`;

    if (!vm) {
      this.container.classList.remove('visible');
      return;
    }

    this.container.classList.add('visible');
    this.npcNameEl.textContent = vm.npcName;
    this.badgeEl.textContent = vm.archetypeLabel;
    this.badgeEl.className = `npc-dialog-badge type-${vm.archetype}`;
    this.pageEl.textContent = `${vm.lineNumber}/${vm.totalLines}`;
    this.textEl.textContent = `"${vm.line}"`;

    this.snackBtn.style.display = vm.canReceiveVendorSnack
      ? 'inline-flex'
      : 'none';
    this.nextBtn.textContent = vm.hasNext ? '[E] Lanjut' : '[E] Selesai';
  }
}
