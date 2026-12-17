import type { ErrorCode } from '@blot/protocol';

/** Ошибка для игрока: клиент показывает её по коду на своём языке. */
export class PlayerError extends Error {
  override name = 'PlayerError';

  constructor(readonly code: ErrorCode) {
    super(code);
  }
}
