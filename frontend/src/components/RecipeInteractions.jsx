import { useState } from "react";
import { Link } from "react-router-dom";
import {
  addRecipeFavorite,
  removeRecipeFavorite,
  removeRecipeRating,
  setRecipeRating,
} from "../api/interactions.js";
import { getRecipe } from "../api/catalog.js";
import { parseApiErrors } from "../api/apiErrors.js";
import { useAuth } from "../context/AuthContext.jsx";
import StatusMessage from "./StatusMessage.jsx";

function getErrorMessage(error) {
  if (error.response?.status === 401) {
    return "Сессия истекла. Войдите снова.";
  }
  if (error.response?.status === 403) {
    return "У вас нет прав для этого действия.";
  }
  return parseApiErrors(error).generalErrors.join(" ");
}

export default function RecipeInteractions({ recipe, onRecipeUpdated }) {
  const { user, isLoading } = useAuth();
  const [favoritePending, setFavoritePending] = useState(false);
  const [ratingPending, setRatingPending] = useState(false);
  const [favoriteError, setFavoriteError] = useState("");
  const [ratingError, setRatingError] = useState("");

  async function toggleFavorite() {
    const previousRecipe = recipe;
    const willBeFavorited = !recipe.is_favorited;
    setFavoriteError("");
    onRecipeUpdated({
      ...recipe,
      is_favorited: willBeFavorited,
      favorites_count: Math.max(
        0,
        recipe.favorites_count + (willBeFavorited ? 1 : -1),
      ),
    });
    setFavoritePending(true);

    try {
      if (willBeFavorited) {
        await addRecipeFavorite(recipe.id);
      } else {
        await removeRecipeFavorite(recipe.id);
      }
    } catch (error) {
      onRecipeUpdated(previousRecipe);
      setFavoriteError(getErrorMessage(error));
      setFavoritePending(false);
      return;
    }

    try {
      onRecipeUpdated(await getRecipe(recipe.id));
    } catch {
      setFavoriteError(
        "Избранное обновлено, но не удалось обновить данные рецепта.",
      );
    } finally {
      setFavoritePending(false);
    }
  }

  async function handleRating(value) {
    setRatingError("");
    setRatingPending(true);

    try {
      if (recipe.my_rating === value) {
        await removeRecipeRating(recipe.id);
      } else {
        await setRecipeRating(recipe.id, value);
      }
    } catch (error) {
      setRatingError(getErrorMessage(error));
      setRatingPending(false);
      return;
    }

    try {
      onRecipeUpdated(await getRecipe(recipe.id));
    } catch {
      setRatingError(
        "Оценка сохранена, но не удалось обновить данные рецепта.",
      );
    } finally {
      setRatingPending(false);
    }
  }

  return (
    <section className="recipe-interactions" aria-label="Действия с рецептом">
      <div className="interaction-group">
        <h2 className="interaction-heading">Избранное</h2>
        {isLoading ? (
          <p className="interaction-hint">Проверяем вход…</p>
        ) : user ? (
          <button
            aria-pressed={recipe.is_favorited}
            className="favorite-button"
            disabled={favoritePending}
            onClick={toggleFavorite}
            type="button"
          >
            <span aria-hidden="true">
              {recipe.is_favorited ? "♥" : "♡"}
            </span>
            {recipe.is_favorited ? "В избранном" : "В избранное"}
            <span className="favorite-count">{recipe.favorites_count}</span>
          </button>
        ) : (
          <p className="interaction-hint">
            <Link to="/login">Войдите, чтобы добавить в избранное.</Link>
          </p>
        )}
        {favoriteError && (
          <StatusMessage compact variant="error">{favoriteError}</StatusMessage>
        )}
      </div>

      <div className="interaction-group">
        <h2 className="interaction-heading">Ваша оценка</h2>
        {isLoading ? (
          <p className="interaction-hint">Проверяем вход…</p>
        ) : user ? (
          <div className="rating-control" role="group" aria-label="Ваша оценка">
            {Array.from({ length: 5 }, (_, index) => {
              const value = index + 1;
              return (
                <button
                  aria-label={`Поставить оценку ${value} из 5`}
                  aria-pressed={recipe.my_rating === value}
                  className="rating-star"
                  disabled={ratingPending}
                  key={value}
                  onClick={() => handleRating(value)}
                  type="button"
                >
                  {value <= (recipe.my_rating ?? 0) ? "★" : "☆"}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="interaction-hint">
            <Link to="/login">Войдите, чтобы оценить рецепт.</Link>
          </p>
        )}
        {ratingError && (
          <StatusMessage compact variant="error">{ratingError}</StatusMessage>
        )}
      </div>
    </section>
  );
}
