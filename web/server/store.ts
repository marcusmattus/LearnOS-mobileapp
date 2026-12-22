import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type {
  Concept, Interaction, KnowledgeState, LearningEvent, LearningProfile, LearningSession, Step, User,
} from './model.ts';

// Lightweight local persistence: one JSON file, written atomically.
// Everything goes through this Repository interface, so moving to PostgreSQL
// means writing one new class and changing `repo` below. Nothing else imports fs.

export interface PendingStep { step: Step; interaction?: Interaction; issuedAt: number }

interface Db {
  users: Record<string, User>;
  profiles: Record<string, LearningProfile>;
  sessions: Record<string, LearningSession>;
  concepts: Record<string, Concept>;
  knowledge: Record<string, KnowledgeState>; // key: userId:conceptId
  events: LearningEvent[];
  pending: Record<string, PendingStep>; // key: sessionId
}

export interface Repository {
  getUser(id: string): User | null;
  saveUser(u: User): void;
  getProfile(userId: string): LearningProfile | null;
  saveProfile(p: LearningProfile): void;
  listSessions(userId: string): LearningSession[];
  getSession(id: string): LearningSession | null;
  saveSession(s: LearningSession): void;
  getConcept(id: string): Concept | null;
  saveConcepts(c: Concept[]): void;
  getKnowledge(userId: string, conceptId: string): KnowledgeState;
  saveKnowledge(k: KnowledgeState): void;
  addEvent(e: LearningEvent): void;
  listEvents(userId: string, sessionId?: string): LearningEvent[];
  getPending(sessionId: string): PendingStep | null;
  setPending(sessionId: string, p: PendingStep | null): void;
  /** Erase the learner: profile, sessions, knowledge states, events. */
  deleteUserData(userId: string): void;
}

const empty = (): Db => ({ users: {}, profiles: {}, sessions: {}, concepts: {}, knowledge: {}, events: [], pending: {} });

export class JsonFileRepository implements Repository {
  private db: Db;
  constructor(private file: string) {
    mkdirSync(dirname(file), { recursive: true });
    let db = empty();
    if (existsSync(file)) {
      try { db = { ...empty(), ...JSON.parse(readFileSync(file, 'utf8')) }; }
      catch { console.warn(`[store] ${file} is unreadable; starting fresh`); }
    }
    this.db = db;
  }
  private flush() {
    const tmp = this.file + '.tmp';
    writeFileSync(tmp, JSON.stringify(this.db));
    renameSync(tmp, this.file);
  }
  getUser(id: string) { return this.db.users[id] ?? null; }
  saveUser(u: User) { this.db.users[u.id] = u; this.flush(); }
  getProfile(userId: string) { return this.db.profiles[userId] ?? null; }
  saveProfile(p: LearningProfile) { this.db.profiles[p.userId] = p; this.flush(); }
  listSessions(userId: string) {
    return Object.values(this.db.sessions).filter((s) => s.userId === userId).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }
  getSession(id: string) { return this.db.sessions[id] ?? null; }
  saveSession(s: LearningSession) { this.db.sessions[s.id] = s; this.flush(); }
  getConcept(id: string) { return this.db.concepts[id] ?? null; }
  saveConcepts(c: Concept[]) { for (const x of c) this.db.concepts[x.id] = x; this.flush(); }
  getKnowledge(userId: string, conceptId: string): KnowledgeState {
    return this.db.knowledge[`${userId}:${conceptId}`] ?? {
      userId, conceptId, mastery: 0, confidence: 0.5, misconceptions: [], evidence: [], strategiesTried: [],
    };
  }
  saveKnowledge(k: KnowledgeState) { this.db.knowledge[`${k.userId}:${k.conceptId}`] = k; this.flush(); }
  addEvent(e: LearningEvent) { this.db.events.push(e); if (this.db.events.length > 5000) this.db.events.splice(0, 1000); this.flush(); }
  listEvents(userId: string, sessionId?: string) {
    return this.db.events.filter((e) => e.userId === userId && (!sessionId || e.sessionId === sessionId));
  }
  getPending(sessionId: string) { return this.db.pending[sessionId] ?? null; }
  setPending(sessionId: string, p: PendingStep | null) {
    if (p) this.db.pending[sessionId] = p; else delete this.db.pending[sessionId];
    this.flush();
  }
  deleteUserData(userId: string) {
    const sessions = this.listSessions(userId);
    for (const s of sessions) {
      for (const c of s.conceptIds) delete this.db.concepts[c];
      delete this.db.pending[s.id];
      delete this.db.sessions[s.id];
    }
    for (const k of Object.keys(this.db.knowledge)) if (k.startsWith(userId + ':')) delete this.db.knowledge[k];
    this.db.events = this.db.events.filter((e) => e.userId !== userId);
    delete this.db.profiles[userId];
    delete this.db.users[userId];
    this.flush();
  }
}

export const repo: Repository = new JsonFileRepository(resolve(process.env.LEARNOS_DB ?? 'data/db.json'));
