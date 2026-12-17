import { cookies } from "next/headers";
import { getApiOrigin } from "../../lib/api-origin";
import AdminContentManager, { type AdminContentEntry } from "../../components/AdminContentManager";
import AdminProductManager, { type AdminProduct } from "../../components/AdminProductManager";
import SubmissionInbox, { type AdminSubmission } from "../../components/SubmissionInbox";

type Order = {
  orderId: string;
  status: string;
  totalPaise: number;
  createdAt: string;
  lines: Array<{ name: string; quantity: number }>;
  customer: { name: string; email: string };
};

type Overview = {
  catalogCount: number;
  publishedCount: number;
  pendingReviewCount: number;
  orderCount: number;
  cartCount: number;
  customerCount: number;
  activityCount: number;
  demoOrderValuePaise: number;
  storageMode: string;
};

type Customer = {
  userId: string;
  name: string;
  email: string;
  createdAt: string;
};

type Activity = {
  activityId: string;
  type: string;
  details: string;
  createdAt: string;
  user: { name: string; email: string };
};

function formatINR(paise: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(paise / 100);
}

function formatDate(value: string) {
  if (!value) return "Just now";
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

async function getAdminData<T>(origin: string, endpoint: string, authToken: string): Promise<T> {
  const response = await fetch(`${origin}${endpoint}`, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${authToken}` }
  });
  const body = await response.json();
  if (!response.ok || body.data === undefined) {
    throw new Error(body.error?.message || `Admin request failed (${response.status}).`);
  }
  return body.data as T;
}

export default async function AdminPage() {
  const authToken = (await cookies()).get("barko-auth")?.value || "";
  let apiOrigin = "";
  let overview: Overview | null = null;
  let products: AdminProduct[] = [];
  let orders: Order[] = [];
  let customers: Customer[] = [];
  let activities: Activity[] = [];
  let contentEntries: AdminContentEntry[] = [];
  let submissions: AdminSubmission[] = [];
  let loadError = "";

  try {
    apiOrigin = getApiOrigin();
  } catch (error) {
    loadError = error instanceof Error ? error.message : "The API service is not configured.";
  }

  if (!apiOrigin) {
    if (!loadError) loadError = "The API service is not configured for this deployment.";
  } else {
    try {
      [overview, products, orders, customers, activities, contentEntries, submissions] = await Promise.all([
        getAdminData<Overview>(apiOrigin, "/api/v1/admin/overview", authToken),
        getAdminData<AdminProduct[]>(apiOrigin, "/api/v1/admin/products", authToken),
        getAdminData<Order[]>(apiOrigin, "/api/v1/admin/orders", authToken),
        getAdminData<Customer[]>(apiOrigin, "/api/v1/admin/customers", authToken),
        getAdminData<Activity[]>(apiOrigin, "/api/v1/admin/activity", authToken),
        getAdminData<AdminContentEntry[]>(apiOrigin, "/api/v1/admin/content", authToken),
        getAdminData<AdminSubmission[]>(apiOrigin, "/api/v1/admin/submissions", authToken)
      ]);
    } catch (error) {
      loadError = error instanceof Error ? error.message : "Admin data could not be loaded.";
    }
  }

  const navItems = [
    { label: "Overview", section: "overview" },
    { label: "Orders", section: "orders" },
    { label: "Products", section: "products" },
    { label: "Customers", section: "customers" },
    { label: "Activity", section: "activity" },
    { label: "Website content", section: "content" },
    { label: "Enquiries", section: "submissions" },
    { label: "Settings", section: "settings" }
  ];

  return (
    <main className="admin-shell">
      <aside className="admin-sidebar">
        <div className="admin-brand"><span className="admin-brand-mark">B</span><strong>Barko</strong></div>
        <nav className="admin-nav" aria-label="Admin navigation">
          {navItems.map(({ label, section }) => (
            <a className={section === "overview" ? "active" : ""} href={`#${section}`} key={section}>
              <span className={`admin-nav-icon ${section}`} aria-hidden="true" />
              {label}
              {section === "orders" && overview && overview.orderCount > 0 && <span className="admin-count">{overview.orderCount}</span>}
            </a>
          ))}
        </nav>
        <div className="admin-sidebar-bottom">
          <div className="admin-user"><span>AG</span><div><strong>Store admin</strong><small>Authenticated</small></div></div>
          <form action="/auth/logout" method="post"><button className="admin-signout" type="submit">Sign out</button></form>
        </div>
      </aside>

      <section className="admin-content">
        <header className="admin-topbar">
          <div><p>Operations</p><h1>Overview</h1></div>
          <div className="admin-top-actions">
            <span className="admin-icon-button" aria-label="No notifications">!</span>
            <a className="admin-primary" href="#products">View products</a>
          </div>
        </header>
        <p className="admin-data-note">
          Data source: {overview?.storageMode || "Unavailable"}. Customer account details and recent sign-ins, page views, cart changes and demo checkouts are recorded here.
        </p>
        {loadError && <p className="admin-load-error" role="alert">Could not load live admin data: {loadError}</p>}

        <section id="overview" className="admin-section">
            <div className="admin-stats">
              <article><p>Catalog records</p><strong>{overview?.catalogCount ?? "Unavailable"}</strong><span>{overview ? `${overview.publishedCount} published` : "API data"}</span></article>
              <article><p>Demo orders</p><strong>{overview?.orderCount ?? "Unavailable"}</strong><span>Created through demo checkout</span></article>
              <article><p>Cart sessions</p><strong>{overview?.cartCount ?? "Unavailable"}</strong><span>With items in cart</span></article>
              <article><p>Demo order value</p><strong>{overview ? formatINR(overview.demoOrderValuePaise) : "Unavailable"}</strong><span>Not revenue · no payments</span></article>
            </div>
            {overview && overview.pendingReviewCount > 0 && <p className="admin-notice">{overview.pendingReviewCount} product(s) are not approved. Catalog records are synthetic demo concepts and are not for sale.</p>}

            <div className="admin-grid">
              <section className="admin-panel">
                <div className="admin-panel-heading"><div><p>Catalog</p><h2>Product performance</h2></div><a href="#products">View all</a></div>
                <div className="admin-table">
                  <div className="admin-table-row admin-table-head"><span>Product</span><span>Status</span><span>Pack</span><span>Price</span></div>
                  {products.length === 0 ? <div className="admin-empty">{loadError ? "No catalog records available." : "No products in the catalog."}</div> : products.map((product) => (
                    <div className="admin-table-row" key={product.id}>
                      <span className="admin-product"><i className={product.productType === "DENTAL_CHEW" ? "chew" : "additive"} /><b>{product.name}</b></span>
                      <span><em className={product.approved ? "approved" : "review"}>{product.approved ? "Approved" : "Review"}</em></span>
                      <span>{product.packSize}</span><strong>{formatINR(product.pricePaise)}</strong>
                    </div>
                  ))}
                </div>
              </section>

              <section className="admin-panel admin-activity">
                <div className="admin-panel-heading"><div><p>Activity</p><h2>Recent operations</h2></div></div>
                {orders.length === 0 ? (
                  <div className="admin-activity-empty"><span>✓</span><strong>No demo orders</strong><p>{loadError ? "Order records are unavailable." : "No checkouts have been recorded."}</p></div>
                ) : orders.slice(0, 5).map((order) => (
                  <div className="admin-activity-row" key={order.orderId}><span className="activity-dot" /><div><strong>{order.orderId}</strong><small>{order.lines.map((line) => line.name).join(", ")}</small></div><b>{formatINR(order.totalPaise)}</b></div>
                ))}
              </section>
            </div>
        </section>

        <section id="products" className="admin-panel admin-wide admin-section">
            <div className="admin-panel-heading"><div><p>Catalog</p><h2>All products</h2></div><span className="admin-muted">{products.length} concepts</span></div>
            <p className="admin-notice">Catalog records are synthetic concepts. Changes update the demo catalog immediately, but do not approve products for real sale or replace product safety review.</p>
            {loadError
              ? <div className="admin-empty">Catalog could not be loaded.</div>
              : <AdminProductManager initialProducts={products} />}
        </section>

        <section id="orders" className="admin-panel admin-wide admin-section">
            <div className="admin-panel-heading"><div><p>Checkout</p><h2>Demo orders</h2></div><span className="admin-muted">{orders.length} total</span></div>
            {orders.length === 0 ? <div className="admin-empty-state"><span>0</span><h3>No demo orders</h3><p>Orders created through checkout will appear here.</p></div> : (
              <div className="admin-table">
                <div className="admin-table-row admin-table-head"><span>Order</span><span>Customer</span><span>Created</span><span>Total</span></div>
                  {orders.map((order) => <div className="admin-table-row" key={order.orderId}><span><b>{order.orderId}</b><small>{order.lines.length} item(s)</small></span><span><b>{order.customer.name}</b><small>{order.customer.email}</small></span><span>{formatDate(order.createdAt)}</span><strong>{formatINR(order.totalPaise)}</strong></div>)}
              </div>
            )}
        </section>

        <section id="customers" className="admin-panel admin-wide admin-section">
          <div className="admin-panel-heading"><div><p>Audience</p><h2>Customers</h2></div><span className="admin-muted">{customers.length} accounts</span></div>
          {customers.length === 0 ? <div className="admin-empty-state"><span>0</span><h3>No customer accounts yet</h3><p>New accounts will appear here after sign-up.</p></div> : (
            <div className="admin-table">
              <div className="admin-table-row admin-table-head"><span>Name</span><span>Email</span><span>Joined</span><span>Account</span></div>
              {customers.map((customer) => <div className="admin-table-row" key={customer.userId}><span><b>{customer.name}</b></span><span>{customer.email}</span><span>{formatDate(customer.createdAt)}</span><span>Customer</span></div>)}
            </div>
          )}
        </section>

        <section id="activity" className="admin-panel admin-wide admin-section">
          <div className="admin-panel-heading"><div><p>Customer actions</p><h2>Recent activity</h2></div><span className="admin-muted">{overview?.activityCount ?? activities.length} recorded</span></div>
          {activities.length === 0 ? <div className="admin-empty-state"><span>0</span><h3>No customer activity yet</h3><p>Sign-ins, page views, cart changes and demo orders are shown here.</p></div> : (
            <div className="admin-table">
              <div className="admin-table-row admin-table-head"><span>Customer</span><span>Action</span><span>Details</span><span>Time</span></div>
              {activities.map((activity) => <div className="admin-table-row" key={activity.activityId}><span><b>{activity.user.name}</b><small>{activity.user.email}</small></span><span>{activity.type.replace(/\./g, " ")}</span><span>{activity.details || "—"}</span><span>{formatDate(activity.createdAt)}</span></div>)}
            </div>
          )}
        </section>

        <section id="content" className="admin-panel admin-wide admin-section">
          <div className="admin-panel-heading"><div><p>Website CMS</p><h2>Manage published pages</h2></div><span className="admin-muted">{contentEntries.length} entries</span></div>
          <p className="admin-notice">Only authenticated admins can edit this content. Published updates appear on the website immediately. Text is displayed as plain text; media must use a site path or HTTPS URL.</p>
          {loadError
            ? <div className="admin-empty">Website content could not be loaded.</div>
            : <AdminContentManager initialEntries={contentEntries} />}
        </section>

        <section id="submissions" className="admin-panel admin-wide admin-section">
          <div className="admin-panel-heading"><div><p>Inbox</p><h2>Contact enquiries & applications</h2></div><span className="admin-muted">{submissions.length} submissions</span></div>
          {loadError ? <div className="admin-empty">Submissions could not be loaded.</div> : <SubmissionInbox initialSubmissions={submissions} />}
        </section>

        <section id="settings" className="admin-panel admin-wide admin-section"><div className="admin-panel-heading"><div><p>Workspace</p><h2>Settings</h2></div></div><div className="admin-empty-state"><span>✓</span><h3>Access controlled</h3><p>Customer sign-in is required for the storefront. Admin pages and admin API routes require configured admin credentials.</p></div></section>
      </section>
    </main>
  );
}
