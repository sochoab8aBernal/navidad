// Local stand-in for the Upstash Redis REST API, used only by the concurrency test.
// Plain GETs answer with data up to 300 ms old half of the time (like a lagging
// read replica) and every request gets random network latency.
import http from "node:http";

const port = Number(process.env.MOCK_PORT ?? 8079);
const store = new Map();
const history = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const latency = () => sleep(2 + Math.random() * 30);

function read(key) {
  const entry = store.get(key);
  if (!entry) return null;
  if (entry.expiresAt && entry.expiresAt < Date.now()) {
    store.delete(key);
    return null;
  }
  return entry.value;
}

function write(key, value, px) {
  store.set(key, { value, expiresAt: px ? Date.now() + px : null });
  const list = history.get(key) ?? [];
  list.push({ at: Date.now(), value });
  history.set(key, list.slice(-50));
}

function remove(key) {
  const existed = read(key) !== null;
  store.delete(key);
  const list = history.get(key) ?? [];
  list.push({ at: Date.now(), value: null });
  history.set(key, list.slice(-50));
  return existed ? 1 : 0;
}

function staleRead(key) {
  if (Math.random() < 0.5) return read(key);
  const cutoff = Date.now() - 300;
  const list = history.get(key) ?? [];
  let value = null;
  for (const h of list) if (h.at <= cutoff) value = h.value;
  return value;
}

function run(cmd) {
  const [name, ...args] = cmd;
  switch (String(name).toLowerCase()) {
    case "get":
      return staleRead(args[0]);
    case "set": {
      const [key, value, ...opts] = args;
      const lower = opts.map((o) => String(o).toLowerCase());
      let px = null;
      const pxAt = lower.indexOf("px");
      if (pxAt >= 0) px = Number(opts[pxAt + 1]);
      const exAt = lower.indexOf("ex");
      if (exAt >= 0) px = Number(opts[exAt + 1]) * 1000;
      if (lower.includes("nx") && read(key) !== null) return null;
      write(key, String(value), px);
      return "OK";
    }
    case "del":
      return args.reduce((n, k) => n + remove(k), 0);
    case "eval": {
      const [script, numKeys, ...rest] = args;
      const keys = rest.slice(0, Number(numKeys));
      const argv = rest.slice(Number(numKeys));
      if (script.includes("ARGV[2]")) {
        if ((read(keys[0]) ?? "") !== argv[0]) return 0;
        write(keys[0], argv[1]);
        return 1;
      }
      if (script.includes("DEL")) {
        if (read(keys[0]) !== argv[0]) return 0;
        return remove(keys[0]);
      }
      return read(keys[0]);
    }
    default:
      throw new Error(`Unsupported command ${name}`);
  }
}

const encode = (v) => (typeof v === "string" && v !== "OK" ? Buffer.from(v).toString("base64") : v);

http
  .createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", async () => {
      await latency();
      let status = 200;
      let payload;
      const base64 = req.headers["upstash-encoding"] === "base64";
      try {
        const parsed = JSON.parse(body);
        if (Array.isArray(parsed[0])) {
          payload = parsed.map((cmd) => {
            try {
              const result = run(cmd);
              return { result: base64 ? encode(result) : result };
            } catch (err) {
              return { error: err.message };
            }
          });
        } else {
          const result = run(parsed);
          payload = { result: base64 ? encode(result) : result };
        }
      } catch (err) {
        status = 400;
        payload = { error: err.message };
      }
      await latency();
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(payload));
    });
  })
  .listen(port, () => console.log(`mock upstash on ${port}`));
