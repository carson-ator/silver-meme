// RocketBall relay: pairs a host and a guest by 4-letter party code and forwards their messages.
// Runs on the Cloudflare Workers FREE plan (one Durable Object per party code).

export class Room {
  constructor() {
    this.host = null;
    this.guest = null;
  }

  // ---- automatic matchmaking: one shared room acts as the waiting queue ----
  matchmake() {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    if (!this.queue) this.queue = new Set();
    const q = this.queue;
    const count = () => { for (const w of q) { try { w.send("Q" + q.size); } catch (_) {} } };
    q.add(server);
    const tryMatch = () => {
      while (q.size >= 2) {
        const [a, b] = [...q];
        q.delete(a); q.delete(b);
        let code = "";
        for (let i = 0; i < 4; i++) code += "ABCDEFGHJKLMNPQRSTUVWXYZ"[Math.floor(Math.random() * 24)];
        try { a.send("Mh" + code); a.close(1000, "matched"); } catch (_) {}
        try { b.send("Mj" + code); b.close(1000, "matched"); } catch (_) {}
      }
    };
    tryMatch();
    count();
    server.addEventListener("message", () => {});            // pings
    const gone = () => { if (q.delete(server)) count(); };
    server.addEventListener("close", gone);
    server.addEventListener("error", gone);
    return new Response(null, { status: 101, webSocket: client });
  }

  async fetch(request) {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("RocketBall relay is running.", { status: 200 });
    }
    const params = new URL(request.url).searchParams;
    if (params.get("mm")) return this.matchmake();
    const role = params.get("role") === "host" ? "host" : "guest";
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();

    const reject = (reason) => {
      try { server.send("X" + reason); server.close(1000, reason); } catch (_) {}
      return new Response(null, { status: 101, webSocket: client });
    };

    if (role === "host") {
      if (this.host) return reject("taken");
      this.host = server;
      server.send("H");
    } else {
      if (!this.host) return reject("nohost");
      if (this.guest) return reject("full");
      this.guest = server;
      server.send("J");
      this.host.send("J");
    }

    server.addEventListener("message", (e) => {
      const d = e.data;
      if (typeof d !== "string" || d.length < 2) return;      // "P" pings etc.
      const k = d[0];
      if (k !== "c" && k !== "s") return;
      const peer = role === "host" ? this.guest : this.host;
      if (peer) { try { peer.send(d); } catch (_) {} }
    });

    const gone = () => {
      if (role === "host") {
        if (this.host !== server) return;
        this.host = null;
        const g = this.guest; this.guest = null;
        if (g) { try { g.send("Xgone"); g.close(1000, "host left"); } catch (_) {} }
      } else {
        if (this.guest !== server) return;
        this.guest = null;
        if (this.host) { try { this.host.send("Xgone"); } catch (_) {} }
      }
    };
    server.addEventListener("close", gone);
    server.addEventListener("error", gone);

    return new Response(null, { status: 101, webSocket: client });
  }
}

