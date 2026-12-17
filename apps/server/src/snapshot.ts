import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { Player } from './accounts';
import type { TableSnapshot } from './table';

/**
 * Номер формата снимка. Увеличить, если новая версия не сможет прочитать столы старой
 * (поменялось устройство партии в движке или стола): тогда при обновлении столы сбросятся.
 */
const VERSION = 3;

/** Профили игроков лежат в базе; в снимке — только настройка клона тех, кто сидит за столами. */
export interface Snapshot {
  version: number;
  players: { id: string; clone: number[] }[];
  tables: TableSnapshot[];
}

/**
 * Пишет снимок сначала во временный файл, потом подменяет: если запись оборвётся,
 * прежний снимок останется целым. Файл читает только сервер.
 */
export function saveSnapshot(file: string, players: Player[], tables: TableSnapshot[]): void {
  const snapshot: Snapshot = {
    version: VERSION,
    players: players.map((p) => ({ id: p.id, clone: [...p.clone] })),
    tables,
  };
  writeFileSync(`${file}.tmp`, JSON.stringify(snapshot), { mode: 0o600 });
  renameSync(`${file}.tmp`, file);
}

/**
 * Снимок из файла; null — файла нет, он испорчен или от несовместимой версии.
 * Прочитанный файл переименовывается в .loaded: после сбоя без нового снимка сервер
 * не должен поднять столы из давнего прошлого.
 */
export function loadSnapshot(file: string): Snapshot | null {
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
  renameSync(file, `${file}.loaded`);
  let snapshot: Snapshot;
  try {
    snapshot = JSON.parse(text) as Snapshot;
  } catch {
    console.error(`Снимок ${file} испорчен — столы не восстановлены`);
    return null;
  }
  if (snapshot.version !== VERSION) {
    console.warn(`Снимок версии ${snapshot.version}, сервер читает версию ${VERSION} — столы не восстановлены`);
    return null;
  }
  return snapshot;
}
