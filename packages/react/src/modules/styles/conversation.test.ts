// Checks that the header's account badge gives way in the same order for every account (#1547): the model's
// tag shrinks before the account's name, the name ends in an ellipsis rather than the row cutting it mid-word,
// and on a narrow header the lead words go for a wallet account too, not only for a web account.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const conversationCss = readFileSync(new URL('./conversation.css', import.meta.url), 'utf8')
  // Comments carry braces and commas of their own, so the rules are read from the stylesheet without them.
  .replace(/\/\*[\s\S]*?\*\//g, '');

// Every rule whose selector list holds `selector`, with its declarations, ignoring the ones inside a container
// or media query when `nested` is false.
function rules(selector: string): { selector: string; block: string }[] {
  const found: { selector: string; block: string }[] = [];
  const pattern = /([^{}]+)\{([^{}]*)\}/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(conversationCss)) !== null) {
    const selectors = (match[1] ?? '').split(',').map((part) => part.trim());
    if (selectors.includes(selector)) {
      found.push({ selector: match[1] ?? '', block: match[2] ?? '' });
    }
  }
  return found;
}

function declarations(selector: string): string {
  const all = rules(selector);
  assert.ok(all.length > 0, `Expected a rule for ${selector}`);
  return all.map((rule) => rule.block).join('\n');
}

function valueOf(declarationsText: string, property: string): string {
  const match = new RegExp(`(?:^|[;{\\s])${property}:\\s*([^;]+);`).exec(declarationsText);
  const value = match?.[1]?.trim();
  assert.ok(value !== undefined, `Expected a ${property} declaration`);
  return value;
}

test('.aic-account-name ends in an ellipsis instead of the row cutting it mid-word', () => {
  const name = declarations('.aic-account-name');
  assert.equal(valueOf(name, 'min-width'), '0', '.aic-account-name must be able to shrink');
  assert.equal(valueOf(name, 'overflow'), 'hidden');
  assert.equal(valueOf(name, 'text-overflow'), 'ellipsis');
  assert.equal(valueOf(name, 'white-space'), 'nowrap');
});

test('the model tag gives way before the account name', () => {
  const name = declarations('.aic-account-name');
  const model = declarations('.aic-account-model');
  const shrinkOf = (text: string, property: string): number => {
    const value = valueOf(text, property);
    const parts = value.split(/\s+/);
    // `flex: none` keeps the element's room; `flex: <grow> <shrink> <basis>` names its shrink weight.
    if (value === 'none') {
      return 0;
    }
    return Number(parts.length === 1 ? parts[0] : parts[1]);
  };
  const nameShrink = shrinkOf(name, 'flex');
  const modelShrink = shrinkOf(model, 'flex');
  assert.ok(
    modelShrink > nameShrink,
    `Expected the model to shrink before the name: model ${modelShrink}, name ${nameShrink}`,
  );
});

test('on a narrow header the lead words go for every account, not only a web one', () => {
  const container = /@container aic-head \(max-width: 300px\)\s*\{([\s\S]*?)\n\}/.exec(conversationCss);
  assert.ok(container !== null, 'Expected the header container query');
  const lead = /([^{}]+)\{([^{}]*)\}/g;
  let match: RegExpExecArray | null;
  let hidden = false;
  while ((match = lead.exec(container[1] ?? '')) !== null) {
    const selectors = (match[1] ?? '').split(',').map((part) => part.trim());
    if (selectors.includes('.aic-account-lead') && /display:\s*none/.test(match[2] ?? '')) {
      hidden = true;
    }
  }
  assert.ok(hidden, 'Expected .aic-account-lead to be hidden for every account inside the container query');
});
