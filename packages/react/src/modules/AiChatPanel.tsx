// A chat docked in a side panel at the page's edge. It opens from its own button, placed where the
// site renders the module, or from the site's own button through `open`. The page stays usable
// beside it, and the conversation stays while the panel is closed. The panel docks on the right in
// left to right languages and on the left in right to left ones. On a phone it takes the whole
// screen, the page behind it holds its scroll and the focus stays inside while it is open.

import { useAiConnect } from '../AiConnectProvider.tsx';
import { Launcher } from './Launcher.tsx';
import { ApprovalAlert } from './parts/ApprovalAlert.tsx';
import { ApprovalNote } from './parts/ApprovalNote.tsx';
import { ChatFrame } from './parts/ChatFrame.tsx';
import { moduleClass } from './parts/moduleClass.ts';
import { useModuleChat } from './parts/useModuleChat.ts';
import { useModuleHandle } from './parts/useModuleHandle.ts';
import type { AiModuleProps, AiOverlayProps } from './types.ts';
import { useOverlay } from './useOverlay.ts';

export interface AiChatPanelProps extends AiModuleProps, AiOverlayProps {}

export function AiChatPanel({ ref, ...props }: AiChatPanelProps) {
  const { moduleMessages } = useAiConnect();
  const chat = useModuleChat({ ...props, variant: 'panel' });
  const {
    open, covers, show, close, toggle, layerRef, fieldRef, launcherRef, titleId, layerId, layer,
  } = useOverlay(props, 'phone', { key: chat.keptAs, restored: chat.restored });
  useModuleHandle(ref, chat.ask, show);
  const title = props.title ?? moduleMessages.title;
  return (
    <>
      {props.hideLauncher ? null : (
        <Launcher label={props.launcherLabel ?? title} open={open} controls={layerId} onClick={toggle}
          launcherRef={launcherRef} />
      )}
      <section ref={layerRef} id={layerId} className={moduleClass('panel', props.className)}
        dir={moduleMessages.dir} role="dialog" aria-modal={covers || undefined} aria-labelledby={titleId} tabIndex={-1}
        hidden={!open}>
        <ChatFrame module={props} chat={chat} title={title} titleId={titleId} fieldRef={fieldRef}
          onClose={close} layer={layer} alertOutside={Boolean(props.approval)} />
      </section>
      {/* The panel's button sits where the site places it, so the note stands in the page's corner on its own, and a
          visitor who went back to the page hears a call that waits. */}
      {props.approval ? <ApprovalAlert chat={chat} labels={props.toolLabels} /> : null}
      {props.approval ? (
        <ApprovalNote chat={chat} labels={props.toolLabels} open={open} onOpen={show} place="corner"
          restored={chat.restored} />
      ) : null}
    </>
  );
}
