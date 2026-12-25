// The dunk: take off, slam, hang on the rim for a moment, land. Players with a
// dunk rating of 55 or more do it by themselves close to the rim (scoring.js).
import { Vector3 } from 'three';
import { PLAY_BALL_RADIUS as R } from '../../court/dribbleMotion.js';
import { gameEvents } from '../../state/events.js';
import { sampleLine } from '../keys.js';
import { clamp, rimPoint, smooth, toLocal, toWorld, yawTo } from '../space.js';
import { SPRINT_SPEED } from '../tuning.js';

const GATHER = 0.18;
const SLAM = 0.6;
const a = new Vector3();
const local = new Vector3();

export function startDunk(player, court, zone, hoop) {
  const { position, character, heightScale, pose } = player;
  player.charge.hoop = hoop;
  const rim = rimPoint(hoop);
  const signature = character.signature?.id;
  const length = Math.hypot(rim.x - position.x, rim.z - position.z) || 1;
  const dx = (rim.x - position.x) / length;
  const from = position.clone();
  // Land on the court side of the rim, never behind the backboard.
  const to = new Vector3(rim.x - dx * 0.5, 0, rim.z + hoop.dirZ * 0.5);
  const height = clamp(rim.y + 0.34 - 2.28 * heightScale, 0.38, 1.15);
  const hang = signature === 'air-time' ? 0.42 : 0.16;
  const speed = clamp(Math.hypot(player.velocity.x, player.velocity.z) / SPRINT_SPEED, 0, 1);
  const power = clamp((character.stats.dunk / 100) * (0.65 + 0.35 * speed), 0.3, 1);
  const shatter = signature === 'glass-breaker' && Math.random() < 0.35;
  const handStart = toLocal(new Vector3(), court.ball.position, player);
  const hangEnd = SLAM + hang;
  const land = hangEnd + 0.3;
  const end = land + 0.24;
  // The body comes from a recording: up from one leg with a run-up, else from two.
  const clip = speed > 0.3 ? 'drive' : 'layup';
  const clock = [[0, clip === 'drive' ? 2.72 : 2.88], [GATHER, 3.02], [GATHER + 0.05, 3.08], [SLAM, 3.4], [hangEnd, 3.46], [land, 3.8], [end, 4.1]];
  let t = 0;
  let slammed = false;

  const liftAt = () => {
    if (t < GATHER) return 0;
    if (t < SLAM) return height * Math.sin(((t - GATHER) / (SLAM - GATHER)) * (Math.PI / 2));
    if (t < hangEnd) return height - 0.05 * ((t - SLAM) / Math.max(0.01, hang));
    if (t < land) return (height - 0.05) * (1 - ((t - hangEnd) / (land - hangEnd)) ** 2);
    return 0;
  };

  const update = (dt) => {
    t += dt;
    // Glide from the takeoff spot to just in front of the rim.
    position.lerpVectors(from, to, smooth(t / SLAM));
    player.velocity.set(0, 0, 0);
    player.speed = 0;
    player.lift = pose.lift = liftAt();

    // Ball overhead in both hands, then hands on the rim, then let go and land.
    player.play(clip, sampleLine(clock, t), smooth(t / 0.12));

    if (!slammed) {
      pose.ball.copy(handStart).lerp(a.set(0, 1.3, 0.32), smooth(t / GATHER));
      pose.ball.lerp(a.set(0, 2.32, 0.42), smooth((t - GATHER * 0.4) / (SLAM - GATHER * 0.4)));
      pose.rightPalm.copy(pose.ball).add(a.set(-R, 0, 0));
      pose.leftPalm.copy(pose.ball).add(a.set(R, 0, 0));
      pose.rightNormal.set(1, 0, 0);
      pose.leftNormal.set(-1, 0, 0);
      pose.rightFingers.set(0, 1, 0.2);
      pose.leftFingers.set(0, 1, 0.2);
      pose.rightGrip = pose.leftGrip = 1;
      toWorld(court.ball.position, pose.ball, player);
      if (t >= SLAM) {
        slammed = true;
        court.ball.dropThrough(hoop, -6.5, hoop.dirZ * 0.4, 0.1);
        gameEvents.emit('dunk', { position: rim, landing: { x: to.x, z: to.z }, characterId: character.id, yours: player.team === court.me.team, power, shatter });
        court.finishShot(true, { shatter });
      }
    } else {
      // Hands on the rim.
      toLocal(local, a.set(rim.x, rim.y, rim.z), player);
      const reach = Math.max(0.25, local.z - 0.38);
      pose.rightPalm.set(local.x - 0.2, local.y + 0.02, reach);
      pose.leftPalm.set(local.x + 0.2, local.y + 0.02, reach);
      pose.rightNormal.set(0, -0.6, 0.8);
      pose.leftNormal.set(0, -0.6, 0.8);
      pose.rightFingers.set(0, 0.2, 1);
      pose.leftFingers.set(0, 0.2, 1);
      pose.rightGrip = pose.leftGrip = t < hangEnd ? 1 : Math.max(0, 1 - (t - hangEnd) / 0.12);
    }

    if (t >= end) player.end();
  };

  player.yaw = yawTo(position, rim);
  player.begin('dunking', { update });
  court.takeShot({ ...zone, zone: 'dunk', grade: 'perfect', outcome: 'dunk', made: true, hoopId: hoop.id, dunk: true, player });
}
