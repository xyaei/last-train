export const LINES = [
  { l: 'S', name: 'Sakura', c: '#F07FA0' }, { l: 'M', name: 'Mint', c: '#36C9A7' }, { l: 'K', name: 'Koi', c: '#F2723F' }, { l: 'T', name: 'Tetsu', c: '#8FB3D9' },
  { l: 'Y', name: 'Yuzu', c: '#F3CB3E' }, { l: 'F', name: 'Fuji', c: '#A98BE8' }, { l: 'N', name: 'Nami', c: '#3E9BE8' }, { l: 'B', name: 'Beni', c: '#DE3F4F' },
];
export const CARDS = {
  steal: { g: '盗', n: 'Pickpocket', d: 'Take 100 points from a team.', at: 1 }, freeze: { g: '凍', n: 'Frozen account', d: 'A team earns no points for 3 minutes.', at: 1 },
  double: { g: '倍', n: 'Double fare', d: 'Your next solve pays double.' }, swap: { g: '換', n: 'Swap seats', d: 'Trade scores with a team, up to 300 points. Off in the last 10 minutes.', at: 1 },
  shield: { g: '守', n: 'Firewall', d: 'Blocks the next talisman used on you.' }, fakes: { g: '偽', n: 'Ghost stations', d: 'Fill a team map with fake challenges for 3 minutes.', at: 1 },
  imposter: { g: '面', n: 'Imposter', d: 'For 2 minutes your team looks like theirs. Lift 75 points by touching them.', at: 1 }, identity: { g: '名', n: 'Identity theft', d: 'You get half of their next solve within 5 minutes.', at: 1 },
  intel: { g: '嘘', n: 'Bad intel', d: 'The next clue they buy is a lie.', at: 1 }, blackout: { g: '闇', n: 'Blackout', d: 'A team loses its map for 60 seconds.', at: 1 },
  clues: { g: '告', n: 'Informant', d: 'Two more free clues.' },
  ghost: { g: '霊', n: 'Ghost walk', d: 'No creature can see or hear you for 40 seconds.', power: 1 }, xray: { g: '視', n: 'X-ray eyes', d: 'See people, items, boxes and creatures through walls for 45 seconds.', power: 1 },
  blink: { g: '跳', n: 'Blink', d: 'Jump straight to your nearest teammate. With nobody around, to a safe lamp.', power: 1 }, life: { g: '命', n: 'Second skin', d: 'The next creature that grabs you gets nothing.', power: 1 },
  jail: { g: '破', n: 'Jailbreak', d: 'Frees everyone on your team who is frozen or locked in a tube, you too.', power: 1 }, banish: { g: '祓', n: 'Exorcism', d: 'Every creature within 40 meters is stunned for 20 seconds.', power: 1 }, genius: { g: '智', n: 'Genius', d: 'The next step you open shows both clues for free.', power: 1 }, bounty: { g: '狩', n: 'Bounty', d: 'Collectors hunt a team for 90 seconds.', at: 1 },
};
export const TOOLS = {
  stun: { n: 'Stun baton', d: 'Freeze an enemy up close for 60 seconds.' }, trap: { n: 'Mousetrap', d: 'Leave it on the floor. Snaps on enemies.' }, smoke: { n: 'Smoke can', d: 'Hides everyone inside, and hides you from Collectors.' },
  emp: { n: 'EMP bomb', d: 'Four second fuse. Kicks enemies off their challenge.' }, decoy: { n: 'Decoy marker', d: 'Puts one fake challenge on every enemy map.' }, scramble: { n: 'Flipped signs', d: 'Spins the nearest enemy team map for 30 seconds.' },
  key: { n: 'Skeleton key', d: 'Skips one step at an easy or medium lock, door or safe.' }, siren: { n: 'False alarm', d: 'Every Collector runs to this spot.' }, energy: { n: 'Energy drink', d: 'Run much faster for 20 seconds.' },
};
export const SPEED = { walk: 5, run: 8.2, energy: 11.5, bike: 14 };
export const USE = 3.4, LOCK = 60000; // a wrong answer locks that case for your team this long
export const CATCH = { mark: 25, take: 50, markMs: 15000, tubeMs: 60000, reach: 1.5, grabMs: 3000, press: 9, more: 3, calm: 90000, free: 12000, leave: 45000, memory: 300000, ransom: 30, hold: 2000, pull: 4000 }; // what being caught costs. A creature first grabs you: press free in time (press, then more each time within calm) or flash your light, and it lets go
export const PERCH_MS = 20000, FLASH_MS = 8000;
// What hunts here. Each one has a single rule that beats it.
export const MONSTERS = {
  col: { n: 'A Collector', c: '#ff5040', d: 'Break its line of sight.' }, op: { n: 'The Operator', c: '#6fc8ff', d: 'It only moves when nobody looks at it.' },
  com: { n: 'The Commuter', c: '#ffd23f', d: 'It walks behind you. Turn around and it runs.' }, lis: { n: 'The Listener', c: '#ff86cf', d: 'It is blind. Walk or stand still and it loses you.' },
  bri: { n: 'The Paper Bride', c: '#c99bff', d: 'She always finds you, slowly. Flash your light to burn her away.' }, dro: { n: 'The Drowned', c: '#5cf0a0', d: 'It hates light. Keep your flashlight on it.' },
};
export const STAGE = 40; // points for every finished stage of an investigation. Closing it pays the rest, so all of it together is 450
export const PART = 50; // kept for each finished step when another team closes a first team only case
