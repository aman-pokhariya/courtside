// Signature celebrations and the dunk knee tuck. Runs AFTER the animation
// mixer and the dribble/shot rigs, and bends the same bones a little further.
//
// Each celebration is described with hand targets in the player's own space
// (metres for a 1.88 m body: +Y up, +Z forward, the player's right hand on -X)
// and small extra rotations for the spine, neck and shoulders. The arm IK from
// dribbleRig.js places the hands; the "weight" fades the pose in and out.
import { Euler, MathUtils, Quaternion, Vector3 } from 'three';
import { createLimbReach } from '../court/dribbleRig.js';

export const CELEBRATION_SECONDS = 1.8;
export const CELEBRATION_IDS = ['night-night', 'shrug', 'jaw-out', 'flex', 'shimmy', 'ear-cup', 'reaper', 'finger-up'];

const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'];

// Each returns the pose at time t (seconds). Arms: { target, pole } or null.
const POSES = {
  'night-night': () => ({
    right: { target: [-0.17, 1.64, 0.07], pole: [-0.3, -0.6, -0.4] },
    left: { target: [-0.1, 1.67, 0.12], pole: [0.6, -0.6, 0.2] },
    neck: [0.05, 0.12, 0.32], spine: [0.03, 0.1, 0.06], fingers: 'flat',
  }),
  shrug: (t) => {
    const lift = Math.sin(Math.min(1, t / 0.5) * Math.PI / 2);
    return {
      right: { target: [-0.44, 1.08 + 0.04 * lift, 0.24], pole: [-0.6, -0.6, -0.4] },
      left: { target: [0.44, 1.08 + 0.04 * lift, 0.24], pole: [0.6, -0.6, -0.4] },
      shoulders: 0.22 * lift, neck: [-0.05, 0, 0.16 * lift], spine: [-0.03, 0, 0], fingers: 'open',
    };
  },
  'jaw-out': (t) => ({
    right: { target: [-0.3, 0.98, 0.1], pole: [-0.7, 0.1, -0.5] },
    left: { target: [0.3, 0.98, 0.1], pole: [0.7, 0.1, -0.5] },
    neck: [-0.38, 0.12 * Math.sin(t * 3), 0], spine: [-0.16, 0, 0], shoulders: -0.05, fingers: 'fist',
  }),
  flex: (t) => {
    const roar = 0.5 + 0.5 * Math.sin(t * 9);
    return {
      right: { target: [-0.34, 1.74, 0.03], pole: [-0.9, -0.25, -0.2] },
      left: { target: [0.34, 1.74, 0.03], pole: [0.9, -0.25, -0.2] },
      neck: [-0.32 - 0.05 * roar, 0, 0], spine: [-0.12, 0, 0], shoulders: 0.1, fingers: 'fist',
    };
  },
  shimmy: (t) => {
    const s = Math.sin(t * 15);
    return {
      right: { target: [-0.22, 1.22, 0.3 + 0.05 * s], pole: [-0.8, -0.5, -0.3] },
      left: { target: [0.22, 1.22, 0.3 - 0.05 * s], pole: [0.8, -0.5, -0.3] },
      spine: [0.05, 0.22 * s, 0], neck: [0, -0.18 * s, 0], shoulders: 0.08 * Math.abs(s), fingers: 'fist',
    };
  },
  'ear-cup': (t) => ({
    left: { target: [0.17, 1.71, 0.0], pole: [0.9, 0.1, -0.4] },
    right: { target: [-0.38, 1.12 + 0.03 * Math.sin(t * 4), 0.18], pole: [-0.6, -0.6, -0.4] },
    neck: [0.02, -0.25, -0.22], spine: [-0.04, -0.12, -0.05], fingers: 'cup',
  }),
  reaper: (t) => {
    const sweep = MathUtils.smoothstep(t, 0.2, 1.2);
    const from = [-0.36, 1.78, 0.22];
    const to = [0.32, 1.0, 0.36];
    const hand = from.map((v, i) => MathUtils.lerp(v, to[i], sweep));
    return {
      right: { target: hand, pole: [-0.5, -0.8, -0.3] },
      left: { target: [hand[0] + 0.12, hand[1] - 0.14, hand[2] + 0.03], pole: [0.6, -0.7, -0.2] },
      spine: [0.12 * sweep, MathUtils.lerp(0.35, -0.4, sweep), 0], neck: [0.1, MathUtils.lerp(-0.2, 0.25, sweep), 0], fingers: 'fist',
    };
  },
  'finger-up': (t) => ({
    right: { target: [-0.16, 2.16, 0.1], pole: [-0.9, 0.0, -0.2] },
    left: null,
    neck: [-0.12, 0.08 * Math.sin(t * 2), 0], spine: [-0.06, 0, 0], fingers: 'point',
  }),
};

function envelope(time) {
  return MathUtils.smoothstep(time, 0, 0.22) * (1 - MathUtils.smoothstep(time, CELEBRATION_SECONDS - 0.35, CELEBRATION_SECONDS));
}

