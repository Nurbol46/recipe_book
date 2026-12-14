import { api } from "./client.js";

const CATEGORIES_PATH = "/api/v1/categories/";
const INGREDIENTS_PATH = "/api/v1/ingredients/";
const RECIPES_PATH = "/api/v1/recipes/";
const TAGS_PATH = "/api/v1/tags/";
const MAX_PAGE_SIZE = 50;

async function getAllPages(path, signal) {
  const firstResponse = await api.get(path, {
    params: { page: 1, page_size: MAX_PAGE_SIZE },
    signal,
  });
  const pageCount = Math.ceil(firstResponse.data.count / MAX_PAGE_SIZE);
  const remainingPages = await Promise.all(
    Array.from({ length: Math.max(0, pageCount - 1) }, (_, index) => (
      api.get(path, {
        params: { page: index + 2, page_size: MAX_PAGE_SIZE },
        signal,
      })
    )),
  );

  return [
    ...firstResponse.data.results,
    ...remainingPages.flatMap((response) => response.data.results),
  ];
}

export async function getCategories({ signal } = {}) {
  return getAllPages(CATEGORIES_PATH, signal);
}

export async function getTags({ signal } = {}) {
  return getAllPages(TAGS_PATH, signal);
}

export async function getIngredients(search, { signal } = {}) {
  const response = await api.get(INGREDIENTS_PATH, {
    params: { search, page_size: MAX_PAGE_SIZE },
    signal,
  });
  return response.data;
}

export async function getRecipes(params, { signal } = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, String(value));
    }
  });
  const queryString = query.toString();
  const url = queryString ? `${RECIPES_PATH}?${queryString}` : RECIPES_PATH;
  const response = await api.get(url, { signal });
  return response.data;
}

export async function getRecipe(id, { signal } = {}) {
  const response = await api.get(`${RECIPES_PATH}${id}/`, { signal });
  return response.data;
}
