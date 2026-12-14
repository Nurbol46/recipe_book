import { api } from "./client.js";

const PROFILE_ACTIVITY_PATHS = {
  favorites: "/api/v1/users/profile/favorites/",
  ratings: "/api/v1/users/profile/ratings/",
  comments: "/api/v1/users/profile/comments/",
};

const ACTIVITY_PAGE_SIZE = 12;

export async function getProfileActivity(type, page, { signal } = {}) {
  const path = PROFILE_ACTIVITY_PATHS[type];
  if (!path) {
    throw new Error(`Неизвестный тип активности: ${type}`);
  }

  const response = await api.get(path, {
    params: {
      page,
      page_size: ACTIVITY_PAGE_SIZE,
    },
    signal,
  });
  return response.data;
}
