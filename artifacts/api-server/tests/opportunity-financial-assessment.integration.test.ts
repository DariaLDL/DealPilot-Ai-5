import { createTestAccount } from './test-client.ts';
import test from 'node:test';
import assert from 'node:assert/strict';

test('financial scenarios persist per opportunity, update in place, and stay workspace isolated', async () => {
  const account = await createTestAccount();
  const otherAccount = await createTestAccount();
  const request = async (path: string, method = 'GET', body?: unknown) => {
    const response = await account.request(`dealpilot/${path}`, method, body);
    return response;
  };

  const initial = await request('opportunities/dp-005/financial-assessment');
  assert.equal(initial.status, 200);
  assert.deepEqual((await initial.json()).scenarios, []);

  const payload = {
    scenarios: [
      { scenarioType: 'base', plannedPrice: 1_000_000, executionCost: 500_000, logistics: 20_000, otherCosts: 5_000, bidSecurity: 50_000, contractSecurity: 100_000, bankGuaranteeCost: 4_000 },
      { scenarioType: 'optimistic', plannedPrice: 1_050_000, executionCost: 490_000, logistics: 15_000, otherCosts: 4_000, bidSecurity: null, contractSecurity: null, bankGuaranteeCost: null },
      { scenarioType: 'pessimistic', plannedPrice: 900_000, executionCost: 600_000, logistics: 40_000, otherCosts: 10_000, bidSecurity: 45_000, contractSecurity: 90_000, bankGuaranteeCost: 7_000 },
    ],
  };
  const saved = await request('opportunities/dp-005/financial-assessment', 'PUT', payload);
  assert.equal(saved.status, 200);
  const savedBody = await saved.json();
  assert.equal(savedBody.scenarios.length, 3);
  assert.equal(savedBody.scenarios.find((item: { scenarioType: string }) => item.scenarioType === 'optimistic')?.executionCost, 490_000);
  assert.equal(savedBody.scenarios.find((item: { scenarioType: string }) => item.scenarioType === 'optimistic')?.bidSecurity, null);
  assert.ok(savedBody.scenarios.every((item: { updatedAt: string }) => item.updatedAt));

  const updatedPayload = {
    scenarios: payload.scenarios.map((scenario) => scenario.scenarioType === 'base'
      ? { ...scenario, plannedPrice: 980_000 }
      : scenario),
  };
  const updated = await request('opportunities/dp-005/financial-assessment', 'PUT', updatedPayload);
  assert.equal(updated.status, 200);
  const reloaded = await request('opportunities/dp-005/financial-assessment');
  const reloadedBody = await reloaded.json();
  assert.equal(reloadedBody.scenarios.length, 3);
  assert.equal(reloadedBody.scenarios.find((item: { scenarioType: string }) => item.scenarioType === 'base')?.plannedPrice, 980_000);

  const otherOpportunity = await request('opportunities/dp-004/financial-assessment');
  assert.deepEqual((await otherOpportunity.json()).scenarios, []);

  const duplicateType = await request('opportunities/dp-005/financial-assessment', 'PUT', {
    scenarios: [
      payload.scenarios[0],
      { ...payload.scenarios[1], scenarioType: 'base' },
      payload.scenarios[2],
    ],
  });
  assert.equal(duplicateType.status, 400);

  const otherWorkspace = await otherAccount.request('dealpilot/opportunities/dp-005/financial-assessment');
  assert.equal(otherWorkspace.status, 200);
  assert.deepEqual((await otherWorkspace.json()).scenarios, []);
});
