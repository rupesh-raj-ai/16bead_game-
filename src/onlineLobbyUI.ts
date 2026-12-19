import type { RelayState } from './mqttRelay';
import { buildInviteLink, extractRoomCode } from './online';
import type { GroupTable, OnlineLobbyTab, OnlineStatus } from './types';

export interface OnlineLobbyHandlers {
  onQuickMatch: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onCreateGroupTable: () => void;
  onJoinGroupTable: (tableId: string) => void;
  onAutoPair: () => void;
  onNicknameChange: (name: string) => void;
  onToggleTurns: () => void;
  onPracticeBot: () => void;
  onCancelWait: () => void;
  onClose: () => void;
}

export class OnlineLobbyUI {
  private root: HTMLElement | null;
  private handlers: OnlineLobbyHandlers;
  private visible = false;
  private activeTab: OnlineLobbyTab = 'private';
  private status: OnlineStatus = 'idle';
  private relayState: RelayState = 'disconnected';
  private roomCode: string | null = null;
  private tableNumber: number | null = null;
  private message = '';
  private turnsEnabled = true;
  private nickname = 'Player';
  private groupTables: GroupTable[] = [];
  private copyFeedbackTimer: number | null = null;
  private copiedKind: 'code' | 'link' | 'invite' | null = null;
  private pendingAutoCopy: 'code' | 'link' | null = null;
  private openedAt = 0;
  private slowRelay = false;
  private slowRelayTimer: number | null = null;

  constructor(handlers: OnlineLobbyHandlers) {
    this.handlers = handlers;
    this.root = this.ensureRoot();
  }

  private ensureRoot(): HTMLElement | null {
    if (this.root && document.body.contains(this.root)) {
      return this.root;
    }
    let el = document.getElementById('online-lobby-root');
    if (!el) {
      el = document.createElement('div');
      el.id = 'online-lobby-root';
      el.setAttribute('aria-hidden', 'true');
      const host = document.getElementById('game-root') ?? document.body;
      host.appendChild(el);
    }
    this.root = el;
    return el;
  }

  public isOpen(): boolean {
    return this.visible;
  }

  public getActiveTab(): OnlineLobbyTab {
    return this.activeTab;
  }

  public show(
    status: OnlineStatus,
    roomCode: string | null,
    message = '',
    turnsEnabled = true,
    nickname = 'Player',
    groupTables: GroupTable[] = [],
    tab: OnlineLobbyTab = 'private',
    tableNumber: number | null = null
  ): void {
    this.visible = true;
    this.openedAt = performance.now();
    this.status = status;
    this.roomCode = roomCode;
    this.tableNumber = tableNumber;
    this.message = message;
    this.turnsEnabled = turnsEnabled;
    this.nickname = nickname;
    this.groupTables = groupTables;
    this.activeTab = tab;
    this.copiedKind = null;
    this.slowRelay = false;
    this.clearSlowRelayTimer();
    this.render();
  }

  private clearSlowRelayTimer(): void {
    if (this.slowRelayTimer !== null) {
      window.clearTimeout(this.slowRelayTimer);
      this.slowRelayTimer = null;
    }
  }

  public setRelayState(relayState: RelayState): void {
    const previous = this.relayState;
    this.relayState = relayState;
    if (relayState === 'connected') {
      this.clearSlowRelayTimer();
      if (this.slowRelay) {
        this.slowRelay = false;
        if (this.visible) this.render();
      }
    } else if (relayState === 'connecting' && !this.slowRelay && this.slowRelayTimer === null) {
      // The free server sleeps when nobody plays; the first match after a quiet
      // spell can take up to a minute to wake it, so say so instead of spinning.
      this.slowRelayTimer = window.setTimeout(() => {
        this.slowRelayTimer = null;
        if (this.relayState !== 'connected') {
          this.slowRelay = true;
          if (this.visible) this.render();
        }
      }, 4000);
    }
    if (previous !== relayState && this.visible && (this.status === 'waiting_room' || this.status === 'joining')) {
      this.render();
    }
  }

