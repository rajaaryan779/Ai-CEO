import { DESK_SEATS, LOUNGE_ZONES, findPath, nearestWalkableNeighbor, type TilePos } from "./pathfinding";
import type { SpritePose } from "./sprites";
import { MARKETING_BOTS } from "@/lib/marketing/bots";

export type BotFsmState =
  | "AT_DESK_WORKING"
  | "AT_DESK_AWAITING"
  | "AT_DESK_IDLE"
  | "WALKING_TO_ZONE"
  | "LOUNGING_COFFEE"
  | "LOUNGING_ARMCHAIR"
  | "COLLABORATING"
  | "RETURNING_TO_DESK";

export type BotActor = {
  id: string;
  tx: number;
  ty: number;
  fsm: BotFsmState;
  path: TilePos[];
  targetZone: string | null;
  timerSec: number;
  pose: SpritePose;
  animTime: number;
};

export function createInitialActors(botIds: string[]): Map<string, BotActor> {
  const map = new Map<string, BotActor>();
  botIds.forEach((id, i) => {
    const seat = DESK_SEATS[id]?.seat ?? { tx: 5, ty: 6 };
    map.set(id, {
      id,
      tx: seat.tx,
      ty: seat.ty,
      fsm: "AT_DESK_IDLE",
      path: [],
      targetZone: null,
      timerSec: 3 + (i * 2.3) % 7,
      pose: "sit_idle_0",
      animTime: i * 0.4,
    });
  });
  return map;
}

function directionPose(dx: number, dy: number, frame: 0 | 1): SpritePose {
  if (dx >= 0 && dy >= 0) return frame === 0 ? "walk_se_0" : "walk_se_1";
  if (dx < 0 && dy >= 0) return frame === 0 ? "walk_sw_0" : "walk_sw_1";
  if (dx >= 0 && dy < 0) return frame === 0 ? "walk_ne_0" : "walk_ne_1";
  return frame === 0 ? "walk_nw_0" : "walk_nw_1";
}

