import {
  parseEquipment, parseEquipmentList, parseLog, parseLogPage, parseProfile,
  type Equipment, type EquipmentKind, type LogEntry, type LogPage, type NewLog, type Profile,
} from '@/features/notebook/types';
import { apiDelete, apiGet, apiPost, apiPut } from '@/services/apiClient';

const okId = (id: number): number => {
  if (!Number.isInteger(id) || id < 1) throw new Error('Invalid id');
  return id;
};
const need = <T>(v: T | null): T => {
  if (v === null) throw new Error('Bad payload');
  return v;
};

export const fetchLogs = async (offset: number, token: string, signal?: AbortSignal): Promise<LogPage> =>
  parseLogPage(await apiGet<unknown>('/logs', { query: { limit: 20, offset }, token, signal }));
export const fetchLog = async (id: number, token: string, signal?: AbortSignal): Promise<LogEntry> =>
  need(parseLog(await apiGet<unknown>(`/logs/${okId(id)}`, { token, signal })));
export const fetchProfile = async (token: string, signal?: AbortSignal): Promise<Profile> =>
  parseProfile(await apiGet<unknown>('/logs/profile', { token, signal }));
export const createLog = async (body: NewLog, token: string): Promise<LogEntry> =>
  need(parseLog(await apiPost<unknown>('/logs', body, { token, timeoutMs: 20_000 })));
export const updateLog = async (id: number, body: { notes: string; seeing: number | null; equipment_id: number | null }, token: string): Promise<LogEntry> =>
  need(parseLog(await apiPut<unknown>(`/logs/${okId(id)}`, body, { token })));
export const removeLog = async (id: number, token: string): Promise<void> => {
  await apiDelete<unknown>(`/logs/${okId(id)}`, { token });
};

export const fetchEquipment = async (token: string, signal?: AbortSignal): Promise<Equipment[]> =>
  parseEquipmentList(await apiGet<unknown>('/equipment', { token, signal }));
export const addEquipment = async (body: { name: string; kind: EquipmentKind; aperture_mm: number | null }, token: string): Promise<Equipment> =>
  need(parseEquipment(await apiPost<unknown>('/equipment', body, { token })));
export const removeEquipment = async (id: number, token: string): Promise<void> => {
  await apiDelete<unknown>(`/equipment/${okId(id)}`, { token });
};