  private relayConnectingLabel(): string {
    return this.slowRelay
      ? 'Waking the game server · first match after a quiet spell can take up to a minute'
      : 'Connecting Online Relay…';
  }

  public update(
    status: OnlineStatus,
    roomCode: string | null,
    message = '',
    turnsEnabled?: boolean,
    tableNumber?: number | null
  ): void {
    this.status = status;
    this.roomCode = roomCode;
    this.message = message;
    if (turnsEnabled !== undefined) {
      this.turnsEnabled = turnsEnabled;
    }
    if (tableNumber !== undefined) {
      this.tableNumber = tableNumber;
    }
    if (status === 'waiting_room' && roomCode && this.pendingAutoCopy) {
      const kind = this.pendingAutoCopy;
      this.pendingAutoCopy = null;
      const text = kind === 'link' ? buildInviteLink(roomCode) : roomCode;
      this.copyTextToClipboard(text, kind);
      return;
    }
    if (this.visible) {
      this.render();
    }
  }

  public updateGroupTables(tables: GroupTable[]): void {
    this.groupTables = tables;
    if (!this.visible || this.activeTab !== 'group' || this.status !== 'idle') {
      return;
    }
    // Update only the tables list and count pill so we don't disrupt typing in the nickname input
    const listEl = this.root?.querySelector<HTMLElement>('#lobby-tables-list');
    const summaryEl = this.root?.querySelector<HTMLElement>('#lobby-group-summary');
    if (listEl && summaryEl) {
      summaryEl.textContent = this.buildGroupSummaryText();
      listEl.innerHTML = this.renderGroupTableRowsHtml();
      this.bindTableJoinButtons(listEl);
    } else {
      this.render();
    }
  }

  public setNickname(name: string): void {
    this.nickname = name;
  }

  public setTurnsEnabled(turnsEnabled: boolean): void {
    this.turnsEnabled = turnsEnabled;
    if (this.visible) {
      this.render();
    }
  }

  public hide(): void {
    this.visible = false;
    if (this.copyFeedbackTimer !== null) {
      window.clearTimeout(this.copyFeedbackTimer);
      this.copyFeedbackTimer = null;
    }
    const root = this.ensureRoot();
    if (root) {
      root.innerHTML = '';
      root.classList.remove('is-open');
      root.style.display = 'none';
      root.setAttribute('aria-hidden', 'true');
    }
  }

  public destroy(): void {
    this.hide();
  }

  private guardOpenClick(fn: () => void): void {
    if (performance.now() - this.openedAt < 200) return;
    fn();
  }

  private buildGroupSummaryText(): string {
    const tableCount = this.groupTables.length;
    let seated = 0;
    let openTables = 0;
    for (const t of this.groupTables) {
      seated += t.guest ? 2 : 1;
      if (t.status === 'waiting' && !t.guest) openTables++;
    }
    const onlineCount = Math.max(seated + 1, 2);
    return `${onlineCount} Online · ${tableCount} Tables (${openTables} Open)`;
  }

