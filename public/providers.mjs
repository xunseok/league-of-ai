export const providers = Object.freeze([
  Object.freeze({ id: 'codex', name: 'Codex', glyph: '›_' }),
  Object.freeze({ id: 'claude-code', name: 'Claude Code', glyph: '✳' }),
  Object.freeze({ id: 'gemini-cli', name: 'Gemini CLI', glyph: '✦' }),
  Object.freeze({ id: 'opencode', name: 'OpenCode', glyph: '⊡' }),
]);
export const isProvider = (id) => providers.some((tool) => tool.id === id);
export const isBoard = (id) => id === 'all' || isProvider(id);
export const defaultPreferences = Object.freeze({ pinned: Object.freeze(['codex', 'claude-code']), home: 'all' });

export function validPreferences(value) {
  return Array.isArray(value?.pinned) && value.pinned.length === 2 && value.pinned.every(isProvider) &&
    value.pinned[0] !== value.pinned[1] && isBoard(value.home);
}
