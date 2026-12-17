import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

test('fill visible controls once, skip disabled and missing fields', () => {
  class Input {
    constructor(name) { this.name = name; this.events = []; }
    getAttribute(key) { return key === 'name' ? this.name : null; }
    getBoundingClientRect() { return { width: 10, height: 10 }; }
    focus() {}
    set value(text) { this.text = text; }
    dispatchEvent(event) { this.events.push(event.type); }
  }
  class TextArea extends Input {}
  const disabled = Object.assign(new Input('title'), { disabled: true });
  const title = new Input('TITLE');
  const body = new TextArea('editor');
  const tags = new Input('标签');
  const script = readFileSync(new URL('../src/browser_bridge/fill_fields.js', import.meta.url), 'utf8');
  const specs = [
    { hints: ['title'], value: 'A' },
    { hints: ['body'], multiline: true, value: 'B' },
    { hints: ['标签'], value: '#C' },
    { hints: ['title'], value: 'overwrite' },
    { hints: ['absent'], value: 'D' },
  ];
  const result = runInNewContext(script + '(' + JSON.stringify(specs) + ')', {
    document: { querySelectorAll: () => [disabled, title, body, tags] },
    HTMLInputElement: Input, HTMLTextAreaElement: TextArea,
    getComputedStyle: () => ({}), InputEvent: Event, Event,
  });
  assert.deepEqual(JSON.parse(result), [true, true, true, false, false]);
  assert.deepEqual([disabled.text, title.text, body.text, tags.text], [undefined, 'A', 'B', '#C']);
  assert.deepEqual(title.events, ['input', 'change']);
});