  private renderGroupTableRowsHtml(): string {
    if (this.groupTables.length === 0) {
      return `<div class="lobby-empty-tables">No active tables yet. Create a table or tap Auto-Pair.</div>`;
    }

    return this.groupTables
      .map((t) => {
        const isOpen = t.status === 'waiting' && !t.guest;
        const modeChip = t.turnsEnabled ? 'Standard' : 'Free Play';
        const statusBadge = isOpen
          ? `<span class="lobby-badge-ready">1/2 Open</span>`
          : `<span class="lobby-badge-playing">2/2 Playing</span>`;
        const p1Name = this.escapeHtml(t.host.name);
        const p2Name = t.guest ? this.escapeHtml(t.guest.name) : 'Waiting for 1 more…';
        const seat2Class = t.guest ? 'lobby-seat-filled' : 'lobby-seat-open';
        const actionHtml = isOpen
          ? `<button type="button" class="lobby-btn lobby-btn-accent lobby-table-join-btn" data-table-id="${this.escapeHtml(t.id)}">Join</button>`
          : `<span class="lobby-table-full-pill">Full</span>`;

        return `
          <div class="lobby-table-row ${isOpen ? 'is-open-seat' : 'is-full'}">
            <div class="lobby-table-info">
              <div class="lobby-table-top">
                <span class="lobby-table-name">Table ${t.tableNumber}</span>
                <span class="lobby-mode-chip">${modeChip}</span>
                ${statusBadge}
              </div>
              <div class="lobby-table-seats">
                <span class="lobby-seat-filled">● ${p1Name}</span>
                <span class="lobby-seat-vs">vs</span>
                <span class="${seat2Class}">● ${p2Name}</span>
              </div>
            </div>
            <div class="lobby-table-action">
              ${actionHtml}
            </div>
          </div>
        `;
      })
      .join('');
  }

