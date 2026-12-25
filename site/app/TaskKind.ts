const labels = {
  checkin: "Check-in",
  followup: "Follow-up",
  return: "Volta cancelável",
};
export type TaskKind = keyof typeof labels | `custom:${string}`;

export function isCustom(kind: TaskKind): kind is `custom:${string}` {
  return kind.startsWith("custom:");
}

export function shortName(kind: TaskKind) {
  return isCustom(kind) ? kind.slice("custom:".length) : labels[kind];
}
