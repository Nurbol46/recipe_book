import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { getCategories, getIngredients, getRecipes, getTags } from "../api/catalog.js";
import { useAuth } from "../context/AuthContext.jsx";
import RecipeCard from "../components/RecipeCard.jsx";
import StatusMessage from "../components/StatusMessage.jsx";

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;
const PAGE_SIZE_OPTIONS = [8, 20, 50];
const ORDERING_OPTIONS = ["-created_at", "-avg_rating"];

function positiveInteger(value, fallback, maximum = Infinity) {
  const parsedValue = Number(value);
  if (!Number.isInteger(parsedValue) || parsedValue < 1) {
    return fallback;
  }
  return Math.min(parsedValue, maximum);
}

function selectedIds(value) {
  return (value ?? "")
    .split(",")
    .filter((id) => /^[1-9]\d*$/.test(id));
}

function buildRecipeParams(queryString) {
  const currentParams = new URLSearchParams(queryString);
  const params = {
    page: positiveInteger(currentParams.get("page"), 1),
    page_size: positiveInteger(
      currentParams.get("page_size"),
      DEFAULT_PAGE_SIZE,
      MAX_PAGE_SIZE,
    ),
    ordering: ORDERING_OPTIONS.includes(currentParams.get("ordering"))
      ? currentParams.get("ordering")
      : "-created_at",
  };
  const search = currentParams.get("search")?.trim();
  const category = currentParams.get("category");
  const tags = selectedIds(currentParams.get("tags"));
  const ingredients = selectedIds(currentParams.get("ingredients"));

  if (search) {
    params.search = search;
  }
  if (/^[1-9]\d*$/.test(category ?? "")) {
    params.category = category;
  }
  if (tags.length > 0) {
    params.tags = tags.join(",");
  }
  if (ingredients.length > 0) {
    params.ingredients = ingredients.join(",");
    params.ingredients_mode = currentParams.get("ingredients_mode") === "any"
      ? "any"
      : "all";
  }
  if (currentParams.get("is_favorited") === "true") {
    params.is_favorited = "true";
  }
  for (const key of ["time_min", "time_max"]) {
    const value = currentParams.get(key);
    if (value !== null && /^-?\d+$/.test(value)) {
      params[key] = value;
    }
  }

  return params;
}

function RecipeResults({ recipes, loading, error }) {
  if (loading) {
    return <StatusMessage>Загружаем рецепты…</StatusMessage>;
  }
  if (error) {
    return <StatusMessage variant="error">{error}</StatusMessage>;
  }
  if (recipes.length === 0) {
    return <StatusMessage>По заданным фильтрам рецептов нет.</StatusMessage>;
  }

  return (
    <div className="recipe-grid">
      {recipes.map((recipe) => (
        <RecipeCard key={recipe.id} recipe={recipe} />
      ))}
    </div>
  );
}

