import initSqlite from '@sqlite.org/sqlite-wasm';
import type { Database } from '@sqlite.org/sqlite-wasm';
import { isPlainRecord, migrateV1State } from './migration';
import {
  createInitialState,
  DEFAULT_BLOCK_TRANSITION_MODE,
  SCHEMA_VERSION,
  type AppState,
  type BlockTransitionMode,
  type Cronograma,
  type Discipline,
  type Goal,
  type ScheduleEntry,
  type SessionRecord,
  type SessionSnapshot,
  type Subtopic,
  type TimerPreset,
} from './types';

/** Chave legada do estado plano v1 (também usada para dados v1 ainda não migrados). */
export const STATE_STORAGE_KEY = 'cronograma:estado';
/** Chave que preserva o conteúdo bruto quando os dados não puderam ser lidos. */
export const STATE_BACKUP_KEY = 'cronograma:estado:backup';
/** Chave que preserva o JSON bruto v1 antes da migração para o SQLite v2. */
export const LEGACY_V1_BACKUP_KEY = 'cronograma:backup:v1';
/** Chave de fallback do arquivo SQLite (quando OPFS não está disponível). */
export const SQLITE_FALLBACK_KEY = 'cronograma:sqlite:arquivo';
/** Nome do arquivo SQLite no OPFS quando disponível. */
export const OPFS_DB_FILENAME = 'cronograma-estudos.sqlite3';

export interface LoadResult {
  state: AppState;
  /** Aviso em pt-BR quando os dados salvos foram descartados por segurança. */
  warning: string | null;
  /** Notificação única em pt-BR (ex.: dados v1 organizados em "Meu cronograma"). */
  notice: string | null;
}

const WARNING_CORRUPTED =
  'Não foi possível ler os dados salvos neste navegador. Um backup foi preservado e o app foi iniciado vazio.';
const WARNING_UNKNOWN_VERSION =
  'Os dados salvos usam uma versão de formato desconhecida. Um backup foi preservado e o app foi iniciado vazio.';

export function isRecord(value: unknown): value is Record<string, unknown> {
  return isPlainRecord(value);
}

const sqlite3 = await initSqlite();

const hasOpfs =
  typeof navigator !== 'undefined' &&
  typeof navigator.storage?.getDirectory === 'function';

let lastOpfsBytes: Uint8Array | null = null;
let opfsWriteChain: Promise<void> = Promise.resolve();

async function readOpfsBytes(): Promise<Uint8Array | null> {
  if (!hasOpfs) return null;
  try {
    const root = await navigator.storage.getDirectory();
    const handle = await root.getFileHandle(OPFS_DB_FILENAME, { create: false });
    const file = await handle.getFile();
    if (file.size === 0) return null;
    const buffer = await file.arrayBuffer();
    return buffer.byteLength > 0 ? new Uint8Array(buffer) : null;
  } catch {
    return null;
  }
}

async function writeOpfsBytes(bytes: Uint8Array): Promise<void> {
  if (!hasOpfs) return;
  const root = await navigator.storage.getDirectory();
  const handle = await root.getFileHandle(OPFS_DB_FILENAME, { create: true });
  const writable = await handle.createWritable();
  await writable.write(bytes.slice());
  await writable.close();
}

