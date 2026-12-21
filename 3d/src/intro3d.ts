import { introCards as cards2d } from '../../src/ui/intro';

/** The 2D game's opening cards, with this game's own controls on the second one. */
export function introCards(touch: boolean): { icon: string; title: string; lines: string[] }[] {
  const cards = cards2d(touch);
  cards[1] = { icon: touch ? '👆' : '⌨️', title: 'Getting around', lines: touch ? [
    '<b>Left thumb:</b> drag to walk. <b>Right thumb:</b> drag to look around. Pinch to move the view closer or further.',
    '<b>Tap</b> a tree, rock or anything you built to use it. Tap yourself for everything you can do here.',
  ] : [
    '<b>WASD</b> to walk. <b>Drag</b> with the mouse (or the left and right arrows) to look around, scroll to zoom.',
    '<b>Click</b> a tree, rock or anything you built to use it. <b>E</b> lists everything you can do here.',
  ] };
  return cards;
}
