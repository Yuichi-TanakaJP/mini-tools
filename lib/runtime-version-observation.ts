// Record only bounded version and deployment metadata; provider log origin is part of the evidence.
export function recordRuntimeVersion() {
  const deploymentId = process.env.VERCEL_DEPLOYMENT_ID;
  const commitSha = process.env.VERCEL_GIT_COMMIT_SHA;
  const environment = process.env.VERCEL_ENV;
  console.info(JSON.stringify({
    event: "software_factory.runtime_version",
    schema_version: 1,
    service: "mini-tools",
    provider: "vercel",
    phase: "runtime",
    runtime: "nodejs",
    version: process.version,
    observed_at: new Date().toISOString(),
    deployment_id: deploymentId && /^dpl_[A-Za-z0-9]{1,96}$/.test(deploymentId) ? deploymentId : null,
    commit_sha: commitSha && /^[a-f0-9]{40}$/.test(commitSha) ? commitSha : null,
    environment: environment === "production" || environment === "preview" || environment === "development"
      ? environment
      : null,
  }));
}
