// 3 on 3: a ring under the player you control, and a thin one under the teammate
// your pass would go to (green: free, red: somebody is in the way).
// Against others: a red ring round your ball while somebody grabs at it.
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';

const FREE = new THREE.Color('#22e57a');
const RISKY = new THREE.Color('#ff4d3d');
export const ON_THE_FLOOR = 4; // drawn after the painted lines and puddles

function Ring({ meshRef, inner, outer, color }) {
  return (
    <mesh ref={meshRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.018, 0]} renderOrder={ON_THE_FLOOR} visible={false}>
      <ringGeometry args={[inner, outer, 40]} />
      <meshBasicMaterial color={color} toneMapped={false} transparent opacity={0.9} depthWrite={false} />
    </mesh>
  );
}

export default function TeamMarks({ court }) {
  const mine = useRef(null);
  const target = useRef(null);
  const danger = useRef(null);
  useFrame(({ clock, camera }) => {
    const { me, aimed, rules, players, quiet, ball, threat } = court;
    danger.current.visible = Boolean(threat);
    if (threat) {
      danger.current.position.copy(ball.position);
      danger.current.quaternion.copy(camera.quaternion);
      danger.current.scale.setScalar(1 + Math.max(0, threat.left) * 1.3); // closes in
    }
    const show = Boolean(rules.live && players.length > 2 && !quiet);
    mine.current.visible = show;
    target.current.visible = show && Boolean(aimed);
    if (!show) return;
    mine.current.position.x = me.position.x;
    mine.current.position.z = me.position.z;
    if (!aimed) return;
    target.current.position.x = aimed.to.position.x;
    target.current.position.z = aimed.to.position.z;
    target.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 6) * 0.06);
    target.current.material.color.lerpColors(FREE, RISKY, Math.min(1, aimed.risk * 1.6));
  }, -1);
  return (
    <>
      <Ring meshRef={mine} inner={0.4} outer={0.49} color="#ffb703" />
      <Ring meshRef={target} inner={0.46} outer={0.5} color="#22e57a" />
      <mesh ref={danger} renderOrder={ON_THE_FLOOR + 1} visible={false}>
        <ringGeometry args={[0.19, 0.235, 32]} />
        <meshBasicMaterial color="#ff3b2d" toneMapped={false} transparent opacity={0.95} depthTest={false} depthWrite={false} />
      </mesh>
    </>
  );
}
