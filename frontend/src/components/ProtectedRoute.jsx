import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import StatusMessage from "./StatusMessage.jsx";

export default function ProtectedRoute({
  children,
  requireAuth = false,
  requireStaff = false,
}) {
  const { user, isLoading, authError } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <StatusMessage>Проверяем вход…</StatusMessage>;
  }

  if (authError) {
    return (
      <StatusMessage variant="error">
        Не удалось проверить текущую сессию.
      </StatusMessage>
    );
  }

  if (requireAuth && !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (
    requireStaff
    && !user?.is_staff
    && !user?.is_superuser
  ) {
    return <Navigate to="/" replace />;
  }

  return children;
}

export function AnonymousRoute({ children }) {
  const { user, isLoading, authError } = useAuth();

  if (isLoading) {
    return <StatusMessage>Проверяем вход…</StatusMessage>;
  }

  if (authError) {
    return children;
  }

  if (user) {
    return <Navigate to="/" replace />;
  }

  return children;
}
