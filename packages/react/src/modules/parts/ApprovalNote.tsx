// The note that stands beside the chat's button while a call waits for the visitor and the chat is closed. The card
// that asks sits in the chat, and the ring on the button turns the same way while the AI works and while it waits, so a
// visitor who closed the chat to keep browsing would miss the action until it expired. The note names the action and
// opens the chat on one button, and once a call was not answered in time it says so until the visitor opens the chat,
// so one who was away finds out. It reports a call that waits only while its answer is still coming, as the alert does.

import { useState } from 'react';
import { useModuleCopy } from '../../ModuleCopyContext.ts';
import type { ToolActivity } from '../../useAiChat.ts';
import type { ModuleChat } from './useModuleChat.ts';

export interface ApprovalNoteProps {
  chat: Pick<ModuleChat, 'busy' | 'turns'>;
  // A plain name for each tool, as the card shows it.
  labels?: Record<string, string>;
  // Whether the chat is open. The note shows nothing while it is, since the card is in view there.
  open: boolean;
  // Opens the chat, with the card in view.
  onOpen: () => void;
  // Where the note stands: over the floating button of a popup, or in the page's corner for a panel, whose button the
  // site places in its own header.
  place: 'popup' | 'corner';
  // Whether this page took back a conversation an earlier page kept, whose expired cards the visitor already saw when
  // the page opened.
  restored?: boolean;
}

export type ApprovalNoteState = 'waiting' | 'expired';

export interface ApprovalNoteShown {
  state: ApprovalNoteState;
  activity: ToolActivity;
}

// The calls of the last turn: a card that waits for the visitor is drawn while its answer is still coming, and a card
// that expired stays in the turn once the answer went on.
const callsOf = (chat: Pick<ModuleChat, 'turns'>): ToolActivity[] => chat.turns.at(-1)?.tools ?? [];

// The call the note reports, or null while it reports none: the first call that waits for the visitor, and otherwise
// one that was not answered in time and that the visitor has not seen since, which `seen` holds by the call's id.
export function noteShown(chat: Pick<ModuleChat, 'busy' | 'turns'>,
  seen: ReadonlySet<string>): ApprovalNoteShown | null {
  const calls = callsOf(chat);
  const waiting = chat.busy
    ? calls.find(({ approval, decide }) => approval?.status === 'pending' && decide)
    : undefined;
  if (waiting) {
    return { state: 'waiting', activity: waiting };
  }
  const expired = calls.find(({ approval, call }) => approval?.status === 'expired' && !seen.has(call.id));
  return expired ? { state: 'expired', activity: expired } : null;
}

// The calls the note no longer reports, once the visitor opened the chat: the expiry of a card is news until then. It
// gives back the set it was given when it holds every expiry of the turn, so the note does not draw again for nothing.
export function seenWith(seen: ReadonlySet<string>, chat: Pick<ModuleChat, 'turns'>): ReadonlySet<string> {
  const expired = callsOf(chat).filter(({ approval }) => approval?.status === 'expired');
  if (expired.every(({ call }) => seen.has(call.id))) {
    return seen;
  }
  const next = new Set(seen);
  for (const { call } of expired) {
    next.add(call.id);
  }
  return next;
}

// The name the note gives an action: the site's label or the tool's title. A tool the site gives neither shows no
// name, since its own name such as `place_order` says nothing to a visitor; the card and the alert name it.
function noteLabel(activity: ToolActivity, labels?: Record<string, string>): string | undefined {
  const label = labels?.[activity.call.name] ?? activity.approval?.title;
  return label?.trim() ? label : undefined;
}

export function ApprovalNote({ chat, labels, open, onOpen, place, restored }: ApprovalNoteProps) {
  const { moduleMessages: copy } = useModuleCopy();
  // A conversation the page took back can carry a card that expired before the note drew, and the visitor saw the page
  // open with it, so it is no news. A card that expires while the note is on the page is, until the visitor opens the
  // chat.
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => (restored ? seenWith(new Set(), chat) : new Set()));
  // The visitor opened the chat: what it shows is no news, and the note keeps nothing for when they close it again. A
  // state drawn from the props changes while drawing, as React tells a component to do, so the note needs no effect
  // and no second render.
  if (open) {
    const opened = seenWith(seen, chat);
    if (opened !== seen) {
      setSeen(opened);
    }
  }
  const shown = open ? null : noteShown(chat, seen);
  if (!shown) {
    return null;
  }
  const label = noteLabel(shown.activity, labels);
  return (
    <div className="aic-waiting" data-state={shown.state} data-place={place} dir={copy.dir}>
      <p className="aic-waiting-title">{shown.state === 'waiting' ? copy.approvalWaiting : copy.approvalExpired}</p>
      {label ? <p className="aic-waiting-action">{label}</p> : null}
      <button type="button" className="aic-waiting-open" onClick={onOpen}>{copy.openChat}</button>
    </div>
  );
}
