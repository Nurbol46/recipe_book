import { api } from "./client.js";

const RECIPES_PATH = "/api/v1/recipes/";

export async function createRecipe(recipeData) {
  const response = await api.post(RECIPES_PATH, recipeData);
  return response.data;
}

export async function updateRecipe(recipeId, recipeData) {
  const response = await api.patch(
    `${RECIPES_PATH}${recipeId}/`,
    recipeData,
  );
  return response.data;
}

export async function uploadRecipeImage(recipeId, file) {
  const formData = new FormData();
  formData.append("image", file);
  return api.post(`${RECIPES_PATH}${recipeId}/images/`, formData);
}

export async function deleteRecipeImage(recipeId, imageId) {
  return api.delete(`${RECIPES_PATH}${recipeId}/images/${imageId}/`);
}
