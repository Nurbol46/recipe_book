import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { parseApiErrors } from "../api/apiErrors.js";
import ErrorMessages from "../components/ErrorMessages.jsx";
import PasswordField from "../components/PasswordField.jsx";
import { useAuth } from "../context/AuthContext.jsx";

const INITIAL_VALUES = {
  username: "",
  email: "",
  password: "",
  password2: "",
};

export default function RegisterPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [values, setValues] = useState(INITIAL_VALUES);
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalErrors, setGeneralErrors] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setFieldErrors({});
    setGeneralErrors([]);
    setIsSubmitting(true);

    try {
      await register(values);
    } catch (error) {
      const parsedErrors = parseApiErrors(error);
      setFieldErrors(parsedErrors.fieldErrors);
      setGeneralErrors(parsedErrors.generalErrors);
      setIsSubmitting(false);
      return;
    }

    try {
      await login({
        username: values.username,
        password: values.password,
      });
      navigate("/", { replace: true });
    } catch {
      navigate("/login", {
        replace: true,
        state: {
          notice: (
            "Аккаунт создан, но автоматический вход не выполнен. "
            + "Войдите с указанными данными."
          ),
        },
      });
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
        <p className="eyebrow">Новый аккаунт</p>
        <h1>Регистрация</h1>
        <ErrorMessages messages={generalErrors} />
        <form className="auth-form" onSubmit={handleSubmit}>
          <label htmlFor="register-username">Имя пользователя</label>
          <input
            autoComplete="username"
            id="register-username"
            maxLength={150}
            name="username"
            onChange={handleChange}
            required
            value={values.username}
            aria-invalid={Boolean(fieldErrors.username?.length)}
            aria-describedby={
              fieldErrors.username?.length
                ? "register-username-errors"
                : undefined
            }
          />
          <ErrorMessages
            id="register-username-errors"
            messages={fieldErrors.username}
          />

          <label htmlFor="register-email">Email</label>
          <input
            autoComplete="email"
            id="register-email"
            maxLength={254}
            name="email"
            onChange={handleChange}
            required
            type="email"
            value={values.email}
            aria-invalid={Boolean(fieldErrors.email?.length)}
            aria-describedby={
              fieldErrors.email?.length ? "register-email-errors" : undefined
            }
          />
          <ErrorMessages
            id="register-email-errors"
            messages={fieldErrors.email}
          />

          <PasswordField
            autoComplete="new-password"
            describedBy={
              fieldErrors.password?.length
                ? "register-password-errors"
                : undefined
            }
            id="register-password"
            invalid={Boolean(fieldErrors.password?.length)}
            label="Пароль"
            name="password"
            onChange={handleChange}
            required
            value={values.password}
          >
            <ErrorMessages
              id="register-password-errors"
              messages={fieldErrors.password}
            />
          </PasswordField>

          <PasswordField
            autoComplete="new-password"
            describedBy={
              fieldErrors.password2?.length
                ? "register-password2-errors"
                : undefined
            }
            id="register-password2"
            invalid={Boolean(fieldErrors.password2?.length)}
            label="Повторите пароль"
            name="password2"
            onChange={handleChange}
            required
            value={values.password2}
          >
            <ErrorMessages
              id="register-password2-errors"
              messages={fieldErrors.password2}
            />
          </PasswordField>

          <button className="primary-button" disabled={isSubmitting} type="submit">
            {isSubmitting ? "Создаём аккаунт…" : "Зарегистрироваться"}
          </button>
        </form>
        <p className="form-footer">
          Уже зарегистрированы? <Link to="/login">Войти</Link>
        </p>
      </section>
    </main>
  );
}
