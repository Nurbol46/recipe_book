import {
  api,
  clearTokenPair,
  getRefreshToken,
  saveTokenPair,
} from "./client.js";

const LOGIN_PATH = "/api/v1/users/login/";
const REGISTER_PATH = "/api/v1/users/register/";
const LOGOUT_PATH = "/api/v1/users/logout/";
const PROFILE_PATH = "/api/v1/users/profile/";

export async function login(credentials) {
  const response = await api.post(LOGIN_PATH, credentials);
  saveTokenPair(response.data);
  return response.data;
}

export async function register(userData) {
  const response = await api.post(REGISTER_PATH, userData);
  return response.data;
}

export async function logout() {
  const refreshToken = getRefreshToken();

  try {
    if (refreshToken) {
      await api.post(LOGOUT_PATH, { refresh: refreshToken });
    }
  } finally {
    clearTokenPair();
  }
}

export async function getProfile() {
  const response = await api.get(PROFILE_PATH);
  return response.data;
}

export async function updateProfile(profileData) {
  const response = await api.patch(PROFILE_PATH, profileData);
  return response.data;
}

export async function changePassword(passwordData) {
  const response = await api.post(
    "/api/v1/users/profile/change-password/",
    passwordData,
  );
  saveTokenPair(response.data);
  return response.data;
}
