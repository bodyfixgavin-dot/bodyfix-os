import { describe, expect, it } from "vitest";
import { buildReplacementAAreas } from "./richmenu-a-update";

const originals = () => [
  { bounds: { x: 833, y: 0, width: 834, height: 165 }, action: { type: "richmenuswitch", label: "預約", richMenuAliasId: "bodyfix-b", data: "richmenu=bodyfix-b" } },
  { bounds: { x: 1667, y: 0, width: 833, height: 165 }, action: { type: "richmenuswitch", label: "更多", richMenuAliasId: "bodyfix-c", data: "richmenu=bodyfix-c" } },
  { bounds: { x: 0, y: 450, width: 1000, height: 800 }, action: { type: "postback", data: "action=service&service=body-reset" } },
  { bounds: { x: 1250, y: 450, width: 1000, height: 800 }, action: { type: "postback", data: "action=service&service=relaxation" } }
];

describe("A-only Rich Menu replacement", () => {
  it("preserves the original B/C switch actions and uses the approved visual order", () => {
    const original = originals();
    const changed = buildReplacementAAreas(original);
    expect(changed).toHaveLength(8);
    expect(changed[0].action).toEqual(original[0].action);
    expect(changed[1].action).toEqual(original[1].action);
    expect(changed[2].action.data).toBe("action=service&service=body-reset");
    expect(changed[3].action.data).toBe("action=service&service=pelvic-core");
    expect(changed[4].action.data).toBe("action=service&service=personal-training");
    expect(changed[5].action.text).toContain("放鬆按摩");
    expect(changed[6].action.text).toContain("紫微斗數");
    expect(changed[7].action.text).toContain("不確定");
    expect(original[3].action.data).toBe("action=service&service=relaxation");
  });
  it("never extends any hotspot outside 2500x1686 or overlaps another hotspot", () => {
    const areas = buildReplacementAAreas(originals());
    for (let i=0;i<areas.length;i++) {
      const a=areas[i].bounds;
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.y).toBeGreaterThanOrEqual(0);
      expect(a.x+a.width).toBeLessThanOrEqual(2500);
      expect(a.y+a.height).toBeLessThanOrEqual(1686);
      for (let j=i+1;j<areas.length;j++) {
        const b=areas[j].bounds;
        expect(a.x < b.x+b.width && b.x < a.x+a.width &&
          a.y < b.y+b.height && b.y < a.y+a.height).toBe(false);
      }
    }
  });
  it("refuses to replace A if either tab alias is missing or duplicated", () => {
    expect(() => buildReplacementAAreas(originals().filter(a=>a.action.richMenuAliasId!=="bodyfix-c"))).toThrow();
    expect(() => buildReplacementAAreas([...originals(), originals()[0]])).toThrow();
  });
});
