// @vitest-environment jsdom
// Bug Max 2026-11-07 : à la semaine du combat, ça bloque et le combat affiche
// « dans -1 sem. ». Ce test joue des centaines de semaines avec des combats
// réservés et vérifie qu'aucune semaine ne plante et qu'aucun combat n'est oublié.
import './setup-dom.js';
import { describe, it, expect, afterEach } from 'vitest';
import { createRng, setRng } from '../../src/core/rng.js';
import { worldGen, getState, nextWeek, propose } from '../../src/game/legacy.js';

afterEach(() => setRng(Math.random));
const giveBoxers = (S) => { for (const b of S.boxers.filter((x) => !x.mine && !x.champ && !x.retired).slice(0, 2)) { b.mine = true; b.contract = 400; b.loy = 90; b.salary = 0; } };

function play(seed, weeks) {
  setRng(createRng(seed));
  worldGen({ club: 'T', mgr: 'T', diff: 'normal', home: 'CA', slot: 1 });
  const S = getState();
  giveBoxers(S); S.money = 1e9;
  const errors = [], stale = [];
  for (let i = 0; i < weeks; i++) {
    if (S.event) S.event = null;
    if (S.neg) S.neg = null;
    if (S.queue.length) {
      const id = S.queue.shift(), f = S.fights.find((x) => x.id === id);
      if (f) { S.fights = S.fights.filter((x) => x !== f); for (const b of S.boxers) if (b.id === f.a || b.id === f.b) b.booked = false; }
      continue;
    }
    for (const me of S.boxers.filter((b) => b.mine && !b.booked && !b.inj)) {
      const op = S.boxers.find((o) => !o.mine && !o.booked && !o.inj && o.div === me.div && !o.champ);
      if (op) propose(me.id, op.id, { force: 1, week: S.t + 2 });
    }
    try { nextWeek(true); } catch (e) { errors.push(`t=${S.t} ${e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e}`); if (errors.length > 3) break; }
    for (const f of S.fights) if (f.week < S.t && !S.queue.includes(f.id)) stale.push(`t=${S.t} fight ${f.id} week ${f.week}`);
    if (stale.length) break;
  }
  return { errors, stale };
}

describe('semaines avec combats réservés', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    it(`graine ${seed} : aucune erreur, aucun combat oublié`, () => {
      const r = play(seed, 260);
      expect(r.errors).toEqual([]);
      expect(r.stale).toEqual([]);
    });
  }
});

describe('combat oublié (affichait « dans -1 sem. »)', () => {
  it('la semaine suivante ne passe pas : le combat en retard est joué d’abord', () => {
    setRng(createRng(11));
    worldGen({ club: 'T', mgr: 'T', diff: 'normal', home: 'CA', slot: 1 });
    const S = getState();
    giveBoxers(S);
    const me = S.boxers.find((b) => b.mine), op = S.boxers.find((o) => !o.mine && o.div === me.div && !o.champ);
    const f = propose(me.id, op.id, { force: 1, week: S.t + 2 });
    S.t = f.week + 1; // état cassé : la date du combat est passée sans qu'il soit joué
    S.queue = [];
    const t0 = S.t;
    try { nextWeek(true); } catch { /* l'écran de combat n'existe pas dans jsdom */ }
    expect(S.t).toBe(t0);
    expect(S.queue).toContain(f.id);
    expect(f.week).toBe(t0);
  });
});
