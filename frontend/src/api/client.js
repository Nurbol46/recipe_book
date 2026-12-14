import axios from "axios";

const ACCESS_TOKEN_KEY = "recipe_access_token";
const REFRESH_TOKEN_KEY = "recipe_refresh_token";
const LOGIN_PATH = "/api/v1/users/login/";
const REGISTER_PATH = "/api/v1/users/register/";
const REFRESH_PATH = "/api/v1/users/refresh/";
const LOGOUT_PATH = "/api/v1/users/logout/";

export const SESSION_EXPIRED_EVENT = "recipe:session-expired";

export const api = axios.create();

let refreshPromise = null;

export function getAccessToken() {
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getRefreshToken() {
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function saveTokenPair(tokenPair) {
  if (
    typeof tokenPair?.access !== "string"
    || typeof tokenPair?.refresh !== "string"
  ) {
    throw new Error("Сервер не вернул access и refresh токены.");
  }

  localStorage.setItem(ACCESS_TOKEN_KEY, tokenPair.access);
  localStorage.setItem(REFRESH_TOKEN_KEY, tokenPair.refresh);
}

export function clearTokenPair() {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
}

api.interceptors.request.use((config) => {
  const accessToken = getAccessToken();
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const request = error.config;
    const isAuthRequest = [
      LOGIN_PATH,
      REGISTER_PATH,
      REFRESH_PATH,
    ].includes(request?.url);

    if (error.response?.status !== 401 || !request || isAuthRequest) {
      return Promise.reject(error);
    }

    if (request._retry) {
      clearTokenPair();
      return Promise.reject(error);
    }

    const refreshToken = getRefreshToken();
    if (!refreshToken) {
      clearTokenPair();
      return Promise.reject(error);
    }

    request._retry = true;

    if (!refreshPromise) {
      refreshPromise = axios
        .post(REFRESH_PATH, { refresh: refreshToken })
        .then(({ data }) => {
          saveTokenPair(data);
          return data.access;
        })
        .catch((refreshError) => {
          clearTokenPair();
          throw refreshError;
        })
        .finally(() => {
          refreshPromise = null;
        });
    }

    try {
      const accessToken = await refreshPromise;
      request.headers.Authorization = `Bearer ${accessToken}`;

      if (request.url === LOGOUT_PATH) {
        request.data = JSON.stringify({ refresh: getRefreshToken() });
      }

      return api(request);
    } catch (refreshError) {
      return Promise.reject(refreshError);
    }
  },
);
