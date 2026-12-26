import { request, type GetToken } from "@/lib/backend";
import type { RunSave, ServerRun } from "@/timer/runSaves";

const RUNS = "/api/runs";

export const saveRun = ({ runKey, ...run }: RunSave, getToken: GetToken) =>
  request<ServerRun>(`${RUNS}/${encodeURIComponent(runKey)}`, getToken, { method: "PUT", body: run, failure: "Failed to save tracked time" });

export const getCurrentRun = async (getToken: GetToken) =>
  (await request<ServerRun | undefined>(`${RUNS}/current`, getToken, { failure: "Failed to load the timer" })) ?? null;
