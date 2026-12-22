// Which answer a request's address gets. The path is cut from the address by hand, since `new URL` throws on an
// address such as `//`, which would end the server's process.
export function routeOf(url = '/') {
  const path = url.split('?')[0];
  if (path === '/api/mcp') {
    return 'mcp';
  }
  return path === '/' || path === '/index.html' ? 'page' : null;
}
