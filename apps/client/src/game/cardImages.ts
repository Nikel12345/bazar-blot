import { cardId, type Card } from '@blot/engine';

/** Рисунки карт: src/assets/cards/<достоинство><масть>.svg, имя файла совпадает с cardId. */
const files = import.meta.glob<string>('../assets/cards/*.svg', { eager: true, query: '?url', import: 'default' });

export function cardImage(card: Card): string {
  return files[`../assets/cards/${cardId(card)}.svg`]!;
}

/** Ссылки держим, чтобы браузер не выгрузил рисунки: первая раздача идёт без пустых карт. */
const preloaded: HTMLImageElement[] = [];

export function preloadCards(): void {
  if (preloaded.length) return;
  for (const url of Object.values(files)) {
    const image = new Image();
    image.src = url;
    preloaded.push(image);
  }
}
