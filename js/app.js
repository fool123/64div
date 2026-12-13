/**
 * 周易六十四卦网页端占卜小程序 - 主交互控制器
 */
(function () {
  'use strict';

  const Engine = window.IChingEngine;
  const Storage = window.DivinationStorage;
  const Sound = window.CoinSound || {
    playCoinToss: function () {},
    playInstantCast: function () {},
    playChangingChime: function () {},
    setEnabled: function () {}
  };
  const store = Storage.createStore();

  const POSITION_LABELS = ['初爻', '二爻', '三爻', '四爻', '五爻', '上爻'];
  const STEP_ORDINALS = ['一', '二', '三', '四', '五', '六'];

  const appState = {
    view: 'divination',      // 'divination' | 'history'
    stage: 'home',           // 'home' | 'ritual' | 'result'
    mode: store.getPreferences().divinationMode || 'ritual',
    ritualQuestion: '',
    ritualTosses: [],
    isTossing: false,
    currentResult: null,
    currentRecordId: null,
    historyQuery: '',
    historyFilter: 'all',
    expandedRecordIds: new Set(),
    reopenQuestionAfterUserSwitch: false
  };

  // ==================== DOM 引用 ====================
  const el = {
    brandHomeBtn: document.getElementById('brandHomeBtn'),
    navDivination: document.getElementById('navDivination'),
    navHistory: document.getElementById('navHistory'),
    historyCountBadge: document.getElementById('historyCountBadge'),
    openUserModalBtn: document.getElementById('openUserModalBtn'),
    currentUserSeal: document.getElementById('currentUserSeal'),
    currentUserName: document.getElementById('currentUserName'),
    soundToggleBtn: document.getElementById('soundToggleBtn'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),

    viewDivination: document.getElementById('viewDivination'),
    viewHistory: document.getElementById('viewHistory'),
    stageHome: document.getElementById('stageHome'),
    stageRitual: document.getElementById('stageRitual'),
    stageResult: document.getElementById('stageResult'),

    homeUserName: document.getElementById('homeUserName'),
    homeSwitchUserBtn: document.getElementById('homeSwitchUserBtn'),
    startDivinationBtn: document.getElementById('startDivinationBtn'),
    homeOpenHistoryBtn: document.getElementById('homeOpenHistoryBtn'),
    homeRecentSection: document.getElementById('homeRecentSection'),
    homeRecentUserLabel: document.getElementById('homeRecentUserLabel'),
    homeRecentGrid: document.getElementById('homeRecentGrid'),
    homeViewAllHistoryBtn: document.getElementById('homeViewAllHistoryBtn'),

    ritualQuestionText: document.getElementById('ritualQuestionText'),
    cancelRitualBtn: document.getElementById('cancelRitualBtn'),
    ritualStepPill: document.getElementById('ritualStepPill'),
    ritualStepHint: document.getElementById('ritualStepHint'),
    tossReadout: document.getElementById('tossReadout'),
    tossCoinBtn: document.getElementById('tossCoinBtn'),
    finishRestTossBtn: document.getElementById('finishRestTossBtn'),
    liveYaoStack: document.getElementById('liveYaoStack'),
    coins: [
      document.getElementById('coin0'),
      document.getElementById('coin1'),
      document.getElementById('coin2')
    ],
    coinCaptions: [
      document.getElementById('coinCaption0'),
      document.getElementById('coinCaption1'),
      document.getElementById('coinCaption2')
    ],

    resultContainer: document.getElementById('resultContainer'),

    historyUserChip: document.getElementById('historyUserChip'),
    historyStatsLine: document.getElementById('historyStatsLine'),
    historySwitchUserBtn: document.getElementById('historySwitchUserBtn'),
    historyExportBtn: document.getElementById('historyExportBtn'),
    historyImportBtn: document.getElementById('historyImportBtn'),
    historyClearBtn: document.getElementById('historyClearBtn'),
    historySearchInput: document.getElementById('historySearchInput'),
    historyList: document.getElementById('historyList'),

    questionModal: document.getElementById('questionModal'),
    closeQuestionModalBtn: document.getElementById('closeQuestionModalBtn'),
    modalActiveUserLabel: document.getElementById('modalActiveUserLabel'),
    modalArchiveUserName: document.getElementById('modalArchiveUserName'),
    modalSwitchUserBtn: document.getElementById('modalSwitchUserBtn'),
    questionTextarea: document.getElementById('questionTextarea'),
    questionCharCount: document.getElementById('questionCharCount'),
    questionErrorText: document.getElementById('questionErrorText'),
    skipQuestionBtn: document.getElementById('skipQuestionBtn'),
    cancelQuestionBtn: document.getElementById('cancelQuestionBtn'),
    confirmQuestionBtn: document.getElementById('confirmQuestionBtn'),

    userModal: document.getElementById('userModal'),
    closeUserModalBtn: document.getElementById('closeUserModalBtn'),
    createUserForm: document.getElementById('createUserForm'),
    newUserNameInput: document.getElementById('newUserNameInput'),
    userFormError: document.getElementById('userFormError'),
    userProfileList: document.getElementById('userProfileList'),
    exportCurrentUserBtn: document.getElementById('exportCurrentUserBtn'),
    exportAllUsersBtn: document.getElementById('exportAllUsersBtn'),
    importBackupBtn: document.getElementById('importBackupBtn'),
    backupFileInput: document.getElementById('backupFileInput'),

    toastHost: document.getElementById('toastHost'),
    tweaksTrigger: document.getElementById('tweaksTrigger'),
    tweaksPanel: document.getElementById('tweaksPanel'),
    closeTweaksBtn: document.getElementById('closeTweaksBtn')
  };

  // ==================== 工具函数 ====================
  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message) {
    const item = document.createElement('div');
    item.className = 'toast-item';
    item.textContent = message;
    el.toastHost.appendChild(item);
    setTimeout(function () {
      item.style.opacity = '0';
      item.style.transition = 'opacity 240ms ease';
      setTimeout(function () { item.remove(); }, 250);
    }, 2400);
  }

  function getUserSealChar(name) {
    const clean = String(name || '问').trim();
    return clean ? clean.charAt(0) : '问';
  }

  function renderMiniHexagramHtml(topDownParam, changingBottomIndices) {
    const changingSet = new Set(changingBottomIndices || []);
    const rows = [];
    for (let topIdx = 0; topIdx < 6; topIdx++) {
      const bottomIdx = 5 - topIdx;
      const isYang = topDownParam[topIdx] === 1;
      const isChanging = changingSet.has(bottomIdx);
      const cls = 'mini-yao ' + (isYang ? 'is-yang' : 'is-yin') + (isChanging ? ' is-changing' : '');
      rows.push('<div class="' + cls + '">' + (isYang ? '<i></i>' : '<i></i><i></i>') + '</div>');
    }
    return '<div class="mini-hex" aria-hidden="true">' + rows.join('') + '</div>';
  }

  function renderYaoBarHtml(isYang, isChanging, isNew) {
    const cls = 'yao-bar ' + (isYang ? 'is-yang' : 'is-yin') +
      (isChanging ? ' is-changing' : '') + (isNew ? ' is-new' : '');
    return '<div class="' + cls + '">' +
      (isYang ? '<span class="yao-seg"></span>' : '<span class="yao-seg"></span><span class="yao-seg"></span>') +
      '</div>';
  }

  // ==================== 主题与偏好设置 ====================
  function applyPreferences() {
    const prefs = store.getPreferences();
    const soundOn = prefs.soundEnabled !== false;
    document.documentElement.setAttribute('data-theme', prefs.theme || 'paper');
    document.documentElement.setAttribute('data-fontsize', prefs.fontSize || 'md');
    document.documentElement.setAttribute('data-speed', prefs.fastAnim ? 'fast' : 'normal');
    document.documentElement.setAttribute('data-sound', soundOn ? 'on' : 'off');
    if (el.soundToggleBtn) {
      el.soundToggleBtn.setAttribute('aria-pressed', String(soundOn));
      el.soundToggleBtn.title = soundOn ? '掷钱音效已开启（点击静音）' : '掷钱音效已静音（点击开启）';
    }
    Sound.setEnabled(soundOn);

    appState.mode = prefs.divinationMode || 'ritual';
    syncModeButtons();
    syncTweaksUI(prefs);
  }

  function syncModeButtons() {
    document.querySelectorAll('.seg-btn[data-mode]').forEach(function (btn) {
      const active = btn.getAttribute('data-mode') === appState.mode;
      btn.classList.toggle('is-selected', active);
      btn.setAttribute('aria-checked', String(active));
    });
    el.confirmQuestionBtn.textContent = appState.mode === 'ritual' ? '开始掷钱起卦' : '立即起卦断辞';
  }

  function syncTweaksUI(prefs) {
    document.querySelectorAll('[data-tweak-theme]').forEach(function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-tweak-theme') === prefs.theme);
    });
    document.querySelectorAll('[data-tweak-size]').forEach(function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-tweak-size') === prefs.fontSize);
    });
    document.querySelectorAll('[data-tweak-speed]').forEach(function (b) {
      const val = prefs.fastAnim ? 'fast' : 'normal';
      b.classList.toggle('is-active', b.getAttribute('data-tweak-speed') === val);
    });
    document.querySelectorAll('[data-tweak-sound]').forEach(function (b) {
      const val = prefs.soundEnabled !== false ? 'on' : 'off';
      b.classList.toggle('is-active', b.getAttribute('data-tweak-sound') === val);
    });
  }

  // ==================== 视图与阶段切换 ====================
  function switchView(viewName) {
    appState.view = viewName;
    const isDiv = viewName === 'divination';
    el.viewDivination.classList.toggle('is-visible', isDiv);
    el.viewHistory.classList.toggle('is-visible', !isDiv);
    el.navDivination.classList.toggle('is-active', isDiv);
    el.navDivination.setAttribute('aria-selected', String(isDiv));
    el.navHistory.classList.toggle('is-active', !isDiv);
    el.navHistory.setAttribute('aria-selected', String(!isDiv));

    if (!isDiv) {
      renderHistoryView();
    } else if (appState.stage === 'home') {
      renderHomeRecent();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function setStage(stageName) {
    appState.stage = stageName;
    el.stageHome.classList.toggle('is-active', stageName === 'home');
    el.stageRitual.classList.toggle('is-active', stageName === 'ritual');
    el.stageResult.classList.toggle('is-active', stageName === 'result');
    if (stageName === 'home') {
      renderHomeRecent();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ==================== 用户状态刷新 ====================
  function syncUserDisplay() {
    const user = store.getCurrentUser();
    const seal = getUserSealChar(user.name);
    el.currentUserSeal.textContent = seal;
    el.currentUserName.textContent = user.name;
    el.homeUserName.textContent = user.name;
    el.homeRecentUserLabel.textContent = user.name;
    el.historyUserChip.textContent = user.name;
    el.modalActiveUserLabel.textContent = user.name;
    el.modalArchiveUserName.textContent = user.name;
    el.historyCountBadge.textContent = String(user.recordCount);

    renderHomeRecent();
    if (appState.view === 'history') {
      renderHistoryView();
    }
  }

  function renderHomeRecent() {
    const user = store.getCurrentUser();
    const records = store.getRecords(user.id).slice(0, 3);
    if (records.length === 0) {
      el.homeRecentSection.classList.add('is-hidden');
      return;
    }
    el.homeRecentSection.classList.remove('is-hidden');
    el.homeRecentGrid.innerHTML = records.map(function (rec) {
      const guaText = rec.changedGua
        ? '第' + rec.originalGua.No + '卦 ' + rec.originalGua.Name + ' → ' + rec.changedGua.Name
        : '第' + rec.originalGua.No + '卦 ' + rec.originalGua.Name + '（静卦）';
      return (
        '<button type="button" class="recent-card" data-open-record="' + escapeHtml(rec.id) + '">' +
          renderMiniHexagramHtml(rec.originalGua.Param, rec.changingBottomIndices) +
          '<div class="recent-card-body">' +
            '<div class="recent-card-q">' + escapeHtml(rec.question || '静心默占（未留所求之事）') + '</div>' +
            '<div class="recent-card-meta">' +
              '<span class="recent-card-gua">' + escapeHtml(guaText) + '</span>' +
              '<span>' + escapeHtml(rec.timestampDisplay) + '</span>' +
            '</div>' +
          '</div>' +
        '</button>'
      );
    }).join('');
  }

  // ==================== 提问弹窗流程 ====================
  function openQuestionModal() {
    const user = store.getCurrentUser();
    el.modalActiveUserLabel.textContent = user.name;
    el.modalArchiveUserName.textContent = user.name;
    el.questionTextarea.value = '';
    el.questionCharCount.textContent = '0 / 200';
    el.questionErrorText.classList.add('is-hidden');
    syncModeButtons();
    el.questionModal.classList.remove('is-hidden');
    setTimeout(function () { el.questionTextarea.focus(); }, 40);
  }

  function closeQuestionModal() {
    el.questionModal.classList.add('is-hidden');
  }

  function proceedFromQuestion(question, allowEmpty) {
    const clean = String(question || '').trim();
    if (!allowEmpty && !clean) {
      el.questionErrorText.textContent = '请先输入您要占卜的事情；若不便记录，可点击左下角「默占（不留字）」。';
      el.questionErrorText.classList.remove('is-hidden');
      el.questionTextarea.focus();
      return;
    }
    closeQuestionModal();
    appState.ritualQuestion = clean;

    if (appState.mode === 'instant') {
      Sound.playInstantCast();
      const tosses = Engine.generateSixTosses();
      completeDivination(tosses, clean, 'instant');
    } else {
      startRitualFlow(clean);
    }
  }

  // ==================== 逐爻摇钱仪式流程 ====================
  function startRitualFlow(question) {
    appState.ritualQuestion = question;
    appState.ritualTosses = [];
    appState.isTossing = false;

    el.ritualQuestionText.textContent = question || '静心默占（未留所求之事）';
    el.tossReadout.innerHTML = '三枚汉五铢钱：正面（右五左铢）为阳（1），素背为阴（0）。三阳老阳（○）、三阴老阴（×）为变爻。';

    el.coins.forEach(function (coin, idx) {
      coin.classList.remove('is-tossing', 'is-yang', 'is-yin');
      coin.style.removeProperty('--target-rot');
      el.coinCaptions[idx].textContent = '待掷';
      el.coinCaptions[idx].className = 'coin-caption';
    });

    updateRitualUI(-1);
    setStage('ritual');
  }

  function updateRitualUI(justAddedIndex) {
    const doneCount = appState.ritualTosses.length;
    const nextIdx = doneCount;

    if (doneCount < 6) {
      el.ritualStepPill.textContent = '第 ' + (doneCount + 1) + ' / 6 爻 · ' + POSITION_LABELS[doneCount];
      el.ritualStepHint.textContent = '自下而上，静念所求，点击按钮或按空格键掷钱';
      el.tossCoinBtn.textContent = '掷第' + STEP_ORDINALS[doneCount] + '爻（' + POSITION_LABELS[doneCount] + '）';
      el.tossCoinBtn.disabled = appState.isTossing;
      el.finishRestTossBtn.disabled = appState.isTossing;
    } else {
      el.ritualStepPill.textContent = '六爻已成 · 正在推演卦象';
      el.ritualStepHint.textContent = '正在匹配周易六十四卦与变爻辞';
      el.tossCoinBtn.textContent = '六爻已成';
      el.tossCoinBtn.disabled = true;
      el.finishRestTossBtn.disabled = true;
    }

    // 自上而下渲染（5 -> 0）
    const rows = [];
    for (let i = 5; i >= 0; i--) {
      const toss = appState.ritualTosses[i];
      const isCurrent = i === nextIdx && doneCount < 6;
      const rowCls = 'live-yao-row' + (isCurrent ? ' is-current' : '');
      let barHtml;
      let metaHtml;

      if (toss) {
        barHtml = renderYaoBarHtml(toss.value === 1, toss.isChanging, i === justAddedIndex);
        const markText = toss.mark ? ' ' + toss.mark : '';
        metaHtml = '<span class="live-yao-meta' + (toss.isChanging ? ' is-changing' : '') + '">' +
          escapeHtml(toss.label + ' ' + toss.num + markText) + '</span>';
      } else {
        barHtml = '<div class="yao-bar is-placeholder"></div>';
        metaHtml = '<span class="live-yao-meta">' + (isCurrent ? '待掷' : '—') + '</span>';
      }

      rows.push(
        '<div class="' + rowCls + '">' +
          '<span class="live-yao-pos">' + POSITION_LABELS[i] + '</span>' +
          barHtml +
          metaHtml +
        '</div>'
      );
    }
    el.liveYaoStack.innerHTML = rows.join('');
  }

  function performSingleToss() {
    if (appState.isTossing || appState.ritualTosses.length >= 6) return;
    appState.isTossing = true;
    el.tossCoinBtn.disabled = true;
    el.finishRestTossBtn.disabled = true;

    const lineIdx = appState.ritualTosses.length;
    const toss = Engine.tossThreeCoins();
    const fast = store.getPreferences().fastAnim;
    const duration = fast ? 360 : 800;

    Sound.playCoinToss(fast);
    el.tossReadout.textContent = '汉五铢钱落盘中…';

    el.coins.forEach(function (coin, cIdx) {
      coin.classList.remove('is-tossing', 'is-yang', 'is-yin');
      // 强制回流以重新触发动画
      void coin.offsetWidth;
      const isYangFace = toss.coins[cIdx] === 1;
      coin.style.setProperty('--target-rot', isYangFace ? '1080deg' : '1260deg');
      coin.style.animationDelay = (cIdx * (fast ? 35 : 75)) + 'ms';
      coin.classList.add('is-tossing');
      el.coinCaptions[cIdx].textContent = '翻落中';
      el.coinCaptions[cIdx].className = 'coin-caption';
    });

    setTimeout(function () {
      el.coins.forEach(function (coin, cIdx) {
        const isYangFace = toss.coins[cIdx] === 1;
        coin.classList.remove('is-tossing');
        coin.style.animationDelay = '';
        coin.classList.add(isYangFace ? 'is-yang' : 'is-yin');
        el.coinCaptions[cIdx].textContent = isYangFace ? '阳（五铢正面 · 1）' : '阴（素背 · 0）';
        el.coinCaptions[cIdx].className = 'coin-caption ' + (isYangFace ? 'is-yang' : 'is-yin');
      });

      appState.ritualTosses.push(toss);
      appState.isTossing = false;

      if (toss.isChanging) {
        Sound.playChangingChime();
      }

      const changeHint = toss.isChanging ? ' · <strong>变爻（' + toss.mark + '）</strong>' : ' · 静爻';
      el.tossReadout.innerHTML =
        POSITION_LABELS[lineIdx] + '得 <strong>' + escapeHtml(toss.label) + '（' + toss.num + '）</strong>' +
        '（' + toss.coins.map(function (c) { return c ? '阳' : '阴'; }).join(' ') + '）' + changeHint;

      updateRitualUI(lineIdx);

      if (appState.ritualTosses.length === 6) {
        setTimeout(function () {
          completeDivination(appState.ritualTosses.slice(), appState.ritualQuestion, 'ritual');
        }, fast ? 260 : 560);
      }
    }, duration + (fast ? 90 : 190));
  }

  function finishRemainingTosses() {
    if (appState.isTossing || appState.ritualTosses.length >= 6) return;
    Sound.playInstantCast();
    while (appState.ritualTosses.length < 6) {
      appState.ritualTosses.push(Engine.tossThreeCoins());
    }
    completeDivination(appState.ritualTosses.slice(), appState.ritualQuestion, 'ritual');
  }

  // ==================== 解卦计算、存档与渲染 ====================
  function completeDivination(tosses, question, mode) {
    const result = Engine.divineFromTosses(tosses);
    const saved = store.saveRecord(result, { question: question, mode: mode });
    appState.currentResult = result;
    appState.currentRecordId = saved.id;

    syncUserDisplay();
    renderResultView(saved, result, true);
    setStage('result');
    showToast('已保存至「' + store.getCurrentUser().name + '」的占卜记录');
  }

  function openHistoricalRecordAsResult(recordId) {
    const user = store.getCurrentUser();
    const record = store.getRecords(user.id).find(function (r) { return r.id === recordId; });
    if (!record) return;

    // 重建完整引擎视图（支持全卦六爻详参）
    const fullOrig = Engine.findHexagramByNo(record.originalGua.No) || record.originalGua;
    const fullChg = record.changedGua ? (Engine.findHexagramByNo(record.changedGua.No) || record.changedGua) : null;
    const rebuilt = {
      tosses: record.tosses || [],
      originalGua: fullOrig,
      originalTrigrams: Engine.getTrigrams(fullOrig.Param),
      changedGua: fullChg,
      changedTrigrams: fullChg ? Engine.getTrigrams(fullChg.Param) : null,
      changingCount: record.changingCount,
      changingBottomIndices: record.changingBottomIndices || [],
      ruleTitle: record.ruleTitle,
      ruleNote: record.ruleNote,
      interpretations: record.interpretations || []
    };

    appState.currentResult = rebuilt;
    appState.currentRecordId = record.id;
    switchView('divination');
    renderResultView(record, rebuilt, false);
    setStage('result');
  }

  function renderGuaColumnHtml(roleLabel, gua, trigrams, changingBottomSet, tosses, isChangedView) {
    const lineItems = [];
    for (let topIdx = 0; topIdx < 6; topIdx++) {
      const bottomIdx = 5 - topIdx;
      const isYang = gua.Param[topIdx] === 1;
      const isChanging = changingBottomSet.has(bottomIdx);
      const lineName = Engine.getLineLabel(bottomIdx, gua);

      let flagText = '';
      if (!isChangedView && tosses && tosses[bottomIdx]) {
        const t = tosses[bottomIdx];
        flagText = t.label + ' ' + t.num + (t.mark ? ' ' + t.mark : '');
      } else if (isChangedView) {
        flagText = isChanging ? '由变爻化' : '静爻';
      }

      lineItems.push(
        '<div class="gua-line-item">' +
          '<span class="gua-line-name">' + escapeHtml(lineName) + '</span>' +
          renderYaoBarHtml(isYang, isChanging, false) +
          '<span class="gua-line-flag' + (isChanging ? ' is-changing' : '') + '">' + escapeHtml(flagText) + '</span>' +
        '</div>'
      );
    }

    const trigramDesc = trigrams && trigrams.upper && trigrams.lower
      ? '上' + trigrams.upper.name + trigrams.upper.nature + ' ' + trigrams.upper.symbol +
        ' · 下' + trigrams.lower.name + trigrams.lower.nature + ' ' + trigrams.lower.symbol
      : '';

    return (
      '<div class="gua-column">' +
        '<div class="gua-col-head">' +
          '<span class="gua-role-label">' + escapeHtml(roleLabel) + '</span>' +
          '<span class="gua-no-tag">第 ' + gua.No + ' 卦</span>' +
        '</div>' +
        '<div class="gua-identity">' +
          '<h2 class="gua-big-name">' + escapeHtml(gua.Name) + '卦</h2>' +
          '<span class="gua-element">' + escapeHtml(gua.Element) + '</span>' +
        '</div>' +
        (trigramDesc ? '<div class="gua-trigrams">' + escapeHtml(trigramDesc) + '</div>' : '') +
        '<div class="gua-lines-box">' + lineItems.join('') + '</div>' +
        '<p class="gua-summary-quote">大象：' + escapeHtml(gua.Summary) + '</p>' +
      '</div>'
    );
  }

  function renderResultView(record, result, isFresh) {
    const user = store.getCurrentUser();
    const changingSet = new Set(result.changingBottomIndices || []);
    const hasChanged = Boolean(result.changedGua);

    const showcaseHtml = hasChanged
      ? '<div class="hexagram-showcase">' +
          renderGuaColumnHtml('本卦 · 当下之象', result.originalGua, result.originalTrigrams, changingSet, result.tosses, false) +
          '<div class="transform-divider">' +
            '<span class="transform-badge">' + result.changingCount + ' 爻变</span>' +
            '<svg viewBox="0 0 28 16" width="28" height="16" fill="none" aria-hidden="true">' +
              '<path d="M2 8h22M18 2l6 6-6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
            '</svg>' +
            '<span class="transform-badge">之卦</span>' +
          '</div>' +
          renderGuaColumnHtml('之卦 · 变通之势', result.changedGua, result.changedTrigrams, changingSet, null, true) +
        '</div>'
      : '<div class="hexagram-showcase is-single">' +
          renderGuaColumnHtml('本卦 · 六爻皆静', result.originalGua, result.originalTrigrams, changingSet, result.tosses, false) +
        '</div>';

    const interpCardsHtml = (result.interpretations || []).map(function (item) {
      return (
        '<article class="interp-card">' +
          '<div class="interp-head">' +
            '<span class="seal-tag">' + escapeHtml(item.badge || '断辞') + '</span>' +
            '<span class="interp-role">' + escapeHtml(item.role || '') + '</span>' +
          '</div>' +
          '<p class="interp-text">' + escapeHtml(item.text) + '</p>' +
          '<p class="interp-xiang"><strong>象曰：</strong>' + escapeHtml(item.xiang) + '</p>' +
        '</article>'
      );
    }).join('');

    // 全卦六爻参考（由初爻至上爻）
    const origYaoList = (result.originalGua.YaoCi || []).map(function (yc, idx) {
      const isSpecial = idx >= 6;
      const isChanging = !isSpecial && changingSet.has(idx);
      const xiang = result.originalGua.Xiang ? result.originalGua.Xiang[idx + 1] : '';
      return (
        '<div class="full-yao-entry' + (isChanging ? ' is-changing' : '') + '">' +
          '<div class="f-text">' + escapeHtml(yc) + (isChanging ? ' 【变爻】' : '') + '</div>' +
          (xiang ? '<div class="f-xiang">象曰：' + escapeHtml(xiang) + '</div>' : '') +
        '</div>'
      );
    }).join('');

    const fullDetailsHtml =
      '<details class="full-gua-details">' +
        '<summary>查看本卦「' + escapeHtml(result.originalGua.Name) + '」完整卦辞与六爻' +
          (hasChanged ? ' · 及之卦「' + escapeHtml(result.changedGua.Name) + '」卦辞' : '') +
        '</summary>' +
        '<div class="full-gua-content">' +
          '<div class="full-yao-entry">' +
            '<div class="f-text">本卦卦辞：' + escapeHtml(result.originalGua.Mean) + '</div>' +
            '<div class="f-xiang">大象：' + escapeHtml(result.originalGua.Summary) + '</div>' +
          '</div>' +
          origYaoList +
          (hasChanged
            ? '<div class="full-yao-entry">' +
                '<div class="f-text">之卦「' + escapeHtml(result.changedGua.Name) + '」卦辞：' + escapeHtml(result.changedGua.Mean) + '</div>' +
                '<div class="f-xiang">大象：' + escapeHtml(result.changedGua.Summary) + '</div>' +
              '</div>'
            : '') +
        '</div>' +
      '</details>';

    el.resultContainer.innerHTML =
      '<div class="result-meta-bar">' +
        '<span class="saved-pill">' +
          (isFresh ? '已自动归档至「' : '来自「') + escapeHtml(user.name) + '」的占卜记录' +
        '</span>' +
        '<button type="button" class="btn-ghost btn-sm" id="resultBackHomeBtn">← 返回起卦台</button>' +
      '</div>' +

      '<div class="result-question-card">' +
        '<div>' +
          '<span class="banner-label">所求之事</span>' +
          '<h1 class="result-question-title">' + escapeHtml(record.question || '静心默占（未留所求之事）') + '</h1>' +
        '</div>' +
        '<span class="result-time">' + escapeHtml(record.timestampDisplay) + '</span>' +
      '</div>' +

      showcaseHtml +

      '<div class="rule-banner">' +
        '<div>' +
          '<div class="rule-title">' + escapeHtml(result.ruleTitle) + '</div>' +
          '<p class="rule-note">' + escapeHtml(result.ruleNote) + '</p>' +
        '</div>' +
      '</div>' +

      '<div class="interpretation-grid">' + interpCardsHtml + '</div>' +

      fullDetailsHtml +

      '<div class="note-card">' +
        '<div class="note-card-head">' +
          '<label for="resultNoteInput">心得与事后应验批注</label>' +
          '<span class="note-save-status" id="resultNoteStatus">' + (record.note ? '已保存' : '可随时补充记录') + '</span>' +
        '</div>' +
        '<textarea id="resultNoteInput" class="textarea-field" rows="2" maxlength="400" placeholder="记录此次问卦的心得体会，或事后应验情况…">' +
          escapeHtml(record.note || '') +
        '</textarea>' +
      '</div>' +

      '<div class="result-footer-actions">' +
        '<div class="result-footer-left">' +
          '<button type="button" class="btn-primary" id="resultDivineAgainBtn">再占一卦</button>' +
          '<button type="button" class="btn-secondary" id="resultOpenHistoryBtn">查看全部占卜记录</button>' +
        '</div>' +
        '<div class="result-footer-right">' +
          '<button type="button" class="btn-ghost btn-sm" id="copySummaryBtn">复制卦辞摘要</button>' +
        '</div>' +
      '</div>';

    // 绑定结果页交互
    document.getElementById('resultBackHomeBtn').addEventListener('click', function () {
      setStage('home');
    });
    document.getElementById('resultDivineAgainBtn').addEventListener('click', function () {
      openQuestionModal();
    });
    document.getElementById('resultOpenHistoryBtn').addEventListener('click', function () {
      switchView('history');
    });

    const noteInput = document.getElementById('resultNoteInput');
    const noteStatus = document.getElementById('resultNoteStatus');
    let noteTimer = null;
    noteInput.addEventListener('input', function () {
      noteStatus.textContent = '保存中…';
      clearTimeout(noteTimer);
      noteTimer = setTimeout(function () {
        store.updateRecordNote(record.id, noteInput.value);
        noteStatus.textContent = '已自动保存';
      }, 360);
    });

    document.getElementById('copySummaryBtn').addEventListener('click', function () {
      const lines = [
        '【周易占卜记录】' + record.timestampDisplay + ' · ' + user.name,
        '所求之事：' + (record.question || '静心默占'),
        '卦象：第' + result.originalGua.No + '卦 ' + result.originalGua.Name + '（' + result.originalGua.Element + '）' +
          (hasChanged ? ' → 第' + result.changedGua.No + '卦 ' + result.changedGua.Name + '（' + result.changedGua.Element + '）' : '（静卦）'),
        '断法：' + result.ruleTitle
      ];
      result.interpretations.forEach(function (it) {
        lines.push('【' + it.badge + '】' + it.text);
        lines.push('象曰：' + it.xiang);
      });
      const text = lines.join('\n');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          showToast('卦辞摘要已复制到剪贴板');
        }).catch(function () {
          showToast('复制失败，请手动选取文本');
        });
      } else {
        showToast('当前环境不支持一键复制');
      }
    });
  }

  // ==================== 占卜记录列表渲染 ====================
  function renderHistoryView() {
    const user = store.getCurrentUser();
    const allCount = store.getRecords(user.id).length;
    const filtered = store.getRecords(user.id, {
      query: appState.historyQuery,
      changingFilter: appState.historyFilter
    });

    el.historyUserChip.textContent = user.name;
    el.historyStatsLine.textContent =
      '当前用户「' + user.name + '」共保存 ' + allCount + ' 条问卦记录' +
      (filtered.length !== allCount ? '（当前筛选显示 ' + filtered.length + ' 条）' : '');
    el.historyClearBtn.disabled = allCount === 0;

    if (allCount === 0) {
      el.historyList.innerHTML =
        '<div class="empty-state">' +
          '<div class="empty-state-glyph" aria-hidden="true">䷀</div>' +
          '<h3>「' + escapeHtml(user.name) + '」尚无占卜记录</h3>' +
          '<p>点击下方按钮诚心起卦，您的所求之事、六爻卦象与变爻解卦结果都将自动归档于此。</p>' +
          '<button type="button" class="btn-primary" id="emptyStartDivBtn">开始首次占卜</button>' +
        '</div>';
      const btn = document.getElementById('emptyStartDivBtn');
      if (btn) {
        btn.addEventListener('click', function () {
          switchView('divination');
          setStage('home');
          openQuestionModal();
        });
      }
      return;
    }

    if (filtered.length === 0) {
      el.historyList.innerHTML =
        '<div class="empty-state">' +
          '<div class="empty-state-glyph" aria-hidden="true">☰</div>' +
          '<h3>未找到匹配的占卜记录</h3>' +
          '<p>请尝试更换搜索关键词，或切换筛选条件。</p>' +
        '</div>';
      return;
    }

    el.historyList.innerHTML = filtered.map(function (rec) {
      const isExpanded = appState.expandedRecordIds.has(rec.id);
      const guaBadge = rec.changedGua
        ? '第' + rec.originalGua.No + '卦 ' + rec.originalGua.Name + ' → ' + rec.changedGua.Name + '（' + rec.changingCount + '爻变）'
        : '第' + rec.originalGua.No + '卦 ' + rec.originalGua.Name + '（静卦）';
      const firstText = rec.interpretations && rec.interpretations[0] ? rec.interpretations[0].text : '';

      let detailHtml = '';
      if (isExpanded) {
        const itemsHtml = (rec.interpretations || []).map(function (it) {
          return (
            '<div class="detail-interp-item">' +
              '<span class="seal-tag">' + escapeHtml(it.badge || '断辞') + '</span> ' +
              '<span class="interp-role">' + escapeHtml(it.role || '') + '</span>' +
              '<p class="d-text">' + escapeHtml(it.text) + '</p>' +
              '<p class="d-xiang">象曰：' + escapeHtml(it.xiang) + '</p>' +
            '</div>'
          );
        }).join('');

        detailHtml =
          '<div class="history-card-detail">' +
            '<div class="detail-rule-line">' + escapeHtml(rec.ruleTitle) + ' · ' + escapeHtml(rec.ruleNote) + '</div>' +
            itemsHtml +
            '<div class="detail-note-row">' +
              '<input type="text" class="text-field" data-note-input="' + escapeHtml(rec.id) + '" maxlength="400" value="' + escapeHtml(rec.note || '') + '" placeholder="补充事后应验批注…">' +
              '<button type="button" class="btn-secondary btn-xs" data-save-note="' + escapeHtml(rec.id) + '">保存批注</button>' +
              '<button type="button" class="btn-primary btn-xs" data-view-full="' + escapeHtml(rec.id) + '">完整卦象</button>' +
            '</div>' +
          '</div>';
      }

      return (
        '<article class="history-card" data-record-id="' + escapeHtml(rec.id) + '">' +
          '<div class="history-card-main">' +
            renderMiniHexagramHtml(rec.originalGua.Param, rec.changingBottomIndices) +
            '<div class="history-card-body">' +
              '<div class="history-card-top">' +
                '<span class="history-gua-badge">' + escapeHtml(guaBadge) + '</span>' +
                '<span class="history-time">' + escapeHtml(rec.timestampDisplay) + '</span>' +
              '</div>' +
              '<h3 class="history-question' + (rec.question ? '' : ' is-empty') + '">' +
                escapeHtml(rec.question || '静心默占（未留所求之事）') +
              '</h3>' +
              '<p class="history-preview">' + escapeHtml(firstText) + '</p>' +
              (rec.note ? '<span class="history-note-chip">批注：' + escapeHtml(rec.note) + '</span>' : '') +
            '</div>' +
            '<div class="history-card-actions">' +
              '<button type="button" class="btn-secondary btn-xs" data-toggle-expand="' + escapeHtml(rec.id) + '">' +
                (isExpanded ? '收起详情' : '展开详参') +
              '</button>' +
              '<button type="button" class="btn-danger-ghost btn-xs" data-delete-record="' + escapeHtml(rec.id) + '">删除</button>' +
            '</div>' +
          '</div>' +
          detailHtml +
        '</article>'
      );
    }).join('');
  }

  // ==================== 多用户档案弹窗 ====================
  function openUserModal(reopenQuestionAfter) {
    appState.reopenQuestionAfterUserSwitch = Boolean(reopenQuestionAfter);
    el.newUserNameInput.value = '';
    el.userFormError.classList.add('is-hidden');
    renderUserProfileList();
    el.userModal.classList.remove('is-hidden');
  }

  function closeUserModal() {
    el.userModal.classList.add('is-hidden');
    if (appState.reopenQuestionAfterUserSwitch) {
      appState.reopenQuestionAfterUserSwitch = false;
      openQuestionModal();
    }
  }

  function renderUserProfileList() {
    const users = store.getUsers();
    const current = store.getCurrentUser();

    el.userProfileList.innerHTML = users.map(function (u) {
      const isCurrent = u.id === current.id;
      return (
        '<div class="user-row' + (isCurrent ? ' is-current' : '') + '">' +
          '<button type="button" class="user-row-main" data-switch-user="' + escapeHtml(u.id) + '">' +
            '<span class="user-seal">' + escapeHtml(getUserSealChar(u.name)) + '</span>' +
            '<div class="user-row-info">' +
              '<div class="user-row-name">' +
                '<span>' + escapeHtml(u.name) + '</span>' +
                (isCurrent ? '<span class="seal-tag">当前</span>' : '') +
              '</div>' +
              '<div class="user-row-sub">' + u.recordCount + ' 条占卜记录</div>' +
            '</div>' +
          '</button>' +
          '<div class="user-row-actions">' +
            '<button type="button" class="btn-ghost btn-xs" data-rename-user="' + escapeHtml(u.id) + '">改名</button>' +
            (users.length > 1
              ? '<button type="button" class="btn-danger-ghost btn-xs" data-delete-user="' + escapeHtml(u.id) + '">删除</button>'
              : '') +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function triggerJsonDownload(scope) {
    const json = store.exportData(scope);
    const user = store.getCurrentUser();
    const dateTag = new Date().toISOString().slice(0, 10);
    const fileName = scope === 'current'
      ? '周易卦录_' + user.name + '_' + dateTag + '.json'
      : '周易卦录_全部用户_' + dateTag + '.json';

    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('已导出备份文件：' + fileName);
  }

  // ==================== 事件绑定 ====================
  function bindEvents() {
    // 顶部导航
    el.brandHomeBtn.addEventListener('click', function () {
      switchView('divination');
      setStage('home');
    });
    el.navDivination.addEventListener('click', function () { switchView('divination'); });
    el.navHistory.addEventListener('click', function () { switchView('history'); });

    el.openUserModalBtn.addEventListener('click', function () { openUserModal(false); });
    el.homeSwitchUserBtn.addEventListener('click', function () { openUserModal(false); });
    el.historySwitchUserBtn.addEventListener('click', function () { openUserModal(false); });

    el.soundToggleBtn.addEventListener('click', function () {
      const next = store.getPreferences().soundEnabled === false;
      store.updatePreferences({ soundEnabled: next });
      applyPreferences();
      showToast(next ? '已开启掷钱音效' : '已静音掷钱音效');
    });

    el.themeToggleBtn.addEventListener('click', function () {
      const currentTheme = store.getPreferences().theme;
      store.updatePreferences({ theme: currentTheme === 'paper' ? 'ink' : 'paper' });
      applyPreferences();
    });

    // 起卦模式切换
    document.querySelectorAll('.seg-btn[data-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const mode = btn.getAttribute('data-mode');
        store.updatePreferences({ divinationMode: mode });
        appState.mode = mode;
        syncModeButtons();
      });
    });

    // 首页入口按钮
    el.startDivinationBtn.addEventListener('click', openQuestionModal);
    el.homeOpenHistoryBtn.addEventListener('click', function () { switchView('history'); });
    el.homeViewAllHistoryBtn.addEventListener('click', function () { switchView('history'); });

    el.homeRecentGrid.addEventListener('click', function (e) {
      const card = e.target.closest('[data-open-record]');
      if (!card) return;
      openHistoricalRecordAsResult(card.getAttribute('data-open-record'));
    });

    // 提问弹窗事件
    el.closeQuestionModalBtn.addEventListener('click', closeQuestionModal);
    el.cancelQuestionBtn.addEventListener('click', closeQuestionModal);
    el.questionModal.addEventListener('click', function (e) {
      if (e.target === el.questionModal) closeQuestionModal();
    });

    el.questionTextarea.addEventListener('input', function () {
      el.questionCharCount.textContent = el.questionTextarea.value.length + ' / 200';
      el.questionErrorText.classList.add('is-hidden');
    });

    el.questionTextarea.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        proceedFromQuestion(el.questionTextarea.value, false);
      }
    });

    document.querySelectorAll('.prompt-chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        el.questionTextarea.value = chip.getAttribute('data-prompt') || '';
        el.questionCharCount.textContent = el.questionTextarea.value.length + ' / 200';
        el.questionErrorText.classList.add('is-hidden');
        el.questionTextarea.focus();
      });
    });

    el.modalSwitchUserBtn.addEventListener('click', function () {
      closeQuestionModal();
      openUserModal(true);
    });

    el.confirmQuestionBtn.addEventListener('click', function () {
      proceedFromQuestion(el.questionTextarea.value, false);
    });

    el.skipQuestionBtn.addEventListener('click', function () {
      proceedFromQuestion('', true);
    });

    // 逐爻摇钱仪式事件
    el.tossCoinBtn.addEventListener('click', performSingleToss);
    el.finishRestTossBtn.addEventListener('click', finishRemainingTosses);
    el.cancelRitualBtn.addEventListener('click', function () {
      appState.isTossing = false;
      setStage('home');
    });

    // 空格键快捷掷钱（仅在仪式阶段且未打开弹窗时生效）
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!el.questionModal.classList.contains('is-hidden')) closeQuestionModal();
        if (!el.userModal.classList.contains('is-hidden')) closeUserModal();
        if (!el.tweaksPanel.classList.contains('is-hidden')) {
          el.tweaksPanel.classList.add('is-hidden');
          el.tweaksTrigger.setAttribute('aria-expanded', 'false');
        }
        return;
      }
      if (
        e.code === 'Space' &&
        appState.view === 'divination' &&
        appState.stage === 'ritual' &&
        el.questionModal.classList.contains('is-hidden') &&
        el.userModal.classList.contains('is-hidden') &&
        document.activeElement.tagName !== 'INPUT' &&
        document.activeElement.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        performSingleToss();
      }
    });

    // 占卜记录搜索与筛选
    el.historySearchInput.addEventListener('input', function () {
      appState.historyQuery = el.historySearchInput.value;
      renderHistoryView();
    });

    document.querySelectorAll('.filter-pill[data-filter]').forEach(function (pill) {
      pill.addEventListener('click', function () {
        appState.historyFilter = pill.getAttribute('data-filter');
        document.querySelectorAll('.filter-pill[data-filter]').forEach(function (p) {
          p.classList.toggle('is-active', p === pill);
        });
        renderHistoryView();
      });
    });

    el.historyList.addEventListener('click', function (e) {
      const expandBtn = e.target.closest('[data-toggle-expand]');
      if (expandBtn) {
        const id = expandBtn.getAttribute('data-toggle-expand');
        if (appState.expandedRecordIds.has(id)) {
          appState.expandedRecordIds.delete(id);
        } else {
          appState.expandedRecordIds.add(id);
        }
        renderHistoryView();
        return;
      }

      const fullBtn = e.target.closest('[data-view-full]');
      if (fullBtn) {
        openHistoricalRecordAsResult(fullBtn.getAttribute('data-view-full'));
        return;
      }

      const saveNoteBtn = e.target.closest('[data-save-note]');
      if (saveNoteBtn) {
        const id = saveNoteBtn.getAttribute('data-save-note');
        const row = saveNoteBtn.closest('.detail-note-row');
        const input = row ? row.querySelector('input[data-note-input]') : null;
        if (input) {
          store.updateRecordNote(id, input.value);
          renderHistoryView();
          showToast('批注已保存');
        }
        return;
      }

      const deleteBtn = e.target.closest('[data-delete-record]');
      if (deleteBtn) {
        const id = deleteBtn.getAttribute('data-delete-record');
        if (window.confirm('确定删除这条占卜记录吗？删除后无法恢复。')) {
          store.deleteRecord(id);
          appState.expandedRecordIds.delete(id);
          syncUserDisplay();
          showToast('已删除该条记录');
        }
      }
    });

    el.historyClearBtn.addEventListener('click', function () {
      const user = store.getCurrentUser();
      if (window.confirm('确定清空「' + user.name + '」的全部占卜记录吗？（其他用户的记录不受影响）')) {
        store.clearUserRecords(user.id);
        appState.expandedRecordIds.clear();
        syncUserDisplay();
        showToast('已清空当前用户记录');
      }
    });

    el.historyExportBtn.addEventListener('click', function () { triggerJsonDownload('current'); });
    el.historyImportBtn.addEventListener('click', function () { el.backupFileInput.click(); });

    // 用户档案弹窗事件
    el.closeUserModalBtn.addEventListener('click', closeUserModal);
    el.userModal.addEventListener('click', function (e) {
      if (e.target === el.userModal) closeUserModal();
    });

    el.createUserForm.addEventListener('submit', function (e) {
      e.preventDefault();
      el.userFormError.classList.add('is-hidden');
      try {
        const created = store.createUser(el.newUserNameInput.value);
        el.newUserNameInput.value = '';
        appState.expandedRecordIds.clear();
        renderUserProfileList();
        syncUserDisplay();
        showToast('已创建并切换至「' + created.name + '」');
      } catch (err) {
        el.userFormError.textContent = err.message;
        el.userFormError.classList.remove('is-hidden');
      }
    });

    el.userProfileList.addEventListener('click', function (e) {
      const switchBtn = e.target.closest('[data-switch-user]');
      if (switchBtn) {
        const uid = switchBtn.getAttribute('data-switch-user');
        const active = store.switchUser(uid);
        appState.expandedRecordIds.clear();
        renderUserProfileList();
        syncUserDisplay();
        if (appState.stage === 'result') {
          setStage('home');
        }
        showToast('已切换当前用户：' + active.name);
        if (appState.reopenQuestionAfterUserSwitch) {
          closeUserModal();
        }
        return;
      }

      const renameBtn = e.target.closest('[data-rename-user]');
      if (renameBtn) {
        const uid = renameBtn.getAttribute('data-rename-user');
        const target = store.getUsers().find(function (u) { return u.id === uid; });
        if (!target) return;
        const nextName = window.prompt('请输入新的用户昵称（最多 20 字）：', target.name);
        if (nextName === null) return;
        try {
          store.renameUser(uid, nextName);
          renderUserProfileList();
          syncUserDisplay();
          showToast('用户昵称已更新');
        } catch (err) {
          showToast(err.message);
        }
        return;
      }

      const deleteBtn = e.target.closest('[data-delete-user]');
      if (deleteBtn) {
        const uid = deleteBtn.getAttribute('data-delete-user');
        const target = store.getUsers().find(function (u) { return u.id === uid; });
        if (!target) return;
        const msg = target.recordCount > 0
          ? '确定删除用户「' + target.name + '」及其名下 ' + target.recordCount + ' 条占卜记录吗？'
          : '确定删除用户「' + target.name + '」吗？';
        if (window.confirm(msg)) {
          store.deleteUser(uid);
          appState.expandedRecordIds.clear();
          renderUserProfileList();
          syncUserDisplay();
          if (appState.stage === 'result') setStage('home');
          showToast('已删除用户档案');
        }
      }
    });

    el.exportCurrentUserBtn.addEventListener('click', function () { triggerJsonDownload('current'); });
    el.exportAllUsersBtn.addEventListener('click', function () { triggerJsonDownload('all'); });
    el.importBackupBtn.addEventListener('click', function () { el.backupFileInput.click(); });

    el.backupFileInput.addEventListener('change', function () {
      const file = el.backupFileInput.files && el.backupFileInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        try {
          const stats = store.importData(String(reader.result || ''));
          renderUserProfileList();
          syncUserDisplay();
          showToast('导入完成：新增 ' + stats.importedUsers + ' 位用户、' + stats.importedRecords + ' 条记录');
        } catch (err) {
          showToast(err.message);
        } finally {
          el.backupFileInput.value = '';
        }
      };
      reader.readAsText(file, 'utf-8');
    });

    // Tweaks 调校面板
    el.tweaksTrigger.addEventListener('click', function () {
      const opening = el.tweaksPanel.classList.contains('is-hidden');
      el.tweaksPanel.classList.toggle('is-hidden', !opening);
      el.tweaksTrigger.setAttribute('aria-expanded', String(opening));
    });
    el.closeTweaksBtn.addEventListener('click', function () {
      el.tweaksPanel.classList.add('is-hidden');
      el.tweaksTrigger.setAttribute('aria-expanded', 'false');
    });

    document.querySelectorAll('[data-tweak-theme]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        store.updatePreferences({ theme: btn.getAttribute('data-tweak-theme') });
        applyPreferences();
      });
    });
    document.querySelectorAll('[data-tweak-size]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        store.updatePreferences({ fontSize: btn.getAttribute('data-tweak-size') });
        applyPreferences();
      });
    });
    document.querySelectorAll('[data-tweak-speed]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        store.updatePreferences({ fastAnim: btn.getAttribute('data-tweak-speed') === 'fast' });
        applyPreferences();
      });
    });
    document.querySelectorAll('[data-tweak-sound]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        store.updatePreferences({ soundEnabled: btn.getAttribute('data-tweak-sound') === 'on' });
        applyPreferences();
      });
    });
  }

  // ==================== 启动初始化 ====================
  function init() {
    applyPreferences();
    syncUserDisplay();
    bindEvents();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
