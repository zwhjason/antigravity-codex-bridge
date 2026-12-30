
/**
 * Watches a running task and calls stop(reason) once when it runs too long, goes quiet too
 * long, or runs the same command over and over (an agent going in circles).
 * Call touch() on any activity and command(cmd) for each command it runs.
 */
export function watchdog(stop) {
  const lim = { totalMin: 10, idleMin: 3, repeat: 8 };
  let last = Date.now();
  let stopped = null;
  const counts = new Map();
  const fire = (reason, detail) => {
    if (stopped) return;
    stopped = { reason, detail, limits: lim };
    try { stop(stopped); } catch { /* best effort */ }
  };
  const total = setTimeout(() => fire('time', `it ran for ${lim.totalMin} minutes, the time limit for one task`), lim.totalMin * 60000);
  const idleMs = lim.idleMin * 60000;
  const quiet = setInterval(() => { if (Date.now() - last > idleMs) fire('idle', `nothing happened for ${lim.idleMin} minutes`); }, Math.min(30000, Math.max(250, idleMs / 4)));
  return {
    touch() { last = Date.now(); },
    command(cmd) {
      last = Date.now();
      const key = String(cmd || '').trim();
      if (!key) return;
      const n = (counts.get(key) || 0) + 1;
      counts.set(key, n);
      if (n >= lim.repeat) fire('loop', `it ran the same command ${n} times, which looks like going in circles`);
    },
    get stopped() { return stopped; },
    done() { clearTimeout(total); clearInterval(quiet); },
  };
}
