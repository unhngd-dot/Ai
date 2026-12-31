import * as THREE from "three";

export type DoraemonMood = "idle" | "thinking" | "writing" | "waiting" | "celebrate" | "sleepy";
export type DoraemonView = "front" | "three-quarter";
export const LOOP_SECONDS = 6;

/** A locally modelled, articulated Doraemon. No remote models or textures. */
export function createDoraemon({ compact = false, grounded = false }: { compact?: boolean; grounded?: boolean } = {}) {
  const root = new THREE.Group();
  const character = new THREE.Group();
  root.add(character);
  character.name = "character";
  const blue = new THREE.MeshStandardMaterial({ color: "#009fe0", roughness: 0.42, metalness: 0.03 });
  const white = new THREE.MeshStandardMaterial({ color: "#fffdf5", roughness: 0.45 });
  const red = new THREE.MeshStandardMaterial({ color: "#ed3048", roughness: 0.3 });
  const gold = new THREE.MeshStandardMaterial({ color: "#ffcd35", metalness: 0.38, roughness: 0.27 });
  const ink = new THREE.MeshStandardMaterial({ color: "#18323c", roughness: 0.7 });
  const pink = new THREE.MeshStandardMaterial({ color: "#f39a99", roughness: 0.5 });
  const sphere = new THREE.SphereGeometry(1, compact ? 28 : 48, compact ? 20 : 32);

  function ball(parent: THREE.Object3D, material: THREE.Material, position: number[], scale: number[]) {
    const mesh = new THREE.Mesh(sphere, material);
    mesh.position.set(position[0], position[1], position[2]);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function line(parent: THREE.Object3D, points: THREE.Vector3[], radius = 0.012, material = ink) {
    const curve = new THREE.CatmullRomCurve3(points);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, compact ? 24 : 40, radius, compact ? 6 : 8, false), material);
    parent.add(mesh);
    return mesh;
  }
  const body = new THREE.Group();
  character.add(body);
  ball(body, blue, [0, 1.30, 0], [0.82, 0.90, 0.65]);
  ball(body, white, [-0.41, 0.30, 0.15], [0.43, 0.23, 0.59]);
  ball(body, white, [0.41, 0.30, 0.15], [0.43, 0.23, 0.59]);
  ball(body, white, [0, 1.26, 0.47], [0.66, 0.69, 0.25]);
  // The pocket follows the belly surface rather than floating in front of it.
  const bellyZ = (x: number, y: number) => 0.47 + 0.25 * Math.sqrt(Math.max(0, 1 - (x / 0.66) ** 2 - ((y - 1.26) / 0.69) ** 2)) + 0.014;
  const pocket: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    const angle = Math.PI * i / 40;
    const x = -0.46 * Math.cos(angle), y = 1.35 - 0.38 * Math.sin(angle);
    pocket.push(new THREE.Vector3(x, y, bellyZ(x, y)));
  }
  line(body, pocket, 0.013);
  line(body, Array.from({ length: 20 }, (_, i) => {
    const x = -0.46 + i / 19 * 0.92;
    return new THREE.Vector3(x, 1.35, bellyZ(x, 1.35));
  }), 0.013);
  // Red collar, gold bell, little black bell slot.
  ball(body, red, [0, 1.98, 0.02], [0.78, 0.115, 0.61]);
  const bell = new THREE.Group();
  bell.position.set(0, 1.83, 0.80);
  body.add(bell);
  ball(bell, gold, [0, 0, 0], [0.19, 0.19, 0.16]);
  line(bell, [new THREE.Vector3(-0.16, 0.055, 0.1), new THREE.Vector3(0, 0.065, 0.163), new THREE.Vector3(0.16, 0.055, 0.1)], 0.017);
  ball(bell, ink, [0, -0.055, 0.157], [0.035, 0.035, 0.014]);
  line(bell, [new THREE.Vector3(0, -0.06, 0.165), new THREE.Vector3(0, -0.17, 0.08)], 0.013);
  // Back-mounted red tail, visible when the character is turned.
  line(body, [new THREE.Vector3(0, 0.94, -0.57), new THREE.Vector3(0, 0.94, -0.86)], 0.035);
  ball(body, red, [0, 0.94, -0.88], [0.13, 0.13, 0.13]);

  const head = new THREE.Group();
  head.position.y = 2.77;
  head.name = "head";
  character.add(head);
  ball(head, blue, [0, 0.15, 0], [1.16, 1.09, 0.94]);
  // Half-dome ears: half-embedded at the sides of the head, with a darker
  // inner crescent. They are the silhouette cue most people notice first.
  const ears = new THREE.Group();
  ears.name = "ears";
  head.add(ears);
  const earInner = new THREE.MeshStandardMaterial({ color: "#0077b6", roughness: 0.55 });
  [-1, 1].forEach(side => {
    const ear = ball(ears, blue, [side * 1.10, 0.30, 0], [0.30, 0.34, 0.20]);
    ear.name = side < 0 ? "left-ear" : "right-ear";
    const inner = ball(ears, earInner, [side * 1.21, 0.30, 0.07], [0.20, 0.24, 0.13]);
    inner.name = side < 0 ? "left-ear-inner" : "right-ear-inner";
  });
  ball(head, white, [0, -0.03, 0.49], [0.97, 0.88, 0.54]);
  const faceZ = (x: number, y: number) => 0.49 + 0.54 * Math.sqrt(Math.max(0, 1 - (x / 0.97) ** 2 - ((y + 0.03) / 0.88) ** 2)) + 0.018;
  function faceLine(points: [number, number][], radius = 0.014) {
    return line(head, points.map(([x, y]) => new THREE.Vector3(x, y, faceZ(x, y))), radius);
  }
  const eyes = new THREE.Group();
  head.add(eyes);
  eyes.name = "open-eyes";
  eyes.position.y = 0.49;
  const eyeWhite = new THREE.MeshPhysicalMaterial({ color: "#fffef9", roughness: 0.25, clearcoat: 0.35 });
  const pupilInk = new THREE.MeshPhysicalMaterial({ color: "#101f2a", roughness: 0.14, clearcoat: 0.85 });
  const glint = new THREE.MeshBasicMaterial({ color: "#e5f7ff" });
  const pupils: THREE.Mesh[] = [];
  [-1, 1].forEach(side => {
    ball(eyes, ink, [side * 0.238, 0, 0.897], [0.26, 0.34, 0.145]);
    ball(eyes, eyeWhite, [side * 0.238, 0, 0.912], [0.245, 0.325, 0.142]);
    const pupil = ball(eyes, pupilInk, [side * 0.185, -0.025, 1.062], [0.088, 0.15, 0.04]);
    pupil.name = side < 0 ? "left-pupil" : "right-pupil";
    ball(pupil, white, [-0.24, 0.32, 0.88], [0.29, 0.21, 0.16]).name = "eye-catchlight";
    ball(pupil, glint, [0.30, -0.34, 0.91], [0.13, 0.11, 0.10]).name = "eye-bounce-light";
    pupils.push(pupil);
  });
  const closedEyes = new THREE.Group();
  head.add(closedEyes);
  closedEyes.name = "closed-eyes";
  [-1, 1].forEach(side => {
    const cx = side * 0.238, cy = 0.47, rx = 0.20, ry = 0.11;
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI * (0.08 + 0.84 * (i / 12));
      const x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry;
      points.push(new THREE.Vector3(x, y, faceZ(x, y) + 0.012));
    }
    line(closedEyes, points, 0.026).name = side < 0 ? "left-closed-eye" : "right-closed-eye";
  });
  ball(head, red, [0, 0.232, 1.085], [0.185, 0.17, 0.15]);
  ball(head, white, [-0.055, 0.288, 1.222], [0.044, 0.033, 0.016]);
  faceLine([[0, 0.1], [0, -0.1], [0, -0.36]], 0.014);
  const smile: [number, number][] = [];
  for (let i = 0; i <= 32; i++) {
    const x = -0.64 + i / 32 * 1.28;
    smile.push([x, -0.37 + 0.6 * x * x + 0.055 * Math.pow(Math.abs(x) / 0.64, 6)]);
  }
  const smileLine = faceLine(smile, 0.018);
  const openMouth = new THREE.Group();
  head.add(openMouth);
  openMouth.name = "happy-mouth";
  // A broad anime-style smile, curved onto the muzzle instead of a flat decal.
  const mouthShape = new THREE.Shape();
  mouthShape.moveTo(-0.63, -0.12);
  mouthShape.quadraticCurveTo(0, -0.59, 0.63, -0.12);
  mouthShape.bezierCurveTo(0.48, -0.65, 0.25, -0.73, 0, -0.74);
  mouthShape.bezierCurveTo(-0.25, -0.73, -0.48, -0.65, -0.63, -0.12);
  function mouthPatch(shape: THREE.Shape, material: THREE.Material, offset: number, name: string) {
    // Boundary-only triangulation makes large chords sink behind the rounded white
    // muzzle. Subdivide the INTERIOR before projecting, so no white stripe cuts
    // through the cavity or tongue when viewed head-on or from the side.
    const baseGeometry = new THREE.ShapeGeometry(shape, 28);
    const flat = baseGeometry.toNonIndexed();
    baseGeometry.dispose();
    const source = flat.getAttribute("position");
    const vertices: number[] = [];
    function triangle(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, depth: number) {
      if (!depth) {
        for (const [x, y] of [[ax, ay], [bx, by], [cx, cy]]) vertices.push(x, y, faceZ(x, y) + offset);
        return;
      }
      const abx = (ax + bx) / 2, aby = (ay + by) / 2;
      const bcx = (bx + cx) / 2, bcy = (by + cy) / 2;
      const cax = (cx + ax) / 2, cay = (cy + ay) / 2;
      triangle(ax, ay, abx, aby, cax, cay, depth - 1);
      triangle(abx, aby, bx, by, bcx, bcy, depth - 1);
      triangle(cax, cay, bcx, bcy, cx, cy, depth - 1);
      triangle(abx, aby, bcx, bcy, cax, cay, depth - 1);
    }
    for (let i = 0; i < source.count; i += 3) triangle(source.getX(i), source.getY(i), source.getX(i + 1), source.getY(i + 1), source.getX(i + 2), source.getY(i + 2), 3);
    flat.dispose();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    const normals: number[] = [];
    for (let i = 0; i < vertices.length; i += 3) {
      const x = vertices[i], y = vertices[i + 1];
      const radius = Math.sqrt(Math.max(0.001, 1 - (x / 0.97) ** 2 - ((y + 0.03) / 0.88) ** 2));
      const normal = new THREE.Vector3(0.54 * x / (0.97 ** 2 * radius), 0.54 * (y + 0.03) / (0.88 ** 2 * radius), 1).normalize();
      normals.push(normal.x, normal.y, normal.z);
    }
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    const patch = new THREE.Mesh(geometry, material);
    patch.name = name;
    openMouth.add(patch);
    return patch;
  }
  const mouthMaterial = new THREE.MeshStandardMaterial({ color: "#67263a", roughness: 0.72, side: THREE.DoubleSide });
  mouthPatch(mouthShape, mouthMaterial, 0.018, "mouth-cavity");
  // A clean ink lip, shaded palate, and curved two-lobed tongue sit on the muzzle.
  // No floating sphere or flat plane cutting through the face.
  const mouthOutline = mouthShape.getPoints(48).map(point => new THREE.Vector3(point.x, point.y, faceZ(point.x, point.y) + 0.027));
  line(openMouth, mouthOutline, 0.014).name = "mouth-outline";
  const palate = new THREE.Shape();
  palate.moveTo(-0.42, -0.29);
  palate.quadraticCurveTo(0, -0.48, 0.42, -0.29);
  palate.quadraticCurveTo(0, -0.58, -0.42, -0.29);
  mouthPatch(palate, new THREE.MeshStandardMaterial({ color: "#401a2b", roughness: 0.9, side: THREE.DoubleSide }), 0.026, "palate-shadow");
  const tongue = new THREE.Shape();
  tongue.moveTo(-0.235, -0.62);
  tongue.bezierCurveTo(-0.23, -0.53, -0.07, -0.52, 0, -0.57);
  tongue.bezierCurveTo(0.07, -0.52, 0.23, -0.53, 0.235, -0.62);
  tongue.quadraticCurveTo(0.18, -0.705, 0, -0.71);
  tongue.quadraticCurveTo(-0.18, -0.705, -0.235, -0.62);
  mouthPatch(tongue, pink, 0.035, "tongue");
  line(openMouth, [-0.58, -0.61, -0.635].map(y => new THREE.Vector3(0, y, faceZ(0, y) + 0.045)), 0.007, mouthMaterial).name = "tongue-crease";
  [-1, 1].forEach(side => {
    for (let row = 0; row < 3; row++) {
      const y = 0.06 - row * 0.18;
      faceLine([[side * 0.40, y], [side * 0.65, y + (1 - row) * 0.055], [side * 0.89, y + (1 - row) * 0.10]], 0.013);
    }
  });

  function arm(side: number) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.69, 1.8, 0);
    body.add(pivot);
    const sleeve = ball(pivot, blue, [side * 0.22, -0.24, 0.015], [0.265, 0.42, 0.28]);
    sleeve.rotation.z = side * 0.52;
    const hand = new THREE.Group();
    hand.position.set(side * 0.39, -0.52, 0.07);
    pivot.add(hand);
    ball(hand, white, [0, 0, 0], [0.255, 0.255, 0.255]);
    return { pivot, hand };
  }
  const left = arm(-1), right = arm(1);
  left.pivot.name = "left-arm";
  right.pivot.name = "right-arm";
  const pencil = new THREE.Group();
  pencil.name = "pencil";
  right.hand.add(pencil);
  pencil.rotation.z = -0.25;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.82, 6), gold);
  pencil.add(barrel);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.18, 6), ink);
  tip.position.y = -0.5;
  tip.rotation.z = Math.PI;
  pencil.add(tip);
  ball(pencil, red, [0, 0.45, 0], [0.05, 0.08, 0.05]);
  pencil.position.set(0, 0.09, 0.21);

  const copter = new THREE.Group();
  copter.position.set(0, 4.02, 0);
  copter.name = "take-copter";
  character.add(copter);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.28), gold);
  stem.position.y = 0.02;
  copter.add(stem);
  const rotor = new THREE.Group();
  rotor.position.y = 0.17;
  copter.add(rotor);
  ball(rotor, gold, [0, 0, 0], [0.12, 0.07, 0.12]);
  ball(rotor, gold, [0, 0, 0], [0.69, 0.027, 0.09]);

  const sparkles = new THREE.Group();
  sparkles.name = "stars";
  root.add(sparkles);
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.07 : 0.16;
    if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  starShape.closePath();
  const starGeometry = new THREE.ExtrudeGeometry(starShape, { depth: 0.045, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, steps: 1 });
  for (let i = 0; i < 7; i++) {
    const star = new THREE.Mesh(starGeometry, i % 2 ? gold : white);
    sparkles.add(star);
  }

  function update(time: number, mood: DoraemonMood, yaw: number) {
    const wave = Math.sin(time * 1.25);
    character.position.y = 0.025 * Math.sin(time * 2.2);
    character.rotation.set(0, yaw, 0);
    character.scale.set(1, 1 + 0.006 * wave, 1);
    head.rotation.set(0, 0, 0);
    left.pivot.rotation.set(0, 0, -0.04 + 0.04 * wave);
    right.pivot.rotation.set(0, 0, 0.04 - 0.04 * wave);
    bell.rotation.z = 0.035 * wave;
    const blinkPhase = time % 5.8;
    const blinkAmount = blinkPhase > 5.45 ? Math.sin((blinkPhase - 5.45) / 0.35 * Math.PI) : 0;
    const blink = blinkAmount > 0.88;
    eyes.scale.y = 1 - 0.92 * blinkAmount;
    const smiling = mood === "celebrate";
    eyes.visible = !blink && !smiling && mood !== "sleepy";
    closedEyes.visible = !eyes.visible;
    closedEyes.rotation.z = 0;
    closedEyes.scale.y = mood === "sleepy" ? -0.45 : 1;
    closedEyes.position.y = mood === "sleepy" ? 0.69 : 0;
    pupils.forEach((pupil, i) => {
      pupil.position.x = (i === 0 ? -0.185 : 0.185) + (mood === "thinking" ? 0.028 * Math.sin(Math.min(time / 1.8, 1) * Math.PI / 2) : Math.sin(time * 0.30) * 0.012);
      pupil.position.y = mood === "thinking" ? 0.035 : -0.025;
    });
    openMouth.visible = smiling;
    smileLine.visible = !smiling;
    pencil.visible = mood === "writing";
    copter.visible = smiling;
    sparkles.visible = smiling;
    if (mood === "thinking") {
      head.rotation.z = -0.10 + 0.025 * wave;
      right.pivot.rotation.set(-0.65, -0.3, 1.95 + 0.05 * wave);
      left.pivot.rotation.z = -0.1;
    } else if (mood === "writing") {
      head.rotation.x = 0.12;
      head.rotation.z = -0.05;
      right.pivot.rotation.set(-0.7, 0.2, 0.65 + 0.1 * Math.sin(time * 3.2));
      left.pivot.rotation.z = -0.25;
    } else if (mood === "waiting") {
      head.rotation.z = 0.09;
      // A single welcoming gesture, then attentive stillness, not an endless wave.
      const waveOnce = Math.sin(Math.min(time / 3.8, 1) * Math.PI);
      right.pivot.rotation.z = 0.2 + 1.4 * waveOnce;
      right.pivot.rotation.x = -0.15 * waveOnce;
    } else if (mood === "celebrate") {
      character.position.y = 0.19 + 0.12 * Math.sin(time * 3);
      character.rotation.z = 0.04 * Math.sin(time * 3);
      const delight = Math.sin(Math.min(time / 5, 1) * Math.PI);
      left.pivot.rotation.z = -0.25 - 0.8 * delight;
      right.pivot.rotation.z = 0.25 + 0.8 * delight;
      head.rotation.x = -0.04 + 0.055 * Math.sin(Math.min(time, 4) * Math.PI / 2);
      bell.rotation.z = 0.07 * Math.sin(time * 2);
      rotor.rotation.y = time * 35;
      sparkles.children.forEach((star, i) => {
        const a = time * 0.22 + i * Math.PI * 2 / 7;
        star.position.set(Math.cos(a) * 1.65, 2.0 + Math.sin(a * 2) * 1.15, Math.sin(a) * 0.7);
        star.rotation.set(0.1, time * 0.35 + i, Math.sin(time * 0.4 + i) * 0.2);
        star.scale.setScalar((0.65 + 0.15 * Math.sin(time * 1.2 + i)) * Math.min(time / 0.8, 1));
      });
    } else if (mood === "sleepy") {
      head.rotation.z = 0.13;
      head.rotation.x = 0.10 + 0.025 * wave;
      character.scale.y = 0.98 + 0.012 * Math.sin(time * 1.5);
      left.pivot.rotation.z = -0.13;
      right.pivot.rotation.z = 0.13;
    }
    // Feet stay planted in the study room, including celebrations and sleep.
    // Breathing comes from the arms/head, not scaling the feet off the floor.
    if (grounded) {
      character.position.y = 0;
      character.rotation.set(0, 0, 0);
      character.scale.set(1, 1, 1);
      copter.visible = false;
    }
  }
  // Blend from the actual outgoing pose, not a neutral reset. This also preserves
  // the current pose if paused halfway through a reaction.
  update(0, "idle", 0);
  const articulated = [character, head, left.pivot, right.pivot, bell, eyes, closedEyes, ...pupils];
  let previousMood: DoraemonMood | null = null;
  let transitionAge = 1;
  const snapshot = () => articulated.map(part => ({ position: part.position.clone(), rotation: part.quaternion.clone(), scale: part.scale.clone() }));
  let from = snapshot();
  function updateSmooth(time: number, mood: DoraemonMood, yaw: number, delta: number) {
    if (previousMood !== mood) {
      from = snapshot();
      transitionAge = previousMood === null && mood === "idle" ? 1 : 0;
      previousMood = mood;
    }
    transitionAge = Math.min(1, transitionAge + Math.max(0, delta) / 0.95);
    update(time, mood, yaw);
    const weight = transitionAge * transitionAge * (3 - 2 * transitionAge);
    articulated.forEach((part, i) => {
      part.position.lerp(from[i].position, 1 - weight);
      part.quaternion.slerp(from[i].rotation, 1 - weight);
      part.scale.lerp(from[i].scale, 1 - weight);
    });
  }
  return { root, update, updateSmooth };
}
