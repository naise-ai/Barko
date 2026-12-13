import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import app, { app as namedApp } from "../src/server.js";

process.env.ADMIN_EMAIL = "admin@example.test";
process.env.ADMIN_PASSWORD = "test-admin-password-with-enough-length";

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

async function createCustomerAccount(baseUrl) {
  const email = `customer-${randomUUID()}@example.test`;
  const response = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Test Customer",
      email,
      password: "correct-horse-battery-staple"
    })
  });
  assert.equal(response.status, 201);
  return { email, token: (await response.json()).data.token };
}

async function createCustomer(baseUrl) {
  return (await createCustomerAccount(baseUrl)).token;
}

async function withPasswordResetEmail(sendEmail, run) {
  const previousSender = app.locals.sendPasswordResetEmail;
  const previousApiKey = process.env.RESEND_API_KEY;
  const previousFromEmail = process.env.PASSWORD_RESET_FROM_EMAIL;
  app.locals.sendPasswordResetEmail = sendEmail;
  process.env.RESEND_API_KEY = "test-resend-api-key";
  process.env.PASSWORD_RESET_FROM_EMAIL = "Barko <reset@example.test>";
  try {
    await withServer(run);
  } finally {
    app.locals.sendPasswordResetEmail = previousSender;
    if (previousApiKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previousApiKey;
    if (previousFromEmail === undefined) delete process.env.PASSWORD_RESET_FROM_EMAIL;
    else process.env.PASSWORD_RESET_FROM_EMAIL = previousFromEmail;
  }
}

async function createAdminToken(baseUrl) {
  const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD })
  });
  assert.equal(response.status, 200);
  return (await response.json()).data.token;
}

test("exports the Express app as the Vercel handler", () => {
  assert.equal(app, namedApp);
});

test("health and product catalog are available", async () => {
  await withServer(async (baseUrl) => {
    const health = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(health.status, 200);
    assert.deepEqual((await health.json()).data, { ok: true, database: "memory" });

    const token = await createCustomer(baseUrl);
    const response = await fetch(`${baseUrl}/api/v1/products?type=DENTAL_CHEW`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.data.length, 1);
    assert.equal(body.data[0].id, "demo-chew");
  });
});

test("cart persists per customer and creates an explicitly non-payable demo order", async () => {
  await withServer(async (baseUrl) => {
    const token = await createCustomer(baseUrl);
    const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
    const addResponse = await fetch(`${baseUrl}/api/v1/cart`, {
      method: "POST",
      headers,
      body: JSON.stringify({ productId: "demo-chew", quantity: 2 })
    });
    const addBody = await addResponse.json();
    assert.equal(addResponse.status, 200);
    assert.equal(addBody.data.subtotalPaise, 99800);

    const getResponse = await fetch(`${baseUrl}/api/v1/cart`, { headers });
    assert.equal((await getResponse.json()).data.lines[0].quantity, 2);

    const otherToken = await createCustomer(baseUrl);
    const otherSession = await fetch(`${baseUrl}/api/v1/cart`, { headers: { Authorization: `Bearer ${otherToken}` } });
    assert.deepEqual((await otherSession.json()).data.lines, []);

    const orderResponse = await fetch(`${baseUrl}/api/v1/checkout/orders`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` }
    });
    const order = (await orderResponse.json()).data;
    assert.equal(orderResponse.status, 201);
    assert.equal(order.status, "DEMO_CREATED");
    assert.match(order.nextAction, /not payable/);

    const clearedCart = await fetch(`${baseUrl}/api/v1/cart`, { headers });
    assert.deepEqual((await clearedCart.json()).data.lines, []);
  });
});

test("rejects invalid quantities and empty checkout", async () => {
  await withServer(async (baseUrl) => {
    const token = await createCustomer(baseUrl);
    const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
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
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(emptyOrder.status, 422);
    assert.equal((await emptyOrder.json()).error.code, "EMPTY_CART");
  });
});

test("admin overview and catalog endpoints expose demo data", async () => {
  await withServer(async (baseUrl) => {
    const customerToken = await createCustomer(baseUrl);
    const denied = await fetch(`${baseUrl}/api/v1/admin/overview`, {
      headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert.equal(denied.status, 403);

    const token = await createAdminToken(baseUrl);
    const headers = { Authorization: `Bearer ${token}` };
    const pageViewResponse = await fetch(`${baseUrl}/api/v1/activity`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ route: "/admin" })
    });
    assert.equal(pageViewResponse.status, 201);

    const overviewResponse = await fetch(`${baseUrl}/api/v1/admin/overview`, { headers });
    assert.equal(overviewResponse.status, 200);
    const overview = (await overviewResponse.json()).data;
    assert.equal(overview.catalogCount, 2);
    assert.equal(overview.orderCount, 1);
    assert.equal(overview.demoOrderValuePaise, 109700);
    assert.equal(overview.storageMode, "In-memory demo");

    const productsResponse = await fetch(`${baseUrl}/api/v1/admin/products`, { headers });
    assert.equal(productsResponse.status, 200);
    assert.equal((await productsResponse.json()).data.length, 2);

    const ordersResponse = await fetch(`${baseUrl}/api/v1/admin/orders`, { headers });
    assert.equal(ordersResponse.status, 200);
    assert.equal((await ordersResponse.json()).data.length, overview.orderCount);

    const customersResponse = await fetch(`${baseUrl}/api/v1/admin/customers`, { headers });
    assert.equal(customersResponse.status, 200);
    assert.ok((await customersResponse.json()).data.length > 0);

    const activityResponse = await fetch(`${baseUrl}/api/v1/admin/activity`, { headers });
    assert.equal(activityResponse.status, 200);
    assert.ok((await activityResponse.json()).data.some((activity) => activity.type === "checkout.demo_order_created"));
  });
});

test("requires authentication and records customer actions", async () => {
  await withServer(async (baseUrl) => {
    const denied = await fetch(`${baseUrl}/api/v1/products`);
    assert.equal(denied.status, 401);

    const token = await createCustomer(baseUrl);
    const viewed = await fetch(`${baseUrl}/api/v1/activity`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ route: "/shop" })
    });
    assert.equal(viewed.status, 201);

    const invalidRoute = await fetch(`${baseUrl}/api/v1/activity`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ route: "//external.example" })
    });
    assert.equal(invalidRoute.status, 422);
  });
});

test("password reset requests do not reveal account existence and enforce resend cooldown", async () => {
  const sentEmails = [];
  await withPasswordResetEmail(async (email) => sentEmails.push(email), async (baseUrl) => {
    const customer = await createCustomerAccount(baseUrl);
    async function requestCode(email) {
      return fetch(`${baseUrl}/api/v1/auth/password-reset/request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      });
    }

    const knownResponse = await requestCode(customer.email);
    const unknownResponse = await requestCode(`missing-${randomUUID()}@example.test`);
    const knownBody = await knownResponse.json();
    const unknownBody = await unknownResponse.json();

    assert.equal(knownResponse.status, 202);
    assert.equal(unknownResponse.status, 202);
    assert.deepEqual(knownBody.data, unknownBody.data);
    assert.equal(knownBody.data.resendAfterSeconds, 60);
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].to, customer.email);
    assert.match(sentEmails[0].otp, /^\d{6}$/);

    const cooldownResponse = await requestCode(customer.email);
    assert.equal(cooldownResponse.status, 202);
    assert.equal(sentEmails.length, 1);
  });
});

