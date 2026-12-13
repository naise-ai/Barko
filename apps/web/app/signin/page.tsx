import Link from "next/link";
import PasswordInput from "../../components/PasswordInput";

type SignInPageProps = {
  searchParams: Promise<{ next?: string; error?: string; logoutError?: string }>;
};

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const { next = "/", error, logoutError } = await searchParams;
  const nextPath = encodeURIComponent(next);
  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="signin-title">
        <div className="auth-art">
          <div className="auth-orbit auth-orbit-one" />
          <div className="auth-orbit auth-orbit-two" />
          <span className="auth-art-mark" aria-hidden="true">B</span>
          <p className="eyebrow">A LITTLE CARE, EVERY DAY</p>
          <h1>Better routines<br /><em>start together.</em></h1>
          <p>Thoughtful everyday care for the dogs who make every day better.</p>
          <div className="auth-art-foot"><span>01</span> Calm care. Happy tails.</div>
        </div>
        <div className="auth-panel">
          <div className="auth-heading">
            <p className="eyebrow">WELCOME BACK</p>
            <h2 id="signin-title">Sign in to Barko</h2>
            <p>Enter your email and password to continue.</p>
          </div>
          {(error || logoutError) && <p className="auth-error" role="alert">{error || "You have been signed out, but the activity could not be recorded."}</p>}
          <form className="auth-form" action="/auth/login" method="post">
            <input type="hidden" name="next" value={next} />
            <label>Email address
              <input autoComplete="email" name="email" type="email" required maxLength={254} />
            </label>
            <PasswordInput autoComplete="current-password" label="Password" name="password" required maxLength={128} />
            <div className="auth-form-meta"><Link href={`/forgot-password?next=${nextPath}`}>Forgot password?</Link></div>
            <button className="button primary auth-submit" type="submit">Sign in <span aria-hidden="true">→</span></button>
          </form>
          <p className="auth-signup">New to Barko? <Link href={`/signup?next=${nextPath}`}>Create an account</Link></p>
          <div className="auth-secure"><span aria-hidden="true">✓</span> Your account is protected with secure sign-in.</div>
          <div className="auth-bottom-links">
            <Link href="/privacy">Privacy</Link>
            <Link href={`/signin?next=${encodeURIComponent("/admin")}`}>Store admin</Link>
          </div>
        </div>
      </section>
    </main>
  );
}
