import { test } from "node:test";
import assert from "node:assert/strict";
import { Terrain } from "../src/engine.ts";
test("carving creates a collision hole below the surface", () => {
  const t = new Terrain(1, 0);
  assert.equal(t.solid(400, 440), true);
  t.carve(400, 440, 32);
  assert.equal(t.solid(400, 440), false);
  assert.equal(t.solid(450, 440), true);
});
import { Game, projectileStep, DT, type Projectile } from "../src/engine.ts";
const shot = (): Projectile => ({
  x: 400,
  y: 50,
  vx: 120,
  vy: -20,
  age: 0,
  weapon: "pod",
});
test("fixed steps are deterministic and wind changes flight", () => {
  const t = new Terrain(1, 0),
    a = shot(),
    b = shot(),
    c = shot();
  for (let i = 0; i < 60; i++) {
    projectileStep(a, t, 20);
    projectileStep(b, t, 20);
    projectileStep(c, t, -20);
  }
  assert.deepEqual(a, b);
  assert.ok(a.x > c.x + 19);
  assert.ok(a.y > 50);
});
test("swept impact cannot cross thin turf", () => {
  const t = new Terrain(1, 0);
  t.cells.fill(0);
  for (let y = 0; y < 270; y++) t.cells[y * 480 + 250] = 1;
  const p = shot();
  p.vx = 12000;
  assert.equal(projectileStep(p, t, 0), true);
  assert.ok(p.x <= 503);
});
test("grenade bounces and fuse is bounded", () => {
  const t = new Terrain(1, 0),
    p = shot();
  p.weapon = "bomb";
  p.y = t.surface(400) - 1;
  p.vx = 0;
  p.vy = 100;
  assert.equal(projectileStep(p, t, 0), false);
  assert.ok(p.vy < 0);
  let end = false;
  for (let i = 0; i < 150 && !end; i++) end = projectileStep(p, t, 0);
  assert.equal(end, true);
  assert.ok(p.age < 2.6);
});
test("blast carves turf, falls off, and knocks creatures away", () => {
  const g = new Game();
  g.units[0].x = 400;
  g.units[0].y = 350;
  g.units[1].x = 440;
  g.units[1].y = 350;
  g.units[2].x = 600;
  g.explode(400, 350, "bomb");
  assert.ok(g.units[0].hp < g.units[1].hp);
  assert.equal(g.units[2].hp, 100);
  assert.ok(g.units[0].vy < 0);
  assert.ok(g.units[1].vx > 0);
  assert.equal(g.terrain.solid(400, 400), false);
});
test("one volley consumes ammo once; pause prevents all simulation", () => {
  const g = new Game();
  g.weapon = "bomb";
  assert.ok(g.fire());
  assert.equal(g.fire(), false);
  assert.equal(g.captain.bombs, 2);
  g.paused = true;
  const before = g.save();
  for (let i = 0; i < 120; i++) g.step();
  assert.equal(g.save(), before);
});
test("empty bomb inventory is illegal; glove ends the turn", () => {
  const g = new Game();
  g.weapon = "bomb";
  g.captain.bombs = 0;
  assert.equal(g.fire(), false);
  g.weapon = "glove";
  assert.equal(g.fire(), true);
  assert.equal(g.phase, "settle");
});
test("water kills and simultaneous elimination draws", () => {
  const g = new Game();
  g.units.forEach((u) => (u.y = 510));
  g.step();
  assert.equal(g.phase, "over");
  assert.equal(g.winner, null);
});
test("active death rotates to a live captain; timer eventually rotates", () => {
  const g = new Game();
  g.captain.hp = 0;
  for (let i = 0; i < 400; i++) g.step();
  assert.ok(g.captain.hp > 0);
  assert.ok(g.turn >= 2);
  const h = new Game(42, 0, "hotseat");
  for (let i = 0; i < 1900; i++) h.step();
  assert.equal(h.team, 1);
});
test("spawn placement is dry and on turf on every map", () => {
  for (let map = 0; map < 3; map++) {
    const g = new Game(42, map);
    for (const u of g.units) {
      assert.ok(u.y + 7 < g.water);
      assert.equal(g.terrain.solid(u.x, u.y), false);
      assert.equal(g.terrain.solid(u.x, u.y + 10), true);
    }
  }
});
test("carved ground makes a creature fall and settle", () => {
  const g = new Game();
  const u = g.captain,
    y = u.y;
  g.terrain.carve(u.x, u.y + 25, 35);
  for (let i = 0; i < 120; i++) g.step();
  assert.ok(u.y > y + 10);
  assert.ok(u.grounded);
});
test("reload faithfully continues in-flight volley; corrupt save rejected", () => {
  const a = new Game();
  a.fire();
  for (let i = 0; i < 25; i++) a.step();
  const b = Game.load(a.save());
  for (let i = 0; i < 100; i++) {
    a.step();
    b.step();
  }
  assert.equal(a.save(), b.save());
  assert.throws(() => Game.load("{}"));
});
test("AI legal finite complete matches across maps, including trapped survivors", () => {
  for (let map = 0; map < 3; map++) {
    const g = new Game(42, map, "hotseat");
    let ticks = 0;
    while (g.phase !== "over" && ticks < 100000) {
      if (g.phase === "aim") {
        Object.assign(g, g.plan());
        assert.equal(g.fire(), true);
      }
      g.step();
      ticks++;
    }
    assert.equal(g.phase, "over");
    assert.ok(g.turn <= 51);
  }
});
test("malformed saves cannot crash or freeze simulation", () => {
  for (const mutate of [
    (s: any) => (s.active = 0.5),
    (s: any) => {
      s.phase = "flight";
      s.projectile = null;
    },
    (s: any) => (s.units[0].id = 8),
    (s: any) => (s.projectile = { x: 0 }),
  ]) {
    const d = JSON.parse(new Game().save());
    mutate(d.state);
    assert.throws(() => Game.load(JSON.stringify(d)));
  }
});
test("aim commands obey pause and volley locks", () => {
  const g = new Game();
  g.paused = true;
  g.configure({ angle: 5, power: 10, weapon: "glove" });
  assert.equal(g.angle, 45);
  g.paused = false;
  g.fire();
  g.configure({ angle: 5 });
  assert.equal(g.angle, 45);
});
test("inaccessible opposing survivors terminate at the tide", () => {
  const g = new Game(42, 0, "hotseat");
  g.units.forEach((u, i) => {
    u.hp = i === 0 || i === 5 ? 100 : 0;
    u.x = i === 0 ? 20 : 940;
    u.y = 300;
  });
  g.terrain.cells.fill(0);
  for (let x = 0; x < 480; x++)
    for (let y = 160; y < 270; y++) g.terrain.cells[y * 480 + x] = 1;
  let ticks = 0;
  while (g.phase !== "over" && ticks < 100000) {
    if (g.phase === "aim") {
      g.weapon = "glove";
      g.direction = g.team === 0 ? -1 : 1;
      g.fire();
    }
    g.step();
    ticks++;
  }
  assert.equal(g.phase, "over");
  assert.ok(g.turn <= 51);
});
test("save terrain metadata cannot override collision methods", () => {
  const d = JSON.parse(new Game().save());
  d.state.terrain.solid = null;
  const g = Game.load(JSON.stringify(d));
  assert.doesNotThrow(() => g.step());
  d.state.blastVisual = { x: 0, y: 0, r: -1, life: 1 };
  assert.throws(() => Game.load(JSON.stringify(d)));
});