// ---------------------------------------------------------------------
// Lobby: ONE shared hibernating room. Every open game connects here so we can
// show "players online", run matchmaking queues, and hand out party codes.
// Uses the WebSocket Hibernation API, so idle players cost (almost) nothing.
// ---------------------------------------------------------------------
export class Lobby {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    try { state.setWebSocketAutoResponse(new WebSocketRequestResponsePair("P", "p")); } catch (_) {}
  }

  async fetch(request) {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.state.acceptWebSocket(server);
    server.serializeAttachment({ q: 0 });
    this.broadcast();
    return new Response(null, { status: 101, webSocket: client });
  }

  info(except) {
    const c = [0, 0, 0, 0];
    let n = 0;
    for (const w of this.state.getWebSockets()) {
      if (w === except) continue;
      n++;
      const a = w.deserializeAttachment() || {};
      if (a.q) c[a.q]++;
    }
    return "N" + n + "," + c[1] + "," + c[2] + "," + c[3];
  }

  broadcast(except) {
    const m = this.info(except);
    for (const w of this.state.getWebSockets()) {
      if (w === except) continue;
      try { w.send(m); } catch (_) {}
    }
  }

  async webSocketMessage(ws, msg) {
    if (typeof msg !== "string" || !msg) return;
    const k = msg[0];
    if (k === "F") {                       // F<size>|<playerId>|<name>|<rating>
      const [s, pid, name, elo] = msg.slice(1).split("|");
      const size = Math.min(3, Math.max(1, parseInt(s) || 1));
      ws.serializeAttachment({
        q: size, pid: (pid || "").slice(0, 24), name: (name || "Player").slice(0, 14),
        elo: parseInt(elo) || 1000, t: Date.now(),
      });
      await this.tryMatch(size);
      this.broadcast();
    } else if (k === "C") {                // cancel search
      const a = ws.deserializeAttachment() || {};
      a.q = 0;
      ws.serializeAttachment(a);
      this.broadcast();
    } else if (k === "?") {
      ws.send(this.info());
    }
  }

  async tryMatch(size) {
    const waiting = [];
    for (const w of this.state.getWebSockets()) {
      const a = w.deserializeAttachment() || {};
      if (a.q === size) waiting.push({ w, a });
    }
    waiting.sort((x, y) => x.a.t - y.a.t);
    for (let i = 0; i < waiting.length; i++) {
      for (let j = i + 1; j < waiting.length; j++) {
        const A = waiting[i], B = waiting[j];
        if (A.done || B.done || (A.a.pid && A.a.pid === B.a.pid)) continue;
        A.done = B.done = true;
        let code = "";
        for (let n = 0; n < 4; n++) code += "ABCDEFGHJKLMNPQRSTUVWXYZ"[Math.floor(Math.random() * 24)];
        let mid = "";
        for (let n = 0; n < 12; n++) mid += "abcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(Math.random() * 36)];
        try {
          await this.env.RANKS.get(this.env.RANKS.idFromName("global")).fetch("https://ranks/api/newmatch", {
            method: "POST", body: JSON.stringify({ mid, a: A.a.pid, b: B.a.pid }),
          });
        } catch (_) {}
        A.a.q = 0; B.a.q = 0;
        A.w.serializeAttachment(A.a); B.w.serializeAttachment(B.a);
        try { A.w.send("Mh" + code + "|" + mid + "|" + B.a.name + "|" + B.a.elo + "|" + size); } catch (_) {}
        try { B.w.send("Mj" + code + "|" + mid + "|" + A.a.name + "|" + A.a.elo + "|" + size); } catch (_) {}
      }
    }
  }

  webSocketClose(ws, code) {
    try { ws.close(code && code !== 1005 && code !== 1006 ? code : 1000, "bye"); } catch (_) {}
    this.broadcast(ws);
  }
  webSocketError(ws) { this.broadcast(ws); }
}

// ---------------------------------------------------------------------
// Ranks: Elo ratings. A result only counts when BOTH players of a
// matchmade game report the same score.
// ---------------------------------------------------------------------
export class Ranks {
  constructor(state, env) { this.st = state.storage; this.env = env || {}; }

