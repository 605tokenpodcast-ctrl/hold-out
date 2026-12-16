/**
 * Owner, Dec 16: "The block of text to start the game is a lot. Break it down into a few smaller blocks that the player
 * can touch thru. Make the instructions concise and meaningful." The rest is in Help.
 */
export function introCards(touch: boolean): { icon: string; title: string; lines: string[] }[] {
  return [
    { icon: '🌲', title: 'Alone in the north', lines: [
      'A floatplane drops you on a lake shore as winter closes in.',
      'Hold out as long as you can. In a challenge, whoever lasts longest wins.',
    ] },
    { icon: touch ? '👆' : '⌨️', title: 'Getting around', lines: touch ? [
      '<b>Drag</b> anywhere to walk.',
      '<b>Tap</b> a tree, rock or anything you built to use it. Tap yourself for everything you can do here.',
    ] : [
      '<b>WASD</b> or the arrow keys to walk.',
      '<b>Click</b> a tree, rock or anything you built to use it. <b>E</b> lists everything you can do here.',
    ] },
    { icon: '🔥', title: 'Your first day', lines: [
      'Gather deadfall and birch bark.',
      `Light a fire by the water with <b>${touch ? 'Build' : 'B'}</b>.`,
      'Start a shelter before dark.',
    ] },
    { icon: '🫀', title: 'Read your body', lines: [
      'There are no meters. Shivering, frost at the edge of your sight, a grey world, heavy eyes: each one is a warning.',
      'Eat, drink, and stay warm and dry.',
    ] },
    { icon: '⛑️', title: 'No quitting', lines: [
      'Medics check in every few days. If you are too cold, thin, sick or low, they pull you out.',
      'Every day is colder. A few weeks in, the lake freezes.',
      `<span class="small">Everything else is in Help (${touch ? 'under More' : 'H'}).</span>`,
    ] },
  ];
}
