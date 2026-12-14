import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { changePassword as changePasswordRequest } from "../api/auth.js";
import { parseApiErrors } from "../api/apiErrors.js";
import ErrorMessages from "../components/ErrorMessages.jsx";
import PasswordField from "../components/PasswordField.jsx";
import ProfileActivity from "../components/ProfileActivity.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { mediaUrlPath } from "../utils/mediaUrl.js";

function profileDisplayName(user) {
  const fullName = `${user.first_name ?? ""} ${user.last_name ?? ""}`.trim();
  return fullName || user.username;
}

function profileInitials(user) {
  const nameParts = `${user.first_name ?? ""} ${user.last_name ?? ""}`
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (nameParts.length === 0) {
    return user.username.slice(0, 2).toLocaleUpperCase();
  }

  return nameParts
    .slice(0, 2)
    .map((part) => part.slice(0, 1).toLocaleUpperCase())
    .join("");
}

function profileValues(user) {
  return {
    username: user.username ?? "",
    email: user.email ?? "",
    first_name: user.first_name ?? "",
    last_name: user.last_name ?? "",
    about: user.about ?? "",
  };
}

function profileErrors(error) {
  if (error.response?.status === 401) {
    return {
      fieldErrors: {},
      generalErrors: ["Сессия истекла. Войдите снова."],
    };
  }
  if (error.response?.status === 403) {
    return {
      fieldErrors: {},
      generalErrors: ["Нет прав для изменения профиля."],
    };
  }
  return parseApiErrors(error);
}

