// Web bridge: carries the HTTP requests of the laptop to the web server in the firmware.
//
// Each request is a TCP connection to port 80 of the emulated ESP32. The answer goes back in
// pieces, so the event stream of the web UI works too.

const HTTP_PORT = 80;
const EVENT = { data: 2, close: 3 };
const HEADER_END = "\r\n\r\n";

const encoder = new TextEncoder();
const latin1 = new TextDecoder("latin1");

const concat = (a, b) => {
  const joined = new Uint8Array(a.length + b.length);
  joined.set(a);
  joined.set(b, a.length);
  return joined;
};

/** Position just after `text` in `bytes`, or -1. */
function endOf(bytes, text) {
  const index = latin1.decode(bytes).indexOf(text);
  return index < 0 ? -1 : index + text.length;
}

/** Reads one HTTP answer from the bytes of a connection. */
class ResponseReader {
  constructor(onHead, onBody, onEnd) {
    Object.assign(this, { onHead, onBody, onEnd });
    this.buffer = new Uint8Array();
    this.headers = null;
    this.ended = false;
  }

  push(bytes) {
    this.buffer = concat(this.buffer, bytes);
    if (!this.headers && !this.readHead()) return;
    if (this.chunked) this.readChunks();
    else this.readPlain();
  }

  readHead() {
    const end = endOf(this.buffer, HEADER_END);
    if (end < 0) return false;
    const [statusLine, ...lines] = latin1.decode(this.buffer.subarray(0, end - HEADER_END.length)).split("\r\n");
    this.headers = lines.map((line) => {
      const colon = line.indexOf(":");
      return [line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim()];
    });
    const header = Object.fromEntries(this.headers);
    this.chunked = header["transfer-encoding"] === "chunked";
    this.remaining = Number(header["content-length"] ?? Infinity);
    this.buffer = this.buffer.slice(end);
    this.onHead(Number(statusLine.split(" ")[1]), this.headers);
    return true;
  }

  readPlain() {
    const piece = this.buffer.slice(0, this.remaining);
    this.buffer = new Uint8Array();
    this.remaining -= piece.length;
    if (piece.length) this.onBody(piece);
    if (this.remaining === 0) this.end();
  }

  readChunks() {
    while (!this.ended) {
      const start = endOf(this.buffer, "\r\n");
      if (start < 0) return;
      const size = parseInt(latin1.decode(this.buffer.subarray(0, start)), 16);
      if (this.buffer.length < start + size + 2) return;
      if (size > 0) this.onBody(this.buffer.slice(start, start + size));
      this.buffer = this.buffer.slice(start + size + 2);
      if (size === 0) this.end();
    }
  }

  end() {
    if (this.ended) return;
    this.ended = true;
    this.onEnd();
  }
}

export class WebBridge {
  constructor(emulator) {
    this.emulator = emulator;
    this.connections = new Map();
    this.cookies = new Map(); // The browser does not store cookies from a service worker
    emulator.net_enable(true);
  }

  /**
   * @param {{ method: string, path: string, headers: [string, string][], body: Uint8Array }} request
   * @param {(message: object) => void} post gets { status, headers }, { body } and { end }
   * @returns {() => void} closes the connection
   */
  request({ method, path, headers, body }, post) {
    const id = this.emulator.net_tcp_connect(HTTP_PORT);
    this.emulator.net_tcp_opened(id, true);
    const reader = new ResponseReader(
      (status, answerHeaders) => {
        this.storeCookies(answerHeaders);
        post({ status, headers: answerHeaders });
      },
      (piece) => post({ body: piece }),
      () => {
        this.close(id);
        post({ end: true });
      },
    );
    this.connections.set(id, reader);

    const lines = [
      `${method} ${path} HTTP/1.1`,
      "Host: 192.168.4.2",
      "Connection: close",
      ...headers.map(([name, value]) => `${name}: ${value}`),
      ...(this.cookies.size ? [`Cookie: ${[...this.cookies].map((pair) => pair.join("=")).join("; ")}`] : []),
      ...(body.length || method === "POST" ? [`Content-Length: ${body.length}`] : []),
    ];
    this.emulator.net_tcp_send(id, concat(encoder.encode(lines.join("\r\n") + HEADER_END), body));
    return () => this.close(id);
  }

  close(id) {
    if (this.connections.delete(id)) this.emulator.net_tcp_close(id, false);
  }

  storeCookies(headers) {
    for (const [name, value] of headers) {
      if (name !== "set-cookie") continue;
      const [pair, ...attributes] = value.split(";").map((part) => part.trim());
      const [key, content] = pair.split("=");
      if (attributes.some((attribute) => attribute.toLowerCase() === "max-age=0")) this.cookies.delete(key);
      else this.cookies.set(key, content);
    }
  }

  /** Hands the network events of the emulator to the open connections. */
  poll() {
    const events = this.emulator.net_event_drain();
    const view = new DataView(events.buffer, events.byteOffset, events.byteLength);
    for (let at = 0; at < events.length;) {
      const length = view.getUint32(at, true);
      const type = events[at + 4];
      const reader = this.connections.get(length >= 5 ? view.getUint32(at + 5, true) : -1);
      if (reader && type === EVENT.data) reader.push(events.slice(at + 9, at + 4 + length));
      if (reader && type === EVENT.close) reader.end();
      at += 4 + length;
    }
  }
}
