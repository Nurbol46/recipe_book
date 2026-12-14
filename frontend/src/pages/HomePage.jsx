import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getCategories, getRecipes } from "../api/catalog.js";
import RecipeCard from "../components/RecipeCard.jsx";
import StatusMessage from "../components/StatusMessage.jsx";

function RecipeSection({ title, recipes, error, loading, emptyMessage }) {
  return (
    <section className="home-section" aria-label={title}>
      <div className="section-heading">
        <h2>{title}</h2>
      </div>
      {loading ? (
        <StatusMessage>Загружаем рецепты…</StatusMessage>
      ) : error ? (
        <StatusMessage variant="error">{error}</StatusMessage>
      ) : recipes.length === 0 ? (
        <StatusMessage>{emptyMessage}</StatusMessage>
      ) : (
        <div className="recipe-grid">
          {recipes.map((recipe) => (
            <RecipeCard key={recipe.id} recipe={recipe} />
          ))}
        </div>
      )}
    </section>
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [categories, setCategories] = useState([]);
  const [latestRecipes, setLatestRecipes] = useState([]);
  const [topRatedRecipes, setTopRatedRecipes] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errors, setErrors] = useState({});
  const [categoriesError, setCategoriesError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadHomePage() {
      const results = await Promise.allSettled([
        getCategories({ signal: controller.signal }),
        getRecipes(
          { ordering: "-created_at", page_size: 8 },
          { signal: controller.signal },
        ),
        getRecipes(
          { ordering: "-avg_rating", page_size: 8 },
          { signal: controller.signal },
        ),
      ]);

      if (controller.signal.aborted) {
        return;
      }

      const [categoryResult, latestResult, topRatedResult] = results;
      if (categoryResult.status === "fulfilled") {
        setCategories(categoryResult.value);
      } else {
        setCategoriesError("Не удалось загрузить категории.");
      }

      if (latestResult.status === "fulfilled") {
        setLatestRecipes(latestResult.value.results);
      } else {
        setErrors((currentErrors) => ({
          ...currentErrors,
          latest: "Не удалось загрузить новые рецепты.",
        }));
      }

      if (topRatedResult.status === "fulfilled") {
        setTopRatedRecipes(topRatedResult.value.results);
      } else {
        setErrors((currentErrors) => ({
          ...currentErrors,
          topRated: "Не удалось загрузить рецепты по оценкам.",
        }));
      }

      setIsLoading(false);
    }

    loadHomePage();

    return () => controller.abort();
  }, []);

  function handleSearchSubmit(event) {
    event.preventDefault();
    const query = search.trim();
    navigate(query ? `/recipes?search=${encodeURIComponent(query)}` : "/recipes");
  }

  return (
    <main className="page home-page">
      <section className="home-hero">
        <p className="eyebrow">Домашняя кухня</p>
        <h1>Найдите рецепт по вкусу</h1>
        <p className="home-intro">
          Простые идеи для вкусных блюд на каждый день.
        </p>
        <form className="home-search" onSubmit={handleSearchSubmit}>
          <label className="visually-hidden" htmlFor="home-search">
            Поиск рецептов
          </label>
          <input
            id="home-search"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Например, овощной суп"
            type="search"
            value={search}
          />
          <button className="primary-button" type="submit">Найти</button>
        </form>
      </section>

      <section className="home-section" aria-labelledby="home-categories">
        <div className="section-heading">
          <h2 id="home-categories">Категории</h2>
        </div>
        {isLoading ? (
          <StatusMessage>Загружаем категории…</StatusMessage>
        ) : categoriesError ? (
          <StatusMessage variant="error">
            {categoriesError}
          </StatusMessage>
        ) : categories.length === 0 ? (
          <StatusMessage>Категорий пока нет.</StatusMessage>
        ) : (
          <nav className="category-list" aria-label="Категории рецептов">
            {categories.map((category) => (
              <Link
                className="category-link"
                key={category.id}
                to={`/recipes?category=${category.id}`}
              >
                {category.name}
              </Link>
            ))}
          </nav>
        )}
      </section>

      <RecipeSection
        title="Новые рецепты"
        recipes={latestRecipes}
        error={errors.latest}
        loading={isLoading}
        emptyMessage="Новых рецептов пока нет."
      />
      <RecipeSection
        title="Лучшие по оценкам"
        recipes={topRatedRecipes}
        error={errors.topRated}
        loading={isLoading}
        emptyMessage="Рецептов с оценками пока нет."
      />
    </main>
  );
}
