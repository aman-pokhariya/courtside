// A legend in 3D. /models/player.glb brings the skeleton; their own human body,
// face and clothes are put on it by legendBody.js, which also moves it.
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { use, useEffect, useMemo, useRef } from 'react';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { loadHuman, retainHuman } from '../characters/human/humanAssets.js';
import { PlayerShadow } from '../graphics/ContactShadows.jsx';
import { publicUrl } from '../publicUrl.js';
import { finish, inPieces } from '../steps.js';
import { LegendBody, LOCOMOTION_CLIPS } from './legendBody.js';

const FILES = [publicUrl('models/player.glb'), ...LOCOMOTION_CLIPS.map(([, url]) => url)];

// Downloads everything one legend needs, before it is shown.
export function preloadLegend(id) {
  useGLTF.preload(FILES);
  loadHuman(id).catch(() => {});
}
// A failed download is remembered too. Forget it before trying again.
export const forgetFailedLegends = () => useGLTF.clear(FILES);

// Making a body takes about 0.1 s. For somebody who joins while you are looking
// at the court, that is spread over many pictures.
const inTheMaking = new WeakMap(); // player -> promise of a LegendBody
function bodySoon({ player, budget }, steps) {
  if (!inTheMaking.has(player)) inTheMaking.set(player, inPieces(steps(), budget));
  return inTheMaking.get(player);
}

// Loads the skeleton + clips once (useGLTF caches them) and poses a legend.
// joining: { player, budget }, budget(): how many ms to spend before a picture
export function LegendModel({ motionRef, playerGroupRef, character, simple = false, joining = null }) {
  const [avatar, ...clipFiles] = useGLTF(FILES);
  const assets = use(loadHuman(character.id));
  const steps = () => LegendBody.steps({ scene: cloneSkeleton(avatar.scene), character, assets, clipFiles, simple });
  const early = joining && use(bodySoon(joining, steps));
  const body = useMemo(
    () => (early?.simple === simple && !early.dressing.disposed ? early : finish(steps())),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [early, avatar.scene, character, simple, assets, ...clipFiles],
  );
  useEffect(() => body.dressing.retain(), [body]);
  useEffect(() => retainHuman(character.id), [character.id, assets]);
  useEffect(() => () => body.dispose(), [body]);

  useFrame((_, delta) => {
    if (motionRef.current && playerGroupRef.current) body.update(Math.min(delta, 0.05), motionRef.current, playerGroupRef.current);
  }, -1);

  return (
    <primitive object={body.scene} scale={body.scale} position={[0, body.offsetY, 0]} dispose={null} />
  );
}

// A player on the court. player: play/Player.js, simple: no cloth physics,
// budget: for players who join later, see LegendModel
export default function HumanPlayer({ player, level, simple = false, budget = null }) {
  const bodyRef = useRef(null);
  const motionRef = useMemo(() => ({ current: player.motion }), [player]);
  const joining = useMemo(() => budget && { player, budget }, [player, budget]);
  // After the court has moved on (-2) and before the body is posed (-1).
  useFrame(() => {
    const { position, lift, yaw, lean, heightScale } = player;
    bodyRef.current.position.set(position.x, lift, position.z);
    bodyRef.current.rotation.set(0, yaw, lean, 'YXZ');
    bodyRef.current.scale.setScalar(heightScale);
  }, -1.5);
  return (
    <>
      <group ref={bodyRef}>
        <LegendModel motionRef={motionRef} playerGroupRef={bodyRef} character={player.character} simple={simple} joining={joining} />
      </group>
      <PlayerShadow player={player} bodyRef={bodyRef} level={level} />
    </>
  );
}
