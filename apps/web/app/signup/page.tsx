import Link from "next/link";

type SignUpPageProps = {
  searchParams: Promise<{ next?: string; error?: string }>;
};

export default async function SignUpPage({ searchParams }: SignUpPageProps) {
  const { next = "/", error } = await searchParams;
  const nextPath = encodeURIComponent(next);
  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="signup-title">
        <div className="auth-art">
          <div className="auth-orbit auth-orbit-one" />
          <div className="auth-orbit auth-orbit-two" />
          <span className="auth-art-mark" aria-hidden="true">B</span>
          <p className="eyebrow">WELCOME TO BARKO</p>
          <h1>Make room for<br /><em>more good days.</em></h1>
          <p>Create an account to save your cart and keep track of demo orders.</p>
          <div className="auth-art-foot"><span>01</span> Thoughtful care starts here.</div>
        </div>
        <div className="auth-panel">
          <div className="auth-heading">
            <p className="eyebrow">JOIN THE BARKO COMMUNITY</p>
            <h2 id="signup-title">Create your account</h2>
            <p>Just the basics to get you started.</p>
          </div>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <form className="auth-form" action="/auth/register" method="post">
            <input type="hidden" name="next" value={next} />
            <label>Your name
              <input autoComplete="name" name="name" placeholder="Your name" required minLength={2} maxLength={80} />
            </label>
            <label>Email address
              <input autoComplete="email" name="email" type="email" placeholder="you@gmail.com" required maxLength={254} />
            </label>
            <label>Create a password
              <input autoComplete="new-password" name="password" type="password" placeholder="At least 6 characters" required minLength={6} maxLength={128} />
            </label>
            <p className="auth-helper">Use at least 6 characters. Longer passwords are safer.</p>
            <button className="button primary auth-submit" type="submit">Create account <span aria-hidden="true">→</span></button>
          </form>
          <p className="auth-signup">Already have an account? <Link href={`/signin?next=${nextPath}`}>Sign in</Link></p>
          <div className="auth-secure"><span aria-hidden="true">✓</span> Your password is stored as a secure hash.</div>
          <div className="auth-bottom-links"><Link href="/privacy">Privacy</Link><Link href={`/signin?next=${encodeURIComponent("/admin")}`}>Store admin</Link></div>
        </div>
      </section>
    </main>
  );
}
