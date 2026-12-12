export type DemoNeedLike = {
  demoMode?: boolean | null;
  demoVisitorId?: string | null;
};

/**
 * Classify a need from its persisted demo markers, independent of the current
 * browser visitor or signed-in role.
 */
export function isDemoNeed(need: DemoNeedLike): boolean {
  return need.demoMode === true ||
    (typeof need.demoVisitorId === "string" && need.demoVisitorId.trim().length > 0);
}
