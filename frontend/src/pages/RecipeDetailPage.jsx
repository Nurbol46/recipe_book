import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getRecipe } from "../api/catalog.js";
import CommentsSection from "../components/CommentsSection.jsx";
import RecipeInteractions from "../components/RecipeInteractions.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { mediaUrlPath } from "../utils/mediaUrl.js";
import { formatRecipeAmount, UNIT_LABELS } from "../utils/recipeUnits.js";
import StatusMessage from "../components/StatusMessage.jsx";

function RecipeGallery({ recipe }) {
  const [selectedImageId, setSelectedImageId] = useState(null);
  const galleryImages = [...recipe.images]
    .filter((image) => image.image)
    .sort((first, second) => first.position - second.position);
  const matchingMainImage = galleryImages.find(
    (image) => mediaUrlPath(image.image) === mediaUrlPath(recipe.main_image),
  );
  const mainGalleryImage = matchingMainImage
    ?? (!recipe.main_image ? galleryImages[0] : null);
  const mainImageUrl = recipe.main_image ?? mainGalleryImage?.image ?? null;
  const mainImageId = mainGalleryImage?.id
    ?? (mainImageUrl ? `main-${recipe.id}` : null);
  const images = [
    ...(mainImageUrl ? [{ id: mainImageId, image: mainImageUrl }] : []),
    ...galleryImages
      .filter((image) => mediaUrlPath(image.image) !== mediaUrlPath(mainImageUrl))
      .map((image) => ({ id: image.id, image: image.image })),
  ];
  const displayedImage = images.find(
    (image) => image.id === selectedImageId,
  ) ?? images[0];
  const displayedImagePath = mediaUrlPath(displayedImage?.image);
  const thumbnails = images.filter(
    (image) => image.id !== displayedImage?.id,
  );

  useEffect(() => {
    setSelectedImageId(null);
  }, [recipe.id]);

  return (
    <div className="recipe-gallery">
      {displayedImagePath ? (
        <img
          className="recipe-detail-image"
          src={displayedImagePath}
          alt={recipe.title}
        />
      ) : (
        <div className="recipe-detail-image image-placeholder">
          Фото пока нет
        </div>
      )}
      {thumbnails.length > 0 && (
        <div className="recipe-thumbnails" aria-label="Другие фотографии">
          {thumbnails.map((image, index) => (
            <button
              aria-label={`Показать изображение ${index + 1}`}
              aria-pressed={selectedImageId === image.id}
              className="recipe-thumbnail"
              key={image.id}
              onClick={() => setSelectedImageId(image.id)}
              type="button"
            >
              <img src={mediaUrlPath(image.image)} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function RecipeContent({ recipe, onRecipeUpdated }) {
  const { user } = useAuth();
  const steps = [...recipe.steps].sort(
    (first, second) => first.order - second.order,
  );

  return (
    <>
      <header className="recipe-detail-header">
        <p className="eyebrow">{recipe.category?.name ?? "Рецепт"}</p>
        <h1>{recipe.title}</h1>
        <p className="recipe-author">
          Автор: {recipe.author?.username ?? "не указан"}
        </p>
        <div className="recipe-detail-meta">
          <span>{recipe.cooking_time} мин.</span>
          <span>{recipe.servings} порц.</span>
          <span>
            {recipe.avg_rating === null
              ? "Пока нет оценок"
              : `Оценка: ${recipe.avg_rating}`}
            {" · "}
            {recipe.ratings_count} оценок
          </span>
        </div>
      </header>

      <RecipeInteractions
        onRecipeUpdated={onRecipeUpdated}
        recipe={recipe}
      />
      {user?.is_staff && (
        <Link className="detail-back-link" to={`/recipes/${recipe.id}/edit`}>
          Редактировать рецепт
        </Link>
      )}

      <RecipeGallery recipe={recipe} />

      <p className="recipe-description">{recipe.description}</p>

      <section className="recipe-detail-section" aria-labelledby="recipe-tags">
        <h2 id="recipe-tags">Теги</h2>
        {recipe.tags.length > 0 ? (
          <ul className="recipe-tags">
            {recipe.tags.map((tag) => (
              <li key={tag.id}>{tag.name}</li>
            ))}
          </ul>
        ) : (
          <p>Теги не указаны.</p>
        )}
      </section>

      <section
        className="recipe-detail-section"
        aria-labelledby="recipe-ingredients"
      >
        <h2 id="recipe-ingredients">Ингредиенты</h2>
        <ul className="recipe-ingredients">
          {recipe.ingredients.map((ingredient) => (
            <li key={ingredient.id}>
              <span>{ingredient.name}</span>
              <span className="ingredient-amount">
                {ingredient.unit === "to_taste"
                  ? UNIT_LABELS[ingredient.unit]
                  : `${formatRecipeAmount(ingredient.amount)} ${
                    UNIT_LABELS[ingredient.unit] ?? ingredient.unit
                  }`}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="recipe-detail-section" aria-labelledby="recipe-steps">
        <h2 id="recipe-steps">Приготовление</h2>
        <ol className="recipe-steps">
          {steps.map((step) => (
            <li key={step.order}>
              <span className="step-number">{step.order}</span>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

export default function RecipeDetailPage() {
  const { id } = useParams();
  const [recipe, setRecipe] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setRecipe(null);
    setIsLoading(true);
    setNotFound(false);
    setError("");

    async function loadRecipe() {
      if (!/^\d+$/.test(id ?? "")) {
        setNotFound(true);
        setIsLoading(false);
        return;
      }

      try {
        const recipeData = await getRecipe(id, {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setRecipe(recipeData);
        }
      } catch (requestError) {
        if (!controller.signal.aborted) {
          if (requestError.response?.status === 404) {
            setNotFound(true);
          } else {
            setError("Не удалось загрузить рецепт.");
          }
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    loadRecipe();
    return () => controller.abort();
  }, [id]);

  if (isLoading) {
    return <StatusMessage>Загружаем рецепт…</StatusMessage>;
  }
  if (notFound) {
    return (
      <main className="page">
        <StatusMessage variant="error">Рецепт не найден.</StatusMessage>
        <p className="detail-back-link"><Link to="/recipes">Вернуться в каталог</Link></p>
      </main>
    );
  }
  if (error) {
    return (
      <main className="page">
        <StatusMessage variant="error">{error}</StatusMessage>
      </main>
    );
  }
  if (!recipe) {
    return null;
  }

  return (
    <main className="page recipe-detail-page">
      <RecipeContent onRecipeUpdated={setRecipe} recipe={recipe} />
      <CommentsSection recipeId={recipe.id} />
      <Link className="detail-back-link" to="/recipes">
        Вернуться в каталог
      </Link>
    </main>
  );
}
