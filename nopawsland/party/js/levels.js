// Six levels, one for every area of Grimtide Island. Cells: # ground, m metal, w wood, = thin platform (jump up through it),
// p loose plank (falls after you step on it), o bouncy mushroom, L lily pad (sinks), ^ barbed wire, e ejector seat, ',' empty but nothing can be built there.
// y grows downwards. toys: things that belong to the place and do something. at: where to step on them, cd: seconds until they work again
const mk = (w, h, draw) => {
  const g = new Array(w * h).fill('.');
  const R = (x, y, a, b, c = '#') => { for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) if (i >= 0 && j >= 0 && i < w && j < h) g[j * w + i] = c; };
  draw(R); return g;
};
export const LEVELS = [
  { id: 'bridge', name: 'Rope Bridge', area: 'jungle', says: 'Loose planks fall right after you step on them.', tip: 'The lever up in the tree lets the log go.', w: 40, h: 22, start: [1, 12, 5], goal: [37, 10], twist: { k: 'planks' },
    g: mk(40, 22, (R) => {                                         // two cliffs, and one giant tree that grows out of the gorge between them
      R(0, 12, 8, 10); R(34, 10, 6, 12); R(32, 12, 2, 10);
      R(8, 12, 24, 1, 'p'); R(13, 12, 2, 1, '.'); R(19, 12, 1, 1, '.'); R(25, 12, 2, 1, '.');
      R(8, 16, 3, 6); R(17, 17, 6, 5); R(29, 16, 3, 6);
      R(10, 8, 6, 1, '='); R(17, 5, 6, 1, '='); R(24, 8, 6, 1, '='); R(22, 4, 1, 1, ',');
    }), toys: [{ k: 'log', x: 20, y: 5.3, l: 5.5, A: 1.12, T: 2.7, cd: 6, at: [22.4, 5] }] },
  { id: 'plane', name: 'Cargo Plane', area: 'desert', says: 'Hold on when the wind picks up.', tip: 'The red seat on the roof throws you a long way.', w: 42, h: 22, start: [1, 17, 5], goal: [39, 14], twist: { k: 'wind', every: 9, on: 2.6, force: 15 },
    g: mk(42, 22, (R) => {                                         // the plane lies in the sand: tail on the left, nose on the right
      R(0, 17, 10, 5); R(10, 19, 32, 3); R(33, 17, 9, 5); R(36, 14, 6, 8);
      R(12, 17, 20, 2, 'm'); R(12, 12, 6, 1, 'm'); R(21, 12, 7, 1, 'm'); R(30, 12, 2, 1, 'm'); R(12, 7, 2, 5, 'm'); R(31, 13, 1, 2, 'm');
      R(8, 6, 8, 1, '='); R(20, 9, 8, 1, '='); R(33, 10, 4, 1, '=');
      R(18, 16, 1, 1, 'w'); R(25, 15, 2, 2, 'w'); R(24, 16, 1, 1, 'w'); R(28, 12, 2, 1, 'e'); R(28, 9, 2, 3, ',');
    }), toys: [{ k: 'seat', x: 29, y: 12, cd: 0 }] },
  { id: 'wreck', name: 'Shipwreck', area: 'beaches', says: 'The tide comes and goes, and there are Pirhinos in it.', tip: 'Jump into the cannon and it shoots you across.', w: 42, h: 22, start: [1, 14, 5], goal: [39, 11], twist: { k: 'tide', mid: 17.4, amp: 1.7, every: 13 },
    g: mk(42, 22, (R) => {                                         // a ship broken in two, both halves on the sand, a mast on each
      R(0, 14, 7, 8); R(7, 16, 3, 6); R(10, 18, 2, 4); R(12, 20, 25, 2);
      R(12, 13, 8, 8, 'w'); R(12, 11, 3, 2, 'w'); R(8, 12, 3, 1, '='); R(15, 8, 5, 1, '='); R(16, 4, 3, 1, '=');
      R(26, 14, 3, 7, 'w'); R(29, 13, 3, 8, 'w'); R(32, 12, 2, 9, 'w'); R(26, 9, 6, 1, '='); R(34, 11, 2, 1, '='); R(21, 18, 4, 3);
      R(37, 11, 5, 11); R(17, 10, 3, 3, ',');
    }), toys: [{ k: 'cannon', x: 18.3, y: 13, v: [15, -17.5], cd: 0 }], rafts: [[20.6, 2], [23.6, 0]] },
  { id: 'tower', name: 'Radio Tower', area: 'mountains', says: 'Climb. When a beam starts sparking, get off it.', tip: 'The red button makes lightning hit all the beams.', w: 34, h: 28, start: [3, 24, 5], goal: [17, 4], twist: { k: 'bolts', every: 5, warn: 1.4 },
    g: mk(34, 28, (R) => {                                         // cliff, scaffolding, the tower, cliff
      R(0, 24, 34, 4); R(0, 12, 2, 12); R(28, 20, 6, 4); R(30, 15, 4, 5); R(32, 9, 2, 6);
      R(6, 21, 5, 1, '='); R(5, 16, 5, 1, 'm'); R(5, 10, 4, 1, 'm');
      R(14, 19, 6, 1, 'm'); R(19, 14, 1, 5, 'm'); R(12, 13, 3, 1, '='); R(20, 11, 4, 1, 'm'); R(12, 7, 3, 1, '='); R(20, 7, 3, 1, '='); R(15, 4, 5, 1, 'm');
      R(22, 17, 4, 1, '='); R(28, 9, 4, 1, '='); R(24, 23, 1, 1, ',');
    }), toys: [{ k: 'zap', x: 24.5, y: 24, cd: 7, at: [24.5, 24] }], bolts: [[5, 16, 5], [5, 10, 4], [20, 11, 4], [14, 19, 5]] },
  { id: 'swamp', name: 'Sunken Jeep', area: 'swamp', says: 'Lily pads sink, and the Pirhinos can jump.', tip: 'Step on the horn and they stay away for a while.', w: 42, h: 22, start: [1, 14, 5], goal: [39, 11], twist: { k: 'swamp', water: 18.2, leaps: [[9, 0], [19.6, 1.1], [25.6, 2.2], [32.5, .6]], every: 3.4, up: 5 },
    g: mk(42, 22, (R) => {                                         // a jeep stuck in the mud between two old mangroves
      R(0, 14, 7, 8); R(7, 16, 1, 6);
      R(12, 17, 1, 5, 'm'); R(13, 18, 2, 4, 'm'); R(15, 17, 2, 5, 'm'); R(12, 15, 3, 1, '='); R(20, 14, 3, 8); R(18, 18, 1, 4); R(18, 17, 1, 1, 'o'); R(23, 18, 2, 4); R(24, 17, 1, 1, 'o');
      R(8, 10, 5, 1, '='); R(17, 9, 5, 1, '='); R(25, 9, 6, 1, '='); R(21, 5, 5, 1, '=');
      R(8, 18, 2, 1, 'L'); R(26, 18, 2, 1, 'L'); R(29, 18, 2, 1, 'L'); R(32, 18, 1, 1, 'L');
      R(33, 16, 9, 6); R(36, 13, 6, 3); R(38, 11, 4, 2); R(16, 16, 1, 1, ',');
    }), toys: [{ k: 'horn', x: 16.5, y: 17, cd: 5, at: [16.5, 17] }] },
  { id: 'trench', name: 'The Trenches', area: 'grassland', says: 'You can hear the shells coming. Watch the red marks.', tip: 'Land on the hatch and the tank fires.', w: 44, h: 22, start: [1, 14, 4], goal: [41, 12], twist: { k: 'mortar', every: 2.1, warn: 1.25, r: 1.5 },
    g: mk(44, 22, (R) => {                                         // trench, lookout, tank, balloon, ruined farm, trench, hill
      R(0, 15, 44, 7); R(0, 14, 6, 1); R(7, 15, 4, 3, '.'); R(9, 15, 2, 1, '='); R(11, 14, 1, 1, 'b');
      R(12, 10, 4, 1, '='); R(14, 14, 2, 1, '^'); R(17, 12, 8, 3, 'm'); R(19, 10, 4, 2, 'm');
      R(26, 7, 4, 1, '='); R(29, 14, 1, 1, 'b'); R(31, 15, 4, 3, '.'); R(31, 15, 1, 1, '='); R(32, 17, 2, 1, '^'); R(35, 14, 1, 1, 'b');
      R(32, 10, 5, 1, '='); R(38, 13, 6, 2); R(40, 12, 4, 1); R(20, 9, 1, 1, ',');
    }), toys: [{ k: 'tank', x: 20.5, y: 10, cd: 4, at: [20.5, 10], gun: [25.9, 10.6], v: [18.5, -3], g: 15 }] },
];
export const levelById = (id) => LEVELS.find((l) => l.id === id) || LEVELS[0];
