// Every character: four base moves and four awakening moves.
// To rename a move or retune it, change it here. What a move does is in moves.js under the same id.
// cost = energy, cd = cooldown in seconds.
const L = 'Left hand: OK sign, fist, open', R = 'Right hand: OK sign, fist, open';
const BOTH = 'Both hands: OK sign, fist, open. Then right fist, open';
const PALMS = 'Push both palms out, like a stop sign';
const GRAB = 'Close your hand on someone', SNAP = 'Touch thumb to middle finger';

export const CHARS = {
  bonkest: {
    name: 'The Bonkest', tag: 'Pull them in. Push them out.', awkName: 'Full Bonk',
    color: '#2f8cff', accent: '#ff3d52', skin: '#f0b98d',
    base: [
      { id: 'pull', name: 'Pull', sign: 'Left sign', cost: 18, cd: 4, info: 'Hold to aim, let go to yank them in', hand: L + ', aim, close and pull back' },
      { id: 'push', name: 'Push', sign: 'Right sign', cost: 18, cd: 4, info: 'Hold, let go: a dome shoves everyone away', hand: R + ', close and shove' },
      { id: 'uppercut', name: 'Uppercut', sign: 'Thumb + ring', cost: 22, cd: 6, info: 'Rising punch that launches them up', hand: 'Touch thumb to ring finger' },
      { id: 'barrage', name: 'Kick Barrage', sign: 'Thumb + middle', cost: 28, cd: 10, info: 'Spin kick, then 3 seconds of punches', hand: SNAP },
    ],
    awk: [
      { id: 'pullmax', name: 'Pull Max', sign: 'Left sign', cd: 9, info: 'Giant sphere that sucks people in and keeps them', hand: L + ', palm up, turn right hand above it a little' },
      { id: 'pushmax', name: 'Push Max', sign: 'Right sign', cd: 2.5, info: 'Hold to aim, let go to shoot. Try a frozen sphere', hand: R + ', finger gun to hold, drop your thumb to shoot' },
      { id: 'purple', name: 'Purple Ball', sign: 'Both signs', cd: 9, info: 'Blue and red combine and erase everything', hand: BOTH },
      { id: 'stop', name: 'Stop', sign: 'Palms out', cd: 16, info: 'Chamber: nobody inside can move, fight or see', hand: PALMS },
    ],
  },
  bessal: {
    name: 'The Bessal', tag: 'A cracked pot with something angry inside.', awkName: 'Let It Out',
    color: '#e2683c', accent: '#ffb02e', skin: '#b9583a',
    base: [
      { id: 'devil', name: 'Devil Strikes', cost: 18, cd: 5, info: 'Dash combo. In the air: slam down', sign: 'Thumb up, fist', hand: 'Thumbs up, then make a fist, then punch' },
      { id: 'double', name: 'Double Punch', cost: 15, cd: 4, info: 'Press again when it hits. Backs keep it going', sign: 'Thumb + middle', hand: 'Touch thumb to middle finger, punch, then punch again fast' },
      { id: 'bslam', name: 'Slam', cost: 24, cd: 8, info: 'Grab someone and slam them twice', sign: 'Grab, slam down', hand: 'Grab someone, then slam your hand down' },
      { id: 'counter', name: 'Counter', cost: 18, cd: 8, info: 'Stops a melee ability and hits back', sign: 'Fists in a plus', hand: 'Make a plus with your two fists' },
    ],
    awk: [
      { id: 'slices', name: 'Slices', cd: 6, info: 'A second of slashes on someone close', sign: 'Drop your thumb', hand: 'Thumb, index and middle finger out, then drop your thumb' },
      { id: 'flamearrow', name: 'Flame Arrow', cd: 6, info: 'Hold to aim, let go: a pillar of fire', sign: 'Clap, pinch', hand: 'Clap, make a left fist, pinch it with your right hand, let go to shoot' },
      { id: 'rushdown', name: 'Rush Down', cd: 9, info: 'Carry them, kick them up, slam them down', sign: 'Thumb up, fist', hand: 'Thumbs up, then make a fist, then punch' },
      { id: 'chamber', name: 'Slashing Chamber', cd: 18, info: 'Chamber: slashes everyone inside each second', sign: 'Finger circle', hand: 'Make a circle with all your fingers' },
    ],
  },
  jackpot: {
    name: 'Jackpot Man', tag: 'The house always wins. He is the house.', awkName: 'JACKPOT',
    color: '#f5b81f', accent: '#17a673', skin: '#d9a066',
    base: [
      { id: 'coins', name: 'Coin Shot', sign: 'Left sign', cost: 14, cd: 3, info: 'Fire five heavy coins', hand: L },
      { id: 'pinball', name: 'Pinball', sign: 'Right sign', cost: 18, cd: 5, info: 'A steel ball that bounces off walls', hand: R },
      { id: 'cashgrab', name: 'Cash Grab', sign: 'Grab', cost: 10, cd: 8, info: 'Steal health and energy', hand: GRAB },
      { id: 'reels', name: 'Spin the Reels', sign: 'Thumb + middle', cost: 25, cd: 9, info: 'Heal, speed, blast, energy or awakening', hand: SNAP },
    ],
    awk: [
      { id: 'coinstorm', name: 'Coin Storm', sign: 'Left sign', cd: 5, info: 'A firehose of coins', hand: L },
      { id: 'megaball', name: 'Mega Pinball', sign: 'Right sign', cd: 5, info: 'Giant ball that bounces, then explodes', hand: R },
      { id: 'goldrush', name: 'Gold Rush', sign: 'Both signs', cd: 8, info: 'Charge through people and walls', hand: BOTH },
      { id: 'lucky777', name: 'Lucky 777', sign: 'Palms out', cd: 14, info: 'Drop a giant slot machine from the sky', hand: PALMS },
    ],
  },
};
export const IDS = Object.keys(CHARS);
export const KEYS = ['1', '2', '3', '4'];
export const PADS = ['L trigger', 'L grip', 'R trigger', 'R grip'];
export const AWAKE_TIME = 40;
// These charge while the key or button is held and go off when you let go.
export const HOLD = new Set(['pull', 'push', 'pushmax', 'flamearrow']);
// Chambers have to charge first, and two of them close together start a chamber war.
export const CHAMBER = new Set(['stop', 'chamber']);
export const CHARGE = 2, WAR_TIME = 5, WAR_RANGE = 16;
// What The Bessal's Counter works on.
export const MELEE = new Set(['devil', 'double', 'sparkpunch', 'bslam', 'rushdown', 'uppercut', 'barrage', 'cashgrab', 'goldrush']);
