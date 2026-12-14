import { api } from "./client.js";

const RECIPES_PATH = "/api/v1/recipes/";
const COMMENTS_PATH = "/api/v1/comments/";
const COMMENTS_PAGE_SIZE = 10;

export async function addRecipeFavorite(recipeId) {
  return api.post(`${RECIPES_PATH}${recipeId}/favorite/`);
}

export async function removeRecipeFavorite(recipeId) {
  return api.delete(`${RECIPES_PATH}${recipeId}/favorite/`);
}

export async function setRecipeRating(recipeId, value) {
  return api.put(`${RECIPES_PATH}${recipeId}/rating/`, { value });
}

export async function removeRecipeRating(recipeId) {
  return api.delete(`${RECIPES_PATH}${recipeId}/rating/`);
}

export async function getRecipeComments(recipeId, page, { signal } = {}) {
  const response = await api.get(
    `${RECIPES_PATH}${recipeId}/comments/`,
    {
      params: { page, page_size: COMMENTS_PAGE_SIZE },
      signal,
    },
  );
  return response.data;
}

export async function createRecipeComment(recipeId, text) {
  return api.post(`${RECIPES_PATH}${recipeId}/comments/`, { text });
}

export async function updateComment(commentId, text) {
  return api.patch(`${COMMENTS_PATH}${commentId}/`, { text });
}

export async function deleteComment(commentId) {
  return api.delete(`${COMMENTS_PATH}${commentId}/`);
}
