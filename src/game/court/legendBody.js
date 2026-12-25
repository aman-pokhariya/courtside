// The moving body of a legend: walking and running clips, recorded moves, the
// arm and leg rigs for dribbling and shooting, celebrations, and the clothes.
// Used by HumanPlayer.jsx, by the dev pages and by the tests.
import { AnimationMixer, MathUtils, Vector3 } from 'three';
import { applyBodyBuild } from '../characters/bodyBuild.js';
import { dressingSteps } from '../characters/bodyDress.js';
import { createCelebrationRig } from '../characters/celebrationRig.js';
import { createDribbleRig } from './dribbleRig.js';
import { createFootRig } from './footRig.js';
import { createMoveRig } from './moveRig.js';
import { PLAYER_ANIMATIONS, preparePlayerClip } from './playerAnimations.js';
import { createShotRig } from './shotRig.js';

const TARGET_HEIGHT = 1.88; // every legend is built at 1.88 m; the game scales the actor to their real height
export const LOCOMOTION_CLIPS = PLAYER_ANIMATIONS.filter(([name]) => name !== 'jump');
const STEPPING = ['walk', 'run', 'sprint'];
const joint = new Vector3();
// Speed (m/s) at which a clip looks right, and how far it may be stretched.
const PACE = { walk: [2.2, 0.45, 1.3], run: [4.5, 0.65, 1.4], sprint: [7.2, 0.7, 1.35] };

export class LegendBody {
  // Makes one: finish(LegendBody.steps(...)), or a little at a time (steps.js).
  // scene: a fresh copy of the skeleton. assets: loadHuman(). clipFiles: the
  // loaded glb of every locomotion clip. simple: clothes without cloth physics.
  static* steps({ scene, character, assets, clipFiles, simple = false }) {
    // Legend proportions on the skeleton itself (shoulders, limbs, bulk, head).
    const profile = applyBodyBuild(scene, character);
    const dressing = yield* dressingSteps({ scene, character, profile, assets, simple });
    yield;
    return new LegendBody({ scene, assets, clipFiles, simple, dressing });
  }

  constructor({ scene, assets, clipFiles, simple, dressing }) {
    this.scene = scene;
    this.simple = simple;
    this.dressing = dressing;
    this.moves = createMoveRig(scene, assets.moves);
    this.scale = TARGET_HEIGHT / (this.dressing.top - this.dressing.bottom);
    this.offsetY = -this.dressing.bottom * this.scale;
    this.clips = Object.fromEntries(LOCOMOTION_CLIPS.map(([name], i) => [name, preparePlayerClip(clipFiles[i].animations[0], name, scene, clipFiles[i].scene)]));
    this.mixer = new AnimationMixer(scene);
    this.action = null;
    this.dribbleWeight = 0;
    this.dribble = createDribbleRig(scene);
    this.shot = createShotRig(scene, this.dressing);
    this.celebration = createCelebrationRig(scene);
    this.feet = createFootRig(scene, dressing.shoes);
    this.head = scene.getObjectByName('Head');
  }

  dispose() {
    this.restore();
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.scene);
    this.action = null;
    this.dribbleWeight = 0;
  }

  // Undoes last frame's poses (newest first) before the mixer runs.
  restore() {
    this.feet.restore();
    this.celebration?.restore();
    this.shot?.restore();
    this.dribble?.restore();
    this.moves?.restore();
  }

  // motion: play/Player.js. actor: the group that holds the skeleton.
  update(dt, motion, actor) {
    this.restore();
    this.step(dt, motion);
    if (motion.layers) this.moves?.apply(motion.layers);
    this.dribbleWeight = MathUtils.damp(this.dribbleWeight, Number(Boolean(motion.isDribbling)), 23, dt);
    const { dribble, shotPose } = motion;
    if (dribble) this.dribble?.apply(actor, dribble, motion.speed, this.dribbleWeight * (1 - (shotPose?.strength ?? 0)));
    if (shotPose) this.shot?.apply(actor, shotPose);
    this.celebration?.apply(actor, motion);
    this.feet.apply(actor);
    // Last: the shorts and jersey react to the final pose (cloth physics).
    this.dressing.update(dt);
    if (motion.view) this.lookThrough(motion.view, actor);
  }

  // For the first person view (play/FollowCamera.js).
  lookThrough(view, actor) {
    this.dressing.human.showHead(!view.on);
    if (view.on) view.head.copy(actor.worldToLocal(this.head.getWorldPosition(joint)));
  }

  // Standing, walking, running or sprinting.
  step(dt, { moveState, speed }) {
    const clip = this.clips[moveState] ?? this.clips.idle;
    const pace = PACE[moveState];
    const timeScale = pace ? MathUtils.clamp(speed / pace[0], pace[1], pace[2]) : 1;
    const before = this.action;
    if (clip !== before?.getClip()) {
      const next = this.mixer.clipAction(clip);
      next.reset().setEffectiveWeight(1).setEffectiveTimeScale(timeScale);
      // Keep the rhythm of the legs between walking, jogging and sprinting.
      const old = before?.getClip();
      if (old && STEPPING.includes(clip.name) && STEPPING.includes(old.name)) next.time = (before.time / old.duration % 1) * clip.duration;
      next.play();
      if (before) next.crossFadeFrom(before, 0.2, false);
      this.action = next;
    }
    this.action.timeScale = MathUtils.damp(this.action.timeScale, timeScale, 10, dt);
    this.mixer.update(dt);
  }
}
