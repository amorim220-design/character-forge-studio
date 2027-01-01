import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
export function sentinel() {
  const root = new T.Group(),
    joints = [];
  function joint(parent, x, y, z) {
    const obj = new T.Group();
    parent.add(obj);
    obj.position.set(x, y, z);
    return obj;
  }
  const white = 0xe0e2d7,
    black = 0x26313e,
    cyan = 0x49ffdc,
    gold = 0xff7940;
  function part(p, x, y, z, w, h, d, c, r = 0.06) {
    const m = new T.Mesh(
      new RoundedBoxGeometry(w, h, d, 3, r),
      new T.MeshStandardMaterial({
        color: c,
        roughness: 0.45,
        metalness: 0.28,
        emissive: c === cyan ? 0x24c6a8 : 0,
      }),
    );
    p.add(m);
    m.position.set(x, y, z);
    return m;
  }
  const body = joint(root, 0, 1.14, 0);
  part(body, 0, 0.22, 0, 0.68, 0.83, 0.45, black);
  part(body, 0, 0.44, 0.025, 0.95, 0.51, 0.56, white, 0.14);
  part(body, 0, 0.45, 0.31, 0.41, 0.18, 0.045, black);
  part(body, 0, 0.45, 0.34, 0.25, 0.045, 0.02, cyan);
  part(body, 0, 0.05, 0.23, 0.54, 0.08, 0.06, gold);
  part(body, 0, 0.4, -0.32, 0.56, 0.67, 0.25, black);
  const head = joint(body, 0, 0.73, 0);
  part(head, 0, 0.31, 0, 0.8, 0.65, 0.66, white, 0.19);
  part(head, 0, 0.29, 0.21, 0.75, 0.41, 0.35, black, 0.14);
  for (const s of [-1, 1]) {
    part(head, s * 0.145, 0.29, 0.39, 0.068, 0.148, 0.03, cyan);
    part(head, s * 0.4, 0.29, 0, 0.11, 0.28, 0.27, gold);
    const arm = joint(body, s * 0.59, 0.55, 0),
      leg = joint(body, s * 0.22, -0.1, 0);
    joints.push({ arm, leg, s });
    part(arm, 0, -0.27, 0, 0.23, 0.71, 0.26, black);
    part(arm, 0, -0.05, 0, 0.36, 0.39, 0.49, gold, 0.11);
    part(arm, 0, -0.53, 0.06, 0.34, 0.42, 0.42, white, 0.09).rotation.x = -0.21;
    part(arm, 0, -0.79, 0.12, 0.27, 0.25, 0.33, black);
    part(leg, 0, -0.42, 0, 0.28, 0.86, 0.31, black);
    part(leg, 0, -0.24, 0, 0.35, 0.35, 0.4, white);
    part(leg, 0, -0.65, 0.02, 0.37, 0.4, 0.43, white);
    part(leg, 0, -0.49, 0.21, 0.25, 0.15, 0.09, gold);
    part(leg, 0, -0.91, 0.06, 0.41, 0.25, 0.6, black);
    part(leg, 0, -0.87, 0.19, 0.4, 0.14, 0.36, white);
  }
  return {
    root,
    pose(t, walk) {
      const a = t * 2 * Math.PI;
      body.position.y =
        1.14 + (walk ? 0.095 * Math.sin(a) ** 2 : 0.023 * Math.sin(a));
      head.rotation.y = walk ? 0 : 0.16 * Math.sin(a);
      for (const { s, leg, arm } of joints) {
        arm.rotation.x = s * Math.sin(a) * (walk ? 0.6 : 0.065);
        arm.rotation.z = s * (0.1 + 0.03 * Math.cos(a));
        leg.rotation.x = walk ? -s * 0.53 * Math.sin(a) : 0;
      }
    },
  };
}
