import assert from 'node:assert/strict';
import { test } from 'node:test';
import { routeOf } from './routes.mjs';

test('the page and the MCP server are found, with or without a query', () => {
  assert.equal(routeOf('/'), 'page');
  assert.equal(routeOf('/index.html?x=1'), 'page');
  assert.equal(routeOf('/api/mcp'), 'mcp');
});

test('any other address is not found, and a malformed one does not throw', () => {
  for (const url of ['//', '//[', '/nothing.js', 'http://[']) {
    assert.equal(routeOf(url), null);
  }
});
