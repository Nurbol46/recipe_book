import { Link } from "react-router-dom";
import { mediaUrlPath } from "../utils/mediaUrl.js";

export default function RecipeCard({ recipe }) {
  const imagePath = mediaUrlPath(recipe.main_image);

  return (
    <article className="recipe-card">
      <Link
        className="recipe-card-link"
        to={`/recipes/${recipe.id}`}
        aria-label={`Открыть рецепт: ${recipe.title}`}
      >
        {imagePath ? (
          <img
            className="recipe-image"
            src={imagePath}
            alt={recipe.title}
          />
        ) : (
          <div className="recipe-image image-placeholder">Фото пока нет</div>
        )}
        <div className="recipe-content">
          <h3>{recipe.title}</h3>
          <p>
            {recipe.cooking_time} мин. · {recipe.servings} порц.
          </p>
          <div className="recipe-card-stats">
            <span>
              {recipe.avg_rating === null
                ? "Пока без оценок"
                : `★ ${recipe.avg_rating} (${recipe.ratings_count})`}
            </span>
            <span>В избранном: {recipe.favorites_count}</span>
          </div>
        </div>
      </Link>
    </article>
  );
}
