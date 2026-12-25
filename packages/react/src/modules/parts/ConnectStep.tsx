// A module's connection step with the web accounts: the wallet's step of ConnectNote, with the sign ins
// under it in the same card while the wallet is missing, or the step of a sign in in progress in its place. On a site
// with a site key, the step asks the gateway whether the site gives free answers, and the empty conversation says the
// first questions are answered for free only once it confirmed them; once the free answers ended, the invitation to
// sign in takes the step's place (FreeAnswers.tsx).

import { useEffect } from 'react';
import { useAiConnect } from '../../AiConnectProvider.tsx';
import { WebSignIns, WebSigningIn } from '../../WebAccountStep.tsx';
import { ConnectNote } from './ConnectNote.tsx';
import { answersFree, freeConfirmed, freeEnded, FreeIntro, FreeInvitation } from './FreeAnswers.tsx';

export function ConnectStep({ pending, compact = false }: { pending: boolean; compact?: boolean }) {
  const { client, state } = useAiConnect();
  // The ask is made here rather than where the line shows, so that the line is never what decides whether the gateway
  // is asked (#984): on a site that refuses, nothing is promised and the invitation explains instead.
  useEffect(() => {
    client.confirmFreeAnswers();
  }, [client]);
  if (state.status === 'signingIn') {
    return <WebSigningIn account={state.account} placement="note" />;
  }
  if (state.status !== 'noWallet') {
    return <ConnectNote pending={pending} compact={compact} />;
  }
  if (freeEnded(state)) {
    return <FreeInvitation first />;
  }
  if (answersFree(state) && freeConfirmed(state)) {
    return pending ? null : <FreeIntro />;
  }
  return (
    <div className="aic-connect-card">
      <ConnectNote pending={pending} compact={compact} />
      <WebSignIns placement="note" />
    </div>
  );
}
