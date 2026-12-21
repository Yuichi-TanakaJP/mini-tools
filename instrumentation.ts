export async function register() {
  // Build-time prerendering and Edge execution are not Node runtime observations.
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") {
    return;
  }
  const { recordRuntimeVersion } = await import("./lib/runtime-version-observation");
  recordRuntimeVersion();
}
