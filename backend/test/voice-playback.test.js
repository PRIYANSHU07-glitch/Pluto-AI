const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../../js/voice.js'), 'utf8');

function setup({ enabled = true, supported = true, fail = false, voices = [], voiceName = 'auto', document } = {}) {
  const utterances = [];
  const events = {};
  const settings = { voice: enabled ? 'on' : 'off', voiceName, lang: 'auto' };
  let cancellations = 0;
  const synth = {
    speak(utterance) { utterances.push(utterance); if (fail) throw new Error('Playback failed'); },
    cancel() { cancellations++; utterances.at(-1)?.onerror?.(); },
    getVoices() { return voices; },
    addEventListener(name, handler) { events[name] = handler; }
  };
  class Utterance { constructor(text) { this.text = text; } }
  const P = {
    set: () => ({ ...settings }),
    storage: { set(_key, value) { Object.assign(settings, value); } },
    core: { state: 'idle', setState(state) { this.state = state; } },
    lang: { bcp: lang => lang === 'hi' ? 'hi-IN' : 'en-IN' }
  };
  const window = { PLUTO: P };
  if (supported) Object.assign(window, { speechSynthesis: synth, SpeechSynthesisUtterance: Utterance });
  vm.runInNewContext(source, { window, document });
  return { voice: P.voice, P, utterances, events, cancellations: () => cancellations };
}

test('playback remains active until the utterance ends', () => {
  const { voice, utterances } = setup();
  const reasons = [];
  assert.equal(voice.speak('A long reply', 'en', reason => reasons.push(reason)), true);
  assert.equal(voice.isSpeaking(), true);
  assert.equal(utterances[0].lang, 'en-IN');
  utterances[0].onend();
  assert.equal(voice.isSpeaking(), false);
  assert.deepEqual(reasons, ['ended']);
});

test('stopping cancels immediately and ignores late browser events', () => {
  const { voice, utterances, cancellations } = setup();
  const reasons = [];
  voice.speak('Hello', 'en', reason => reasons.push(reason));
  assert.equal(voice.stopSpeaking(), true);
  assert.equal(voice.stopSpeaking(), false);
  utterances[0].onend();
  utterances[0].onerror();
  assert.equal(voice.isSpeaking(), false);
  assert.equal(cancellations(), 1);
  assert.deepEqual(reasons, ['stopped']);
});

test('a new reply replaces the previous one without ending the new playback', () => {
  const { voice, utterances } = setup();
  const first = [], second = [];
  voice.speak('First', 'en', reason => first.push(reason));
  voice.speak('Second', 'en', reason => second.push(reason));
  utterances[0].onend();
  assert.deepEqual(first, ['stopped']);
  assert.equal(voice.isSpeaking(), true);
  utterances[1].onend();
  assert.deepEqual(second, ['ended']);
});

test('disabled or unsupported voice does not start playback', () => {
  for (const options of [{ enabled: false }, { supported: false }]) {
    const { voice, utterances } = setup(options);
    assert.equal(voice.speak('Hello', 'en'), false);
    assert.equal(voice.isSpeaking(), false);
    assert.equal(utterances.length, 0);
  }
});

test('playback errors clear the active speech state', () => {
  const { voice } = setup({ fail: true });
  const reasons = [];
  assert.equal(voice.speak('Hello', 'en', reason => reasons.push(reason)), false);
  assert.equal(voice.isSpeaking(), false);
  assert.deepEqual(reasons, ['error']);
});

test('speech skips Markdown formatting and reads hashtags naturally', () => {
  const { voice, utterances } = setup();
  const reply = '# Overview\n* **AI** learns patterns.\n* Try *examples* or #AI_tools.';
  voice.speak(reply, 'en');
  assert.equal(utterances[0].text, 'Overview. AI learns patterns. Try examples or hashtag AI tools.');
  assert.ok(reply.includes('**AI**'));
});