test("impact pods hit creatures without tunneling and can return to the shooter", () => {
  const g = new Game();
  const target = g.units[3]; target.x = 500; target.y = 100;
  const p = shot(); Object.assign(p, { x: 460, y: 100, vx: 2400, vy: 0, age: 1 });
  assert.equal(projectileStep(p, g.terrain, 0, g.units, 0), true);
  assert.ok(p.x < target.x && p.x >= target.x - 13);
  const owner = g.units[0]; owner.x = 500; owner.y = 100;
  const fresh = shot(); Object.assign(fresh, { x: 487, y: 100, vx: 300, vy: 0, age: 0 });
  assert.equal(projectileStep(fresh, g.terrain, 0, [owner], owner.id), false);
  const returning = shot(); Object.assign(returning, { x: 487, y: 100, vx: 300, vy: 0, age: 1 });
  assert.equal(projectileStep(returning, g.terrain, 0, [owner], owner.id), true);
});
test("a pod hitting a creature explodes and damages it in the live game", () => {
  const g = new Game(42, 0, "hotseat");
  const target = g.units[3]; target.x = 500; target.y = 100;
  g.phase = "flight";
  g.projectile = {x: 480, y: 100, vx: 900, vy: 0, age: 1, weapon: "pod"};
  g.step();
  assert.equal(g.phase, "settle");
  assert.equal(g.projectile, null);
  assert.ok(target.hp < 100);
});

