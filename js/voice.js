/* Speech recognition and spoken replies. */
(P => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let speech = null;

  function prepareSpokenText(value) {
    return String(value ?? '')
      .replace(/\r\n?/g, '\n')
      .replace(/```[^\n`]*\n([\s\S]*?)```/g, '$1')
      .replace(/```([\s\S]*?)```/g, '$1')
      .replace(/!?\[([^\]]*)\]\([^\n)]*\)/g, '$1')
      .replace(/^[ \t]*(?:[-*_][ \t]*){3,}$/gm, '')
      .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, '')
      .replace(/^[ \t]{0,3}[*+-][ \t]+/gm, '')
      .replace(/^[ \t]{0,3}>[ \t]?/gm, '')
      .replace(/(\*\*|__)([^\n]+?)\1/g, '$2')
      .replace(/(^|[^\w*])\*([^*\s](?:[^*\n]*?[^*\s])?)\*(?![\w*])/g, '$1$2')
      .replace(/`([^`\n]+)`/g, '$1')
      .replace(/(^|[^\p{L}\p{M}\p{N}_#])#+([\p{L}\p{M}\p{N}_]+)/gu,
        (_, prefix, tag) => prefix + 'hashtag ' + tag.replace(/_/g, ' '))
      // Pronounce remaining literal symbols explicitly.
      .replace(/\*+|#+/g, ' hashtag ')
      .replace(/[ \t]+/g, ' ')
      .replace(/[ \t]+([,.;:!?।])/g, '$1')
      .replace(/([^\n]+)\n+/g, (_, line) => {
        const phrase = line.trimEnd();
        return phrase + (/[.!?।:;,]["'”’)]?$/.test(phrase) ? ' ' : '. ');
      })
      .replace(/\s+/g, ' ')
      .trim();
  }

  const locale = value => String(value || '').replace(/_/g, '-').toLowerCase();
  const language = value => locale(value).split('-')[0];
  const voiceKey = voice => JSON.stringify([locale(voice.lang), voice.voiceURI || voice.name]);

  function availableVoices() {
    try { return window.speechSynthesis?.getVoices?.() || []; }
    catch { return []; }
  }

  function chooseVoice(target, preferred) {
    const voices = availableVoices().filter(v => language(v.lang) === language(target));
    const chosen = voices.find(v => voiceKey(v) === preferred);
    if (chosen) return chosen;

    // Automatic selection favors device voices and leaves the browser default
    // in place when no matching device voice is listed.
    const score = v => (locale(v.lang) === locale(target) ? 24 : 0) +
      (/natural|neural|enhanced|premium|wavenet|studio/i.test(v.name) ? 32 : 0) +
      (v.default ? 3 : 0) - (/compact|espeak/i.test(v.name) ? 20 : 0);
    return voices.filter(v => v.localService === true).sort((a, b) => score(b) - score(a))[0] || null;
  }

  function initVoiceSettings() {
    const select = document.getElementById('voiceChoice');
    const preview = document.getElementById('previewVoice');
    const status = document.getElementById('voicePreviewStatus');
    if (!select || !preview || !status) return;
    let previewing = false;

    function refresh() {
      const selected = P.set().voiceName || 'auto';
      const auto = document.createElement('option');
      auto.value = 'auto';
      auto.textContent = 'Automatic';
      const heygen = document.createElement('option');
      heygen.value = 'heygen-turbo';
      heygen.textContent = 'HeyGen Turbo (OpenRouter)';
      const voices = availableVoices().filter(v => ['en', 'hi'].includes(language(v.lang)));
      const seen = new Set();
      const options = voices.sort((a, b) => Number(b.localService) - Number(a.localService) ||
        a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name)).flatMap(voice => {
        const key = voiceKey(voice);
        if (seen.has(key)) return [];
        seen.add(key);
        const option = document.createElement('option');
        option.value = key;
        option.textContent = voice.name + ' · ' + voice.lang + (voice.localService ? '' : ' · Online');
        return [option];
      });
      select.replaceChildren(auto, heygen, ...options);
      select.value = selected === 'heygen-turbo' || seen.has(selected) ? selected : 'auto';
      preview.disabled = select.value !== 'heygen-turbo' && (!window.speechSynthesis || !window.SpeechSynthesisUtterance);
      if (!previewing && !options.length && !preview.disabled) status.textContent = 'Using the browser default voice.';
    }

    select.addEventListener('change', () => {
      if (previewing) P.voice.stopSpeaking();
      P.storage.set('settings', { ...P.set(), voiceName: select.value });
      status.textContent = '';
    });
    preview.addEventListener('click', () => {
      if (previewing) { P.voice.stopSpeaking(); return; }
      if (['thinking', 'executing', 'listening'].includes(P.core.state)) {
        status.textContent = 'Finish the current action before previewing.';
        return;
      }
      const chosen = availableVoices().find(v => voiceKey(v) === select.value);
      const lang = language(chosen?.lang || P.set().lang) === 'hi' ? 'hi' : 'en';
      const sample = lang === 'hi'
        ? 'नमस्ते, मैं प्लूटो हूँ। मैं आपके दिन की योजना बनाने में मदद कर सकता हूँ।'
        : 'Hello, I’m Pluto. I can help you plan your day, organize tasks, and set reminders.';
      const started = P.voice.speak(sample, lang, reason => {
        previewing = false;
        preview.textContent = 'Preview voice';
        const stop = document.getElementById('stopSpeech');
        if (stop) stop.disabled = true;
        if (P.core.state === 'speaking') P.core.setState('idle');
        status.textContent = reason === 'error' ? 'Voice preview could not play.' : '';
      }, { preview: true, voiceKey: select.value });
      if (!started) { status.textContent = 'Voice preview could not play.'; return; }
      previewing = true;
      preview.textContent = 'Stop preview';
      status.textContent = 'Playing preview.';
      const stop = document.getElementById('stopSpeech');
      if (stop) stop.disabled = false;
      P.core.setState('speaking');
    });
    refresh();
    document.addEventListener('pluto:settings', refresh);
    window.speechSynthesis?.addEventListener?.('voiceschanged', refresh);
  }

  function finish(utterance, reason) {
    if (!speech || speech.utterance !== utterance) return;
    const onFinish = speech.onFinish;
    speech = null;
    onFinish?.(reason);
  }

  function finishRemote(current, reason) {
    if (speech !== current) return;
    speech = null;
    if (current.url) URL.revokeObjectURL(current.url);
    current.onFinish?.(reason);
  }

  P.voice = {
    supported: !!SR,
    isSpeaking: () => !!speech,

    start(lang, cb) {
      this.cb = cb;
      if (!SR) { cb.error('Speech recognition is unavailable in this browser. Type your request instead.'); cb.end(); return; }
      const r = this.r = new SR();
      r.lang = lang;
      r.interimResults = true;
      r.continuous = false;
      r.onresult = e => {
        let text = '', final = false;
        for (let i = e.resultIndex; i < e.results.length; i++) {
          text += e.results[i][0].transcript;
          if (e.results[i].isFinal) final = true;
        }
        cb.interim(text);
        if (final) cb.final(text);
      };
      r.onerror = e => cb.error(e.error === 'not-allowed' ? 'Microphone permission denied. Type a command instead.' : 'Voice error: ' + e.error);
      r.onend = () => { this.r = null; cb.end(); };
      try { r.start(); } catch { this.r = null; cb.error('Microphone unavailable. Type your request instead.'); cb.end(); }
    },

    stop() {
      if (this.r) this.r.stop();
      if (this.t) { clearInterval(this.t); this.t = 0; this.cb.end(); }
    },

    speak(text, lang, onFinish, options = {}) {
      this.stopSpeaking();
      if (!options.preview && P.set().voice === 'off') return false;
      const spokenText = prepareSpokenText(text);
      if (!spokenText) return false;
      if ((options.voiceKey || P.set().voiceName) === 'heygen-turbo') {
        const current = { type:'remote', controller:new AbortController(), audio:null, url:null, onFinish };
        speech = current;
        fetch('/api/speech', {
          method:'POST',
          headers:{'Content-Type':'application/json'},
          body:JSON.stringify({text:spokenText}),
          signal:current.controller.signal
        }).then(async response => {
          if (!response.ok) throw new Error('Speech request failed');
          const blob = await response.blob();
          if (speech !== current) return;
          current.url = URL.createObjectURL(blob);
          current.audio = new Audio(current.url);
          current.audio.onended = () => finishRemote(current,'ended');
          current.audio.onerror = () => finishRemote(current,'error');
          await current.audio.play();
        }).catch(() => finishRemote(current,'error'));
        return true;
      }
      if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return false;
      let utterance;
      try {
        utterance = new window.SpeechSynthesisUtterance(spokenText);
        const target = P.lang.bcp(lang);
        const voice = chooseVoice(target, options.voiceKey || P.set().voiceName || 'auto');
        if (voice) utterance.voice = voice;
        utterance.lang = voice?.lang || target;
        utterance.rate = 0.94;
        utterance.pitch = 1;
        utterance.volume = 1;
      } catch { return false; }
      speech = { utterance, onFinish };
      utterance.onend = () => finish(utterance, 'ended');
      utterance.onerror = () => finish(utterance, 'error');
      try { window.speechSynthesis.speak(utterance); }
      catch { finish(utterance, 'error'); }
      return !!speech && speech.utterance === utterance;
    },

    stopSpeaking() {
      if (!speech) return false;
      const current = speech;
      // Clear first because some browsers fire an error during cancel().
      speech = null;
      if (current.type === 'remote') {
        current.controller.abort();
        current.audio?.pause();
        if (current.url) URL.revokeObjectURL(current.url);
      } else {
        try { window.speechSynthesis.cancel(); } catch { /* Already stopped. */ }
      }
      current.onFinish?.('stopped');
      return true;
    }
  };
  if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', initVoiceSettings);
})(window.PLUTO);
