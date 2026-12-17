import { randomBytes, randomUUID } from 'node:crypto';
import type { CloneRules } from '@blot/bots';

/**
 * Игрок узнаётся по токену, который клиент хранит у себя. Аккаунт и баланс потом
 * привяжутся к игроку (id), а не к месту за столом.
 */
export interface Player {
  id: string;
  token: string;
  name: string;
  /** По этой настройке играет бот в паре с игроком и бот вместо него, если он отключился. */
  clone: CloneRules;
}

/** Пока игроки живут в памяти: после перезапуска сервера все входят заново. */
export class Players {
  private readonly byToken = new Map<string, Player>();

  /** Игрок с этим токеном (имя и настройка клона обновляются) или новый, если токен неизвестен. */
  enter(name: string, clone: CloneRules, token?: string): Player {
    const known = token === undefined ? undefined : this.byToken.get(token);
    if (known) {
      known.name = name;
      known.clone = clone;
      return known;
    }
    const player = { id: randomUUID(), token: randomBytes(24).toString('base64url'), name, clone };
    this.byToken.set(player.token, player);
    return player;
  }
}
