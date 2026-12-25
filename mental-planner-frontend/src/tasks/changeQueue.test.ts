import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TaskServer } from "./changeQueue";
import type { TaskChange } from "./taskChanges";

const edit = (title: string): TaskChange => ({ type: "editTask", id: 1, changes: { title } });
const titleOf = (change: TaskChange) => (change.type === "editTask" ? change.changes.title : change.type);

class FakeServer implements TaskServer {
  userId: string | null = "user_1";
  offline = false;
  refuses: string | null = null;
  attempts: { title: string | undefined; retry: boolean }[] = [];
  saved: (string | undefined)[] = [];
  refused = vi.fn();
  reload = vi.fn(async () => {});

  async save(change: TaskChange, retry: boolean) {
    const title = titleOf(change);
    this.attempts.push({ title, retry });
    await new Promise((done) => setTimeout(done, 100));
    if (this.offline) throw new TypeError("Failed to fetch");
    if (title === this.refuses) throw new Error("No thanks");
    this.saved.push(title);
  }
}

let closeTabs: (() => void)[] = [];

/** Loads a fresh copy of the module, as a new tab or a page reload would. localStorage is shared. */
async function openTab(server: TaskServer) {
  vi.resetModules();
  const { changeQueue } = await import("./changeQueue");
  const close = changeQueue.restore();
  closeTabs.push(close);
  changeQueue.connect(server);
  return { queue: changeQueue, close, titles: () => changeQueue.pending().map(titleOf) };
}

/** One lock per name for every tab, like the browser's. */
function fakeLocks() {
  const queues = new Map<string, Promise<unknown>>();
  return {
    request: (name: string, job: () => Promise<unknown>) => {
      const next = (queues.get(name) ?? Promise.resolve()).then(job);
      queues.set(name, next.catch(() => {}));
      return next;
    },
  };
}

/** Browsers tell other tabs when storage changes; jsdom has one window, so tell them all. */
function announceStorageChanges() {
  const announce = (key: string) =>
    setTimeout(() => window.dispatchEvent(new StorageEvent("storage", { key })), 0);
  for (const method of ["setItem", "removeItem"] as const) {
    const original = Storage.prototype[method] as (...args: string[]) => void;
    vi.spyOn(Storage.prototype, method).mockImplementation(function (this: Storage, ...args: string[]) {
      original.apply(this, args);
      announce(args[0]);
    });
  }
}

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe("changeQueue", () => {
  let server: FakeServer;

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    server = new FakeServer();
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { locks: fakeLocks() }));
    announceStorageChanges();
  });

  afterEach(() => {
    closeTabs.forEach((close) => close());
    closeTabs = [];
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows changes straight away and saves them one at a time, in order", async () => {
    const { queue, titles } = await openTab(server);
    queue.add(edit("first"));
    queue.add(edit("second"));
    expect(titles()).toEqual(["first", "second"]);

    await pass(50);
    expect(server.attempts.map((attempt) => attempt.title)).toEqual(["first"]);
    await pass(1_000);
    expect(server.saved).toEqual(["first", "second"]);
    expect(titles()).toEqual([]);
  });

  it("keeps changes made offline when the page is closed, and saves them when it is next opened", async () => {
    server.offline = true;
    const before = await openTab(server);
    before.queue.add(edit("first"));
    before.queue.add(edit("second"));
    await pass(1_000);
    before.close();

    const stillOffline = await openTab(server);
    expect(stillOffline.titles()).toEqual(["first", "second"]);

    server.offline = false;
    await pass(30_000);
    expect(server.saved).toEqual(["first", "second"]);
    expect(stillOffline.titles()).toEqual([]);
  });

  it("says when a change may already have arrived", async () => {
    server.offline = true;
    const { queue } = await openTab(server);
    queue.add(edit("first"));
    await pass(1_000);
    server.offline = false;
    queue.retry();
    await pass(1_000);
    expect(server.attempts).toEqual([{ title: "first", retry: false }, { title: "first", retry: true }]);
  });

  it("saves a change once when several tabs are open, and shows it in all of them", async () => {
    server.offline = true;
    const one = await openTab(server);
    const two = await openTab(server);
    one.queue.add(edit("shared"));
    await pass(1_000);
    expect(two.titles()).toEqual(["shared"]);

    server.offline = false;
    one.queue.retry();
    two.queue.retry();
    await pass(30_000);
    expect(server.saved).toEqual(["shared"]);
    expect([...one.titles(), ...two.titles()]).toEqual([]);
  });

  it("keeps showing a change saved by another tab until this one has loaded the result", async () => {
    const other = new FakeServer();
    let loaded = () => {};
    other.reload.mockReturnValue(new Promise<void>((resolve) => (loaded = resolve)));
    const one = await openTab(server);
    const two = await openTab(other);

    one.queue.add(edit("shared"));
    await pass(1_000);
    expect(one.titles()).toEqual([]);
    expect(two.titles()).toEqual(["shared"]);
    loaded();
    await pass(0);
    expect(two.titles()).toEqual([]);
  });

  it("drops a change the server refuses, and carries on with the rest", async () => {
    server.refuses = "bad";
    const { queue, titles } = await openTab(server);
    queue.add(edit("bad"));
    queue.add(edit("good"));
    await pass(1_000);
    expect(server.refused).toHaveBeenCalledTimes(1);
    expect(server.saved).toEqual(["good"]);
    expect(titles()).toEqual([]);
  });

  it("neither shows nor sends one user's changes while another is signed in", async () => {
    server.offline = true;
    const mine = await openTab(server);
    mine.queue.add(edit("mine"));
    await pass(1_000);
    mine.close();
    mine.queue.connect({ ...server, userId: null, save: server.save.bind(server) });

    const someoneElse = new FakeServer();
    someoneElse.userId = "user_2";
    const theirs = await openTab(someoneElse);
    await pass(30_000);
    expect(theirs.titles()).toEqual([]);
    expect(someoneElse.attempts).toEqual([]);

    theirs.queue.connect(Object.assign(new FakeServer(), { saved: server.saved }));
    await pass(1_000);
    expect(server.saved).toEqual(["mine"]);
  });

  it("leaves nothing of the user's behind once cleared", async () => {
    server.offline = true;
    const { queue, titles } = await openTab(server);
    queue.add(edit("private"));
    await pass(1_000);
    expect(await Promise.all([queue.flush(3_000), pass(3_000)])).toEqual([1, expect.anything()]);
    queue.clear();
    expect(titles()).toEqual([]);
    expect(JSON.stringify({ ...localStorage })).not.toContain("private");
  });

  it("knows a Task's real id in every tab and after a reload", async () => {
    const one = await openTab(server);
    const tempId = one.queue.newTempId();
    expect(one.queue.resolve(tempId)).toBe(tempId);
    one.queue.rememberRealId(tempId, 7);
    expect((await openTab(server)).queue.resolve(tempId)).toBe(7);
  });
});
