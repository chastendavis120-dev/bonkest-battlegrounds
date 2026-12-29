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
      { id: 'pull', name: 'Pull', cost: 18, cd: 4, info: 'Hold to aim, let go to yank them in', hand: L + ', aim, close and pull back' },
      { id: 'push', name: 'Push', cost: 18, cd: 4, info: 'Hold, let go: a dome shoves everyone away', hand: R + ', close and shove' },
      { id: 'uppercut', name: 'Uppercut', cost: 22, cd: 6, info: 'Rising punch that launches them up', hand: 'Touch thumb to ring finger' },
      { id: 'barrage', name: 'Kick Barrage', cost: 28, cd: 10, info: 'Spin kick, then 3 seconds of punches', hand: SNAP },
    ],
    awk: [
      { id: 'pullmax', name: 'Pull Max', cd: 9, info: 'Giant sphere that sucks people in and keeps them', hand: L + ', palm up, turn right hand above it a little' },
      { id: 'pushmax', name: 'Push Max', cd: 2.5, info: 'Hold to aim, let go to shoot. Try a frozen sphere', hand: R + ', finger gun to hold, drop your thumb to shoot' },
      { id: 'purple', name: 'Purple Ball', cd: 9, info: 'Blue and red combine and erase everything', hand: BOTH },
      { id: 'stop', name: 'Stop', cd: 16, info: 'Dome: nobody inside can move, fight or see', hand: PALMS },
    ],
  },
  bessal: {
    name: 'The Bessal', tag: 'A cracked pot with something angry inside.', awkName: 'Let It Out',
    color: '#e2683c', accent: '#ffb02e', skin: '#b9583a',
    base: [
      { id: 'double', name: 'Double Punch', cost: 15, cd: 4, info: 'When it hits, press again fast for sparks', hand: L + '. When it hits, swing again fast' },
      { id: 'shards', name: 'Pot Shards', cost: 15, cd: 4, info: 'Throw a fan of sharp clay', hand: R },
      { id: 'slam', name: 'Slam Dunk', cost: 25, cd: 8, info: 'Grab someone and plant them', hand: GRAB },
      { id: 'stomp', name: 'Big Stomp', cost: 25, cd: 8, info: 'Shockwave that launches everyone', hand: SNAP },
    ],
    awk: [
      { id: 'cleave', name: 'Hot Cleave', cd: 3, info: 'Wide slash that cuts buildings', hand: L },
      { id: 'lava', name: 'Lava Spit', cd: 5, info: 'Lob a lava bomb that leaves a pool', hand: R },
      { id: 'meteor', name: 'Meteor Drop', cd: 8, info: 'Leap up and crash where you aim', hand: BOTH },
      { id: 'shatter', name: 'Shatter Storm', cd: 14, info: 'Slashes fill the area around you', hand: PALMS },
    ],
  },
  jackpot: {
    name: 'Jackpot Man', tag: 'The house always wins. He is the house.', awkName: 'JACKPOT',
    color: '#f5b81f', accent: '#17a673', skin: '#d9a066',
    base: [
      { id: 'coins', name: 'Coin Shot', cost: 14, cd: 3, info: 'Fire five heavy coins', hand: L },
      { id: 'pinball', name: 'Pinball', cost: 18, cd: 5, info: 'A steel ball that bounces off walls', hand: R },
      { id: 'cashgrab', name: 'Cash Grab', cost: 10, cd: 8, info: 'Steal health and energy', hand: GRAB },
      { id: 'reels', name: 'Spin the Reels', cost: 25, cd: 9, info: 'Heal, speed, blast, energy or awakening', hand: SNAP },
    ],
    awk: [
      { id: 'coinstorm', name: 'Coin Storm', cd: 5, info: 'A firehose of coins', hand: L },
      { id: 'megaball', name: 'Mega Pinball', cd: 5, info: 'Giant ball that bounces, then explodes', hand: R },
      { id: 'goldrush', name: 'Gold Rush', cd: 8, info: 'Charge through people and walls', hand: BOTH },
      { id: 'lucky777', name: 'Lucky 777', cd: 14, info: 'Drop a giant slot machine from the sky', hand: PALMS },
    ],
  },
};
export const IDS = Object.keys(CHARS);
export const KEYS = ['1', '2', '3', '4'];
export const PADS = ['L trigger', 'L grip', 'R trigger', 'R grip'];
export const AWAKE_TIME = 40;
// These charge while the key or button is held and go off when you let go.
export const HOLD = new Set(['pull', 'push', 'pushmax']);
