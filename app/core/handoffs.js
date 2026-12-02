import { bytesEqual, parseNarc, readFile } from './rom.js';

// Follow the writer's precedence. A whole-file write resets every earlier member
// write for that path. Overrides and stock restores can supersede creator assets.
export function effectiveAssetIds(changes, source, parsed) {
  const paths = new Map();
  for (const change of changes) {
    const id = (change.item || change.model || change.scene || change.set)?.id;
    for (const write of change.writes) {
      if (!paths.has(write.path)) paths.set(write.path, new Map());
      const members = paths.get(write.path);
      if (write.member == null) members.clear();
      members.set(write.member ?? null, { id, data: write.data });
    }
  }
  const ids = new Set();
  for (const [path, members] of paths) {
    const original = readFile(source, parsed, path);
    const archive = [...members.keys()].some(member => member != null) ? parseNarc(original) : null;
    for (const [member, write] of members) {
      if (!write.id) continue;
      const before = member == null ? original : archive?.members[member];
      if (!before || !bytesEqual(write.data, before)) ids.add(write.id);
    }
  }
  return [...ids].sort();
}
