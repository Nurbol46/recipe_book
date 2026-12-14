import { Link, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import ProtectedRoute, {
  AnonymousRoute,
} from "./components/ProtectedRoute.jsx";
import StatusMessage from "./components/StatusMessage.jsx";
import CatalogPage from "./pages/CatalogPage.jsx";
import HomePage from "./pages/HomePage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import ProfilePage from "./pages/ProfilePage.jsx";
import RecipeFormPage from "./pages/RecipeFormPage.jsx";
import RecipeDetailPage from "./pages/RecipeDetailPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";

function NotFoundPage() {
  return (
    <main className="page">
      <StatusMessage variant="error">Страница не найдена.</StatusMessage>
      <Link className="detail-back-link" to="/">На главную</Link>
    </main>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route
          path="login"
          element={(
            <AnonymousRoute>
              <LoginPage />
            </AnonymousRoute>
          )}
        />
        <Route
          path="register"
          element={(
            <AnonymousRoute>
              <RegisterPage />
            </AnonymousRoute>
          )}
        />
        <Route path="recipes" element={<CatalogPage />} />
        <Route
          path="recipes/:id"
          element={<RecipeDetailPage />}
        />
        <Route
          path="favorites"
          element={(
            <ProtectedRoute requireAuth>
              <CatalogPage favoritesOnly />
            </ProtectedRoute>
          )}
        />
        <Route
          path="profile"
          element={(
            <ProtectedRoute requireAuth>
              <ProfilePage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="recipes/new"
          element={(
            <ProtectedRoute requireAuth requireStaff>
              <RecipeFormPage key="create" />
            </ProtectedRoute>
          )}
        />
        <Route
          path="recipes/:id/edit"
          element={(
            <ProtectedRoute requireAuth requireStaff>
              <RecipeFormPage key="edit" />
            </ProtectedRoute>
          )}
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
