// Each browser test uses the real API protections. Wait for the existing
// request window when a previous test has nearly exhausted the shared quota.
export async function waitForApiQuota(page) {
  const response = await page.request.get('/api/health');
  const limit = response.headers().ratelimit || '';
  const remaining = Number(/r=(\d+)/.exec(limit)?.[1] || 0);
  if (remaining < 80) {
    const reset = Number(/t=(\d+)/.exec(limit)?.[1] || 60);
    await page.waitForTimeout((reset + 1) * 1000);
  }
}