export default function ProfilePage() {
  const { user, updateProfile, refreshProfile } = useAuth();
  const [values, setValues] = useState(() => profileValues(user));
  const [originalValues, setOriginalValues] = useState(
    () => profileValues(user),
  );
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalErrors, setGeneralErrors] = useState([]);
  const [isSaving, setIsSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [avatarErrors, setAvatarErrors] = useState([]);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [passwordValues, setPasswordValues] = useState({
    current_password: "",
    new_password: "",
    new_password2: "",
  });
  const [passwordFieldErrors, setPasswordFieldErrors] = useState({});
  const [passwordGeneralErrors, setPasswordGeneralErrors] = useState([]);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordSuccessMessage, setPasswordSuccessMessage] = useState("");
  const hasProfileChanges = Object.keys(values).some(
    (key) => values[key] !== originalValues[key],
  );
  const avatarPath = mediaUrlPath(user.avatar);
  const registrationDate = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(user.date_joined));

  useEffect(() => {
    let isCurrent = true;

    refreshProfile()
      .then((profile) => {
        if (isCurrent) {
          const currentValues = profileValues(profile);
          setValues(currentValues);
          setOriginalValues(currentValues);
        }
      })
      .catch((error) => {
        if (isCurrent) {
          setGeneralErrors(profileErrors(error).generalErrors);
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [refreshProfile]);

  useEffect(() => {
    if (!passwordSuccessMessage) {
      return undefined;
    }

    const timeoutId = window.setTimeout(
      () => setPasswordSuccessMessage(""),
      5000,
    );
    return () => window.clearTimeout(timeoutId);
  }, [passwordSuccessMessage]);

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((currentValues) => ({ ...currentValues, [name]: value }));
    setFieldErrors((currentErrors) => ({ ...currentErrors, [name]: [] }));
    setGeneralErrors([]);
    setSuccessMessage("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFieldErrors({});
    setGeneralErrors([]);
    setSuccessMessage("");
    setIsSaving(true);

    try {
      const updatedProfile = await updateProfile(values);
      const updatedValues = profileValues(updatedProfile);
      setValues(updatedValues);
      setOriginalValues(updatedValues);
      setSuccessMessage("Профиль обновлён.");
    } catch (error) {
      const errors = profileErrors(error);
      setFieldErrors(errors.fieldErrors);
      setGeneralErrors(errors.generalErrors);
    } finally {
      setIsSaving(false);
    }
  }

  async function saveAvatar(file) {
    setAvatarErrors([]);
    setGeneralErrors([]);
    setSuccessMessage("");
    setIsUploadingAvatar(true);

    try {
      if (file) {
        const formData = new FormData();
        formData.append("avatar", file);
        await updateProfile(formData);
      } else {
        await updateProfile({ avatar: null });
      }
      setSuccessMessage(
        file ? "Фото профиля обновлено." : "Фото профиля удалено.",
      );
    } catch (error) {
      const errors = profileErrors(error);
      setAvatarErrors([
        ...errors.generalErrors,
        ...(errors.fieldErrors.avatar ?? []),
      ]);
    } finally {
      setIsUploadingAvatar(false);
    }
  }

  function handleAvatarUpload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) {
      saveAvatar(file);
    }
  }

  function handlePasswordChange(event) {
    const { name, value } = event.target;
    setPasswordValues((currentValues) => ({
      ...currentValues,
      [name]: value,
    }));
    setPasswordFieldErrors((currentErrors) => ({
      ...currentErrors,
      [name]: [],
    }));
    setPasswordGeneralErrors([]);
    setPasswordSuccessMessage("");
  }

  async function handlePasswordSubmit(event) {
    event.preventDefault();
    setPasswordFieldErrors({});
    setPasswordGeneralErrors([]);
    setPasswordSuccessMessage("");
    setIsChangingPassword(true);

    try {
      await changePasswordRequest(passwordValues);
      setPasswordValues({
        current_password: "",
        new_password: "",
        new_password2: "",
      });
      setPasswordSuccessMessage("Пароль успешно изменён.");
    } catch (error) {
      const errors = profileErrors(error);
      setPasswordFieldErrors(errors.fieldErrors);
      setPasswordGeneralErrors(errors.generalErrors);
    } finally {
      setIsChangingPassword(false);
    }
  }

  return (
    <main className="page profile-page">
      {passwordSuccessMessage && (
        <div
          aria-atomic="true"
          aria-live="polite"
          className="profile-toast"
          role="status"
        >
          <span>{passwordSuccessMessage}</span>
          <button
            aria-label="Закрыть уведомление"
            className="profile-toast-close"
            onClick={() => setPasswordSuccessMessage("")}
            type="button"
          >
            ×
          </button>
        </div>
      )}
      <header className="page-header profile-page-header">
        <p className="eyebrow">Личный кабинет</p>
        <h1>Мой профиль</h1>
        <p>Управляйте личными данными и быстро переходите к рецептам.</p>
      </header>

      <div className="profile-layout">
        <section className="profile-summary" aria-label="Обзор профиля">
          <div className="profile-identity">
            {avatarPath ? (
              <img
                alt="Аватар пользователя"
                className="profile-avatar profile-avatar-image"
                src={avatarPath}
              />
            ) : (
              <span className="profile-avatar" aria-hidden="true">
                {profileInitials(user)}
              </span>
            )}
            <div className="profile-identity-copy">
              <p className="profile-role">
                {user.role === "editor" ? "Редактор рецептов" : "Пользователь"}
              </p>
              <h2>{profileDisplayName(user)}</h2>
              <p className="profile-username">@{user.username}</p>
            </div>
          </div>

          <div className="profile-avatar-actions">
            <label
              className={`profile-avatar-upload${isUploadingAvatar ? " is-disabled" : ""}`}
              htmlFor="profile-avatar-file"
            >
              {isUploadingAvatar ? "Загружаем…" : "Загрузить фото"}
              <input
                accept="image/jpeg,image/png,image/webp"
                className="visually-hidden"
                disabled={isUploadingAvatar}
                id="profile-avatar-file"
                onChange={handleAvatarUpload}
                type="file"
              />
            </label>
            {avatarPath && (
              <button
                className="profile-avatar-remove"
                disabled={isUploadingAvatar}
                onClick={() => saveAvatar(null)}
                type="button"
              >
                Убрать фото
              </button>
            )}
          </div>
          <ErrorMessages
            id="profile-avatar-errors"
            messages={avatarErrors}
          />

          <div className="profile-registration">
            На сайте с <time dateTime={user.date_joined}>{registrationDate}</time>
          </div>
          <div className="profile-stats" aria-label="Счётчики профиля">
            <div>
              <strong>{user.favorites_count}</strong>
              <span>Избранное</span>
            </div>
            <div>
              <strong>{user.ratings_count}</strong>
              <span>Оценки</span>
            </div>
            <div>
              <strong>{user.comments_count}</strong>
              <span>Комментарии</span>
            </div>
          </div>

          <div className="profile-summary-divider" />

          <nav className="profile-shortcuts" aria-label="Быстрые ссылки">
            <h3>Быстрый доступ</h3>
            <Link to="/recipes">
              <span>Каталог рецептов</span>
              <span aria-hidden="true">→</span>
            </Link>
            <Link to="/favorites">
              <span>Избранное</span>
              <span aria-hidden="true">→</span>
            </Link>
            {(user.is_staff || user.is_superuser) && (
              <Link to="/recipes/new">
                <span>Добавить рецепт</span>
                <span aria-hidden="true">→</span>
              </Link>
            )}
          </nav>
        </section>

        <section className="form-card profile-card">
          <div className="profile-form-heading">
            <p className="eyebrow">Настройки аккаунта</p>
            <h2 id="profile-data-title">Личные данные</h2>
            <p>
              Имя пользователя и email указаны в аккаунте, имя и фамилия — в профиле.
            </p>
          </div>
          {successMessage && (
            <p className="form-notice" role="status">{successMessage}</p>
          )}
          <ErrorMessages
            id="profile-general-errors"
            messages={generalErrors}
          />
          <form
            aria-labelledby="profile-data-title"
            className="auth-form profile-form"
            onSubmit={handleSubmit}
          >
            <div className="profile-form-grid">
              <div className="profile-field profile-field-wide">
                <label htmlFor="profile-username">Имя пользователя</label>
                <input
                  aria-describedby={fieldErrors.username?.length
                    ? "profile-username-errors"
                    : undefined}
                  aria-invalid={Boolean(fieldErrors.username?.length)}
                  autoComplete="username"
                  id="profile-username"
                  maxLength={150}
                  name="username"
                  onChange={handleChange}
                  required
                  value={values.username}
                />
                <ErrorMessages
                  id="profile-username-errors"
                  messages={fieldErrors.username}
                />
              </div>

              <div className="profile-field profile-field-wide">
                <label htmlFor="profile-email">Email</label>
                <input
                  aria-describedby={fieldErrors.email?.length
                    ? "profile-email-errors"
                    : undefined}
                  aria-invalid={Boolean(fieldErrors.email?.length)}
                  autoComplete="email"
                  id="profile-email"
                  maxLength={254}
                  name="email"
                  onChange={handleChange}
                  required
                  type="email"
                  value={values.email}
                />
                <ErrorMessages
                  id="profile-email-errors"
                  messages={fieldErrors.email}
                />
              </div>

              <div className="profile-field">
                <label htmlFor="profile-first-name">Имя</label>
                <input
                  aria-describedby={fieldErrors.first_name?.length
                    ? "profile-first-name-errors"
                    : undefined}
                  aria-invalid={Boolean(fieldErrors.first_name?.length)}
                  autoComplete="given-name"
                  id="profile-first-name"
                  maxLength={150}
                  name="first_name"
                  onChange={handleChange}
                  value={values.first_name}
                />
                <ErrorMessages
                  id="profile-first-name-errors"
                  messages={fieldErrors.first_name}
                />
              </div>

              <div className="profile-field">
                <label htmlFor="profile-last-name">Фамилия</label>
                <input
                  aria-describedby={fieldErrors.last_name?.length
                    ? "profile-last-name-errors"
                    : undefined}
                  aria-invalid={Boolean(fieldErrors.last_name?.length)}
                  autoComplete="family-name"
                  id="profile-last-name"
                  maxLength={150}
                  name="last_name"
                  onChange={handleChange}
                  value={values.last_name}
                />
                <ErrorMessages
                  id="profile-last-name-errors"
                  messages={fieldErrors.last_name}
                />
              </div>

              <div className="profile-field profile-field-wide">
                <label htmlFor="profile-about">О себе</label>
                <textarea
                  aria-describedby={fieldErrors.about?.length
                    ? "profile-about-errors"
                    : undefined}
                  aria-invalid={Boolean(fieldErrors.about?.length)}
                  id="profile-about"
                  maxLength={300}
                  name="about"
                  onChange={handleChange}
                  rows={4}
                  value={values.about}
                />
                <ErrorMessages
                  id="profile-about-errors"
                  messages={fieldErrors.about}
                />
              </div>
            </div>

            <button
              className="primary-button"
              disabled={isSaving || !hasProfileChanges}
              type="submit"
            >
              {isSaving ? "Сохраняем…" : "Сохранить изменения"}
            </button>
          </form>

          <div className="profile-password-divider" />

          <section
            aria-labelledby="profile-password-title"
            className="profile-password-section"
          >
            <div className="profile-password-heading">
              <h2 id="profile-password-title">Сменить пароль</h2>
              <p>Подтвердите текущий пароль и задайте новый.</p>
            </div>
            <ErrorMessages
              id="password-general-errors"
              messages={passwordGeneralErrors}
            />
            <form
              aria-labelledby="profile-password-title"
              className="auth-form profile-password-form"
              onSubmit={handlePasswordSubmit}
            >
              <div className="profile-password-grid">
                <PasswordField
                  autoComplete="current-password"
                  className="profile-field profile-password-field-wide"
                  describedBy={
                    passwordFieldErrors.current_password?.length
                      ? "profile-current-password-errors"
                      : undefined
                  }
                  id="profile-current-password"
                  invalid={Boolean(
                    passwordFieldErrors.current_password?.length,
                  )}
                  label="Текущий пароль"
                  name="current_password"
                  onChange={handlePasswordChange}
                  required
                  value={passwordValues.current_password}
                >
                  <ErrorMessages
                    id="profile-current-password-errors"
                    messages={passwordFieldErrors.current_password}
                  />
                </PasswordField>

                <PasswordField
                  autoComplete="new-password"
                  className="profile-field"
                  describedBy={
                    passwordFieldErrors.new_password?.length
                      ? "profile-new-password-errors"
                      : undefined
                  }
                  id="profile-new-password"
                  invalid={Boolean(passwordFieldErrors.new_password?.length)}
                  label="Новый пароль"
                  name="new_password"
                  onChange={handlePasswordChange}
                  required
                  value={passwordValues.new_password}
                >
                  <ErrorMessages
                    id="profile-new-password-errors"
                    messages={passwordFieldErrors.new_password}
                  />
                </PasswordField>

                <PasswordField
                  autoComplete="new-password"
                  className="profile-field"
                  describedBy={
                    passwordFieldErrors.new_password2?.length
                      ? "profile-new-password2-errors"
                      : undefined
                  }
                  id="profile-new-password2"
                  invalid={Boolean(passwordFieldErrors.new_password2?.length)}
                  label="Повторите новый пароль"
                  name="new_password2"
                  onChange={handlePasswordChange}
                  required
                  value={passwordValues.new_password2}
                >
                  <ErrorMessages
                    id="profile-new-password2-errors"
                    messages={passwordFieldErrors.new_password2}
                  />
                </PasswordField>
              </div>

              <button
                className="primary-button"
                disabled={isChangingPassword}
                type="submit"
              >
                {isChangingPassword ? "Меняем пароль…" : "Сменить пароль"}
              </button>
            </form>
          </section>
        </section>
      </div>
      <ProfileActivity />
    </main>
  );
}
