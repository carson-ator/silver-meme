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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.searchParams.get("mm")) return env.ROOM.get(env.ROOM.idFromName("__matchmaking__")).fetch(request);
    const code = (url.searchParams.get("code") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
    if (code.length !== 4) return new Response("RocketBall relay is running.", { status: 200 });
    return env.ROOM.get(env.ROOM.idFromName(code)).fetch(request);
  },
};