  async player(id) {
    return (await this.st.get("p:" + id)) || { id, name: "Player", elo: 1000, w: 0, l: 0 };
  }
  tier(e) {
    return e >= 1900 ? "Grand Champion" : e >= 1700 ? "Champion" : e >= 1500 ? "Diamond"
      : e >= 1300 ? "Platinum" : e >= 1100 ? "Gold" : e >= 900 ? "Silver" : "Bronze";
  }
  json(o, status) { return new Response(JSON.stringify(o), { status: status || 200, headers: { "content-type": "application/json" } }); }
  cleanName(n) { return String(n || "Player").replace(/[<>&"']/g, "").trim().slice(0, 14) || "Player"; }

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === "/api/newmatch" && request.method === "POST") {
      const b = await request.json();
      if (b.mid && b.a && b.b) await this.st.put("m:" + b.mid, { a: b.a, b: b.b, t: Date.now(), ra: null, rb: null, done: 0 });
      return this.json({ ok: 1 });
    }
    if (path === "/api/me") {
      const id = (url.searchParams.get("id") || "").slice(0, 24);
      if (!id) return this.json({ error: "id" }, 400);
      const p = await this.player(id);
      const nm = url.searchParams.get("name");
      if (nm && p.w + p.l === 0) { p.name = this.cleanName(nm); await this.st.put("p:" + id, p); }
      let rank = 1;
      const all = await this.st.list({ prefix: "p:" });
      for (const q of all.values()) if (q.id !== id && q.w + q.l > 0 && q.elo > p.elo) rank++;
      return this.json({ elo: p.elo, w: p.w, l: p.l, tier: this.tier(p.elo), rank: p.w + p.l > 0 ? rank : 0 });
    }
    if (path === "/api/lb") {
      const all = [...(await this.st.list({ prefix: "p:" })).values()].filter((p) => p.w + p.l > 0);
      const by = url.searchParams.get("by") === "w" ? "w" : "e";
      all.sort((x, y) => (by === "w" ? (y.w - x.w) || (y.elo - x.elo) : (y.elo - x.elo)));
      return this.json(all.slice(0, 25).map((p) => ({ n: p.name, e: p.elo, w: p.w, l: p.l, t: this.tier(p.elo) })));
    }
    if (path === "/api/result" && request.method === "POST") {
      let b;
      try { b = await request.json(); } catch (_) { return this.json({ error: "json" }, 400); }
      const m = await this.st.get("m:" + b.mid);
      const mine = Number(b.mine), theirs = Number(b.theirs);
      if (!m || m.done || !(b.pid === m.a || b.pid === m.b)) return this.json({ error: "no match" }, 404);
      if (Date.now() - m.t > 2 * 3600 * 1000 || !(mine >= 0 && mine <= 30 && theirs >= 0 && theirs <= 30)) return this.json({ error: "bad" }, 400);
      const me = await this.player(b.pid);
      me.name = this.cleanName(b.name);
      await this.st.put("p:" + b.pid, me);
      const isA = b.pid === m.a;
      m[isA ? "ra" : "rb"] = [mine, theirs];
      if (!m.ra || !m.rb) { await this.st.put("m:" + b.mid, m); return this.json({ pending: 1 }); }
      m.done = 1;
      const agree = m.ra[0] === m.rb[1] && m.ra[1] === m.rb[0] && m.ra[0] !== m.ra[1];
      if (agree) {
        const A = await this.player(m.a), B = await this.player(m.b);
        const aWon = m.ra[0] > m.ra[1];
        const K = 32;
        const ea = 1 / (1 + Math.pow(10, (B.elo - A.elo) / 400));
        const da = Math.round(K * ((aWon ? 1 : 0) - ea));
        A.elo += da; B.elo -= da;
        if (aWon) { A.w++; B.l++; } else { B.w++; A.l++; }
        await this.st.put("p:" + m.a, A);
        await this.st.put("p:" + m.b, B);
        await this.st.put("m:" + b.mid, m);
        const mineP = isA ? A : B;
        return this.json({ done: 1, elo: mineP.elo, delta: isA ? da : -da });
      }
      await this.st.put("m:" + b.mid, m);
      return this.json({ done: 2 });
    }

    // ---------- announcements (admin posts a message, players see it in game) ----------
    if (path === "/api/news") {
      const all = [...(await this.st.list({ prefix: "n:", reverse: true, limit: 5 })).values()];
      return this.json(all.map((x) => ({ t: x.t, text: x.text })));
    }
    if (path.startsWith("/api/admin/")) {
      const key = this.env.ADMIN_KEY, got = request.headers.get("x-admin-key") || "";
      if (!key || String(key).length < 8) return this.json({ error: "ADMIN_KEY is not set on the Worker (Settings > Variables and Secrets)." }, 503);
      if (got !== key) return this.json({ error: "Wrong admin key." }, 401);
      if (path === "/api/admin/post" && request.method === "POST") {
        const b = await request.json().catch(() => ({}));
        const text = String(b.text || "").trim().slice(0, 300);
        if (!text) return this.json({ error: "Write a message first." }, 400);
        const t = Date.now();
        await this.st.put("n:" + String(t).padStart(15, "0"), { t, text });
        return this.json({ ok: 1 });
      }
      return this.json({ error: "not found" }, 404);
    }
    return this.json({ error: "not found" }, 404);
  }
}

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Access-Control-Allow-Headers": "content-type,x-admin-key" };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { headers: CORS });
    if (url.pathname.startsWith("/api/")) {
      if (url.pathname === "/api/newmatch") return new Response("no", { status: 403 });   // internal only
      const r = await env.RANKS.get(env.RANKS.idFromName("global")).fetch(request);
      const h = new Headers(r.headers);
      for (const k in CORS) h.set(k, CORS[k]);
      return new Response(r.body, { status: r.status, headers: h });
    }
    const up = request.headers.get("Upgrade") === "websocket";
    if (up && url.searchParams.get("lobby")) return env.LOBBY.get(env.LOBBY.idFromName("global")).fetch(request);
    if (up && url.searchParams.get("mm")) return env.ROOM.get(env.ROOM.idFromName("__matchmaking__")).fetch(request);   // old clients
    const code = (url.searchParams.get("code") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
    if (up && code.length === 4) return env.ROOM.get(env.ROOM.idFromName(code)).fetch(request);
    if (env.ASSETS && (url.pathname === "/version.json" || url.pathname === "/download")) {
      // version check (readable from a downloaded copy of the game) + one-tap file download
      const dl = url.pathname === "/download";
      const r = await env.ASSETS.fetch(new Request(url.origin + (dl ? "/" : "/version.json")));
      const h = new Headers(r.headers);
      for (const k in CORS) h.set(k, CORS[k]);
      h.set("cache-control", "no-store");
      if (dl) { h.set("content-type", "text/html; charset=utf-8"); h.set("content-disposition", 'attachment; filename="RocketBall.html"'); }
      return new Response(r.body, { status: r.status, headers: h });
    }
    if (env.ASSETS) return env.ASSETS.fetch(request);                                      // the game itself
    return new Response("RocketBall relay is running.", { status: 200 });
  },
};
