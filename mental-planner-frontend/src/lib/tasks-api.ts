import { request, requestList, type GetToken } from "@/lib/backend";
import type {
  SubtaskRequestDTO,
  SubtaskResponseDTO,
  TaskReorderItemDTO,
  TaskRequestDTO,
  TaskResponseDTO,
  TaskTimeEntryRequestDTO,
  TaskTimeEntryResponseDTO,
  TimeEntryReflectionRequestDTO,
} from "@/types";

const TASKS = "/api/tasks";
const TIME_ENTRIES = "/api/time-entries";

export const getTasksForDate = (date: string, getToken: GetToken) =>
  requestList<TaskResponseDTO>(`${TASKS}?date=${date}`, getToken, "Failed to load tasks");

export const getTasksForDateRange = (startDate: string, endDate: string, getToken: GetToken) =>
  requestList<TaskResponseDTO>(`${TASKS}?startDate=${startDate}&endDate=${endDate}`, getToken, "Failed to load tasks");

export const getTaskById = (id: number, getToken: GetToken) =>
  request<TaskResponseDTO>(`${TASKS}/${id}`, getToken, { failure: "Failed to load task" });

export const createTask = (task: TaskRequestDTO, getToken: GetToken) =>
  request<TaskResponseDTO>(TASKS, getToken, { method: "POST", body: task, failure: "Failed to create task" });

export const updateTask = (id: number, task: TaskRequestDTO, getToken: GetToken) =>
  request<TaskResponseDTO>(`${TASKS}/${id}`, getToken, { method: "PUT", body: task, failure: "Failed to update task" });

export const updateCompletion = (id: number, completed: boolean, getToken: GetToken) =>
  request<TaskResponseDTO>(`${TASKS}/${id}/completion`, getToken, { method: "PUT", body: { completed }, failure: "Failed to update task" });

export const updateActualMinutes = (id: number, actualMinutes: number, getToken: GetToken) =>
  request<TaskResponseDTO>(`${TASKS}/${id}/actual-minutes`, getToken, { method: "PUT", body: { actualMinutes }, failure: "Failed to save tracked time" });

export const reorderTasks = (items: TaskReorderItemDTO[], getToken: GetToken) =>
  request<TaskResponseDTO[]>(`${TASKS}/reorder`, getToken, { method: "PUT", body: items, failure: "Failed to reorder tasks" });

export const deleteTask = (id: number, getToken: GetToken) =>
  request(`${TASKS}/${id}`, getToken, { method: "DELETE", failure: "Failed to delete task" });

export const archiveTask = (id: number, getToken: GetToken) =>
  request<TaskResponseDTO>(`${TASKS}/${id}/archive`, getToken, { method: "PUT", failure: "Failed to archive task" });

export const createSubtask = (taskId: number, subtask: SubtaskRequestDTO, getToken: GetToken) =>
  request<SubtaskResponseDTO>(`${TASKS}/${taskId}/subtasks`, getToken, { method: "POST", body: subtask, failure: "Failed to add subtask" });

export const updateSubtask = (taskId: number, subtaskId: number, subtask: SubtaskRequestDTO, getToken: GetToken) =>
  request<SubtaskResponseDTO>(`${TASKS}/${taskId}/subtasks/${subtaskId}`, getToken, { method: "PUT", body: subtask, failure: "Failed to update subtask" });

export const deleteSubtask = (taskId: number, subtaskId: number, getToken: GetToken) =>
  request(`${TASKS}/${taskId}/subtasks/${subtaskId}`, getToken, { method: "DELETE", failure: "Failed to delete subtask" });

export const getTaskTimeEntries = (taskId: number, getToken: GetToken) =>
  requestList<TaskTimeEntryResponseDTO>(`${TASKS}/${taskId}/time-entries`, getToken, "Failed to load time entries");

export const getTimeEntriesInRange = (from: string, to: string, getToken: GetToken) =>
  requestList<TaskTimeEntryResponseDTO>(`${TIME_ENTRIES}?from=${from}&to=${to}`, getToken, "Failed to load time entries");

export const logTimeEntry = (entry: TaskTimeEntryRequestDTO, getToken: GetToken) =>
  request<TaskTimeEntryResponseDTO>(TIME_ENTRIES, getToken, { method: "POST", body: entry, failure: "Failed to log time entry" });

export const updateTimeEntryReflection = (entryId: number, reflection: TimeEntryReflectionRequestDTO, getToken: GetToken) =>
  request<TaskTimeEntryResponseDTO>(`${TIME_ENTRIES}/${entryId}`, getToken, { method: "PATCH", body: reflection, failure: "Failed to save session reflection" });

export const deleteTimeEntry = (entryId: number, getToken: GetToken) =>
  request(`${TIME_ENTRIES}/${entryId}`, getToken, { method: "DELETE", failure: "Failed to delete time entry" });