test('literal asterisks and hash symbols are spoken as hashtag', () => {
  const { voice, utterances } = setup();
  voice.speak('Say * and #, or #Pluto.', 'en');
  assert.equal(utterances[0].text, 'Say hashtag and hashtag, or hashtag Pluto.');
});

test('links and inline code are read without Markdown punctuation', () => {
  const { voice, utterances } = setup();
  voice.speak('Read [the guide](https://example.com) and `hello`.', 'en');
  assert.equal(utterances[0].text, 'Read the guide and hello.');
});

test('automatic playback prefers a natural device voice and uses a gentler pace', () => {
  const voices = [
    { name: 'Basic', lang: 'en-IN', voiceURI: 'basic', localService: true, default: true },
    { name: 'Natural', lang: 'en-IN', voiceURI: 'natural', localService: true },
    { name: 'Online', lang: 'en-IN', voiceURI: 'online', localService: false },
    { name: 'Hindi Natural', lang: 'hi-IN', voiceURI: 'hindi', localService: true }
  ];
  const { voice, utterances } = setup({ voices });
  voice.speak('Hello', 'en');
  assert.equal(utterances[0].voice, voices[1]);
  assert.equal(utterances[0].rate, 0.94);
  assert.equal(utterances[0].pitch, 1);
  voice.speak('नमस्ते', 'hi');
  assert.equal(utterances[1].voice, voices[3]);
  assert.equal(utterances[1].lang, 'hi-IN');
});

test('an explicit voice choice is respected only for its language', () => {
  const online = { name: 'Online', lang: 'en-US', voiceURI: 'online', localService: false };
  const hindi = { name: 'Hindi', lang: 'hi-IN', voiceURI: 'hindi', localService: true };
  const { voice, utterances } = setup({
    voices: [online, hindi], voiceName: JSON.stringify(['en-us', 'online'])
  });
  voice.speak('Hello', 'en');
  assert.equal(utterances[0].voice, online);
  voice.speak('नमस्ते', 'hi');
  assert.equal(utterances[1].voice, hindi);
});

test('preview can play while spoken responses are off', () => {
  const { voice, utterances } = setup({ enabled: false });
  assert.equal(voice.speak('Preview', 'en'), false);
  assert.equal(voice.speak('Preview', 'en', null, { preview: true }), true);
  assert.equal(utterances[0].text, 'Preview');
});

test('settings load late voices, save a choice, and stop the preview', () => {
  class Element {
    constructor() { this.listeners = {}; this.children = []; this.value = ''; }
    addEventListener(name, fn) { this.listeners[name] = fn; }
    replaceChildren(...children) { this.children = children; }
    fire(name) { this.listeners[name]?.(); }
  }
  const elements = Object.fromEntries(['voiceChoice', 'previewVoice', 'voicePreviewStatus', 'stopSpeech'].map(id => [id, new Element()]));
  const document = {
    listeners: {},
    getElementById: id => elements[id],
    createElement: () => new Element(),
    addEventListener(name, fn) { this.listeners[name] = fn; }
  };
  const voices = [];
  const { P, utterances, events } = setup({ voices, document });
  document.listeners.DOMContentLoaded();
  assert.equal(elements.voiceChoice.children.length, 2);
  voices.push({ name: 'Natural', lang: 'en-IN', voiceURI: 'natural', localService: true });
  events.voiceschanged();
  const choice = elements.voiceChoice;
  choice.value = choice.children[2].value;
  choice.fire('change');
  assert.equal(P.set().voiceName, choice.value);
  elements.previewVoice.fire('click');
  assert.equal(elements.previewVoice.textContent, 'Stop preview');
  assert.equal(elements.stopSpeech.disabled, false);
  assert.equal(P.core.state, 'speaking');
  elements.previewVoice.fire('click');
  assert.equal(elements.previewVoice.textContent, 'Preview voice');
  assert.equal(P.core.state, 'idle');
  utterances[0].onend();
});
