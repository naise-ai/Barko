"use client";

import { useState } from "react";

type PasswordInputProps = {
  autoComplete: string;
  label: string;
  maxLength: number;
  minLength?: number;
  name: string;
  required?: boolean;
};

export default function PasswordInput({
  autoComplete,
  label,
  maxLength,
  minLength,
  name,
  required = false
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="auth-password-field">
      <label htmlFor={name}>{label}</label>
      <span className="auth-password-input">
        <input
          autoComplete={autoComplete}
          id={name}
          maxLength={maxLength}
          minLength={minLength}
          name={name}
          required={required}
          type={visible ? "text" : "password"}
        />
        <button
          aria-controls={name}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="auth-password-toggle"
          onClick={() => setVisible((current) => !current)}
          type="button"
        >
          <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
            <path
              d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.7"
            />
            {visible ? (
              <path d="m4 4 16 16" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" />
            ) : (
              <circle cx="12" cy="12" r="2.6" stroke="currentColor" strokeWidth="1.7" />
            )}
          </svg>
        </button>
      </span>
    </div>
  );
}
