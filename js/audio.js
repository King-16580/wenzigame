/*
 * 墨墨识字岛 · 声音模块
 * - WebAudio 合成音效（无需任何音频文件）
 * - 浏览器中文语音朗读（SpeechSynthesis），不可用时安全降级
 */
(function () {
  'use strict';

  var synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
  var AudioCtx = window.AudioContext || window.webkitAudioContext;
  var audioCtx = null;
  var enabled = true;
  var cachedVoice = null;
  var voicesPromise = null;

  /* ---------------- 音效 ---------------- */

  function getCtx() {
    if (!enabled) return null;
    try {
      if (!audioCtx && AudioCtx) audioCtx = new AudioCtx();
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch (err) {
      audioCtx = null;
      return null;
    }
  }

  function init() {
    getCtx();
  }

  function note(freq, start, dur, opts) {
    var ctx = getCtx();
    if (!ctx) return;
    opts = opts || {};
    var type = opts.type || 'sine';
    var vol = opts.vol == null ? 0.1 : opts.vol;
    var when = ctx.currentTime + (start || 0);
    try {
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, when);
      if (opts.glideTo) {
        osc.frequency.exponentialRampToValueAtTime(opts.glideTo, when + dur);
      }
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.exponentialRampToValueAtTime(vol, when + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(when);
      osc.stop(when + dur + 0.04);
    } catch (err) {
      /* 忽略偶发的音频调度错误 */
    }
  }

  function click() {
    note(620, 0, 0.07, { type: 'triangle', vol: 0.07, glideTo: 780 });
  }

  function pop() {
    note(360, 0, 0.11, { type: 'sine', vol: 0.1, glideTo: 720 });
  }

  function star() {
    note(1318.5, 0, 0.16, { type: 'sine', vol: 0.07 });
    note(1760, 0.07, 0.22, { type: 'sine', vol: 0.06 });
  }

  function correct() {
    var seq = [523.25, 659.25, 783.99, 1046.5];
    seq.forEach(function (f, i) {
      note(f, i * 0.085, 0.34, { type: 'triangle', vol: 0.095 });
      note(f * 2, i * 0.085 + 0.02, 0.22, { type: 'sine', vol: 0.035 });
    });
    note(1568, 0.36, 0.42, { type: 'sine', vol: 0.05 });
  }

  function wrong() {
    note(392, 0, 0.16, { type: 'sine', vol: 0.075, glideTo: 311 });
    note(294, 0.13, 0.22, { type: 'sine', vol: 0.065, glideTo: 247 });
  }

  function fanfare() {
    var melody = [
      [523.25, 0.0], [659.25, 0.12], [783.99, 0.24], [1046.5, 0.36],
      [880, 0.54], [1046.5, 0.64], [1318.5, 0.78]
    ];
    melody.forEach(function (pair) {
      note(pair[0], pair[1], 0.38, { type: 'triangle', vol: 0.09 });
      note(pair[0] * 0.5, pair[1], 0.32, { type: 'sine', vol: 0.04 });
    });
    [523.25, 659.25, 783.99, 1046.5].forEach(function (f) {
      note(f, 0.98, 0.7, { type: 'sine', vol: 0.045 });
    });
    note(2093, 1.08, 0.4, { type: 'sine', vol: 0.03 });
  }

  /* ---------------- 语音朗读 ---------------- */

  function getVoicesSafe() {
    if (!synth) return [];
    try {
      return synth.getVoices() || [];
    } catch (err) {
      return [];
    }
  }

  function pickChineseVoice() {
    if (!synth) return null;
    var voices = getVoicesSafe();
    if (!voices.length) return cachedVoice;
    var zh = voices.filter(function (v) {
      var lang = String(v.lang || '').toLowerCase().replace('_', '-');
      return lang.indexOf('zh') === 0 || /chinese|中文|普通话|國語|国语/i.test(v.name || '');
    });
    if (!zh.length) {
      cachedVoice = null;
      return null;
    }
    // 优先挑选普通话标准、音质自然的中文语音，尽量避开机械感较强的发音
    var naturalNames = /natural|neural|online|xiaoxiao|xiaoyi|yunxi|yunjian|xiaohan|xiaomeng|xiaomo|xiaorui|xiaoshuang|xiaoxuan|yunyang|yunye|yunxia|yunze|yunfeng|晓晓|晓伊|云希|云健|晓涵|晓梦/i;
    var goodNames = /huihui|yaoyao|kangkang|tingting|meijia|sinji|google\s*普通话|普通话|mandarin/i;
    var badNames = /espeak|compact|festival|novelty|whisper|zarvox|bells/i;
    function score(v) {
      var s = 0;
      var lang = String(v.lang || '').toLowerCase().replace('_', '-');
      var name = String(v.name || '');
      if (lang === 'zh-cn' || lang === 'zh-hans-cn' || lang === 'zh-sg') s += 60;
      else if (lang === 'zh-tw' || lang === 'zh-hant-tw') s += 18;
      else if (lang.indexOf('zh') === 0) s += 10;
      if (naturalNames.test(name)) s += 45;
      if (goodNames.test(name)) s += 18;
      if (badNames.test(name)) s -= 35;
      if (v.localService) s += 4;
      if (v.default) s += 2;
      return s;
    }
    zh.sort(function (a, b) { return score(b) - score(a); });
    cachedVoice = zh[0];
    return cachedVoice;
  }

  function ensureVoices() {
    if (!synth) return Promise.resolve([]);
    return new Promise(function (resolve) {
      var done = false;
      var timer = null;
      function finish() {
        if (done) return;
        done = true;
        if (timer) clearTimeout(timer);
        try { synth.removeEventListener('voiceschanged', onChange); } catch (err) { /* noop */ }
        pickChineseVoice();
        resolve(getVoicesSafe());
      }
      function onChange() {
        pickChineseVoice();
        if (getVoicesSafe().length) finish();
      }
      try {
        synth.addEventListener('voiceschanged', onChange);
      } catch (err) {
        try { synth.onvoiceschanged = onChange; } catch (e2) { /* noop */ }
      }
      if (getVoicesSafe().length) {
        pickChineseVoice();
        finish();
        return;
      }
      // 有些浏览器需要一点时间异步加载语音列表，多等一会儿更稳
      var tries = [150, 400, 800, 1400];
      tries.forEach(function (ms) {
        setTimeout(function () {
          if (done) return;
          pickChineseVoice();
          if (getVoicesSafe().length) finish();
        }, ms);
      });
      timer = setTimeout(finish, 2200);
    });
  }

  function hasChineseVoice() {
    return !!pickChineseVoice();
  }

  function stop() {
    if (!synth) return;
    try { synth.cancel(); } catch (err) { /* noop */ }
  }

  function speak(text, opts) {
    if (!enabled || !text || !synth) return false;
    opts = opts || {};
    var voice = pickChineseVoice();
    try {
      synth.cancel();
      var utter = new SpeechSynthesisUtterance(String(text));
      if (voice) utter.voice = voice;
      utter.lang = (voice && voice.lang) || 'zh-CN';
      utter.rate = opts.rate == null ? 0.8 : opts.rate;
      utter.pitch = opts.pitch == null ? 1.02 : opts.pitch;
      utter.volume = 1;
      // Chrome 在 cancel 后立刻 speak 偶尔会丢失第一句，稍等一拍更稳
      window.setTimeout(function () {
        if (!enabled) return;
        try { synth.speak(utter); } catch (err) { /* noop */ }
      }, 60);
      return true;
    } catch (err) {
      return false;
    }
  }

  function speakChar(char, word, opts) {
    if (!char) return false;
    // “字，词语的字”能给出语境，帮助语音引擎读准多音字和声调
    var text = word ? char + '，' + word + '的' + char : String(char);
    return speak(text, opts);
  }

  function setEnabled(value) {
    enabled = !!value;
    if (!enabled) {
      stop();
      if (audioCtx && audioCtx.state === 'running') {
        try { audioCtx.suspend(); } catch (err) { /* noop */ }
      }
    } else {
      getCtx();
    }
    return enabled;
  }

  function isEnabled() {
    return enabled;
  }

  window.MomoAudio = {
    init: init,
    setEnabled: setEnabled,
    isEnabled: isEnabled,
    click: click,
    pop: pop,
    star: star,
    correct: correct,
    wrong: wrong,
    fanfare: fanfare,
    ensureVoices: ensureVoices,
    hasChineseVoice: hasChineseVoice,
    speak: speak,
    speakChar: speakChar,
    stop: stop
  };
})();
