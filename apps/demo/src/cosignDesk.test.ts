import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decide, openRequest, waitingRequests, withdraw } from '../server/approval/cosignDesk.ts';

const open = (name = 'delete_order') =>
  openRequest('alice', { name, arguments: { order: 1 } }, Date.now() + 60_000).id;

test('two approvals at once run the action once', async () => {
  const id = open();
  const settled = await Promise.allSettled([decide(id, 'approve', 'bob'), decide(id, 'approve', 'carol')]);
  assert.deepEqual(settled.map((one) => one.status), ['fulfilled', 'rejected']);
});

test('a withdrawal or a refusal during an approval is rejected', async () => {
  const id = open();
  const approval = decide(id, 'approve', 'bob');
  assert.throws(() => withdraw('alice', id), /cannot be withdrawn/);
  await assert.rejects(decide(id, 'refuse', 'carol'), /no longer waits/);
  await approval;
});

test('a request whose action fails waits again', async () => {
  const id = open('no_such_action');
  await assert.rejects(decide(id, 'approve', 'bob'), /no action/);
  assert.ok(waitingRequests('bob').some((entry) => entry.id === id));
  withdraw('alice', id);
});
