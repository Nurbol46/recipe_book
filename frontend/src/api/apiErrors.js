const FIELD_NAMES = {
  category: "category",
  cooking_time: "cooking_time",
  current_password: "current_password",
  description: "description",
  about: "about",
  avatar: "avatar",
  email: "email",
  first_name: "first_name",
  image: "image",
  ingredients: "ingredients",
  last_name: "last_name",
  new_password: "new_password",
  new_password2: "new_password2",
  password: "password",
  password2: "password2",
  servings: "servings",
  steps: "steps",
  tags: "tags",
  text: "text",
  title: "title",
  username: "username",
};

function messagesFrom(value) {
  if (typeof value === "string") {
    return [value];
  }
  if (Array.isArray(value)) {
    return value.flatMap(messagesFrom);
  }
  if (value && typeof value === "object") {
    return Object.values(value).flatMap(messagesFrom);
  }
  return [];
}

export function parseApiErrors(error) {
  if (error.response?.status === 401) {
    return {
      fieldErrors: {},
      generalErrors: ["Неверные данные для входа."],
    };
  }

  const fieldErrors = {};
  const generalErrors = [];
  const responseData = error.response?.data;

  if (responseData && typeof responseData === "object") {
    for (const [field, value] of Object.entries(responseData)) {
      const messages = messagesFrom(value);
      if (field === "detail" || field === "non_field_errors") {
        generalErrors.push(...messages);
      } else if (FIELD_NAMES[field]) {
        fieldErrors[field] = messages;
      } else {
        generalErrors.push(...messages);
      }
    }
  }

  if (generalErrors.length === 0 && Object.keys(fieldErrors).length === 0) {
    generalErrors.push(
      error.response
        ? "Не удалось выполнить запрос."
        : "Нет соединения с сервером.",
    );
  }

  return { fieldErrors, generalErrors };
}
