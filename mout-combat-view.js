// 3D actor spawning, animation syncing, and visual ballistic tracers for MOUT combat.
import * as THREE from 'three';
import * as A from './art.js';

export function spawnMoutCombatActors(world, combat, api, registry) {
  const actorMap = { opfor: new Map(), civilians: new Map(), squad: new Map() };

  for (const bot of combat.opfor) {
    const model = A.makeTacticalOperator(world, bot.x, bot.z, 'opfor', { skin: bot.skin });
    model.position.set(bot.x, bot.y, bot.z);
    model.rotation.y = bot.yaw;
    model.userData.opforId = bot.id;
    model.traverse(obj => {
      if (obj.isMesh) {
        obj.userData.opforId = bot.id;
        obj.userData.hitZone = obj.position.y > 1.72 ? 'head' : 'body';
      }
    });
    const marker = api.label('OPFOR', bot.x, bot.y + 2.38, bot.z, '#ff8d70', 0.9);
    actorMap.opfor.set(bot.id, { model, marker });
  }

  for (const civ of combat.civilians) {
    const model = A.makeTacticalOperator(world, civ.x, civ.z, 'civilian', { skin: civ.skin });
    model.position.set(civ.x, civ.y, civ.z);
    model.rotation.y = civ.yaw;
    model.traverse(obj => {
      if (obj.isMesh) obj.userData.civilianId = civ.id;
    });
    const marker = api.label('NO SHOOT', civ.x, civ.y + 2.38, civ.z, '#8cdbff', 0.9);
    actorMap.civilians.set(civ.id, { model, marker });
  }

  for (const mate of combat.squad) {
    const model = A.makeTacticalOperator(world, mate.x, mate.z, 'friendly', { skin: mate.skin });
    model.position.set(mate.x, mate.y, mate.z);
    model.rotation.y = mate.yaw;
    const marker = api.label(mate.callsign, mate.x, mate.y + 2.38, mate.z, '#8ff5b8', 0.82);
    actorMap.squad.set(mate.id, { model, marker });
  }

  // Reusable tracer line pool
  const friendlyTracerMat = new THREE.LineBasicMaterial({ color: '#9de5ff', transparent: true, opacity: 0.9 });
  const opforTracerMat = new THREE.LineBasicMaterial({ color: '#ff6e40', transparent: true, opacity: 0.95 });
  if (registry?.materials) registry.materials.push(friendlyTracerMat, opforTracerMat);
  actorMap.tracerMats = { friendly: friendlyTracerMat, opfor: opforTracerMat };
  actorMap.tracerLines = [];

  return actorMap;
}

export function spawnVisualTracer(world, actorMap, from, to, side) {
  const geo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(from.x, from.y, from.z),
    new THREE.Vector3(to.x, to.y, to.z),
  ]);
  const line = new THREE.Line(geo, side === 'opfor' ? actorMap.tracerMats.opfor : actorMap.tracerMats.friendly);
  world.add(line);
  actorMap.tracerLines.push({ line, geo, ttl: 0.085 });
}

export function syncMoutCombatActors(world, combat, actorMap, elapsed, dt, camera) {
  for (const bot of combat.opfor) {
    const entry = actorMap.opfor.get(bot.id);
    if (!entry) continue;
    const { model, marker } = entry;
    model.position.set(bot.x, bot.y, bot.z);
    model.rotation.y = bot.yaw;
    if (bot.down) {
      model.userData.body.rotation.x = -bot.downAnim * (Math.PI / 2 - 0.08);
      model.userData.body.position.y = -bot.downAnim * 0.14;
      marker.visible = false;
    } else {
      model.userData.pose = bot.crouch ? 'kneelaim' : 'aim';
      A.animatePerson(model, bot.moving, elapsed * 8.5, false);
      if (model.userData.muzzleFlash) {
        model.userData.muzzleFlash.visible = bot.muzzleFlash > 0.15;
      }
      marker.position.set(bot.x, bot.y + (bot.crouch ? 1.9 : 2.38), bot.z);
      marker.lookAt(camera.position);
      marker.visible = true;
    }
  }

  for (const civ of combat.civilians) {
    const entry = actorMap.civilians.get(civ.id);
    if (!entry) continue;
    const { model, marker } = entry;
    model.position.set(civ.x, civ.y, civ.z);
    if (civ.down) {
      model.userData.body.rotation.x = -civ.downAnim * (Math.PI / 2 - 0.08);
      marker.visible = false;
    } else {
      // Hands up / surrendered stance
      A.animatePerson(model, false, elapsed * 2, false);
      const [aL, , aR] = model.userData.limbs;
      aL.rotation.x = 2.65;
      aR.rotation.x = 2.65;
      marker.position.set(civ.x, civ.y + 2.38, civ.z);
      marker.lookAt(camera.position);
    }
  }

  for (const mate of combat.squad) {
    const entry = actorMap.squad.get(mate.id);
    if (!entry) continue;
    const { model, marker } = entry;
    model.position.set(mate.x, mate.y, mate.z);
    model.rotation.y = mate.yaw;
    model.userData.pose = mate.crouch ? 'kneelaim' : 'aim';
    A.animatePerson(model, mate.moving, elapsed * 9, false);
    if (model.userData.muzzleFlash) {
      model.userData.muzzleFlash.visible = mate.muzzleFlash > 0.15;
    }
    marker.position.set(mate.x, mate.y + (mate.crouch ? 1.95 : 2.38), mate.z);
    marker.lookAt(camera.position);
  }

  for (let i = actorMap.tracerLines.length - 1; i >= 0; i--) {
    const tr = actorMap.tracerLines[i];
    tr.ttl -= dt;
    if (tr.ttl <= 0) {
      world.remove(tr.line);
      tr.geo.dispose();
      actorMap.tracerLines.splice(i, 1);
    }
  }
}
