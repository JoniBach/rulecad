// Who may use a live view (live.mjs, the optimiser's; live-shape.mjs, a flexure being shaped). Both are small web
// servers on this computer, and any web page open in the browser can send requests to them. Two checks keep those pages
// out:
// - The Host the request names must be this computer: 127.0.0.1, localhost or [::1], the address the server was told
//   to listen on, any other written-out address (192.168.1.5, 100.101.102.103, [fd7a::1]), or a name the person asked
//   for (allowHosts). A page on someone's site can point its own name at 127.0.0.1 (DNS rebinding) and then read the
//   view as if it were its own; its requests still carry its own name as the Host, and are refused. A written-out
//   address can't be pointed anywhere, so accepting every one is as safe as accepting this computer's own, and it lets
//   in a phone on Tailscale: in Tailscale's userspace mode the machine has no 100.x address of its own, and tailscaled
//   passes the phone's requests to 127.0.0.1 with the Host the phone used.
// - A POST (the stop button) that says which page sent it (Origin) must come from the view's own page: the Origin must
//   be http:// and the Host. A page on any other site that posts here names its own site, and is refused.
// - No other page may show the view inside itself (a frame): a page that frames it, nearly invisible, under a button of
//   its own gets the person's click on the view's stop button, which then comes from the view's own page. Every answer
//   says it may not be framed.
// The port is not checked: the name is what a page can't fake, and a view reached through a forwarded port (ssh -L
// 9000:localhost:8090) arrives with another port in its Host.
// The two servers a picture is taken from (picture-servers.mjs) run the same checks, for the few seconds they are up,
// and tell a refused request what they are in words of their own (says).
import net from 'node:net';

const LOCAL = ['127.0.0.1', 'localhost', '::1'];

/**
 * The name in a Host header, without its port or an IPv6 address's brackets, in lower case ('' if there is none).
 * @param {string | undefined} host
 * @returns {string}
 */
export function hostName(host) {
  const h = String(host ?? '')
    .trim()
    .toLowerCase();
  if (h.startsWith('[')) return h.slice(1, h.indexOf(']') < 0 ? undefined : h.indexOf(']'));
  const name = h.split(':').length === 2 ? h.slice(0, h.lastIndexOf(':')) : h;
  return name.endsWith('.') ? name.slice(0, -1) : name;
}

// What a refused request is told, unless the server gives words of its own (says): a live view's person can ask for
// another name, and its page has a stop button
const LIVE_VIEW = {
  host: (given) =>
    `This live view answers only to this computer's own names and addresses, not "${given}". ` +
    'To open it by another name (a Tailscale name, say), give that name with --allow-host.\n',
  post: 'Only the live view itself can stop the run: this request came from another page.\n',
};

/**
 * Makes the check a live view's server runs on each request. It answers a refused request itself (421 for a Host
 * that isn't this computer's, 403 for another page's POST) and says whether to go on. Every answer refuses to be shown
 * in another page's frame.
 * @param {{ host?: string, allowHosts?: string[], says?: { host: (given: string) => string, post: string } }} [o]
 *   host: the address the server listens on; allowHosts: more names to accept, such as a Tailscale MagicDNS name
 *   (my-laptop); says: what a refused request is told, for a server that is not a live view (host: for a Host that
 *   isn't this computer's, given the Host it named; post: for another page's POST), each ending in a new line
 * @returns {(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => boolean} true when
 *   the request may go on
 */
export function liveGuard({ host, allowHosts = [], says = LIVE_VIEW } = {}) {
  const names = new Set([...LOCAL, ...[host, ...allowHosts].filter(Boolean).map(hostName)]);
  const accepted = (name) => names.has(name) || net.isIP(name) !== 0;
  return (req, res) => {
    res.setHeader('content-security-policy', "frame-ancestors 'none'");
    res.setHeader('x-frame-options', 'DENY');
    const given = req.headers.host;
    if (!given || !accepted(hostName(given))) {
      res.writeHead(421, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(says.host(given ?? ''));
      return false;
    }
    const origin = req.headers.origin;
    if (req.method === 'POST' && origin !== undefined && origin.toLowerCase() !== `http://${given.toLowerCase()}`) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(says.post);
      return false;
    }
    return true;
  };
}
