import { cookies } from "next/headers";
import { verifyAuthToken } from "../../lib/auth-token";

export default async function AccountPage() {
  const token = (await cookies()).get("barko-auth")?.value;
  const user = verifyAuthToken(token);
  return (
    <main className="support-page">
      <p className="eyebrow">YOUR ACCOUNT</p>
      <h1>Welcome, {user?.name || "customer"}.</h1>
      <p>Signed in as <strong>{user?.email}</strong></p>
      <p>Your account activity and demo checkouts are recorded for store operations. This demo does not collect payment or delivery details.</p>
      <form action="/auth/logout" method="post"><button className="button primary" type="submit">Sign out</button></form>
    </main>
  );
}
