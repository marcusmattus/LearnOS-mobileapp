import type { AppState, Concept, KnowledgeMap, LearnerEvent, LearningEvent, LearningProfile, LearningSession, Step, Strategy, TeacherPack, TraceEvent, User } from '../../shared/types';

const KEY = 'learnos.user';
export const getUserId = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const setUserId = (id: string | null) => { try { if (id) localStorage.setItem(KEY, id); else localStorage.removeItem(KEY); } catch { /* private mode */ } };

export class ApiError extends Error { constructor(message: string, readonly status: number) { super(message); } }

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  const id = getUserId();
  try {
    res = await fetch('/api' + path, {
      method,
      headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(id ? { 'x-learnos-user': id } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('LearnOS cannot reach its server. Check your connection and that the API is running, then try again.', 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.error ?? `The server answered ${res.status}.`, res.status);
  return data as T;
}

export interface MaterialInput { text?: string; topic?: string; url?: string; file?: { name: string; mimeType: string; base64: string }; useSample?: boolean }
export interface ProfileView { user: User; profile: LearningProfile; pathway: Strategy[] }

export const api = {
  state: () => call<AppState>('GET', '/state'),
  profile: () => call<ProfileView>('GET', '/profile'),
  onboard: (body: unknown) => call<ProfileView>('POST', '/profile/onboard', body),
  updateProfile: (body: { preferredComplexity?: number; name?: string }) => call<{ profile: LearningProfile; pathway: Strategy[] }>('POST', '/profile/update', body),
  deleteProfile: () => call<{ deleted: boolean }>('DELETE', '/profile'),
  startDemo: () => call<{ user: User; profile: LearningProfile; session: LearningSession }>('POST', '/demo/start', {}),
  analyseMaterial: (m: MaterialInput) => call<{ session: LearningSession; concepts: Concept[] }>('POST', '/material/analyze', m),
  start: (sessionId: string) => call<Step>('POST', '/learn/start', { sessionId }),
  next: (sessionId: string, event: LearnerEvent) => call<Step>('POST', '/learn/next', { sessionId, event }),
  evaluate: (sessionId: string, stepId: string, answer: number | string[] | string, responseMs: number) => call<Step>('POST', '/learn/evaluate', { sessionId, stepId, answer, responseMs }),
  teachBack: (sessionId: string, stepId: string, text: string) => call<Step>('POST', '/learn/teach-back', { sessionId, stepId, text }),
  knowledgeMap: (sessionId: string) => call<KnowledgeMap>('GET', '/knowledge-map?sessionId=' + encodeURIComponent(sessionId)),
  progress: () => call<{ events: LearningEvent[]; sessions: LearningSession[] }>('GET', '/progress'),
  teacher: (body: { material?: MaterialInput; options: Record<string, string>; useSample?: boolean }) => call<TeacherPack>('POST', '/teacher/generate', body),
  trace: () => call<TraceEvent[]>('GET', '/trace'),
};

export function fileToInput(file: File): Promise<NonNullable<MaterialInput['file']>> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`"${file.name}" could not be read.`));
    reader.onload = () => resolve({ name: file.name, mimeType: file.type || 'application/octet-stream', base64: String(reader.result).split(',')[1] ?? '' });
    reader.readAsDataURL(file);
  });
}
