import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { parseApiErrors } from "../api/apiErrors.js";
import ErrorMessages from "../components/ErrorMessages.jsx";
import PasswordField from "../components/PasswordField.jsx";
import { useAuth } from "../context/AuthContext.jsx";

export default function LoginPage() {
  const { login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [values, setValues] = useState({ username: "", password: "" });
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalErrors, setGeneralErrors] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setFieldErrors({});
    setGeneralErrors([]);
    setIsSubmitting(true);

    try {
      await login(values);
      const destination = location.state?.from?.pathname || "/";
      navigate(destination, { replace: true });
    } catch (error) {
      const parsedErrors = parseApiErrors(error);
      setFieldErrors(parsedErrors.fieldErrors);
      setGeneralErrors(parsedErrors.generalErrors);
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((currentValues) => ({ ...currentValues, [name]: value }));
  }

  return (
    <main className="page form-page">
      <section className="form-card">
        <p className="eyebrow">С возвращением</p>
        <h1>Войти</h1>
        {location.state?.notice && (
          <p className="form-notice" role="status">
            {location.state.notice}
          </p>
        )}
        <ErrorMessages messages={generalErrors} />
        <form className="auth-form" onSubmit={handleSubmit}>
          <label htmlFor="login-username">Имя пользователя</label>
          <input
            autoComplete="username"
            id="login-username"
            name="username"
            onChange={handleChange}
            required
            value={values.username}
            aria-invalid={Boolean(fieldErrors.username?.length)}
            aria-describedby={
              fieldErrors.username?.length ? "login-username-errors" : undefined
            }
          />
          <ErrorMessages
            id="login-username-errors"
            messages={fieldErrors.username}
          />

          <PasswordField
            autoComplete="current-password"
            describedBy={
              fieldErrors.password?.length ? "login-password-errors" : undefined
            }
            id="login-password"
            invalid={Boolean(fieldErrors.password?.length)}
            label="Пароль"
            name="password"
            onChange={handleChange}
            required
            value={values.password}
          >
            <ErrorMessages
              id="login-password-errors"
              messages={fieldErrors.password}
            />
          </PasswordField>

          <button className="primary-button" disabled={isSubmitting} type="submit">
            {isSubmitting ? "Входим…" : "Войти"}
          </button>
        </form>
        <p className="form-footer">
          Нет аккаунта? <Link to="/register">Зарегистрироваться</Link>
        </p>
      </section>
    </main>
  );
}
