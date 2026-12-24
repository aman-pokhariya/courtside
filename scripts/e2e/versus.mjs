// Games against other legends: H-O-R-S-E, 1 on 1 and 3 on 3, with a keyboard
// and with the buttons of a phone.
// Goes through the menus like a player would, picks an opponent and a
// difficulty, plays the first turns, jumps close to the end of the game
// (window.__game only exists on the dev server) and checks the results.
//   node scripts/e2e/versus.mjs [horse] [one-on-one] [three-on-three] [phone] [phone-teams]     (dev server on BASE, default http://127.0.0.1:5190)
//   VENUE=gully node scripts/e2e/versus.mjs
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { ROSTER } from '../../src/game/characters/roster.js';
import { BASE, INSTALL_APP_MODULE, ROOT, watchPage, withBrowser } from './lib/browser.mjs';

const VENUE = process.env.VENUE || 'park';
const wanted = process.argv.slice(2);
const shots = path.join(ROOT, 'screenshots');
let failed = 0;
const log = (step, ok, detail = '') => {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail !== '' ? `  -  ${detail}` : ''}`);
};

// holder, me: numbers in the list of players
const readGame = (page) => page.evaluate(() => {
  const { state, court } = window.__game;
  return { ...state, holder: court.players.indexOf(court.ball.holder), me: court.players.indexOf(court.me), locked: court.locked, players: court.players.map(({ character, position }) => ({ id: character.id, x: position.x, z: position.z })) };
});
const until = async (page, test, ms = 15000) => {
  const end = Date.now() + ms;
  for (;;) {
    const state = await readGame(page);
    if (test(state) || Date.now() > end) return state;
    await page.waitForTimeout(100);
  }
};

async function open(page, mode) {
  await page.getByTestId('play').click();
  await page.getByTestId('legend-lebron').click();
  await page.getByTestId('pick-legend').click();
  await page.getByTestId(`venue-${VENUE}`).click();
  await page.getByTestId('pick-venue').click();
  await page.getByTestId(`mode-${mode}`).click();
}

// Shoot: hold Space until the needle is in the green.
async function shoot(page) {
  await page.keyboard.down('Space');
  await page.evaluate(() => new Promise((resolve) => {
    const { me } = window.__game.court;
    const wait = () => (me.charge.value >= 0.74 && me.isCharging ? resolve() : requestAnimationFrame(wait));
    wait();
  }));
  await page.keyboard.up('Space');
}

const action = (page) => page.evaluate(() => window.__game.court.me.action);
// The ball goes to the computer, everybody is in place.
const theirBall = async (page) => {
  await page.evaluate(() => window.__game.toPlaces(1, true));
  return until(page, (s) => s.phase === 'live');
};

async function horse(page) {
  await open(page, 'horse');
  const first = await page.getByTestId('rival').innerText();
  await page.getByTestId('next-rival').click();
  const second = await page.getByTestId('rival').innerText();
  log('another opponent can be picked, never yourself', first !== second && !/LeBron/.test(first + second), `${first} -> ${second}`);
  await page.getByTestId('difficulty-hard').click();
  await page.waitForTimeout(3500);
  await page.screenshot({ path: path.join(shots, 'vs-01-menu.png') });
  await page.getByTestId('start-mode').click();
  await page.getByTestId('pause').waitFor({ timeout: 30000 });
  let state = await until(page, (s) => !s.locked);
  log('the game starts after the countdown', !state.locked && state.turn === 0);
  log('difficulty and opponent are taken over', await page.evaluate(() => window.__game.difficulty === 'hard') && second.toLowerCase().includes(state.players[1].id.slice(0, 4)), state.players[1].id);

  await shoot(page);
  state = await until(page, (s) => s.shots === 1);
  log('your shot is decided and it is the computer\'s turn', state.shots === 1 && state.turn === 1, `made: ${state.makes[0]}`);
  state = await until(page, (s) => s.shots === 2);
  log('the computer shoots by itself', state.shots === 2, `made: ${state.makes[1]}`);
  const covered = await page.evaluate(() => {
    const box = document.querySelector('[data-hud="score"]').getBoundingClientRect();
    return box.right > innerWidth * 0.38;
  });
  log('the panel stays in its corner', !covered);
  await page.screenshot({ path: path.join(shots, 'vs-02-horse.png') });

  // One letter away from the end.
  await page.evaluate(() => {
    const game = window.__game;
    game.set({ letters: [1, 4], target: { x: 0, z: -12, zone: 'mid', style: null, label: 'test' }, turn: 1, setter: 0 });
    game.decide({ player: game.players[1], made: false, x: 0, z: -12, zone: 'mid' });
  });
  await page.getByTestId('final-score').waitFor({ timeout: 8000 });
  log('five letters end the game', (await page.getByTestId('final-score').innerText()) === 'YOU WIN!');
  await page.screenshot({ path: path.join(shots, 'vs-03-results.png') });
  await page.getByRole('button', { name: 'Play again' }).click();
  await page.waitForTimeout(400);
  state = await until(page, (s) => !s.locked);
  log('play again starts from zero', state.letters.join() === '0,0' && state.shots === 0);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Mode' }).click();
  const record = await page.locator('section').innerText();
  log('the menu counts won games', /Won 1, lost 0/.test(record));
  await page.getByTestId('mode-shootaround').click();
  await page.getByTestId('start-mode').click();
  await page.waitForTimeout(1500);
  log('alone again in Shootaround', await page.evaluate(async () => (await window.__appModule('/src/game/state/live.js')).live.players.length) === 1);
}

async function oneOnOne(page) {
  await open(page, 'one-on-one');
  await page.getByTestId('difficulty-easy').click();
  await page.waitForTimeout(3500);
  await page.getByTestId('start-mode').click();
  await page.getByTestId('pause').waitFor({ timeout: 30000 });
  let state = await until(page, (s) => !s.locked && s.phase === 'live');
  log('you start with the ball', state.holder === 0 && state.ball === 0);

  // Attack
  const before = state.players[0];
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyD');
  state = await readGame(page);
  log('D dribbles to the right', state.players[0].x > before.x + 0.8, `${(state.players[0].x - before.x).toFixed(2)} m`);
  await page.keyboard.press('KeyF');
  log('F fakes a shot while you have the ball', (await action(page)) === 'faking');
  await page.waitForTimeout(1000);
  await shoot(page);
  state = await until(page, (s) => s.stats[0].attempts === 1);
  const [{ attempts, makes, points }] = state.stats;
  log('your shot counts', attempts === 1 && state.scores[0] === points && points >= makes, `${makes ? 'made' : 'missed'}, ${state.scores.join(':')}`);
  await page.screenshot({ path: path.join(shots, 'vs-11-attack.png') });

  // Defence: the same keys do something else.
  state = await theirBall(page);
  log('the computer has the ball', state.holder === 1 && state.ball === 1);
  log('the hint says what to do', /DEFEND/i.test(await page.getByTestId('hint').innerText()));
  await page.keyboard.press('Space');
  log('Space jumps in defence', (await action(page)) === 'jumping');
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(shots, 'vs-12-defence.png') });
  await theirBall(page);
  await page.evaluate(() => { const { me, players: [, rival] } = window.__game.court; me.place(rival.position.x, rival.position.z - 1, rival.position); });
  await page.keyboard.press('KeyF');
  log('F grabs at the ball in defence', ['reaching', 'free'].includes(await action(page)));

  // After a basket everybody walks back by themselves, whatever you press.
  await theirBall(page);
  await page.evaluate(() => { const game = window.__game; const player = game.players[1]; game.court.finishShot(false); game.decide({ player, made: true, three: false, zone: 'mid' }); });
  await page.keyboard.down('KeyW');
  state = await until(page, (s) => s.phase === 'live', 9000);
  await page.keyboard.up('KeyW');
  log('after a basket the other side gets the ball at the top', state.phase === 'live' && state.holder === 0 && state.players[0].z > -9.6, `z ${state.players[0].z.toFixed(1)}`);

  await page.evaluate(() => { const game = window.__game; game.set({ scores: [9, 4], phase: 'live' }); game.decide({ player: game.players[0], made: true, three: true, zone: 'three' }); });
  await page.getByTestId('final-score').waitFor({ timeout: 8000 });
  log('11 points win', (await page.getByTestId('final-score').innerText()) === 'YOU WIN!');
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(shots, 'vs-13-results.png') });
  await page.getByRole('button', { name: 'Play again' }).click();
  await page.waitForTimeout(400);
  state = await until(page, (s) => !s.locked);
  log('play again starts from zero', state.scores.join() === '0,0' && state.holder === 0);
}

async function threeOnThree(page) {
  await open(page, 'three-on-three');
  // The ids of the legends in both boxes.
  const teams = async () => [await page.getByTestId('mates').innerText(), await page.getByTestId('rivals').innerText()]
    .map((text) => ROSTER.filter(({ shortName }) => text.includes(shortName)).sort((a, b) => text.indexOf(a.shortName) - text.indexOf(b.shortName)).map(({ id }) => id));
  const first = await teams();
  log('two teams of three different legends, you are in the first one', new Set(first.flat()).size === 6 && first[0][0] === 'lebron', first.map((team) => team.join(' ')).join(' | '));
  let mixed = first;
  for (let i = 0; i < 6 && mixed.join() === first.join(); i += 1) {
    await page.getByTestId('mix-teams').click();
    mixed = await teams();
  }
  log('"Mix" makes new teams', mixed.join() !== first.join() && new Set(mixed.flat()).size === 6 && mixed[1][0] === first[1][0]);
  await page.getByTestId('length-short').click();
  await page.getByTestId('difficulty-easy').click();
  await page.waitForTimeout(6000); // all five walk on
  await page.screenshot({ path: path.join(shots, 'vs-31-menu.png') });
  await page.getByTestId('start-mode').click();
  await page.getByTestId('pause').waitFor({ timeout: 60000 });
  let state = await until(page, (s) => !s.locked && s.phase === 'live', 25000);
  log('six players, and you start with the ball', state.players.length === 6 && state.holder === 0 && state.me === 0);
  log('they are the ones from the menu', state.players.map(({ id }) => id).join() === mixed.flat().join(), state.players.map(({ id }) => id).join(' '));
  log('the short game: 5 minutes, 12 seconds to shoot', /^(5:00|4:5\d)$/.test(await page.getByTestId('clock').innerText()) && Number(await page.getByTestId('shot-clock').innerText()) <= 12, `${await page.getByTestId('clock').innerText()}, ${await page.getByTestId('shot-clock').innerText()}`);

  // E passes, and then you are the one who caught it.
  await page.keyboard.press('KeyE');
  state = await until(page, (s) => s.holder > 0, 3000);
  log('E passes to a teammate, who you play from now on', [1, 2].includes(state.holder) && state.me === state.holder, `player ${state.holder}`);
  await page.screenshot({ path: path.join(shots, 'vs-32-pass.png') });

  // Defence: Q changes who you play.
  state = await theirBall(page);
  log('the computer attacks', state.holder === 3 && state.ball === 1);
  await page.keyboard.press('KeyQ');
  const after = await readGame(page);
  log('Q switches to a teammate', after.me !== state.me && after.me < 3, `${state.me} -> ${after.me}`);
  await page.screenshot({ path: path.join(shots, 'vs-33-defence.png') });

  // The shot clock.
  await page.evaluate(() => { const game = window.__game; game.toPlaces(0, true); });
  await until(page, (s) => s.phase === 'live');
  await page.evaluate(() => { window.__game.shotLeft = 0.05; });
  state = await until(page, (s) => s.phase === 'whistle', 2000);
  const call = await page.getByText('SHOT CLOCK').first().waitFor({ timeout: 2000 }).then(() => true, () => false);
  await page.screenshot({ path: path.join(shots, 'vs-34-shot-clock.png') });
  log('too slow: the other team gets the ball', state.phase === 'whistle' && state.ball === 1 && call);
  state = await until(page, (s) => s.phase === 'live' && s.holder === 3, 9000);
  log('play goes on by itself', state.phase === 'live' && state.holder === 3);

  // A tie when the time is up.
  await page.evaluate(() => { const game = window.__game; game.toPlaces(0, true); game.set({ scores: [7, 7] }); });
  await until(page, (s) => s.phase === 'live');
  await page.evaluate(() => { window.__game.left = 0.05; });
  state = await until(page, (s) => s.overtime, 2000);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(shots, 'vs-35-overtime.png') });
  log('a tie goes into overtime', state.overtime && !state.over && (await page.getByTestId('clock').innerText()) === 'OVERTIME');
  await until(page, (s) => s.phase === 'live', 9000);
  await page.evaluate(() => { const game = window.__game; game.court.finishShot(false); game.decide({ player: game.players[2], made: true, three: true, zone: 'three' }); });
  await page.getByTestId('final-score').waitFor({ timeout: 8000 });
  log('2 points in overtime win', (await page.getByTestId('final-score').innerText()) === 'YOU WIN!' && (await page.locator('[role="dialog"] tbody tr').count()) === 6);
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(shots, 'vs-36-results.png') });
  await page.getByRole('button', { name: 'Play again' }).click();
  await page.waitForTimeout(400);
  state = await until(page, (s) => !s.locked);
  log('play again starts from zero', state.scores.join() === '0,0' && state.holder === 0 && !state.overtime);
}

// On a phone: the buttons change with who has the ball.
async function phone(page) {
  await page.goto(`${BASE}/?legend=curry&rival=iverson&venue=${VENUE}&difficulty=easy&autostart=one-on-one`);
  await page.getByTestId('pause').waitFor({ timeout: 40000 });
  await until(page, (s) => !s.locked && s.phase === 'live', 25000);
  const buttons = async () => (await page.locator('[data-hud="touch-right"] button').allInnerTexts()).join(' ');
  log('with the ball: shoot, fake, step back', /SHOOT/.test(await buttons()) && /FAKE/.test(await buttons()) && /BACK/.test(await buttons()), await buttons());
  await theirBall(page);
  await page.waitForTimeout(150);
  log('without the ball: jump and steal', /JUMP/.test(await buttons()) && /STEAL/.test(await buttons()) && !/BACK/.test(await buttons()), await buttons());
  await page.locator('[data-hud="touch-right"] button').last().tap();
  log('the big button jumps', (await action(page)) === 'jumping');
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(shots, 'vs-21-phone.png') });
  await checkButtons(page);
}

async function checkButtons(page) {
  const boxes = await page.evaluate(() => [...document.querySelectorAll('[data-hud="score"], [data-hud="touch-right"] button, [data-hud="joystick"], [data-testid="pause"]')].map((el) => el.getBoundingClientRect()).map(({ left, right, top, bottom }) => ({ left, right, top, bottom })));
  const apart = boxes.every((a, i) => boxes.every((b, j) => i >= j || a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1));
  log('no button covers another', apart && boxes.every(({ left, right }) => left >= 0 && right <= 390));
}

async function phoneTeams(page) {
  await page.goto(`${BASE}/?legend=curry&rival=iverson&venue=${VENUE}&difficulty=easy&length=short&autostart=three-on-three`);
  await page.getByTestId('pause').waitFor({ timeout: 60000 });
  await until(page, (s) => !s.locked && s.phase === 'live', 40000);
  const button = (name) => page.getByRole('button', { name, exact: true });
  await page.screenshot({ path: path.join(shots, 'vs-41-phone-attack.png') });
  // A phone's picture is narrow: put a teammate far to the right of it.
  const marks = await page.evaluate(async () => {
    const { court } = window.__game;
    for (let i = 0; i < 20; i += 1) {
      Object.assign(court.players[1].position, { x: court.me.position.x + 9, z: court.me.position.z - 3 });
      await new Promise(requestAnimationFrame);
    }
    return [...document.querySelectorAll('[data-testid="edge-mark"]')].filter((mark) => mark.style.opacity === '1').map((mark) => mark.dataset.side);
  });
  log('a mark at the edge shows a teammate outside the picture', marks.includes('right'), marks.join(', '));
  await button('Pass').tap();
  const state = await until(page, (s) => s.holder > 0, 3000);
  log('the button passes', [1, 2].includes(state.holder) && state.me === state.holder);
  const { me } = await theirBall(page);
  await button('Play another teammate').tap();
  log('the button switches', (await readGame(page)).me !== me);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(shots, 'vs-42-phone-defence.png') });
  await checkButtons(page);
}

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const GAMES = { horse, 'one-on-one': oneOnOne, 'three-on-three': threeOnThree, phone, 'phone-teams': phoneTeams };
await mkdir(shots, { recursive: true });
await withBrowser(async (browser) => {
  for (const mode of wanted.length ? wanted : Object.keys(GAMES)) {
    const context = await browser.newContext(mode.startsWith('phone') ? PHONE : { viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    await page.addInitScript((quality) => localStorage.setItem('courtside:settings', JSON.stringify({ quality, sound: false, music: false })), mode.startsWith('phone') ? 'low' : 'medium');
    const watch = watchPage(page);
    await page.goto(BASE);
    await page.evaluate(INSTALL_APP_MODULE);
    try {
      await GAMES[mode](page);
    } catch (error) {
      log(`${mode}: the test itself stopped`, false, error.message.split('\n')[0]);
      await page.screenshot({ path: path.join(shots, `vs-${mode}-stopped.png`) });
    }
    const errors = [...watch.errors, ...watch.pageErrors];
    log(`${mode}: no errors in the console`, errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }
});
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