export default function CatalogPage({ favoritesOnly = false }) {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryString = searchParams.toString();
  const urlSearch = searchParams.get("search") ?? "";
  const [searchText, setSearchText] = useState(urlSearch);
  const [categories, setCategories] = useState([]);
  const [tags, setTags] = useState([]);
  const [categoryError, setCategoryError] = useState("");
  const [tagsError, setTagsError] = useState("");
  const [recipes, setRecipes] = useState([]);
  const [recipeCount, setRecipeCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingOptions, setIsLoadingOptions] = useState(true);
  const [requestError, setRequestError] = useState("");
  const [ingredientSearch, setIngredientSearch] = useState("");
  const [ingredients, setIngredients] = useState([]);
  const [isLoadingIngredients, setIsLoadingIngredients] = useState(false);
  const [ingredientsError, setIngredientsError] = useState("");
  const [timeMinInput, setTimeMinInput] = useState(
    searchParams.get("time_min") ?? "",
  );
  const [timeMaxInput, setTimeMaxInput] = useState(
    searchParams.get("time_max") ?? "",
  );

  const page = positiveInteger(searchParams.get("page"), 1);
  const pageSize = positiveInteger(
    searchParams.get("page_size"),
    DEFAULT_PAGE_SIZE,
    MAX_PAGE_SIZE,
  );
  const ordering = ORDERING_OPTIONS.includes(searchParams.get("ordering"))
    ? searchParams.get("ordering")
    : "-created_at";
  const selectedTagIds = selectedIds(searchParams.get("tags"));
  const selectedIngredientIds = selectedIds(searchParams.get("ingredients"));
  const ingredientsMode = searchParams.get("ingredients_mode") === "any"
    ? "any"
    : "all";
  const isFavorited = favoritesOnly
    || searchParams.get("is_favorited") === "true";
  const timeMinValue = searchParams.get("time_min") ?? "";
  const timeMaxValue = searchParams.get("time_max") ?? "";
  const totalPages = Math.max(1, Math.ceil(recipeCount / pageSize));

  useEffect(() => {
    setSearchText(urlSearch);
  }, [urlSearch]);

  useEffect(() => {
    setTimeMinInput(timeMinValue);
    setTimeMaxInput(timeMaxValue);
  }, [timeMaxValue, timeMinValue]);

  useEffect(() => {
    const normalizedSearch = searchText.trim();
    if (normalizedSearch === urlSearch) {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      setSearchParams((currentParams) => {
        const nextParams = new URLSearchParams(currentParams);
        if (normalizedSearch) {
          nextParams.set("search", normalizedSearch);
        } else {
          nextParams.delete("search");
        }
        nextParams.delete("page");
        return nextParams;
      });
    }, 400);

    return () => window.clearTimeout(timeoutId);
  }, [searchText, setSearchParams, urlSearch]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadFilterOptions() {
      const results = await Promise.allSettled([
        getCategories({ signal: controller.signal }),
        getTags({ signal: controller.signal }),
      ]);
      if (controller.signal.aborted) {
        return;
      }

      const [categoryResult, tagResult] = results;
      if (categoryResult.status === "fulfilled") {
        setCategories(categoryResult.value);
      } else {
        setCategoryError("Не удалось загрузить категории.");
      }
      if (tagResult.status === "fulfilled") {
        setTags(tagResult.value);
      } else {
        setTagsError("Не удалось загрузить теги.");
      }
      setIsLoadingOptions(false);
    }

    loadFilterOptions();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setRequestError("");

    async function loadRecipes() {
      try {
        const params = buildRecipeParams(queryString);
        if (favoritesOnly) {
          params.is_favorited = "true";
        }
        if (params.page > 1) {
          const firstPage = await getRecipes(
            { ...params, page: 1 },
            { signal: controller.signal },
          );
          if (controller.signal.aborted) {
            return;
          }

          const availablePages = Math.max(
            1,
            Math.ceil(firstPage.count / params.page_size),
          );
          if (params.page > availablePages) {
            setSearchParams((currentParams) => {
              const nextParams = new URLSearchParams(currentParams);
              nextParams.delete("page");
              return nextParams;
            }, { replace: true });
            return;
          }
        }

        const response = await getRecipes(params, {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setRecipes(response.results);
          setRecipeCount(response.count);
        }
      } catch {
        if (!controller.signal.aborted) {
          setRecipes([]);
          setRecipeCount(0);
          setRequestError("Не удалось загрузить рецепты.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    loadRecipes();

    return () => controller.abort();
  }, [favoritesOnly, queryString, setSearchParams]);

  useEffect(() => {
    const query = ingredientSearch.trim();
    if (!query) {
      setIngredients([]);
      setIngredientsError("");
      setIsLoadingIngredients(false);
      return undefined;
    }

    const controller = new AbortController();
    setIsLoadingIngredients(true);
    setIngredientsError("");
    const timeoutId = window.setTimeout(() => {
      getIngredients(query, { signal: controller.signal })
        .then((response) => {
          if (!controller.signal.aborted) {
            setIngredients(response.results);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setIngredients([]);
            setIngredientsError("Не удалось выполнить поиск ингредиентов.");
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setIsLoadingIngredients(false);
          }
        });
    }, 400);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [ingredientSearch]);

  function updateFilters(updates, { replace = false } = {}) {
    setSearchParams((currentParams) => {
      const nextParams = new URLSearchParams(currentParams);
      Object.entries(updates).forEach(([key, value]) => {
        if (value === null || value === undefined || value === "") {
          nextParams.delete(key);
        } else {
          nextParams.set(key, String(value));
        }
      });
      nextParams.delete("page");
      return nextParams;
    }, { replace });
  }

  function toggleIdFilter(key, id) {
    const values = selectedIds(searchParams.get(key));
    const nextValues = values.includes(String(id))
      ? values.filter((value) => value !== String(id))
      : [...values, String(id)];
    updateFilters({ [key]: nextValues.length > 0 ? nextValues.join(",") : null });
  }

  function handleSearchSubmit(event) {
    event.preventDefault();
    const normalizedSearch = searchText.trim();
    updateFilters({ search: normalizedSearch || null });
  }

  function changePage(nextPage) {
    setSearchParams((currentParams) => {
      const nextParams = new URLSearchParams(currentParams);
      nextParams.set("page", String(nextPage));
      return nextParams;
    });
  }

  function changeTimeFilter(key, value) {
    if (value !== "" && !/^-?\d+$/.test(value)) {
      return;
    }
    updateFilters({ [key]: value || null });
  }

  return (
    <main className="page catalog-page">
      <header className="page-header">
        <p className="eyebrow">
          {favoritesOnly ? "Сохранённые рецепты" : "Подберите блюдо"}
        </p>
        <h1>{favoritesOnly ? "Избранное" : "Каталог рецептов"}</h1>
      </header>

      <form className="catalog-search" onSubmit={handleSearchSubmit}>
        <label className="visually-hidden" htmlFor="catalog-search">
          Поиск по названию
        </label>
        <input
          id="catalog-search"
          onChange={(event) => setSearchText(event.target.value)}
          placeholder="Поиск по названию"
          type="search"
          value={searchText}
        />
        <button className="primary-button" type="submit">Найти</button>
      </form>

      <div className="catalog-layout">
        <aside className="catalog-filters" aria-label="Фильтры каталога">
          <h2>Фильтры</h2>

          <label className="filter-field" htmlFor="filter-category">
            Категория
            <select
              id="filter-category"
              onChange={(event) => updateFilters({
                category: event.target.value || null,
              })}
              value={searchParams.get("category") ?? ""}
            >
              <option value="">Все категории</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          {categoryError && (
            <StatusMessage className="filter-error" compact variant="error">
              {categoryError}
            </StatusMessage>
          )}

          <fieldset className="filter-group">
            <legend>Теги</legend>
            {isLoadingOptions ? (
              <StatusMessage className="filter-hint" compact>
                Загружаем теги…
              </StatusMessage>
            ) : tagsError ? (
              <StatusMessage className="filter-error" compact variant="error">
                {tagsError}
              </StatusMessage>
            ) : tags.length === 0 ? (
              <StatusMessage className="filter-hint" compact>
                Тегов пока нет.
              </StatusMessage>
            ) : (
              <div className="filter-options">
                {tags.map((tag) => (
                  <label className="filter-option" key={tag.id}>
                    <input
                      checked={selectedTagIds.includes(String(tag.id))}
                      onChange={() => toggleIdFilter("tags", tag.id)}
                      type="checkbox"
                    />
                    {tag.name}
                  </label>
                ))}
              </div>
            )}
          </fieldset>

          <fieldset className="filter-group">
            <legend>Ингредиенты</legend>
            <label className="visually-hidden" htmlFor="ingredient-search">
              Поиск ингредиентов
            </label>
            <input
              id="ingredient-search"
              onChange={(event) => setIngredientSearch(event.target.value)}
              placeholder="Найти ингредиент"
              type="search"
              value={ingredientSearch}
            />
            {selectedIngredientIds.length > 0 && (
              <p className="filter-hint">
                Выбрано ингредиентов: {selectedIngredientIds.length}
              </p>
            )}
            {selectedIngredientIds.map((id) => (
              <button
                className="selected-filter"
                key={id}
                onClick={() => toggleIdFilter("ingredients", id)}
                type="button"
                aria-label={`Убрать ингредиент ${id}`}
              >
                ID {id} ×
              </button>
            ))}
            {isLoadingIngredients && (
              <StatusMessage className="filter-hint" compact>
                Ищем ингредиенты…
              </StatusMessage>
            )}
            {ingredientsError && (
              <StatusMessage className="filter-error" compact variant="error">
                {ingredientsError}
              </StatusMessage>
            )}
            {ingredients.length > 0 && (
              <div className="filter-options">
                {ingredients.map((ingredient) => {
                  const isSelected = selectedIngredientIds.includes(
                    String(ingredient.id),
                  );
                  return (
                    <label className="filter-option" key={ingredient.id}>
                      <input
                        checked={isSelected}
                        onChange={() => toggleIdFilter(
                          "ingredients",
                          ingredient.id,
                        )}
                        type="checkbox"
                      />
                      {ingredient.name}
                    </label>
                  );
                })}
              </div>
            )}
            {selectedIngredientIds.length > 0 && (
              <label className="filter-field" htmlFor="ingredient-mode">
                Условие для ингредиентов
                <select
                  id="ingredient-mode"
                  onChange={(event) => updateFilters({
                    ingredients_mode: event.target.value,
                  })}
                  value={ingredientsMode}
                >
                  <option value="all">Все выбранные</option>
                  <option value="any">Любой из выбранных</option>
                </select>
              </label>
            )}
          </fieldset>

          <fieldset className="filter-group">
            <legend>Время приготовления, мин.</legend>
            <label className="filter-field" htmlFor="time-min">
              От
              <input
                id="time-min"
                onBlur={(event) => changeTimeFilter("time_min", event.target.value)}
                onChange={(event) => setTimeMinInput(event.target.value)}
                step="1"
                type="number"
                value={timeMinInput}
              />
            </label>
            <label className="filter-field" htmlFor="time-max">
              До
              <input
                id="time-max"
                onBlur={(event) => changeTimeFilter("time_max", event.target.value)}
                onChange={(event) => setTimeMaxInput(event.target.value)}
                step="1"
                type="number"
                value={timeMaxInput}
              />
            </label>
          </fieldset>

          {user && !favoritesOnly && (
            <label className="filter-option favorite-filter">
              <input
                checked={isFavorited}
                onChange={(event) => updateFilters({
                  is_favorited: event.target.checked ? "true" : null,
                })}
                type="checkbox"
              />
              Только избранное
            </label>
          )}

          <label className="filter-field" htmlFor="filter-ordering">
            Сортировка
            <select
              id="filter-ordering"
              onChange={(event) => updateFilters({
                ordering: event.target.value,
              })}
              value={ordering}
            >
              <option value="-created_at">Сначала новые</option>
              <option value="-avg_rating">Сначала с высоким рейтингом</option>
            </select>
          </label>

          <label className="filter-field" htmlFor="filter-page-size">
            На странице
            <select
              id="filter-page-size"
              onChange={(event) => updateFilters({
                page_size: event.target.value,
              })}
              value={pageSize}
            >
              {!PAGE_SIZE_OPTIONS.includes(pageSize) && (
                <option value={pageSize}>{pageSize}</option>
              )}
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
          </label>
        </aside>

        <section className="catalog-results" aria-label="Результаты поиска">
          <div className="catalog-results-heading">
            <p aria-live="polite">
              {isLoading ? "Загрузка…" : `Найдено рецептов: ${recipeCount}`}
            </p>
          </div>
          <RecipeResults
            recipes={recipes}
            loading={isLoading}
            error={requestError}
          />
          {!isLoading && !requestError && recipeCount > 0 && (
            <nav className="pagination" aria-label="Страницы каталога">
              <button
                disabled={page <= 1}
                onClick={() => changePage(page - 1)}
                type="button"
              >
                Назад
              </button>
              <span>Страница {page} из {totalPages}</span>
              <button
                disabled={page >= totalPages}
                onClick={() => changePage(page + 1)}
                type="button"
              >
                Далее
              </button>
            </nav>
          )}
        </section>
      </div>
    </main>
  );
}
