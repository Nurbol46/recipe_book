import { useState } from "react";
import { Link, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import StatusMessage from "./StatusMessage.jsx";

export default function Layout() {
  const { user, isLoading, authError, logout } = useAuth();
  const [logoutError, setLogoutError] = useState("");

  async function handleLogout() {
    setLogoutError("");
    try {
      await logout();
    } catch {
      setLogoutError(
        "Локальный вход завершён, но сервер не подтвердил выход.",
      );
    }
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <Link className="brand" to="/">
          Рецепты
        </Link>
        <nav className="site-nav" aria-label="Основная навигация">
          <Link to="/">Главная</Link>
          <Link to="/recipes">Каталог</Link>
          {!isLoading && !user && (
            <>
              <Link to="/login">Войти</Link>
              <Link to="/register">Регистрация</Link>
            </>
          )}
          {!isLoading && user && (
            <>
              <Link to="/favorites">Избранное</Link>
              <Link to="/profile">Профиль</Link>
              {(user.is_staff || user.is_superuser) && (
                <Link to="/recipes/new">Добавить рецепт</Link>
              )}
              <button className="nav-button" onClick={handleLogout} type="button">
                Выйти
              </button>
            </>
          )}
        </nav>
      </header>
      {authError && (
        <StatusMessage
          className="layout-message"
          compact
          variant="error"
        >
          Не удалось загрузить профиль. Проверьте соединение и обновите страницу.
        </StatusMessage>
      )}
      {logoutError && (
        <StatusMessage
          className="layout-message"
          compact
          variant="error"
        >
          {logoutError}
        </StatusMessage>
      )}
      <Outlet />
    </div>
  );
}
