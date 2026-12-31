/*
 * 墨墨识字岛 · 主程序
 * 课程：人教统编版（2024 年秋）一年级上册语文
 * 纯原生 JavaScript，无任何第三方依赖；同时支持 http:// 与 file:// 打开。
 */
(function () {
  'use strict';

  var DATA = window.MOMO_DATA;
  var Audio = window.MomoAudio;
  var STORAGE_KEY = 'momo-shizi-progress-v1';
  var GUEST_BACKUP_KEY = 'momo-shizi-guest-backup-v1';

  var TYPE_LABEL = {
    listen: '听音选字',
    pinyin: '看拼音选字',
    picture: '看图识字',
    count: '数一数',
    position: '辨方位',
    cloze: '词语填空',
    quiz: '知识闯关'
  };

  var PROMPT_TEXT = {
    listen: '小耳朵竖起来，听一听是哪个字？',
    pinyin: '拼一拼，选出正确的汉字',
    picture: '看图猜一猜，是哪个字？',
    count: '数一数，一共有几个？',
    position: '小星星在花朵的哪里？',
    cloze: '填一填，把词语补完整'
  };

  var TYPE_TEXT = {
    intro: '入学准备',
    hanzi: '识字',
    pinyin: '汉语拼音',
    reading: '阅读',
    garden: '语文园地'
  };

  var UNIT_THEME = {
    prep: 'home',
    u1: 'tiandi',
    u2: 'shuzi',
    u3: 'senlin',
    u4: 'xuexiao',
    u5: 'season',
    u6: 'shenghuo',
    u7: 'animal',
    u8: 'traffic'
  };

  var PRAISES = [
    '太棒啦！',
    '真厉害！',
    '你真是识字小达人！',
    '答对啦，好眼力！',
    '又认识一个字朋友！',
    '墨墨为你鼓掌！'
  ];

  var RETRY_PRAISES = [
    '答对啦，记住它啦！',
    '再想一想就答对啦，真棒！',
    '这次选对啦，好样的！'
  ];

  var TRACE_PRAISES = [
    '写得真棒！这个字记住啦！',
    '一笔一画，真认真！',
    '描得真好，给你盖个小印章！'
  ];

  var CARD_TILTS = ['-1.4deg', '1.1deg', '-0.6deg', '1.5deg', '-1deg', '0.7deg'];
  var OPTION_TILTS = ['-1.2deg', '0.9deg', '0.8deg', '-0.9deg'];

  var COUNT_THINGS = {
    1: { icon: '🍎', name: '苹果' },
    2: { icon: '🐟', name: '小鱼' },
    3: { icon: '⭐', name: '星星' },
    4: { icon: '🌸', name: '花朵' },
    5: { icon: '🍓', name: '草莓' },
    6: { icon: '🐞', name: '瓢虫' },
    7: { icon: '🍋', name: '柠檬' },
    8: { icon: '🐤', name: '小鸡' },
    9: { icon: '🍄', name: '蘑菇' },
    10: { icon: '🍇', name: '葡萄' }
  };

  var CONFETTI_COLORS = ['#F26B3A', '#FFC94A', '#2F8F7B', '#3D8FD1', '#B06AB3', '#F7A8A0', '#8BCB8B'];

  var CARD_TABS = [
    { id: 'chars', label: '识字卡', icon: '🃏' },
    { id: 'write', label: '写字卡', icon: '✍️' },
    { id: 'pinyin', label: '拼音课', icon: '🔤' },
    { id: 'text', label: '课文', icon: '📖' },
    { id: 'knowledge', label: '知识宝典', icon: '📚' }
  ];

  var state = {
    screen: 'home',
    soundOn: true,
    bestStars: {},
    completed: {},
    freePlay: false,
    cardsTab: 'chars',
    cardsFilter: 'all',
    writeFilter: 'all',
    overlay: null,
    cardModal: null,
    round: null,
    lastResult: null,
    ttsAvailable: false,
    lastFocused: null,
    traceDirty: false,
    resetArmed: false,
    resetTimer: null,
    autoSpeakTimer: null,
    confettiTimer: null,
    owner: 'guest',
    user: null,
    history: [],
    accountAvailable: true,
    authMode: 'login',
    authBusy: false,
    authError: '',
    authUsername: '',
    syncState: 'idle',
    syncError: '',
    lastSyncedAt: null,
    pendingRecord: null,
    pendingReset: false,
    syncBusy: false,
    syncQueued: false,
    syncPromise: null,
    syncEpoch: 0,
    syncRetryTimer: null
  };

  var units = [];
  var unitById = {};
  var levels = [];
  var allChars = [];
  var charByChar = {};
  var levelById = {};
  var writeCards = [];
  var pinyinLessons = [];
  var textLessons = [];
  var recites = [];

  /* ---------------- 基础工具 ---------------- */

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function $$(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      if (ch === '&') return '&amp;';
      if (ch === '<') return '&lt;';
      if (ch === '>') return '&gt;';
      if (ch === '"') return '&quot;';
      return '&#39;';
    });
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function shuffle(list) {
    var arr = list.slice();
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function prefersReducedMotion() {
    try {
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (err) {
      return false;
    }
  }

  function starSvg(extraClass) {
    return '<svg class="star-svg ' + (extraClass || '') + '" aria-hidden="true"><use href="#icon-star"></use></svg>';
  }

  function momoSvg(symbolId) {
    return '<svg viewBox="0 0 360 420" aria-hidden="true"><use href="#' + (symbolId || 'momo-mascot') + '"></use></svg>';
  }

  function highlightChar(text, ch) {
    var str = String(text || '');
    var idx = str.indexOf(ch);
    if (idx < 0) return esc(str);
    return esc(str.slice(0, idx)) + '<span class="char-hl">' + esc(ch) + '</span>' + esc(str.slice(idx + ch.length));
  }

  /* ---------------- 数据整理 ---------------- */

  function parseExt(ext) {
    var out = {};
    String(ext || '').split(';').forEach(function (part) {
      part = part.trim();
      if (!part) return;
      var idx = part.indexOf(':');
      if (idx < 0) return;
      var k = part.slice(0, idx).trim();
      var v = part.slice(idx + 1).trim();
      if (k) out[k] = v;
    });
    return out;
  }

  function resolveChar(ch, lv) {
    if (charByChar[ch]) return charByChar[ch];
    var raw = DATA.chars ? DATA.chars[ch] : null;
    if (!raw) return null;
    var ext = parseExt(raw[4]);
    var words = String(raw[1] || '').split(/\s+/).filter(Boolean);
    var avoid = ext.a ? ext.a.split(',').filter(Boolean) : [];
    var c = {
      key: ch,
      char: ch,
      pinyin: String(raw[0] || ''),
      words: words.length ? words : [ch],
      sentence: String(raw[2] || ''),
      emoji: String(raw[3] || '✨'),
      levelId: lv.id,
      levelName: lv.unitName,
      levelKicker: lv.kicker,
      levelOrder: lv.unitOrder,
      levelTheme: lv.theme,
      levelColor: lv.unitColor,
      levelIcon: lv.unitIcon,
      levelIndex: lv.chars.length,
      pic: null,
      count: null,
      position: null,
      cloze: null,
      writeInfo: (DATA.writeInfo && DATA.writeInfo[ch]) ? { radical: DATA.writeInfo[ch][0], strokes: DATA.writeInfo[ch][1] } : null
    };
    if (ext.p) {
      c.pic = { emoji: c.emoji, label: ext.p, speak: ext.p, avoid: avoid.slice() };
    }
    if (ext.pos === 'up' || ext.pos === 'down') c.position = ext.pos;
    if (ext.n != null && ext.n !== '' && isFinite(Number(ext.n))) c.count = Number(ext.n);
    if (ext.w) {
      var wi = ext.w.indexOf(ch);
      c.cloze = {
        word: ext.w,
        before: wi > 0 ? ext.w.slice(0, wi) : '',
        after: wi >= 0 ? ext.w.slice(wi + ch.length) : '',
        hint: c.pic ? c.pic.emoji : c.emoji,
        avoid: avoid.slice()
      };
    }
    charByChar[ch] = c;
    allChars.push(c);
    return c;
  }

  function prepareData() {
    (DATA.units || []).forEach(function (rawUnit, unitIndex) {
      var unit = {
        id: rawUnit.id,
        order: rawUnit.order,
        name: rawUnit.name,
        label: rawUnit.label,
        title: rawUnit.order === 0 ? rawUnit.name : rawUnit.label,
        chipName: rawUnit.order === 0 ? '入学准备' : rawUnit.name,
        subtitle: rawUnit.subtitle || '',
        icon: rawUnit.icon,
        color: rawUnit.color,
        index: unitIndex,
        theme: UNIT_THEME[rawUnit.id] || 'home',
        nodes: [],
        charCards: [],
        writeCards: []
      };
      units.push(unit);
      unitById[unit.id] = unit;

      (rawUnit.nodes || []).forEach(function (rawNode, nodeIndex) {
        var lv = {
          id: rawNode.id,
          type: rawNode.type,
          name: rawNode.name,
          icon: rawNode.icon,
          tagline: rawNode.tagline || '',
          mark: rawNode.mark || '',
          index: levels.length,
          unitNodeIndex: nodeIndex,
          seq: levels.length + 1,
          unitId: unit.id,
          unitName: unit.name,
          unitLabel: unit.label,
          unitTitle: unit.title,
          unitSubtitle: unit.subtitle,
          unitIcon: unit.icon,
          unitColor: unit.color,
          unitOrder: unit.order,
          theme: unit.theme,
          kicker: unit.order === 0 ? '入学准备' : (unit.name + ' · ' + (TYPE_TEXT[rawNode.type] || '闯关')),
          quizCount: rawNode.quizCount || 0,
          quiz: (rawNode.quiz || []).map(function (item) {
            return {
              tag: item.tag || '知识闯关',
              ask: item.ask || '',
              opts: (item.opts || []).slice(),
              a: item.a,
              e: item.e || '',
              big: item.big || '',
              lines: (item.lines || []).slice(),
              say: item.say || ''
            };
          }),
          pinyin: rawNode.pinyin || null,
          text: rawNode.text || null,
          recite: rawNode.recite || null,
          chars: [],
          write: [],
          charNames: (rawNode.chars || []).slice(),
          writeNames: (rawNode.write || []).slice()
        };
        lv.chars = lv.charNames.map(function (ch) { return resolveChar(ch, lv); }).filter(function (c, i, arr) {
          return !!c && arr.indexOf(c) === i;
        });
        lv.write = lv.writeNames.map(function (ch) { return charByChar[ch]; }).filter(function (c, i, arr) {
          return !!c && arr.indexOf(c) === i;
        });
        unit.nodes.push(lv);
        levelById[lv.id] = lv;
        levels.push(lv);
        state.bestStars[lv.id] = 0;

        lv.chars.forEach(function (c) {
          if (unit.charCards.indexOf(c) === -1) unit.charCards.push(c);
        });
        lv.write.forEach(function (c) {
          if (unit.writeCards.indexOf(c) === -1) unit.writeCards.push(c);
          if (writeCards.indexOf(c) === -1) writeCards.push(c);
        });
        if (lv.pinyin) {
          pinyinLessons.push({
            node: lv,
            no: lv.pinyin.no || pinyinLessons.length + 1,
            title: lv.pinyin.title || lv.name,
            kind: lv.pinyin.kind || '汉语拼音'
          });
        }
        if (lv.text) {
          textLessons.push({ node: lv, title: lv.text.title || lv.name, author: lv.text.author || '' });
        }
        if (lv.recite) {
          recites.push({
            node: lv,
            unit: unit,
            title: lv.recite.title || '日积月累',
            author: lv.recite.author || '',
            lines: (lv.recite.lines || []).slice()
          });
        }
      });
    });
  }

  function getLevel(levelId) {
    return levelById[levelId] || null;
  }

  function totalStars() {
    return levels.reduce(function (sum, lv) {
      return sum + (state.bestStars[lv.id] || 0);
    }, 0);
  }

  function roundTotal() {
    return (DATA.meta && DATA.meta.questionsPerRound) || 8;
  }

  function maxStars() {
    return levels.length * roundTotal();
  }

  function isLevelFull(lv) {
    return !!lv && (state.bestStars[lv.id] || 0) >= roundTotal();
  }

  function isLevelPassed(lv) {
    return !!lv && (!!state.completed[lv.id] || (state.bestStars[lv.id] || 0) > 0);
  }

  /* 过关解锁：第一关默认开放，之后每一关只要完成前一关就能解锁，不必拿到满星 */
  function isLevelUnlocked(levelOrIndex) {
    if (state.freePlay) return true;
    var idx = typeof levelOrIndex === 'number' ? levelOrIndex : levels.indexOf(levelOrIndex);
    if (idx <= 0) return true;
    return isLevelPassed(levels[idx - 1]);
  }

  function unitStars(u) {
    return u.nodes.reduce(function (sum, lv) { return sum + (state.bestStars[lv.id] || 0); }, 0);
  }

  function unitMax(u) {
    return u.nodes.length * roundTotal();
  }

  /* ---------------- 进度存取 ---------------- */

  function loadProgress() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return;
      if (typeof data.soundOn === 'boolean') state.soundOn = data.soundOn;
      if (typeof data.freePlay === 'boolean') state.freePlay = data.freePlay;
      if (typeof data.owner === 'string' && data.owner) state.owner = data.owner;
      if (data.bestStars && typeof data.bestStars === 'object') {
        levels.forEach(function (lv) {
          var n = Number(data.bestStars[lv.id]);
          state.bestStars[lv.id] = Number.isFinite(n) ? clamp(Math.floor(n), 0, roundTotal()) : 0;
        });
      }
      if (data.completed && typeof data.completed === 'object') {
        levels.forEach(function (lv) {
          if (data.completed[lv.id]) state.completed[lv.id] = true;
        });
      }
      levels.forEach(function (lv) {
        if ((state.bestStars[lv.id] || 0) > 0) state.completed[lv.id] = true;
      });
    } catch (err) {
      /* 隐私模式或禁用存储时，安静地使用默认进度 */
    }
  }

  function saveProgress() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        bestStars: state.bestStars,
        completed: state.completed,
        freePlay: state.freePlay,
        soundOn: state.soundOn,
        owner: state.owner || 'guest'
      }));
    } catch (err) {
      /* 无法写入时忽略，不影响当前游玩 */
    }
  }

  /* ---------------- 声音与提示 ---------------- */

  function sfx(name) {
    if (!Audio || !state.soundOn) return;
    try {
      if (typeof Audio[name] === 'function') Audio[name]();
    } catch (err) {
      /* 忽略音频错误 */
    }
  }

  var lastVoiceToastAt = 0;

  function notifyNoVoice() {
    var now = Date.now();
    if (now - lastVoiceToastAt < 1600) return;
    lastVoiceToastAt = now;
    toast('这台设备暂时没有中文朗读，跟着拼音读一读吧～', '🔈');
  }

  function notifySoundOff() {
    toast('声音关掉啦，点右上角的小喇叭打开声音', '🔇');
  }

  /* 中文语音引擎直接读拼音字母（如 a、o、e、bà）时，常会按英文字母读成 A/B/C。
     把拼音音节换成同音汉字后再交给语音引擎，让它们用中文发音读出来。 */
  var PINYIN_SPEECH_FALLBACK = {
    b: '玻', p: '坡', m: '摸', f: '佛', d: '得', t: '特', n: '讷', l: '勒',
    g: '哥', k: '科', h: '喝', j: '鸡', q: '七', x: '西',
    zh: '知', ch: '吃', sh: '诗', r: '日', z: '资', c: '雌', s: '思', y: '衣', w: '乌',
    a: '啊', o: '噢', e: '婀', i: '衣', u: '乌', 'ü': '迂',
    ai: '哀', ei: '诶', ui: '威', ao: '凹', ou: '欧', iu: '优', ie: '耶', 'üe': '约',
    er: '儿', an: '安', en: '恩', in: '因', un: '温', 'ün': '晕',
    ang: '昂', eng: '鞥', ing: '英', ong: '嗡',
    'ā': '阿', 'á': '啊', 'ǎ': '啊', 'à': '啊',
    'é': '鹅', 'è': '饿', 'ě': '鹅',
    'ú': '乌', 'ǔ': '乌', 'ù': '乌', 'ǐ': '椅',
    ba: '爸', ma: '妈', ge: '哥', di: '弟', zi: '资', ci: '雌', si: '思',
    zhi: '知', chi: '吃', shi: '诗', ri: '日', yi: '衣', wu: '乌', yu: '鱼',
    ye: '耶', yue: '约', yuan: '圆', yin: '因', yun: '云', ying: '英',
    'bá': '拔', bai: '掰', 'cā': '擦', 'chuí': '垂', 'chuāng': '窗', 'dā': '搭', 'dēng': '灯',
    'fó': '佛', gui: '归', 'guì': '贵', 'gǔ': '古', 'huá': '滑', 'huār': '花儿',
    ju: '居', jun: '军', 'jū': '居', 'jūn': '军', liu: '流', 'mà': '骂', 'má': '麻', 'ní': '泥',
    'piāo': '飘', 'pāng': '乓', 'pīng': '乒', 'qiú': '球', qu: '区', shui: '水',
    'tuō': '拖', xiu: '休', 'xiù': '秀', xu: '需', 'xū': '需',
    'yuǎn': '远', 'yóu': '游', 'yǎn': '眼', 'yǐ': '椅', 'yǒng': '泳',
    'zhé': '折', 'zī': '资', 'ǎo': '袄', 'yīng': '英'
  };
  var PINYIN_SPEECH = null;

  function buildPinyinSpeechMap() {
    var map = {};
    var chars = (DATA && DATA.chars) || {};
    Object.keys(chars).forEach(function (ch) {
      var raw = chars[ch];
      var py = String((raw && raw[0]) || '').trim();
      if (py && py.indexOf(' ') < 0 && !map[py]) map[py] = ch;
    });
    Object.keys(PINYIN_SPEECH_FALLBACK).forEach(function (k) {
      map[k] = PINYIN_SPEECH_FALLBACK[k];
    });
    return map;
  }

  function speechSafeText(text) {
    var str = String(text == null ? '' : text);
    if (!PINYIN_SPEECH) PINYIN_SPEECH = buildPinyinSpeechMap();
    return str.replace(/[A-Za-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüńňǹḿ]+/g, function (token) {
      return PINYIN_SPEECH[token] || token;
    });
  }

  function speakText(text, opts, quiet) {
    if (!Audio || !state.soundOn || !text) return false;
    if (!Audio.hasChineseVoice()) {
      if (!quiet) notifyNoVoice();
      return false;
    }
    try {
      return Audio.speak(speechSafeText(text), opts || {});
    } catch (err) {
      return false;
    }
  }

  function refreshTtsState() {
    state.ttsAvailable = !!(Audio && Audio.hasChineseVoice && Audio.hasChineseVoice());
    return state.ttsAvailable;
  }

  /* ---------------- 读准字音 ---------------- */
  /* 单独朗读一个汉字时，部分语音引擎会读错多音字或声调；
     用“字，词语的字”这种带语境的短语来朗读，能稳定读准字音。 */

  function speakWordOf(c) {
    if (!c) return '';
    if (c.speakWord) return c.speakWord;
    if (c.words && c.words.length) return c.words[0];
    return '';
  }

  function charPhrase(c) {
    if (!c) return '';
    var w = speakWordOf(c);
    return w ? c.char + '，' + w + '的' + c.char : c.char;
  }

  function clearScheduledSpeech() {
    if (state.autoSpeakTimer) {
      window.clearTimeout(state.autoSpeakTimer);
      state.autoSpeakTimer = null;
    }
  }

  function scheduleSpeech(fn, delay) {
    clearScheduledSpeech();
    state.autoSpeakTimer = window.setTimeout(function () {
      state.autoSpeakTimer = null;
      fn();
    }, Math.max(0, delay || 0));
  }

  function updateSoundUI() {
    $$('.js-sound-toggle').forEach(function (btn) {
      btn.innerHTML = '<span aria-hidden="true">' + (state.soundOn ? '🔊' : '🔇') + '</span>';
      btn.setAttribute('aria-pressed', state.soundOn ? 'true' : 'false');
      btn.setAttribute('aria-label', state.soundOn ? '关闭声音' : '打开声音');
      btn.classList.toggle('is-muted', !state.soundOn);
    });
  }

  function toggleSound() {
    state.soundOn = !state.soundOn;
    if (Audio) {
      Audio.setEnabled(state.soundOn);
      if (state.soundOn) {
        Audio.init();
        Audio.click();
      }
    }
    updateSoundUI();
    saveProgress();
    toast(
      state.soundOn ? '声音打开啦，一起听一听吧！' : '声音关掉啦，安静玩一会儿～',
      state.soundOn ? '🔊' : '🔇'
    );
    if (state.soundOn) {
      if (state.screen === 'quiz') schedulePromptSpeech(280);
      else if (state.overlay && state.overlay.type === 'card' && state.cardModal) scheduleCardSpeech(320);
    }
  }

  function toast(message, icon) {
    var region = document.getElementById('toast-region');
    if (!region) return;
    while (region.children.length >= 2) region.removeChild(region.firstChild);
    var el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = '<span class="toast-icon" aria-hidden="true">' + esc(icon || '✨') + '</span><span>' + esc(message) + '</span>';
    region.appendChild(el);
    window.setTimeout(function () {
      el.classList.add('is-leaving');
      window.setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 320);
    }, 2400);
  }


  /* ---------------- 首页与地图 ---------------- */

  function updateStarUI() {
    var total = String(totalStars());
    var max = '/ ' + maxStars();
    $$('.js-total-stars').forEach(function (el) { el.textContent = total; });
    $$('.js-total-max').forEach(function (el) { el.textContent = max; });
    $$('.js-char-total').forEach(function (el) { el.textContent = String(allChars.length); });
    $$('.js-write-total').forEach(function (el) { el.textContent = String(writeCards.length); });
    $$('.js-level-total').forEach(function (el) { el.textContent = String(levels.length); });
    $$('.js-pinyin-total').forEach(function (el) { el.textContent = String(pinyinLessons.length); });
    $$('.js-text-total').forEach(function (el) { el.textContent = String(textLessons.length); });
  }

  function renderHomeProgress() {
    var wrap = document.getElementById('home-progress-islands');
    var total = totalStars();
    var max = maxStars();
    if (wrap) {
      wrap.innerHTML = units.map(function (u) {
        var got = unitStars(u);
        var full = got >= unitMax(u);
        return '<span class="progress-island' + (got > 0 ? ' is-lit' : '') + (full ? ' is-full' : '') + '" style="--island-color:' + u.color + '" title="' + esc(u.title) + '">' +
          '<span class="pi-icon" aria-hidden="true">' + u.icon + '</span>' +
          '<span class="pi-count">' + (got > 0 ? got : '') + '</span>' +
          '</span>';
      }).join('');
    }
    var nextLv = latestProgressLevel();
    var text = document.getElementById('home-progress-text');
    if (text) {
      if (total <= 0) text.textContent = '已收集 0 / ' + max + ' 颗小星星 · 共 ' + levels.length + ' 关';
      else if (total >= max) text.textContent = '太厉害啦！' + max + ' 颗小星星全部收集齐啦！';
      else if (nextLv) text.textContent = '已收集 ' + total + ' / ' + max + ' 颗小星星 · 下一关：第 ' + nextLv.seq + ' 关 ' + nextLv.name;
      else text.textContent = '已收集 ' + total + ' / ' + max + ' 颗小星星 · 继续加油！';
    }
    $$('.js-home-cta-text').forEach(function (el) {
      if (total <= 0) el.textContent = '开始闯关';
      else if (!nextLv) el.textContent = '全部通关啦';
      else el.textContent = '继续闯关';
    });
  }

  /* 最新可继续的关卡：优先返回已解锁但还没开始过的关卡，其次返回已解锁且尚未满星的关卡（全部满星时返回 null） */
  function latestProgressLevel() {
    var partial = null;
    for (var i = 0; i < levels.length; i++) {
      var lv = levels[i];
      if (!isLevelUnlocked(lv.index) || isLevelFull(lv)) continue;
      if ((state.bestStars[lv.id] || 0) === 0 && !isLevelPassed(lv)) return lv;
      if (!partial) partial = lv;
    }
    return partial;
  }

  function renderContinueCard() {
    var wrap = document.getElementById('map-continue');
    if (!wrap) return;
    var total = totalStars();
    var lv = latestProgressLevel();
    if (total <= 0 || !lv) {
      wrap.hidden = true;
      wrap.innerHTML = '';
      return;
    }
    var best = state.bestStars[lv.id] || 0;
    var started = best > 0 || isLevelPassed(lv);
    var perLevel = roundTotal();
    wrap.hidden = false;
    wrap.innerHTML = '<button class="continue-card" type="button" data-action="start-level" data-level-id="' + lv.id + '" aria-label="继续闯关：' + esc(lv.kicker + '，' + lv.name + '，最好成绩 ' + best + ' 颗星') + '">' +
      '<span class="continue-flag" aria-hidden="true">📍</span>' +
      '<span class="continue-copy">' +
        '<span class="continue-kicker">' + (started ? '从最新关卡继续' : '下一关') + ' · 第 ' + lv.seq + ' 关</span>' +
        '<strong class="continue-name">' + esc(lv.name) + '</strong>' +
        '<span class="continue-sub">' + (started ? '已获得 ' + best + ' / ' + perLevel + ' 颗星，可以再挑战一次刷新成绩' : '这一关还没开始，去收集 ' + perLevel + ' 颗小星星吧') + '</span>' +
      '</span>' +
      '<span class="continue-go">继续闯关 <span aria-hidden="true">→</span></span>' +
    '</button>';
  }

  function levelCardHTML(lv, perLevel) {
    var best = state.bestStars[lv.id] || 0;
    var full = best >= perLevel;
    var locked = !isLevelUnlocked(lv.index);
    var started = best > 0 || isLevelPassed(lv);
    var side = lv.unitNodeIndex % 2 === 0 ? 'slot-left' : 'slot-right';
    var statusCls = locked ? 'lv-status lv-status--lock' : (full ? 'lv-status lv-status--full' : (started ? 'lv-status lv-status--rec' : 'lv-status'));
    var statusTxt = locked ? '未解锁' : (full ? '满星通关' : (started ? '继续挑战' : '待探索'));

    var charsHtml = '';
    if (lv.chars.length) {
      charsHtml = lv.chars.slice(0, 8).map(function (c) {
        return '<span class="lv-char">' + esc(c.char) + '</span>';
      }).join('');
      var extra = lv.chars.length - 8;
      if (extra > 0) charsHtml += '<span class="lv-char lv-more">+' + extra + '</span>';
    } else if (lv.mark) {
      charsHtml = lv.mark.split(/\s+/).filter(Boolean).map(function (m) {
        return '<span class="lv-char lv-char--pinyin">' + esc(m) + '</span>';
      }).join('');
    } else if (lv.type === 'intro') {
      charsHtml = '<span class="lv-char lv-char--pinyin">我是中国人</span>';
    }

    var miniStars = '';
    for (var i = 0; i < perLevel; i++) {
      miniStars += '<span class="mini-star' + (i < best ? ' is-on' : '') + '">★</span>';
    }
    var cardCls = 'level-card theme-' + lv.theme + (full ? ' is-complete' : '') + (locked ? ' is-locked' : '');
    var aria = locked
      ? lv.kicker + '，' + lv.name + '，尚未解锁，完成前一关即可解锁'
      : lv.kicker + '，' + lv.name + '，' + lv.tagline + '，最好成绩 ' + best + ' 颗星，共 ' + perLevel + ' 颗' + (full ? '，已满星' : '');
    var goText = locked ? '🔒 完成前一关解锁' : (full ? '再玩一次' : (started ? '继续闯关' : '去闯关'));
    var scoreText = locked ? '先完成前一关' : (best > 0 ? best + ' / ' + perLevel + ' 颗星' : '还没收集星星');
    var badge = locked
      ? '<span class="level-art-badge level-art-badge--lock">🔒</span>'
      : (full ? '<span class="level-art-badge">🏆</span>' : '');

    return '<article class="level-slot ' + side + '" style="--lv-color:' + lv.unitColor + ';--lv-order:' + lv.unitNodeIndex + '">' +
      '<button class="' + cardCls + '" type="button" data-action="start-level" data-level-id="' + lv.id + '"' + (locked ? ' aria-disabled="true" data-locked="true"' : '') + ' aria-label="' + esc(aria) + '">' +
        '<span class="level-art theme-' + lv.theme + '" aria-hidden="true">' +
          '<span class="level-art-num">' + pad2(lv.seq) + '</span>' +
          '<span class="level-art-cloud c1"></span><span class="level-art-cloud c2"></span>' +
          '<span class="level-art-hill"></span>' +
          '<span class="level-art-spark s1">✦</span><span class="level-art-spark s2">✦</span>' +
          '<span class="level-art-icon">' + lv.icon + '</span>' +
          '<span class="level-art-chara"><svg viewBox="0 0 360 420"><use href="#momo-mascot"></use></svg></span>' +
          badge +
        '</span>' +
        '<span class="level-body">' +
          '<span class="level-heading"><span class="lv-order">' + esc(lv.kicker) + '</span><span class="' + statusCls + '">' + statusTxt + '</span></span>' +
          '<span class="level-name">' + esc(lv.name) + '</span>' +
          '<span class="level-tagline">' + esc(lv.tagline) + '</span>' +
          '<span class="level-chars">' + charsHtml + '</span>' +
          '<span class="level-foot">' +
            '<span class="lv-score"><span class="mini-stars" aria-hidden="true">' + miniStars + '</span><span class="lv-score-text">' + scoreText + '</span></span>' +
            '<span class="lv-go">' + goText + (locked ? '' : ' <span aria-hidden="true">→</span>') + '</span>' +
          '</span>' +
        '</span>' +
      '</button>' +
    '</article>';
  }

  function unitHeadHTML(u) {
    var got = unitStars(u);
    var max = unitMax(u);
    var done = u.nodes.filter(isLevelFull).length;
    var kicker = u.order === 0 ? '入学准备' : u.name;
    return '<header class="unit-head" style="--unit-color:' + u.color + '">' +
      '<span class="unit-emblem" aria-hidden="true">' + u.icon + '</span>' +
      '<div class="unit-head-copy">' +
        '<span class="unit-kicker">' + esc(kicker) + '</span>' +
        '<h3 class="unit-title">' + esc(u.title) + '</h3>' +
        '<p class="unit-sub">' + esc(u.subtitle) + '</p>' +
      '</div>' +
      '<span class="unit-stars" aria-label="本单元已获得 ' + got + ' 颗星，共 ' + max + ' 颗">' +
        starSvg('star-svg--gold') +
        '<b>' + got + '</b><span class="unit-stars-max">/ ' + max + '</span>' +
        '<span class="unit-done">' + done + ' / ' + u.nodes.length + ' 关</span>' +
      '</span>' +
    '</header>';
  }

  function renderMap() {
    var list = document.getElementById('level-list');
    if (!list) return;
    var total = totalStars();
    var perLevel = roundTotal();
    var completeCount = levels.filter(isLevelFull).length;
    var note = document.getElementById('map-note');
    if (note) {
      if (state.freePlay) note.textContent = '自由挑战已开启：所有关卡都可以直接挑战，快去挑喜欢的关卡吧！';
      else if (total <= 0) note.textContent = '共 ' + levels.length + ' 关、' + units.length + ' 个学习单元，完成一关就能解锁下一关，每关最多 ' + perLevel + ' 颗星哦！';
      else if (completeCount >= levels.length) note.textContent = '太厉害了！' + levels.length + ' 关全部满星通关啦！';
      else note.textContent = '已满星通关 ' + completeCount + ' / ' + levels.length + ' 关，完成一关就能解锁下一关，不用满星也可以继续往前哦！';
    }

    list.innerHTML = units.map(function (u) {
      return '<section class="unit-section unit-section--' + u.id + '" style="--unit-color:' + u.color + '" aria-label="' + esc(u.title) + '">' +
        unitHeadHTML(u) +
        '<div class="unit-nodes">' + u.nodes.map(function (lv) { return levelCardHTML(lv, perLevel); }).join('') + '</div>' +
      '</section>';
    }).join('');
    renderContinueCard();
  }

  function setScreen(name) {
    clearScheduledSpeech();
    if (Audio) {
      try { Audio.stop(); } catch (err) { /* noop */ }
    }
    state.screen = name;
    document.body.dataset.screen = name;
    $$('.screen').forEach(function (sec) {
      var active = sec.dataset.screen === name;
      sec.hidden = !active;
      sec.classList.toggle('is-active', active);
    });
    if (name === 'home') {
      updateStarUI();
      renderHomeProgress();
    } else if (name === 'map') {
      updateStarUI();
      renderMap();
    } else if (name === 'cards') {
      updateStarUI();
      renderCardsScreen();
    }
    window.scrollTo(0, 0);
  }

  /* ---------------- 出题与选项 ---------------- */

  var HEAVY_TYPES = { count: true, position: true, cloze: true };

  function candidateTypes(c, allowListen) {
    var types = [];
    if (typeof c.count === 'number') types.push('count');
    else if (c.position) types.push('position');
    else if (c.pic) types.push('picture');
    if (typeof c.count !== 'number' && !c.position && c.cloze) types.push('cloze');
    if (allowListen) types.push('listen');
    types.push('pinyin');
    return types;
  }

  function choosePool(lists, target, count) {
    var picked = [];
    var seen = {};
    seen[target.char] = true;
    lists.forEach(function (list) {
      var arr = shuffle(list || []);
      for (var i = 0; i < arr.length && picked.length < count; i++) {
        var o = arr[i];
        if (!o || seen[o.char]) continue;
        seen[o.char] = true;
        picked.push(o);
      }
    });
    return picked;
  }

  function buildOptions(c, type) {
    var lv = levelById[c.levelId];
    var poolFrom = lv ? lv.chars : [];
    var picked = [];

    if (type === 'count') {
      var nums = shuffle(allChars.filter(function (o) {
        return typeof o.count === 'number' && o.char !== c.char;
      })).sort(function (a, b) {
        return Math.abs(a.count - c.count) - Math.abs(b.count - c.count);
      });
      picked = shuffle(nums.slice(0, 4)).slice(0, 3);
    } else if (type === 'position') {
      var opposite = charByChar[c.position === 'up' ? '下' : '上'];
      picked = [opposite, charByChar['大'], charByChar['小']].filter(function (o) {
        return o && o.char !== c.char;
      });
    } else if (type === 'pinyin' || type === 'listen') {
      var diffPinyin = function (o) { return o.pinyin !== c.pinyin; };
      picked = choosePool([
        poolFrom.filter(diffPinyin),
        allChars.filter(diffPinyin),
        poolFrom,
        allChars
      ], c, 3);
    } else if (type === 'cloze') {
      var avoid = {};
      ((c.cloze && c.cloze.avoid) || []).forEach(function (ch) { avoid[ch] = true; });
      var allowed = function (o) { return !avoid[o.char]; };
      picked = choosePool([
        poolFrom.filter(allowed),
        allChars.filter(allowed),
        poolFrom,
        allChars
      ], c, 3);
    } else if (type === 'picture') {
      var picAvoid = {};
      ((c.pic && c.pic.avoid) || []).forEach(function (ch) { picAvoid[ch] = true; });
      var picAllowed = function (o) { return !picAvoid[o.char]; };
      picked = choosePool([
        poolFrom.filter(picAllowed),
        allChars.filter(picAllowed),
        poolFrom,
        allChars
      ], c, 3);
    } else {
      picked = choosePool([poolFrom, allChars], c, 3);
    }

    return shuffle([c].concat(picked));
  }

  function makeCharQuestion(type, c) {
    return {
      type: type,
      target: c,
      answer: c.char,
      options: buildOptions(c, type),
      solved: false,
      revealed: false,
      firstTry: null,
      wrong: []
    };
  }

  function buildCharQuestionDeck(level, targets, allowListen) {
    if (!targets.length) return [];
    var candidates = targets.map(function (c) { return candidateTypes(c, allowListen); });
    var counts = {};
    var chosen = new Array(targets.length);
    var best = null;

    function search(i, cost, prevType) {
      if (best && cost >= best.cost) return;
      if (i === targets.length) {
        if (!best || cost < best.cost) best = { cost: cost, choices: chosen.slice() };
        return;
      }
      var ranked = candidates[i].map(function (t, idx) {
        return { t: t, rank: idx, r: idx * 7 + Math.random() * 3 };
      }).sort(function (a, b) { return a.r - b.r; });

      for (var k = 0; k < ranked.length; k++) {
        var opt = ranked[k];
        var t = opt.t;
        var cnt = counts[t] || 0;
        var cap = t === 'pinyin' ? 4 : 3;
        if (cnt >= cap) continue;
        var add = opt.rank * 6 + Math.random() * 1.2;
        if (t === prevType) add += 22;
        if (cnt >= 2) add += HEAVY_TYPES[t] ? 5 : 2;
        counts[t] = cnt + 1;
        chosen[i] = t;
        search(i + 1, cost + add, t);
        counts[t] = cnt;
      }
    }

    search(0, 0, null);
    var types = best ? best.choices : targets.map(function (c) { return candidateTypes(c, allowListen)[0]; });
    return targets.map(function (c, i) {
      return makeCharQuestion(types[i] || candidates[i][0], c);
    });
  }

  function makeQuizQuestion(item) {
    return {
      type: 'quiz',
      target: null,
      quiz: item,
      answer: item.a,
      options: shuffle(item.opts.slice()),
      solved: false,
      revealed: false,
      firstTry: null,
      wrong: []
    };
  }

  function createRound(level) {
    refreshTtsState();
    var perRound = roundTotal();
    var allowListen = state.ttsAvailable;
    var pool = shuffle(level.quiz || []);
    var chars = shuffle(level.chars || []);
    var quizToUse = Math.min(level.quizCount || 0, pool.length, perRound);
    var charSlots = perRound - quizToUse;
    var chosenChars = chars.slice(0, charSlots);
    var deficit = charSlots - chosenChars.length;

    if (deficit > 0) {
      quizToUse = Math.min(pool.length, quizToUse + deficit, perRound);
      charSlots = perRound - quizToUse;
      chosenChars = chosenChars.slice(0, charSlots);
    }

    var quizQuestions = pool.slice(0, quizToUse).map(makeQuizQuestion);
    var charQuestions = buildCharQuestionDeck(level, chosenChars, allowListen);
    var deck = shuffle(quizQuestions.concat(charQuestions));

    return {
      levelId: level.id,
      level: level,
      questions: deck,
      index: 0,
      stars: 0
    };
  }


  /* ---------------- 答题界面 ---------------- */

  function currentQuestion() {
    var round = state.round;
    if (!round) return null;
    return round.questions[round.index] || null;
  }

  function startLevel(levelId) {
    var lv = getLevel(levelId);
    if (!lv) return;
    if (!isLevelUnlocked(lv.index)) {
      sfx('wrong');
      toast('先完成前一关，才能解锁这里哦！', '🔒');
      return;
    }
    if (Audio) {
      try { Audio.init(); } catch (err) { /* noop */ }
    }
    state.round = createRound(lv);
    state.lastResult = null;
    setScreen('quiz');
    renderQuizHud();
    renderQuestion();
    schedulePromptSpeech(420);
  }

  function quizReadText(q) {
    if (!q || q.type !== 'quiz') return '';
    var quiz = q.quiz;
    var parts = [quiz.ask];
    if (quiz.lines && quiz.lines.length) parts.push(quiz.lines.join(' ').replace(/\{\}/g, '什么'));
    if (quiz.say) parts.push(quiz.say);
    return parts.join(' ');
  }

  function promptSpeechText(q) {
    if (!q) return '';
    if (q.type === 'listen') return charPhrase(q.target);
    if (q.type === 'picture' && q.target.pic) return q.target.pic.speak || q.target.pic.label;
    return '';
  }

  function schedulePromptSpeech(delay) {
    clearScheduledSpeech();
    if (!state.soundOn || state.screen !== 'quiz' || !state.round) return;
    var q = currentQuestion();
    if (!q || q.solved) return;
    if (!Audio || !Audio.hasChineseVoice()) return;
    var text = promptSpeechText(q);
    if (!text) return;
    var opts = q.type === 'listen' ? { rate: 0.8, pitch: 1.03 } : { rate: 0.82, pitch: 1.04 };
    state.autoSpeakTimer = window.setTimeout(function () {
      state.autoSpeakTimer = null;
      if (state.screen === 'quiz' && state.round && currentQuestion() === q && !q.solved) {
        speakText(text, opts, true);
      }
    }, Math.max(0, delay == null ? 380 : delay));
  }

  function playPrompt() {
    var q = currentQuestion();
    if (!q || q.solved) return;
    sfx('click');
    if (!state.soundOn) {
      notifySoundOff();
      return;
    }
    var text = '';
    if (q.type === 'listen') text = charPhrase(q.target);
    else if (q.type === 'picture' && q.target.pic) text = q.target.pic.speak || q.target.pic.label;
    else if (q.type === 'pinyin') text = speakWordOf(q.target);
    else if (q.type === 'count') text = '数一数，一共有几个？';
    else if (q.type === 'position') text = '小星星在花朵的哪里？';
    else if (q.type === 'cloze') text = '填一填，把词语补完整。';
    else if (q.type === 'quiz') text = quizReadText(q);
    if (!text) return;
    clearScheduledSpeech();
    speakText(text, { rate: q.type === 'listen' ? 0.78 : 0.84 }, false);
  }

  function speakTarget() {
    var q = currentQuestion();
    if (!q || !q.target) return;
    sfx('click');
    if (!state.soundOn) {
      notifySoundOff();
      return;
    }
    speakText(charPhrase(q.target), { rate: 0.78 }, false);
  }

  function revealListenPinyin() {
    var q = currentQuestion();
    if (!q || q.type !== 'listen' || q.solved) return;
    var el = document.getElementById('listen-pinyin');
    var btn = $('[data-action="reveal-pinyin"]');
    if (el) {
      el.hidden = false;
      el.innerHTML = '<b>' + esc(q.target.pinyin) + '</b><span>' + esc(q.target.words[0]) + '</span>';
    }
    if (btn) btn.hidden = true;
    sfx('pop');
  }

  function positionSvg(position) {
    var isUp = position === 'up';
    var flowerY = isUp ? 128 : 76;
    var starY = isUp ? 48 : 162;
    var label = '小星星在花朵的' + (isUp ? '上面' : '下面');
    var petals = '';
    for (var a = 0; a < 360; a += 60) {
      petals += '<ellipse cx="0" cy="-21" rx="11" ry="18" fill="' + (a % 120 === 0 ? '#F7A8A0' : '#FFB9B0') + '" stroke="#21384A" stroke-width="4" transform="rotate(' + a + ')"/>';
    }
    return '<div class="position-row">' +
      '<svg class="position-svg" viewBox="0 0 280 224" role="img" aria-label="' + label + '">' +
        '<ellipse cx="140" cy="204" rx="92" ry="12" fill="#E4D3AE" opacity=".8"/>' +
        '<g transform="translate(140 ' + flowerY + ')">' +
          '<path d="M0 20 C 2 42 -5 56 -2 76" fill="none" stroke="#3F8F5F" stroke-width="9" stroke-linecap="round"/>' +
          '<path d="M-2 46 C -24 34 -38 42 -40 54 C -22 62 -8 58 -2 46 Z" fill="#8BCB8B" stroke="#21384A" stroke-width="4" stroke-linejoin="round"/>' +
          '<path d="M-2 58 C 18 48 34 54 36 66 C 18 72 4 68 -2 58 Z" fill="#A9DC9C" stroke="#21384A" stroke-width="4" stroke-linejoin="round"/>' +
          petals +
          '<circle r="13" fill="#FFC94A" stroke="#21384A" stroke-width="4"/>' +
          '<circle cx="-4" cy="-4" r="3.5" fill="#FFF3C4"/>' +
        '</g>' +
        '<g transform="translate(140 ' + starY + ')">' +
          '<path d="M0 -32 L9 -10 L33 -8 L15 8 L20 31 L0 19 L-20 31 L-15 8 L-33 -8 L-9 -10 Z" fill="#FFC94A" stroke="#21384A" stroke-width="5" stroke-linejoin="round"/>' +
          '<circle cx="-9" cy="-4" r="3" fill="#21384A"/><circle cx="9" cy="-4" r="3" fill="#21384A"/>' +
          '<path d="M-7 6 Q 0 12 7 6" fill="none" stroke="#21384A" stroke-width="3" stroke-linecap="round"/>' +
        '</g>' +
      '</svg>' +
    '</div>';
  }

  function blankify(text) {
    return String(text == null ? '' : text).split('{}').map(esc).join('<span class="quiz-blank" aria-label="空格">?</span>');
  }

  function renderPromptHTML(q) {
    var c = q.target;
    var label = TYPE_LABEL[q.type] || '认一认';
    var title = PROMPT_TEXT[q.type] || '选出正确的答案';
    var visual = '';

    if (q.type === 'quiz') {
      var z = q.quiz;
      var linesHtml = '';
      if (z.lines && z.lines.length) {
        linesHtml = '<div class="quiz-lines">' + z.lines.map(function (line) {
          return '<p class="quiz-line">' + blankify(line) + '</p>';
        }).join('') + '</div>';
      }
      return '<div class="prompt-head">' +
          '<span class="prompt-kind prompt-kind--quiz">' + esc(label) + ' · ' + esc(z.tag) + '</span>' +
          '<h2 class="prompt-title" id="prompt-title">' + blankify(z.ask) + '</h2>' +
        '</div>' +
        '<div class="prompt-visual prompt-visual--quiz">' +
          (z.big ? '<div class="quiz-big" aria-hidden="true">' + esc(z.big) + '</div>' : '') +
          linesHtml +
          '<div class="quiz-tools">' +
            '<button class="hint-listen" type="button" data-action="play-prompt"><span aria-hidden="true">🔊</span> 读一读题目</button>' +
            (z.say ? '<span class="quiz-say">' + esc(z.say) + '</span>' : '') +
          '</div>' +
        '</div>';
    }

    if (q.type === 'listen') {
      visual = '<div class="prompt-visual prompt-visual--listen">' +
        '<div class="listen-box">' +
          '<button class="listen-box-btn" type="button" data-action="play-prompt" aria-label="再听一遍这个字">' +
            '<span class="speaker-big" aria-hidden="true">' +
              '<span class="speaker-ring r1"></span><span class="speaker-ring r2"></span><span class="speaker-ring r3"></span>' +
              '<span class="speaker-glyph">🔊</span>' +
            '</span>' +
          '</button>' +
          '<div class="listen-side">' +
            '<p class="listen-tip">点一点小喇叭，再听一遍</p>' +
            '<p class="pinyin-reveal" id="listen-pinyin" hidden></p>' +
            '<button class="link-btn" type="button" data-action="reveal-pinyin">听不清？看拼音提示</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    } else if (q.type === 'pinyin') {
      visual = '<div class="prompt-visual prompt-visual--pinyin">' +
        '<div class="pinyin-card">' +
          '<span class="pinyin-big">' + esc(c.pinyin) + '</span>' +
          '<button class="speaker-mini" type="button" data-action="play-prompt" aria-label="听一听词语提示">🔊</button>' +
        '</div>' +
        '<p class="pinyin-tip">大声读一读拼音，再找出对应的汉字</p>' +
      '</div>';
    } else if (q.type === 'picture') {
      visual = '<div class="prompt-visual prompt-visual--picture">' +
        '<div class="picture-row">' +
          '<figure class="picture-frame">' +
            '<span class="picture-tape" aria-hidden="true"></span>' +
            '<span class="picture-emoji" role="img" aria-label="' + esc(c.pic.label) + '">' + esc(c.pic.emoji) + '</span>' +
          '</figure>' +
          '<div class="picture-side">' +
            '<span class="picture-label">' + esc(c.pic.label) + '</span>' +
            '<button class="hint-listen" type="button" data-action="play-prompt"><span aria-hidden="true">🔊</span> 听一听</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    } else if (q.type === 'count') {
      var thing = COUNT_THINGS[c.count] || { icon: '⭐', name: '星星' };
      var items = '';
      for (var i = 0; i < c.count; i++) {
        items += '<span class="count-item" style="--i:' + i + '" aria-hidden="true">' + thing.icon + '</span>';
      }
      visual = '<div class="prompt-visual prompt-visual--count">' +
        '<div class="count-row">' +
          '<div class="count-tray' + (c.count > 5 ? ' is-two-rows' : '') + '" role="img" aria-label="一共有 ' + c.count + ' 个' + esc(thing.name) + '">' + items + '</div>' +
          '<p class="count-tip">一个一个数，别着急～</p>' +
        '</div>' +
      '</div>';
    } else if (q.type === 'position') {
      visual = '<div class="prompt-visual prompt-visual--position">' + positionSvg(c.position) + '</div>';
    } else if (q.type === 'cloze') {
      var zc = c.cloze;
      visual = '<div class="prompt-visual prompt-visual--cloze">' +
        '<div class="cloze-row">' +
          '<div class="cloze-word" aria-label="词语填空">' +
            (zc.before ? '<span class="cloze-part">' + esc(zc.before) + '</span>' : '') +
            '<span class="cloze-blank" aria-label="缺少的字">?</span>' +
            (zc.after ? '<span class="cloze-part">' + esc(zc.after) + '</span>' : '') +
          '</div>' +
          '<div class="cloze-side">' +
            '<span class="cloze-hint" aria-hidden="true">' + esc(zc.hint) + '</span>' +
            '<span class="cloze-tip">想一想，哪个字能组成词语？</span>' +
          '</div>' +
        '</div>' +
      '</div>';
    }

    return '<div class="prompt-head">' +
        '<span class="prompt-kind">' + esc(label) + '</span>' +
        '<h2 class="prompt-title" id="prompt-title">' + esc(title) + '</h2>' +
      '</div>' +
      visual;
  }

  function renderOptionsHTML(q) {
    if (q.type === 'quiz') {
      return q.options.map(function (opt, i) {
        return '<button class="option-tile option-tile--text" type="button" data-action="answer" data-opt="' + esc(opt) + '" style="--tilt:' + OPTION_TILTS[i % OPTION_TILTS.length] + '">' +
          '<span class="opt-text">' + esc(opt) + '</span>' +
          '<span class="option-badge" aria-hidden="true"></span>' +
        '</button>';
      }).join('');
    }
    return q.options.map(function (o, i) {
      return '<button class="option-tile" type="button" data-action="answer" data-opt="' + esc(o.char) + '" style="--tilt:' + OPTION_TILTS[i % OPTION_TILTS.length] + '">' +
        '<span class="option-pinyin" aria-hidden="true">' + esc(o.pinyin) + '</span>' +
        '<span class="option-char">' + esc(o.char) + '</span>' +
        '<span class="option-badge" aria-hidden="true"></span>' +
      '</button>';
    }).join('');
  }

  function applyOptionsState(q) {
    var grid = document.getElementById('quiz-options');
    if (!grid) return;
    $$('.option-tile', grid).forEach(function (tile) {
      var val = tile.dataset.opt;
      var isAnswer = val === q.answer;
      var isWrong = q.wrong.indexOf(val) !== -1;
      tile.classList.toggle('is-correct', isAnswer && q.solved);
      tile.classList.toggle('is-wrong', isWrong);
      tile.classList.toggle('is-dim', q.solved && !isAnswer);
      var disabled = q.solved || isWrong;
      tile.disabled = disabled;
      tile.setAttribute('aria-disabled', disabled ? 'true' : 'false');
    });
  }

  function feedbackDetailHTML(c) {
    return '<span class="feedback-word"><b class="pinyin-inline">' + esc(c.pinyin) + '</b><strong>' + esc(c.char) + '</strong> · ' + esc(c.words[0]) + '</span>' +
      '<span class="feedback-sentence">' + highlightChar(c.sentence || '', c.char) + '</span>';
  }

  function feedbackQuizHTML(q) {
    return '<span class="feedback-answer"><span class="feedback-tag">' + esc(q.quiz.tag) + '</span><strong>' + esc(q.quiz.a) + '</strong></span>' +
      '<span class="feedback-sentence">' + esc(q.quiz.e) + '</span>';
  }

  function correctSpeechText(q) {
    if (q.type === 'quiz') return (q.quiz.a || '') + '。' + (q.quiz.e || '');
    return charPhrase(q.target);
  }

  function nextButtonLabel() {
    var round = state.round;
    if (!round) return '下一题';
    return round.index >= round.questions.length - 1 ? '看看成绩' : '下一题';
  }

  function renderFeedback(mode, q, praise) {
    var panel = document.getElementById('feedback-panel');
    if (!panel) return;
    var isQuiz = q.type === 'quiz';
    var mascotId = mode === 'correct' ? 'momo-mascot-cheer' : 'momo-mascot';
    var title = '';
    var detail = '';
    var action = '';

    if (mode === 'correct') {
      title = praise || PRAISES[0];
      detail = isQuiz ? feedbackQuizHTML(q) : feedbackDetailHTML(q.target);
      action = '<button class="btn btn-primary btn-next" type="button" data-action="next-question">' + nextButtonLabel() + ' <span aria-hidden="true">→</span></button>';
    } else if (mode === 'retry') {
      title = '再想一想，你可以的！';
      detail = isQuiz
        ? '<span class="feedback-word feedback-hint">认真读一读题目，再选一次吧。</span>'
        : '<span class="feedback-word feedback-hint">看看拼音小提示，再选一次吧。</span>';
    } else {
      title = '没关系，我们记住它！';
      detail = isQuiz ? feedbackQuizHTML(q) : feedbackDetailHTML(q.target);
      action = '<button class="btn btn-primary btn-next" type="button" data-action="next-question">' + nextButtonLabel() + ' <span aria-hidden="true">→</span></button>';
    }

    panel.className = 'feedback-panel is-' + mode;
    panel.hidden = false;
    panel.innerHTML = '<div class="feedback-inner">' +
      '<div class="feedback-mascot" aria-hidden="true">' + momoSvg(mascotId) + '</div>' +
      '<div class="feedback-text">' +
        '<p class="feedback-title">' + esc(title) + '</p>' +
        '<p class="feedback-detail">' + detail + '</p>' +
      '</div>' +
      (action ? '<div class="feedback-actions">' + action + '</div>' : '') +
    '</div>';

    if (action) {
      var nextBtn = $('.btn-next', panel);
      if (nextBtn) {
        try { nextBtn.focus({ preventScroll: true }); } catch (err) { nextBtn.focus(); }
      }
      if (window.innerWidth <= 680 && panel.scrollIntoView) {
        panel.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      }
    }
  }

  function renderQuizHud() {
    var round = state.round;
    if (!round) return;
    var nameEl = document.getElementById('quiz-level-name');
    var counterEl = document.getElementById('quiz-counter');
    var starsEl = document.getElementById('round-stars');
    var trackEl = document.getElementById('quiz-track');
    if (nameEl) nameEl.textContent = round.level.name;
    if (counterEl) counterEl.textContent = '第 ' + (round.index + 1) + ' / ' + round.questions.length + ' 题';
    if (starsEl) starsEl.textContent = String(round.stars);
    if (trackEl) {
      trackEl.innerHTML = round.questions.map(function (q, i) {
        var cls = 'track-step';
        var inner = '';
        var done = i < round.index || (i === round.index && q.solved);
        if (done) {
          cls += q.firstTry ? ' is-star' : ' is-passed';
          inner = q.firstTry ? starSvg('star-svg--track') : '<span class="track-text">✓</span>';
        } else if (i === round.index) {
          cls += ' is-current';
          inner = '<span class="track-text">' + (i + 1) + '</span>';
        } else {
          cls += ' is-plain';
          inner = '<span class="track-text">' + (i + 1) + '</span>';
        }
        if (i === round.index) cls += ' is-current';
        var aria = '第 ' + (i + 1) + ' 题' + (done ? (q.firstTry ? '，答对啦' : '，已完成') : '');
        return '<li class="' + cls + '"' + (i === round.index ? ' aria-current="step"' : '') + ' aria-label="' + aria + '">' +
          '<span class="track-inner">' + inner + '</span></li>';
      }).join('');
    }
  }

  function renderQuestion() {
    var round = state.round;
    if (!round) return;
    var q = currentQuestion();
    if (!q) return;
    clearScheduledSpeech();
    var prompt = document.getElementById('quiz-prompt');
    var options = document.getElementById('quiz-options');
    var panel = document.getElementById('feedback-panel');
    if (prompt) prompt.innerHTML = renderPromptHTML(q);
    if (options) {
      options.className = 'options-grid' + (q.type === 'quiz' ? ' options-grid--quiz' : '');
      options.innerHTML = renderOptionsHTML(q);
    }
    if (panel) {
      panel.hidden = true;
      panel.innerHTML = '';
      panel.className = 'feedback-panel';
    }
    schedulePromptSpeech(q.type === 'picture' ? 700 : 400);
  }

  function handleCorrect(q) {
    var round = state.round;
    if (!round) return;
    q.solved = true;
    q.firstTry = q.wrong.length === 0;
    if (q.firstTry) round.stars += 1;
    applyOptionsState(q);
    var options = document.getElementById('quiz-options');
    if (options) options.classList.add('is-solved', 'show-pinyin');
    renderQuizHud();
    var praise = q.firstTry
      ? PRAISES[Math.floor(Math.random() * PRAISES.length)]
      : RETRY_PRAISES[Math.floor(Math.random() * RETRY_PRAISES.length)];
    sfx(q.firstTry ? 'correct' : 'pop');
    if (q.firstTry) {
      window.setTimeout(function () {
        if (state.screen === 'quiz' && state.round === round) sfx('star');
      }, 170);
    }
    renderFeedback('correct', q, praise);
    scheduleSpeech(function () {
      if (state.screen === 'quiz' && state.round === round && currentQuestion() === q) {
        speakText(correctSpeechText(q), { rate: q.type === 'quiz' ? 0.86 : 0.8 }, true);
      }
    }, 720);
  }

  function handleWrong(q, val) {
    var round = state.round;
    if (!round) return;
    q.wrong.push(val);
    sfx('wrong');

    if (q.wrong.length === 1) {
      var options = document.getElementById('quiz-options');
      if (options && q.type !== 'quiz') options.classList.add('show-pinyin');
      applyOptionsState(q);
      renderFeedback('retry', q);
      var firstEnabled = $('#quiz-options .option-tile:not([disabled])');
      if (firstEnabled) {
        try { firstEnabled.focus({ preventScroll: true }); } catch (err) { firstEnabled.focus(); }
      }
      if (q.type === 'listen') {
        scheduleSpeech(function () {
          if (state.screen === 'quiz' && state.round === round && currentQuestion() === q && !q.solved) {
            speakText(charPhrase(q.target), { rate: 0.76, pitch: 1.03 }, true);
          }
        }, 650);
      }
      return;
    }

    q.solved = true;
    q.firstTry = false;
    q.revealed = true;
    applyOptionsState(q);
    var grid = document.getElementById('quiz-options');
    if (grid) grid.classList.add('is-solved', 'show-pinyin');
    renderQuizHud();
    renderFeedback('reveal', q);
    scheduleSpeech(function () {
      if (state.screen === 'quiz' && state.round === round && currentQuestion() === q) {
        speakText(correctSpeechText(q), { rate: q.type === 'quiz' ? 0.86 : 0.8 }, true);
      }
    }, 520);
  }

  function onAnswer(val) {
    var round = state.round;
    if (!round) return;
    var q = currentQuestion();
    if (!q || q.solved) return;
    if (typeof val !== 'string') return;
    var exists = q.type === 'quiz'
      ? q.options.indexOf(val) !== -1
      : q.options.some(function (o) { return o.char === val; });
    if (!exists) return;
    if (q.wrong.indexOf(val) !== -1) return;
    if (val === q.answer) handleCorrect(q);
    else handleWrong(q, val);
  }

  function handleNext() {
    var round = state.round;
    if (!round) return;
    var q = currentQuestion();
    if (!q || !q.solved) return;
    sfx('click');
    clearScheduledSpeech();
    if (round.index >= round.questions.length - 1) {
      finishRound();
      return;
    }
    round.index += 1;
    renderQuizHud();
    renderQuestion();
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }


  /* ---------------- 结算 ---------------- */

  function resultCopy(result) {
    var s = result.stars;
    var t = result.total;
    var copy = { title: '闯关成功！', message: '', sub: '' };
    if (s >= t) {
      copy.message = '满分小达人，太厉害啦！';
      copy.sub = result.hasNext
        ? '你一口气拿下了 ' + t + ' 颗小星星，每一题都难不倒你！下一关已经为你解锁啦！'
        : '你一口气拿下了 ' + t + ' 颗小星星，全部关卡都满星通关啦！';
    } else if (result.levelFull) {
      copy.title = '闯关完成！';
      copy.message = '这一关已经满星通关啦！';
      copy.sub = result.hasNext
        ? '这次获得 ' + s + ' 颗小星星，最好成绩是满星 ' + t + ' 颗，可以继续去下一关，也可以再玩一次刷新成绩！'
        : '这次获得 ' + s + ' 颗小星星，最好成绩是满星 ' + t + ' 颗，全部关卡都满星通关啦！';
    } else {
      copy.title = '闯关完成！';
      copy.message = s >= t - 2
        ? '差一点点就满星啦！'
        : (s >= Math.ceil(t / 2) ? '坚持到底，就是了不起！' : '慢慢来，墨墨陪你一起学！');
      copy.sub = '这次获得 ' + s + ' 颗小星星，最好成绩是 ' + result.best + ' 颗。' + (result.hasNext
        ? '下一关已经为你解锁啦，也可以再玩一次刷新成绩！'
        : '全部关卡都完成啦，再玩一次可以刷新成绩哦！');
    }
    return copy;
  }

  function renderResult(result) {
    var wrap = $('.result-wrap');
    if (wrap && wrap.style) wrap.style.setProperty('--res-color', result.levelColor || '#F26B3A');
    var kicker = document.getElementById('result-kicker');
    var title = document.getElementById('result-title');
    var message = document.getElementById('result-message');
    var starsEl = document.getElementById('result-stars');
    var sub = document.getElementById('result-sub');
    var badges = document.getElementById('result-badges');
    var recap = document.getElementById('result-recap');
    var actions = document.getElementById('result-actions');
    var copy = resultCopy(result);

    if (kicker) kicker.textContent = result.levelKicker + ' · ' + result.levelName;
    if (title) title.textContent = copy.title;
    if (message) message.textContent = copy.message;
    if (sub) sub.textContent = copy.sub;

    if (starsEl) {
      var starsHtml = '';
      for (var i = 0; i < result.total; i++) {
        starsHtml += '<span class="result-star ' + (i < result.stars ? 'is-earned' : 'is-empty') + '" style="--d:' + (i * 95) + 'ms">' +
          starSvg('star-svg--result') + '</span>';
      }
      starsEl.innerHTML = starsHtml;
      starsEl.setAttribute('aria-label', '获得 ' + result.stars + ' 颗星星，共 ' + result.total + ' 颗');
    }

    if (badges) {
      var badgeHtml = '';
      if (result.stars >= result.total) badgeHtml += '<span class="perfect-stamp">⭐ 满星小达人</span>';
      if (result.levelPassed && !result.hasNext) badgeHtml += '<span class="perfect-stamp">🏆 全部通关</span>';
      if (result.isNewRecord && result.stars > 0) badgeHtml += '<span class="record-badge">🎉 新纪录</span>';
      badgeHtml += '<span class="best-note">最好成绩：' + result.best + ' / ' + result.total + ' 颗星</span>';
      badges.innerHTML = badgeHtml;
    }

    if (recap) {
      recap.innerHTML = '<span class="recap-label">本轮学到的字和知识</span>' +
        '<span class="recap-tip">点一点，再听一遍</span>' +
        '<div class="recap-chips">' +
        result.questions.map(function (item, idx) {
          if (item.kind === 'quiz') {
            return '<button class="recap-chip recap-chip--quiz' + (item.firstTry ? ' is-star' : '') + '" type="button" data-action="recap-speak" data-kind="quiz" data-index="' + idx + '" style="--i:' + idx + '" aria-label="再听一遍：' + esc(item.answer) + '，' + esc(item.tag) + '">' +
              '<span class="recap-char recap-char--text">' + esc(item.answer) + '</span>' +
              '<span class="recap-pinyin">' + esc(item.tag) + '</span>' +
            '</button>';
          }
          return '<button class="recap-chip' + (item.firstTry ? ' is-star' : '') + '" type="button" data-action="recap-speak" data-kind="char" data-char="' + esc(item.char) + '" style="--i:' + idx + '" aria-label="听一听 ' + esc(item.char) + '，' + esc(item.pinyin) + '">' +
            '<span class="recap-char">' + esc(item.char) + '</span>' +
            '<span class="recap-pinyin">' + esc(item.pinyin) + '</span>' +
          '</button>';
        }).join('') +
        '</div>';
    }

    if (actions) {
      var idx = -1;
      for (var k = 0; k < levels.length; k++) {
        if (levels[k].id === result.levelId) { idx = k; break; }
      }
      var next = idx >= 0 ? levels[idx + 1] : null;
      var nextUnlocked = !!(next && result.levelPassed);
      var actionHtml = '';
      if (next && nextUnlocked) {
        actionHtml += '<button class="btn btn-primary" type="button" data-action="next-level" data-level-id="' + next.id + '" aria-label="去下一关：' + esc(next.name) + '"><span>去下一关</span><span class="btn-arrow" aria-hidden="true">→</span></button>';
      } else if (next && !nextUnlocked) {
        actionHtml += '<button class="btn btn-cream btn-locked" type="button" disabled aria-disabled="true" title="完成这一关就能解锁下一关"><span>🔒 下一关 · 完成解锁</span></button>';
      }
      actionHtml += '<button class="btn ' + (nextUnlocked ? 'btn-cream' : 'btn-primary') + '" type="button" data-action="replay-level" data-level-id="' + result.levelId + '"><span aria-hidden="true">🔁</span> 再玩一次</button>';
      actionHtml += '<button class="btn btn-text" type="button" data-action="back-to-map">回到地图</button>';
      actions.innerHTML = actionHtml;
    }
  }

  function launchConfetti() {
    var layer = document.getElementById('confetti-layer');
    if (!layer) return;
    layer.innerHTML = '';
    if (state.confettiTimer) {
      window.clearTimeout(state.confettiTimer);
      state.confettiTimer = null;
    }
    if (prefersReducedMotion()) return;
    var html = '';
    for (var i = 0; i < 46; i++) {
      var color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      var x = 4 + Math.random() * 92;
      var delay = Math.random() * 1.4;
      var dur = 2.6 + Math.random() * 2.2;
      var rot = Math.round(Math.random() * 720 - 360);
      var w = 8 + Math.round(Math.random() * 8);
      var h = 10 + Math.round(Math.random() * 12);
      var round = Math.random() > 0.55 ? '50%' : '3px';
      html += '<span class="confetti-piece" style="--x:' + x.toFixed(1) + '%;--delay:' + delay.toFixed(2) + 's;--dur:' + dur.toFixed(2) + 's;--rot:' + rot + 'deg;--w:' + w + 'px;--h:' + h + 'px;--c:' + color + ';--round:' + round + '"></span>';
    }
    layer.innerHTML = html;
    state.confettiTimer = window.setTimeout(function () {
      layer.innerHTML = '';
      state.confettiTimer = null;
    }, 5400);
  }

  function playResultAudio(result) {
    if (!state.soundOn) return;
    scheduleSpeech(function () {
      if (state.screen !== 'result' || state.lastResult !== result) return;
      sfx('fanfare');
      scheduleSpeech(function () {
        if (state.screen !== 'result' || state.lastResult !== result) return;
        var text;
        if (result.stars >= result.total) {
          text = result.hasNext
            ? '闯关成功！满分小达人，太厉害啦！下一关已经解锁啦！'
            : '闯关成功！全部关卡都满星通关啦，你太棒了！';
        } else if (result.levelFull) {
          text = '闯关完成！这一关已经满星通关啦！';
        } else if (result.hasNext) {
          text = '闯关完成！你获得了 ' + result.stars + ' 颗小星星，下一关已经解锁啦，继续加油！';
        } else {
          text = '闯关完成！你获得了 ' + result.stars + ' 颗小星星，全部关卡都完成啦，你太棒了！';
        }
        speakText(text, { rate: 0.86 }, true);
      }, 980);
    }, 340);
  }

  function finishRound() {
    var round = state.round;
    if (!round) return;
    clearScheduledSpeech();
    if (Audio) {
      try { Audio.stop(); } catch (err) { /* noop */ }
    }
    var lv = round.level;
    var stars = round.stars;
    var total = round.questions.length;
    var prevBest = state.bestStars[lv.id] || 0;
    var isNewRecord = stars > prevBest;
    var best = Math.max(prevBest, stars);
    state.bestStars[lv.id] = clamp(best, 0, total);
    state.completed[lv.id] = true;
    saveProgress();
    if (state.user) {
      syncNow({ record: { levelId: lv.id, stars: stars, total: total } });
    }
    var lvIdx = levels.indexOf(lv);
    var hasNext = lvIdx >= 0 && lvIdx < levels.length - 1;

    var result = {
      levelId: lv.id,
      levelName: lv.name,
      levelKicker: lv.kicker,
      levelIcon: lv.icon,
      levelColor: lv.unitColor,
      levelTheme: lv.theme,
      levelIndex: lvIdx,
      stars: stars,
      total: total,
      best: state.bestStars[lv.id],
      levelFull: state.bestStars[lv.id] >= total,
      levelPassed: true,
      hasNext: hasNext,
      isNewRecord: isNewRecord,
      questions: round.questions.map(function (q) {
        if (q.type === 'quiz') {
          return {
            kind: 'quiz',
            type: 'quiz',
            tag: q.quiz.tag,
            ask: q.quiz.ask,
            answer: q.quiz.a,
            e: q.quiz.e,
            firstTry: !!q.firstTry
          };
        }
        return {
          kind: 'char',
          char: q.target.char,
          pinyin: q.target.pinyin,
          type: q.type,
          firstTry: !!q.firstTry
        };
      })
    };

    state.lastResult = result;
    state.round = null;
    setScreen('result');
    renderResult(result);
    launchConfetti();
    playResultAudio(result);
  }

  /* ---------------- 声音的显式触发 ---------------- */

  function explicitSpeak(text, opts) {
    if (!state.soundOn) {
      notifySoundOff();
      return false;
    }
    return speakText(text, opts || {}, false);
  }

  function speakRecap(el) {
    if (el.dataset.kind === 'quiz') {
      var res = state.lastResult;
      var item = res && res.questions ? res.questions[Number(el.dataset.index)] : null;
      if (!item || item.kind !== 'quiz') return;
      sfx('pop');
      el.classList.add('is-speaking');
      window.setTimeout(function () { el.classList.remove('is-speaking'); }, 520);
      explicitSpeak(item.answer + '。' + item.e, { rate: 0.86 });
      return;
    }
    var c = charByChar[el.dataset.char];
    if (!c) return;
    sfx('pop');
    el.classList.add('is-speaking');
    window.setTimeout(function () { el.classList.remove('is-speaking'); }, 520);
    explicitSpeak(charPhrase(c), { rate: 0.8 });
  }


  /* ---------------- 字卡小屋 ---------------- */

  function filteredCards() {
    if (state.cardsFilter === 'all') return allChars.slice();
    var u = unitById[state.cardsFilter];
    return u ? u.charCards.slice() : allChars.slice();
  }

  function filteredWriteCards() {
    if (state.writeFilter === 'all') return writeCards.slice();
    var u = unitById[state.writeFilter];
    return u ? u.writeCards.slice() : writeCards.slice();
  }

  function renderCardsScreen() {
    renderCardTabs();
    renderCardsPanel();
  }

  function renderCardTabs() {
    var root = document.getElementById('cards-tabs');
    if (!root) return;
    root.innerHTML = CARD_TABS.map(function (tab) {
      var active = state.cardsTab === tab.id;
      return '<button class="cards-tab' + (active ? ' is-active' : '') + '" type="button" role="tab" id="cards-tab-' + tab.id + '" aria-selected="' + (active ? 'true' : 'false') + '" aria-controls="cards-panel" data-action="switch-card-tab" data-tab="' + tab.id + '">' +
        '<span class="cards-tab-icon" aria-hidden="true">' + tab.icon + '</span><span class="cards-tab-label">' + esc(tab.label) + '</span>' +
      '</button>';
    }).join('');
  }

  function countTextForTab() {
    switch (state.cardsTab) {
      case 'chars': return '共 ' + allChars.length + ' 个识字卡';
      case 'write': return '共 ' + writeCards.length + ' 个写字卡';
      case 'pinyin': return '共 ' + pinyinLessons.length + ' 节拼音课';
      case 'text': return '共 ' + textLessons.length + ' 篇课文';
      default: return '拼音总表 · ' + ((DATA.strokes || []).length) + ' 种笔画 · ' + ((DATA.radicals || []).length) + ' 个偏旁 · 日积月累';
    }
  }

  function renderCardsPanel() {
    var panel = document.getElementById('cards-panel');
    var countEl = document.getElementById('cards-count');
    if (countEl) countEl.textContent = countTextForTab();
    if (!panel) return;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', 'cards-tab-' + state.cardsTab);
    if (state.cardsTab === 'chars') panel.innerHTML = charsPanelHTML();
    else if (state.cardsTab === 'write') panel.innerHTML = writePanelHTML();
    else if (state.cardsTab === 'pinyin') panel.innerHTML = pinyinPanelHTML();
    else if (state.cardsTab === 'text') panel.innerHTML = textPanelHTML();
    else panel.innerHTML = knowledgePanelHTML();
  }

  function filterChipsHTML(scope, active, totalCount) {
    var allActive = active === 'all';
    var html = '<button class="filter-chip' + (allActive ? ' is-active' : '') + '" type="button" data-action="filter-cards" data-scope="' + scope + '" data-unit="all" aria-pressed="' + allActive + '">' +
      '<span class="chip-icon" aria-hidden="true">📚</span>全部<span class="chip-count">' + totalCount + '</span></button>';
    units.forEach(function (u) {
      var n = scope === 'write' ? u.writeCards.length : u.charCards.length;
      if (!n) return;
      var on = active === u.id;
      html += '<button class="filter-chip' + (on ? ' is-active' : '') + '" type="button" data-action="filter-cards" data-scope="' + scope + '" data-unit="' + u.id + '" aria-pressed="' + on + '" style="--chip-color:' + u.color + '">' +
        '<span class="chip-icon" aria-hidden="true">' + u.icon + '</span>' + esc(u.chipName) + '<span class="chip-count">' + n + '</span></button>';
    });
    return '<div class="filter-chips" id="card-filters" role="group" aria-label="按单元筛选">' + html + '</div>';
  }

  function charTilesHTML(list) {
    return list.map(function (c, i) {
      var word = c.words[0] || c.char;
      return '<button class="card-tile" type="button" data-action="open-card" data-char="' + esc(c.char) + '" data-scope="chars" style="--tilt:' + CARD_TILTS[i % CARD_TILTS.length] + ';--lv-color:' + c.levelColor + '" aria-label="打开字卡：' + esc(c.char) + '，' + esc(c.pinyin) + '">' +
        '<span class="card-tile-tape" aria-hidden="true"></span>' +
        '<span class="card-tile-top"><span class="card-tile-emoji" aria-hidden="true">' + esc(c.emoji) + '</span><span class="card-tile-pinyin">' + esc(c.pinyin) + '</span></span>' +
        '<span class="card-tile-tian"><span class="tianzige"><span class="tianzige-char">' + esc(c.char) + '</span></span></span>' +
        '<span class="card-tile-word">' + highlightChar(word, c.char) + '</span>' +
        '<span class="card-tile-foot"><span class="card-tile-level">' + c.levelIcon + ' ' + esc(c.levelName) + '</span><span class="card-tile-go" aria-hidden="true">看一看 →</span></span>' +
      '</button>';
    }).join('');
  }

  function writeTilesHTML(list) {
    return list.map(function (c, i) {
      var word = c.words[0] || c.char;
      var wi = c.writeInfo;
      return '<button class="card-tile card-tile--write" type="button" data-action="open-card" data-char="' + esc(c.char) + '" data-scope="write" style="--tilt:' + CARD_TILTS[i % CARD_TILTS.length] + ';--lv-color:' + c.levelColor + '" aria-label="打开写字卡：' + esc(c.char) + '，' + esc(c.pinyin) + '">' +
        '<span class="card-tile-tape" aria-hidden="true"></span>' +
        '<span class="card-tile-top"><span class="card-tile-emoji" aria-hidden="true">✍️</span><span class="card-tile-pinyin">' + esc(c.pinyin) + '</span></span>' +
        '<span class="card-tile-tian"><span class="tianzige"><span class="tianzige-char">' + esc(c.char) + '</span></span></span>' +
        '<span class="card-tile-word">' + highlightChar(word, c.char) + '</span>' +
        '<span class="card-write-meta">' + (wi ? '部首「' + esc(wi.radical) + '」· ' + wi.strokes + ' 画' : '') + '</span>' +
        '<span class="card-tile-foot"><span class="card-tile-level">' + c.levelIcon + ' ' + esc(c.levelName) + '</span><span class="card-tile-go" aria-hidden="true">写一写 →</span></span>' +
      '</button>';
    }).join('');
  }

  function charsPanelHTML() {
    var list = filteredCards();
    var u = state.cardsFilter !== 'all' ? unitById[state.cardsFilter] : null;
    var emptyTip = list.length ? '' : '<p class="cards-empty">这个单元还没有识字卡哦～</p>';
    return '<div class="cards-panel-head">' +
        '<p class="cards-panel-tip">' + (u ? (u.icon + ' ' + esc(u.title) + ' · 共 ' + list.length + ' 个字') : '点一点字卡，听读音、看词语，还能在田字格里描一描。') + '</p>' +
      '</div>' +
      filterChipsHTML('chars', state.cardsFilter, allChars.length) +
      (list.length ? '<div class="cards-grid">' + charTilesHTML(list) + '</div>' : emptyTip);
  }

  function writePanelHTML() {
    var list = filteredWriteCards();
    var u = state.writeFilter !== 'all' ? unitById[state.writeFilter] : null;
    var emptyTip = list.length ? '' : '<p class="cards-empty">这个单元还没有写字卡哦～</p>';
    return '<div class="cards-panel-head">' +
        '<p class="cards-panel-tip">' + (u ? (u.icon + ' ' + esc(u.title) + ' · 共 ' + list.length + ' 个写字') : '写字表 100 字：看拼音、读词语，再到田字格里描一描。') + '</p>' +
      '</div>' +
      filterChipsHTML('write', state.writeFilter, writeCards.length) +
      (list.length ? '<div class="cards-grid cards-grid--write">' + writeTilesHTML(list) + '</div>' : emptyTip);
  }

  function pinyinPanelHTML() {
    return '<div class="cards-panel-head">' +
        '<p class="cards-panel-tip">14 节汉语拼音课：声母、韵母、整体认读音节和拼读要点，点开就能复习，还能直接去闯关。</p>' +
      '</div>' +
      '<div class="lesson-grid">' + pinyinLessons.map(function (ls, i) {
        var p = ls.node.pinyin;
        var letters = [].concat(p.yunmu || [], p.shengmu || [], p.zhengti || []);
        return '<button class="lesson-card lesson-card--pinyin" type="button" data-action="open-pinyin" data-node="' + ls.node.id + '" style="--lv-color:' + ls.node.unitColor + ';--tilt:' + CARD_TILTS[i % CARD_TILTS.length] + '">' +
          '<span class="lesson-card-top"><span class="lesson-no">第 ' + esc(ls.no) + ' 课</span><span class="lesson-kind">' + esc(ls.kind) + '</span></span>' +
          '<span class="lesson-title">' + esc(ls.title) + '</span>' +
          '<span class="lesson-letters">' + letters.slice(0, 8).map(function (l) {
            return '<span class="letter-chip">' + esc(l) + '</span>';
          }).join('') + '</span>' +
          '<span class="lesson-foot"><span class="lesson-unit">' + esc(ls.node.unitName) + '</span><span class="lesson-go" aria-hidden="true">看一看 →</span></span>' +
        '</button>';
      }).join('') + '</div>';
  }

  function textPanelHTML() {
    return '<div class="cards-panel-head">' +
        '<p class="cards-panel-tip">14 篇课文：点开读全文，可以听朗读，也可以直接去闯关。</p>' +
      '</div>' +
      '<div class="lesson-grid lesson-grid--text">' + textLessons.map(function (ls, i) {
        var t = ls.node.text;
        var firstLine = (t.lines && t.lines[0]) || '';
        return '<button class="lesson-card lesson-card--text" type="button" data-action="open-text" data-node="' + ls.node.id + '" style="--lv-color:' + ls.node.unitColor + ';--tilt:' + CARD_TILTS[i % CARD_TILTS.length] + '">' +
          '<span class="lesson-card-top"><span class="lesson-no">' + esc(ls.node.unitName) + ' · ' + esc(ls.node.unitLabel) + '</span>' + (t.author ? '<span class="lesson-author">' + esc(t.author) + '</span>' : '') + '</span>' +
          '<span class="lesson-title lesson-title--text">' + esc(ls.title) + '</span>' +
          '<span class="lesson-preview">' + esc(firstLine) + '</span>' +
          '<span class="lesson-foot"><span class="lesson-icon" aria-hidden="true">' + ls.node.icon + '</span><span class="lesson-go" aria-hidden="true">读一读 →</span></span>' +
        '</button>';
      }).join('') + '</div>';
  }

  function knowledgePanelHTML() {
    var pt = DATA.pinyinTables || {};
    var sm = pt.shengmu || [];
    var ym = pt.yunmu || [];
    var zt = pt.zhengti || [];
    var rules = pt.rules || [];
    var strokes = DATA.strokes || [];
    var radicals = DATA.radicals || [];
    var html = '';

    html += '<section class="kb-block kb-pinyin">' +
      '<h3 class="kb-title"><span aria-hidden="true">🔤</span> 拼音总表</h3>' +
      '<div class="kb-group"><h4 class="kb-subtitle">声母 <small>' + sm.length + ' 个</small></h4><div class="kb-chips">' +
        sm.map(function (x) { return '<span class="kb-chip kb-chip--sm">' + esc(x) + '</span>'; }).join('') +
      '</div></div>' +
      ym.map(function (g) {
        return '<div class="kb-group"><h4 class="kb-subtitle">' + esc(g.name) + ' <small>' + esc(g.count) + ' 个</small></h4><div class="kb-chips">' +
          (g.items || []).map(function (x) { return '<span class="kb-chip kb-chip--ym">' + esc(x) + '</span>'; }).join('') +
        '</div></div>';
      }).join('') +
      '<div class="kb-group"><h4 class="kb-subtitle">整体认读音节 <small>' + zt.length + ' 个</small></h4><div class="kb-chips">' +
        zt.map(function (x) { return '<span class="kb-chip kb-chip--zt">' + esc(x) + '</span>'; }).join('') +
      '</div></div>' +
      (rules.length ? '<div class="kb-rules">' + rules.map(function (r) {
        return '<div class="kb-rule"><b>' + esc(r.title) + '</b><span>' + esc(r.text) + '</span></div>';
      }).join('') + '</div>' : '') +
    '</section>';

    html += '<section class="kb-block kb-strokes">' +
      '<h3 class="kb-title"><span aria-hidden="true">🖌️</span> 笔画名称表 <small>' + strokes.length + ' 种</small></h3>' +
      '<div class="kb-table kb-table--strokes">' + strokes.map(function (s) {
        return '<div class="kb-cell kb-cell--stroke"><span class="kb-stroke-glyph" aria-hidden="true">' + esc(s[1]) + '</span><span class="kb-stroke-name">' + esc(s[0]) + '</span><span class="kb-stroke-ex">例：' + esc(s[2]) + '</span></div>';
      }).join('') + '</div>' +
    '</section>';

    html += '<section class="kb-block kb-radicals">' +
      '<h3 class="kb-title"><span aria-hidden="true">🧩</span> 常用偏旁名称表 <small>' + radicals.length + ' 个</small></h3>' +
      '<div class="kb-table kb-table--radicals">' + radicals.map(function (r) {
        return '<div class="kb-cell kb-cell--radical"><span class="kb-radical-glyph" aria-hidden="true">' + esc(r[0]) + '</span><span class="kb-radical-name">' + esc(r[1]) + '</span><span class="kb-radical-ex">例：' + esc(r[2]) + '</span></div>';
      }).join('') + '</div>' +
    '</section>';

    html += '<section class="kb-block kb-recites">' +
      '<h3 class="kb-title"><span aria-hidden="true">📜</span> 日积月累 <small>' + recites.length + ' 篇</small></h3>' +
      '<div class="kb-recites-grid">' + recites.map(function (r) {
        return '<article class="recite-card" style="--lv-color:' + r.unit.color + '">' +
          '<header class="recite-head"><span class="recite-unit">' + esc(r.node.unitName) + '</span><h4 class="recite-title">' + esc(r.title) + '</h4>' + (r.author ? '<span class="recite-author">' + esc(r.author) + '</span>' : '') + '</header>' +
          '<div class="recite-lines">' + r.lines.map(function (line) { return '<p>' + esc(line) + '</p>'; }).join('') + '</div>' +
        '</article>';
      }).join('') + '</div>' +
    '</section>';

    return html;
  }

  function switchCardTab(tabId) {
    var ok = CARD_TABS.some(function (t) { return t.id === tabId; });
    if (!ok || state.cardsTab === tabId) return;
    state.cardsTab = tabId;
    sfx('click');
    renderCardsScreen();
    var btn = document.getElementById('cards-tab-' + tabId);
    if (btn) {
      try { btn.focus({ preventScroll: true }); } catch (err) { btn.focus(); }
    }
  }

  function onFilterCards(scope, unitId) {
    var next = unitId === 'all' ? 'all' : (unitById[unitId] ? unitId : 'all');
    sfx('click');
    if (scope === 'write') state.writeFilter = next;
    else state.cardsFilter = next;
    renderCardsPanel();
    var chip = $('#cards-panel .filter-chip.is-active');
    if (chip) {
      try { chip.focus({ preventScroll: true }); } catch (err) { chip.focus(); }
    }
  }


  /* ---------------- 字卡弹窗与描红 ---------------- */

  function cardIndexInfo(c) {
    var scope = state.cardModal && state.cardModal.scope === 'write' ? 'write' : 'chars';
    var list = scope === 'write' ? filteredWriteCards() : filteredCards();
    var idx = -1;
    var i;
    for (i = 0; i < list.length; i++) {
      if (list[i].char === c.char) { idx = i; break; }
    }
    if (idx < 0) {
      list = scope === 'write' ? writeCards.slice() : allChars.slice();
      for (i = 0; i < list.length; i++) {
        if (list[i].char === c.char) { idx = i; break; }
      }
    }
    return { list: list, index: Math.max(0, idx), scope: scope };
  }

  function scheduleCardSpeech(delay) {
    clearScheduledSpeech();
    if (!state.soundOn || !state.cardModal) return;
    if (state.overlay && state.overlay.type === 'card' && state.cardModal.tracing) return;
    var c = charByChar[state.cardModal.char];
    if (!c || !Audio || !Audio.hasChineseVoice()) return;
    var chAtSchedule = c.char;
    state.autoSpeakTimer = window.setTimeout(function () {
      state.autoSpeakTimer = null;
      if (state.overlay && state.overlay.type === 'card' && state.cardModal && state.cardModal.char === chAtSchedule && !state.cardModal.tracing) {
        speakText(charPhrase(c), { rate: 0.8 }, true);
      }
    }, Math.max(0, delay == null ? 480 : delay));
  }

  function openCard(ch, trigger, scope) {
    var c = charByChar[ch];
    if (!c) return;
    state.lastFocused = trigger || document.activeElement;
    state.cardModal = { char: c.char, tracing: false, traced: false, scope: scope === 'write' ? 'write' : 'chars' };
    state.overlay = { type: 'card', char: c.char };
    sfx('pop');
    renderOverlay();
    scheduleCardSpeech(520);
  }

  function renderTracePanel(c) {
    var done = !!(state.cardModal && state.cardModal.traced);
    return '<div class="trace-panel' + (done ? ' is-done' : '') + '">' +
      '<div class="trace-head">' +
        '<button class="btn btn-cream btn-sm" type="button" data-action="close-trace" data-autofocus><span aria-hidden="true">←</span> 返回字卡</button>' +
        '<div class="trace-heading">' +
          '<span class="trace-pinyin">' + esc(c.pinyin) + '</span>' +
          '<span class="trace-char">' + esc(c.char) + '</span>' +
          '<span class="trace-word">' + highlightChar(c.words[0], c.char) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="trace-stage">' +
        '<div class="trace-board">' +
          '<div class="tianzige tianzige--trace"><span class="trace-ghost" aria-hidden="true">' + esc(c.char) + '</span></div>' +
          '<canvas id="trace-canvas" class="trace-canvas" aria-label="描红画板：照着灰色的字描一描"></canvas>' +
        '</div>' +
        '<div class="trace-side">' +
          '<p class="trace-tip">沿着灰色的字慢慢描，一笔一画写清楚～</p>' +
          '<div class="trace-actions">' +
            '<button class="btn btn-cream" type="button" data-action="clear-trace"><span aria-hidden="true">🧽</span> 重新描</button>' +
            '<button class="btn btn-primary" type="button" data-action="finish-trace"><span aria-hidden="true">✅</span> 我描好啦</button>' +
          '</div>' +
          '<p class="trace-praise" id="trace-praise" aria-live="polite"></p>' +
          '<div class="trace-stamp" aria-hidden="true"><span class="trace-stamp-text">真棒！</span><span class="trace-stamp-stars">⭐ ⭐ ⭐</span></div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function cardModalHTML() {
    if (!state.cardModal) return '';
    var c = charByChar[state.cardModal.char];
    if (!c) return '';
    var info = cardIndexInfo(c);
    var tracing = !!state.cardModal.tracing;
    var words = c.words.map(function (w) {
      return '<button class="word-chip" type="button" data-action="speak-card" data-word="' + esc(w) + '" aria-label="听词语：' + esc(w) + '">' + highlightChar(w, c.char) + '</button>';
    }).join('');
    var writeTag = c.writeInfo
      ? '<span class="card-write-tag">部首「' + esc(c.writeInfo.radical) + '」· ' + c.writeInfo.strokes + ' 画</span>'
      : '';
    var spread = '<div class="card-spread">' +
      '<div class="card-left" style="--lv-color:' + c.levelColor + '">' +
        '<span class="card-level-tag">' + c.levelIcon + ' ' + esc(c.levelName) + '</span>' +
        '<div class="card-char-stage">' +
          '<span class="card-pinyin">' + esc(c.pinyin) + '</span>' +
          '<div class="tianzige tianzige--card"><span class="tianzige-char">' + esc(c.char) + '</span></div>' +
          '<span class="card-emoji-sticker" aria-hidden="true">' + esc(c.emoji) + '</span>' +
        '</div>' +
        '<button class="btn btn-cream card-listen-btn" type="button" data-action="speak-card"><span aria-hidden="true">🔊</span> 听一听：' + esc(c.char) + '</button>' +
      '</div>' +
      '<div class="card-right">' +
        '<div class="card-title-row">' +
          '<h2 class="card-title" id="card-modal-title">认识「' + esc(c.char) + '」</h2>' +
          '<span class="card-index">第 ' + (info.index + 1) + ' / ' + info.list.length + ' 张</span>' +
        '</div>' +
        (writeTag ? '<div class="card-tags-row">' + writeTag + '</div>' : '') +
        '<section class="card-section">' +
          '<h3 class="card-label">词语朋友 <span class="card-label-hint">点一点可以听</span></h3>' +
          '<div class="card-words">' + words + '</div>' +
        '</section>' +
        '<section class="card-section">' +
          '<h3 class="card-label">读一读句子</h3>' +
          '<p class="card-sentence">' + highlightChar(c.sentence || '', c.char) + '</p>' +
        '</section>' +
        '<div class="card-actions">' +
          '<button class="btn btn-primary" type="button" data-action="start-trace" data-autofocus><span aria-hidden="true">✍️</span> 描一描这个字</button>' +
        '</div>' +
        '<div class="card-nav">' +
          '<button class="btn btn-cream btn-sm" type="button" data-action="prev-card"><span aria-hidden="true">←</span> 上一个</button>' +
          '<button class="btn btn-cream btn-sm" type="button" data-action="next-card">下一个 <span aria-hidden="true">→</span></button>' +
        '</div>' +
      '</div>' +
    '</div>';

    return '<div class="modal-backdrop" data-overlay-backdrop>' +
      '<div class="card-modal' + (tracing ? ' is-tracing' : '') + '" role="dialog" aria-modal="true" ' + (tracing ? 'aria-label="描一描「' + esc(c.char) + '」"' : 'aria-labelledby="card-modal-title"') + '>' +
        '<button class="modal-close" type="button" data-action="close-card-modal" aria-label="关闭字卡">✕</button>' +
        spread +
        (tracing ? renderTracePanel(c) : '') +
      '</div>' +
    '</div>';
  }

  function speakCard(trigger) {
    if (!state.cardModal) return;
    var c = charByChar[state.cardModal.char];
    if (!c) return;
    var word = trigger && trigger.dataset ? trigger.dataset.word : '';
    sfx('click');
    if (word) {
      trigger.classList.add('is-speaking');
      window.setTimeout(function () { trigger.classList.remove('is-speaking'); }, 420);
    }
    explicitSpeak(word || charPhrase(c), { rate: word ? 0.82 : 0.78 });
  }

  function stepCard(delta) {
    if (!state.cardModal || state.cardModal.tracing) return;
    var c = charByChar[state.cardModal.char];
    if (!c) return;
    var info = cardIndexInfo(c);
    if (!info.list.length) return;
    var nextIdx = (info.index + delta + info.list.length) % info.list.length;
    var next = info.list[nextIdx];
    state.cardModal = { char: next.char, tracing: false, traced: false, scope: info.scope };
    state.overlay = { type: 'card', char: next.char };
    sfx('pop');
    renderOverlay();
    scheduleCardSpeech(360);
  }

  /* ---------------- 田字格描红 ---------------- */

  var traceCtx = null;
  var traceDrawing = false;
  var traceLast = null;

  function resetTraceFeedback() {
    var panel = $('.trace-panel');
    if (panel) panel.classList.remove('is-done', 'is-hint');
    var praise = document.getElementById('trace-praise');
    if (praise) praise.textContent = '';
  }

  function setupTraceCanvas() {
    var canvas = document.getElementById('trace-canvas');
    if (!canvas) return;
    var w = canvas.clientWidth || 380;
    var h = canvas.clientHeight || 380;
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(7, w * 0.055);
    ctx.strokeStyle = '#1F3A4D';
    ctx.fillStyle = '#1F3A4D';
    traceCtx = ctx;
    traceDrawing = false;
    traceLast = null;
    state.traceDirty = false;

    function pointFromEvent(ev) {
      var rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return { x: 0, y: 0 };
      return {
        x: (ev.clientX - rect.left) * (w / rect.width),
        y: (ev.clientY - rect.top) * (h / rect.height)
      };
    }

    canvas.addEventListener('pointerdown', function (ev) {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      ev.preventDefault();
      try { canvas.setPointerCapture(ev.pointerId); } catch (err) { /* noop */ }
      var pt = pointFromEvent(ev);
      traceDrawing = true;
      traceLast = pt;
      state.traceDirty = true;
      if (state.cardModal) state.cardModal.traced = false;
      resetTraceFeedback();
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(2, ctx.lineWidth / 2 - 0.5), 0, Math.PI * 2);
      ctx.fill();
    });

    canvas.addEventListener('pointermove', function (ev) {
      if (!traceDrawing || !traceLast) return;
      ev.preventDefault();
      var pt = pointFromEvent(ev);
      ctx.beginPath();
      ctx.moveTo(traceLast.x, traceLast.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      traceLast = pt;
    });

    function stopDrawing() {
      traceDrawing = false;
      traceLast = null;
    }
    canvas.addEventListener('pointerup', stopDrawing);
    canvas.addEventListener('pointercancel', stopDrawing);
    canvas.addEventListener('lostpointercapture', stopDrawing);
  }

  function startTrace() {
    if (!state.cardModal) return;
    clearScheduledSpeech();
    if (Audio) {
      try { Audio.stop(); } catch (err) { /* noop */ }
    }
    state.cardModal.tracing = true;
    state.cardModal.traced = false;
    state.traceDirty = false;
    sfx('pop');
    renderOverlay();
  }

  function closeTrace() {
    if (!state.cardModal) return;
    clearScheduledSpeech();
    state.cardModal.tracing = false;
    state.cardModal.traced = false;
    state.traceDirty = false;
    traceCtx = null;
    traceDrawing = false;
    sfx('click');
    renderOverlay();
    scheduleCardSpeech(380);
  }

  function clearTrace() {
    var canvas = document.getElementById('trace-canvas');
    if (canvas && traceCtx) {
      traceCtx.save();
      traceCtx.setTransform(1, 0, 0, 1, 0, 0);
      traceCtx.clearRect(0, 0, canvas.width, canvas.height);
      traceCtx.restore();
    }
    state.traceDirty = false;
    if (state.cardModal) state.cardModal.traced = false;
    resetTraceFeedback();
    sfx('pop');
  }

  function finishTrace() {
    if (!state.cardModal) return;
    var panel = $('.trace-panel');
    var praise = document.getElementById('trace-praise');
    if (!state.traceDirty) {
      if (panel) {
        panel.classList.remove('is-done');
        panel.classList.add('is-hint');
      }
      if (praise) praise.textContent = '先在小黑板上描一描，再点“我描好啦”～';
      sfx('wrong');
      return;
    }
    state.cardModal.traced = true;
    if (panel) {
      panel.classList.add('is-done');
      panel.classList.remove('is-hint');
    }
    if (praise) praise.textContent = TRACE_PRAISES[Math.floor(Math.random() * TRACE_PRAISES.length)];
    sfx('correct');
    window.setTimeout(function () {
      if (state.cardModal && state.cardModal.tracing) sfx('star');
    }, 160);
    var ch = state.cardModal.char;
    var tc = charByChar[ch];
    scheduleSpeech(function () {
      if (state.overlay && state.overlay.type === 'card' && state.cardModal && state.cardModal.tracing) {
        speakText('写得真棒！' + (tc ? charPhrase(tc) : ('这是' + ch + '字。')), { rate: 0.84 }, true);
      }
    }, 620);
  }


  /* ---------------- 拼音课 / 课文弹窗 ---------------- */

  function lessonListFor(kind) {
    return kind === 'pinyin' ? pinyinLessons : textLessons;
  }

  function findLessonIndex(kind, nodeId) {
    var list = lessonListFor(kind);
    for (var i = 0; i < list.length; i++) {
      if (list[i].node.id === nodeId) return i;
    }
    return -1;
  }

  function pinyinGroupHTML(label, items, tone) {
    if (!items || !items.length) return '';
    return '<div class="pinyin-group pinyin-group--' + tone + '">' +
      '<span class="pinyin-group-label">' + label + '</span>' +
      '<div class="pinyin-letters">' + items.map(function (l) {
        return '<span class="pinyin-letter">' + esc(l) + '</span>';
      }).join('') + '</div>' +
    '</div>';
  }

  function pinyinModalHTML(node) {
    var p = node.pinyin;
    if (!p) return '';
    var idx = findLessonIndex('pinyin', node.id);
    var groups = pinyinGroupHTML('韵母', p.yunmu, 'yun') +
      pinyinGroupHTML('声母', p.shengmu, 'sheng') +
      pinyinGroupHTML('整体认读', p.zhengti, 'zheng');
    var points = (p.points || []).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
    var examples = (p.examples || []).map(function (ex) {
      return '<button class="pinyin-example" type="button" data-action="speak-lesson-text" data-text="' + esc(ex[1]) + '">' +
        '<span class="pe-pinyin">' + esc(ex[0]) + '</span><span class="pe-desc">' + esc(ex[1]) + '</span>' +
      '</button>';
    }).join('');
    var rhyme = '';
    if (p.rhyme && p.rhyme.lines && p.rhyme.lines.length) {
      rhyme = '<div class="pinyin-rhyme">' +
        '<div class="pinyin-rhyme-head"><h3>' + esc(p.rhyme.title || '读一读') + '</h3>' +
          '<button class="hint-listen" type="button" data-action="speak-lesson-text" data-text="' + esc(p.rhyme.lines.join('')) + '"><span aria-hidden="true">🔊</span> 读儿歌</button>' +
        '</div>' +
        p.rhyme.lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') +
      '</div>';
    }
    return '<div class="modal-backdrop" data-overlay-backdrop>' +
      '<div class="lesson-modal lesson-modal--pinyin" role="dialog" aria-modal="true" aria-labelledby="lesson-title" style="--lv-color:' + node.unitColor + '">' +
        '<button class="modal-close" type="button" data-action="close-lesson" aria-label="关闭拼音课">✕</button>' +
        '<header class="lesson-head">' +
          '<span class="lesson-kicker">' + esc(node.unitName) + ' · 汉语拼音 · 第 ' + (idx + 1) + ' / ' + pinyinLessons.length + ' 课</span>' +
          '<h2 class="lesson-modal-title" id="lesson-title">' + esc((p.no ? p.no + ' ' : '') + (p.title || node.name)) + '</h2>' +
          '<div class="lesson-head-row"><span class="lesson-kind">' + esc(p.kind || '汉语拼音') + '</span><span class="lesson-tagline">' + esc(node.tagline) + '</span></div>' +
        '</header>' +
        '<div class="lesson-body">' +
          '<div class="pinyin-groups">' + groups + '</div>' +
          (points ? '<section class="lesson-section"><h3 class="lesson-section-title">🔎 拼读要点</h3><ul class="pinyin-points">' + points + '</ul></section>' : '') +
          (examples ? '<section class="lesson-section"><h3 class="lesson-section-title">🗣️ 读一读 <small>点一点听发音</small></h3><div class="pinyin-examples">' + examples + '</div></section>' : '') +
          rhyme +
        '</div>' +
        '<footer class="lesson-actions">' +
          '<button class="btn btn-cream btn-sm" type="button" data-action="step-lesson" data-kind="pinyin" data-delta="-1"><span aria-hidden="true">←</span> 上一课</button>' +
          '<button class="btn btn-primary" type="button" data-action="start-lesson-level" data-level-id="' + node.id + '" data-autofocus><span aria-hidden="true">🚀</span> 去闯关</button>' +
          '<button class="btn btn-cream btn-sm" type="button" data-action="step-lesson" data-kind="pinyin" data-delta="1">下一课 <span aria-hidden="true">→</span></button>' +
        '</footer>' +
      '</div>' +
    '</div>';
  }

  function textModalHTML(node) {
    var t = node.text;
    if (!t) return '';
    var idx = findLessonIndex('text', node.id);
    var lines = (t.lines || []).map(function (line) { return '<p class="text-line">' + esc(line) + '</p>'; }).join('');
    var speakAll = (t.lines || []).join('');
    return '<div class="modal-backdrop" data-overlay-backdrop>' +
      '<div class="lesson-modal lesson-modal--text" role="dialog" aria-modal="true" aria-labelledby="lesson-title" style="--lv-color:' + node.unitColor + '">' +
        '<button class="modal-close" type="button" data-action="close-lesson" aria-label="关闭课文">✕</button>' +
        '<header class="lesson-head">' +
          '<span class="lesson-kicker">' + esc(node.unitName) + ' · ' + esc(node.unitLabel) + ' · 第 ' + (idx + 1) + ' / ' + textLessons.length + ' 篇</span>' +
          '<h2 class="lesson-modal-title" id="lesson-title">' + esc(t.title || node.name) + '</h2>' +
          (t.author ? '<div class="lesson-head-row"><span class="lesson-kind">' + esc(t.author) + '</span></div>' : '') +
        '</header>' +
        '<div class="lesson-body"><div class="text-lines">' + lines + '</div></div>' +
        '<footer class="lesson-actions lesson-actions--text">' +
          '<button class="btn btn-cream btn-sm" type="button" data-action="step-lesson" data-kind="text" data-delta="-1"><span aria-hidden="true">←</span> 上一篇</button>' +
          '<button class="btn btn-primary" type="button" data-action="speak-lesson-text" data-text="' + esc(speakAll) + '" data-autofocus><span aria-hidden="true">🔊</span> 朗读课文</button>' +
          '<button class="btn btn-cream" type="button" data-action="start-lesson-level" data-level-id="' + node.id + '"><span aria-hidden="true">🚀</span> 去闯关</button>' +
          '<button class="btn btn-cream btn-sm" type="button" data-action="step-lesson" data-kind="text" data-delta="1">下一篇 <span aria-hidden="true">→</span></button>' +
        '</footer>' +
      '</div>' +
    '</div>';
  }

  function openLesson(kind, nodeId, trigger) {
    var node = levelById[nodeId];
    if (!node) return;
    if (kind === 'pinyin' && !node.pinyin) return;
    if (kind === 'text' && !node.text) return;
    state.lastFocused = trigger || document.activeElement;
    state.overlay = { type: kind, nodeId: nodeId };
    sfx('pop');
    renderOverlay();
  }

  function stepLesson(kind, delta) {
    if (kind !== 'pinyin' && kind !== 'text') return;
    var list = lessonListFor(kind);
    if (!list.length) return;
    var curId = state.overlay && state.overlay.nodeId;
    var idx = curId ? findLessonIndex(kind, curId) : -1;
    if (idx < 0) idx = 0;
    var next = list[(idx + delta + list.length) % list.length];
    state.overlay = { type: kind, nodeId: next.node.id };
    sfx('pop');
    renderOverlay();
  }

  function speakLessonText(text) {
    if (!text) return;
    sfx('click');
    explicitSpeak(text, { rate: 0.82 });
  }

  /* ---------------- 弹窗：家长须知与退出确认 ---------------- */

  function parentsModalHTML() {
    var perLevel = roundTotal();
    var cards = [
      { icon: '🎧', title: '闯关怎么玩', text: '每一关 ' + perLevel + ' 道题，有听音选字、看拼音选字、看图识字、数一数、辨方位、词语填空和知识小测。答对一次得 1 颗星，答错会出现小提示，不会直接扣星；同一题最多可以再试一次。完成一关就能解锁下一关，不用拿到满星也可以继续往前。' },
      { icon: '📈', title: '过关解锁下一关', text: levels.length + ' 关共 ' + maxStars() + ' 颗星，覆盖统编版一年级上册 8 个单元：识字、汉语拼音、阅读和语文园地。每关只记录最好成绩，完成一关后下一关就会解锁，满星可以继续挑战刷新成绩。学习进度只保存在这台设备的浏览器里，不会上传到网络。' },
      { icon: '✍️', title: '字卡小屋与描红', text: '字卡小屋里可以听读音、看词语和例句，还能在田字格里描一描；还有 ' + pinyinLessons.length + ' 节拼音课、' + textLessons.length + ' 篇课文和知识宝典。描红只作趣味练习，不判断笔顺和美观。' },
      { icon: '⏰', title: '每次 5 分钟', text: '建议一次玩 1–2 关，保护小眼睛。遇到不会的字，多听几遍、多读几遍，比一次全对更重要。' }
    ];
    var grid = cards.map(function (item) {
      return '<div class="info-card"><span class="info-icon" aria-hidden="true">' + item.icon + '</span><h3>' + item.title + '</h3><p>' + item.text + '</p></div>';
    }).join('');

    return '<div class="modal-backdrop" data-overlay-backdrop>' +
      '<div class="info-modal" role="dialog" aria-modal="true" aria-labelledby="parents-title">' +
        '<button class="modal-close" type="button" data-action="close-parents" aria-label="关闭" data-autofocus>✕</button>' +
        '<div class="info-head">' +
          '<div class="info-mascot" aria-hidden="true">' + momoSvg('momo-mascot') + '</div>' +
          '<div class="info-head-copy">' +
            '<span class="kicker">给爸爸妈妈</span>' +
            '<h2 id="parents-title">陪孩子这样玩</h2>' +
          '</div>' +
        '</div>' +
        '<div class="info-grid">' + grid + '</div>' +
        '<div class="free-play-setting">' +
          '<span class="free-play-copy">' +
            '<strong>自由挑战所有关卡</strong>' +
            '<span>开启后不用按顺序解锁，地图上所有关卡都可以直接挑战。</span>' +
          '</span>' +
          '<button class="free-play-toggle' + (state.freePlay ? ' is-on' : '') + '" type="button" role="switch" aria-checked="' + (state.freePlay ? 'true' : 'false') + '" data-action="toggle-free-play">' + (state.freePlay ? '已开启' : '未开启') + '</button>' +
        '</div>' +
        '<div class="info-foot">' +
          '<p>中文朗读使用浏览器自带的语音，并优先挑选清晰自然的中文发音；朗读汉字时会带上词语一起读，帮助读准字音。如果设备没有中文语音，游戏会自动用拼音提示代替“听音选字”。知识小测也支持点“读一读题目”听题。清除浏览器数据后，本机星星记录会丢失；登录账号后，星星会同步保存在云端，换设备登录也能接着闯关。</p>' +
          '<button class="btn btn-sm info-reset' + (state.resetArmed ? ' is-confirming' : '') + '" type="button" data-action="reset-progress">' +
            (state.resetArmed ? '再点一次，确认清除' : '清除学习进度') +
          '</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function exitModalHTML() {
    return '<div class="modal-backdrop" data-overlay-backdrop>' +
      '<div class="exit-modal" role="dialog" aria-modal="true" aria-labelledby="exit-title">' +
        '<div class="exit-mascot" aria-hidden="true">' + momoSvg('momo-mascot') + '</div>' +
        '<h2 id="exit-title">要离开这一关吗？</h2>' +
        '<p>这一轮的星星还没有保存哦。把剩下的题做完，就能把星星装进口袋啦！</p>' +
        '<div class="exit-actions">' +
          '<button class="btn btn-primary" type="button" data-action="cancel-exit" data-autofocus>继续闯关</button>' +
          '<button class="btn btn-cream" type="button" data-action="confirm-exit">离开本关</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function focusOverlay() {
    var root = document.getElementById('overlay-root');
    if (!root || !state.overlay) return;
    var target = null;
    var autos = root.querySelectorAll('[data-autofocus]');
    for (var i = 0; i < autos.length; i += 1) {
      if (autos[i].getClientRects().length) {
        target = autos[i];
        break;
      }
    }
    if (!target) {
      var closeBtn = root.querySelector('.modal-close');
      if (closeBtn && closeBtn.getClientRects().length) target = closeBtn;
    }
    if (!target) target = root.querySelector('.card-modal, .lesson-modal, .info-modal, .account-modal, .exit-modal');
    if (target) {
      try { target.focus({ preventScroll: true }); } catch (err) { try { target.focus(); } catch (e2) { /* noop */ } }
    }
  }

  function renderOverlay() {
    var root = document.getElementById('overlay-root');
    if (!root) return;
    if (!state.overlay) {
      root.innerHTML = '';
      document.body.classList.remove('modal-open');
      return;
    }
    var html = '';
    if (state.overlay.type === 'card') html = cardModalHTML();
    else if (state.overlay.type === 'parents') html = parentsModalHTML();
    else if (state.overlay.type === 'account') html = accountModalHTML();
    else if (state.overlay.type === 'exit') html = exitModalHTML();
    else if (state.overlay.type === 'pinyin' || state.overlay.type === 'text') {
      var node = levelById[state.overlay.nodeId];
      if (node) html = state.overlay.type === 'pinyin' ? pinyinModalHTML(node) : textModalHTML(node);
    }
    if (!html) {
      state.overlay = null;
      root.innerHTML = '';
      document.body.classList.remove('modal-open');
      return;
    }
    root.innerHTML = html;
    document.body.classList.add('modal-open');
    if (state.overlay.type === 'card' && state.cardModal && state.cardModal.tracing) {
      setupTraceCanvas();
    }
    window.requestAnimationFrame(function () {
      if (state.overlay) focusOverlay();
    });
  }

  function closeOverlay(options) {
    var opts = options || {};
    clearScheduledSpeech();
    if (state.resetTimer) {
      window.clearTimeout(state.resetTimer);
      state.resetTimer = null;
    }
    state.resetArmed = false;
    if (state.overlay && state.overlay.type === 'account') {
      state.authError = '';
    }
    state.overlay = null;
    state.cardModal = null;
    state.traceDirty = false;
    state.lastFocused = state.lastFocused || null;
    traceCtx = null;
    traceDrawing = false;
    traceLast = null;
    var root = document.getElementById('overlay-root');
    if (root) root.innerHTML = '';
    document.body.classList.remove('modal-open');
    if (opts.restoreFocus !== false) {
      var target = state.lastFocused;
      if (target && document.body.contains(target)) {
        try { target.focus({ preventScroll: true }); } catch (err) { try { target.focus(); } catch (e2) { /* noop */ } }
      }
    }
    state.lastFocused = null;
  }

  function openParents() {
    state.lastFocused = document.activeElement;
    state.resetArmed = false;
    state.overlay = { type: 'parents' };
    sfx('click');
    renderOverlay();
  }

  function toggleFreePlay() {
    state.freePlay = !state.freePlay;
    saveProgress();
    sfx('pop');
    refreshProgressUI();
    renderOverlay();
    window.requestAnimationFrame(function () {
      var btn = $('#overlay-root [data-action="toggle-free-play"]');
      if (btn) {
        try { btn.focus({ preventScroll: true }); } catch (err) { try { btn.focus(); } catch (e2) { /* noop */ } }
      }
    });
    toast(
      state.freePlay ? '自由挑战已开启，所有关卡都可以随便玩啦！' : '自由挑战已关闭，完成前一关解锁下一关。',
      state.freePlay ? '🔓' : '🔒'
    );
  }

  function openExitModal() {
    if (!state.round || state.screen !== 'quiz') return;
    state.lastFocused = document.activeElement;
    state.overlay = { type: 'exit' };
    clearScheduledSpeech();
    if (Audio) {
      try { Audio.stop(); } catch (err) { /* noop */ }
    }
    sfx('click');
    renderOverlay();
  }

  function cancelExit() {
    closeOverlay({ restoreFocus: true });
    schedulePromptSpeech(340);
  }

  function confirmExit() {
    closeOverlay({ restoreFocus: false });
    state.round = null;
    setScreen('map');
    sfx('click');
  }

  function focusResetButton() {
    window.requestAnimationFrame(function () {
      var btn = $('#overlay-root [data-action="reset-progress"]');
      if (btn) {
        try { btn.focus({ preventScroll: true }); } catch (err) { try { btn.focus(); } catch (e2) { /* noop */ } }
      }
    });
  }

  function handleResetProgress() {
    if (!state.resetArmed) {
      state.resetArmed = true;
      sfx('click');
      renderOverlay();
      focusResetButton();
      if (state.resetTimer) window.clearTimeout(state.resetTimer);
      state.resetTimer = window.setTimeout(function () {
        state.resetTimer = null;
        if (!state.resetArmed) return;
        state.resetArmed = false;
        if (state.overlay && state.overlay.type === 'parents') {
          renderOverlay();
          focusResetButton();
        }
      }, 3800);
      return;
    }

    state.resetArmed = false;
    if (state.resetTimer) {
      window.clearTimeout(state.resetTimer);
      state.resetTimer = null;
    }
    levels.forEach(function (lv) { state.bestStars[lv.id] = 0; });
    state.completed = {};
    state.cardsFilter = 'all';
    state.writeFilter = 'all';
    state.lastResult = null;
    try { window.localStorage.removeItem(GUEST_BACKUP_KEY); } catch (err) { /* noop */ }
    saveProgress();
    if (state.user) {
      state.pendingRecord = null;
      syncNow({ mode: 'replace' });
    } else if (state.owner !== 'guest') {
      state.owner = 'guest';
      state.pendingReset = false;
      state.pendingRecord = null;
      state.syncState = 'guest';
      saveProgress();
      updateAccountUI();
    }
    updateStarUI();
    renderHomeProgress();
    renderOverlay();
    focusResetButton();
    if (state.screen === 'map') renderMap();
    if (state.screen === 'cards') renderCardsScreen();
    sfx('pop');
    toast('学习进度已清除，可以重新出发啦！', '🧹');
  }

  function onKeydown(e) {
    if (!state.overlay) return;
    if (e.key === 'Escape' || e.key === 'Esc') {
      e.preventDefault();
      if (state.overlay.type === 'exit') {
        sfx('click');
        cancelExit();
      } else if (state.overlay.type === 'card' && state.cardModal && state.cardModal.tracing) {
        closeTrace();
      } else {
        sfx('click');
        closeOverlay();
      }
      return;
    }

    if (state.overlay.type === 'card' && state.cardModal && !state.cardModal.tracing) {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepCard(-1);
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepCard(1);
        return;
      }
    }

    if (state.overlay.type === 'pinyin' || state.overlay.type === 'text') {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepLesson(state.overlay.type, -1);
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepLesson(state.overlay.type, 1);
        return;
      }
    }

    if (e.key === 'Tab') {
      var root = document.getElementById('overlay-root');
      if (!root) return;
      var focusables = $$('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', root).filter(function (el) {
        return el.getClientRects().length > 0;
      });
      if (!focusables.length) return;
      var first = focusables[0];
      var last = focusables[focusables.length - 1];
      var active = document.activeElement;
      if (e.shiftKey) {
        if (active === first || !root.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !root.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  /* ---------------- 账号与云同步 ---------------- */

  function accountTransportOk() {
    try {
      var proto = window.location.protocol;
      return proto === 'http:' || proto === 'https:';
    } catch (err) {
      return false;
    }
  }

  function apiRequest(method, apiPath, body) {
    return new Promise(function (resolve, reject) {
      if (!accountTransportOk() || typeof window.fetch !== 'function') {
        var offErr = new Error('OFFLINE');
        offErr.offline = true;
        reject(offErr);
        return;
      }
      var controller = null;
      var timer = null;
      if (typeof AbortController === 'function') {
        controller = new AbortController();
        timer = window.setTimeout(function () {
          try { controller.abort(); } catch (err) { /* noop */ }
        }, 9000);
      }
      var opts = {
        method: method,
        credentials: 'same-origin',
        headers: { 'Accept': 'application/json' }
      };
      if (body !== undefined && body !== null) {
        opts.headers['Content-Type'] = 'application/json';
        opts.body = JSON.stringify(body);
      }
      if (controller) opts.signal = controller.signal;

      window.fetch(apiPath, opts).then(function (res) {
        return res.text().then(function (text) {
          if (timer) { window.clearTimeout(timer); timer = null; }
          var data = null;
          try { data = text ? JSON.parse(text) : null; } catch (err) { data = null; }
          if (!res.ok) {
            var apiErr = new Error((data && data.error) || '请求没有成功');
            apiErr.status = res.status;
            apiErr.code = data && data.code ? data.code : '';
            reject(apiErr);
            return;
          }
          resolve(data || {});
        });
      }).catch(function (err) {
        if (timer) { window.clearTimeout(timer); timer = null; }
        if (err && err.status) {
          reject(err);
          return;
        }
        var netErr = new Error('NETWORK');
        netErr.network = true;
        reject(netErr);
      });
    });
  }

  function progressPayloadStars() {
    var out = {};
    levels.forEach(function (lv) {
      var n = state.bestStars[lv.id] || 0;
      if (n > 0) out[lv.id] = n;
    });
    return out;
  }

  /* 把云端星星合并进本机（replace=true 时以云端为准），返回本机是否有比云端更多的进度 */
  function mergeCloudIntoLocal(progress, replace) {
    var cloud = progress && progress.bestStars && typeof progress.bestStars === 'object' ? progress.bestStars : {};
    var localAhead = false;
    levels.forEach(function (lv) {
      var raw = Number(cloud[lv.id]);
      var cloudStars = Number.isFinite(raw) ? clamp(Math.floor(raw), 0, roundTotal()) : 0;
      var cur = state.bestStars[lv.id] || 0;
      if (replace) {
        state.bestStars[lv.id] = cloudStars;
        state.completed[lv.id] = cloudStars > 0;
      } else if (cloudStars > cur) {
        state.bestStars[lv.id] = cloudStars;
        state.completed[lv.id] = true;
      } else if (cur > cloudStars) {
        localAhead = true;
      }
    });
    if (progress && Array.isArray(progress.history)) state.history = progress.history;
    return localAhead;
  }

  function refreshProgressUI() {
    updateStarUI();
    renderHomeProgress();
    renderMap();
    if (state.screen === 'cards') renderCardsScreen();
  }

  function resetSyncRuntime() {
    state.syncEpoch += 1;
    state.syncBusy = false;
    state.syncQueued = false;
    state.syncPromise = null;
    if (state.syncRetryTimer) {
      window.clearTimeout(state.syncRetryTimer);
      state.syncRetryTimer = null;
    }
  }

  function scheduleSyncRetry() {
    if (state.syncRetryTimer || !state.user) return;
    state.syncRetryTimer = window.setTimeout(function () {
      state.syncRetryTimer = null;
      if (!state.user) return;
      if (state.syncState === 'error' || state.pendingReset || state.pendingRecord) syncNow();
    }, 8000);
  }

  function handleSessionExpired() {
    resetSyncRuntime();
    state.owner = 'guest';
    state.user = null;
    state.history = [];
    state.syncState = 'guest';
    state.syncError = '';
    state.lastSyncedAt = null;
    state.pendingRecord = null;
    state.pendingReset = false;
    try { window.localStorage.removeItem(GUEST_BACKUP_KEY); } catch (err) { /* noop */ }
    saveProgress();
    refreshProgressUI();
    updateAccountUI();
    if (state.overlay && state.overlay.type === 'account') {
      state.authMode = 'login';
      state.authError = '登录已过期，请重新登录后继续同步';
      state.authUsername = state.authUsername || '';
      renderOverlay();
    } else {
      toast('登录已过期，请重新登录以继续同步', '⏰');
    }
  }

  function syncNow(opts) {
    var options = opts || {};
    if (options.mode === 'replace') {
      state.pendingReset = true;
      state.pendingRecord = null;
    } else if (options.record) {
      state.pendingRecord = options.record;
    }
    if (!state.user) return Promise.resolve(null);
    if (state.syncBusy) {
      state.syncQueued = true;
      return state.syncPromise || Promise.resolve(null);
    }
    if (state.syncRetryTimer) {
      window.clearTimeout(state.syncRetryTimer);
      state.syncRetryTimer = null;
    }
    state.syncBusy = true;
    state.syncQueued = false;
    state.syncEpoch += 1;
    var epoch = state.syncEpoch;
    var mode = state.pendingReset ? 'replace' : 'merge';
    var record = mode === 'merge' ? state.pendingRecord : null;
    var payload = { mode: mode, bestStars: progressPayloadStars() };
    if (record) payload.record = record;
    state.syncState = 'syncing';
    state.syncError = '';
    updateAccountUI();

    var request = apiRequest('PUT', '/api/progress', payload).then(function (data) {
      if (epoch !== state.syncEpoch) return null;
      if (mode === 'replace') {
        state.pendingReset = false;
        state.pendingRecord = null;
      } else if (record && state.pendingRecord === record) {
        state.pendingRecord = null;
      }
      if (data && data.progress) mergeCloudIntoLocal(data.progress, mode === 'replace');
      saveProgress();
      refreshProgressUI();
      state.lastSyncedAt = new Date().toISOString();
      state.syncState = 'synced';
      state.syncError = '';
      updateAccountUI();
      return data;
    }, function (err) {
      if (epoch !== state.syncEpoch) return null;
      if (err && err.status === 401) {
        handleSessionExpired();
        return null;
      }
      state.syncState = 'error';
      state.syncError = '网络开小差了，进度已先保存在本机，稍后会自动重试';
      updateAccountUI();
      scheduleSyncRetry();
      return null;
    });

    var outer = request.then(function (data) {
      if (epoch !== state.syncEpoch) return data;
      state.syncBusy = false;
      state.syncPromise = null;
      if (state.syncQueued && state.user) {
        state.syncQueued = false;
        return syncNow();
      }
      if (state.syncState === 'error' && state.user) scheduleSyncRetry();
      return data;
    }, function () {
      if (epoch === state.syncEpoch) {
        state.syncBusy = false;
        state.syncPromise = null;
      }
      return null;
    });
    state.syncPromise = outer;
    return outer;
  }

  function accountStatusText() {
    if (!state.user) {
      if (state.syncError) return state.syncError;
      return accountTransportOk() ? '未登录，进度只保存在本机' : '未登录，当前为离线打开';
    }
    if (state.syncState === 'syncing') return '正在同步';
    if (state.syncState === 'error') return '同步失败，稍后自动重试';
    return '已同步到云端';
  }

  function formatSyncTime(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function updateAccountUI() {
    $$('.js-account-btn').forEach(function (btn) {
      if (state.user) {
        btn.textContent = '☁️ ' + state.user.username;
        btn.classList.add('is-logged-in');
        btn.classList.toggle('is-sync-error', state.syncState === 'error');
        btn.setAttribute('aria-label', '账号：' + state.user.username + '，' + accountStatusText() + '，点击查看账号');
        btn.title = '账号：' + state.user.username + ' · ' + accountStatusText();
      } else {
        btn.textContent = '👤 登录';
        btn.classList.remove('is-logged-in', 'is-sync-error');
        btn.setAttribute('aria-label', '登录，跨设备同步闯关记录');
        btn.removeAttribute('title');
      }
    });
    var live = document.getElementById('account-sync-live');
    if (live && state.user) {
      var active = document.activeElement;
      var activeAction = active && live.contains(active) && active.dataset ? active.dataset.action : null;
      live.innerHTML = accountSyncBlockHTML();
      if (activeAction) {
        var nextBtn = live.querySelector('[data-action="' + activeAction + '"]');
        if (nextBtn && !nextBtn.disabled) {
          try { nextBtn.focus({ preventScroll: true }); } catch (err) { try { nextBtn.focus(); } catch (e2) { /* noop */ } }
        }
      }
    }
  }

  function accountSyncBlockHTML() {
    if (!state.user) return '';
    var syncing = state.syncState === 'syncing';
    var isError = state.syncState === 'error';
    var statusCls = syncing ? ' is-syncing' : (isError ? ' is-error' : ' is-synced');
    var statusIcon = syncing ? '⏳' : (isError ? '⚠️' : '☁️');
    var statusMain;
    if (syncing) statusMain = '正在把闯关记录同步到云端…';
    else if (isError) statusMain = state.syncError || '网络开小差了，稍后会自动重试';
    else statusMain = '闯关记录已同步到云端，换设备登录也能接着闯关';
    var timeText = state.lastSyncedAt ? ('最近同步：' + formatSyncTime(state.lastSyncedAt)) : '刚刚完成同步';
    var lv = latestProgressLevel();
    var nextText = lv
      ? ('第 ' + lv.seq + ' 关 · ' + lv.name + '（最好成绩 ' + (state.bestStars[lv.id] || 0) + ' / ' + roundTotal() + ' 颗星）')
      : '全部关卡都满星通关啦！';
    var initial = String(state.user.username || '墨').slice(0, 1);
    return '<div class="account-user-card">' +
        '<div class="account-avatar" aria-hidden="true">' + esc(initial) + '</div>' +
        '<div class="account-user-copy">' +
          '<strong class="account-username">' + esc(state.user.username) + '</strong>' +
          '<span class="account-user-tag">已登录 · 闯关记录保存在云端</span>' +
        '</div>' +
      '</div>' +
      '<div class="account-sync-status' + statusCls + '" role="status" aria-live="polite">' +
        '<span class="account-sync-icon" aria-hidden="true">' + statusIcon + '</span>' +
        '<div class="account-sync-copy">' +
          '<strong>' + esc(statusMain) + '</strong>' +
          '<span>' + esc(timeText) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="account-summary">' +
        '<div class="account-summary-row"><span>已收集星星</span><b>' + totalStars() + ' / ' + maxStars() + '</b></div>' +
        '<div class="account-summary-row"><span>当前进度</span><b>' + esc(nextText) + '</b></div>' +
      '</div>' +
      '<div class="account-actions">' +
        '<button class="btn btn-primary btn-sm" type="button" data-action="account-sync"' + (syncing ? ' disabled' : '') + '>' + (syncing ? '同步中…' : '立即同步') + '</button>' +
        '<button class="btn btn-cream btn-sm" type="button" data-action="account-logout">退出登录</button>' +
      '</div>' +
      '<p class="account-foot-note">退出后，这台设备会恢复为未登录状态；闯关记录仍保存在云端，下次登录同一个账号就能取回。</p>';
  }

  function accountGuestHTML(isRegister, offlineNote) {
    var stars = totalStars();
    var mergeNote = stars > 0
      ? '<p class="account-merge-note">🌱 这台设备已经有 <b>' + stars + '</b> 颗小星星，' + (isRegister ? '注册' : '登录') + '后会自动合并到账号里，一颗都不会少。</p>'
      : '';
    var submitText = state.authBusy
      ? (isRegister ? '正在注册…' : '正在登录…')
      : (isRegister ? '注册并开启云同步' : '登录并同步进度');
    return '<p class="account-lead">登录后，闯关记录会保存到云端。换一台设备、换一个浏览器，只要登录同一个账号，就能从最新关卡继续闯关。</p>' +
      offlineNote +
      mergeNote +
      '<div class="account-tabs" role="tablist" aria-label="登录或注册">' +
        '<button class="account-tab' + (!isRegister ? ' is-active' : '') + '" type="button" role="tab" aria-selected="' + (!isRegister) + '" data-action="account-mode" data-mode="login">登录</button>' +
        '<button class="account-tab' + (isRegister ? ' is-active' : '') + '" type="button" role="tab" aria-selected="' + isRegister + '" data-action="account-mode" data-mode="register">注册新账号</button>' +
      '</div>' +
      '<form class="account-form" id="account-form" novalidate>' +
        '<label class="account-field">' +
          '<span>用户名</span>' +
          '<input id="account-username" name="username" type="text" maxlength="16" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="2–16 位中文、字母、数字或下划线" value="' + esc(state.authUsername || '') + '"' + (state.authBusy ? ' disabled' : '') + ' data-autofocus>' +
        '</label>' +
        '<label class="account-field">' +
          '<span>密码</span>' +
          '<input id="account-password" name="password" type="password" maxlength="64" autocomplete="' + (isRegister ? 'new-password' : 'current-password') + '" placeholder="' + (isRegister ? '至少 6 位，记住它哦' : '输入密码') + '"' + (state.authBusy ? ' disabled' : '') + '>' +
        '</label>' +
        (state.authError ? '<p class="account-error" id="account-auth-error" role="alert">⚠️ ' + esc(state.authError) + '</p>' : '') +
        '<button class="btn btn-primary account-submit" type="submit"' + (state.authBusy ? ' disabled' : '') + '>' + submitText + '</button>' +
      '</form>' +
      '<p class="account-foot-note">' + (isRegister ? '已经有账号了？点上面的“登录”。' : '第一次来？点上面的“注册新账号”，几秒钟就好。') + '不登录也可以继续在本机玩，进度只保存在这台设备上。</p>';
  }

  function accountModalHTML() {
    var loggedIn = !!state.user;
    var isRegister = state.authMode === 'register';
    var offlineNote = '';
    if (!accountTransportOk()) {
      offlineNote = '<div class="account-offline-note">📴 现在不是通过网络地址打开的，登录同步暂时用不了；不登录也可以照常在这台设备上闯关。</div>';
    } else if (!state.accountAvailable) {
      offlineNote = '<div class="account-offline-note">📴 暂时连不上账号服务，登录同步可能不可用；本机闯关不受影响。</div>';
    }
    var title = loggedIn
      ? (state.user.username + '，欢迎回来！')
      : (isRegister ? '注册一个账号' : '登录账号，接着闯关');
    return '<div class="modal-backdrop" data-overlay-backdrop>' +
      '<div class="account-modal" role="dialog" aria-modal="true" aria-labelledby="account-title" tabindex="-1">' +
        '<button class="modal-close" type="button" data-action="close-account" aria-label="关闭账号窗口">×</button>' +
        '<div class="account-head">' +
          '<div class="account-head-icon" aria-hidden="true">☁️</div>' +
          '<div class="account-head-copy">' +
            '<span class="kicker">账号与云同步</span>' +
            '<h2 id="account-title">' + esc(title) + '</h2>' +
          '</div>' +
        '</div>' +
        (loggedIn
          ? '<div id="account-sync-live">' + accountSyncBlockHTML() + '</div>'
          : accountGuestHTML(isRegister, offlineNote)) +
      '</div>' +
    '</div>';
  }

  function openAccount(trigger) {
    if (state.overlay && state.overlay.type === 'account') return;
    state.lastFocused = (document.activeElement && document.activeElement !== document.body) ? document.activeElement : (trigger || null);
    state.overlay = { type: 'account' };
    state.authError = '';
    if (!state.user) {
      state.authMode = 'login';
      state.authUsername = '';
    }
    sfx('click');
    renderOverlay();
  }

  function focusAccountField(name) {
    var el = document.getElementById(name === 'password' ? 'account-password' : 'account-username');
    if (!el) return;
    try { el.focus({ preventScroll: true }); } catch (err) { try { el.focus(); } catch (e2) { /* noop */ } }
  }

  function authErrorText(err, isRegister) {
    if (err && err.offline) return '当前页面不是通过网络打开的，登录同步需要访问部署好的网址';
    if (err && err.network) return '连不上服务器，检查一下网络，或者稍后再试';
    if (err && err.status && err.message) return err.message;
    return isRegister ? '注册没有成功，请稍后再试' : '登录没有成功，请稍后再试';
  }

  function submitAccountAuth() {
    if (state.authBusy) return;
    var form = document.getElementById('account-form');
    var usernameEl = form ? form.querySelector('#account-username') : document.getElementById('account-username');
    var passwordEl = form ? form.querySelector('#account-password') : document.getElementById('account-password');
    var username = String(usernameEl ? usernameEl.value : (state.authUsername || '')).trim();
    var password = String(passwordEl ? passwordEl.value : '');
    state.authUsername = username;
    var isRegister = state.authMode === 'register';

    if (!accountTransportOk()) {
      state.authError = '现在不是通过网络地址打开的，登录同步需要访问部署好的网址';
      if (state.overlay && state.overlay.type === 'account') renderOverlay();
      return;
    }
    if (username.length < 2) {
      state.authError = '用户名至少需要 2 个字符，可以用中文、字母、数字或下划线';
      if (state.overlay && state.overlay.type === 'account') renderOverlay();
      window.requestAnimationFrame(function () { focusAccountField('username'); });
      return;
    }
    if (password.length < 6) {
      state.authError = isRegister ? '密码至少需要 6 位，记住它哦' : '请输入密码（至少 6 位）';
      if (state.overlay && state.overlay.type === 'account') renderOverlay();
      window.requestAnimationFrame(function () { focusAccountField('password'); });
      return;
    }

    state.authBusy = true;
    state.authError = '';
    renderOverlay();
    var guestStars = (state.owner === 'guest' && !state.user) ? progressPayloadStars() : {};
    var wasGuest = state.owner === 'guest' && !state.user;
    apiRequest('POST', isRegister ? '/api/register' : '/api/login', {
      username: username,
      password: password,
      guestStars: guestStars
    }).then(function (data) {
      state.authBusy = false;
      if (!data || !data.user) {
        state.authError = '服务器返回的数据不完整，请稍后再试';
        if (state.overlay && state.overlay.type === 'account') renderOverlay();
        return;
      }
      if (wasGuest) {
        try { window.localStorage.setItem(GUEST_BACKUP_KEY, JSON.stringify(progressPayloadStars())); } catch (err) { /* noop */ }
      }
      resetSyncRuntime();
      state.accountAvailable = true;
      state.user = data.user;
      state.owner = data.user.id;
      state.history = [];
      state.syncState = 'synced';
      state.syncError = '';
      state.lastSyncedAt = new Date().toISOString();
      state.pendingRecord = null;
      state.pendingReset = false;
      state.authError = '';
      state.authUsername = '';
      var localAhead = mergeCloudIntoLocal(data.progress, false);
      saveProgress();
      refreshProgressUI();
      if (state.overlay && state.overlay.type === 'account') closeOverlay({ restoreFocus: true });
      updateAccountUI();
      sfx('pop');
      toast(isRegister
        ? ('账号创建好啦，' + state.user.username + '，云端同步已开启！')
        : ('欢迎回来，' + state.user.username + '！闯关记录已同步'), '☁️');
      if (localAhead) syncNow();
    }, function (err) {
      state.authBusy = false;
      var msg = authErrorText(err, isRegister);
      state.authError = msg;
      if (state.overlay && state.overlay.type === 'account') {
        renderOverlay();
        window.requestAnimationFrame(function () { focusAccountField('password'); });
      } else {
        toast(msg, '⚠️');
      }
    });
  }

  function restoreGuestBackup() {
    var saved = null;
    try {
      var raw = window.localStorage.getItem(GUEST_BACKUP_KEY);
      if (raw) saved = JSON.parse(raw);
      window.localStorage.removeItem(GUEST_BACKUP_KEY);
    } catch (err) {
      saved = null;
    }
    state.completed = {};
    levels.forEach(function (lv) {
      var n = saved && typeof saved === 'object' ? Number(saved[lv.id]) : 0;
      state.bestStars[lv.id] = Number.isFinite(n) ? clamp(Math.floor(n), 0, roundTotal()) : 0;
      if (state.bestStars[lv.id] > 0) state.completed[lv.id] = true;
    });
  }

  function handleLogout() {
    var prev = state.user;
    resetSyncRuntime();
    state.user = null;
    state.owner = 'guest';
    state.history = [];
    state.syncState = 'guest';
    state.syncError = '';
    state.lastSyncedAt = null;
    state.pendingRecord = null;
    state.pendingReset = false;
    state.authBusy = false;
    state.authMode = 'login';
    state.authError = '';
    state.authUsername = '';
    restoreGuestBackup();
    saveProgress();
    refreshProgressUI();
    if (state.overlay && state.overlay.type === 'account') closeOverlay({ restoreFocus: true });
    updateAccountUI();
    sfx('click');
    toast(prev ? ('已退出 ' + prev.username + '，闯关记录仍保存在云端') : '已退出登录', '👋');
    if (accountTransportOk()) {
      apiRequest('POST', '/api/logout').catch(function () { /* 本机已退出，忽略网络错误 */ });
    }
  }

  function initAccount() {
    if (!accountTransportOk()) {
      state.accountAvailable = false;
      state.syncState = 'offline';
      updateAccountUI();
      return;
    }
    apiRequest('GET', '/api/health').then(function () {
      state.accountAvailable = true;
      if (!state.user && (!state.owner || state.owner === 'guest')) {
        state.syncState = 'guest';
        updateAccountUI();
      }
      if (state.owner && state.owner !== 'guest' && !state.user) {
        return apiRequest('GET', '/api/me').then(function (data) {
          if (!data || !data.user) return;
          state.user = data.user;
          state.owner = data.user.id;
          state.history = [];
          state.syncState = 'synced';
          state.syncError = '';
          state.lastSyncedAt = new Date().toISOString();
          var localAhead = mergeCloudIntoLocal(data.progress, false);
          saveProgress();
          refreshProgressUI();
          updateAccountUI();
          if (localAhead) syncNow();
        }, function (err) {
          if (err && err.status === 401) {
            state.owner = 'guest';
            state.user = null;
            state.history = [];
            state.syncState = 'guest';
            state.syncError = '登录已过期，请重新登录';
            try { window.localStorage.removeItem(GUEST_BACKUP_KEY); } catch (e) { /* noop */ }
            saveProgress();
            refreshProgressUI();
            updateAccountUI();
            return;
          }
          state.syncState = 'error';
          state.syncError = '暂时连不上云端，正在使用本机记录';
          updateAccountUI();
        });
      }
      updateAccountUI();
    }, function () {
      state.accountAvailable = false;
      if (state.user) {
        state.syncState = 'error';
        state.syncError = '暂时连不上云端，正在使用本机记录';
      } else {
        state.syncState = 'offline';
      }
      updateAccountUI();
    });
  }

  function onAccountSubmit(e) {
    if (!e.target || e.target.id !== 'account-form') return;
    e.preventDefault();
    submitAccountAuth();
  }

  function onAccountInput(e) {
    if (e.target && e.target.id === 'account-username') {
      state.authUsername = e.target.value;
    }
  }


  /* ---------------- 事件委托 ---------------- */

  function onClick(e) {
    var backdrop = e.target && e.target.closest ? e.target.closest('[data-overlay-backdrop]') : null;
    if (backdrop && e.target === backdrop) {
      sfx('click');
      if (state.overlay && state.overlay.type === 'exit') cancelExit();
      else closeOverlay();
      return;
    }

    var el = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
    if (!el) return;
    var action = el.dataset.action;

    switch (action) {
      case 'start-adventure':
        sfx('click');
        setScreen('map');
        break;
      case 'open-cards':
        sfx('click');
        setScreen('cards');
        break;
      case 'go-home':
        sfx('click');
        setScreen('home');
        break;
      case 'start-level':
        sfx('click');
        startLevel(el.dataset.levelId);
        break;
      case 'exit-quiz':
        openExitModal();
        break;
      case 'cancel-exit':
        sfx('click');
        cancelExit();
        break;
      case 'confirm-exit':
        confirmExit();
        break;
      case 'answer':
        onAnswer(el.dataset.opt);
        break;
      case 'play-prompt':
        playPrompt();
        break;
      case 'reveal-pinyin':
        revealListenPinyin();
        break;
      case 'speak-target':
        speakTarget();
        break;
      case 'next-question':
        handleNext();
        break;
      case 'replay-level': {
        var replayId = el.dataset.levelId || (state.lastResult && state.lastResult.levelId);
        sfx('click');
        startLevel(replayId);
        break;
      }
      case 'next-level':
        sfx('click');
        startLevel(el.dataset.levelId);
        break;
      case 'back-to-map':
        sfx('click');
        setScreen('map');
        break;
      case 'toggle-sound':
        toggleSound();
        break;
      case 'toggle-free-play':
        toggleFreePlay();
        break;
      case 'open-parents':
        openParents();
        break;
      case 'open-account':
        openAccount(el);
        break;
      case 'close-account':
        sfx('click');
        closeOverlay();
        break;
      case 'account-mode':
        state.authMode = el.dataset.mode === 'register' ? 'register' : 'login';
        state.authError = '';
        sfx('click');
        renderOverlay();
        break;
      case 'account-sync':
        sfx('click');
        syncNow();
        break;
      case 'account-logout':
        handleLogout();
        break;
      case 'close-parents':
        sfx('click');
        closeOverlay();
        break;
      case 'reset-progress':
        handleResetProgress(el);
        break;
      case 'switch-card-tab':
        switchCardTab(el.dataset.tab);
        break;
      case 'filter-cards':
        onFilterCards(el.dataset.scope, el.dataset.unit);
        break;
      case 'open-card':
        openCard(el.dataset.char, el, el.dataset.scope);
        break;
      case 'close-card-modal':
        sfx('click');
        closeOverlay();
        break;
      case 'speak-card':
        speakCard(el);
        break;
      case 'start-trace':
        startTrace();
        break;
      case 'close-trace':
        closeTrace();
        break;
      case 'clear-trace':
        clearTrace();
        break;
      case 'finish-trace':
        finishTrace();
        break;
      case 'prev-card':
        stepCard(-1);
        break;
      case 'next-card':
        stepCard(1);
        break;
      case 'open-pinyin':
        openLesson('pinyin', el.dataset.node, el);
        break;
      case 'open-text':
        openLesson('text', el.dataset.node, el);
        break;
      case 'close-lesson':
        sfx('click');
        closeOverlay();
        break;
      case 'step-lesson':
        stepLesson(el.dataset.kind || (state.overlay && state.overlay.type), Number(el.dataset.delta) || 1);
        break;
      case 'speak-lesson-text':
        speakLessonText(el.dataset.text);
        break;
      case 'start-lesson-level':
        closeOverlay({ restoreFocus: false });
        startLevel(el.dataset.levelId);
        break;
      case 'recap-speak':
        speakRecap(el);
        break;
      default:
        break;
    }
  }

  /* ---------------- 调试钩子 ---------------- */

  function buildDebugState() {
    var round = state.round;
    var questions = [];
    if (round) {
      questions = round.questions.map(function (q) {
        if (q.type === 'quiz') {
          return {
            type: 'quiz',
            target: null,
            tag: q.quiz.tag,
            ask: q.quiz.ask,
            answer: q.answer,
            options: q.options.slice(),
            solved: !!q.solved,
            revealed: !!q.revealed,
            firstTry: q.firstTry,
            wrong: q.wrong.slice()
          };
        }
        return {
          type: q.type,
          target: q.target.char,
          answer: q.answer,
          options: q.options.map(function (o) { return o.char; }),
          solved: !!q.solved,
          revealed: !!q.revealed,
          firstTry: q.firstTry,
          wrong: q.wrong.slice()
        };
      });
    }
    var unlockedMap = {};
    levels.forEach(function (lv) { unlockedMap[lv.id] = isLevelUnlocked(lv.index); });
    var latestLv = latestProgressLevel();
    return {
      screen: state.screen,
      overlay: state.overlay ? state.overlay.type : null,
      overlayNodeId: state.overlay && state.overlay.nodeId ? state.overlay.nodeId : null,
      user: state.user ? { id: state.user.id, username: state.user.username } : null,
      owner: state.owner,
      accountAvailable: !!state.accountAvailable,
      authMode: state.authMode,
      authBusy: !!state.authBusy,
      authError: state.authError || '',
      syncState: state.syncState,
      syncError: state.syncError || '',
      lastSyncedAt: state.lastSyncedAt,
      pendingRecord: state.pendingRecord,
      pendingReset: !!state.pendingReset,
      historyCount: state.history.length,
      latestLevelId: latestLv ? latestLv.id : null,
      soundOn: state.soundOn,
      freePlay: !!state.freePlay,
      ttsAvailable: state.ttsAvailable,
      totalStars: totalStars(),
      maxStars: maxStars(),
      levelCount: levels.length,
      unitCount: units.length,
      charCount: allChars.length,
      writeCount: writeCards.length,
      pinyinCount: pinyinLessons.length,
      textCount: textLessons.length,
      cardTab: state.cardsTab,
      cardsFilter: state.cardsFilter,
      writeFilter: state.writeFilter,
      bestStars: Object.assign({}, state.bestStars),
      unlocked: unlockedMap,
      currentLevelId: round ? round.levelId : null,
      questions: questions,
      questionIndex: round ? round.index : -1,
      stars: round ? round.stars : 0,
      answered: round ? round.questions.filter(function (q) { return !!q.solved; }).length : 0,
      cardModal: state.cardModal ? {
        char: state.cardModal.char,
        tracing: !!state.cardModal.tracing,
        traced: !!state.cardModal.traced,
        scope: state.cardModal.scope
      } : null,
      lastResult: state.lastResult ? {
        levelId: state.lastResult.levelId,
        stars: state.lastResult.stars,
        total: state.lastResult.total,
        best: state.lastResult.best,
        isNewRecord: !!state.lastResult.isNewRecord,
        questions: state.lastResult.questions.map(function (q) {
          if (q.kind === 'quiz') {
            return { kind: 'quiz', type: 'quiz', tag: q.tag, ask: q.ask, answer: q.answer, e: q.e, firstTry: !!q.firstTry };
          }
          return { kind: 'char', char: q.char, pinyin: q.pinyin, type: q.type, firstTry: !!q.firstTry };
        })
      } : null
    };
  }

  window.__momoDebug = {
    get state() { return buildDebugState(); },
    getState: buildDebugState
  };

  /* ---------------- 启动 ---------------- */

  function init() {
    if (!DATA || !DATA.units) {
      if (window.console && console.error) console.error('墨墨识字岛：缺少识字数据。');
      return;
    }
    prepareData();
    loadProgress();
    if (Audio && !state.soundOn) {
      try { Audio.setEnabled(false); } catch (err) { /* noop */ }
    }
    refreshTtsState();
    updateSoundUI();
    updateStarUI();
    renderHomeProgress();
    renderMap();
    renderCardsScreen();
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKeydown);
    document.addEventListener('submit', onAccountSubmit);
    document.addEventListener('input', onAccountInput);
    setScreen('home');
    updateAccountUI();
    initAccount();
    window.addEventListener('online', function () {
      if (state.user) syncNow();
      else if (!state.accountAvailable) initAccount();
    });

    if (Audio && Audio.ensureVoices) {
      try {
        Audio.ensureVoices().then(function () {
          var hadVoice = state.ttsAvailable;
          refreshTtsState();
          if (!hadVoice && state.ttsAvailable && state.screen === 'map') renderMap();
        }).catch(function () { /* 无语音也不影响游戏 */ });
      } catch (err) {
        /* 无语音也不影响游戏 */
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
