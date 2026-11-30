import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { app } from "../src/server.js";

async function withServer(run) {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

test("health and product catalog are available", async () => {
  await withServer(async (baseUrl) => {
    const health = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(health.status, 200);
    assert.deepEqual((await health.json()).data, { ok: true, database: "memory" });

    const response = await fetch(`${baseUrl}/api/v1/products?type=DENTAL_CHEW`);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.data.length, 1);
    assert.equal(body.data[0].id, "demo-chew");
  });
});

test("cart persists per session and creates an explicitly non-payable demo order", async () => {
  await withServer(async (baseUrl) => {
    const sessionId = `test_${randomUUID()}`;
    const headers = { "Content-Type": "application/json", "X-Session-Id": sessionId };
    const addResponse = await fetch(`${baseUrl}/api/v1/cart`, {
      method: "POST",
      headers,
      body: JSON.stringify({ productId: "demo-chew", quantity: 2 })
    });
    const addBody = await addResponse.json();
    assert.equal(addResponse.status, 200);
    assert.equal(addBody.data.subtotalPaise, 99800);

    const getResponse = await fetch(`${baseUrl}/api/v1/cart`, { headers: { "X-Session-Id": sessionId } });
    assert.equal((await getResponse.json()).data.lines[0].quantity, 2);

    const otherSession = await fetch(`${baseUrl}/api/v1/cart`, { headers: { "X-Session-Id": `test_${randomUUID()}` } });
    assert.deepEqual((await otherSession.json()).data.lines, []);

    const orderResponse = await fetch(`${baseUrl}/api/v1/checkout/orders`, {
      method: "POST",
      headers: { "X-Session-Id": sessionId }
    });
    const order = (await orderResponse.json()).data;
    assert.equal(orderResponse.status, 201);
    assert.equal(order.status, "DEMO_CREATED");
    assert.match(order.nextAction, /not payable/);
  });
});

test("rejects invalid quantities and empty checkout", async () => {
  await withServer(async (baseUrl) => {
    const headers = { "Content-Type": "application/json", "X-Session-Id": `test_${randomUUID()}` };
    const invalidCart = await fetch(`${baseUrl}/api/v1/cart`, {
      method: "POST",
      headers,
      body: JSON.stringify({ productId: "demo-chew", quantity: 11 })
    });
    assert.equal(invalidCart.status, 422);
    assert.equal((await invalidCart.json()).error.code, "INVALID_QUANTITY");

    const missingProduct = await fetch(`${baseUrl}/api/v1/cart`, {
      method: "POST",
      headers,
      body: JSON.stringify({ quantity: 1 })
    });
    assert.equal(missingProduct.status, 422);
    assert.equal((await missingProduct.json()).error.code, "INVALID_VARIANT");

    const emptyOrder = await fetch(`${baseUrl}/api/v1/checkout/orders`, {
      method: "POST",
      headers: { "X-Session-Id": headers["X-Session-Id"] }
    });
    assert.equal(emptyOrder.status, 422);
    assert.equal((await emptyOrder.json()).error.code, "EMPTY_CART");
  });
});
