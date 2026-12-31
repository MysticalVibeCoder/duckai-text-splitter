// ==UserScript==
// @name         Duck.ai Text Splitter
// @namespace    duck-ai-userscripts.text-splitter
// @version      1.0.0
// @description  Split long text into chunks with optional sequence wrapping.
// @author       Community
// @license      MIT
// @match        https://duck.ai/*
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    const DEFAULT_SIZE = 15000;
    const MIN_SIZE = 500;
    const WRAP_RESERVE = 100;

    const ANCHOR_SELECTOR =
        '[data-testid="duckai-chat-input"] :has(> div > div:nth-of-type(1) > input[type="file"])';
    const BUTTON_ATTR = 'data-text-chunker';
    const BUTTON_VALUE = 'fake-button';
    const BUTTON_SELECTOR = '[' + BUTTON_ATTR + '="' + BUTTON_VALUE + '"]';

    const ROOT_ID = 'chunker-root';

    const ChunkerEngine = {
        split: function (text, size) {
            const separators = ['\n\n', '\n', ' ', ''];
            let result = [text];
            let separatorIndex = 0;

            while (separatorIndex < separators.length) {
                const sep = separators[separatorIndex];
                const nextResult = [];
                let oversizedFound = false;

                for (const chunk of result) {
                    if (chunk.length > size) {
                        oversizedFound = true;
                        const parts = chunk.split(sep);
                        if (parts.length > 1) {
                            let current = '';
                            for (const part of parts) {
                                const candidate = current === '' ? part : current + sep + part;
                                if (candidate.length <= size) {
                                    current = candidate;
                                } else {
                                    if (current) nextResult.push(current);
                                    current = part;
                                }
                            }
                            if (current) nextResult.push(current);
                        } else {
                            nextResult.push(chunk);
                        }
                    } else {
                        nextResult.push(chunk);
                    }
                }

                result = nextResult;
                if (!oversizedFound) break;
                separatorIndex++;
            }
            return result;
        },

        wrap: function (chunks, shouldWrap) {
            if (!shouldWrap) return chunks;
            return chunks.map((content, i) =>
                `[Part ${i + 1} of ${chunks.length}]\n${content}\n\n[End of Part ${i + 1}]`
            );
        },

        effectiveSize: function (size, shouldWrap) {
            return shouldWrap ? Math.max(MIN_SIZE, size - WRAP_RESERVE) : size;
        }
    };

    const PersistenceManager = {
        keys: {
            SIZE: 'chunker_preferred_size',
            WRAP: 'chunker_wrap_preference'
        },

        save: function (key, value) {
            try {
                localStorage.setItem(this.keys[key], String(value));
            } catch (e) {}
        },

        load: function (key, defaultValue) {
            try {
                const val = localStorage.getItem(this.keys[key]);
                return val !== null ? val : defaultValue;
            } catch (e) {
                return defaultValue;
            }
        },

        loadSize: function () {
            const n = parseInt(this.load('SIZE', DEFAULT_SIZE), 10);
            return Number.isFinite(n) && n >= MIN_SIZE ? n : DEFAULT_SIZE;
        },

        loadWrap: function () {
            return this.load('WRAP', 'false') === 'true';
        }
    };

    const THEME_TOKENS_CSS = `
        --mdx-surface: var(--theme-col-bg-modal, var(--ds-surface-canvas, #ffffff));
        --mdx-surface-alt: var(--theme-col-bg-card-header, var(--ds-surface-tertiary, #fafafa));
        --mdx-surface-hover: var(--theme-col-bg-ui-active, var(--ds-control-secondary-background-color, #f7f7f7));
        --mdx-input-bg: var(--theme-col-bg-textarea, var(--ds-surface-tertiary, #ffffff));
        --mdx-text: var(--theme-col-txt-card, var(--ds-text-primary, #111111));
        --mdx-text-muted: var(--theme-col-txt-tertiary, var(--ds-text-tertiary, rgba(0, 0, 0, 0.6)));
        --mdx-border: var(--theme-col-border-ui, var(--ds-surface-decoration-secondary, #e5e5e5));
        --mdx-border-strong: var(--theme-col-border-card-nested, var(--ds-surface-decoration-secondary, #dddddd));
        --mdx-accent: var(--theme-col-bg-button-primary, var(--ds-accent-primary, #3969ef));
        --mdx-accent-hover: var(--theme-col-bg-button-primary-hover, var(--ds-accent-secondary, #2b55ca));
        --mdx-accent-active: var(--theme-col-bg-button-primary-active, var(--ds-accent-tertiary, #1e42a4));
        --mdx-accent-text: var(--theme-col-txt-button-primary, var(--ds-accent-primary-content-color, #ffffff));
        --mdx-focus: var(--col-result-focus-outline, var(--ds-accent-primary, #3969ef));
        --mdx-glow: var(--theme-col-glow, rgba(57, 105, 239, 0.2));
        --mdx-error: var(--theme-col-error, #bc4726);
        --mdx-success: var(--theme-col-success, #288419);
        --mdx-shadow: var(--theme-shadow-elevation-50, 0px 2px 6px 0px rgba(0, 0, 0, 0.1), 0px 8px 16px 0px rgba(0, 0, 0, 0.08));
        --mdx-radius: var(--rounded-lg, 12px);
        --mdx-radius-sm: var(--rounded-md, 8px);
        --mdx-font: var(--ducksans-product-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif);
        --mdx-mono: ui-monospace, Menlo, Consolas, "Liberation Mono", monospace;
    `;

    const UI_PRIMITIVES_CSS = `
        .mdx-btn {
            font-family: inherit;
            font-size: 14px;
            font-weight: 430;
            line-height: 1.4;
            letter-spacing: inherit;
            padding: 8px 14px;
            min-height: 36px;
            border-radius: var(--mdx-radius-sm);
            border: 1px solid var(--mdx-border-strong);
            background: var(--mdx-surface);
            color: var(--mdx-text);
            cursor: pointer;
            box-sizing: border-box;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            -webkit-tap-highlight-color: transparent;
            transition: background-color 0.15s ease, border-color 0.15s ease;
        }
        .mdx-btn:focus-visible {
            outline: 1px solid var(--mdx-focus);
            outline-offset: -1px;
        }
        .mdx-btn.primary,
        .mdx-btn.active {
            background: var(--mdx-accent);
            color: var(--mdx-accent-text);
            border-color: var(--mdx-accent);
            font-weight: 530;
        }
        .mdx-btn:active {
            background: var(--mdx-surface-hover);
        }
        .mdx-btn.primary:active,
        .mdx-btn.active:active {
            background: var(--mdx-accent-active);
            border-color: var(--mdx-accent-active);
        }
        .mdx-btn:disabled {
            opacity: 0.45;
            cursor: not-allowed;
            background: var(--mdx-surface);
            color: var(--mdx-text);
        }
        .mdx-btn.primary:disabled {
            background: var(--mdx-accent);
            color: var(--mdx-accent-text);
            border-color: var(--mdx-accent);
        }
        .mdx-btn.mdx-btn-sm {
            font-size: 12px;
            font-weight: 430;
            padding: 5px 10px;
            min-height: 0;
            line-height: 1.4;
        }
        .mdx-close-x {
            width: var(--ds-space-x07, 32px);
            height: var(--ds-space-x07, 32px);
            padding: 0;
            margin: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            background: none;
            border: 0;
            border-radius: var(--ds-radius-full, 9999px);
            cursor: pointer;
            color: var(--ds-text-primary, var(--mdx-text, #111111));
            -webkit-tap-highlight-color: transparent;
            flex-shrink: 0;
        }
        .mdx-close-x svg {
            width: calc(var(--ds-px-in-rem, 0.0625rem) * 16);
            height: calc(var(--ds-px-in-rem, 0.0625rem) * 16);
        }
        .mdx-close-x:focus-visible {
            outline: 2px solid var(--mdx-focus);
            outline-offset: -1px;
        }
        @media (hover: hover) {
            .mdx-btn:hover {
                background: var(--mdx-surface-hover);
            }
            .mdx-btn.primary:hover,
            .mdx-btn.active:hover {
                background: var(--mdx-accent-hover);
                border-color: var(--mdx-accent-hover);
            }
            .mdx-close-x:hover {
                background-color: var(--ds-control-primary-background-color, var(--mdx-surface-hover));
            }
        }
    `;

    const ThemeSync = {
        host: null,
        observer: null,
        PROBE_TOKENS: ['--ds-surface-canvas', '--theme-col-bg-page', '--ds-surface-backdrop', '--theme-col-bg-modal'],

        init(host) {
            this.host = host;
            this.apply();
            this.observer = new MutationObserver(() => this.apply());
            const opts = { attributes: true, attributeFilter: ['class', 'data-theme', 'theme', 'style'] };
            this.observer.observe(document.documentElement, opts);
            if (document.body) this.observer.observe(document.body, opts);
        },

        apply() {
            if (!this.host) return;
            for (const target of [document.documentElement, document.body]) {
                if (!target) continue;
                const cs = getComputedStyle(target);
                for (const name of this.PROBE_TOKENS) {
                    const value = cs.getPropertyValue(name).trim();
                    if (!value) continue;
                    const rgb = this.parseColor(value);
                    if (!rgb) continue;
                    const lum = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
                    this.host.style.colorScheme = lum < 128 ? 'dark' : 'light';
                    return;
                }
            }
            this.host.style.colorScheme = '';
        },

        parseColor(value) {
            const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
            if (hex) {
                let h = hex[1];
                if (h.length === 3) h = h.split('').map(c => c + c).join('');
                return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16));
            }
            const m = value.match(/rgba?\(([^)]+)\)/i);
            if (m) {
                const parts = m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat);
                if (parts.length >= 3 && parts.slice(0, 3).every(n => !Number.isNaN(n))) {
                    return parts.slice(0, 3);
                }
            }
            return null;
        }
    };

    const AnchorButton = {
        observer: null,
        findAnchor: function () { return document.querySelector(ANCHOR_SELECTOR); },
        get: function () {
            const outer = document.querySelector(BUTTON_SELECTOR);
            return outer ? outer.querySelector('button') : null;
        },
        ensure: function () {
            const existing = this.get();
            if (existing) return existing;
            const container = this.findAnchor();
            if (!container) return null;
            const refBtn = container.querySelector('button:nth-of-type(1)');
            if (!refBtn) return null;
            const refInner = refBtn.parentElement;
            const refOuter = refInner && refInner.parentElement;
            if (!refInner || !refOuter) return null;

            const outer = document.createElement('div');
            outer.setAttribute(BUTTON_ATTR, BUTTON_VALUE);
            outer.className = refOuter.className;
            const inner = document.createElement('div');
            inner.className = refInner.className;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.setAttribute('aria-label', 'Text splitter');
            btn.setAttribute('aria-haspopup', 'dialog');
            btn.setAttribute('aria-expanded', 'false');
            btn.title = 'Text splitter';
            btn.tabIndex = 0;
            btn.className = refBtn.className;
            btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" style="fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round;"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/></svg>';
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                AppController.toggleMenu();
            });
            inner.appendChild(btn);
            outer.appendChild(inner);
            container.appendChild(outer);
            return btn;
        },
        observe: function () {
            this.ensure();
            if (this.observer) return;
            this.observer = new MutationObserver(() => {
                if (this.findAnchor() && !this.get()) this.ensure();
            });
            this.observer.observe(document.body, { childList: true, subtree: true });
        }
    };

    const UIController = {
        host: null,
        root: null,
        elements: {},

        init: function () {
            this.host = document.createElement('div');
            this.host.id = ROOT_ID;
            document.body.appendChild(this.host);
            this.root = this.host;
            this.injectStyles();
            this.buildHTML();
            this.cacheElements();
            this.applyInitialState();
        },

        injectStyles: function () {
            const style = document.createElement('style');
            style.textContent = `
                #${ROOT_ID} {
                    display: contents;

                    ${THEME_TOKENS_CSS}

                    font-family: var(--mdx-font);
                    letter-spacing: var(--ducksans-product-letter-spacing, 0.005em);
                    font-size: 14px;
                    line-height: 1.5;

                    ${UI_PRIMITIVES_CSS}

                    #backdrop {
                        position: fixed;
                        inset: 0;
                        background: rgba(0, 0, 0, 0.5);
                        z-index: 2147483646;
                        display: none;
                        align-items: center;
                        justify-content: center;
                    }
                    #backdrop.open { display: flex; }

                    #menu {
                        width: min(640px, 92vw);
                        max-height: 90vh;
                        background: var(--mdx-surface);
                        color: var(--mdx-text);
                        border: 1px solid var(--mdx-border);
                        border-radius: var(--mdx-radius);
                        box-shadow: var(--mdx-shadow);
                        padding: 20px;
                        display: flex;
                        flex-direction: column;
                        gap: 0;
                        box-sizing: border-box;
                    }
                    #menu, #menu * { box-sizing: border-box; max-width: 100%; }
                    #menu, #menu * { -webkit-tap-highlight-color: transparent; }

                    .menu-header {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        gap: 8px;
                        flex: 0 0 auto;
                        margin-bottom: 12px;
                    }

                    #menu-body {
                        display: flex;
                        flex-direction: column;
                        gap: 12px;
                        flex: 1 1 auto;
                        overflow-y: auto;
                        overflow-x: hidden;
                        min-height: 0;
                    }

                    #menu:focus { outline: none; }

                    .title {
                        font-weight: 530;
                        font-size: 18px;
                        line-height: 1.3;
                        margin: 0;
                        color: var(--mdx-text);
                    }

                    textarea {
                        width: 100%; height: 120px; padding: 8px 10px;
                        border: 1px solid var(--mdx-border);
                        border-radius: var(--mdx-radius-sm);
                        resize: vertical;
                        font-family: inherit; font-size: 13px; line-height: 1.5;
                        background: var(--mdx-input-bg);
                        color: var(--mdx-text);
                    }
                    textarea::placeholder {
                        color: var(--mdx-text-muted);
                    }

                    #charCount {
                        margin: -6px 0 0 0;
                    }
                    #charCount[hidden] { display: none; }

                    .size-row { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
                    .size-input {
                        width: 80px; padding: 4px 6px;
                        border: 1px solid var(--mdx-border);
                        border-radius: var(--mdx-radius-sm);
                        background: var(--mdx-input-bg);
                        color: var(--mdx-text);
                        font: inherit; font-size: 12px;
                    }

                    .wrap-row {
                        display: flex; align-items: center; gap: 8px; font-size: 13px;
                        color: var(--mdx-text);
                        cursor: pointer;
                    }
                    .wrap-row input[type="checkbox"] {
                        accent-color: var(--mdx-accent);
                        margin: 0;
                    }

                    .action-bar { display: flex; gap: 8px; }
                    .action-bar .mdx-btn { flex: 1; }

                    button:focus-visible,
                    textarea:focus-visible,
                    input:focus-visible {
                        outline: 2px solid var(--mdx-focus);
                        outline-offset: 1px;
                    }

                    .summary-text {
                        font-size: 12px;
                        color: var(--mdx-text-muted);
                    }
                    #summary[hidden] { display: none; }

                    .chunk-list { display: flex; flex-direction: column; }
                    .chunk-row {
                        display: flex; justify-content: space-between; align-items: center; gap: 8px;
                        padding: 8px 2px;
                        border-bottom: 1px solid var(--mdx-border);
                        font-size: 13px;
                    }
                    .chunk-row:last-child { border-bottom: none; }
                    .chunk-info { display: flex; gap: 10px; align-items: baseline; min-width: 0; }
                    .chunk-name {
                        font-weight: 530;
                        color: var(--mdx-text);
                    }
                    .chunk-chars {
                        color: var(--mdx-text-muted);
                        font-size: 12px;
                    }

                    #toast {
                        position: fixed;
                        bottom: calc(30px + env(safe-area-inset-bottom, 0px));
                        left: 50%;
                        transform: translateX(-50%);
                        background: var(--mdx-text);
                        color: var(--mdx-surface);
                        padding: 8px 16px;
                        border-radius: 20px;
                        font-size: 14px;
                        box-shadow: var(--mdx-shadow);
                        display: none;
                        z-index: 2147483648;
                    }
                }
            `;
            document.head.appendChild(style);
        },

        buildHTML: function () {
            const backdrop = document.createElement('div');
            backdrop.id = 'backdrop';

            const menu = document.createElement('div');
            menu.id = 'menu';
            menu.setAttribute('role', 'dialog');
            menu.setAttribute('aria-modal', 'true');
            menu.setAttribute('aria-labelledby', 'chunker-title');
            menu.setAttribute('tabindex', '-1');
            menu.innerHTML = `
                <div class="menu-header">
                    <h2 id="chunker-title" class="title">Text Splitter</h2>
                    <button type="button" class="mdx-close-x" id="closeBtn" aria-label="Close">
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" style="fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round;">
                            <line x1="18" y1="6" x2="6" y2="18"/>
                            <line x1="6" y1="6" x2="18" y2="18"/>
                        </svg>
                    </button>
                </div>
                <div id="menu-body">
                    <textarea id="inputText" placeholder="Paste long text here..."></textarea>
                    <div id="charCount" class="summary-text" hidden></div>
                    <div class="size-row">
                        <button type="button" class="mdx-btn mdx-btn-sm" data-size="1000">1k</button>
                        <button type="button" class="mdx-btn mdx-btn-sm" data-size="3000">3k</button>
                        <button type="button" class="mdx-btn mdx-btn-sm" data-size="5000">5k</button>
                        <button type="button" class="mdx-btn mdx-btn-sm" data-size="10000">10k</button>
                        <button type="button" class="mdx-btn mdx-btn-sm" data-size="15000">15k</button>
                        <button type="button" class="mdx-btn mdx-btn-sm" data-size="30000">30k</button>
                        <input type="number" id="customSize" class="size-input" min="${MIN_SIZE}" aria-label="Custom chunk size">
                    </div>
                    <label class="wrap-row">
                        <input type="checkbox" id="wrapCheck">
                        <span>Add sequence wrapping</span>
                    </label>
                    <div class="action-bar">
                        <button type="button" id="processBtn" class="mdx-btn primary" title="Split text (Ctrl+Enter)" disabled>Split</button>
                        <button type="button" id="clearBtn" class="mdx-btn">Clear</button>
                    </div>
                    <div id="summary" class="summary-text" hidden></div>
                    <div id="chunkList" class="chunk-list"></div>
                </div>
            `;
            backdrop.appendChild(menu);
            this.root.appendChild(backdrop);

            const toast = document.createElement('div');
            toast.id = 'toast';
            toast.setAttribute('role', 'status');
            toast.setAttribute('aria-live', 'polite');
            this.root.appendChild(toast);
        },

        cacheElements: function () {
            const r = this.root;
            this.elements = {
                backdrop: r.querySelector('#backdrop'),
                menu: r.querySelector('#menu'),
                inputText: r.querySelector('#inputText'),
                charCount: r.querySelector('#charCount'),
                customSize: r.querySelector('#customSize'),
                wrapCheck: r.querySelector('#wrapCheck'),
                processBtn: r.querySelector('#processBtn'),
                clearBtn: r.querySelector('#clearBtn'),
                closeBtn: r.querySelector('#closeBtn'),
                summary: r.querySelector('#summary'),
                chunkList: r.querySelector('#chunkList'),
                toast: r.querySelector('#toast'),
                presetButtons: Array.from(r.querySelectorAll('.size-row button[data-size]'))
            };
        },

        applyInitialState: function () {
            const size = PersistenceManager.loadSize();
            const wrap = PersistenceManager.loadWrap();
            this.elements.customSize.value = size;
            this.elements.wrapCheck.checked = wrap;
            this.elements.presetButtons.forEach(btn => {
                btn.classList.toggle('active', Number(btn.dataset.size) === size);
            });
        }
    };

    const AppController = {
        state: { currentChunkSize: DEFAULT_SIZE, chunks: [] },
        _toastTimer: null,

        init: function () {
            this.state.currentChunkSize = PersistenceManager.loadSize();
            this.initEvents();
        },

        initEvents: function () {
            const el = UIController.elements;

            el.processBtn.disabled = true;

            el.presetButtons.forEach(btn => {
                btn.onclick = () => {
                    const size = Number(btn.dataset.size);
                    this.updateChunkSize(size);
                    this.highlightPreset(size);
                };
            });

            el.customSize.oninput = (e) => {
                const parsed = parseInt(e.target.value, 10);
                if (!Number.isFinite(parsed)) return;
                if (parsed >= MIN_SIZE) {
                    this.updateChunkSize(parsed);
                    this.highlightPreset(parsed);
                } else {
                    UIController.elements.presetButtons.forEach(b => b.classList.remove('active'));
                }
            };

            el.customSize.onchange = (e) => {
                const parsed = parseInt(e.target.value, 10);
                const clamped = (!Number.isFinite(parsed) || parsed < MIN_SIZE) ? MIN_SIZE : parsed;
                e.target.value = clamped;
                this.updateChunkSize(clamped);
                this.highlightPreset(clamped);
            };

            el.wrapCheck.onchange = (e) => PersistenceManager.save('WRAP', e.target.checked);

            el.inputText.oninput = () => {
                this.updateCharCount();
                el.processBtn.disabled = !el.inputText.value;
            };

            el.inputText.onkeydown = (e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    if (!el.processBtn.disabled) this.processText();
                }
            };

            el.clearBtn.onclick = () => {
                el.inputText.value = '';
                el.chunkList.innerHTML = '';
                el.summary.textContent = '';
                el.summary.hidden = true;
                el.processBtn.disabled = true;
                el.charCount.hidden = true;
                this.state.chunks = [];
            };

            el.processBtn.onclick = () => this.processText();

            el.closeBtn.onclick = () => this.closeMenu();

            el.backdrop.addEventListener('click', (e) => {
                if (e.target === el.backdrop) this.closeMenu();
            });

            document.addEventListener('pointerdown', (e) => {
                if (!this.isMenuOpen()) return;
                const path = e.composedPath();
                if (path.includes(UIController.host)) return;
                const anchor = AnchorButton.get();
                if (anchor && path.includes(anchor)) return;
                this.closeMenu();
            }, true);

            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && this.isMenuOpen()) this.closeMenu();
            });
        },

        isMenuOpen: function () {
            return UIController.elements.backdrop.classList.contains('open');
        },

        toggleMenu: function () {
            if (this.isMenuOpen()) this.closeMenu();
            else this.openMenu();
        },

        openMenu: function () {
            const { backdrop, menu } = UIController.elements;
            backdrop.classList.add('open');
            menu.focus({ preventScroll: true });
            AnchorButton.get()?.setAttribute('aria-expanded', 'true');
        },

        closeMenu: function () {
            UIController.elements.backdrop.classList.remove('open');
            const anchor = AnchorButton.get();
            anchor?.setAttribute('aria-expanded', 'false');
            anchor?.focus({ preventScroll: true });
        },

        updateChunkSize: function (size) {
            this.state.currentChunkSize = size;
            UIController.elements.customSize.value = size;
            PersistenceManager.save('SIZE', size);
        },

        highlightPreset: function (size) {
            UIController.elements.presetButtons.forEach(btn => {
                btn.classList.toggle('active', Number(btn.dataset.size) === size);
            });
        },

        updateCharCount: function () {
            const el = UIController.elements;
            const count = el.inputText.value.length;
            if (count > 0) {
                el.charCount.textContent = `${count.toLocaleString()} character${count === 1 ? '' : 's'}`;
                el.charCount.hidden = false;
            } else {
                el.charCount.textContent = '';
                el.charCount.hidden = true;
            }
        },

        processText: function () {
            const el = UIController.elements;
            const text = el.inputText.value;
            if (!text) return;

            const shouldWrap = el.wrapCheck.checked;
            const splitSize = ChunkerEngine.effectiveSize(this.state.currentChunkSize, shouldWrap);
            const rawChunks = ChunkerEngine.split(text, splitSize);
            this.state.chunks = ChunkerEngine.wrap(rawChunks, shouldWrap);

            el.summary.textContent = `${this.state.chunks.length} chunk(s) created.`;
            el.summary.hidden = false;
            this.renderChunks();
        },

        renderChunks: function () {
            const { chunkList } = UIController.elements;
            chunkList.innerHTML = '';

            this.state.chunks.forEach((chunk, i) => {
                const row = document.createElement('div');
                row.className = 'chunk-row';

                const info = document.createElement('div');
                info.className = 'chunk-info';

                const name = document.createElement('span');
                name.className = 'chunk-name';
                name.textContent = `Chunk ${i + 1}`;

                const chars = document.createElement('span');
                chars.className = 'chunk-chars';
                chars.textContent = `${chunk.length.toLocaleString()} chars`;

                info.append(name, chars);

                const copyBtn = document.createElement('button');
                copyBtn.type = 'button';
                copyBtn.className = 'mdx-btn mdx-btn-sm';
                copyBtn.textContent = 'Copy';
                copyBtn.addEventListener('click', () => {
                    navigator.clipboard.writeText(chunk)
                        .then(() => this.showToast(`Copied Chunk ${i + 1}`))
                        .catch(() => this.showToast('Copy failed'));
                });

                row.append(info, copyBtn);
                chunkList.appendChild(row);
            });
        },

        showToast: function (msg) {
            const toast = UIController.elements.toast;
            toast.textContent = msg;
            toast.style.display = 'block';
            clearTimeout(this._toastTimer);
            this._toastTimer = setTimeout(() => { toast.style.display = 'none'; }, 2000);
        }
    };

    function start() {
        UIController.init();
        ThemeSync.init(UIController.host);
        AppController.init();
        AnchorButton.observe();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})();