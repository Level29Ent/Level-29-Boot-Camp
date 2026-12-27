// Real moving AI OPFOR enemy team + Friendly AI Fireteam (Alpha Squad) + 3D Non-Combatants for MOUT.
import { sweepMove } from './urban-block.js';

export const ALPHA_FIRETEAM_ROSTER = [
  { id: 'alpha-1', callsign: 'CPL. JACKSON', role: 'POINTMAN', skin: 0, offset: { x: -1.1, z: 1.4 } },
  { id: 'alpha-2', callsign: 'LCPL. RAMIREZ', role: 'BREACHER', skin: 2, offset: { x: 1.1, z: 1.5 } },
  { id: 'alpha-3', callsign: 'PFC. CHEN', role: 'RIFLEMAN', skin: 3, offset: { x: 0.0, z: 2.3 } },
];

function roomWaypoints(course, room, index) {
  if (course === 'urban') {
    if (room.id === 'ROOF') {
      return index === 0
        ? [{ x: -3.8, z: -9.5 }, { x: -1.8, z: -8.6 }, { x: -4.2, z: -6.8 }]
        : [{ x: 3.6, z: -9.5 }, { x: 1.8, z: -8.4 }, { x: 4.1, z: -6.6 }];
    }
    const base = room.targets[index] || { x: room.x, z: -7.5 };
    const dir = room.x < 0 ? 1 : -1;
    return [
      { x: base.x, z: base.z },
      { x: base.x + dir * 1.15, z: Math.max(-10.2, Math.min(-3.2, base.z + (index === 0 ? 1.3 : -1.2))) },
      { x: base.x - dir * 0.65, z: Math.max(-10.2, Math.min(-3.2, base.z + (index === 0 ? -0.9 : 1.0))) },
    ];
  }
  // Classic container room: x in [side*2.1 .. side*6.4], z in [room.z - 3.2 .. room.z + 3.2]
  const s = room.side;
  if (index === 0) {
    return [
      { x: s * 5.8, z: room.z - 2.1 },
      { x: s * 4.4, z: room.z - 1.5 },
      { x: s * 5.9, z: room.z - 0.8 },
    ];
  }
  return [
    { x: s * 5.8, z: room.z + 2.1 },
    { x: s * 4.3, z: room.z + 1.4 },
    { x: s * 5.7, z: room.z + 0.7 },
  ];
}

function civilianPosition(course, room) {
  if (course === 'urban') {
    if (room.id === 'ROOF') return { x: 0, z: -10.2, y: room.y };
    return { x: room.x + (room.x < 0 ? -1.4 : 1.4), z: -5.4, y: room.y };
  }
  return { x: room.side * 6.0, z: room.z, y: room.y };
}

export function createMoutCombat({ course, rooms, startPos = { x: 0, y: 0, z: 5 } }) {
  const opfor = [];
  const civilians = [];
  let skinCounter = 0;

  for (const room of rooms) {
    for (let i = 0; i < 2; i++) {
      const waypoints = roomWaypoints(course, room, i);
      const wp0 = waypoints[0];
      opfor.push({
        id: `opfor-${room.id}-${i}`,
        roomId: room.id,
        room,
        x: wp0.x,
        y: room.y,
        z: wp0.z,
        yaw: course === 'urban' ? 0 : (room.side === 1 ? Math.PI / 2 : -Math.PI / 2),
        hp: 100,
        maxHp: 100,
        down: false,
        downAnim: 0,
        skin: (skinCounter++) % 4,
        waypoints,
        wpIndex: 0,
        state: 'patrol', // 'patrol' | 'cover' | 'peek' | 'flank'
        stateTimer: 1.0 + i * 0.7,
        fireCooldown: 1.3 + i * 0.65,
        muzzleFlash: 0,
        crouch: false,
        moving: false,
        alerted: false,
      });
    }
    const civPos = civilianPosition(course, room);
    civilians.push({
      id: `civ-${room.id}`,
      roomId: room.id,
      room,
      x: civPos.x,
      y: civPos.y,
      z: civPos.z,
      yaw: course === 'urban' ? 0 : (room.side === 1 ? Math.PI / 2 : -Math.PI / 2),
      down: false,
      downAnim: 0,
      skin: (skinCounter++) % 4,
    });
  }

  const squad = ALPHA_FIRETEAM_ROSTER.map((member, idx) => ({
    ...member,
    x: startPos.x + member.offset.x,
    y: startPos.y,
    z: Math.min(7.5, startPos.z + member.offset.z),
    yaw: 0,
    hp: 100,
    crouch: false,
    moving: false,
    fireCooldown: 0.9 + idx * 0.35,
    muzzleFlash: 0,
    behavior: 'ADVANCING',
    targetId: null,
  }));

  return {
    course,
    opfor,
    civilians,
    squad,
    playerHp: 100,
    playerMaxHp: 100,
    lastDamagedAt: -10,
    damageFlash: 0,
    tracers: [],
    squadKills: 0,
  };
}

