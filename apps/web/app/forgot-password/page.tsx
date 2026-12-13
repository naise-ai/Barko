import Link from "next/link";
import PasswordResetForm from "../../components/PasswordResetForm";

type ForgotPasswordPageProps = {
  searchParams: Promise<{ next?: string }>;
};

export default async function ForgotPasswordPage({ searchParams }: ForgotPasswordPageProps) {
  const { next = "/" } = await searchParams;
  return (
    <main className="auth-page">
      <section className="auth-card auth-card-recovery" aria-labelledby="recovery-title">
        <div className="auth-art">
          <div className="auth-orbit auth-orbit-one" />
          <div className="auth-orbit auth-orbit-two" />
          <span className="auth-art-mark" aria-hidden="true">B</span>
          <p className="eyebrow">ACCOUNT SUPPORT</p>
          <h1>We’ll help you<br /><em>get back in.</em></h1>
          <p>Your account matters. We’ll never ask you to share your password with anyone.</p>
        </div>
        <div className="auth-panel">
          <div className="auth-heading">
            <p className="eyebrow">PASSWORD HELP</p>
            <h2 id="recovery-title">Reset your password</h2>
            <p>Enter your account email and we’ll send a one-time reset code.</p>
          </div>
          <PasswordResetForm next={next} />
          <p className="auth-signup"><Link href={`/signin?next=${encodeURIComponent(next)}`}>← Back to sign in</Link></p>
          <div className="auth-bottom-links"><Link href="/privacy">Privacy</Link><Link href={`/signin?next=${encodeURIComponent("/admin")}`}>Store admin</Link></div>
        </div>
      </section>
    </main>
  );
}
