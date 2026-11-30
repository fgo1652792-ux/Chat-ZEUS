export class StockfishEngine {
  constructor() {
    this.worker = new Worker("/engine/stockfish-19-lite-single.js");
    this.ready = false;
    this.loading = null;
    this.waiters = [];
    this.onInfo = null;
    this.worker.onmessage = (event) => {
      const line = String(event.data ?? "").trim();
      if (!line) return;
      if (line.startsWith("info ")) {
        const depth = Number(line.match(/\bdepth\s+(\d+)/)?.[1] || 0);
        const cp = line.match(/\bscore\s+cp\s+(-?\d+)/)?.[1];
        const mate = line.match(/\bscore\s+mate\s+(-?\d+)/)?.[1];
        if (depth) this.onInfo?.({ depth, score: cp !== undefined ? Number(cp) / 100 : mate !== undefined ? "M" + mate : null, line });
      }
      const match = this.waiters.find((waiter) => waiter.predicate(line));
      if (match) {
        this.waiters = this.waiters.filter((waiter) => waiter !== match);
        clearTimeout(match.timer);
        match.resolve(line);
      }
    };
    this.worker.onerror = () => {
      for (const waiter of this.waiters) {
        clearTimeout(waiter.timer);
        waiter.reject(new Error("تعذّر تشغيل محرك Stockfish في هذا المتصفح."));
      }
      this.waiters = [];
    };
  }

  waitFor(predicate, timeout = 20000) {
    return new Promise((resolve, reject) => {
      const waiter = { predicate, resolve, reject, timer: null };
      waiter.timer = setTimeout(() => {
        this.waiters = this.waiters.filter((item) => item !== waiter);
        reject(new Error("انتهت مهلة استجابة محرك الشطرنج."));
      }, timeout);
      this.waiters.push(waiter);
    });
  }

  async ensureReady() {
    if (this.ready) return;
    if (this.loading) return this.loading;
    this.loading = (async () => {
      const uci = this.waitFor((line) => line === "uciok");
      this.worker.postMessage("uci");
      await uci;
      const ready = this.waitFor((line) => line === "readyok");
      this.worker.postMessage("setoption name Threads value 1");
      this.worker.postMessage("setoption name Hash value 32");
      this.worker.postMessage("isready");
      await ready;
      this.ready = true;
    })();
    try { await this.loading; } catch (error) { this.loading = null; throw error; }
  }

  async bestMove(fen, options = {}) {
    await this.ensureReady();
    const elo = Math.max(1320, Math.min(3190, Number(options.elo || 1500)));
    const movetime = Math.max(150, Math.min(2500, Number(options.movetime || 500)));
    this.onInfo = options.onInfo || null;
    this.worker.postMessage("setoption name UCI_LimitStrength value true");
    this.worker.postMessage("setoption name UCI_Elo value " + elo);
    const ready = this.waitFor((line) => line === "readyok");
    this.worker.postMessage("isready");
    await ready;
    const result = this.waitFor((line) => line.startsWith("bestmove "), movetime + 15000);
    this.worker.postMessage("position fen " + fen);
    this.worker.postMessage("go movetime " + movetime);
    const line = await result;
    const uci = line.split(/\s+/)[1];
    this.onInfo = null;
    if (!uci || uci === "(none)" || uci === "0000") return null;
    return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q", uci };
  }

  dispose() {
    this.onInfo = null;
    this.worker.terminate();
    this.ready = false;
    this.loading = null;
    this.waiters = [];
  }
}
