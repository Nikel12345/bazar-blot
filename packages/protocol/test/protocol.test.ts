import { describe, expect, it } from 'vitest';
import { NAME_MAX, parseClientMessage } from '../src';

const parse = (message: unknown) => parseClientMessage(JSON.stringify(message));

describe('сообщения клиента', () => {
  it('не JSON и неизвестные сообщения отклоняются', () => {
    expect(parseClientMessage('{')).toBeNull();
    expect(parse(null)).toBeNull();
    expect(parse({ t: 'shutdown' })).toBeNull();
    expect(parse({ t: 'sit', seat: 4 })).toBeNull();
  });

  it('новое имя обрезается по краям, пустое и слишком длинное не подходят', () => {
    expect(parse({ t: 'rename', name: '  Аня ' })).toEqual({ t: 'rename', name: 'Аня' });
    expect(parse({ t: 'rename', name: '   ' })).toBeNull();
    expect(parse({ t: 'rename', name: 'я'.repeat(NAME_MAX + 1) })).toBeNull();
  });

  it('приветствие: токен — строка, настройка клона — список номеров пунктов', () => {
    expect(parse({ t: 'hello' })).toEqual({ t: 'hello' });
    expect(parse({ t: 'hello', token: 'abc', clone: [1, 5] })).toEqual({ t: 'hello', token: 'abc', clone: [1, 5] });
    expect(parse({ t: 'hello', token: 5 })).toBeNull();
    expect(parse({ t: 'hello', clone: ['1'] })).toBeNull();
    expect(parse({ t: 'hello', clone: 7 })).toBeNull();
    expect(parse({ t: 'hello', profileOnly: true })).toEqual({ t: 'hello', profileOnly: true });
    expect(parse({ t: 'hello', profileOnly: 'да' })).toBeNull();
  });

  it('поиск и создание стола — только с известным режимом', () => {
    expect(parse({ t: 'find', mode: 'duel' })).toEqual({ t: 'find', mode: 'duel' });
    expect(parse({ t: 'create', mode: 'team', extra: 1 })).toEqual({ t: 'create', mode: 'team' });
    expect(parse({ t: 'find' })).toBeNull();
    expect(parse({ t: 'create', mode: 'solo' })).toBeNull();
  });

  it('вход через сервис, выход и новое имя', () => {
    expect(parse({ t: 'login', provider: 'telegram', credential: 'test:1' })).toEqual({
      t: 'login',
      provider: 'telegram',
      credential: 'test:1',
    });
    expect(parse({ t: 'login', provider: 'vk', credential: 'x' })).toBeNull();
    expect(parse({ t: 'login', provider: 'google', credential: '' })).toBeNull();
    expect(parse({ t: 'logout', extra: 1 })).toEqual({ t: 'logout' });
  });

  it('код стола приводится к заглавным', () => {
    expect(parse({ t: 'join', code: ' abcd ' })).toEqual({ t: 'join', code: 'ABCD' });
  });

  it('из хода берутся только известные поля, место — никогда', () => {
    expect(parse({ t: 'move', move: { type: 'pass', seat: 3 } })).toEqual({ t: 'move', move: { type: 'pass' } });
    expect(parse({ t: 'move', move: { type: 'play', card: { suit: 'H', rank: 'A', extra: 'x' } } })).toEqual({
      t: 'move',
      move: { type: 'play', card: { suit: 'H', rank: 'A' } },
    });
    expect(parse({ t: 'move', move: { type: 'bid', value: 9, strain: 'NT' } })).toEqual({
      t: 'move',
      move: { type: 'bid', value: 9, strain: 'NT' },
    });
  });

  it('ходы с неверными полями отклоняются', () => {
    expect(parse({ t: 'move', move: { type: 'play', card: { suit: 'X', rank: 'A' } } })).toBeNull();
    expect(parse({ t: 'move', move: { type: 'bid', value: '9', strain: 'S' } })).toBeNull();
    expect(parse({ t: 'move', move: { type: 'bid', value: 9.5, strain: 'S' } })).toBeNull();
    expect(parse({ t: 'move', move: { type: 'declare', declare: 'yes' } })).toBeNull();
  });
});
