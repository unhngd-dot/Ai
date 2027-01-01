import { useEffect, useRef, useState } from "react";
import type * as THREEType from "three";
import { Box, Pause, Play, RotateCcw } from "lucide-react";
import type { Scene3dSpec } from "@/lib/diagramSpec";
import { tryCompileMath } from "@/lib/math";
import { FigureCard } from "./FigureCard";

const NAMED_COLORS: Record<string, string> = {
  blue: "#009fe8",
  gold: "#f5b800",
  yellow: "#f5b800",
  pink: "#f06292",
  green: "#10b981",
  violet: "#6366f1",
  purple: "#8b5cf6",
  red: "#e60012",
  teal: "#14b8a6",
  orange: "#f97316",
};

function resolveColor(c: string): string {
  return NAMED_COLORS[c.toLowerCase()] ?? c;
}

/**
 * Interactive Three.js scene rendered from a declarative JSON spec.
 * Three.js is lazy-loaded (dynamic import) so lessons without a 3-D figure
 * never pay for it — same pattern the app already uses for Mermaid/PDF.
 */
export function Scene3DFigure({ spec, raw }: { spec: Scene3dSpec; raw: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<{ reset: () => void; setAutoRotate: (on: boolean) => void } | null>(null);
  const [failed, setFailed] = useState(false);
  const [rotating, setRotating] = useState(spec.autoRotate);

  useEffect(() => {
    let disposed = false;
    let raf = 0;
    let cleanup: (() => void) | null = null;

    (async () => {
      try {
        const THREE = await import("three");
        const { OrbitControls } = await import("three/addons/controls/OrbitControls.js");
        const host = hostRef.current;
        if (!host || disposed) return;

        const width = host.clientWidth || 640;
        const height = 340;
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height);
        host.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
        const camPos = spec.camera ?? [4.6, 3.2, 5.6];
        camera.position.set(camPos[0], camPos[1], camPos[2]);

        scene.add(new THREE.AmbientLight(0xffffff, 0.95));
        const key = new THREE.DirectionalLight(0xffffff, 1.6);
        key.position.set(4, 8, 3);
        scene.add(key);
        const fill = new THREE.DirectionalLight(0xdbeafe, 0.6);
        fill.position.set(-5, 3, -4);
        scene.add(fill);

        const grid = new THREE.GridHelper(8, 16, 0x94a3b8, 0x94a3b8);
        (grid.material as THREEType.Material).transparent = true;
        (grid.material as THREEType.Material).opacity = 0.28;
        grid.position.y = -1.65;
        scene.add(grid);

        const makeLabel = (text: string) => {
          const canvas = document.createElement("canvas");
          canvas.width = 320;
          canvas.height = 80;
          const ctx = canvas.getContext("2d")!;
          ctx.fillStyle = "rgba(255,255,255,0.92)";
          ctx.beginPath();
          ctx.roundRect(6, 10, 308, 60, 18);
          ctx.fill();
          ctx.fillStyle = "#0f2233";
          ctx.font = "600 30px system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(text.slice(0, 24), 160, 42);
          const tex = new THREE.CanvasTexture(canvas);
          const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
          sprite.scale.set(1.7, 0.425, 1);
          return sprite;
        };

        const materialFor = (color: string) =>
          new THREE.MeshStandardMaterial({ color: resolveColor(color), roughness: 0.42, metalness: 0.08 });

        for (const obj of spec.objects) {
          if (obj.shape === "axes") {
            const axes = new THREE.AxesHelper(2.6);
            axes.position.set(obj.position[0], obj.position[1], obj.position[2]);
            scene.add(axes);
            continue;
          }
          let geo: THREEType.BufferGeometry;
          switch (obj.shape) {
            case "sphere":
              geo = new THREE.SphereGeometry(0.55, 36, 26);
              break;
            case "cone":
              geo = new THREE.ConeGeometry(0.62, 1.25, 36);
              break;
            case "cylinder":
              geo = new THREE.CylinderGeometry(0.46, 0.46, 1.15, 32);
              break;
            case "torus":
              geo = new THREE.TorusGeometry(0.56, 0.2, 18, 44);
              break;
            case "plane":
              geo = new THREE.PlaneGeometry(2.2, 2.2);
              break;
            default:
              geo = new THREE.BoxGeometry(1, 1, 1);
          }
          const mesh = new THREE.Mesh(geo, materialFor(obj.color));
          if (obj.shape === "plane") (mesh.material as THREEType.MeshStandardMaterial).side = THREE.DoubleSide;
          mesh.position.set(obj.position[0], obj.position[1], obj.position[2]);
          mesh.scale.set(obj.scale[0], obj.scale[1], obj.scale[2]);
          mesh.rotation.set(obj.rotation[0], obj.rotation[1], obj.rotation[2]);
          scene.add(mesh);
          if (obj.label) {
            const label = makeLabel(obj.label);
            label.position.set(obj.position[0], obj.position[1] + 0.95 * Math.max(0.4, obj.scale[1]), obj.position[2]);
            scene.add(label);
          }
        }

        if (spec.surface) {
          const fn = tryCompileMath(spec.surface.fn);
          if (fn) {
            const [x0, x1] = spec.surface.xRange;
            const [y0, y1] = spec.surface.yRange;
            const geo = new THREE.PlaneGeometry(x1 - x0, y1 - y0, 54, 40);
            const posAttr = geo.getAttribute("position");
            for (let i = 0; i < posAttr.count; i++) {
              const lx = posAttr.getX(i);
              const ly = posAttr.getY(i);
              const wx = lx + (x0 + x1) / 2;
              const wy = ly + (y0 + y1) / 2;
              const z = fn({ x: wx, y: wy });
              posAttr.setZ(i, Number.isFinite(z) ? z : 0);
            }
            geo.computeVertexNormals();
            geo.rotateX(-Math.PI / 2);
            const mat = new THREE.MeshStandardMaterial({
              color: resolveColor(spec.surface.color),
              roughness: 0.5,
              metalness: 0.05,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.94,
            });
            scene.add(new THREE.Mesh(geo, mat));
            if (spec.surface.wireframe) {
              const wire = new THREE.Mesh(
                geo,
                new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.22 }),
              );
              scene.add(wire);
            }
          }
        }

        if (spec.curve) {
          const fx = tryCompileMath(spec.curve.x);
          const fy = tryCompileMath(spec.curve.y);
          const fz = tryCompileMath(spec.curve.z);
          if (fx && fy && fz) {
            const [t0, t1] = spec.curve.range;
            const pts: THREEType.Vector3[] = [];
            for (let i = 0; i <= 160; i++) {
              const t = t0 + ((t1 - t0) * i) / 160;
              const x = fx({ t, x: t });
              const y = fy({ t, y: t });
              const z = fz({ t, z: t });
              if ([x, y, z].every(Number.isFinite)) pts.push(new THREE.Vector3(x, y, z));
            }
            if (pts.length > 2) {
              const path = new THREE.CatmullRomCurve3(pts);
              const tube = new THREE.TubeGeometry(path, 180, 0.035, 10, false);
              scene.add(new THREE.Mesh(tube, materialFor(spec.curve.color)));
            }
          }
        }

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.autoRotate = spec.autoRotate;
        controls.autoRotateSpeed = 1.1;
        controls.minDistance = 2.2;
        controls.maxDistance = 16;

        viewRef.current = {
          reset: () => {
            camera.position.set(camPos[0], camPos[1], camPos[2]);
            controls.target.set(0, 0, 0);
            controls.update();
          },
          setAutoRotate: (on: boolean) => {
            controls.autoRotate = on;
          },
        };

        const resize = () => {
          const w = host.clientWidth || 640;
          renderer.setSize(w, height);
          camera.aspect = w / height;
          camera.updateProjectionMatrix();
        };
        const ro = new ResizeObserver(resize);
        ro.observe(host);

        const loop = () => {
          if (disposed) return;
          raf = requestAnimationFrame(loop);
          controls.update();
          renderer.render(scene, camera);
        };
        loop();

        cleanup = () => {
          ro.disconnect();
          controls.dispose();
          scene.traverse((node) => {
            const mesh = node as THREEType.Mesh;
            if (mesh.geometry) mesh.geometry.dispose();
            const mat = (mesh as THREEType.Mesh).material as THREEType.Material | THREEType.Material[] | undefined;
            if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
            else if (mat) {
              const withMap = mat as THREEType.MeshBasicMaterial;
              if (withMap.map) withMap.map.dispose();
              mat.dispose();
            }
          });
          renderer.dispose();
          renderer.domElement.remove();
        };
      } catch {
        if (!disposed) setFailed(true);
      }
    })();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      cleanup?.();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (failed) {
    return (
      <div className="my-4 rounded-2xl border px-4 py-3 text-[13px]" style={{ background: "var(--bg-subtle)", borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}>
        3D preview could not start on this device. The spec is copied below so it can be opened anywhere:
        <pre className="mt-2 overflow-x-auto font-mono text-[12px]">{raw}</pre>
      </div>
    );
  }

  return (
    <FigureCard kind="3D scene" icon={<Box size={15} />} title={spec.title} copyText={raw}>
      <div
        ref={hostRef}
        className="w-full touch-none overflow-hidden rounded-xl"
        style={{ height: 340, background: "var(--bg-subtle)", cursor: "grab" }}
      />
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <span className="flex-1 text-[11px]" style={{ color: "var(--text-muted)" }}>
          Drag to orbit · Scroll or pinch to zoom
        </span>
        <button
          type="button"
          onClick={() => {
            const next = !rotating;
            setRotating(next);
            viewRef.current?.setAutoRotate(next);
          }}
          className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors hover:bg-[var(--bg-hover)]"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
        >
          {rotating ? <Pause size={12} /> : <Play size={12} />}
          {rotating ? "Pause spin" : "Spin"}
        </button>
        <button
          type="button"
          onClick={() => viewRef.current?.reset()}
          className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors hover:bg-[var(--bg-hover)]"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
        >
          <RotateCcw size={12} />
          Reset view
        </button>
      </div>
    </FigureCard>
  );
}
