// Grimtide Island field guide: everything the map shows lives in this file.
//
// Add a creature: put it in CREATURES (img is optional) and add its id to its area's `creatures` list.
//   Each new creature fills one of the area's "Not discovered yet" slots, so lower that area's `unknown` by one.
// Add a plant: put it in the area's `plants` list as { name: '...', text: '...' }.
// A creature's picture is img/<img>.webp; its size is shown next to a fox (0.97 m tall).
// Places are pinned on the map with x, y in map units (the island is about 260 wide).

window.GRIMTIDE = {
  island: {
    name: 'Grimtide Island',
    intro: 'An island far out at sea, and everything that lives on it.',
  },

  areas: [
    {
      id: 'mountains', name: 'The Mountains', where: 'North',
      text: 'Bare rock and boulder fields across the top of the island. The river starts up here.',
      notes: { Ground: 'Rock, loose stones and boulder fields', Water: 'Cold streams that feed the river', Weather: 'Windy, with fog most mornings' },
      creatures: ['bolf'], unknown: 2, plants: [],
    },
    {
      id: 'jungle', name: 'The Jungle', where: 'Middle',
      text: 'Thick forest in the middle of the island, with the river running right through it.',
      notes: { Ground: 'Tall palms, ferns and roots', Water: 'The river and the waterfall', Weather: 'Hot, wet and still' },
      creatures: ['glama', 'norkleian', 'george'], unknown: 1, plants: [],
    },
    {
      id: 'swamp', name: 'The Swamp', where: 'West',
      text: 'Flooded forest where the river slows down and spreads out.',
      notes: { Ground: 'Mangrove roots and deep mud', Water: 'Shallow, murky and everywhere', Weather: 'Muggy and full of insects' },
      creatures: ['spurodon', 'nezpe'], unknown: 2, plants: [],
    },
    {
      id: 'grassland', name: 'The Grassland', where: 'East',
      text: 'Open grass and low hills that roll down to the east coast.',
      notes: { Ground: 'Tall grass and low hills', Water: 'A few small streams', Weather: 'Dry, with windy afternoons' },
      creatures: ['girafitch', 'kirrook'], unknown: 2, plants: [],
    },
    {
      id: 'desert', name: 'The Desert', where: 'South',
      text: 'Dunes across the whole south of the island.',
      notes: { Ground: 'Sand dunes and dry flats', Water: 'Almost none', Weather: 'Hot days and cold nights' },
      creatures: ['spinosqualus', 'bemba', 'wombattasurus'], unknown: 2, plants: [],
    },
    {
      id: 'beaches', name: 'The Beaches', where: 'All the way around',
      text: 'A ring of sand around the whole island. Not everything that looks like a bush is a bush.',
      notes: { Ground: 'Sand, driftwood and beach plants', Water: 'Tide pools', Weather: 'Sea breeze' },
      creatures: ['corks'], unknown: 2, plants: [],
    },
    {
      id: 'ocean', name: 'The Ocean', where: 'Around the island',
      text: 'Deep water on every side. The northeast is marked off-limits on every military map.',
      notes: { Ground: 'Open sea', Water: 'Deep and cold', Weather: 'Changes fast' },
      creatures: [], unknown: 3, plants: [],
    },
  ],

  creatures: {
    bolf: { name: 'Bolf', area: 'mountains', short: 'Bear-sized', img: 'creatures/bolf', size: '1.75 m to the tips of its spikes',
      text: 'Its scales match the boulders on the peaks almost perfectly. It stays still until something walks too close.' },
    glama: { name: 'Glama', area: 'jungle', short: 'Llama-like grazer', img: 'creatures/glama', size: '2.42 m tall',
      text: 'A long-necked grazer that feeds on the jungle floor and lifts its head at the smallest sound.' },
    norkleian: { name: 'Norkleian', area: 'jungle', short: 'Walks on two legs or four', img: 'creatures/norkleian', size: '1.9 m to the plates, about 6.2 m long',
      text: 'The bumps on its neck are air sacs. It has a nose on each shoulder and two-fingered hands.' },
    spurodon: { name: 'Spurodon', area: 'swamp', short: 'Amphibian swamp crawler', img: 'creatures/spurodon', size: '0.83 m tall, about 5 m long',
      text: 'It walks like a crocodile and has grass growing on its back. Most of the time, only its eyes show above the water.' },
    nezpe: { name: 'Nezpe', area: 'swamp', short: 'Tree climber', img: 'creatures/nezpe', size: '0.97 m tall, about 2.5 m long',
      text: 'Climbs the swamp trees. Its bare, wrinkly skin looks like a naked mole rat\u2019s.' },
    girafitch: { name: 'Girafitch', area: 'grassland', short: 'Yellow and brown', img: 'creatures/girafitch', size: '5.5 m tall',
      text: 'Long legs, a long neck, and usually seen in small groups out on the open grass.' },
    spinosqualus: { name: 'Spinosqualus', area: 'desert', short: 'Walks on its back legs', img: 'creatures/spinosqualus', size: '2.4 m to the crest, about 7.4 m long',
      text: 'Pale fins where front legs would be, and a sail of quills along its tail that shows above the dune ridges.' },
    bemba: { name: 'Bemba', area: 'desert', short: 'Big insect-like creature', img: 'creatures/bemba', size: '0.6 m at the shoulder, 2.2 m to the clubs, about 4.3 m long',
      text: 'Walks on one pair of horse-hoof legs. Its long neck splits into two spiked clubs it uses to balance, and it has three larva-like eyes.' },
    wombattasurus: { name: 'Wombattasurus', area: 'desert', short: 'Burrower', img: 'creatures/wombattasurus', size: '1.56 m tall',
      text: 'Lives underground and bursts out of its burrow without warning.' },
    george: { name: 'George', area: 'jungle', short: 'The last cyclops', img: 'creatures/george', size: 'about 3 m tall',
      text: 'Every bridge on the island has a cyclops den underneath, but only one is still lived in. George wears heavy navy armor, has a bone spike where his left arm should be and a peg for a right leg. He\u2019s friendly, most of the time. You may need to save the whole cyclops species.' },
    kirrook: { name: 'Kirrook', area: 'grassland', short: 'The walking forest', img: 'creatures/kirrook', size: '97.3 m tall, about 49 m long',
      text: 'From far away it is just a stand of trees on a rocky outcrop. Its legs are bark-covered trunks, moss and shrubs grow all over its back, and it roots itself into the ground and stands still for hundreds of years. It has no nose: it breathes through its roots. Leave it alone. One swing of its horns wipes out anything that attacks it. Only a few are fully grown; most you\u2019ll see are the young ones, roaming the hills and eating grass.' },
    corks: { name: 'Corks', area: 'beaches', short: 'Ambush hunter', img: 'creatures/corks', size: '1.98 m to the crest, about 4 m long',
      text: 'Hides on the beaches disguised as a tasty-looking plant, then strikes. Built a lot like a raptor.' },
  },

  places: {
    'radio-tower': { name: 'Radio tower', area: 'mountains', x: 150, y: 74, img: 'tower', text: 'A metal mast on the highest ridge. Still standing, still silent.' },
    'lookout': { name: 'Lookout post', area: 'mountains', x: 266, y: 92, img: 'lookout', text: 'A concrete post that looks out over the sea to the northeast.' },
    'waterfall-cave': { name: 'Waterfall cave', area: 'jungle', x: 175, y: 116, text: 'Where the river drops out of the mountains and into the jungle.' },
    'bunker': { name: 'Bunker B-7', area: 'jungle', x: 198, y: 160, img: 'bunker', text: 'A blast door half swallowed by roots. It is shut tight.' },
    'ruins': { name: 'Old stone ruins', area: 'jungle', x: 172, y: 206, text: 'Older than anything else on the island. Nobody knows who built them.' },
    'rope-bridge': { name: 'Rope bridge', area: 'jungle', x: 157, y: 155, text: 'A sagging rope bridge high over the river, with a cyclops den dug out underneath.' },
    'stone-bridge': { name: 'Old stone bridge', area: 'jungle', x: 142, y: 183, text: 'A crumbling stone bridge. The den underneath is full of old bones and scratched-up walls.' },
    'log-bridge': { name: 'Log bridge', area: 'swamp', x: 124, y: 208, text: 'Fallen logs laid across the river where it slows down. Huge footprints lead into the den below.' },
    'research-camp': { name: 'Research camp', area: 'swamp', x: 90, y: 172, text: 'Tents and crates, left behind in a hurry.' },
    'jeep': { name: 'Sunken jeep', area: 'swamp', x: 114, y: 228, text: 'A military jeep, half under the water where the river ends.' },
    'outcrop-grove': { name: 'Grove on the outcrop', area: 'grassland', x: 268, y: 190, text: 'A stand of tall bare trunks on a rocky outcrop, roots dug deep into the stone. Some years it stands somewhere else.' },
    'lighthouse': { name: 'Lighthouse and pier', area: 'grassland', x: 300, y: 158, text: 'On the east coast. The only place a boat can tie up.' },
    'plane': { name: 'Crashed cargo plane', area: 'desert', x: 214, y: 262, img: 'plane', text: 'Its tail still sticks up out of the dunes.' },
    'fuel-depot': { name: 'Fuel depot', area: 'desert', x: 150, y: 284, text: 'Rows of fuel drums baking in the sun.' },
    'shipwreck': { name: 'Shipwreck', area: 'beaches', x: 80, y: 276, img: 'wreck', text: 'A rusted hull stuck on the southwest shore.' },
    'blast-site': { name: 'Blast site', area: 'ocean', x: 345, y: 45, img: 'blast', text: 'Off the northeast coast. Watch the trailer to see why.' },
  },

  links: {
    trailer: 'https://www.youtube.com/watch?v=Id7nrjgzcRc',
    github: 'https://github.com/TtGamer15/no-paws-land',
  },
};