test("password reset replaces the password and consumes the code once", async () => {
  const sentEmails = [];
  await withPasswordResetEmail(async (email) => sentEmails.push(email), async (baseUrl) => {
    const customer = await createCustomerAccount(baseUrl);
    await fetch(`${baseUrl}/api/v1/auth/password-reset/request`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: customer.email })
    });

    const resetBody = JSON.stringify({
      email: customer.email,
      otp: sentEmails[0].otp,
      password: "new-correct-horse-password"
    });
    const resetResponse = await fetch(`${baseUrl}/api/v1/auth/password-reset/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: resetBody
    });
    assert.equal(resetResponse.status, 200);
    assert.equal((await resetResponse.json()).data.message, "Password updated. You can now sign in.");

    const oldPasswordResponse = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: customer.email, password: "correct-horse-battery-staple" })
    });
    assert.equal(oldPasswordResponse.status, 401);

    const newPasswordResponse = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: customer.email, password: "new-correct-horse-password" })
    });
    assert.equal(newPasswordResponse.status, 200);

    const reuseResponse = await fetch(`${baseUrl}/api/v1/auth/password-reset/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: resetBody
    });
    assert.equal(reuseResponse.status, 400);
    assert.equal((await reuseResponse.json()).error.code, "INVALID_RESET_CODE");
  });
});

test("password reset locks a code after five incorrect attempts", async () => {
  const sentEmails = [];
  await withPasswordResetEmail(async (email) => sentEmails.push(email), async (baseUrl) => {
    const customer = await createCustomerAccount(baseUrl);
    await fetch(`${baseUrl}/api/v1/auth/password-reset/request`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: customer.email })
    });

    async function confirm(otp) {
      return fetch(`${baseUrl}/api/v1/auth/password-reset/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: customer.email,
          otp,
          password: "new-correct-horse-password"
        })
      });
    }

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await confirm("000000" === sentEmails[0].otp ? "000001" : "000000");
      assert.equal(response.status, 400);
    }
    const correctCodeResponse = await confirm(sentEmails[0].otp);
    assert.equal(correctCodeResponse.status, 400);
    assert.equal((await correctCodeResponse.json()).error.code, "INVALID_RESET_CODE");
  });
});
