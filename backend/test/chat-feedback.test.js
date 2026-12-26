const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.join(__dirname, '../../js', name), 'utf8');

function setup() {
  class Element {
    constructor() {
      this.children = [];
      this.classes = new Set();
      this.dataset = {};
      this.scrollTop = 0;
      this.clientHeight = 220;
      this.value = '';
      this.classList = {
        contains: c => this.classes.has(c),
        add: c => this.classes.add(c),
        remove: c => this.classes.delete(c),
        toggle: (c, yes) => yes ? this.classes.add(c) : this.classes.delete(c)
      };
    }
    set className(value) { this.classes = new Set(value.split(' ')); }
    get lastElementChild() { return this.children.at(-1); }
    querySelector(selector) {
      this.parts ||= {};
      return this.parts[selector] ||= new Element();
    }
    append(child) { child.parent = this; this.children.push(child); }
    remove() {
      if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this);
      this.parent = null;
    }
    contains(child) { return this.children.includes(child); }
    setAttribute() {}
    removeAttribute() {}
    focus() {}
    getBoundingClientRect() {
      const height = this.rectHeight || 50;
      return this.parent
        ? { top: 100 + this.parent.children.indexOf(this) * 50 - this.parent.scrollTop, height }
        : { top: 100, height: this.clientHeight };
    }
    scrollTo(options) { this.lastScroll = options; this.scrollTop = options.top; }
    scrollIntoView(options) { this.lastScrollIntoView = options; }
  }

  const elements = {};
  const element = selector => elements[selector] ||= new Element();
  const home = element('#home'), agent = element('#agent');
  home.id = 'home'; home.className = 'view on';
  agent.id = 'agent'; agent.className = 'view';
  const body = new Element(), events = {}, frames = new Map();
  let frameId = 0;
  const document = {
    body,
    querySelector: element,
    querySelectorAll: s => s === '.view' ? [home, agent] : [],
    createElement: () => new Element(),
    dispatchEvent() {}
  };
  let resolveReply, rejectReply;
  const pending = new Promise((resolve, reject) => { resolveReply = resolve; rejectReply = reject; });
  const section = { list: () => [], ready: async () => true, StorageError: class extends Error {}, init() {}, render() {} };
  const P = {
    reduced: false,
    anim: { materialize() {}, sync() {}, view() {}, animateHeroEntrance() {} },
    core: { state: 'idle', setState(name) { this.state = name; } },
    lang: { pick: () => 'en', name: () => 'English' },
    tasks: section, reminders: section,
    sendToAgent: () => pending,
    voice: { speak() { return false; }, stopSpeaking() { return false; } },
    set: () => ({ auto: 'off' }),
    esc: String,
    AgentRequestError: class extends Error {}
  };
  const context = vm.createContext({
    window: { PLUTO: P }, document, Promise,
    Event: class {}, scrollTo() {},
    requestAnimationFrame: fn => { frames.set(++frameId, fn); return frameId; },
    cancelAnimationFrame: id => frames.delete(id),
    addEventListener: (name, fn) => { events[name] = fn; },
    setTimeout: () => 1, clearTimeout() {}
  });
  vm.runInContext(read('chat-feedback.js'), context);
  vm.runInContext(read('app.js'), context);
  events.DOMContentLoaded();
  function flushFrames() {
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach(fn => fn());
  }
  function submit(text) {
    element('#in').value = text;
    element('#cmd').onsubmit({ preventDefault() {} });
  }
  return { P, element, agent, home, submit, flushFrames, resolveReply, rejectReply };
}

test('submitting opens the conversation, shows thinking, then scrolls to the reply', async () => {
  const { element, agent, submit, flushFrames, resolveReply } = setup();
  submit('Explain AI');
  const list = element('#msgs');
  assert.equal(agent.classList.contains('on'), true);
  assert.equal(list.children.length, 2);
  assert.equal(list.lastElementChild.classList.contains('is-thinking'), true);
  assert.equal(element('#cmd .send').disabled, true);
  flushFrames();
  assert.equal(list.lastScroll.behavior, 'smooth');
  resolveReply({ reply: 'AI helps computers learn patterns.', lang: 'en', tool: null });
  await new Promise(setImmediate);
  assert.equal(list.children.length, 2);
  assert.equal(list.lastElementChild.querySelector('p').textContent, 'AI helps computers learn patterns.');
  assert.equal(element('#cmd .send').disabled, false);
  flushFrames();
  assert.equal(list.lastScroll.behavior, 'smooth');
  assert.ok(element('#agent .chat').lastScrollIntoView);
});

test('failed requests remove the indicator and show an error', async () => {
  const { P, element, submit, rejectReply } = setup();
  submit('Hello');
  rejectReply(new P.AgentRequestError('Gemini is busy.'));
  await new Promise(setImmediate);
  const list = element('#msgs');
  assert.equal(list.children.length, 2);
  assert.equal(list.lastElementChild.querySelector('p').textContent, 'Gemini is busy.');
  assert.equal(element('#cmd .send').disabled, false);
});

test('reduced motion scrolls instantly and long replies start at the top', () => {
  const { P, element, agent, flushFrames } = setup();
  P.reduced = true;
  agent.classList.add('on');
  const list = element('#msgs'), message = element('long-message');
  message.rectHeight = 500;
  list.append(message);
  P.chatFeedback.scrollToMessage(message);
  flushFrames();
  assert.equal(list.lastScroll.behavior, 'instant');
  assert.equal(list.lastScroll.top, 0);
});

test('a second submission preserves typed text while a reply is pending', async () => {
  const { element, submit, resolveReply } = setup();
  submit('First question');
  submit('Second question');
  assert.equal(element('#in').value, 'Second question');
  assert.equal(element('#msgs').children.length, 2);
  resolveReply({ reply: 'First answer', lang: 'en', tool: null });
  await new Promise(setImmediate);
});

test('pending scrolling does not move the page after leaving Agent', () => {
  const { P, element, agent, flushFrames } = setup();
  agent.classList.add('on');
  const list = element('#msgs'), message = element('message');
  list.append(message);
  P.chatFeedback.scrollToMessage(message);
  agent.classList.remove('on');
  flushFrames();
  assert.equal(list.lastScroll, undefined);
  assert.equal(element('#agent .chat').lastScrollIntoView, undefined);
});

test('stop voice is available during playback and returns the panel to idle', async () => {
  const { P, element, submit, resolveReply } = setup();
  let finish;
  P.voice.speak = (_text, _lang, onFinish) => { finish = onFinish; return true; };
  P.voice.stopSpeaking = () => { if (!finish) return false; finish('stopped'); finish = null; return true; };
  submit('Explain AI');
  resolveReply({ reply: 'AI learns patterns.', lang: 'en', tool: null });
  await new Promise(setImmediate);
  assert.equal(P.core.state, 'speaking');
  assert.equal(element('#stopSpeech').disabled, false);
  element('#stopSpeech').onclick();
  assert.equal(P.core.state, 'idle');
  assert.equal(element('#stopSpeech').disabled, true);
});