  private bindTableJoinButtons(scope: HTMLElement): void {
    const buttons = scope.querySelectorAll<HTMLButtonElement>('.lobby-table-join-btn');
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const tableId = btn.dataset.tableId;
        if (!tableId) return;
        this.guardOpenClick(() => this.handlers.onJoinGroupTable(tableId));
      });
    });
  }

  private render(): void {
    const root = this.ensureRoot();
    if (!root) return;

    root.classList.add('is-open');
    root.style.display = 'flex';
    root.setAttribute('aria-hidden', 'false');

    const turnsBtnClass = this.turnsEnabled ? 'lobby-btn-secondary' : 'lobby-btn-accent';
    const turnsBtnLabel = this.turnsEnabled
      ? 'Turn Order: Standard'
      : 'Turn Order: Free Play';

    if (this.status === 'waiting_room' && this.roomCode) {
      const spacedCode = this.roomCode.split('').join(' ');
      const inviteLink = buildInviteLink(this.roomCode);
      const heading =
        this.tableNumber !== null ? `Table ${this.tableNumber} Open` : 'Room Created';
      const subtitle =
        this.tableNumber !== null
          ? 'Visible in Group Tables · or share code / link'
          : 'Send this code or invite link to Player 2';
      const relayPillHtml =
        this.relayState === 'connected'
          ? `<div class="lobby-status-pill"><span class="lobby-relay-dot"></span><span>Online Relay Connected</span></div>`
          : `<div class="lobby-status-pill"><span class="lobby-pulse-dot"></span><span>${this.escapeHtml(this.relayConnectingLabel())}</span></div>`;

      root.innerHTML = `
        <div class="lobby-card" role="dialog" aria-label="${this.escapeHtml(heading)}">
          <div class="lobby-header">
            <h2 class="lobby-title">${this.escapeHtml(heading)}</h2>
            <p class="lobby-subtitle">${this.escapeHtml(subtitle)}</p>
          </div>
          ${relayPillHtml}
          <div class="lobby-code-box">
            <div class="lobby-code-label">ROOM CODE</div>
            <span class="lobby-code-text">${spacedCode}</span>
          </div>
          <div class="lobby-link-box">
            <div class="lobby-code-label">INVITE LINK</div>
            <span class="lobby-link-text">${this.escapeHtml(inviteLink)}</span>
          </div>
          <div class="lobby-two-col">
            <button type="button" class="lobby-btn lobby-btn-primary lobby-btn-compact" id="lobby-btn-copy-code">
              ${this.copiedKind === 'code' ? 'Code Copied!' : 'Copy Code'}
            </button>
            <button type="button" class="lobby-btn lobby-btn-secondary lobby-btn-compact" id="lobby-btn-copy-link">
              ${this.copiedKind === 'link' ? 'Link Copied!' : 'Copy Link'}
            </button>
          </div>
          <button type="button" class="lobby-btn lobby-btn-accent lobby-btn-compact" id="lobby-btn-share-invite">
            ${this.copiedKind === 'invite' ? 'Invite Copied!' : 'Send Invite (Share)'}
          </button>
          <div class="lobby-players-list">
            <div class="lobby-player-row">
              <span class="lobby-player-name">${this.escapeHtml(this.nickname)} (Ivory)</span>
              <span class="lobby-badge-ready">Ready</span>
            </div>
            <div class="lobby-player-row">
              <span class="lobby-player-name">Player 2 (Crimson)</span>
              <span class="lobby-badge-waiting"><span class="lobby-pulse-dot"></span>Waiting…</span>
            </div>
          </div>
          <button type="button" class="lobby-btn ${turnsBtnClass} lobby-btn-compact" id="lobby-btn-turns">
            ${turnsBtnLabel}
          </button>
          <div class="lobby-two-col">
            <button type="button" class="lobby-btn lobby-btn-secondary lobby-btn-compact" id="lobby-btn-bot">
              Play Bot Now
            </button>
            <button type="button" class="lobby-btn lobby-btn-ghost lobby-btn-compact" id="lobby-btn-cancel">
              Cancel
            </button>
          </div>
        </div>
      `;

      root.querySelector<HTMLButtonElement>('#lobby-btn-copy-code')?.addEventListener('click', () => {
        if (!this.roomCode) return;
        this.copyTextToClipboard(this.roomCode, 'code');
      });
      root.querySelector<HTMLButtonElement>('#lobby-btn-copy-link')?.addEventListener('click', () => {
        this.copyTextToClipboard(inviteLink, 'link');
      });
      root
        .querySelector<HTMLButtonElement>('#lobby-btn-share-invite')
        ?.addEventListener('click', () => {
          if (!this.roomCode) return;
          this.shareInvite(this.roomCode, inviteLink);
        });
      root.querySelector<HTMLButtonElement>('#lobby-btn-turns')?.addEventListener('click', () => {
        this.handlers.onToggleTurns();
      });
      root.querySelector<HTMLButtonElement>('#lobby-btn-bot')?.addEventListener('click', () => {
        this.handlers.onPracticeBot();
      });
      root.querySelector<HTMLButtonElement>('#lobby-btn-cancel')?.addEventListener('click', () => {
        this.handlers.onCancelWait();
      });
      return;
    }

    if (this.status === 'searching') {
      root.innerHTML = `
        <div class="lobby-card" role="dialog" aria-label="Finding Match">
          <div class="lobby-header">
            <h2 class="lobby-title">Finding Pair</h2>
            <p class="lobby-subtitle">Matching players two-by-two</p>
          </div>
          <div class="lobby-status-pill">
            <span class="lobby-pulse-dot"></span>
            <span>${this.escapeHtml(this.message || 'Searching for an opponent…')}</span>
          </div>
          <p class="lobby-hint">Open another tab to pair live, or play a Practice Bot right away.</p>
          <div class="lobby-actions-stack">
            <button type="button" class="lobby-btn lobby-btn-accent" id="lobby-btn-bot">
              Play Practice Bot
            </button>
            <button type="button" class="lobby-btn lobby-btn-secondary" id="lobby-btn-cancel">
              Cancel Search
            </button>
          </div>
        </div>
      `;

      root
        .querySelector<HTMLButtonElement>('#lobby-btn-bot')
        ?.addEventListener('click', () => this.handlers.onPracticeBot());
      root
        .querySelector<HTMLButtonElement>('#lobby-btn-cancel')
        ?.addEventListener('click', () => this.handlers.onCancelWait());
      return;
    }

    if (this.status === 'joining') {
      const relayNote =
        this.relayState === 'connected'
          ? 'Connected to online relay · Waiting for host…'
          : this.relayConnectingLabel();
      root.innerHTML = `
        <div class="lobby-card" role="dialog" aria-label="Joining Room">
          <div class="lobby-header">
            <h2 class="lobby-title">Joining Room</h2>
            <p class="lobby-subtitle">${this.escapeHtml(this.message || 'Connecting…')}</p>
          </div>
          <div class="lobby-status-pill">
            <span class="lobby-pulse-dot"></span>
            <span>${relayNote}</span>
          </div>
          <button type="button" class="lobby-btn lobby-btn-secondary" id="lobby-btn-cancel">
            Cancel
          </button>
        </div>
      `;

      root
        .querySelector<HTMLButtonElement>('#lobby-btn-cancel')
        ?.addEventListener('click', () => this.handlers.onCancelWait());
      return;
    }

    // Default idle / error lobby view with 2 tabs: Group Tables (2x2) & Private Code
    const errorHtml =
      this.status === 'error' && this.message
        ? `<div class="lobby-error">${this.escapeHtml(this.message)}</div>`
        : '';

    const tabBarHtml = `
      <div class="lobby-tabs" role="tablist" aria-label="Online Lobby Modes">
        <button
          type="button"
          role="tab"
          aria-selected="${this.activeTab === 'private'}"
          class="lobby-tab ${this.activeTab === 'private' ? 'is-active' : ''}"
          id="lobby-tab-private"
        >
          Room Code &amp; Link
        </button>
        <button
          type="button"
          role="tab"
          aria-selected="${this.activeTab === 'group'}"
          class="lobby-tab ${this.activeTab === 'group' ? 'is-active' : ''}"
          id="lobby-tab-group"
        >
          Group Tables (2×2)
        </button>
      </div>
    `;

    if (this.activeTab === 'group') {
      root.innerHTML = `
        <div class="lobby-card lobby-card-wide" role="dialog" aria-label="Online Group Tables Lobby">
          <div class="lobby-header">
            <h2 class="lobby-title">Online Lobby</h2>
            <p class="lobby-subtitle">Play simultaneously in 2-player pairs</p>
          </div>

          ${tabBarHtml}

          <div class="lobby-group-bar">
            <div class="lobby-summary-pill" id="lobby-group-summary">
              ${this.escapeHtml(this.buildGroupSummaryText())}
            </div>
            <label class="lobby-name-wrap" aria-label="Your Nickname">
              <span class="lobby-name-label">Name</span>
              <input
                type="text"
                id="lobby-name-input"
                class="lobby-name-input"
                maxlength="16"
                value="${this.escapeHtml(this.nickname)}"
                placeholder="Player"
                spellcheck="false"
              />
            </label>
          </div>

          <div class="lobby-two-col">
            <button type="button" class="lobby-btn lobby-btn-primary" id="lobby-btn-autopair">
              Auto-Pair (2×2)
            </button>
            <button type="button" class="lobby-btn lobby-btn-accent" id="lobby-btn-new-table">
              Create Table
            </button>
          </div>

          ${errorHtml}

          <div class="lobby-tables-list" id="lobby-tables-list" aria-label="Active 2-Player Tables">
            ${this.renderGroupTableRowsHtml()}
          </div>

          <div class="lobby-two-col">
            <button type="button" class="lobby-btn ${turnsBtnClass} lobby-btn-compact" id="lobby-btn-turns">
              ${turnsBtnLabel}
            </button>
            <button type="button" class="lobby-btn lobby-btn-ghost lobby-btn-compact" id="lobby-btn-back">
              Back to Menu
            </button>
          </div>
        </div>
      `;

      this.bindTabButtons(root);

      const nameInput = root.querySelector<HTMLInputElement>('#lobby-name-input');
      nameInput?.addEventListener('input', () => {
        this.nickname = nameInput.value;
        this.handlers.onNicknameChange(nameInput.value);
      });

      root.querySelector<HTMLButtonElement>('#lobby-btn-autopair')?.addEventListener('click', () => {
        this.guardOpenClick(() => this.handlers.onAutoPair());
      });
      root
        .querySelector<HTMLButtonElement>('#lobby-btn-new-table')
        ?.addEventListener('click', () => {
          this.guardOpenClick(() => this.handlers.onCreateGroupTable());
        });
      root.querySelector<HTMLButtonElement>('#lobby-btn-turns')?.addEventListener('click', () => {
        this.guardOpenClick(() => this.handlers.onToggleTurns());
      });
      root.querySelector<HTMLButtonElement>('#lobby-btn-back')?.addEventListener('click', () => {
        this.guardOpenClick(() => this.handlers.onClose());
      });

      const listEl = root.querySelector<HTMLElement>('#lobby-tables-list');
      if (listEl) {
        this.bindTableJoinButtons(listEl);
      }
      return;
    }

    // Private Code & Link tab (Player 1 creates a room & shares code/link, Player 2 joins with code/link)
    root.innerHTML = `
      <div class="lobby-card lobby-card-wide" role="dialog" aria-label="Online Room Match">
        <div class="lobby-header">
          <h2 class="lobby-title">Online Match</h2>
          <p class="lobby-subtitle">Create a room and share the code or link to play together</p>
        </div>

        ${tabBarHtml}

        <div class="lobby-group-bar">
          <div class="lobby-summary-pill">Play Anywhere Online</div>
          <label class="lobby-name-wrap" aria-label="Your Nickname">
            <span class="lobby-name-label">Name</span>
            <input
              type="text"
              id="lobby-name-input"
              class="lobby-name-input"
              maxlength="16"
              value="${this.escapeHtml(this.nickname)}"
              placeholder="Player"
              spellcheck="false"
            />
          </label>
        </div>

        <div class="lobby-two-col">
          <button type="button" class="lobby-btn lobby-btn-primary lobby-btn-compact" id="lobby-btn-create">
            Create Room (Code)
          </button>
          <button type="button" class="lobby-btn lobby-btn-accent lobby-btn-compact" id="lobby-btn-create-link">
            Create Link
          </button>
        </div>

        <div class="lobby-divider"><span>join by code or link</span></div>

        <form class="lobby-join-row" id="lobby-join-form" autocomplete="off">
          <input
            type="text"
            id="lobby-code-input"
            class="lobby-input"
            maxlength="240"
            placeholder="ENTER CODE OR PASTE LINK"
            aria-label="Room Code or Invite Link"
            spellcheck="false"
          />
          <button type="submit" class="lobby-btn lobby-btn-accent lobby-join-btn">
            Join
          </button>
        </form>
        <p class="lobby-hint">Create a room code or invite link and send it to a friend with Hexapawn Clash, or paste their code/link here to play together.</p>

        ${errorHtml}

        <div class="lobby-two-col">
          <button type="button" class="lobby-btn ${turnsBtnClass} lobby-btn-compact" id="lobby-btn-turns">
            ${turnsBtnLabel}
          </button>
          <button type="button" class="lobby-btn lobby-btn-secondary lobby-btn-compact" id="lobby-btn-quick">
            Quick Match
          </button>
        </div>

        <button type="button" class="lobby-btn lobby-btn-ghost lobby-btn-compact" id="lobby-btn-back">
          Back to Menu
        </button>
      </div>
    `;

    this.bindTabButtons(root);

    const nameInput = root.querySelector<HTMLInputElement>('#lobby-name-input');
    nameInput?.addEventListener('input', () => {
      this.nickname = nameInput.value;
      this.handlers.onNicknameChange(nameInput.value);
    });

    root.querySelector<HTMLButtonElement>('#lobby-btn-create')?.addEventListener('click', () => {
      this.guardOpenClick(() => {
        this.pendingAutoCopy = 'code';
        this.handlers.onCreateRoom();
      });
    });
    root
      .querySelector<HTMLButtonElement>('#lobby-btn-create-link')
      ?.addEventListener('click', () => {
        this.guardOpenClick(() => {
          this.pendingAutoCopy = 'link';
          this.handlers.onCreateRoom();
        });
      });
    root.querySelector<HTMLButtonElement>('#lobby-btn-turns')?.addEventListener('click', () => {
      this.guardOpenClick(() => this.handlers.onToggleTurns());
    });
    root.querySelector<HTMLButtonElement>('#lobby-btn-quick')?.addEventListener('click', () => {
      this.guardOpenClick(() => this.handlers.onQuickMatch());
    });

    const form = root.querySelector<HTMLFormElement>('#lobby-join-form');
    const input = root.querySelector<HTMLInputElement>('#lobby-code-input');

    input?.addEventListener('input', () => {
      const val = input.value;
      // Only auto-uppercase short manual codes; preserve pasted URLs or invite messages intact
      if (val.length <= 8 && /^[A-Za-z0-9]+$/.test(val)) {
        input.value = val.toUpperCase();
      }
    });

    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      const raw = input?.value ?? '';
      const extracted = extractRoomCode(raw);
      this.guardOpenClick(() => this.handlers.onJoinRoom(extracted || raw));
    });

    root.querySelector<HTMLButtonElement>('#lobby-btn-back')?.addEventListener('click', () => {
      this.guardOpenClick(() => this.handlers.onClose());
    });
  }

  private bindTabButtons(root: HTMLElement): void {
    root.querySelector<HTMLButtonElement>('#lobby-tab-group')?.addEventListener('click', () => {
      this.guardOpenClick(() => {
        if (this.activeTab !== 'group') {
          this.activeTab = 'group';
          this.status = 'idle';
          this.message = '';
          this.render();
        }
      });
    });
    root.querySelector<HTMLButtonElement>('#lobby-tab-private')?.addEventListener('click', () => {
      this.guardOpenClick(() => {
        if (this.activeTab !== 'private') {
          this.activeTab = 'private';
          this.status = 'idle';
          this.message = '';
          this.render();
        }
      });
    });
  }

  private copyTextToClipboard(text: string, kind: 'code' | 'link' | 'invite'): void {
    const finish = () => {
      this.copiedKind = kind;
      this.render();
      if (this.copyFeedbackTimer !== null) {
        window.clearTimeout(this.copyFeedbackTimer);
      }
      this.copyFeedbackTimer = window.setTimeout(() => {
        this.copiedKind = null;
        if (this.visible && this.status === 'waiting_room') {
          this.render();
        }
      }, 1800);
    };

    if (window.AndroidBridge?.copyText) {
      try {
        window.AndroidBridge.copyText(text);
        finish();
        return;
      } catch {
        // Fall through to web clipboard
      }
    }

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(finish, () => {
        this.fallbackExecCopy(text);
        finish();
      });
    } else {
      this.fallbackExecCopy(text);
      finish();
    }
  }

  private fallbackExecCopy(text: string): void {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    } catch {
      // Ignore copy errors
    }
  }

  private shareInvite(code: string, link: string): void {
    const shareText = `Join my Hexapawn Clash match!\nRoom Code: ${code}\n${link}`;

    if (window.AndroidBridge?.shareInvite) {
      try {
        window.AndroidBridge.shareInvite(shareText, 'Hexapawn Clash Invite');
        return;
      } catch {
        // Fall through to Web Share / clipboard
      }
    }

    if (typeof navigator.share === 'function') {
      navigator
        .share({
          title: 'Hexapawn Clash Match Invite',
          text: `Join my Hexapawn Clash match! Room Code: ${code}`,
          url: link,
        })
        .catch(() => {
          this.copyTextToClipboard(shareText, 'invite');
        });
      return;
    }

    this.copyTextToClipboard(shareText, 'invite');
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
