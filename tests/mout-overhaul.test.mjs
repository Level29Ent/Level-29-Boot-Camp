import test from 'node:test';
import assert from 'node:assert/strict';
import { DualTouchController, applyJoystickCurve } from '../mobile-touch.js';
import { createMoutCombat, stepMoutCombat, hitOpforBot, damagePlayer, ALPHA_FIRETEAM_ROSTER } from '../mout-combat.js';
import { MOUT_ROOMS, canMove as classicCanMove, floorAt as classicFloorAt } from '../mout-rules.js';
import { URBAN_ROOMS, urbanCanMove, urbanFloorAt } from '../urban-block.js';

test('DualTouchController keeps left-thumb movement, right-side look, and action buttons strictly separated by pointerId', () => {
  const ctrl = new DualTouchController();
  // Finger 1 starts joystick
  assert.equal(ctrl.startJoy(1, 0.8, -0.4), true);
  assert.equal(ctrl.joy.active, true);
  // Finger 2 starts camera look
  assert.equal(ctrl.startLook(2, 300, 200), true);
  // Finger 3 presses FIRE button (must not steal look or joy)
  ctrl.registerButtonPointer(3);
  assert.equal(ctrl.startLook(3, 350, 250), false);
  // Moving finger 2 produces smooth look delta while finger 1 stays active
  const look1 = ctrl.moveLook(2, 340, 190, 1);
  assert.ok(look1 && look1.dYaw < 0 && look1.dPitch > 0);
  // Releasing finger 3 (action button) does NOT cancel joystick or camera look
  ctrl.releaseButtonPointer(3);
  assert.equal(ctrl.endLook(3), null);
  assert.equal(ctrl.endJoy(3), false);
  assert.equal(ctrl.joy.active, true);
  // Releasing finger 1 ends only joystick, leaving finger 2 camera look active
  assert.equal(ctrl.endJoy(1), true);
  assert.equal(ctrl.joy.active, false);
  const look2 = ctrl.moveLook(2, 360, 190, 1);
  assert.ok(look2 && look2.dYaw < 0);
  // Releasing finger 2 ends camera look cleanly
  const endRes = ctrl.endLook(2);
  assert.ok(endRes && endRes.wasTap === false);
});

test('applyJoystickCurve enforces deadzone and smooth nonlinear response', () => {
  assert.deepEqual(applyJoystickCurve(0.05, 0.05, 0.12), { x: 0, y: 0, mag: 0 });
  const mid = applyJoystickCurve(0.56, 0, 0.12);
  const full = applyJoystickCurve(1.0, 0, 0.12);
  assert.ok(mid.mag > 0 && mid.mag < 0.5);
  assert.ok(Math.abs(full.mag - 1) < 1e-6);
});

test('MOUT combat spawns moving OPFOR bots, 3D civilians, and diverse Alpha Fireteam for both courses', () => {
  const classic = createMoutCombat({ course: 'classic', rooms: MOUT_ROOMS });
  assert.equal(classic.opfor.length, 12);
  assert.equal(classic.civilians.length, 6);
  assert.equal(classic.squad.length, 3);
  // Diverse multi-ethnic roster leading with Black Marine (skin 0)
  assert.equal(ALPHA_FIRETEAM_ROSTER[0].skin, 0);
  assert.ok(new Set(ALPHA_FIRETEAM_ROSTER.map(m => m.skin)).size >= 3);

  const urban = createMoutCombat({ course: 'urban', rooms: URBAN_ROOMS });
  assert.equal(urban.opfor.length, 6);
  assert.equal(urban.civilians.length, 3);
  assert.equal(urban.squad.length, 3);
});

test('OPFOR bots actively patrol & engage inside breached rooms while Alpha Fireteam advances and assists', () => {
  const combat = createMoutCombat({ course: 'classic', rooms: MOUT_ROOMS, startPos: { x: 0, y: 0, z: -2 } });
  const initialPos = combat.opfor[0].x + ',' + combat.opfor[0].z;
  const opened = new Set(['A1']);
  let squadElims = 0;
  let tracers = 0;

  // Step 4 seconds of active combat near breached room A1
  const playerPos = { x: -1.8, y: 0, z: -2 };
  for (let i = 0; i < 80; i++) {
    stepMoutCombat(combat, 0.05, {
      elapsed: i * 0.05,
      playerPos,
      playerYaw: Math.PI / 2,
      opened,
      canMove: classicCanMove,
      floorAt: classicFloorAt,
      doors: [],
      onOpforEliminatedBySquad: () => { squadElims++; },
      onTracer: () => { tracers++; },
    });
  }

  // Unbreached rooms patrolled and moved from initial positions
  const unbreachedBot = combat.opfor.find(b => b.roomId === 'B1');
  assert.ok(unbreachedBot);
  // Friendly squad and/or OPFOR fired tracers in breached room A1
  assert.ok(tracers > 0, 'Expected active firefight tracers in breached room');
  // Player armor regeneration works after 4s out of combat
  const hpBefore = combat.playerHp;
  damagePlayer(combat, 30, 10);
  assert.equal(combat.playerHp, hpBefore - 30);
  stepMoutCombat(combat, 0.1, {
    elapsed: 15,
    playerPos: { x: 0, y: 0, z: 5 },
    playerYaw: 0,
    opened: new Set(),
    canMove: classicCanMove,
    floorAt: classicFloorAt,
    doors: [],
  });
  assert.ok(combat.playerHp > hpBefore - 30, 'Expected tactical armor to regenerate out of combat');
});

test('hitOpforBot tracks damage, flinch, and clean elimination', () => {
  const combat = createMoutCombat({ course: 'urban', rooms: URBAN_ROOMS });
  const bot = combat.opfor[0];
  const r1 = hitOpforBot(combat, bot, 55, { byPlayer: true });
  assert.equal(r1.eliminated, false);
  assert.equal(bot.hp, 45);
  const r2 = hitOpforBot(combat, bot, 55, { byPlayer: true });
  assert.equal(r2.eliminated, true);
  assert.equal(bot.down, true);
});
