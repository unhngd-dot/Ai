import { useEffect, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { createDoraemon, type DoraemonMood, type DoraemonView } from "./doraemonRig";

export interface StageControls {
  mood: DoraemonMood;
  playing: boolean;
  speed: number;
  view: DoraemonView;
  replay: number;
}

export default function DoraemonCanvas({ controls, onProgress, embedded = false, label = "Interactive 3D Doraemon. Drag horizontally to turn the character.", fallback }: {
  controls: StageControls;
  onProgress?: (time: number) => void;
  embedded?: boolean;
  label?: string;
  fallback?: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(controls);
  const progress = useRef(onProgress);
  const [failed, setFailed] = useState(false);
  latest.current = controls;
  progress.current = onProgress;

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      setFailed(true);
      return;
    }
    setFailed(false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, embedded ? 1.5 : 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.setAttribute("aria-label", label);
    renderer.domElement.style.cssText = "display:block;width:100%;height:100%;touch-action:pan-y;";
    renderer.domElement.setAttribute("role", "img");
    container.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
    camera.position.set(0, 2.8, 10.8);
    camera.lookAt(0, 2.1, 0);
    scene.add(new THREE.HemisphereLight("#effbff", "#81a5ac", 1.8));
    const key = new THREE.DirectionalLight("#fff5e4", 3.2);
    key.position.set(-3, 6, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(embedded ? 512 : 2048, embedded ? 512 : 2048);
    key.shadow.camera.left = -4;
    key.shadow.camera.right = 4;
    key.shadow.camera.top = 6;
    key.shadow.camera.bottom = -4;
    key.shadow.normalBias = 0.035;
    key.shadow.bias = -0.0001;
    key.shadow.radius = 5;
    scene.add(key);
    const rim = new THREE.DirectionalLight("#bcf1ff", 2);
    rim.position.set(3, 4, -4);
    scene.add(rim);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.14, color: "#1b506d" }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.055;
    floor.receiveShadow = true;
    scene.add(floor);
    const rig = createDoraemon({ compact: embedded, grounded: embedded });
    scene.add(rig.root);

    let dragging = false, lastX = 0, manualYaw = 0;
    const down = (event: PointerEvent) => {
      if (embedded) return;
      dragging = true;
      lastX = event.clientX;
      renderer.domElement.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      if (!dragging) return;
      manualYaw += (event.clientX - lastX) * 0.009;
      lastX = event.clientX;
    };
    const up = () => { dragging = false; };
    let contextUnavailable = false;
    const contextLost = (event: Event) => { event.preventDefault(); contextUnavailable = true; setFailed(true); };
    renderer.domElement.addEventListener("pointerdown", down);
    renderer.domElement.addEventListener("pointermove", move);
    renderer.domElement.addEventListener("pointerup", up);
    renderer.domElement.addEventListener("pointercancel", up);
    renderer.domElement.addEventListener("webglcontextlost", contextLost);
    let needsRender = true;
    const resize = () => {
      needsRender = true;
      const width = container.clientWidth, height = container.clientHeight;
      renderer.setSize(width, height);
      camera.aspect = width / Math.max(height, 1);
      camera.position.z = embedded ? 9.8 : camera.aspect < 0.8 ? 12.8 : 10.8;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();
    let visible = true;
    const visibility = new IntersectionObserver(entries => { visible = entries[0]?.isIntersecting ?? true; needsRender = true; });
    visibility.observe(container);
    let firstPose = true;
    let frame = 0, time = 0, previous = performance.now(), report = 0, lastDraw = 0;
    let previousPlaying = latest.current.playing;
    let previousMood = latest.current.mood, previousReplay = latest.current.replay, previousView = latest.current.view;
    let yaw = embedded || latest.current.view === "front" ? 0 : -0.38;
    const render = (now: number) => {
      const current = latest.current;
      if (document.hidden || !visible || contextUnavailable) {
        previous = now;
        frame = requestAnimationFrame(render);
        return;
      }
      if (embedded && now - lastDraw < 1000 / 30) {
        frame = requestAnimationFrame(render);
        return;
      }
      lastDraw = now;
      const delta = Math.min((now - previous) / 1000, 0.05);
      previous = now;
      const poseChanged = current.mood !== previousMood || current.replay !== previousReplay;
      if (poseChanged) {
        time = 0;
        needsRender = true;
        previousMood = current.mood;
        previousReplay = current.replay;
      }
      if (previousView !== current.view) {
        needsRender = true;
        manualYaw = 0;
        previousView = current.view;
      }
      if (current.playing !== previousPlaying) needsRender = true;
      previousPlaying = current.playing;
      if (current.playing) time += delta * current.speed;
      const targetYaw = embedded ? 0 : (current.view === "front" ? 0 : -0.38) + manualYaw;
      yaw += (targetYaw - yaw) * (1 - Math.exp(-delta * 10));
      if (current.playing || needsRender || Math.abs(targetYaw - yaw) > 0.001 || dragging) {
        if (current.playing) rig.updateSmooth(time, current.mood, yaw, delta);
        else if (firstPose || poseChanged || !embedded) rig.update(time, current.mood, yaw);
        firstPose = false;
        renderer.render(scene, camera);
        needsRender = false;
      }
      if (now - report > 80) {
        progress.current?.(time);
        report = now;
      }
      frame = requestAnimationFrame(render);
    };
    frame = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      visibility.disconnect();
      renderer.domElement.removeEventListener("pointerdown", down);
      renderer.domElement.removeEventListener("pointermove", move);
      renderer.domElement.removeEventListener("pointerup", up);
      renderer.domElement.removeEventListener("pointercancel", up);
      renderer.domElement.removeEventListener("webglcontextlost", contextLost);
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      scene.traverse(object => {
        if (object instanceof THREE.Mesh) {
          geometries.add(object.geometry);
          (Array.isArray(object.material) ? object.material : [object.material]).forEach(material => materials.add(material));
        }
      });
      geometries.forEach(geometry => geometry.dispose());
      materials.forEach(material => material.dispose());
      key.shadow.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [embedded]);

  useEffect(() => {
    host.current?.querySelector("canvas")?.setAttribute("aria-label", label);
  }, [label]);

  return <div className={embedded ? "dora-character-canvas dora-character-embedded" : "dora-canvas"} ref={host}>
    {failed && (embedded ? <div className="dora-character-fallback">{fallback}</div> : <div className="dora-webgl-fallback" role="alert"><strong>A little more graphics power needed.</strong><p>This 3D demo needs WebGL. Try a browser with hardware acceleration enabled, then reload.</p></div>)}
  </div>;
}
