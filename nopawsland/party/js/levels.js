// Six levels on Grimtide Island (one for every area) and four on the mainland. Cells: # ground, m metal, w wood, = thin platform (jump up through it),
// p loose plank (falls after you step on it), o bouncy mushroom, L lily pad (sinks), ^ barbed wire, e ejector seat, c washing line (bounces, thin), ',' empty but nothing can be built there.
// y grows downwards. toys: things that belong to the place and do something. at: where to step on them, cd: seconds until they work again
const mk = (w, h, draw) => {
  const g = new Array(w * h).fill('.');
  const R = (x, y, a, b, c = '#') => { for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) if (i >= 0 && j >= 0 && i < w && j < h) g[j * w + i] = c; };
  draw(R); return g;
};
export const LEVELS = [
  { id: 'bridge', name: 'Rope Bridge', area: 'jungle', says: 'Loose planks fall right after you step on them.', tip: 'The lever up in the tree lets the log go.', w: 40, h: 22, start: [1, 12, 5], goal: [37, 10], twist: { k: 'planks' }, marks: [[3, 11.2, 'Start here'], [10.5, 11.9, 'Loose planks fall'], [22.4, 4.1, 'Lever swings the log'], [37.5, 8.2, 'Flag']],
    g: mk(40, 22, (R) => {                                         // two cliffs, and one giant tree that grows out of the gorge between them
      R(0, 12, 8, 10); R(34, 10, 6, 12); R(32, 12, 2, 10);
      R(8, 12, 24, 1, 'p'); R(13, 12, 2, 1, '.'); R(19, 12, 1, 1, '.'); R(25, 12, 2, 1, '.');
      R(8, 16, 3, 6); R(17, 17, 6, 5); R(29, 16, 3, 6);
      R(10, 8, 6, 1, '='); R(17, 5, 6, 1, '='); R(24, 8, 6, 1, '='); R(22, 4, 1, 1, ',');
    }), toys: [{ k: 'log', x: 20, y: 5.3, l: 5.5, A: 1.12, T: 2.7, cd: 6, at: [22.4, 5] }] },
  { id: 'plane', name: 'Cargo Plane', area: 'desert', says: 'Hold on when the wind picks up.', tip: 'The red seat on the roof throws you a long way.', w: 42, h: 22, start: [1, 17, 5], goal: [39, 14], twist: { k: 'wind', every: 9, on: 2.6, force: 15 }, marks: [[3, 16.2, 'Start here'], [29, 11.2, 'Throws you far'], [36.7, 12.9, 'Shows the wind'], [39.6, 12.2, 'Flag']],
    g: mk(42, 22, (R) => {                                         // the plane lies in the sand: tail on the left, nose on the right
      R(0, 17, 10, 5); R(10, 19, 32, 3); R(33, 17, 9, 5); R(36, 14, 6, 8);
      R(12, 17, 20, 2, 'm'); R(12, 12, 6, 1, 'm'); R(21, 12, 7, 1, 'm'); R(30, 12, 2, 1, 'm'); R(12, 7, 2, 5, 'm'); R(31, 13, 1, 2, 'm');
      R(8, 6, 8, 1, '='); R(20, 9, 8, 1, '='); R(33, 10, 4, 1, '=');
      R(18, 16, 1, 1, 'w'); R(25, 15, 2, 2, 'w'); R(24, 16, 1, 1, 'w'); R(28, 12, 2, 1, 'e'); R(28, 9, 2, 3, ',');
    }), toys: [{ k: 'seat', x: 29, y: 12, cd: 0 }] },
  { id: 'wreck', name: 'Shipwreck', area: 'beaches', says: 'The tide comes and goes, and there are Pirhinos in it.', tip: 'Jump into the cannon and it shoots you across.', w: 42, h: 22, start: [1, 14, 5], goal: [39, 11], twist: { k: 'tide', mid: 17.4, amp: 1.7, every: 13 }, marks: [[3, 13.2, 'Start here'], [18.5, 11.5, 'Shoots you across'], [23, 16.6, 'The sea rises'], [39.5, 9.2, 'Flag']],
    g: mk(42, 22, (R) => {                                         // a ship broken in two, both halves on the sand, a mast on each
      R(0, 14, 7, 8); R(7, 16, 3, 6); R(10, 18, 2, 4); R(12, 20, 25, 2);
      R(12, 13, 8, 8, 'w'); R(12, 11, 3, 2, 'w'); R(8, 12, 3, 1, '='); R(15, 8, 5, 1, '='); R(16, 4, 3, 1, '=');
      R(26, 14, 3, 7, 'w'); R(29, 13, 3, 8, 'w'); R(32, 12, 2, 9, 'w'); R(26, 9, 6, 1, '='); R(34, 11, 2, 1, '='); R(21, 18, 4, 3);
      R(37, 11, 5, 11); R(17, 10, 3, 3, ',');
    }), toys: [{ k: 'cannon', x: 18.3, y: 13, v: [15, -17.5], cd: 0 }], rafts: [[20.6, 2], [23.6, 0]] },
  { id: 'tower', name: 'Radio Tower', area: 'mountains', says: 'Climb. When a beam starts sparking, get off it.', tip: 'The red button makes lightning hit all the beams.', w: 34, h: 28, start: [3, 24, 5], goal: [17, 4], twist: { k: 'bolts', every: 5, warn: 1.4 }, marks: [[5.5, 23.2, 'Start here'], [7, 9.9, 'Sparks, then lightning'], [22, 10.9, 'Here too'], [24.5, 23.4, 'Lightning everywhere'], [17.5, 2.2, 'Flag']],
    g: mk(34, 28, (R) => {                                         // cliff, scaffolding, the tower, cliff
      R(0, 24, 34, 4); R(0, 12, 2, 12); R(28, 20, 6, 4); R(30, 15, 4, 5); R(32, 9, 2, 6);
      R(6, 21, 5, 1, '='); R(5, 16, 5, 1, 'm'); R(5, 10, 4, 1, 'm');
      R(14, 19, 6, 1, 'm'); R(19, 14, 1, 5, 'm'); R(12, 13, 3, 1, '='); R(20, 11, 4, 1, 'm'); R(12, 7, 3, 1, '='); R(20, 7, 3, 1, '='); R(15, 4, 5, 1, 'm');
      R(22, 17, 4, 1, '='); R(28, 9, 4, 1, '='); R(24, 23, 1, 1, ',');
    }), toys: [{ k: 'zap', x: 24.5, y: 24, cd: 7, at: [24.5, 24] }], bolts: [[5, 16, 5], [5, 10, 4], [20, 11, 4], [14, 19, 5]] },
  { id: 'swamp', name: 'Sunken Jeep', area: 'swamp', says: 'Lily pads sink, and the Pirhinos can jump.', tip: 'Step on the horn and they stay away for a while.', w: 42, h: 22, start: [1, 14, 5], goal: [39, 11], twist: { k: 'swamp', water: 18.2, leaps: [[9, 0], [19.6, 1.1], [25.6, 2.2], [32.5, .6]], every: 3.4, up: 5 }, marks: [[3, 13.2, 'Start here'], [9, 17.8, 'Lily pads sink'], [16.5, 16.3, 'Horn scares Pirhinos'], [24.5, 16.9, 'Bouncy'], [39.5, 9.2, 'Flag']],
    g: mk(42, 22, (R) => {                                         // a jeep stuck in the mud between two old mangroves
      R(0, 14, 7, 8); R(7, 16, 1, 6);
      R(12, 17, 1, 5, 'm'); R(13, 18, 2, 4, 'm'); R(15, 17, 2, 5, 'm'); R(12, 15, 3, 1, '='); R(20, 14, 3, 8); R(18, 18, 1, 4); R(18, 17, 1, 1, 'o'); R(23, 18, 2, 4); R(24, 17, 1, 1, 'o');
      R(8, 10, 5, 1, '='); R(17, 9, 5, 1, '='); R(25, 9, 6, 1, '='); R(21, 5, 5, 1, '=');
      R(8, 18, 2, 1, 'L'); R(26, 18, 2, 1, 'L'); R(29, 18, 2, 1, 'L'); R(32, 18, 1, 1, 'L');
      R(33, 16, 9, 6); R(36, 13, 6, 3); R(38, 11, 4, 2); R(16, 16, 1, 1, ',');
    }), toys: [{ k: 'horn', x: 16.5, y: 17, cd: 5, at: [16.5, 17] }] },
  { id: 'trench', name: 'The Trenches', area: 'grassland', says: 'You can hear the shells coming. Watch the red marks.', tip: 'Land on the hatch and the tank fires.', w: 44, h: 22, start: [1, 14, 4], goal: [41, 12], twist: { k: 'mortar', every: 2.1, warn: 1.25, r: 1.5 }, marks: [[3, 13.2, 'Start here'], [15, 13.8, 'Ouch'], [20.5, 9.3, 'Hatch fires the tank'], [41.5, 10.2, 'Flag']],
    g: mk(44, 22, (R) => {                                         // trench, lookout, tank, balloon, ruined farm, trench, hill
      R(0, 15, 44, 7); R(0, 14, 6, 1); R(7, 15, 4, 3, '.'); R(9, 15, 2, 1, '='); R(11, 14, 1, 1, 'b');
      R(12, 10, 4, 1, '='); R(14, 14, 2, 1, '^'); R(17, 12, 8, 3, 'm'); R(19, 10, 4, 2, 'm');
      R(26, 7, 4, 1, '='); R(29, 14, 1, 1, 'b'); R(31, 15, 4, 3, '.'); R(31, 15, 1, 1, '='); R(32, 17, 2, 1, '^'); R(35, 14, 1, 1, 'b');
      R(32, 10, 5, 1, '='); R(38, 13, 6, 2); R(40, 12, 4, 1); R(20, 9, 1, 1, ',');
    }), toys: [{ k: 'tank', x: 20.5, y: 10, cd: 4, at: [20.5, 10], gun: [25.9, 10.6], v: [18.5, -3], g: 15 }] },
  // ---- the mainland
  { id: 'train', name: 'Supply Train', area: 'farmland', far: true, says: 'The train never stops. If you fall off, you are out.', tip: 'Step on the brake lever and everybody slides forward.', w: 48, h: 22, start: [1, 14, 5], goal: [45, 14], twist: { k: 'ride', low: 19.3 }, marks: [[3.5, 13.2, 'Start here'], [31.4, 14.1, 'Lever brakes the train'], [45.5, 12.2, 'Flag']],
    g: mk(48, 22, (R) => {                                         // boxcar, flatcar with a canvas roof, tank wagon, coal wagon, engine
      R(0, 18, 48, 1, ','); R(0, 14, 9, 4, 'm'); R(9, 18, 2, 1, '=');
      R(11, 17, 8, 1, 'm'); R(12, 13, 4, 1, '='); R(13, 16, 1, 1, 'w'); R(16, 16, 2, 1, 'w'); R(17, 15, 1, 1, 'w'); R(19, 18, 2, 1, '=');
      R(21, 13, 8, 5, 'm'); R(29, 18, 2, 1, '=');
      R(31, 15, 7, 3, 'm'); R(33, 14, 3, 1); R(38, 18, 2, 1, '=');
      R(40, 12, 3, 6, 'm'); R(43, 14, 5, 4, 'm'); R(0, 19, 48, 3, ','); R(31, 14, 2, 1, ',');
    }), toys: [{ k: 'brake', x: 31.6, y: 15, cd: 4, at: [31.6, 15] }] },
  { id: 'dock', name: 'Submarine Dock', area: 'harbor', far: true, says: 'The submarine dives every few seconds. Get off it when the red lights flash.', tip: 'Jump into the green tube and it shoots you across.', w: 43, h: 22, start: [1, 13, 3], goal: [40, 11], twist: { k: 'sub', water: 17.6, every: 14, down: 4.4, up: 9.4 }, marks: [[2.5, 12.2, 'Start here'], [6.6, 11.2, 'Shoots you across'], [21.5, 11.3, 'Dives every few seconds'], [40.5, 9.2, 'Flag']],
    g: mk(43, 22, (R) => {                                         // two quays, a crane with a container, and the submarine between them
      R(0, 13, 8, 9); R(35, 13, 2, 9); R(37, 11, 6, 11); R(8, 17, 27, 5, ','); R(10, 15, 23, 2, ','); R(19, 10, 5, 5, ','); R(13, 5, 17, 5, ',');
      R(9, 10, 3, 1, '='); R(31, 9, 3, 1, '='); R(5, 9, 3, 4, ',');
    }), toys: [{ k: 'cannon', skin: 'tube', x: 6.2, y: 13, v: [17, -20], cd: 0 }],
    movs: [{ sub: 1, w: 22.2, x: 10.4, y: 15 }, { sub: 2, hard: 1, w: 5, h: 3.5, x: 19, y: 11.5 }, { box: 1, hard: 1, w: 6, h: 2.2, x: 18.5, y: 7, ax: 4.4, ay: 0, T: 11, ph: 0 }] },
  { id: 'town', name: 'Old Town', area: 'city', far: true, says: 'The washing lines are bouncy. Use them to get up to the next roof.', tip: 'Run past the church bell and it rings. Then roof tiles fall on the red marks.', w: 43, h: 22, start: [1, 13, 4], goal: [40, 12], twist: { k: 'bell', warn: 1.3 }, marks: [[3, 12.2, 'Start here'], [9.5, 14.7, 'Bouncy'], [21, 5.0, 'Bell drops roof tiles'], [33.5, 14.7, 'Bouncy'], [40.5, 10.2, 'Flag']],
    g: mk(43, 22, (R) => {                                         // four roofs, washing lines between them, and the church tower in the middle
      R(0, 13, 7, 9); R(8, 15, 3, 1, 'c'); R(12, 15, 5, 7); R(8, 10, 3, 1, '=');
      R(18, 5, 6, 2); R(18, 11, 6, 11); R(16, 12, 2, 1, '='); R(24, 11, 2, 1, '='); R(18, 7, 6, 1, ',');
      R(26, 15, 5, 7); R(32, 15, 3, 1, 'c'); R(32, 10, 3, 1, '='); R(36, 12, 7, 10); R(37, 11, 1, 1);
    }), toys: [{ k: 'bell', x: 21, y: 11, cd: 6, at: [21, 11] }], tiles: [[17.9, -4.4, 0], [17.9, -2.7, .35], [24.1, 3.3, .2], [24.1, 4.8, .55]] },
  { id: 'silo', name: 'Rocket Silo', area: 'highlands', far: true, says: 'Run under the rocket. On the other side the steam lifts you up.', tip: 'The red button fires the engine. Everybody under the rocket gets burned.', w: 50, h: 28, start: [1, 13, 4], goal: [47, 6], think: 40000, twist: { k: 'steam' }, marks: [[3, 12.2, 'Start here'], [25, 22.4, 'Run under here'], [37.5, 17.5, 'Steam lifts you'], [42.5, 23.4, 'Fires the engine'], [47.5, 4.2, 'Flag']],
    g: mk(50, 28, (R) => {                                         // cliff, frame, the rocket on its stand, frame, cliff
      R(0, 24, 50, 4); R(0, 13, 6, 11); R(44, 6, 6, 18);
      R(21, 0, 8, 21, 'm'); R(18, 4, 14, 1, 'm'); R(18, 21, 14, 3, ',');
      R(8, 16, 5, 1, '='); R(14, 19, 4, 1, '=');
      R(39, 21, 4, 1, '='); R(32, 18, 4, 1, '='); R(39, 15, 4, 1, '='); R(32, 12, 4, 1, '='); R(39, 9, 4, 1, '='); R(42, 23, 1, 1, ',');
    }), toys: [{ k: 'engine', x: 42.5, y: 24, cd: 7, at: [42.5, 24], box: [18.2, 21.2, 31.8, 24.1] }], vents: [[37.5, 24, 13]] },
];
export const levelById = (id) => LEVELS.find((l) => l.id === id) || LEVELS[0];