test("movement and jump respect a human's turn, pause, and map collisions", () => {
  const game = new Game(42, 0, "ai");
  game.configure({ power: 1000 });
  assert.equal(game.power, 100);
  game.configure({ power: -1 });
  assert.equal(game.power, 10);

  game.move(-1);
  assert.equal(game.direction, -1);
  assert.equal(game.captain.vx, -68);
  game.captain.grounded = true;
  game.jump();
  assert.equal(game.captain.vy, -145);
  assert.equal(game.captain.grounded, false);
  game.captain.vy = -60;
  game.jump();
  assert.equal(game.captain.vy, -60, "an airborne critter cannot jump again");

  game.setPaused(true);
  game.captain.grounded = true;
  game.move(1);
  game.jump();
  assert.equal(game.direction, -1);
  assert.equal(game.captain.vy, -60);
  game.setPaused(false);
  game.phase = "settle";
  game.move(1);
  game.jump();
  assert.equal(game.direction, -1);
  assert.equal(game.captain.vy, -60);
  game.next();
  assert.equal(game.human, false);
  game.captain.grounded = true;
  const before = { ...game.captain };
  game.move(1);
  game.jump();
  assert.deepEqual(game.captain, before, "input does not move the CPU captain");

  const terrain = game.terrain;
  terrain.cells.fill(0);
  assert.equal(terrain.surface(100), 540);
  terrain.cells[44 * 480 + 50] = 1;
  const critter = { ...game.captain, x: 100, y: 100, vx: 0, vy: -120, hp: 20 };
  game.settleUnit(critter);
  assert.equal(critter.y, 100);
  assert.equal(critter.vy, 0, "ceiling collision clears upward velocity");
});

test("range turns stay on the same team and malformed visual effects cannot be restored", () => {
  const game = new Game(42, 0, "range");
  const before = game.active;
  game.next();
  assert.equal(game.team, 0);
  assert.notEqual(game.active, before);
  const blank = game.save();
  for (const blastVisual of [
    { x: 20, y: 80, r: 101, life: 0.1 },
    { x: 20, y: 80, r: 10, life: -0.1 },
    { x: 20, y: 80, r: 10, life: 1.1 },
  ]) {
    const saved = JSON.parse(blank);
    saved.state.blastVisual = blastVisual;
    assert.throws(() => Game.load(JSON.stringify(saved)), /Invalid save/);
  }
  const invalidDirection = JSON.parse(blank);
  invalidDirection.state.direction = 0;
  assert.throws(() => Game.load(JSON.stringify(invalidDirection)), /Invalid save/);
  assert.equal(Game.load(blank).team, 0);
  for (const unit of game.units) if (unit.team === 0) unit.hp = 0;
  const active = game.active;
  game.next();
  assert.equal(game.active, active, "empty practice team does not select an undefined captain");
  assert.equal(game.team, 0);
});
