export function isPasswordResetEmailConfigured() {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.PASSWORD_RESET_FROM_EMAIL?.trim());
}

export async function sendPasswordResetEmail({ to, otp }) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      from: process.env.PASSWORD_RESET_FROM_EMAIL,
      to: [to],
      subject: "Your Barko password reset code",
      text: `Your Barko password reset code is ${otp}. It expires in one minute. If you did not request this, you can ignore this email.`,
      html: `<p>Your Barko password reset code is:</p><p style="font-size:24px;font-weight:700;letter-spacing:6px">${otp}</p><p>It expires in one minute. If you did not request this, you can ignore this email.</p>`
    }),
    cache: "no-store"
  });

  if (!response.ok) {
    throw new Error(`Resend rejected the password reset email (${response.status}).`);
  }
}