export function hitOpforBot(combat, bot, damage, { byPlayer = true } = {}) {
  if (!bot || bot.down) return { eliminated: false, bot: null };
  bot.hp = Math.max(0, bot.hp - damage);
  bot.alerted = true;
  if (bot.hp <= 0) {
    bot.down = true;
    bot.downAnim = 0;
    bot.moving = false;
    if (!byPlayer) combat.squadKills++;
    return { eliminated: true, bot };
  }
  // Flinch into cover briefly when tagged
  if (bot.state === 'patrol') {
    bot.state = 'cover';
    bot.stateTimer = 0.85;
  }
  return { eliminated: false, bot };
}

export function damagePlayer(combat, amount, elapsed) {
  combat.playerHp = Math.max(0, combat.playerHp - amount);
  combat.lastDamagedAt = elapsed;
  combat.damageFlash = Math.min(1, combat.damageFlash + 0.65);
  return combat.playerHp <= 0;
}

function isRoomEngaged(course, roomId, opened, playerPos) {
  if (course === 'urban' && roomId === 'ROOF') {
    return playerPos.y > 2.2 || playerPos.z < -4;
  }
  return opened.has(roomId);
}

export function stepMoutCombat(combat, dt, {
  elapsed,
  playerPos,
  playerYaw,
  opened,
  canMove,
  floorAt,
  doors = [],
  onOpforEliminatedBySquad = null,
  onPlayerHit = null,
  onTracer = null,
}) {
  const safeDt = Math.min(0.1, Math.max(0, dt));
  combat.damageFlash = Math.max(0, combat.damageFlash - safeDt * 2.2);

  // Regenerate player tactical armor after 3.8s out of fire
  if (combat.playerHp > 0 && combat.playerHp < combat.playerMaxHp && elapsed - combat.lastDamagedAt > 3.8) {
    combat.playerHp = Math.min(combat.playerMaxHp, combat.playerHp + safeDt * 14);
  }

  // 1. Update Enemy OPFOR AI Bots
  for (const bot of combat.opfor) {
    bot.muzzleFlash = Math.max(0, bot.muzzleFlash - safeDt * 10);
    if (bot.down) {
      bot.downAnim = Math.min(1, bot.downAnim + safeDt * 4.5);
      continue;
    }

    const engaged = isRoomEngaged(combat.course, bot.roomId, opened, playerPos);
    if (engaged) bot.alerted = true;

    bot.stateTimer -= safeDt;
    bot.fireCooldown = Math.max(0, bot.fireCooldown - safeDt);

    const distToPlayer = Math.hypot(playerPos.x - bot.x, playerPos.z - bot.z);
    const sameFloor = Math.abs(playerPos.y - bot.y) < 1.1;

    if (!engaged) {
      // Active patrol inside room even before breach so rooms feel alive through windows
      bot.state = 'patrol';
      bot.crouch = false;
      const wp = bot.waypoints[bot.wpIndex];
      const dx = wp.x - bot.x, dz = wp.z - bot.z, d = Math.hypot(dx, dz);
      if (d < 0.25) {
        bot.wpIndex = (bot.wpIndex + 1) % bot.waypoints.length;
        bot.moving = false;
      } else {
        const spd = 1.35;
        const stepX = (dx / d) * spd * safeDt;
        const stepZ = (dz / d) * spd * safeDt;
        const nx = bot.x + stepX, nz = bot.z + stepZ;
        if (canMove(nx, nz, bot.y, opened)) {
          bot.x = nx; bot.z = nz;
          bot.yaw = Math.atan2(-dx, -dz);
          bot.moving = true;
        } else {
          bot.wpIndex = (bot.wpIndex + 1) % bot.waypoints.length;
          bot.moving = false;
        }
      }
      continue;
    }

    // Room is breached / engaged: cycle cover -> peek -> flank -> cover
    if (bot.stateTimer <= 0) {
      if (bot.state === 'cover') {
        bot.state = 'peek';
        bot.stateTimer = 1.6;
      } else if (bot.state === 'peek') {
        bot.state = 'flank';
        bot.wpIndex = (bot.wpIndex + 1) % bot.waypoints.length;
        bot.stateTimer = 1.4;
      } else {
        bot.state = 'cover';
        bot.stateTimer = 1.15;
      }
    }

    bot.crouch = bot.state === 'cover';
    const wp = bot.waypoints[bot.wpIndex];
    const dx = wp.x - bot.x, dz = wp.z - bot.z, d = Math.hypot(dx, dz);

    if (bot.state === 'flank' && d > 0.25) {
      const spd = 2.15;
      const nx = bot.x + (dx / d) * spd * safeDt;
      const nz = bot.z + (dz / d) * spd * safeDt;
      if (canMove(nx, nz, bot.y, opened)) {
        bot.x = nx; bot.z = nz;
        bot.moving = true;
      } else {
        bot.moving = false;
      }
    } else {
      bot.moving = false;
    }

    // Face player (or nearest squadmate)
    const aimTarget = distToPlayer < 13 && sameFloor ? playerPos : (combat.squad[0] || playerPos);
    bot.yaw = Math.atan2(-(aimTarget.x - bot.x), -(aimTarget.z - bot.z));

    // Fire burst when peeking or flanking with line-of-sight range
    if ((bot.state === 'peek' || bot.state === 'flank') && bot.fireCooldown <= 0 && sameFloor && distToPlayer < 11.5) {
      bot.fireCooldown = 1.35 + ((bot.skin + bot.wpIndex) % 3) * 0.28;
      bot.muzzleFlash = 1;
      const from = { x: bot.x, y: bot.y + (bot.crouch ? 1.05 : 1.48), z: bot.z };
      const spread = 0.45;
      const to = {
        x: playerPos.x + (Math.sin(elapsed * 7.3 + bot.skin) * spread),
        y: playerPos.y + 1.35,
        z: playerPos.z + (Math.cos(elapsed * 5.9 + bot.wpIndex) * spread),
      };
      onTracer?.(from, to, 'opfor');
      // Fair hit chance scaled by distance so combat is exciting and tactical without unfair instant death
      const hitChance = Math.max(0.18, 0.52 - distToPlayer * 0.03);
      const roll = Math.abs(Math.sin(elapsed * 13.7 + bot.x * 3.1 + bot.z));
      if (roll < hitChance && distToPlayer < 9.5) {
        const died = damagePlayer(combat, 7, elapsed);
        onPlayerHit?.(7, died);
      }
    }
  }

  // 2. Update Civilians knockdown animation
  for (const civ of combat.civilians) {
    if (civ.down) civ.downAnim = Math.min(1, civ.downAnim + safeDt * 4.5);
  }

  // 3. Update Friendly AI Fireteam (Alpha Squad)
  const nearestClosedDoor = doors.find(d =>
    !opened.has(d.room.id) &&
    Math.hypot(playerPos.x - (d.point?.x ?? d.room.side * 1.5), playerPos.z - (d.point?.z ?? d.room.z)) < 5.5 &&
    Math.abs(playerPos.y - d.room.y) < 0.7
  );

  const forwardX = -Math.sin(playerYaw);
  const forwardZ = -Math.cos(playerYaw);
  const rightX = Math.cos(playerYaw);
  const rightZ = -Math.sin(playerYaw);

  for (let i = 0; i < combat.squad.length; i++) {
    const mate = combat.squad[i];
    mate.muzzleFlash = Math.max(0, mate.muzzleFlash - safeDt * 10);
    mate.fireCooldown = Math.max(0, mate.fireCooldown - safeDt);

    // Find closest live OPFOR in an engaged/breached room on the same floor
    let bestEnemy = null;
    let bestEnemyDist = 13.5;
    for (const bot of combat.opfor) {
      if (bot.down) continue;
      if (!isRoomEngaged(combat.course, bot.roomId, opened, playerPos)) continue;
      if (Math.abs(bot.y - mate.y) > 1.2) continue;
      const d = Math.hypot(bot.x - mate.x, bot.z - mate.z);
      if (d < bestEnemyDist) {
        bestEnemyDist = d;
        bestEnemy = bot;
      }
    }

    // Determine tactical movement goal
    let goalX, goalZ;
    if (nearestClosedDoor && i < 2) {
      // Stack up on the closed breach door like a real Marine CQB fireteam
      const doorX = nearestClosedDoor.point?.x ?? nearestClosedDoor.room.side * 1.5;
      const doorZ = nearestClosedDoor.point?.z ?? nearestClosedDoor.room.z;
      const pullBack = combat.course === 'urban' ? 1.5 : -nearestClosedDoor.room.side * 1.1;
      goalX = combat.course === 'urban' ? doorX + (i === 0 ? -0.9 : 0.9) : doorX + pullBack;
      goalZ = combat.course === 'urban' ? doorZ + pullBack : doorZ + (i === 0 ? -1.1 : 1.1);
      mate.behavior = 'STACKED ON BREACH';
    } else if (bestEnemy) {
      // Hold tactical firing distance (~3.5m) from threat
      const dx = bestEnemy.x - mate.x, dz = bestEnemy.z - mate.z, d = Math.max(0.01, Math.hypot(dx, dz));
      goalX = bestEnemy.x - (dx / d) * 3.4 + (i - 1) * 0.65;
      goalZ = bestEnemy.z - (dz / d) * 3.4;
      mate.behavior = 'ENGAGING OPFOR';
    } else {
      // Tactical formation behind/flanking player
      const lat = (i === 0 ? -1.15 : i === 1 ? 1.15 : 0);
      const back = (i === 2 ? 2.4 : 1.45);
      goalX = playerPos.x + rightX * lat - forwardX * back;
      goalZ = playerPos.z + rightZ * lat - forwardZ * back;
      mate.behavior = 'COVERING YOU';
    }

    const gx = goalX - mate.x, gz = goalZ - mate.z, gd = Math.hypot(gx, gz);
    if (gd > 0.45) {
      const spd = gd > 4 ? 4.4 : 2.9;
      const vx = (gx / gd) * spd * safeDt;
      const vz = (gz / gd) * spd * safeDt;
      const prevX = mate.x, prevZ = mate.z;
      sweepMove(mate, vx, vz, canMove, floorAt, opened);
      mate.moving = Math.hypot(mate.x - prevX, mate.z - prevZ) > 0.004;
      if (!bestEnemy && mate.moving) {
        mate.yaw = Math.atan2(-(mate.x - prevX), -(mate.z - prevZ));
      }
    } else {
      mate.moving = false;
    }

    // Snap vertical height smoothly to player floor if separated on ramp/stairs
    if (Math.hypot(playerPos.x - mate.x, playerPos.z - mate.z) > 10 && canMove(playerPos.x, playerPos.z, playerPos.y, opened)) {
      mate.x = playerPos.x - forwardX * 1.4;
      mate.y = playerPos.y;
      mate.z = playerPos.z - forwardZ * 1.4;
    }

    // Friendly fireteam engages live OPFOR inside breached rooms
    if (bestEnemy) {
      mate.yaw = Math.atan2(-(bestEnemy.x - mate.x), -(bestEnemy.z - mate.z));
      mate.crouch = bestEnemyDist < 6;
      if (mate.fireCooldown <= 0) {
        mate.fireCooldown = 1.05 + i * 0.35;
        mate.muzzleFlash = 1;
        onTracer?.(
          { x: mate.x, y: mate.y + (mate.crouch ? 1.05 : 1.45), z: mate.z },
          { x: bestEnemy.x, y: bestEnemy.y + (bestEnemy.crouch ? 0.95 : 1.4), z: bestEnemy.z },
          'friendly'
        );
        // Squad chips enemy HP reliably (28 dmg/burst) so they actively help win firefights
        const res = hitOpforBot(combat, bestEnemy, 28, { byPlayer: false });
        if (res.eliminated) {
          onOpforEliminatedBySquad?.(bestEnemy, mate);
        }
      }
    } else {
      mate.crouch = Boolean(nearestClosedDoor && i < 2);
    }
  }
}

