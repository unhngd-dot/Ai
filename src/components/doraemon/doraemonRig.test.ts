import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { createDoraemon, type DoraemonMood } from "./doraemonRig";

const moods: DoraemonMood[] = ["idle", "thinking", "writing", "waiting", "celebrate", "sleepy"];

function withRig(test: (rig: ReturnType<typeof createDoraemon>) => void) {
  const rig = createDoraemon();
  try { test(rig); }
  finally {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    rig.root.traverse(object => {
      if (object instanceof THREE.Mesh) {
        geometries.add(object.geometry);
        (Array.isArray(object.material) ? object.material : [object.material]).forEach(material => materials.add(material));
      }
    });
    geometries.forEach(geometry => geometry.dispose());
    materials.forEach(material => material.dispose());
  }
}

describe("Doraemon animation rig", () => {
  it("keeps embedded feet grounded and facing front in every state", () => {
    const rig = createDoraemon({ compact: true, grounded: true });
    const character = rig.root.getObjectByName("character")!;
    for (const mood of moods) for (const time of [0, 0.5, 2, 4.6]) {
      rig.update(time, mood, 1.2);
      expect(character.position.y).toBe(0);
      expect(character.rotation.toArray().slice(0, 3)).toEqual([0, 0, 0]);
      expect(character.scale.toArray()).toEqual([1, 1, 1]);
      expect(rig.root.getObjectByName("take-copter")!.visible).toBe(false);
    }
    rig.root.traverse(object => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        (Array.isArray(object.material) ? object.material : [object.material]).forEach(material => material.dispose());
      }
    });
  });

  it("keeps every pose finite across all six animation states", () => {
    withRig(rig => {
      for (const mood of moods) {
        for (const time of [0, 0.5, 3, 4.6, 6, 1000]) {
          rig.update(time, mood, -0.38);
          rig.root.updateMatrixWorld(true);
          rig.root.traverse(object => {
            expect(object.matrixWorld.elements.every(Number.isFinite), `${mood} at ${time}`).toBe(true);
          });
        }
      }
    });
  });

  it("shows the pencil only while writing and flight props only while celebrating", () => {
    withRig(rig => {
      for (const mood of moods) {
        rig.update(1, mood, 0);
        expect(rig.root.getObjectByName("pencil")!.visible).toBe(mood === "writing");
        expect(rig.root.getObjectByName("take-copter")!.visible).toBe(mood === "celebrate");
        expect(rig.root.getObjectByName("stars")!.visible).toBe(mood === "celebrate");
        expect(rig.root.getObjectByName("happy-mouth")!.visible).toBe(mood === "celebrate");
      }
    });
  });

  it("blinks naturally and keeps eyes closed for sleepy and celebration states", () => {
    withRig(rig => {
      rig.update(0, "idle", 0);
      expect(rig.root.getObjectByName("open-eyes")!.visible).toBe(true);
      rig.update(4.6, "idle", 0);
      expect(rig.root.getObjectByName("closed-eyes")!.visible).toBe(true);
      for (const mood of ["sleepy", "celebrate"] as const) {
        rig.update(0, mood, 0);
        expect(rig.root.getObjectByName("open-eyes")!.visible).toBe(false);
        expect(rig.root.getObjectByName("closed-eyes")!.visible).toBe(true);
      }
    });
  });

  it("resets pose transforms when returning from celebration or sleep to idle", () => {
    withRig(rig => {
      rig.update(2, "celebrate", 0.4);
      rig.update(2, "sleepy", 0.4);
      rig.update(0, "idle", 0);
      const character = rig.root.getObjectByName("character")!;
      const head = rig.root.getObjectByName("head")!;
      expect(character.position.y).toBe(0);
      expect(character.rotation.z).toBe(0);
      expect(character.scale.y).toBe(1);
      expect(head.rotation.x).toBe(0);
      expect(head.rotation.z).toBe(0);
      expect(rig.root.getObjectByName("closed-eyes")!.scale.y).toBe(1);
    });
  });

  it("uses time-driven deterministic poses so paused playback stays still", () => {
    withRig(rig => {
      rig.update(2, "waiting", 0.25);
      rig.root.updateMatrixWorld(true);
      const before: number[][] = [];
      rig.root.traverse(object => before.push([...object.matrixWorld.elements]));
      rig.update(2, "waiting", 0.25);
      rig.root.updateMatrixWorld(true);
      let index = 0;
      rig.root.traverse(object => expect(object.matrixWorld.elements).toEqual(before[index++]));
    });
  });
});
