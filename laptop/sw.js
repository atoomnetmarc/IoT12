// Service worker of the laptop: sends each request of the web UI to the emulated ESP32.
//
// The web UI runs in a frame with the address laptop/<session>/. The page with that session
// answers the request through a MessagePort: { status, headers }, then { body } pieces, then { end }.

const SCOPE = new URL(self.registration.scope).pathname;
const DROPPED_HEADERS = ["content-encoding", "content-length", "transfer-encoding", "connection", "set-cookie"];

const sessionOf = (url) => new URL(url).pathname.slice(SCOPE.length).split("/")[0];

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

/** The session of a request and the path on the device, or null when it is for another server. */
async function route(event) {
  const url = new URL(event.request.url);
  if (url.origin !== location.origin) return null;
  if (url.pathname.startsWith(SCOPE)) {
    const session = sessionOf(url);
    return { session, path: url.pathname.slice(SCOPE.length + session.length) + url.search };
  }
  const client = await self.clients.get(event.clientId);
  return client && { session: sessionOf(client.url), path: url.pathname + url.search };
}

async function openConnection(session, request) {
  const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  return new Promise((resolve) => {
    for (const page of pages) {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = ({ data }) => resolve({ port: port1, head: data });
      page.postMessage({ session, request }, [port2]);
    }
  });
}

function bodyStream(port, compressed) {
  const stream = new ReadableStream({
    start(controller) {
      port.onmessage = ({ data }) => {
        if (data.body) controller.enqueue(data.body);
        if (data.end) controller.close();
      };
    },
    cancel: () => port.postMessage("cancel"),
  });
  return compressed ? stream.pipeThrough(new DecompressionStream("gzip")) : stream;
}

async function respond(event) {
  const target = await route(event);
  if (!target) return fetch(event.request);
  const { method, headers } = event.request;
  const { port, head } = await openConnection(target.session, {
    method,
    path: target.path || "/",
    headers: ["accept", "content-type"].filter((name) => headers.has(name)).map((name) => [name, headers.get(name)]),
    body: new Uint8Array(await event.request.arrayBuffer()),
  });
  if (!head.status) return new Response("The device does not answer", { status: 502 });

  const compressed = head.headers.some(([name, value]) => name === "content-encoding" && value === "gzip");
  const body = bodyStream(port, compressed);
  return new Response(head.status === 204 ? null : body, {
    status: head.status,
    headers: head.headers.filter(([name]) => !DROPPED_HEADERS.includes(name)),
  });
}

self.addEventListener("fetch", (event) => event.respondWith(respond(event)));
