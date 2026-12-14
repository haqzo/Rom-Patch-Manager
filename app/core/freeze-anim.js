/*
 * BCA0 「冻结」工具：把一条骨骼动画里每个对象都改成官方转换器写的那种 identity 对象。
 *
 * 为什么需要：Nitro 的 NSBCA 按 **节点下标** 绑定，不信名字。槽位原有动画（如 batt_bg01
 * 动 node 1–5）装到任何模型上都会照样驱动同一批下标，所以「只换模型」并不等于静止——
 * 原动画会把新模型里下标相同的节点整块转起来。
 *
 * 做法：沿用槽位原动画文件（尺寸、字典、名字、帧数全不动），把每个对象 info 字的高字节
 * （节点下标）留着，低 16 位换成 0x3B7B——这正是原厂文件里已存在的“不参与动画”对象
 * 的写法（#35/#45/#63/#79 的 node 0 都是 0x3B7B）。对象偏移量是绝对偏移，彼此独立，
 * 改一个不会串位，所以整条动画就彻底不动了。
 */
const IDENTITY_FLAGS = 0x3b7b;
const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const w16 = (b, o, v) => { b[o] = v & 255; b[o + 1] = (v >>> 8) & 255; };
const w32 = (b, o, v) => { b[o] = v & 255; b[o + 1] = (v >>> 8) & 255; b[o + 2] = (v >>> 16) & 255; b[o + 3] = (v >>> 24) & 255; };

/** True when the buffer is a BCA0 the game will read as a bone animation. */
export const isBca0 = (b) => !!b && b.length >= 24 && b[0] === 0x42 && b[1] === 0x43 && b[2] === 0x41 && b[3] === 0x30;

/**
 * Returns a frozen copy of a BCA0, or null when the file is not one this module understands.
 * Every animation in the dictionary is blanked, so it does not matter which one the slot plays.
 */
export function freezeBca0(src) {
  if (!isBca0(src)) return null;
  const b = new Uint8Array(src);
  const jnt = u32(b, 0x10);
  if (jnt + 8 > b.length || b[jnt] !== 0x4a || b[jnt + 1] !== 0x4e || b[jnt + 2] !== 0x54 || b[jnt + 3] !== 0x30) return null;
  const blockEnd = Math.min(b.length, jnt + u32(b, jnt + 4));
  const dict = jnt + 8;
  const count = b[dict + 1];
  if (!count) return null;
  const dataHdr = dict + 12 + count * 4;
  const entrySize = u16(b, dataHdr);
  if (entrySize < 4) return null;
  const first = dataHdr + 4;
  let patched = 0;
  for (let a = 0; a < count; a++) {
    const js = jnt + u32(b, first + a * entrySize);
    if (js + 20 > blockEnd || b[js] !== 0x4a || b[js + 1] !== 0 || b[js + 2] !== 0x41 || b[js + 3] !== 0x43) continue;
    const nobj = u16(b, js + 6);
    for (let i = 0; i < nobj; i++) {
      const off = u16(b, js + 20 + 2 * i);
      const o = js + off;
      if (o + 4 > blockEnd) continue;
      w32(b, o, (u32(b, o) & 0xff000000) | IDENTITY_FLAGS);
      patched++;
    }
  }
  return patched ? b : null;
}