export function tickActors(
  actors: Map<string, BotActor>,
  statusMap: Map<string, string>,
  dt: number,
) {
  const claimedZones = new Set<string>();
  for (const a of actors.values()) {
    if (a.targetZone) claimedZones.add(a.targetZone);
  }

  for (const actor of actors.values()) {
    actor.animTime += dt;
    const liveStatus = statusMap.get(actor.id) ?? "idle";
    const seat = DESK_SEATS[actor.id]?.seat ?? { tx: 5, ty: 6 };

    // Instant preemption: working/awaiting/queued bots return to desk immediately
    if (liveStatus === "working" || liveStatus === "awaiting" || liveStatus === "queued") {
      if (actor.targetZone) {
        claimedZones.delete(actor.targetZone);
        actor.targetZone = null;
      }
      if (actor.tx !== seat.tx || actor.ty !== seat.ty) {
        if (actor.fsm !== "RETURNING_TO_DESK") {
          actor.fsm = "RETURNING_TO_DESK";
          actor.path = findPath({ tx: Math.round(actor.tx), ty: Math.round(actor.ty) }, seat);
        }
      } else {
        actor.fsm = liveStatus === "awaiting" ? "AT_DESK_AWAITING" : "AT_DESK_WORKING";
      }
    } else if (liveStatus === "paused") {
      actor.tx = seat.tx;
      actor.ty = seat.ty;
      actor.path = [];
      actor.fsm = "AT_DESK_IDLE";
      actor.pose = "sit_idle_0";
      continue;
    }

    // Movement along BFS waypoints
    if ((actor.fsm === "WALKING_TO_ZONE" || actor.fsm === "RETURNING_TO_DESK") && actor.path.length > 0) {
      const next = actor.path[0];
      const dx = next.tx - actor.tx;
      const dy = next.ty - actor.ty;
      const dist = Math.hypot(dx, dy);
      const step = 2.2 * dt;
      const frame = Math.floor(actor.animTime * 6) % 2 === 0 ? 0 : 1;
      actor.pose = directionPose(dx, dy, frame);

      if (dist <= step) {
        actor.tx = next.tx;
        actor.ty = next.ty;
        actor.path.shift();
      } else {
        actor.tx += (dx / dist) * step;
        actor.ty += (dy / dist) * step;
      }

      if (actor.path.length === 0) {
        if (actor.fsm === "RETURNING_TO_DESK") {
          actor.fsm = liveStatus === "working" ? "AT_DESK_WORKING" : "AT_DESK_IDLE";
          actor.timerSec = 5 + Math.random() * 6;
        } else if (actor.targetZone?.startsWith("coffee")) {
          actor.fsm = "LOUNGING_COFFEE";
          actor.timerSec = 5 + Math.random() * 5;
        } else if (actor.targetZone === "armchair") {
          actor.fsm = "LOUNGING_ARMCHAIR";
          actor.timerSec = 6 + Math.random() * 6;
        } else {
          actor.fsm = "COLLABORATING";
          actor.timerSec = 4 + Math.random() * 4;
        }
      }
      continue;
    }

    // Stationary animations & idle wandering timers
    const slowFrame = Math.floor(actor.animTime * 2) % 2 === 0 ? 0 : 1;
    const fastFrame = Math.floor(actor.animTime * 6) % 2 === 0 ? 0 : 1;

    if (actor.fsm === "AT_DESK_WORKING") {
      actor.pose = fastFrame === 0 ? "sit_type_0" : "sit_type_1";
    } else if (actor.fsm === "AT_DESK_AWAITING") {
      actor.pose = slowFrame === 0 ? "sit_idle_0" : "sit_idle_1";
    } else if (actor.fsm === "LOUNGING_COFFEE") {
      actor.pose = slowFrame === 0 ? "coffee_sip_0" : "coffee_sip_1";
      actor.timerSec -= dt;
      if (actor.timerSec <= 0) {
        if (actor.targetZone) claimedZones.delete(actor.targetZone);
        actor.targetZone = null;
        actor.fsm = "RETURNING_TO_DESK";
        actor.path = findPath({ tx: Math.round(actor.tx), ty: Math.round(actor.ty) }, seat);
      }
    } else if (actor.fsm === "LOUNGING_ARMCHAIR") {
      actor.pose = slowFrame === 0 ? "read_armchair_0" : "read_armchair_1";
      actor.timerSec -= dt;
      if (actor.timerSec <= 0) {
        if (actor.targetZone) claimedZones.delete(actor.targetZone);
        actor.targetZone = null;
        actor.fsm = "RETURNING_TO_DESK";
        actor.path = findPath({ tx: Math.round(actor.tx), ty: Math.round(actor.ty) }, seat);
      }
    } else if (actor.fsm === "COLLABORATING") {
      actor.pose = slowFrame === 0 ? "collab_talk_0" : "collab_talk_1";
      actor.timerSec -= dt;
      if (actor.timerSec <= 0) {
        actor.targetZone = null;
        actor.fsm = "RETURNING_TO_DESK";
        actor.path = findPath({ tx: Math.round(actor.tx), ty: Math.round(actor.ty) }, seat);
      }
    } else {
      actor.pose = slowFrame === 0 ? "sit_idle_0" : "sit_idle_1";
      actor.timerSec -= dt;
      if (actor.timerSec <= 0 && liveStatus === "idle") {
        // Pick an available cozy lounge spot or a teammate desk to collaborate
        const options: Array<{ zone: string; pos: TilePos }> = [];
        if (!claimedZones.has("armchair")) options.push({ zone: "armchair", pos: LOUNGE_ZONES.armchair });
        if (!claimedZones.has("coffee_0")) options.push({ zone: "coffee_0", pos: LOUNGE_ZONES.coffee_0 });
        if (!claimedZones.has("coffee_1")) options.push({ zone: "coffee_1", pos: LOUNGE_ZONES.coffee_1 });

        const def = MARKETING_BOTS.find((b) => b.id === actor.id);
        const peerId = def?.defaultHandoffTargets[0];
        if (peerId && DESK_SEATS[peerId]) {
          options.push({ zone: `collab:${peerId}`, pos: nearestWalkableNeighbor(DESK_SEATS[peerId].seat) });
        }

        if (options.length > 0) {
          const pick = options[Math.floor(Math.random() * options.length)];
          const path = findPath(seat, pick.pos);
          if (path.length > 0) {
            actor.targetZone = pick.zone;
            claimedZones.add(pick.zone);
            actor.path = path;
            actor.fsm = "WALKING_TO_ZONE";
            continue;
          }
        }
        actor.timerSec = 5 + Math.random() * 5;
      }
    }
  }
}