if (hasOpfs) {
  lastOpfsBytes = await readOpfsBytes();
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    binary += String.fromCharCode(
      ...Array.from(bytes.subarray(offset, offset + chunk)),
    );
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function readStoredSqliteBytes(): Uint8Array | null {
  if (hasOpfs) return lastOpfsBytes;
  try {
    const raw = window.localStorage.getItem(SQLITE_FALLBACK_KEY);
    if (!raw) return null;
    const bytes = base64ToBytes(raw);
    return bytes.length > 0 ? bytes : null;
  } catch {
    return null;
  }
}

function backupRawData(raw: string): void {
  try {
    window.localStorage.setItem(STATE_BACKUP_KEY, raw);
  } catch {
    // Sem espaço para backup: nada mais a fazer.
  }
}

function preserveV1Backup(raw: string): void {
  try {
    window.localStorage.setItem(LEGACY_V1_BACKUP_KEY, raw);
  } catch {
    // Sem espaço para backup: nada mais a fazer.
  }
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS cronogramas (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  favorite INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  position INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS disciplines (
  cronograma_id TEXT NOT NULL,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  subtopics_enabled INTEGER NOT NULL,
  checklist_completed INTEGER NOT NULL DEFAULT 0,
  subtopics_json TEXT NOT NULL,
  timer_preset_json TEXT NOT NULL,
  created_at REAL NOT NULL,
  updated_at REAL NOT NULL,
  position INTEGER NOT NULL,
  PRIMARY KEY (cronograma_id, id)
);
CREATE TABLE IF NOT EXISTS schedule_entries (
  cronograma_id TEXT NOT NULL,
  id TEXT NOT NULL,
  day_of_week INTEGER NOT NULL,
  start_minutes INTEGER NOT NULL,
  end_minutes INTEGER NOT NULL,
  discipline_id TEXT NOT NULL,
  subtopic_id TEXT,
  position INTEGER NOT NULL,
  PRIMARY KEY (cronograma_id, id)
);
CREATE TABLE IF NOT EXISTS goals (
  cronograma_id TEXT NOT NULL,
  id TEXT NOT NULL,
  discipline_id TEXT NOT NULL,
  subtopic_ids_json TEXT,
  target_minutes INTEGER,
  deadline TEXT,
  position INTEGER NOT NULL,
  PRIMARY KEY (cronograma_id, id)
);
CREATE TABLE IF NOT EXISTS session_records (
  cronograma_id TEXT NOT NULL,
  id TEXT NOT NULL,
  cronograma_name TEXT NOT NULL,
  discipline_id TEXT NOT NULL,
  discipline_name TEXT NOT NULL,
  subtopic_id TEXT,
  subtopic_name TEXT,
  local_date TEXT NOT NULL,
  started_at REAL NOT NULL,
  ended_at REAL NOT NULL,
  focus_seconds INTEGER NOT NULL,
  status TEXT NOT NULL,
  session_id TEXT,
  block_index INTEGER,
  position INTEGER NOT NULL,
  PRIMARY KEY (cronograma_id, id)
);
CREATE TABLE IF NOT EXISTS active_session (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  cronograma_id TEXT NOT NULL,
  cronograma_name TEXT NOT NULL,
  data_json TEXT NOT NULL
);
`;

function createSchema(db: Database): void {
  db.exec(SCHEMA_SQL);
  db.exec(`PRAGMA user_version = ${SCHEMA_VERSION};`);
  db.exec({
    sql: 'INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)',
    bind: ['schema_version', String(SCHEMA_VERSION)],
  });
}

function openDatabase(bytes?: Uint8Array | null): Database {
  const db = new sqlite3.oo1.DB(':memory:');
  if (bytes && bytes.length > 0) {
    const pointer = sqlite3.wasm.allocFromTypedArray(bytes);
    const flags =
      sqlite3.capi.SQLITE_DESERIALIZE_FREEONCLOSE |
      sqlite3.capi.SQLITE_DESERIALIZE_RESIZEABLE;
    const result = sqlite3.capi.sqlite3_deserialize(
      db.pointer!,
      'main',
      pointer,
      bytes.length,
      bytes.length,
      flags,
    );
    if (result !== 0) {
      db.close();
      throw new Error('Falha ao carregar o banco SQLite local.');
    }
  }
  return db;
}

function exportDatabase(db: Database): Uint8Array {
  return sqlite3.capi.sqlite3_js_db_export(db.pointer!);
}

function parseJsonColumn<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string' || value.length === 0) return fallback;
  return JSON.parse(value) as T;
}

function normalizeBlockTransitionMode(value: unknown): BlockTransitionMode {
  return value === 'automatic' ? 'automatic' : DEFAULT_BLOCK_TRANSITION_MODE;
}

function readStateFromDb(db: Database): AppState {
  const cronogramaRows = db.selectObjects(
    'SELECT id, name, favorite, created_at, updated_at FROM cronogramas ORDER BY position ASC',
  ) as Array<{
    id: string;
    name: string;
    favorite: number;
    created_at: string;
    updated_at: string;
  }>;
  const disciplinesByCronograma = new Map<string, Discipline[]>();
  const disciplineRows = db.selectObjects(
    `SELECT cronograma_id, id, name, subtopics_enabled, checklist_completed, subtopics_json, timer_preset_json,
            created_at, updated_at
     FROM disciplines ORDER BY position ASC`,
  ) as Array<{
    cronograma_id: string;
    id: string;
    name: string;
    subtopics_enabled: number;
    checklist_completed: number | null;
    subtopics_json: string;
    timer_preset_json: string;
    created_at: number;
    updated_at: number;
  }>;
  for (const row of disciplineRows) {
    const list = disciplinesByCronograma.get(row.cronograma_id) ?? [];
    const rawSubtopics = parseJsonColumn<Array<Record<string, unknown>>>(row.subtopics_json, []);
    const subtopics: Subtopic[] = rawSubtopics.map((sub) => ({
      id: String(sub.id ?? ''),
      name: String(sub.name ?? ''),
      completed: sub.completed === true,
    }));
    list.push({
      id: row.id,
      name: row.name,
      subtopicsEnabled: Boolean(row.subtopics_enabled),
      checklistCompleted: Boolean(row.checklist_completed),
      subtopics,
      timerPreset: parseJsonColumn<TimerPreset>(row.timer_preset_json, {
        focusMinutes: 25,
        breakMinutes: 5,
        pauses: 1,
      }),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    });
    disciplinesByCronograma.set(row.cronograma_id, list);
  }

  const scheduleByCronograma = new Map<string, ScheduleEntry[]>();
  const scheduleRows = db.selectObjects(
    `SELECT cronograma_id, id, day_of_week, start_minutes, end_minutes, discipline_id, subtopic_id
     FROM schedule_entries ORDER BY position ASC`,
  ) as Array<{
    cronograma_id: string;
    id: string;
    day_of_week: number;
    start_minutes: number;
    end_minutes: number;
    discipline_id: string;
    subtopic_id: string | null;
  }>;
  for (const row of scheduleRows) {
    const list = scheduleByCronograma.get(row.cronograma_id) ?? [];
    const entry: ScheduleEntry = {
      id: row.id,
      dayOfWeek: row.day_of_week as ScheduleEntry['dayOfWeek'],
      startMinutes: row.start_minutes,
      endMinutes: row.end_minutes,
      disciplineId: row.discipline_id,
    };
    if (row.subtopic_id) entry.subtopicId = row.subtopic_id;
    list.push(entry);
    scheduleByCronograma.set(row.cronograma_id, list);
  }

  const goalsByCronograma = new Map<string, Goal[]>();
  const goalRows = db.selectObjects(
    `SELECT cronograma_id, id, discipline_id, subtopic_ids_json, target_minutes, deadline
     FROM goals ORDER BY position ASC`,
  ) as Array<{
    cronograma_id: string;
    id: string;
    discipline_id: string;
    subtopic_ids_json: string | null;
    target_minutes: number | null;
    deadline: string | null;
  }>;
  for (const row of goalRows) {
    const list = goalsByCronograma.get(row.cronograma_id) ?? [];
    const goal: Goal = { id: row.id, disciplineId: row.discipline_id };
    if (row.subtopic_ids_json) {
      const subtopicIds = parseJsonColumn<string[]>(row.subtopic_ids_json, []);
      if (subtopicIds.length > 0) goal.subtopicIds = subtopicIds;
    }
    if (typeof row.target_minutes === 'number') goal.targetMinutes = row.target_minutes;
    if (typeof row.deadline === 'string') goal.deadline = row.deadline;
    list.push(goal);
    goalsByCronograma.set(row.cronograma_id, list);
  }

  const sessionsByCronograma = new Map<string, SessionRecord[]>();
  const recordRows = db.selectObjects(
    `SELECT cronograma_id, id, cronograma_name, discipline_id, discipline_name,
            subtopic_id, subtopic_name, local_date, started_at, ended_at, focus_seconds,
            status, session_id, block_index
     FROM session_records ORDER BY position ASC`,
  ) as Array<{
    cronograma_id: string;
    id: string;
    cronograma_name: string;
    discipline_id: string;
    discipline_name: string;
    subtopic_id: string | null;
    subtopic_name: string | null;
    local_date: string;
    started_at: number;
    ended_at: number;
    focus_seconds: number;
    status: SessionRecord['status'];
    session_id: string | null;
    block_index: number | null;
  }>;
  for (const row of recordRows) {
    const list = sessionsByCronograma.get(row.cronograma_id) ?? [];
    const record: SessionRecord = {
      id: row.id,
      cronogramaId: row.cronograma_id,
      cronogramaName: row.cronograma_name,
      disciplineId: row.discipline_id,
      disciplineName: row.discipline_name,
      localDate: row.local_date,
      startedAt: row.started_at,
      endedAt: row.ended_at,
      focusSeconds: row.focus_seconds,
      status: row.status,
    };
    if (row.subtopic_id) record.subtopicId = row.subtopic_id;
    if (row.subtopic_name) record.subtopicName = row.subtopic_name;
    if (row.session_id) record.sessionId = row.session_id;
    if (typeof row.block_index === 'number') record.blockIndex = row.block_index;
    list.push(record);
    sessionsByCronograma.set(row.cronograma_id, list);
  }

  const cronogramas: Cronograma[] = cronogramaRows.map((row) => ({
    id: row.id,
    name: row.name,
    favorite: Boolean(row.favorite),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    disciplines: disciplinesByCronograma.get(row.id) ?? [],
    scheduleEntries: scheduleByCronograma.get(row.id) ?? [],
    goals: goalsByCronograma.get(row.id) ?? [],
    sessions: sessionsByCronograma.get(row.id) ?? [],
  }));

  const activeRow = db.selectObject(
    'SELECT cronograma_id, cronograma_name, data_json FROM active_session WHERE id = 1',
  ) as { cronograma_id: string; cronograma_name: string; data_json: string } | undefined;

  let activeSession: SessionSnapshot | null = null;
  if (activeRow) {
    const parsed = JSON.parse(activeRow.data_json) as SessionSnapshot;
    if (!isRecord(parsed) || !Array.isArray(parsed.blocks)) {
      throw new Error('Snapshot de sessão ativa inválido.');
    }
    parsed.cronogramaId = activeRow.cronograma_id;
    parsed.cronogramaName = activeRow.cronograma_name;
    // Compatibilidade com snapshots v2 antigos sem o campo de espera.
    parsed.pendingPhase =
      parsed.pendingPhase === 'foco' || parsed.pendingPhase === 'intervalo'
        ? parsed.pendingPhase
        : null;
    activeSession = parsed;
  }

  const storedTransitionMode = db.selectValue(
    "SELECT value FROM meta WHERE key = 'block_transition_mode'",
  );

  return {
    schemaVersion: SCHEMA_VERSION,
    cronogramas,
    activeSession,
    blockTransitionMode: normalizeBlockTransitionMode(storedTransitionMode),
  };
}

function writeStateToDb(db: Database, state: AppState): void {
  db.exec('BEGIN IMMEDIATE;');
  try {
    db.exec(
      'DELETE FROM active_session; DELETE FROM session_records; DELETE FROM goals; DELETE FROM schedule_entries; DELETE FROM disciplines; DELETE FROM cronogramas;',
    );
    db.exec({
      sql: 'INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)',
      bind: ['block_transition_mode', normalizeBlockTransitionMode(state.blockTransitionMode)],
    });
    state.cronogramas.forEach((cronograma, cronogramaIndex) => {
      db.exec({
        sql: 'INSERT INTO cronogramas (id, name, favorite, created_at, updated_at, position) VALUES (?, ?, ?, ?, ?, ?)',
        bind: [
          cronograma.id,
          cronograma.name,
          cronograma.favorite ? 1 : 0,
          cronograma.createdAt,
          cronograma.updatedAt,
          cronogramaIndex,
        ],
      });
      cronograma.disciplines.forEach((discipline, index) => {
        db.exec({
          sql: `INSERT INTO disciplines
            (cronograma_id, id, name, subtopics_enabled, checklist_completed, subtopics_json, timer_preset_json, created_at, updated_at, position)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          bind: [
            cronograma.id,
            discipline.id,
            discipline.name,
            discipline.subtopicsEnabled ? 1 : 0,
            discipline.checklistCompleted ? 1 : 0,
            JSON.stringify(discipline.subtopics),
            JSON.stringify(discipline.timerPreset),
            discipline.createdAt,
            discipline.updatedAt,
            index,
          ],
        });
      });
      cronograma.scheduleEntries.forEach((entry, index) => {
        db.exec({
          sql: `INSERT INTO schedule_entries
            (cronograma_id, id, day_of_week, start_minutes, end_minutes, discipline_id, subtopic_id, position)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          bind: [
            cronograma.id,
            entry.id,
            entry.dayOfWeek,
            entry.startMinutes,
            entry.endMinutes,
            entry.disciplineId,
            entry.subtopicId ?? null,
            index,
          ],
        });
      });
      cronograma.goals.forEach((goal, index) => {
        db.exec({
          sql: `INSERT INTO goals
            (cronograma_id, id, discipline_id, subtopic_ids_json, target_minutes, deadline, position)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
          bind: [
            cronograma.id,
            goal.id,
            goal.disciplineId,
            goal.subtopicIds && goal.subtopicIds.length > 0
              ? JSON.stringify(goal.subtopicIds)
              : null,
            goal.targetMinutes ?? null,
            goal.deadline ?? null,
            index,
          ],
        });
      });
      cronograma.sessions.forEach((record, index) => {
        db.exec({
          sql: `INSERT INTO session_records
            (cronograma_id, id, cronograma_name, discipline_id, discipline_name, subtopic_id, subtopic_name,
             local_date, started_at, ended_at, focus_seconds, status, session_id, block_index, position)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          bind: [
            cronograma.id,
            record.id,
            record.cronogramaName,
            record.disciplineId,
            record.disciplineName,
            record.subtopicId ?? null,
            record.subtopicName ?? null,
            record.localDate,
            record.startedAt,
            record.endedAt,
            record.focusSeconds,
            record.status,
            record.sessionId ?? null,
            record.blockIndex ?? null,
            index,
          ],
        });
      });
    });
    if (state.activeSession) {
      const active = state.activeSession;
      db.exec({
        sql: 'INSERT INTO active_session (id, cronograma_id, cronograma_name, data_json) VALUES (1, ?, ?, ?)',
        bind: [active.cronogramaId, active.cronogramaName, JSON.stringify(active)],
      });
    }
    db.exec('COMMIT;');
  } catch (error) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // Transação já pode ter sido desfeita.
    }
    throw error;
  }
}

let currentDb: Database | null = null;

function openFreshSchemaDb(): Database {
  const db = openDatabase(null);
  createSchema(db);
  return db;
}

function persistDatabaseBytes(db: Database): boolean {
  let bytes: Uint8Array;
  try {
    bytes = exportDatabase(db);
  } catch {
    return false;
  }
  if (hasOpfs) {
    lastOpfsBytes = bytes;
    opfsWriteChain = opfsWriteChain
      .then(() => writeOpfsBytes(bytes))
      .catch(() => {
        try {
          window.localStorage.setItem(SQLITE_FALLBACK_KEY, bytesToBase64(bytes));
        } catch {
          // Sem OPFS e sem espaço no fallback: o store exibirá erro de armazenamento.
        }
      });
    return true;
  }
  try {
    window.localStorage.setItem(SQLITE_FALLBACK_KEY, bytesToBase64(bytes));
    return true;
  } catch {
    return false;
  }
}

function isValidV2Shape(value: unknown): value is AppState {
  if (!isPlainRecord(value)) return false;
  if (value.schemaVersion !== SCHEMA_VERSION) return false;
  if (!Array.isArray(value.cronogramas)) return false;
  for (const cronograma of value.cronogramas) {
    if (
      !isPlainRecord(cronograma) ||
      typeof cronograma.id !== 'string' ||
      typeof cronograma.name !== 'string' ||
      typeof cronograma.favorite !== 'boolean' ||
      !Array.isArray(cronograma.disciplines) ||
      !Array.isArray(cronograma.scheduleEntries) ||
      !Array.isArray(cronograma.goals) ||
      !Array.isArray(cronograma.sessions)
    ) {
      return false;
    }
  }
  if (value.activeSession !== null && !isPlainRecord(value.activeSession)) return false;
  if (value.blockTransitionMode !== 'manual' && value.blockTransitionMode !== 'automatic') {
    return false;
  }
  return true;
}

function hasChecklistCompletedColumn(db: Database): boolean {
  const columns = db.selectObjects('PRAGMA table_info(disciplines)') as Array<{
    name: string;
  }>;
  return columns.some((column) => column.name === 'checklist_completed');
}

function ensureSchemaVersionMeta(db: Database): void {
  db.exec({
    sql: 'INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)',
    bind: ['schema_version', String(SCHEMA_VERSION)],
  });
  db.exec(`PRAGMA user_version = ${SCHEMA_VERSION};`);
}

function fallbackInvalidState(warning: string): LoadResult {
  currentDb = openFreshSchemaDb();
  return { state: createInitialState(), warning, notice: null };
}

function hasFavoriteColumn(db: Database): boolean {
  const columns = db.selectObjects('PRAGMA table_info(cronogramas)') as Array<{
    name: string;
  }>;
  return columns.some((column) => column.name === 'favorite');
}

/**
 * Carrega o estado do banco SQLite local do navegador. Quando não há banco v2,
 * tenta migrar automaticamente o estado legado v1 (`localStorage`); JSON
 * corrompido, banco ilegível ou versão desconhecida preservam backup bruto e
 * iniciam vazio com aviso em pt-BR.
 */
export function loadState(): LoadResult {
  const storedBytes = readStoredSqliteBytes();

  if (storedBytes && storedBytes.length > 0) {
    let db: Database | null = null;
    try {
      db = openDatabase(storedBytes);
      const userVersion = db.selectValue('PRAGMA user_version');
      const integrity = db.selectValue('PRAGMA integrity_check');
      if (integrity !== 'ok') throw new Error('Banco local corrompido.');
      if (typeof userVersion !== 'number' || (userVersion !== SCHEMA_VERSION && userVersion !== 2)) {
        db.close();
        backupRawData(bytesToBase64(storedBytes));
        return fallbackInvalidState(WARNING_UNKNOWN_VERSION);
      }
      let upgraded = false;
      // Bancos v2 criados antes da ampliação não têm a coluna favorite.
      if (!hasFavoriteColumn(db)) {
        db.exec('ALTER TABLE cronogramas ADD COLUMN favorite INTEGER NOT NULL DEFAULT 0;');
        upgraded = true;
      }
      // Migração v2 -> v3: adiciona estado de conclusão do checklist.
      if (!hasChecklistCompletedColumn(db)) {
        db.exec(
          'ALTER TABLE disciplines ADD COLUMN checklist_completed INTEGER NOT NULL DEFAULT 0;',
        );
        upgraded = true;
      }
      if (userVersion !== SCHEMA_VERSION) {
        ensureSchemaVersionMeta(db);
        upgraded = true;
      }
      const state = readStateFromDb(db);
      if (!isValidV2Shape(state)) throw new Error('Estado local inválido.');
      currentDb = db;
      if (upgraded) persistDatabaseBytes(db);
      return { state, warning: null, notice: null };
    } catch {
      try {
        db?.close();
      } catch {
        // Ignora falha ao fechar banco inválido.
      }
      backupRawData(bytesToBase64(storedBytes));
      return fallbackInvalidState(WARNING_CORRUPTED);
    }
  }

  // Sem banco SQLite ainda: verifica dados legados v1 no localStorage.
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(STATE_STORAGE_KEY);
  } catch {
    currentDb = openFreshSchemaDb();
    return { state: createInitialState(), warning: null, notice: null };
  }
  if (raw === null) {
    currentDb = openFreshSchemaDb();
    return { state: createInitialState(), warning: null, notice: null };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    backupRawData(raw);
    return fallbackInvalidState(WARNING_CORRUPTED);
  }

  if (!isRecord(parsed) || typeof parsed.schemaVersion !== 'number') {
    backupRawData(raw);
    return fallbackInvalidState(WARNING_CORRUPTED);
  }

  if (parsed.schemaVersion !== 1) {
    backupRawData(raw);
    return fallbackInvalidState(WARNING_UNKNOWN_VERSION);
  }

  const migrated = migrateV1State(parsed);
  if (!migrated.ok) {
    backupRawData(raw);
    return fallbackInvalidState(WARNING_CORRUPTED);
  }

  preserveV1Backup(raw);
  const db = openFreshSchemaDb();
  try {
    writeStateToDb(db, migrated.state);
  } catch {
    db.close();
    backupRawData(raw);
    return fallbackInvalidState(WARNING_CORRUPTED);
  }
  currentDb = db;
  const persisted = persistDatabaseBytes(db);
  return {
    state: migrated.state,
    warning: persisted
      ? null
      : 'Não foi possível salvar os dados neste navegador. Verifique o espaço disponível.',
    notice: migrated.notice,
  };
}

/**
 * Salva o estado em transação no SQLite local do navegador. Retorna false
 * quando a persistência falha (ex.: cota excedida).
 */
export function saveState(state: AppState): boolean {
  try {
    let db = currentDb;
    if (!db) {
      db = openFreshSchemaDb();
      currentDb = db;
    }
    writeStateToDb(db, {
      ...state,
      schemaVersion: SCHEMA_VERSION,
    });
    return persistDatabaseBytes(db);
  } catch {
    return false;
  }
}
