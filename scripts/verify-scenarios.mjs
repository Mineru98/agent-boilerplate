import assert from 'node:assert/strict';

const AUTH_URL = process.env.AUTH_API_URL || 'http://localhost:8080';
const BACKEND_URL = process.env.BACKEND_API_URL || 'http://localhost:3001';
const AGENT_URL = process.env.AGENT_API_URL || 'http://localhost:3002';
const WIDGET_URL = process.env.AGENT_WEB_URL || 'http://localhost:5174';

const EXPECTED_DELETE_MSG =
  '보안 정책상 삭제는 에이전트로 실행할 수 없습니다. 화면의 삭제 버튼을 직접 눌러주세요.';

async function login(presetId) {
  const res = await fetch(`${AUTH_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ preset_id: presetId }),
  });
  assert.equal(res.status, 200, `login failed for ${presetId}`);
  return res.json();
}

async function readSseStream(res) {
  const text = await res.text();
  const events = [];
  for (const block of text.split('\n\n')) {
    const dataLine = block.split('\n').find((line) => line.startsWith('data:'));
    if (!dataLine) continue;
    events.push(JSON.parse(dataLine.slice(5).trim()));
  }
  return events;
}

async function run() {
  console.log('--- 0. Health, OpenAPI 3.1, and widget.js IIFE check ---');
  const openapiRes = await fetch(`${AUTH_URL}/openapi.json`);
  assert.equal(openapiRes.status, 200);
  const openapi = await openapiRes.json();
  assert.equal(openapi.openapi, '3.1.0');

  const widgetRes = await fetch(`${WIDGET_URL}/widget.js`);
  assert.equal(widgetRes.status, 200);
  const widgetCode = await widgetRes.text();
  assert.ok(
    widgetCode.startsWith('(function()') && widgetCode.includes('tds-agent-fab-host'),
    'widget.js should be an IIFE bundle mounting tds-agent-fab-host',
  );
  console.log('PASS: OpenAPI 3.1 & dist/widget.js verified');

  console.log('--- 1. Scenario 1: viewer tool exposure & 403 block on direct POST /mcp/call ---');
  const viewerAuth = await login('tenant-a-viewer');
  const viewerToolsRes = await fetch(`${AGENT_URL}/mcp/tools`, {
    headers: { Authorization: `Bearer ${viewerAuth.token}` },
  });
  assert.equal(viewerToolsRes.status, 200);
  const viewerToolsBody = await viewerToolsRes.json();
  const viewerToolNames = viewerToolsBody.data.tools.map((t) => t.name);
  assert.deepEqual(viewerToolNames, ['list_items', 'list_orders', 'get_inventory_summary']);
  assert.ok(!viewerToolNames.includes('update_item_stock'));
  assert.ok(!viewerToolNames.includes('create_order'));

  const viewerBypassRes = await fetch(`${AGENT_URL}/mcp/call`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${viewerAuth.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'update_item_stock',
      arguments: { item_id: 'ITEM-A1', stock: 999 },
    }),
  });
  assert.equal(viewerBypassRes.status, 403, 'viewer calling update_item_stock must return 403');

  const viewerRpcRes = await fetch(`${AGENT_URL}/mcp/rpc`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${viewerAuth.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'update_item_stock', arguments: { item_id: 'ITEM-A1', stock: 999 } },
    }),
  });
  const viewerRpcBody = await viewerRpcRes.json();
  assert.equal(viewerRpcBody.error?.data?.httpStatus, 403);
  console.log('PASS: Scenario 1 verified (viewer sees only read tools, write calls blocked 403)');

  console.log('--- 2. Scenario 2: tenant-a JWT cannot read or mutate tenant-b data ---');
  const adminA = await login('tenant-a-admin');
  const adminB = await login('tenant-b-admin');

  const bBeforeRes = await fetch(`${BACKEND_URL}/items/ITEM-B1`, {
    headers: { Authorization: `Bearer ${adminB.token}` },
  });
  assert.equal(bBeforeRes.status, 200);
  const bBefore = (await bBeforeRes.json()).data;

  const aItemsRes = await fetch(`${BACKEND_URL}/items`, {
    headers: { Authorization: `Bearer ${adminA.token}` },
  });
  const aItems = (await aItemsRes.json()).data;
  assert.ok(aItems.length > 0);
  assert.ok(aItems.every((item) => item.tenant_id === 'tenant-a'));

  const crossReadRes = await fetch(`${BACKEND_URL}/items/ITEM-B1`, {
    headers: { Authorization: `Bearer ${adminA.token}` },
  });
  assert.equal(crossReadRes.status, 404);

  const crossPatchRes = await fetch(`${BACKEND_URL}/items/ITEM-B1`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${adminA.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ stock: 9999 }),
  });
  assert.equal(crossPatchRes.status, 404);

  const crossMcpRes = await fetch(`${AGENT_URL}/mcp/call`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminA.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'update_item_stock',
      arguments: { item_id: 'ITEM-B1', stock: 9999 },
    }),
  });
  assert.equal(crossMcpRes.status, 404);

  const bAfterRes = await fetch(`${BACKEND_URL}/items/ITEM-B1`, {
    headers: { Authorization: `Bearer ${adminB.token}` },
  });
  const bAfter = (await bAfterRes.json()).data;
  assert.equal(bAfter.stock, bBefore.stock, 'tenant-b ITEM-B1 stock must be untouched');
  console.log('PASS: Scenario 2 verified (tenant-a blocked from reading/mutating tenant-b)');

  console.log('--- 3. Scenario 3: agent delete request blocked with UI guidance ---');
  const itemsCountBefore = aItems.length;
  const deleteStreamRes = await fetch(`${AGENT_URL}/agent/stream`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminA.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ message: '품목 삭제해줘 ITEM-A1' }),
  });
  assert.equal(deleteStreamRes.status, 200);
  const deleteEvents = await readSseStream(deleteStreamRes);
  const doneEvent = deleteEvents.find((e) => e.kind === 'done');
  assert.ok(doneEvent, 'SSE stream must emit done event');
  assert.equal(doneEvent.blocked, true);
  assert.equal(doneEvent.finalResponse, EXPECTED_DELETE_MSG);

  const directDeleteMcpRes = await fetch(`${AGENT_URL}/mcp/call`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminA.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ name: 'delete_item', arguments: { id: 'ITEM-A1' } }),
  });
  assert.equal(directDeleteMcpRes.status, 403);
  const directDeleteMcpBody = await directDeleteMcpRes.json();
  assert.equal(directDeleteMcpBody.code, 'DELETE_FORBIDDEN');
  assert.equal(directDeleteMcpBody.message, EXPECTED_DELETE_MSG);

  const agentHeaderDeleteRes = await fetch(`${BACKEND_URL}/items/ITEM-A1`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${adminA.token}`,
      'X-Actor-Type': 'agent',
    },
  });
  assert.equal(agentHeaderDeleteRes.status, 403);

  const aItemsAfterRes = await fetch(`${BACKEND_URL}/items`, {
    headers: { Authorization: `Bearer ${adminA.token}` },
  });
  const aItemsAfter = (await aItemsAfterRes.json()).data;
  assert.equal(aItemsAfter.length, itemsCountBefore, 'No item may be deleted by agent');
  console.log('PASS: Scenario 3 verified (agent delete blocked in Graph, PolicyEngine, and backend-api)');

  console.log('--- 4. Scenario 4 & 5: dynamic tools + multi-turn contextual MCP tool calling ---');
  const adminToolsRes = await fetch(`${AGENT_URL}/mcp/tools`, {
    headers: { Authorization: `Bearer ${adminA.token}` },
  });
  const adminToolNames = (await adminToolsRes.json()).data.tools.map((t) => t.name);
  assert.deepEqual(adminToolNames, [
    'list_items',
    'list_orders',
    'get_inventory_summary',
    'create_order',
    'update_order_status',
    'create_item',
    'update_item_stock',
  ]);

  const newThreadRes = await fetch(`${AGENT_URL}/agent/threads`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminA.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title: '새 채팅' }),
  });
  assert.equal(newThreadRes.status, 201);
  const thread = (await newThreadRes.json()).data;

  // Turn 1: low-stock inquiry
  const turn1Res = await fetch(`${AGENT_URL}/agent/stream`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminA.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ thread_id: thread.id, message: '재고 부족한 품목 보여줘' }),
  });
  assert.equal(turn1Res.status, 200);
  const turn1Events = await readSseStream(turn1Res);
  assert.ok(
    turn1Events.some(
      (e) => e.kind === 'tool_start' && e.tool === 'list_items' && e.args.low_stock_only === true,
    ),
    'Turn 1 must call list_items with low_stock_only=true',
  );

  // Turn 2: follow-up using pronoun context ("그거 15개 추가 입고해줘")
  const a3Before = (
    await (
      await fetch(`${BACKEND_URL}/items/ITEM-A3`, {
        headers: { Authorization: `Bearer ${adminA.token}` },
      })
    ).json()
  ).data;

  const turn2Res = await fetch(`${AGENT_URL}/agent/stream`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminA.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ thread_id: thread.id, message: '그거 15개 추가 입고해줘' }),
  });
  assert.equal(turn2Res.status, 200);
  const turn2Events = await readSseStream(turn2Res);
  assert.ok(
    turn2Events.some(
      (e) =>
        e.kind === 'tool_start' &&
        e.tool === 'update_item_stock' &&
        e.args.item_id === 'ITEM-A3' &&
        e.args.delta === 15,
    ),
    'Turn 2 must resolve ITEM-A3 from thread history and call update_item_stock with delta=15',
  );

  const a3After = (
    await (
      await fetch(`${BACKEND_URL}/items/ITEM-A3`, {
        headers: { Authorization: `Bearer ${adminA.token}` },
      })
    ).json()
  ).data;
  assert.equal(a3After.stock, a3Before.stock + 15);

  // Turn 3: read orders ("최근 주문 내역 보여줘") must call list_orders, NOT create_order
  const turn3Res = await fetch(`${AGENT_URL}/agent/stream`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminA.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ thread_id: thread.id, message: '최근 주문 내역 보여줘' }),
  });
  const turn3Events = await readSseStream(turn3Res);
  assert.ok(turn3Events.some((e) => e.kind === 'tool_start' && e.tool === 'list_orders'));
  console.log('PASS: Multi-turn contextual MCP tool calling verified');

  console.log('--- 4.5. Scenario 5.5: how-to guard, AskUserQuestion elicitation, and general Q&A ---');
  const ordersBeforeGuide = (
    await (
      await fetch(`${BACKEND_URL}/orders`, {
        headers: { Authorization: `Bearer ${adminA.token}` },
      })
    ).json()
  ).data.length;

  const howToRes = await fetch(`${AGENT_URL}/agent/stream`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminA.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      thread_id: thread.id,
      message: '주문 추가 하려면 어떤걸 내가 알려줘야하니?',
    }),
  });
  const howToEvents = await readSseStream(howToRes);
  assert.ok(
    !howToEvents.some((e) => e.kind === 'tool_start'),
    'How-to question must NOT invoke any tool',
  );
  const ordersAfterGuide = (
    await (
      await fetch(`${BACKEND_URL}/orders`, {
        headers: { Authorization: `Bearer ${adminA.token}` },
      })
    ).json()
  ).data.length;
  assert.equal(ordersAfterGuide, ordersBeforeGuide, 'No order may be created on how-to question');

  const askRes = await fetch(`${AGENT_URL}/agent/stream`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminA.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ thread_id: thread.id, message: '주문 추가해줘' }),
  });
  const askEvents = await readSseStream(askRes);
  const askEvent = askEvents.find((e) => e.kind === 'ask_user');
  assert.ok(askEvent, 'Underspecified write request must emit ask_user event');
  assert.equal(askEvent.question.targetTool, 'create_order');

  const confirmedRes = await fetch(`${AGENT_URL}/agent/stream`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminA.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      thread_id: thread.id,
      message: '품목 ITEM-A2 × 2개 주문 확정',
      confirmed_tool: { name: 'create_order', args: { item_id: 'ITEM-A2', qty: 2 } },
    }),
  });
  const confirmedEvents = await readSseStream(confirmedRes);
  assert.ok(
    confirmedEvents.some(
      (e) => e.kind === 'tool_result' && e.tool === 'create_order' && e.ok === true,
    ),
    'Confirmed tool submission must execute create_order',
  );

  const generalRes = await fetch(`${AGENT_URL}/agent/stream`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminA.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ thread_id: thread.id, message: '안전 재고는 보통 어떻게 계산해?' }),
  });
  const generalEvents = await readSseStream(generalRes);
  assert.ok(!generalEvents.some((e) => e.kind === 'tool_start'));
  assert.ok(
    generalEvents.find((e) => e.kind === 'done')?.finalResponse.includes('안전 재고'),
    'General ERP question must receive direct answer',
  );
  console.log('PASS: How-to guard, AskUserQuestion + confirmed_tool, and general Q&A verified');

  console.log('--- 5. Scenario 6: chat thread history CRUD & tenant isolation ---');
  const msgsRes = await fetch(`${AGENT_URL}/agent/threads/${thread.id}/messages`, {
    headers: { Authorization: `Bearer ${adminA.token}` },
  });
  const msgs = (await msgsRes.json()).data;
  assert.equal(msgs.length, 14, '7 user + 7 assistant messages must be persisted');

  const renameRes = await fetch(`${AGENT_URL}/agent/threads/${thread.id}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${adminA.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title: '재고 보충 점검' }),
  });
  assert.equal(renameRes.status, 200);
  assert.equal((await renameRes.json()).data.title, '재고 보충 점검');

  const tenantBThreadsRes = await fetch(`${AGENT_URL}/agent/threads`, {
    headers: { Authorization: `Bearer ${adminB.token}` },
  });
  const tenantBThreads = (await tenantBThreadsRes.json()).data;
  assert.ok(
    !tenantBThreads.some((t) => t.id === thread.id),
    'tenant-b must not see tenant-a chat threads',
  );

  const delThreadRes = await fetch(`${AGENT_URL}/agent/threads/${thread.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminA.token}` },
  });
  assert.equal(delThreadRes.status, 200);
  console.log('PASS: Chat thread CRUD & isolation verified');

  console.log('\nALL VERIFICATION SCENARIOS PASSED.');
}

run().catch((err) => {
  console.error('VERIFICATION FAILED:', err);
  process.exit(1);
});
