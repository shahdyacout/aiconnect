// An answer the browser itself cancels as the page goes, as Safari does before `pagehide` runs (chatRun.ts): the
// question stays in the conversation the next page takes back, with the words written so far and as stopped, where a
// failure left the turn out of it and the visitor's question with it.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChatRequest, ChatResponse, ProviderSession } from '@tensorpass/aiconnect';
import { conversationKey } from './savedConversation.ts';
import type { ChatTurn, UseAiChatOptions } from './useAiChat.ts';
import { cells, connect, runCleanups, useAiChat } from './chatHook.testing.ts';

const BOOKS = 'You answer about books.';
const QUESTION = 'Which calm books do you have?';
const WORDS = 'Here are three calm books.';
// The key `useAiChat` keeps the conversation of `BOOKS` under.
const SHOP = conversationKey({ variant: 'hook', system: BOOKS });

// A page's tab whose `pagehide` a test fires itself: Safari cancels the answer's request first and only then fires
// it, so the test does the same.
function openTab(t: { after: (cleanup: () => void) => void }): { stored: Map<string, string>; pagehide: () => void } {
  const stored = new Map<string, string>();
  const listeners = new Map<string, () => void>();
  const sessionStorage = {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
    removeItem: (key: string) => void stored.delete(key),
  };
  Object.assign(globalThis, {
    window: {
      sessionStorage,
      addEventListener: (type: string, listener: () => void) => void listeners.set(type, listener),
      removeEventListener: (type: string) => void listeners.delete(type),
    },
  });
  // The chat leaves the page before the tab goes, so its cleanups find the window they listened on.
  t.after(() => {
    runCleanups();
    Reflect.deleteProperty(globalThis, 'window');
  });
  return { stored, pagehide: () => listeners.get('pagehide')?.() };
}

// A session whose answer streams its first words and then ends with the error a browser gives a request it cancelled
// as the page went: the run's own signal is not aborted, so no Stop of the visitor ended it.
const cancelledSession = (): ProviderSession => ({
  providerId: 'aiwallet',
  model: 'm',
  chat: async (request: ChatRequest): Promise<ChatResponse> => {
    request.onText?.(WORDS);
    throw new DOMException('The operation was aborted.', 'AbortError');
  },
});

// Lets the settled state the effects wait for arrive.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

// Starts a render of the hook from its first cell, as React does once its state changed.
function nextRender(): void {
  runCleanups();
  cells.cursor = 0;
  cells.effects = [];
}

// Renders the hook again and runs the effects of that render, as React does.
function useRenderedChat(options: UseAiChatOptions) {
  nextRender();
  const chat = useAiChat(options);
  for (const effect of cells.effects) {
    const cleanup = effect();
    if (typeof cleanup === 'function') {
      cells.cleanups.push(cleanup as () => void);
    }
  }
  return chat;
}

test('a question whose answer the browser cancelled as the page went is kept as stopped', async (t) => {
  const tab = openTab(t);
  connect(cancelledSession());
  const chat = useRenderedChat({ system: BOOKS });
  await settle();
  await chat.send(QUESTION);
  // The browser's `pagehide` follows the cancelled request, and the next page reads what the tab kept.
  tab.pagehide();
  const kept: { turns: ChatTurn[] } = JSON.parse(tab.stored.get(SHOP) ?? '{"turns":[]}');
  assert.deepEqual(kept.turns.map(({ question, stopped, answer }) => ({ question, stopped, answer: /Here are three/.test(
    answer) })), [{ question: QUESTION, stopped: true, answer: true }]);
  assert.equal(chat.error, null);
});