export function createCelebrationRig(scene) {
  const bone = (name) => scene.getObjectByName(name);
  const spine = bone('Spine1') ?? bone('Spine');
  const neck = bone('Neck');
  const arms = {};
  for (const side of ['Right', 'Left']) {
    const upper = bone(`${side}Arm`);
    const lower = bone(`${side}ForeArm`);
    const hand = bone(`${side}Hand`);
    const shoulder = bone(`${side}Shoulder`);
    if (!upper || !lower || !hand) return null;
    arms[side] = {
      shoulder, upper, lower, hand,
      reach: createLimbReach(upper, lower, hand),
      fingers: FINGERS.flatMap((finger) => [1, 2, 3].map((joint) => ({ finger, joint, bone: bone(`${side}Hand${finger}${joint}`) }))).filter((entry) => entry.bone),
      thumb: [1, 2].map((joint) => bone(`${side}HandThumb${joint}`)).filter(Boolean),
    };
  }
  const legs = ['Left', 'Right'].map((side) => {
    const thigh = bone(`${side}UpLeg`);
    const shin = bone(`${side}Leg`);
    const foot = bone(`${side}Foot`);
    return thigh && shin && foot ? { side, thigh, shin, foot, reach: createLimbReach(thigh, shin, foot) } : null;
  }).filter(Boolean);

  const touched = [spine, neck, ...Object.values(arms).flatMap((arm) => [arm.shoulder, arm.upper, arm.lower, arm.hand, ...arm.fingers.map((f) => f.bone), ...arm.thumb]), ...legs.flatMap((leg) => [leg.thigh, leg.shin, leg.foot])]
    .filter(Boolean)
    .map((joint) => ({ joint, base: new Quaternion() }));
  let posed = false;

  const actorRotation = new Quaternion();
  const delta = new Quaternion();
  const euler = new Euler();
  const target = new Vector3();
  const pole = new Vector3();
  const hipPosition = new Vector3();
  const footRotation = new Quaternion();
  const parentRotation = new Quaternion();

  function turn(joint, [x, y, z], weight) {
    if (!joint) return;
    joint.quaternion.premultiply(delta.setFromEuler(euler.set(x * weight, y * weight, z * weight)));
  }

  function curl(arm, style, weight) {
    for (const { finger, joint, bone: fingerBone } of arm.fingers) {
      let amount = 0;
      if (style === 'fist') amount = 1.25;
      else if (style === 'point') amount = finger === 'Index' ? 0 : 1.35;
      else if (style === 'cup') amount = 0.55;
      else if (style === 'open') amount = -0.05;
      else if (style === 'flat') amount = 0.08;
      if (joint === 1) amount *= 0.85;
      fingerBone.quaternion.multiply(delta.setFromEuler(euler.set(amount * weight, 0, 0)));
    }
    if (style === 'fist' || style === 'point') {
      for (const thumbBone of arm.thumb) thumbBone.quaternion.multiply(delta.setFromEuler(euler.set(0.35 * weight, 0, 0.25 * weight)));
    }
  }

  return {
    restore() {
      if (!posed) return;
      for (const { joint, base } of touched) joint.quaternion.copy(base);
      posed = false;
    },
    apply(actor, motion) {
      const celebration = motion.celebration;
      const dunk = motion.dunk;
      const weight = celebration?.active && POSES[celebration.id] ? envelope(celebration.time) : 0;
      const tuck = dunk?.active ? Math.sin(Math.PI * MathUtils.clamp(dunk.t, 0, 1)) : 0;
      if (weight < 1e-3 && tuck < 1e-3) return;
      for (const entry of touched) entry.base.copy(entry.joint.quaternion);
      posed = true;
      actor.getWorldQuaternion(actorRotation);

      if (weight >= 1e-3) {
        const pose = POSES[celebration.id](celebration.time);
        if (pose.spine) turn(spine, pose.spine, weight);
        if (pose.neck) turn(neck, pose.neck, weight);
        if (pose.shoulders) {
          // Shoulder bones point outward along their +Y; rotating about the
          // forward axis lifts (or drops) the whole arm.
          turn(arms.Right.shoulder, [0, 0, -pose.shoulders], weight);
          turn(arms.Left.shoulder, [0, 0, pose.shoulders], weight);
        }
        for (const side of ['Right', 'Left']) {
          const arm = arms[side];
          const spec = pose[side.toLowerCase()];
          if (spec) {
            actor.localToWorld(target.set(...spec.target));
            pole.set(...spec.pole).applyQuaternion(actorRotation);
            arm.reach(target, pole, weight);
          }
          if (pose.fingers && (spec || pose.fingers === 'fist')) curl(arm, pose.fingers, weight);
        }
      }

      if (tuck >= 1e-3) {
        // Pull the feet up and back under the body while in the air.
        for (const leg of legs) {
          const sign = leg.side === 'Left' ? 1 : -1;
          leg.foot.getWorldQuaternion(footRotation);
          leg.thigh.getWorldPosition(hipPosition);
          actor.localToWorld(target.set(sign * 0.13, 0.42, -0.12));
          // keep the hip-to-foot distance reachable even if the hips moved
          pole.set(sign * 0.15, 0, 1).applyQuaternion(actorRotation);
          leg.reach(target, pole, tuck * 0.85);
          leg.shin.getWorldQuaternion(parentRotation).invert();
          leg.foot.quaternion.slerp(parentRotation.multiply(footRotation), 0.6 * tuck);
        }
      }
    },
  };
}
