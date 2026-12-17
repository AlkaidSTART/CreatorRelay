(specs => {
  const visible = (el) => {
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0 && !el.disabled;
  };
  const descriptor = (el) => [
    el.getAttribute('placeholder'), el.getAttribute('aria-label'), el.getAttribute('name'),
    el.getAttribute('id'), el.getAttribute('data-placeholder'), el.className
  ].filter(Boolean).join(' ');
  const setNativeValue = (el, value) => {
    el.focus();
    if (el instanceof HTMLInputElement) {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(el, value);
    } else if (el instanceof HTMLTextAreaElement) {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      setter?.call(el, value);
    } else if (el.isContentEditable) {
      el.textContent = value;
    } else {
      return false;
    }
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: value }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  };
  const fields = [...document.querySelectorAll('input:not([type=file]), textarea, [contenteditable="true"]')].filter(visible);
  const used = new Set();
  return JSON.stringify(specs.map(spec => {
    const candidates = fields.filter(el => !used.has(el) &&
      (!spec.multiline || el instanceof HTMLTextAreaElement || el.isContentEditable));
    const field = candidates.find(el => spec.hints.some(hint =>
      descriptor(el).toLowerCase().includes(hint))) || (spec.multiline && candidates[0]);
    if (!field) return false;
    used.add(field);
    return spec.value.length > 0 && setNativeValue(field, spec.value);
  }));
})
