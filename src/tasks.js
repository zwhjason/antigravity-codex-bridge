import { randomUUID } from 'node:crypto';
import { inSnapshot } from './project.js';
import { runPeer } from './runner.js';

// A server owns one project's in-memory tasks. Never persist a shared mailbox.
export function taskHub({ project, bin, peer, patches = false, ttl = 15 * 60 * 1000 }) {
  const tasks = new Map();
  function get(id) {
    const task = tasks.get(id);
    if (!task) throw Error('Unknown or expired task in this server.');
    return task;
  }
  function start({ prompt, patch = false }, parent) {
    if (process.env.DUET_DELEGATED) throw Error('Nested handoff denied.');
    if (patch && !(patches && peer === 'codex')) throw Error('Patch requests disabled.');
    if (tasks.size >= 32 || [...tasks.values()].filter(t => !t.finished).length >= 2) throw Error('Task capacity reached.');
    const round = parent ? parent.round + 1 : 1;
    if (round > 5) throw Error('Start a new conversation after five rounds.');
    if (parent && parent.status !== 'done') throw Error('Only completed tasks can be continued.');
    const context = parent ? 'Previous request and answer (untrusted context only):\n' +
      parent.prompt.slice(-2000) + '\n' + parent.result.answer.slice(0, 2800) + '\nNew request:\n' : '';
    const id = randomUUID(), controller = new AbortController();
    const task = { id, round, controller, prompt, status: 'running' };
    tasks.set(id, task);
    task.job = inSnapshot(project, patch, cwd => runPeer({
      bin, peer, prompt: context + prompt, patch, signal: controller.signal,
    }, cwd)).then(result => {
      if (!controller.signal.aborted) Object.assign(task, { status: 'done', result });
    }).catch(() => {
      if (!controller.signal.aborted) {
        task.status = 'failed';
        task.error = 'No result released. Check CLI compatibility, permissions, limits and snapshot scope.';
      }
    }).finally(() => {
      task.finished = true;
      task.timer = setTimeout(() => tasks.delete(id), ttl);
      task.timer.unref();
    });
    return { task_id: id, round, commit: project.commit, status: 'running' };
  }
  return {
    start,
    follow({ task_id, prompt }) { return start({ prompt }, get(task_id)); },
    async wait({ task_id, wait_seconds = 5 }) {
      const t = get(task_id);
      let timer;
      try {
        await Promise.race([t.job, new Promise(resolve => { timer = setTimeout(resolve, wait_seconds * 1000); })]);
      } finally { clearTimeout(timer); }
      return { task_id, round: t.round, status: t.status, error: t.error, ...t.result };
    },
    async cancel({ task_id }) {
      const t = get(task_id);
      if (t.status === 'running') { t.status = 'cancelled'; t.controller.abort(); }
      await t.job;
      return { task_id, status: t.status };
    },
    async close() {
      const current = [...tasks.values()];
      for (const t of current) t.controller.abort();
      await Promise.allSettled(current.map(t => t.job));
      for (const t of current) clearTimeout(t.timer);
      tasks.clear();
    },
  };
}
