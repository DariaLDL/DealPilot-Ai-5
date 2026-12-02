import { createTestAccount } from './test-client.ts';
import test from 'node:test';
import assert from 'node:assert/strict';

test('per-opportunity economics persist across reads and stay isolated by workspace', async () => {
  const account = await createTestAccount();
  const otherAccount = await createTestAccount();
  const request = async (path: string, method = 'GET', body?: unknown) => {
    const response = await account.request(`dealpilot/${path}`, method, body);
    return response;
  };

  const demoId = 'dp-003';
  const importedId = 'csv-123e4567-e89b-42d3-a456-426614174000';
  const demoInput = {
    initialPrice: 1_000_000,
    plannedDiscountPercent: 12.5,
    productCost: 550_000,
    logistics: 25_000,
    installation: 15_000,
    bankGuarantee: 8_000,
    otherCosts: 2_000,
  };
  const importedInput = {
    initialPrice: 500_000,
    plannedDiscountPercent: 5,
    productCost: 250_000,
    logistics: null,
    installation: null,
    bankGuarantee: null,
    otherCosts: null,
  };

  for (const [id, input] of [[demoId, demoInput], [importedId, importedInput]] as const) {
    const savedResponse = await request(`opportunities/${id}/economics`, 'PUT', input);
    assert.equal(savedResponse.status, 200);
    const saved = await savedResponse.json();
    assert.deepEqual(Object.fromEntries(Object.keys(input).map((key) => [key, saved[key]])), input);
    assert.equal(saved.opportunityId, id);
    assert.ok(saved.updatedAt);
  }

  const reloadedResponse = await request('opportunities/economics');
  assert.equal(reloadedResponse.status, 200);
  const rows = (await reloadedResponse.json()).economics;
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.find((row: any) => row.opportunityId === demoId), {
    opportunityId: demoId, ...demoInput, updatedAt: rows.find((row: any) => row.opportunityId === demoId).updatedAt,
  });
  assert.deepEqual(rows.find((row: any) => row.opportunityId === importedId), {
    opportunityId: importedId, ...importedInput, updatedAt: rows.find((row: any) => row.opportunityId === importedId).updatedAt,
  });

  const invalid = await request(`opportunities/${demoId}/economics`, 'PUT', { ...demoInput, plannedDiscountPercent: 150 });
  assert.equal(invalid.status, 400);
  const afterInvalid = await (await request('opportunities/economics')).json();
  assert.deepEqual(afterInvalid.economics, rows);

  const scenarioRequest = { discountPercent: 5, minimumSalesMarginPercent: 10 };
  const firstScenarioResponse = await request(`opportunities/${demoId}/economics-scenarios`, 'POST', scenarioRequest);
  assert.equal(firstScenarioResponse.status, 201);
  const firstScenario = await firstScenarioResponse.json();
  assert.equal(firstScenario.discountPercent, 5);
  assert.equal(firstScenario.minimumSalesMarginPercent, 10);
  assert.equal(firstScenario.productCost, demoInput.productCost);
  assert.equal(firstScenario.initialPrice, demoInput.initialPrice);

  const secondScenarioResponse = await request(`opportunities/${demoId}/economics-scenarios`, 'POST', {
    discountPercent: 17,
    minimumSalesMarginPercent: null,
  });
  assert.equal(secondScenarioResponse.status, 201);
  const secondScenario = await secondScenarioResponse.json();
  assert.equal(secondScenario.discountPercent, 17);
  assert.equal(secondScenario.minimumSalesMarginPercent, null);

  const scenarioListResponse = await request(`opportunities/${demoId}/economics-scenarios`);
  assert.equal(scenarioListResponse.status, 200);
  const scenarios = (await scenarioListResponse.json()).scenarios;
  assert.equal(scenarios.length, 2);
  assert.deepEqual(new Set(scenarios.map((item: any) => item.discountPercent)), new Set([5, 17]));
  assert.ok(scenarios.every((item: any) => item.productCost === demoInput.productCost));

  const revisedBase = await request(`opportunities/${demoId}/economics`, 'PUT', { ...demoInput, productCost: 600_000 });
  assert.equal(revisedBase.status, 200);
  const scenariosAfterBaseEdit = (await (await request(`opportunities/${demoId}/economics-scenarios`)).json()).scenarios;
  assert.ok(scenariosAfterBaseEdit.every((item: any) => item.productCost === demoInput.productCost));

  const invalidScenario = await request(`opportunities/${demoId}/economics-scenarios`, 'POST', {
    discountPercent: 51,
    minimumSalesMarginPercent: 101,
  });
  assert.equal(invalidScenario.status, 400);
  const incompleteBase = await request('opportunities/dp-004/economics-scenarios', 'POST', scenarioRequest);
  assert.equal(incompleteBase.status, 409);
  const zeroPriceBase = await request('opportunities/dp-005/economics', 'PUT', {
    initialPrice: 0,
    plannedDiscountPercent: 0,
    productCost: 0,
    logistics: 0,
    installation: 0,
    bankGuarantee: 0,
    otherCosts: 0,
  });
  assert.equal(zeroPriceBase.status, 200);
  const zeroPriceScenario = await request('opportunities/dp-005/economics-scenarios', 'POST', scenarioRequest);
  assert.equal(zeroPriceScenario.status, 409);

  const otherWorkspace = await otherAccount.request('dealpilot/opportunities/economics');
  assert.equal(otherWorkspace.status, 200);
  assert.deepEqual((await otherWorkspace.json()).economics, []);
  const otherWorkspaceScenarios = await otherAccount.request(`dealpilot/opportunities/${demoId}/economics-scenarios`);
  assert.equal(otherWorkspaceScenarios.status, 200);
  assert.deepEqual((await otherWorkspaceScenarios.json()).scenarios, []);
});
