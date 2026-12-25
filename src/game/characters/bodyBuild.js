// Per-legend body proportions for the skeleton in /models/player.glb.
//
// The skeleton is Mixamo-style: every bone's +Y axis points along the bone
// toward its child, so a child's position.y is the length of its parent's
// segment. Two kinds of change are made, and neither shears the mesh:
//
//   bulk    a uniform scale of ONE bone's own region (chest, upper arm, ...).
//           Its children get the inverse scale and a divided position, so the
//           joints stay where they were and only that bone's skin grows.
//           Bones that are not listed (fingers, eyes, toes) inherit their
//           parent's bulk, so a bigger hand has bigger fingers.
//   length  moves a child joint along its parent's +Y (longer shins, arms).
//
// Shoulder width moves the upper-arm joints outward along the collarbones.
// Overall height is NOT handled here: the actor group is scaled by
// heightM / 1.88 in the game.

// Sole and crown of the body that the skeleton was made for, in metres.
export const AVATAR_REST = { bottom: 0.0001, top: 1.8389 };

// Small per-legend touches on top of the roster's build numbers.
const BODY_TWEAKS = {
  curry: { calf: 0.97 },
  jordan: { calf: 1.03, armLength: 0.015 },
  kobe: { calf: 1.01 },
  lebron: { thigh: 1.04, calf: 1.04, neck: 1.04 },
  shaq: { thigh: 1.05, calf: 1.06, neck: 1.07, armLength: 0.01 },
  iverson: { armLength: 0.025, thigh: 0.95, calf: 0.95 },
  durant: { armLength: 0.05, legLength: 0.04, neckLength: 0.07, thigh: 0.92, calf: 0.9, neck: 0.96 },
  kyrie: { armLength: 0.01, thigh: 1.0, calf: 0.99 },
};

const towards = (k, value) => 1 + k * (value - 1);

// Everything the body builders need to know about one legend's shape.
export function getBodyProfile(character) {
  const build = { shoulders: 1, torso: 1, arms: 1, legs: 1, head: 1, ...(character?.build ?? {}) };
  const heightScale = (character?.heightM ?? 1.88) / 1.88;
  const tweak = BODY_TWEAKS[character?.id] ?? {};
  const armLength = tweak.armLength ?? 0;
  const legLength = tweak.legLength ?? 0;

  const bulk = {
    Spine: towards(0.3, build.torso),
    Spine1: towards(0.3, build.torso),
    Spine2: towards(0.2, build.torso) * towards(0.12, build.shoulders),
    Neck: towards(0.28, build.torso) * (tweak.neck ?? 1),
    Shoulder: towards(0.3, build.shoulders),
    Arm: towards(0.34, build.arms),
    ForeArm: towards(0.28, build.arms),
    Hand: towards(0.12, build.arms),
    UpLeg: 1,
    Leg: 1,
    Foot: towards(0.22, build.legs),
    // Tall players do not have proportionally bigger heads, so the head is
    // shrunk back against the actor's height scale.
    Head: towards(0.5, build.head) / heightScale ** 0.55,
  };

  return {
    bulk,
    lengths: {
      // NBA bodies: long arms (wingspan > height) and long legs.
      upperArm: 1.03 + armLength,
      foreArm: 1.03 + armLength,
      thigh: 1.02 + legLength,
      shin: 1.03 + legLength,
      neck: 1 + (tweak.neckLength ?? 0),
    },
    shoulderShift: 0.1 * (build.shoulders - 1) + 0.008,
    hipShift: 0.03 * (build.torso - 1),
    // Thickness multipliers for the procedural legs (see bodyLimbs.js).
    legs: {
      thigh: towards(0.38, build.legs) * (tweak.thigh ?? 1),
      calf: towards(0.3, build.legs) * (tweak.calf ?? 1),
    },
  };
}

const SIDED = /^(Left|Right)/;

function bulkFor(profile, name) {
  const key = name.replace(SIDED, '');
  return profile.bulk[key];
}

function lengthFor(profile, name) {
  const key = name.replace(SIDED, '');
  switch (key) {
    case 'ForeArm': return profile.lengths.upperArm;
    case 'Hand': return profile.lengths.foreArm;
    case 'Leg': return profile.lengths.thigh;
    case 'Foot': return profile.lengths.shin;
    case 'Head': return profile.lengths.neck;
    default: return 1;
  }
}

// Reshapes the (cloned) skeleton for a legend. Call it on a fresh clone BEFORE
// the dribble / shot / celebration rigs measure the bones. Safe to call again:
// it always starts from the bones' original rest values.
export function applyBodyBuild(scene, character) {
  const profile = getBodyProfile(character);
  const effective = new Map();

  scene.traverse((bone) => {
    if (!bone.isBone) return;
    if (!bone.userData.restPosition) {
      bone.userData.restPosition = bone.position.clone();
      bone.userData.restScale = bone.scale.clone();
    }
    const parentBulk = bone.parent?.isBone ? effective.get(bone.parent) ?? 1 : 1;
    // The hips carry the animated root motion and the dribble crouch divides
    // by their world scale, so they always keep scale 1.
    const own = bone.name === 'Hips' ? 1 : bulkFor(profile, bone.name);
    const bulk = own ?? parentBulk;
    effective.set(bone, bulk);

    bone.scale.copy(bone.userData.restScale).multiplyScalar(bulk / parentBulk);

    const position = bone.userData.restPosition.clone();
    if (/^(Left|Right)Arm$/.test(bone.name)) position.y += profile.shoulderShift;
    if (bone.name === 'LeftUpLeg') position.x += profile.hipShift;
    if (bone.name === 'RightUpLeg') position.x -= profile.hipShift;
    if (bone.name !== 'Hips') position.multiplyScalar(lengthFor(profile, bone.name) / parentBulk);
    bone.position.copy(position);
  });

  scene.updateMatrixWorld(true);
  return profile;
}
