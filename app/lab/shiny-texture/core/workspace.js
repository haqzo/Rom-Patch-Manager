export const MAX_WORKSPACE_ROMS = 6;

// Entries own browser File references and selection state. The decoder owns the active ROM.
export function createRomWorkspace() {
  const entries = new Map();
  let active = null;
  let next = 0;
  return {
    entries: () => [...entries.values()],
    current: () => entries.get(active),
    get: id => entries.get(id),
    hasRoom: () => entries.size < MAX_WORKSPACE_ROMS,
    remember(file, family, identity, existing) {
      if (existing) { active = existing.id; return existing; }
      if (entries.size >= MAX_WORKSPACE_ROMS) throw new Error('ROM workspace is full.');
      const entry = { id: String(++next), file, family, identity, queue: null };
      entries.set(entry.id, entry);
      active = entry.id;
      return entry;
    },
    deactivate() { active = null; },
    remove(id) {
      if (active === id) active = null;
      entries.delete(id);
    },
  };
}
