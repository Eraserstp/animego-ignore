// ==UserScript==
// @name         AnimeGO: игнорирование пользователей в комментариях
// @namespace    https://animego.me/
// @version      1.1.1
// @description  Добавляет кнопку «Игнорировать» рядом с ником и полностью скрывает сообщения и цитаты игнорируемых. Отдельная кнопка со значком сбоку показывает скрытых пользователей в ветке и позволяет временно показать сообщения или разблокировать пользователя.
// @match        https://animego.me/*
// @match        https://www.animego.me/*
// @run-at       document-end
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_addValueChangeListener
// @noframes
// ==/UserScript==

(function () {
  'use strict';

  const STORAGE_KEY = 'animegoCommentIgnore.v1';
  const STYLE_ID = 'ago-ignore-styles';
  const PANEL_ID = 'ago-settings-overlay';
  const THREAD_TOGGLE_ID = 'ago-thread-toggle';
  const THREAD_PANEL_ID = 'ago-thread-panel';
  const QUOTE_SELECTOR = [
    'blockquote',
    '.quote',
    '.comment__quote',
    '.comment-quote',
    '.quote-block',
    '[data-quote]',
    '[data-quote-author]',
    '[data-quote-user-id]',
  ].join(', ');
  const QUOTE_ATTR_IDS = ['data-quote-user-id', 'data-quote-author-id', 'data-author-id', 'data-user-id'];
  const QUOTE_ATTR_NAMES = ['data-quote-author', 'data-author', 'data-author-name', 'data-quote-user', 'data-username'];

  const CSS = String.raw`
    /* Кнопка «Игнорировать» рядом с ником */
    .ago-author-header {
      flex-wrap: wrap !important;
      row-gap: 0.2rem !important;
    }

    .ago-ignore-btn,
    .ago-settings-btn,
    #ago-thread-toggle,
    #ago-thread-panel button {
      font-family: inherit;
      font-weight: 500;
      line-height: 1.4;
      cursor: pointer;
      user-select: none;
      -webkit-appearance: none;
      appearance: none;
      box-shadow: none;
    }

    .ago-ignore-btn {
      flex: 0 0 auto;
      display: inline-flex;
      align-items: center;
      padding: 0.05rem 0.5rem;
      border: 1px solid var(--bs-border-color, rgba(128, 128, 128, 0.45));
      border-radius: 999px;
      background: transparent;
      color: var(--bs-secondary-color, #8a8f98);
      font-size: 0.72rem;
      white-space: nowrap;
      text-decoration: none;
      transition: color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
    }

    .ago-ignore-btn:hover,
    .ago-ignore-btn:focus-visible {
      color: var(--bs-danger, #dc3545);
      border-color: currentColor;
      background: rgba(220, 53, 69, 0.08);
      outline: none;
    }

    .ago-ignore-btn--active {
      color: var(--bs-success, #198754);
      border-color: currentColor;
    }

    .ago-ignore-btn--active:hover,
    .ago-ignore-btn--active:focus-visible {
      color: var(--bs-warning, #d39e00);
      border-color: currentColor;
      background: rgba(255, 193, 7, 0.08);
    }

    .ago-settings-btn {
      flex: 0 0 auto;
      display: inline-flex;
      align-items: center;
      padding: 0.08rem 0.6rem;
      margin-left: 0.65rem;
      border: 1px solid var(--bs-border-color, rgba(128, 128, 128, 0.45));
      border-radius: 999px;
      background: transparent;
      color: var(--bs-body-color, inherit);
      font-size: 0.78rem;
      white-space: nowrap;
      vertical-align: middle;
      transition: background-color 0.15s ease, border-color 0.15s ease;
    }

    .ago-settings-btn:hover,
    .ago-settings-btn:focus-visible {
      background: var(--bs-secondary-bg, rgba(127, 127, 127, 0.14));
      border-color: var(--bs-secondary-color, rgba(128, 128, 128, 0.7));
      outline: none;
    }

    /* Скрытые сообщения: в ленте не остаётся ни заглушек, ни текста */
    .comment.ago-comment-hidden > .comment__item {
      display: none !important;
    }

    .comment.ago-comment-hidden.ago-comment-no-visible {
      display: none !important;
    }

    .comment__children.ago-children-all-hidden {
      display: none !important;
    }

    /* Скрытая цитата */
    .ago-quote-hidden {
      display: none !important;
    }

    /* Ссылка «в ответ на» у комментария, который отвечает игнорируемому */
    .ago-reply-target-hidden {
      display: none !important;
    }

    /* Незаметная плавающая кнопка сбоку: есть скрытые сообщения в ветке */
    #ago-thread-toggle {
      position: fixed !important;
      right: 14px !important;
      bottom: 96px !important;
      z-index: 1035 !important;
      width: 40px !important;
      height: 40px !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      margin: 0 !important;
      padding: 0 !important;
      border: 1px solid var(--bs-border-color, rgba(128, 128, 128, 0.45)) !important;
      border-radius: 50% !important;
      background: var(--bs-body-bg, #1b1d21) !important;
      color: var(--bs-secondary-color, #8a8f98) !important;
      opacity: 0.62 !important;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.28) !important;
      transition: opacity 0.15s ease, color 0.15s ease, border-color 0.15s ease !important;
    }

    #ago-thread-toggle:hover,
    #ago-thread-toggle:focus-visible {
      opacity: 1 !important;
      color: var(--bs-body-color, inherit) !important;
      border-color: var(--bs-secondary-color, rgba(128, 128, 128, 0.8)) !important;
      outline: none !important;
    }

    #ago-thread-toggle[hidden] {
      display: none !important;
    }

    #ago-thread-toggle.ago-thread-toggle--shown {
      opacity: 0.42 !important;
    }

    #ago-thread-toggle svg {
      display: block !important;
      width: 19px !important;
      height: 19px !important;
      pointer-events: none !important;
    }

    #ago-thread-toggle .ago-icon-eye {
      display: none !important;
    }

    #ago-thread-toggle.ago-thread-toggle--shown .ago-icon-eye-off {
      display: none !important;
    }

    #ago-thread-toggle.ago-thread-toggle--shown .ago-icon-eye {
      display: block !important;
    }

    #ago-thread-toggle .ago-thread-badge {
      position: absolute !important;
      top: -5px !important;
      right: -5px !important;
      min-width: 18px !important;
      height: 18px !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      padding: 0 5px !important;
      border-radius: 999px !important;
      background: var(--bs-primary, #0d6efd) !important;
      color: #fff !important;
      font-size: 11px !important;
      font-weight: 700 !important;
      line-height: 1 !important;
      box-shadow: 0 0 0 2px var(--bs-body-bg, #1b1d21) !important;
      pointer-events: none !important;
    }

    #ago-thread-toggle .ago-thread-badge[hidden] {
      display: none !important;
    }

    /* Панель со списком скрытых пользователей ветки */
    #ago-thread-panel {
      position: fixed !important;
      right: 64px !important;
      bottom: 96px !important;
      z-index: 1036 !important;
      width: min(370px, calc(100vw - 84px)) !important;
      max-height: min(62vh, 520px) !important;
      display: flex !important;
      flex-direction: column !important;
      overflow: hidden !important;
      border: 1px solid var(--bs-border-color, #454a52) !important;
      border-radius: 12px !important;
      background: var(--bs-body-bg, #1b1d21) !important;
      color: var(--bs-body-color, #f1f1f1) !important;
      box-shadow: 0 12px 40px rgba(0, 0, 0, 0.45) !important;
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
      font-size: 14px !important;
      line-height: 1.4 !important;
      text-align: left !important;
      white-space: normal !important;
    }

    #ago-thread-panel[hidden] {
      display: none !important;
    }

    #ago-thread-panel *,
    #ago-thread-panel *::before,
    #ago-thread-panel *::after {
      box-sizing: border-box !important;
    }

    #ago-thread-panel .ago-tp__head {
      display: flex !important;
      align-items: center !important;
      justify-content: space-between !important;
      gap: 10px !important;
      padding: 11px 12px 10px 14px !important;
      border-bottom: 1px solid var(--bs-border-color, #454a52) !important;
    }

    #ago-thread-panel .ago-tp__title {
      min-width: 0 !important;
      font-size: 0.9rem !important;
      font-weight: 700 !important;
      color: inherit !important;
    }

    #ago-thread-panel .ago-tp__total {
      margin-left: 4px !important;
      font-weight: 400 !important;
      color: var(--bs-secondary-color, #9aa0a6) !important;
    }

    #ago-thread-panel .ago-tp__head-actions {
      display: flex !important;
      align-items: center !important;
      gap: 2px !important;
      flex: 0 0 auto !important;
    }

    #ago-thread-panel .ago-tp__icon-btn {
      width: 28px !important;
      height: 28px !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      padding: 0 !important;
      border: 0 !important;
      border-radius: 7px !important;
      background: transparent !important;
      color: inherit !important;
      font-size: 19px !important;
      line-height: 1 !important;
      opacity: 0.7 !important;
    }

    #ago-thread-panel .ago-tp__icon-btn[data-ago-tp-close] {
      font-size: 22px !important;
    }

    #ago-thread-panel .ago-tp__icon-btn:hover,
    #ago-thread-panel .ago-tp__icon-btn:focus-visible {
      opacity: 1 !important;
      background: var(--bs-tertiary-bg, rgba(127, 127, 127, 0.15)) !important;
      outline: none !important;
    }

    #ago-thread-panel .ago-tp__body {
      flex: 1 1 auto !important;
      min-height: 0 !important;
      overflow-y: auto !important;
      padding: 6px 0 !important;
    }

    #ago-thread-panel .ago-tp__user {
      display: flex !important;
      flex-direction: column !important;
      gap: 8px !important;
      padding: 10px 14px !important;
      border-bottom: 1px solid var(--bs-border-color, #454a52) !important;
    }

    #ago-thread-panel .ago-tp__user:last-child {
      border-bottom: 0 !important;
    }

    #ago-thread-panel .ago-tp__user-top {
      display: flex !important;
      align-items: baseline !important;
      justify-content: space-between !important;
      gap: 10px !important;
    }

    #ago-thread-panel .ago-tp__user-name {
      min-width: 0 !important;
      overflow: hidden !important;
      text-overflow: ellipsis !important;
      white-space: nowrap !important;
      font-weight: 600 !important;
      color: inherit !important;
    }

    #ago-thread-panel .ago-tp__user-count {
      flex: 0 0 auto !important;
      font-size: 0.8rem !important;
      color: var(--bs-secondary-color, #9aa0a6) !important;
    }

    #ago-thread-panel .ago-tp__user-actions {
      display: flex !important;
      flex-wrap: wrap !important;
      align-items: center !important;
      gap: 6px !important;
    }

    #ago-thread-panel .ago-tp__shown {
      margin-right: auto !important;
      font-size: 0.78rem !important;
      color: var(--bs-success, #198754) !important;
    }

    #ago-thread-panel .ago-tp__btn {
      flex: 0 0 auto !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      padding: 4px 10px !important;
      border: 1px solid var(--bs-border-color, #454a52) !important;
      border-radius: 7px !important;
      background: transparent !important;
      color: inherit !important;
      font-size: 0.8rem !important;
      font-weight: 500 !important;
      line-height: 1.35 !important;
      white-space: nowrap !important;
      transition: background-color 0.15s ease, border-color 0.15s ease !important;
    }

    #ago-thread-panel .ago-tp__btn:hover,
    #ago-thread-panel .ago-tp__btn:focus-visible {
      background: var(--bs-tertiary-bg, rgba(127, 127, 127, 0.14)) !important;
      outline: none !important;
    }

    #ago-thread-panel .ago-tp__btn--danger {
      color: var(--bs-danger, #dc3545) !important;
      border-color: currentColor !important;
    }

    #ago-thread-panel .ago-tp__btn--danger:hover,
    #ago-thread-panel .ago-tp__btn--danger:focus-visible {
      background: rgba(220, 53, 69, 0.1) !important;
    }

    #ago-thread-panel .ago-tp__foot {
      padding: 8px 14px 10px !important;
      border-top: 1px solid var(--bs-border-color, #454a52) !important;
      font-size: 0.76rem !important;
      color: var(--bs-secondary-color, #9aa0a6) !important;
    }

    @media (max-width: 575.98px) {
      #ago-thread-toggle {
        right: 9px !important;
        bottom: 78px !important;
        width: 38px !important;
        height: 38px !important;
      }

      #ago-thread-panel {
        right: 9px !important;
        bottom: 124px !important;
        width: calc(100vw - 18px) !important;
        max-height: min(56vh, 440px) !important;
      }
    }

    /* Панель настроек */
    #ago-settings-overlay {
      position: fixed !important;
      inset: 0 !important;
      z-index: 2147483000 !important;
      display: flex !important;
      align-items: center !important;
      justify-content: center !important;
      padding: 16px !important;
      background: rgba(0, 0, 0, 0.58) !important;
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
      font-size: 15px !important;
      line-height: 1.45 !important;
      text-align: left !important;
    }

    #ago-settings-overlay[hidden] {
      display: none !important;
    }

    #ago-settings-overlay *,
    #ago-settings-overlay *::before,
    #ago-settings-overlay *::after {
      box-sizing: border-box !important;
    }

    #ago-settings-overlay .ago-panel {
      width: min(580px, 100%) !important;
      max-height: min(86vh, 760px) !important;
      display: flex !important;
      flex-direction: column !important;
      overflow: hidden !important;
      border: 1px solid var(--bs-border-color, #454a52) !important;
      border-radius: 14px !important;
      background: var(--bs-body-bg, #1b1d21) !important;
      color: var(--bs-body-color, #f1f1f1) !important;
      box-shadow: 0 18px 60px rgba(0, 0, 0, 0.55) !important;
    }

    #ago-settings-overlay .ago-panel__head {
      display: flex !important;
      align-items: flex-start !important;
      justify-content: space-between !important;
      gap: 16px !important;
      padding: 18px 20px 14px !important;
      border-bottom: 1px solid var(--bs-border-color, #454a52) !important;
    }

    #ago-settings-overlay .ago-panel__title {
      margin: 0 !important;
      font-size: 1.12rem !important;
      font-weight: 700 !important;
      line-height: 1.3 !important;
      color: inherit !important;
    }

    #ago-settings-overlay .ago-panel__site {
      margin-top: 4px !important;
      font-size: 0.82rem !important;
      color: var(--bs-secondary-color, #9aa0a6) !important;
    }

    #ago-settings-overlay .ago-panel__close {
      flex: 0 0 auto !important;
      width: 34px !important;
      height: 34px !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      margin: -4px -6px 0 0 !important;
      padding: 0 !important;
      border: 0 !important;
      border-radius: 8px !important;
      background: transparent !important;
      color: inherit !important;
      font: inherit !important;
      font-size: 24px !important;
      line-height: 1 !important;
      cursor: pointer !important;
      opacity: 0.7 !important;
    }

    #ago-settings-overlay .ago-panel__close:hover,
    #ago-settings-overlay .ago-panel__close:focus-visible {
      opacity: 1 !important;
      background: var(--bs-tertiary-bg, rgba(127, 127, 127, 0.15)) !important;
      outline: none !important;
    }

    #ago-settings-overlay .ago-panel__body {
      flex: 1 1 auto !important;
      min-height: 0 !important;
      overflow-y: auto !important;
      padding: 16px 20px 8px !important;
    }

    #ago-settings-overlay .ago-panel__field {
      margin-bottom: 18px !important;
    }

    #ago-settings-overlay .ago-panel__field label {
      display: block !important;
      margin-bottom: 6px !important;
      font-size: 0.88rem !important;
      font-weight: 600 !important;
      color: inherit !important;
    }

    #ago-settings-overlay .ago-panel__select {
      width: 100% !important;
      padding: 8px 10px !important;
      border: 1px solid var(--bs-border-color, #454a52) !important;
      border-radius: 8px !important;
      background: var(--bs-body-bg, #1b1d21) !important;
      color: var(--bs-body-color, inherit) !important;
      font: inherit !important;
      font-size: 0.92rem !important;
      line-height: 1.35 !important;
    }

    #ago-settings-overlay .ago-panel__select:focus-visible {
      outline: 2px solid var(--bs-primary, #0d6efd) !important;
      outline-offset: 1px !important;
    }

    #ago-settings-overlay .ago-panel__hint {
      margin-top: 6px !important;
      font-size: 0.82rem !important;
      color: var(--bs-secondary-color, #9aa0a6) !important;
    }

    #ago-settings-overlay .ago-panel__section-title {
      display: flex !important;
      align-items: baseline !important;
      gap: 6px !important;
      margin: 0 0 8px !important;
      font-size: 0.88rem !important;
      font-weight: 600 !important;
    }

    #ago-settings-overlay .ago-panel__count {
      font-weight: 400 !important;
      color: var(--bs-secondary-color, #9aa0a6) !important;
    }

    #ago-settings-overlay .ago-panel__list {
      display: flex !important;
      flex-direction: column !important;
      border: 1px solid var(--bs-border-color, #454a52) !important;
      border-radius: 10px !important;
      overflow: hidden !important;
    }

    #ago-settings-overlay .ago-panel__empty {
      padding: 18px 16px !important;
      color: var(--bs-secondary-color, #9aa0a6) !important;
      font-size: 0.9rem !important;
      text-align: center !important;
    }

    #ago-settings-overlay .ago-user-row {
      display: flex !important;
      align-items: center !important;
      justify-content: space-between !important;
      gap: 12px !important;
      padding: 10px 12px !important;
      border-bottom: 1px solid var(--bs-border-color, #454a52) !important;
    }

    #ago-settings-overlay .ago-user-row:last-child {
      border-bottom: 0 !important;
    }

    #ago-settings-overlay .ago-user-row__info {
      min-width: 0 !important;
    }

    #ago-settings-overlay .ago-user-row__name {
      overflow: hidden !important;
      text-overflow: ellipsis !important;
      white-space: nowrap !important;
      font-weight: 600 !important;
      color: inherit !important;
    }

    #ago-settings-overlay .ago-user-row__meta {
      margin-top: 2px !important;
      font-size: 0.8rem !important;
      color: var(--bs-secondary-color, #9aa0a6) !important;
    }

    #ago-settings-overlay .ago-panel__foot {
      display: flex !important;
      flex-wrap: wrap !important;
      align-items: center !important;
      justify-content: flex-end !important;
      gap: 8px !important;
      padding: 14px 20px 18px !important;
      border-top: 1px solid var(--bs-border-color, #454a52) !important;
    }

    #ago-settings-overlay .ago-panel__btn {
      padding: 8px 14px !important;
      border: 1px solid var(--bs-border-color, #454a52) !important;
      border-radius: 8px !important;
      background: transparent !important;
      color: inherit !important;
      font: inherit !important;
      font-size: 0.88rem !important;
      font-weight: 500 !important;
      line-height: 1.35 !important;
      cursor: pointer !important;
      white-space: nowrap !important;
      transition: background-color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease !important;
    }

    #ago-settings-overlay .ago-panel__btn:hover,
    #ago-settings-overlay .ago-panel__btn:focus-visible {
      background: var(--bs-tertiary-bg, rgba(127, 127, 127, 0.14)) !important;
      outline: none !important;
    }

    #ago-settings-overlay .ago-panel__btn:disabled {
      opacity: 0.45 !important;
      cursor: default !important;
    }

    #ago-settings-overlay .ago-panel__btn--small {
      flex: 0 0 auto !important;
      padding: 5px 10px !important;
      font-size: 0.82rem !important;
    }

    #ago-settings-overlay .ago-panel__btn--danger {
      color: var(--bs-danger, #dc3545) !important;
      border-color: currentColor !important;
    }

    #ago-settings-overlay .ago-panel__btn--danger:hover,
    #ago-settings-overlay .ago-panel__btn--danger:focus-visible {
      background: rgba(220, 53, 69, 0.1) !important;
    }

    #ago-settings-overlay .ago-panel__btn--primary {
      border-color: var(--bs-primary, #0d6efd) !important;
      background: var(--bs-primary, #0d6efd) !important;
      color: #fff !important;
    }

    #ago-settings-overlay .ago-panel__btn--primary:hover,
    #ago-settings-overlay .ago-panel__btn--primary:focus-visible {
      background: var(--bs-primary, #0d6efd) !important;
      filter: brightness(1.08) !important;
    }

    @media (max-width: 575.98px) {
      #ago-settings-overlay {
        padding: 10px !important;
      }

      #ago-settings-overlay .ago-panel__head,
      #ago-settings-overlay .ago-panel__body,
      #ago-settings-overlay .ago-panel__foot {
        padding-left: 14px !important;
        padding-right: 14px !important;
      }

      #ago-settings-overlay .ago-panel__foot {
        justify-content: stretch !important;
      }

      #ago-settings-overlay .ago-panel__foot .ago-panel__btn {
        flex: 1 1 auto !important;
      }
    }
  `;

  let settings = null;
  let index = {
    entries: [],
    ids: new Map(),
    nameOnly: new Set(),
    names: new Map(),
  };

  let scheduleTimer = 0;

  // Пользователи, сообщения которых временно показаны в этой ветке (по ключу записи списка).
  let revealedUsers = new Set();
  // Игнорируемые авторы, чьи сообщения есть в загруженной части ветки: key -> { key, id, name, count }.
  let threadUsers = new Map();
  let threadUiSignature = '';
  let threadPanelSignature = '';

  let threadToggle = null;
  let threadPanel = null;
  let threadPanelRefs = null;
  let threadPanelOpen = false;

  let panel = null;
  let panelRefs = null;
  let lastFocusedBeforePanel = null;
  let clearArmed = false;
  let clearTimer = 0;

  // ---------------------------------------------------------------------------
  // Настройки и хранилище
  // ---------------------------------------------------------------------------

  function normalizeName(name) {
    return String(name || '').replace(/\s+/g, ' ').trim().toLowerCase();
  }

  function normalizeForMatch(text) {
    return String(text || '').replace(/\s+/g, ' ').trim().toLowerCase();
  }

  function siteKey() {
    return (location.hostname || 'animego.me').toLowerCase().replace(/^www\./, '');
  }

  function siteLabel() {
    return siteKey();
  }

  function normalizeList(rawList) {
    const out = [];
    const seen = new Set();
    if (!Array.isArray(rawList)) return out;

    for (const item of rawList) {
      if (!item || typeof item !== 'object') continue;
      const rawId = item.id === undefined || item.id === null ? '' : String(item.id).trim();
      const id = /^\d+$/.test(rawId) ? rawId : '';
      const name = String(item.name || '').replace(/\s+/g, ' ').trim();
      if (!id && !name) continue;

      const key = id ? `id:${id}` : `name:${normalizeName(name)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ id, name });
    }
    return out;
  }

  function normalizeSettings(raw) {
    let value = raw;
    if (typeof raw === 'string') {
      try {
        value = JSON.parse(raw);
      } catch (e) {
        value = null;
      }
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) value = {};

    const siteLists = {};
    if (value.siteLists && typeof value.siteLists === 'object' && !Array.isArray(value.siteLists)) {
      for (const [host, list] of Object.entries(value.siteLists)) {
        const key = String(host || '').toLowerCase().replace(/^www\./, '');
        if (!key) continue;
        const normalized = normalizeList(list);
        if (normalized.length) siteLists[key] = normalized;
      }
    }

    return {
      scope: value.scope === 'global' ? 'global' : 'site',
      siteLists,
      globalList: normalizeList(value.globalList),
    };
  }

  function loadSettings() {
    let raw = null;
    try {
      if (typeof GM_getValue === 'function') raw = GM_getValue(STORAGE_KEY, null);
      else raw = localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      raw = null;
    }
    return normalizeSettings(raw);
  }

  function saveSettings() {
    const serialized = JSON.stringify(settings);
    try {
      if (typeof GM_setValue === 'function') GM_setValue(STORAGE_KEY, serialized);
      else localStorage.setItem(STORAGE_KEY, serialized);
    } catch (e) {
      console.warn('[AnimeGO Ignore] Не удалось сохранить настройки:', e);
    }
  }

  function getActiveList() {
    if (settings.scope === 'global') return settings.globalList;
    const key = siteKey();
    if (!Array.isArray(settings.siteLists[key])) settings.siteLists[key] = [];
    return settings.siteLists[key];
  }

  function entryKey(entry) {
    return entry && entry.id ? `id:${entry.id}` : `name:${normalizeName(entry && entry.name)}`;
  }

  function rebuildIndex() {
    const list = getActiveList();
    const ids = new Map();
    const nameOnly = new Set();
    const names = new Map();

    for (const entry of list) {
      if (entry.id) ids.set(String(entry.id), entry);
      else if (entry.name) nameOnly.add(normalizeName(entry.name));

      if (entry.name) {
        const key = normalizeName(entry.name);
        if (key && !names.has(key)) names.set(key, entry);
      }
    }

    index = { entries: list, ids, nameOnly, names };
    return index;
  }

  function getIgnoredKey(user) {
    if (!user) return '';
    const id = user.id ? String(user.id) : '';
    if (id && index.ids.has(id)) return entryKey(index.ids.get(id));

    // Запись, добавленная вручную только по нику, тоже должна срабатывать.
    const name = normalizeName(user.name);
    if (name && index.nameOnly.has(name)) return `name:${name}`;
    return '';
  }

  function isUserIgnored(user) {
    return Boolean(getIgnoredKey(user));
  }

  function isUserTemporarilyShown(user) {
    const key = getIgnoredKey(user);
    return Boolean(key && revealedUsers.has(key));
  }

  function quoteUserLabel(id, name) {
    const uid = id ? String(id).trim() : '';
    const rawName = String(name || '').trim();

    if (uid) {
      if (!index.ids.has(uid)) return null;
      const entry = index.ids.get(uid);
      return { key: entryKey(entry), label: entry.name || rawName || 'скрытого пользователя' };
    }

    const normalized = normalizeName(rawName);
    if (!normalized) return null;
    if (index.names.has(normalized)) {
      const entry = index.names.get(normalized);
      return { key: entryKey(entry), label: entry.name || rawName };
    }
    if (index.nameOnly.has(normalized)) {
      return { key: `name:${normalized}`, label: rawName };
    }
    return null;
  }

  function resetTemporaryReveals() {
    revealedUsers = new Set();
  }

  function commitSettingsChange() {
    resetTemporaryReveals();
    saveSettings();
    rebuildIndex();
    scanPage();
    renderPanelIfOpen();
    refreshReadMore();
  }

  function toggleIgnoredUser(user) {
    if (!user || (!user.id && !user.name)) return;
    const list = getActiveList();
    const userId = user.id ? String(user.id) : '';
    const userName = normalizeName(user.name);

    let existing = -1;
    if (userId) {
      existing = list.findIndex((entry) => entry.id && String(entry.id) === userId);
    } else {
      existing = list.findIndex((entry) => !entry.id && normalizeName(entry.name) === userName);
    }

    if (existing >= 0) {
      list.splice(existing, 1);
    } else {
      // Если раньше пользователь был добавлен только по нику, заменяем запись на точную (с ID).
      if (userId) {
        for (let i = list.length - 1; i >= 0; i -= 1) {
          const entry = list[i];
          if (!entry.id && normalizeName(entry.name) === normalizeName(user.name)) list.splice(i, 1);
        }
      }
      list.push({ id: userId, name: String(user.name || '').replace(/\s+/g, ' ').trim() });
    }

    commitSettingsChange();
  }

  function removeIgnoredEntry(entry) {
    const list = getActiveList();
    const key = entryKey(entry);
    const pos = list.findIndex((item) => entryKey(item) === key);
    if (pos >= 0) {
      list.splice(pos, 1);
      commitSettingsChange();
    }
  }

  // ---------------------------------------------------------------------------
  // Извлечение данных из DOM
  // ---------------------------------------------------------------------------

  function directChildByClass(parent, className) {
    if (!parent) return null;
    for (const child of parent.children) {
      if (child.classList && child.classList.contains(className)) return child;
    }
    return null;
  }

  function getCommentId(comment) {
    const dataId = comment.getAttribute('data-id');
    if (dataId) return String(dataId).trim();
    const domId = comment.id || '';
    return domId.startsWith('comment-') ? domId.slice('comment-'.length) : '';
  }

  function parseUserAnchor(anchor) {
    if (!anchor) return null;
    const href = anchor.getAttribute('href') || '';
    const match = href.match(/\/user\/(\d+)(?:[/?#]|$)/);
    const id = match ? match[1] : '';
    const name = String(anchor.getAttribute('title') || anchor.textContent || '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!id && !name) return null;
    return { id, name };
  }

  function extractCommentAuthor(item) {
    if (!item) return null;

    const authorLinks = item.querySelectorAll('.comment__author__name > a[href]');
    for (const link of authorLinks) {
      if (!(link.getAttribute('href') || '').includes('/user/')) continue;
      const user = parseUserAnchor(link);
      if (user) return user;
    }

    const avatarLink = item.querySelector('.comment__avatar a[href*="/user/"]');
    if (avatarLink) return parseUserAnchor(avatarLink);
    return null;
  }

  function getBodyTextForQuoteMatch(body) {
    const clone = body.cloneNode(true);
    clone
      .querySelectorAll(`.ago-quote-bar, ${QUOTE_SELECTOR}`)
      .forEach((node) => node.remove());
    return normalizeForMatch(clone.textContent || '');
  }

  // ---------------------------------------------------------------------------
  // Кнопка «Игнорировать» рядом с ником
  // ---------------------------------------------------------------------------

  function handleIgnoreButtonClick(event) {
    event.preventDefault();
    event.stopPropagation();
    const btn = event.currentTarget;
    toggleIgnoredUser({
      id: btn.dataset.agoUserId || '',
      name: btn.dataset.agoUserName || '',
    });
  }

  function syncIgnoreButton(btn, user) {
    const ignored = isUserIgnored(user);
    const label = ignored ? 'Не игнорировать' : 'Игнорировать';
    if (btn.textContent !== label) btn.textContent = label;

    btn.dataset.agoUserId = user.id || '';
    btn.dataset.agoUserName = user.name || '';
    btn.classList.toggle('ago-ignore-btn--active', ignored);
    btn.setAttribute('aria-pressed', ignored ? 'true' : 'false');

    const title = ignored
      ? `Убрать пользователя ${user.name || ''} из игнорируемых`
      : `Игнорировать пользователя ${user.name || ''}`;
    if (btn.title !== title) btn.title = title;
  }

  function updateAuthorButtons(item, user) {
    const nameWraps = item.querySelectorAll('.comment__author__name');
    for (const nameWrap of nameWraps) {
      const link = nameWrap.querySelector('a[href]');
      if (!link) continue;

      const parent = nameWrap.parentElement;
      if (!parent) continue;
      parent.classList.add('ago-author-header');

      let btn = null;
      for (const child of parent.children) {
        if (child.classList && child.classList.contains('ago-ignore-btn')) {
          btn = child;
          break;
        }
      }

      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ago-ignore-btn';
        btn.addEventListener('click', handleIgnoreButtonClick);
        nameWrap.insertAdjacentElement('afterend', btn);
      }

      syncIgnoreButton(btn, user);
    }
  }

  // ---------------------------------------------------------------------------
  // Скрытие комментариев и временный показ
  // ---------------------------------------------------------------------------

  function applyCommentHiddenState(comment, hidden, temporarilyShown) {
    comment.classList.toggle('ago-comment-hidden', hidden);
    comment.classList.toggle('ago-temp-revealed', temporarilyShown);
    if (!hidden) comment.classList.remove('ago-comment-no-visible');

    // Убираем возможные заглушки от старых версий скрипта.
    for (const child of comment.children) {
      if (child.classList && child.classList.contains('ago-collapsed-bar')) child.remove();
    }
  }

  function toggleUserReveal(key) {
    if (!key) return;
    if (revealedUsers.has(key)) revealedUsers.delete(key);
    else revealedUsers.add(key);
    scanPage();
    refreshReadMore();
  }

  // ---------------------------------------------------------------------------
  // Цитаты и ссылки «в ответ на»
  // ---------------------------------------------------------------------------

  function hasQuoteAncestor(el, body) {
    let parent = el.parentElement;
    while (parent && parent !== body) {
      if (parent.matches(QUOTE_SELECTOR)) return true;
      parent = parent.parentElement;
    }
    return false;
  }

  function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function namePattern(name) {
    return escapeRegExp(String(name || '').trim()).replace(/\s+/g, '\\s+');
  }

  function detectQuoteLabel(quote, ignoredTexts, ignoredComments) {
    // 1. Явные data-атрибуты автора цитаты на самом элементе или внутри него.
    const nodes = [quote, ...quote.querySelectorAll('*')];
    for (const node of nodes) {
      let id = '';
      let name = '';
      for (const attr of QUOTE_ATTR_IDS) {
        const value = node.getAttribute ? node.getAttribute(attr) : null;
        if (value && /^\d+$/.test(value.trim())) {
          id = value.trim();
          break;
        }
      }
      for (const attr of QUOTE_ATTR_NAMES) {
        const value = node.getAttribute ? node.getAttribute(attr) : null;
        if (value && value.trim()) {
          name = value.trim();
          break;
        }
      }

      if (id) {
        const matched = quoteUserLabel(id, name);
        if (matched) return matched;

        // Если автор цитаты явно указан и это не игнорируемый пользователь — дальше не гадаем.
        const explicitAuthorNode = node === quote || (
          node.matches &&
          node.matches('.quote__author, .quote-author, .quote__user, .quote-user, .quote__name, .quote-name, .quote__header')
        );
        if (explicitAuthorNode) return null;
        continue;
      }
      if (name) {
        const matched = quoteUserLabel('', name);
        if (matched) return matched;
      }
    }

    // 2. Ссылка на профиль игнорируемого пользователя внутри цитаты.
    for (const link of quote.querySelectorAll('a[href]')) {
      const href = link.getAttribute('href') || '';
      if (href.includes('/user/')) {
        const user = parseUserAnchor(link);
        const matched = user ? quoteUserLabel(user.id, user.name) : null;
        if (matched) return matched;
      }

      const commentMatch = href.match(/#comment-(\d+)/);
      if (commentMatch && ignoredComments.has(commentMatch[1])) {
        return ignoredComments.get(commentMatch[1]);
      }
    }

    // 3. Подпись в начале цитаты: «Имя пишет:», «Цитата: Имя», «@Имя», «Имя:».
    const head = String(quote.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 220);
    if (head) {
      for (const entry of index.entries) {
        if (!entry.name) continue;
        const pattern = namePattern(entry.name);
        if (!pattern) continue;

        const boundary = '(?=$|[\\s:：,.;!?—\\-–)»"”\'])';
        const prefix = '(?:>\\s*)?(?:цитата\\s*[:\\-—]?\\s*)?(?:[—–-]\\s*)?(?:[«"“\']\\s*)?(?:@|пользователь\\s+)?';
        const leading = new RegExp(`^${prefix}${pattern}${boundary}`, 'iu');
        const said = new RegExp(`^(?:>\\s*)?${pattern}\\s+(?:пишет|написал|написала|сказал|сказала)${boundary}`, 'iu');

        if (leading.test(head) || said.test(head)) return { key: entryKey(entry), label: entry.name };
      }
    }

    // 4. Цитата без подписи, но с текстом игнорируемого комментария.
    const quoteText = normalizeForMatch(quote.textContent || '');
    if (quoteText.length >= 20 && ignoredTexts.length) {
      for (const item of ignoredTexts) {
        if (!item.text || item.text.length < 25) continue;
        const probeFromIgnored = item.text.slice(0, 48);
        const probeFromQuote = quoteText.slice(0, 48);
        if (quoteText.includes(probeFromIgnored) || item.text.includes(probeFromQuote)) {
          return { key: item.key, label: item.label };
        }
      }
    }

    return null;
  }

  function processQuotes(body, ignoredTexts, ignoredComments) {
    const quotes = Array.from(body.querySelectorAll(QUOTE_SELECTOR)).filter(
      (quote) => !hasQuoteAncestor(quote, body)
    );

    for (const quote of quotes) {
      const match = detectQuoteLabel(quote, ignoredTexts, ignoredComments);
      const hide = Boolean(match && !revealedUsers.has(match.key));
      quote.classList.toggle('ago-quote-hidden', hide);
    }

    // На случай, если в DOM остались заглушки от предыдущей версии скрипта.
    for (const bar of body.querySelectorAll('.ago-quote-bar')) bar.remove();
  }

  function hideIgnoredReplyTargets(item) {
    const replyLinks = item.querySelectorAll('.comment__author__reply');
    for (const replyLink of replyLinks) {
      const target = parseUserAnchor(replyLink);
      const hide = Boolean(target && isUserIgnored(target) && !isUserTemporarilyShown(target));
      replyLink.classList.toggle('ago-reply-target-hidden', hide);

      const icon = replyLink.previousElementSibling;
      if (icon && icon.classList.contains('comment__icon-reply')) {
        icon.classList.toggle('ago-reply-target-hidden', hide);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Боковая кнопка и панель скрытых сообщений ветки
  // ---------------------------------------------------------------------------

  const THREAD_TOGGLE_HTML = `
    <svg class="ago-icon-eye-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20C5 20 1 12 1 12a18.45 18.45 0 0 1 5.06-5.94"></path>
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path>
      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"></path>
      <line x1="1" y1="1" x2="23" y2="23"></line>
    </svg>
    <svg class="ago-icon-eye" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
      <circle cx="12" cy="12" r="3"></circle>
    </svg>
    <span class="ago-thread-badge" hidden></span>
  `;

  const THREAD_PANEL_HTML = `
    <div class="ago-tp__head">
      <div class="ago-tp__title">Скрытые в ветке <span class="ago-tp__total" data-ago-tp-total></span></div>
      <div class="ago-tp__head-actions">
        <button type="button" class="ago-tp__icon-btn" data-ago-tp-settings title="Настройки игнорирования" aria-label="Настройки игнорирования">⚙</button>
        <button type="button" class="ago-tp__icon-btn" data-ago-tp-close title="Закрыть" aria-label="Закрыть">×</button>
      </div>
    </div>
    <div class="ago-tp__body" data-ago-tp-list></div>
    <div class="ago-tp__foot">Показ сообщений действует временно — до перезагрузки страницы.</div>
  `;

  function formatMessageCount(count) {
    const n = Math.max(0, Number(count) || 0);
    const mod10 = n % 10;
    const mod100 = n % 100;
    let word = 'сообщений';
    if (mod10 === 1 && mod100 !== 11) word = 'сообщение';
    else if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) word = 'сообщения';
    return `${n} ${word}`;
  }

  function ensureThreadUi() {
    if (!threadToggle || !threadToggle.isConnected) {
      threadToggle = document.createElement('button');
      threadToggle.type = 'button';
      threadToggle.id = THREAD_TOGGLE_ID;
      threadToggle.hidden = true;
      threadToggle.setAttribute('aria-label', 'Скрытые сообщения в этой ветке');
      threadToggle.setAttribute('aria-expanded', 'false');
      threadToggle.title = 'Скрытые сообщения в этой ветке';
      threadToggle.innerHTML = THREAD_TOGGLE_HTML;
      threadToggle.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (threadPanelOpen) {
          closeThreadPanel();
          updateThreadUi();
        } else {
          openThreadPanel();
        }
      });
      document.documentElement.appendChild(threadToggle);
      threadUiSignature = '';
    }

    if (!threadPanel || !threadPanel.isConnected) {
      threadPanel = document.createElement('div');
      threadPanel.id = THREAD_PANEL_ID;
      threadPanel.hidden = true;
      threadPanel.setAttribute('role', 'dialog');
      threadPanel.setAttribute('aria-label', 'Скрытые сообщения в этой ветке');
      threadPanel.innerHTML = THREAD_PANEL_HTML;
      threadPanel.hidden = !threadPanelOpen;
      document.documentElement.appendChild(threadPanel);
      threadPanelSignature = '';

      threadPanelRefs = {
        total: threadPanel.querySelector('[data-ago-tp-total]'),
        list: threadPanel.querySelector('[data-ago-tp-list]'),
        close: threadPanel.querySelector('[data-ago-tp-close]'),
        settings: threadPanel.querySelector('[data-ago-tp-settings]'),
      };

      threadPanelRefs.close.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        closeThreadPanel();
        updateThreadUi();
      });

      threadPanelRefs.settings.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        closeThreadPanel();
        openPanel();
      });

      document.addEventListener('click', (event) => {
        if (!threadPanelOpen) return;
        if (threadPanel && threadPanel.contains(event.target)) return;
        if (threadToggle && threadToggle.contains(event.target)) return;
        closeThreadPanel();
        updateThreadUi();
      });

      document.addEventListener(
        'keydown',
        (event) => {
          if (event.key !== 'Escape' || !threadPanelOpen) return;
          // Если открыта большая панель настроек, Escape сначала закрывает её.
          if (panel && !panel.hidden) return;
          event.preventDefault();
          event.stopPropagation();
          closeThreadPanel();
          updateThreadUi();
        },
        true
      );
    }
  }

  function updateThreadUi() {
    if (!document.documentElement) return;
    ensureThreadUi();

    const users = Array.from(threadUsers.values());
    let hiddenTotal = 0;
    for (const item of users) {
      if (!revealedUsers.has(item.key)) hiddenTotal += item.count;
    }

    const visible = users.length > 0;
    if (!visible && threadPanelOpen) closeThreadPanel();
    const allShown = visible && hiddenTotal === 0;

    const sig = `${visible ? 1 : 0}|${hiddenTotal}|${users.length}|${allShown ? 1 : 0}|${threadPanelOpen ? 1 : 0}`;
    if (sig !== threadUiSignature) {
      threadUiSignature = sig;
      threadToggle.hidden = !visible;

      if (visible) {
        threadToggle.classList.toggle('ago-thread-toggle--shown', allShown);
        const badge = threadToggle.querySelector('.ago-thread-badge');
        if (badge) {
          badge.hidden = hiddenTotal === 0;
          const badgeText = String(hiddenTotal);
          if (badge.textContent !== badgeText) badge.textContent = badgeText;
        }

        const label = allShown
          ? 'Сообщения игнорируемых пользователей временно показаны'
          : `Скрытых сообщений в ветке: ${hiddenTotal}`;
        threadToggle.title = label;
        threadToggle.setAttribute('aria-label', label);
        threadToggle.setAttribute('aria-expanded', threadPanelOpen ? 'true' : 'false');
      }
    }

    if (threadPanelOpen) renderThreadPanel(users, hiddenTotal);
  }

  function renderThreadPanel(users, hiddenTotal) {
    if (!threadPanelRefs) return;

    const signature = `${hiddenTotal}#` + users
      .map((item) => `${item.key}|${item.count}|${item.name}|${item.id}|${revealedUsers.has(item.key) ? '1' : '0'}`)
      .join('||');

    if (signature === threadPanelSignature) return;
    threadPanelSignature = signature;

    threadPanelRefs.total.textContent = hiddenTotal > 0
      ? `· скрыто ${formatMessageCount(hiddenTotal)}`
      : '· всё показано';
    threadPanelRefs.list.replaceChildren();

    for (const item of users) {
      const shown = revealedUsers.has(item.key);

      const row = document.createElement('div');
      row.className = 'ago-tp__user';

      const top = document.createElement('div');
      top.className = 'ago-tp__user-top';

      const name = document.createElement('div');
      name.className = 'ago-tp__user-name';
      name.textContent = item.name || 'Без имени';
      name.title = item.name || '';

      const count = document.createElement('div');
      count.className = 'ago-tp__user-count';
      count.textContent = formatMessageCount(item.count);

      top.append(name, count);

      const actions = document.createElement('div');
      actions.className = 'ago-tp__user-actions';

      if (shown) {
        const status = document.createElement('span');
        status.className = 'ago-tp__shown';
        status.textContent = 'показаны временно';
        actions.appendChild(status);
      }

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'ago-tp__btn';
      toggleBtn.textContent = shown ? 'Скрыть' : 'Показать';
      toggleBtn.title = shown
        ? 'Скрыть сообщения этого пользователя снова'
        : 'Временно показать сообщения этого пользователя в ветке';
      toggleBtn.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        toggleUserReveal(item.key);
      });
      actions.appendChild(toggleBtn);

      const unblockBtn = document.createElement('button');
      unblockBtn.type = 'button';
      unblockBtn.className = 'ago-tp__btn ago-tp__btn--danger';
      unblockBtn.textContent = 'Разблокировать';
      unblockBtn.title = `Убрать пользователя ${item.name || ''} из игнорируемых`;
      unblockBtn.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        const entry = index.ids.get(String(item.id || '')) || index.names.get(normalizeName(item.name)) || null;
        if (entry) removeIgnoredEntry({ id: entry.id, name: entry.name });
        else removeIgnoredEntry({ id: item.id, name: item.name });
      });
      actions.appendChild(unblockBtn);

      row.append(top, actions);
      threadPanelRefs.list.appendChild(row);
    }
  }

  function openThreadPanel() {
    ensureThreadUi();
    if (!threadUsers.size) return;
    threadPanelOpen = true;
    threadPanel.hidden = false;
    updateThreadUi();
    window.requestAnimationFrame(() => {
      if (threadPanelRefs && threadPanelOpen) threadPanelRefs.close.focus();
    });
  }

  function closeThreadPanel() {
    threadPanelOpen = false;
    if (threadPanel) threadPanel.hidden = true;
    threadPanelSignature = '';
  }

  // ---------------------------------------------------------------------------
  // Основной проход по странице
  // ---------------------------------------------------------------------------

  function scanPage() {
    if (!document.documentElement) return;
    ensureStyles();
    rebuildIndex();
    ensureSettingsButton();

    const activeKeys = new Set(index.entries.map((entry) => entryKey(entry)));
    for (const key of Array.from(revealedUsers)) {
      if (!activeKeys.has(key)) revealedUsers.delete(key);
    }

    const comments = Array.from(document.querySelectorAll('.comment'));
    const records = [];
    const ignoredTexts = [];
    const ignoredComments = new Map();
    const nextThreadUsers = new Map();

    for (const comment of comments) {
      const item = directChildByClass(comment, 'comment__item');
      if (!item) continue;

      const user = extractCommentAuthor(item);
      if (!user) continue;

      const body = item.querySelector('.comment__body');
      updateAuthorButtons(item, user);

      const key = getIgnoredKey(user);
      const ignored = Boolean(key);
      const temporarilyShown = ignored && revealedUsers.has(key);
      const hidden = ignored && !temporarilyShown;

      if (ignored) {
        const existing = nextThreadUsers.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          nextThreadUsers.set(key, {
            key,
            id: user.id || '',
            name: user.name || 'Без имени',
            count: 1,
          });
        }

        const cid = getCommentId(comment);
        const label = user.name || 'скрытого пользователя';
        if (cid) ignoredComments.set(cid, { key, label });
        if (body) {
          const text = getBodyTextForQuoteMatch(body);
          if (text.length >= 25) ignoredTexts.push({ key, text, label });
        }
      }

      records.push({ comment, item, body, user, key, hidden, temporarilyShown });
    }

    const hiddenComments = new Set();

    for (const record of records) {
      applyCommentHiddenState(record.comment, record.hidden, record.temporarilyShown);
      if (record.hidden) hiddenComments.add(record.comment);
      hideIgnoredReplyTargets(record.item);
      if (record.body) processQuotes(record.body, ignoredTexts, ignoredComments);
    }

    // Скрытый комментарий остаётся в DOM только как контейнер для видимых ответов других пользователей.
    for (const record of records) {
      if (!record.hidden) continue;

      let hasVisibleDescendant = false;
      const childrenWrap = directChildByClass(record.comment, 'comment__children');
      if (childrenWrap) {
        for (const descendant of childrenWrap.querySelectorAll('.comment')) {
          if (!hiddenComments.has(descendant)) {
            hasVisibleDescendant = true;
            break;
          }
        }
      }
      record.comment.classList.toggle('ago-comment-no-visible', !hasVisibleDescendant);
    }

    // Если все ответы в ветке скрыты, убираем и блок «Другие ответы», и отступы под ним.
    const childrenWraps = document.querySelectorAll('.comment__children');
    for (const wrap of childrenWraps) {
      let hasVisibleComment = false;
      for (const descendant of wrap.querySelectorAll('.comment')) {
        if (!hiddenComments.has(descendant)) {
          hasVisibleComment = true;
          break;
        }
      }
      wrap.classList.toggle('ago-children-all-hidden', !hasVisibleComment);
    }

    // Убираем возможные заглушки от предыдущей версии скрипта.
    const legacyBars = document.querySelectorAll('.ago-collapsed-bar, .ago-quote-bar');
    for (const bar of legacyBars) bar.remove();

    threadUsers = nextThreadUsers;
    updateThreadUi();
    updateSettingsButtonLabel();
  }

  function scheduleScan() {
    if (scheduleTimer) return;
    scheduleTimer = window.setTimeout(() => {
      scheduleTimer = 0;
      scanPage();
    }, 70);
  }

  function refreshReadMore() {
    const bodies = document.querySelectorAll('.comment__body');
    for (const body of bodies) {
      try {
        body.dispatchEvent(new Event('read-more:refresh', { bubbles: true }));
      } catch (e) {
        // Сайт может изменить контроллер read-more — это не критично для игнорирования.
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Кнопка настроек рядом с заголовком «Комментарии»
  // ---------------------------------------------------------------------------

  function findCommentsHeading() {
    const root = document.getElementById('comments');
    if (root) {
      const heading = root.querySelector('h2');
      if (heading) return heading;

      const list = root.querySelector('.comments');
      if (list && list.parentElement) {
        const parentHeading = list.parentElement.querySelector('h2');
        if (parentHeading) return parentHeading;
      }
    }

    const list = document.querySelector('.comments');
    if (list) {
      if (list.parentElement) {
        const parentHeading = list.parentElement.querySelector('h2');
        if (parentHeading) return parentHeading;
      }
      const previous = list.previousElementSibling;
      if (previous && previous.tagName === 'H2') return previous;
    }

    return null;
  }

  function ensureSettingsButton() {
    const heading = findCommentsHeading();
    if (!heading || !heading.parentElement) return;

    let btn = null;
    for (const child of heading.parentElement.children) {
      if (child.classList && child.classList.contains('ago-settings-btn')) {
        btn = child;
        break;
      }
    }

    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ago-settings-btn';
      btn.title = 'Настройки игнорирования пользователей';
      btn.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        openPanel();
      });
      heading.insertAdjacentElement('afterend', btn);
    }

    updateSettingsButtonLabel(btn);
  }

  function updateSettingsButtonLabel(btn) {
    const button = btn || document.querySelector('.ago-settings-btn');
    if (!button) return;
    const label = `Игнорируемые: ${getActiveList().length}`;
    if (button.textContent !== label) button.textContent = label;
  }

  // ---------------------------------------------------------------------------
  // Панель настроек
  // ---------------------------------------------------------------------------

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);
  }

  function ensurePanel() {
    if (panel && panel.isConnected) return;

    panel = document.createElement('div');
    panel.id = PANEL_ID;
    panel.hidden = true;
    panel.innerHTML = `
      <div class="ago-panel" role="dialog" aria-modal="true" aria-labelledby="ago-panel-title" tabindex="-1">
        <div class="ago-panel__head">
          <div>
            <div class="ago-panel__title" id="ago-panel-title">Игнорирование пользователей</div>
            <div class="ago-panel__site" data-ago-site></div>
          </div>
          <button type="button" class="ago-panel__close" data-ago-close aria-label="Закрыть" title="Закрыть">×</button>
        </div>
        <div class="ago-panel__body">
          <div class="ago-panel__field">
            <label for="ago-scope-select">Где хранить список</label>
            <select id="ago-scope-select" class="ago-panel__select">
              <option value="site">Только этот сайт</option>
              <option value="global">Общий список (все поддерживаемые сайты)</option>
            </select>
            <div class="ago-panel__hint" data-ago-scope-hint></div>
          </div>
          <div class="ago-panel__section-title">
            Игнорируемые пользователи
            <span class="ago-panel__count" data-ago-count></span>
          </div>
          <div class="ago-panel__list" data-ago-list></div>
        </div>
        <div class="ago-panel__foot">
          <button type="button" class="ago-panel__btn" data-ago-reveal-all>Показать всё скрытое</button>
          <button type="button" class="ago-panel__btn ago-panel__btn--danger" data-ago-clear>Очистить список</button>
          <button type="button" class="ago-panel__btn ago-panel__btn--primary" data-ago-done>Готово</button>
        </div>
      </div>
    `;

    document.documentElement.appendChild(panel);

    panelRefs = {
      dialog: panel.querySelector('.ago-panel'),
      site: panel.querySelector('[data-ago-site]'),
      scope: panel.querySelector('#ago-scope-select'),
      scopeHint: panel.querySelector('[data-ago-scope-hint]'),
      count: panel.querySelector('[data-ago-count]'),
      list: panel.querySelector('[data-ago-list]'),
      close: panel.querySelector('[data-ago-close]'),
      done: panel.querySelector('[data-ago-done]'),
      clear: panel.querySelector('[data-ago-clear]'),
      revealAll: panel.querySelector('[data-ago-reveal-all]'),
    };

    panel.addEventListener('click', (event) => {
      if (event.target === panel) closePanel();
    });

    panelRefs.close.addEventListener('click', closePanel);
    panelRefs.done.addEventListener('click', closePanel);

    panelRefs.scope.addEventListener('change', () => {
      settings.scope = panelRefs.scope.value === 'global' ? 'global' : 'site';
      closeClearConfirm();
      commitSettingsChange();
    });

    panelRefs.revealAll.addEventListener('click', () => {
      revealAllTemporarily();
    });

    panelRefs.clear.addEventListener('click', handleClearClick);

    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape' && panel && !panel.hidden) {
          event.preventDefault();
          event.stopPropagation();
          closePanel();
        }
      },
      true
    );
  }

  function closeClearConfirm() {
    clearArmed = false;
    if (clearTimer) {
      window.clearTimeout(clearTimer);
      clearTimer = 0;
    }
    if (panelRefs && panelRefs.clear) {
      panelRefs.clear.textContent = 'Очистить список';
      panelRefs.clear.classList.remove('ago-panel__btn--danger-armed');
    }
  }

  function handleClearClick() {
    const list = getActiveList();
    if (!list.length) return;

    if (!clearArmed) {
      clearArmed = true;
      panelRefs.clear.textContent = 'Нажмите ещё раз, чтобы очистить';
      clearTimer = window.setTimeout(closeClearConfirm, 3500);
      return;
    }

    closeClearConfirm();
    list.length = 0;
    commitSettingsChange();
  }

  function renderPanelIfOpen() {
    if (panel && !panel.hidden) renderPanelContent();
  }

  function renderPanelContent() {
    if (!panelRefs) return;
    const list = getActiveList();

    panelRefs.site.textContent = settings.scope === 'global'
      ? `Сайт: ${siteLabel()} · используется общий список`
      : `Сайт: ${siteLabel()} · отдельный список сайта`;
    panelRefs.scope.value = settings.scope;
    panelRefs.scopeHint.textContent = settings.scope === 'global'
      ? 'Один и тот же список применяется на всех сайтах, где работает скрипт.'
      : `Список хранится отдельно для ${siteLabel()} и не влияет на другие сайты.`;

    panelRefs.count.textContent = `(${list.length})`;
    panelRefs.list.replaceChildren();

    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'ago-panel__empty';
      empty.textContent = 'Список пуст. Нажмите «Игнорировать» рядом с ником в комментариях — пользователь появится здесь.';
      panelRefs.list.appendChild(empty);
    } else {
      for (const entry of list) {
        const row = document.createElement('div');
        row.className = 'ago-user-row';

        const info = document.createElement('div');
        info.className = 'ago-user-row__info';

        const name = document.createElement('div');
        name.className = 'ago-user-row__name';
        name.textContent = entry.name || 'Без имени';

        const meta = document.createElement('div');
        meta.className = 'ago-user-row__meta';
        meta.textContent = entry.id ? `ID пользователя: ${entry.id}` : 'Добавлен по нику (без ID)';

        info.append(name, meta);

        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'ago-panel__btn ago-panel__btn--small';
        remove.textContent = 'Убрать';
        remove.title = `Убрать ${entry.name || 'пользователя'} из игнорируемых`;
        remove.addEventListener('click', () => {
          removeIgnoredEntry({ id: entry.id, name: entry.name });
        });

        row.append(info, remove);
        panelRefs.list.appendChild(row);
      }
    }

    const hasEntries = list.length > 0;
    panelRefs.clear.disabled = !hasEntries;
    if (!hasEntries) closeClearConfirm();
  }

  function openPanel() {
    if (threadPanelOpen) {
      closeThreadPanel();
      updateThreadUi();
    }

    ensureStyles();
    ensurePanel();
    closeClearConfirm();
    lastFocusedBeforePanel = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel.hidden = false;
    renderPanelContent();
    window.requestAnimationFrame(() => {
      if (panelRefs && panel && !panel.hidden) panelRefs.close.focus();
    });
  }

  function closePanel() {
    if (!panel) return;
    panel.hidden = true;
    closeClearConfirm();
    if (lastFocusedBeforePanel && lastFocusedBeforePanel.isConnected && typeof lastFocusedBeforePanel.focus === 'function') {
      lastFocusedBeforePanel.focus();
    }
    lastFocusedBeforePanel = null;
  }

  function revealAllTemporarily() {
    for (const key of threadUsers.keys()) revealedUsers.add(key);
    scanPage();
    refreshReadMore();
  }

  // ---------------------------------------------------------------------------
  // Меню Violentmonkey, события и запуск
  // ---------------------------------------------------------------------------

  function registerMenuCommands() {
    if (typeof GM_registerMenuCommand !== 'function') return;
    try {
      GM_registerMenuCommand('Настройки игнорирования', () => openPanel());
      GM_registerMenuCommand('Переключить список: этот сайт / общий', () => {
        settings.scope = settings.scope === 'global' ? 'site' : 'global';
        commitSettingsChange();
      });
    } catch (e) {
      console.warn('[AnimeGO Ignore] Не удалось зарегистрировать меню:', e);
    }
  }

  function registerStorageListener() {
    if (typeof GM_addValueChangeListener !== 'function') return;
    try {
      GM_addValueChangeListener(STORAGE_KEY, (name, oldValue, newValue, remote) => {
        if (!remote) return;
        settings = normalizeSettings(newValue);
        resetTemporaryReveals();
        rebuildIndex();
        scanPage();
        renderPanelIfOpen();
      });
    } catch (e) {
      console.warn('[AnimeGO Ignore] Не удалось подписаться на изменение настроек:', e);
    }
  }

  function handleTurboNavigation() {
    resetTemporaryReveals();
    scheduleScan();
  }

  function init() {
    if (document.documentElement.dataset.agoIgnoreLoaded === '1') return;
    document.documentElement.dataset.agoIgnoreLoaded = '1';

    settings = loadSettings();
    ensureStyles();
    registerMenuCommands();
    registerStorageListener();

    const observer = new MutationObserver(() => {
      scheduleScan();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });

    document.addEventListener('turbo:load', handleTurboNavigation);
    document.addEventListener('turbo:render', scheduleScan);
    document.addEventListener('turbo:frame-load', scheduleScan);
    document.addEventListener('ajax.success', scheduleScan);
    document.addEventListener('DOMContentLoaded', scheduleScan);
    window.addEventListener('popstate', scheduleScan);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) scheduleScan();
    });

    // Страховка на случай нестандартных обновлений DOM (например, realtime-вставок).
    window.setInterval(scheduleScan, 2500);

    scanPage();
  }

  init();
})();
