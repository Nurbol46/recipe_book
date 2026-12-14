import { useState } from "react";

export default function PasswordField({
  autoComplete,
  children,
  className = "",
  describedBy,
  id,
  invalid = false,
  label,
  name,
  onChange,
  required = false,
  value,
}) {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <div className={`password-field ${className}`.trim()}>
      <label htmlFor={id}>{label}</label>
      <div className="password-input-wrap">
        <input
          aria-describedby={describedBy}
          aria-invalid={invalid}
          autoComplete={autoComplete}
          id={id}
          name={name}
          onChange={onChange}
          required={required}
          type={isVisible ? "text" : "password"}
          value={value}
        />
        <button
          aria-label={isVisible ? "Скрыть пароль" : "Показать пароль"}
          aria-pressed={isVisible}
          className="password-toggle"
          onClick={() => setIsVisible((visible) => !visible)}
          type="button"
        >
          <svg
            aria-hidden="true"
            className="password-toggle-icon"
            fill="none"
            focusable="false"
            viewBox="0 0 24 24"
          >
            <path
              d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.8"
            />
            <circle
              cx="12"
              cy="12"
              r="2.7"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            {!isVisible && (
              <path
                d="m4 4 16 16"
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="1.8"
              />
            )}
          </svg>
        </button>
      </div>
      {children}
    </div>
  );
}
