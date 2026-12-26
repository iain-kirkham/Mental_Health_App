import { format } from "date-fns";
import { TaskGoneError, type OldTimerServer, type RunEntry } from "./oldSaves";
import type { RunSave, ServerRun, TimerServer } from "./runSaves";

type Entry = Omit<RunEntry, "startedAt" | "endedAt"> & { startedAt: string; endedAt: string };

/** For tests: an in-memory backend following the same rules as the real one's RunService. */
export class FakeTimerServer implements TimerServer {
  userId: string | null = "user_1";
  /** Each Task's Actual minutes. */
  totals = new Map<number, number>([[1, 10], [2, 0]]);
  /** An entry's id is its position, counting from 1. */
  entries: Entry[] = [];
  runs = new Map<string, ServerRun>();
  delays = 0;
  elsewhere = 0;
  offline = false;
  /** Changes arrive, but the browser never hears back. */
  loseReplies = false;

  private request<T>(handle: () => T): T {
    if (this.offline) throw new TypeError("Failed to fetch");
    return structuredClone(handle());
  }
  private change<T>(handle: () => T): T {
    const reply = this.request(handle);
    if (this.loseReplies) throw new TypeError("Failed to fetch");
    return reply;
  }

  async saveRun(save: RunSave): Promise<ServerRun> {
    return this.change(() => this.receive(save));
  }
  async getCurrentRun() {
    return this.request(() => [...this.runs.values()].find((run) => !run.endedAt) ?? null);
  }
  saveDelayed() {
    this.delays++;
  }
  savedElsewhere() {
    this.elsewhere++;
  }

  private receive(save: RunSave): ServerRun {
    const known = this.runs.get(save.runKey);
    if (known && save.automatic && (known.endedAt || known.revision !== save.revision)) return known;
    const run: ServerRun = known ?? { ...save, countedMinutes: save.alreadyCounted, entryId: null, revision: 0, endedAt: null };
    const minutes = Math.round(save.seconds / 60);
    if (run.endedAt) {
      if (minutes > run.countedMinutes) {
        this.count(run, minutes);
        if (run.entryId === null) this.end(run, save.seconds, save.endedAt ?? save.changedAt);
        else this.entries[run.entryId - 1].minutes = minutes;
      }
      return run;
    }

    this.runs.set(run.runKey, run);
    run.taskId = save.taskId !== null && this.totals.has(save.taskId) ? save.taskId : null;
    this.count(run, minutes);
    if (save.endedAt) this.end(run, save.seconds, save.endedAt);
    else if (!known || save.changedAt > run.changedAt) {
      const { runningSince, seconds, changedAt } = save;
      Object.assign(run, { runningSince, seconds, changedAt, revision: run.revision + 1 });
    }

    const [latest, interrupted] = [...this.runs.values()]
      .filter((other) => !other.endedAt)
      .sort((a, b) => b.changedAt.localeCompare(a.changedAt));
    if (interrupted) {
      const { runningSince, seconds, lengthMinutes } = interrupted;
      const total = seconds + (runningSince ? Math.floor((Date.parse(latest.changedAt) - Date.parse(runningSince)) / 1000) : 0);
      this.end(interrupted, lengthMinutes ? Math.min(total, lengthMinutes * 60) : total, latest.changedAt);
    }
    return run;
  }

  private end(run: ServerRun, seconds: number, endedAt: string) {
    this.count(run, Math.round(seconds / 60));
    Object.assign(run, { seconds, endedAt, runningSince: null, revision: run.revision + 1 });
    if (run.countedMinutes === 0) return;
    const { taskId, startedAt, countedMinutes: minutes, source } = run;
    run.entryId = this.entries.push({ taskId, startedAt, endedAt, minutes, source, entryDate: format(new Date(startedAt), "yyyy-MM-dd") });
  }

  private count(run: ServerRun, minutes: number) {
    if (minutes <= run.countedMinutes) return;
    const total = run.taskId === null ? undefined : this.totals.get(run.taskId);
    if (total !== undefined) this.totals.set(run.taskId!, total + minutes - run.countedMinutes);
    run.countedMinutes = minutes;
  }

  old: OldTimerServer = {
    getActualMinutes: async (taskId) => {
      this.requireTask(taskId);
      return this.request(() => this.totals.get(taskId)!);
    },
    setActualMinutes: async (taskId, minutes) => void this.change(() => this.totals.set(taskId, minutes)),
    logEntry: async (entry) => {
      this.requireTask(entry.taskId);
      return this.change(() => this.entries.push(entry));
    },
    findEntry: async (entry) =>
      this.request(() => this.entries.findIndex((other) => other.startedAt === entry.startedAt) + 1 || null),
  };
  private requireTask(taskId: number | null) {
    if (taskId !== null && !this.totals.has(taskId)) throw new TaskGoneError();
  }
}
