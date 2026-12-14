import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { parseApiErrors } from "../api/apiErrors.js";
import {
  getCategories,
  getIngredients,
  getRecipe,
  getTags,
} from "../api/catalog.js";
import {
  createRecipe,
  deleteRecipeImage,
  updateRecipe,
  uploadRecipeImage,
} from "../api/recipeEditor.js";
import ErrorMessages from "../components/ErrorMessages.jsx";
import StatusMessage from "../components/StatusMessage.jsx";
import { mediaUrlPath } from "../utils/mediaUrl.js";
import { formatRecipeAmount, RECIPE_UNITS } from "../utils/recipeUnits.js";

const MAX_IMAGES = 10;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const AMOUNT_PATTERN = /^-?\d{0,6}(?:\.\d{0,2})?$/;

function emptyForm() {
  return {
    title: "",
    description: "",
    category: "",
    tags: [],
    cooking_time: "",
    servings: "",
    ingredients: [],
    steps: [],
  };
}

function formFromRecipe(recipe) {
  return {
    title: recipe.title,
    description: recipe.description,
    category: String(recipe.category.id),
    tags: recipe.tags.map((tag) => String(tag.id)),
    cooking_time: String(recipe.cooking_time),
    servings: String(recipe.servings),
    ingredients: recipe.ingredients.map((ingredient) => ({
      id: ingredient.id,
      name: ingredient.name,
      amount: formatRecipeAmount(ingredient.amount),
      unit: ingredient.unit,
    })),
    steps: [...recipe.steps]
      .sort((first, second) => first.order - second.order)
      .map((step) => ({ text: step.text })),
  };
}

function getApiErrors(error) {
  if (error.response?.status === 401) {
    return {
      fieldErrors: {},
      generalErrors: ["Сессия истекла. Войдите снова."],
    };
  }
  if (error.response?.status === 403) {
    return {
      fieldErrors: {},
      generalErrors: ["Нет прав для этого действия."],
    };
  }
  return parseApiErrors(error);
}

function getApiErrorMessage(error) {
  const errors = getApiErrors(error);
  const messages = [
    ...errors.generalErrors,
    ...Object.values(errors.fieldErrors).flat(),
  ];
  return messages.join(" ") || "Не удалось выполнить запрос.";
}

function recipePayload(form) {
  return {
    title: form.title.trim(),
    description: form.description.trim(),
    category: Number(form.category),
    tags: form.tags.map(Number),
    cooking_time: Number(form.cooking_time),
    servings: Number(form.servings),
    ingredients: form.ingredients.map((ingredient) => ({
      id: ingredient.id,
      amount: ingredient.amount.trim(),
      unit: ingredient.unit,
    })),
    steps: form.steps.map((step, index) => ({
      order: index + 1,
      text: step.text.trim(),
    })),
  };
}

function RecipeImages({
  existingImages,
  selectedFiles,
  isBusy,
  onAddFiles,
  onRemoveExisting,
  onRemoveSelected,
  imageError,
  fieldErrors,
}) {
  return (
    <fieldset className="recipe-form-section">
      <legend>Фотографии</legend>
      <p className="recipe-form-hint">
        Загружено и выбрано: {existingImages.length + selectedFiles.length} из {MAX_IMAGES}.
        Максимум 5 МБ на файл.
      </p>
      <label className="recipe-form-field" htmlFor="recipe-images">
        Добавить фотографии
        <input
          accept="image/*"
          disabled={isBusy || existingImages.length + selectedFiles.length >= MAX_IMAGES}
          id="recipe-images"
          multiple
          onChange={onAddFiles}
          type="file"
        />
      </label>
      {fieldErrors.image && (
        <ErrorMessages
          id="recipe-image-field-errors"
          messages={fieldErrors.image}
        />
      )}
      {imageError && (
        <StatusMessage
          className="recipe-form-error"
          compact
          variant="error"
        >
          {imageError}
        </StatusMessage>
      )}

      {existingImages.length > 0 && (
        <ul className="recipe-image-list">
          {existingImages.map((image, index) => (
            <li className="recipe-image-item" key={image.id}>
              {image.image ? (
                <img
                  alt={`Фотография рецепта ${index + 1}`}
                  src={mediaUrlPath(image.image)}
                />
              ) : (
                <span>Фото недоступно</span>
              )}
              <button
                className="secondary-button"
                disabled={isBusy}
                onClick={() => onRemoveExisting(image.id)}
                type="button"
              >
                Удалить фото
              </button>
            </li>
          ))}
        </ul>
      )}

      {selectedFiles.length > 0 && (
        <ul className="recipe-selected-files">
          {selectedFiles.map((file, index) => (
            <li key={`${file.name}-${file.lastModified}-${index}`}>
              <span>{file.name} ({Math.ceil(file.size / 1024)} КБ)</span>
              <button
                aria-label={`Убрать файл ${file.name}`}
                className="secondary-button"
                disabled={isBusy}
                onClick={() => onRemoveSelected(index)}
                type="button"
              >
                Убрать
              </button>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}

export default function RecipeFormPage() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const location = useLocation();
  const navigate = useNavigate();
  const [form, setForm] = useState(emptyForm);
  const [categories, setCategories] = useState([]);
  const [tags, setTags] = useState([]);
  const [images, setImages] = useState([]);
  const [selectedFiles, setSelectedFiles] = useState(
    () => location.state?.pendingImages ?? [],
  );
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalErrors, setGeneralErrors] = useState([]);
  const [successMessage, setSuccessMessage] = useState("");
  const [imageError, setImageError] = useState(
    () => location.state?.uploadError ?? "",
  );
  const [ingredientSearch, setIngredientSearch] = useState("");
  const [ingredientResults, setIngredientResults] = useState([]);
  const [ingredientSearchError, setIngredientSearchError] = useState("");
  const [isSearchingIngredients, setIsSearchingIngredients] = useState(false);
  const [ingredientError, setIngredientError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [deletingImageId, setDeletingImageId] = useState(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadForm() {
      setIsLoading(true);
      setLoadError("");

      if (isEditing && !/^[1-9]\d*$/.test(id ?? "")) {
        setLoadError("Неверный идентификатор рецепта.");
        setIsLoading(false);
        return;
      }

      try {
        const [categoryList, tagList] = await Promise.all([
          getCategories({ signal: controller.signal }),
          getTags({ signal: controller.signal }),
        ]);
        let recipe = null;
        if (isEditing) {
          recipe = await getRecipe(id, { signal: controller.signal });
        }

        if (!controller.signal.aborted) {
          setCategories(categoryList);
          setTags(tagList);
          if (recipe) {
            setForm(formFromRecipe(recipe));
            setImages(recipe.images);
          } else {
            setForm(emptyForm());
            setImages([]);
          }
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(
            error.response?.status === 404
              ? "Рецепт не найден."
              : getApiErrorMessage(error),
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    loadForm();
    return () => controller.abort();
  }, [id, isEditing]);

  useEffect(() => {
    const query = ingredientSearch.trim();
    if (!query) {
      setIngredientResults([]);
      setIngredientSearchError("");
      setIsSearchingIngredients(false);
      return undefined;
    }

    const controller = new AbortController();
    setIsSearchingIngredients(true);
    setIngredientSearchError("");
    const timeoutId = window.setTimeout(() => {
      getIngredients(query, { signal: controller.signal })
        .then((response) => {
          if (!controller.signal.aborted) {
            setIngredientResults(response.results);
          }
        })
        .catch((error) => {
          if (!controller.signal.aborted) {
            setIngredientResults([]);
            setIngredientSearchError(getApiErrorMessage(error));
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setIsSearchingIngredients(false);
          }
        });
    }, 400);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [ingredientSearch]);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((currentForm) => ({ ...currentForm, [name]: value }));
    setFieldErrors((currentErrors) => ({ ...currentErrors, [name]: [] }));
    setGeneralErrors([]);
    setSuccessMessage("");
  }

  function toggleTag(tagId) {
    const idValue = String(tagId);
    setForm((currentForm) => ({
      ...currentForm,
      tags: currentForm.tags.includes(idValue)
        ? currentForm.tags.filter((selectedId) => selectedId !== idValue)
        : [...currentForm.tags, idValue],
    }));
    setFieldErrors((currentErrors) => ({ ...currentErrors, tags: [] }));
  }

  function addIngredient(ingredient) {
    if (form.ingredients.some((item) => item.id === ingredient.id)) {
      setIngredientError("Этот ингредиент уже добавлен.");
      return;
    }

    setForm((currentForm) => ({
      ...currentForm,
      ingredients: [
        ...currentForm.ingredients,
        {
          id: ingredient.id,
          name: ingredient.name,
          amount: "1.00",
          unit: "g",
        },
      ],
    }));
    setIngredientSearch("");
    setIngredientError("");
    setFieldErrors((currentErrors) => ({ ...currentErrors, ingredients: [] }));
  }

  function updateIngredient(index, field, value) {
    setForm((currentForm) => ({
      ...currentForm,
      ingredients: currentForm.ingredients.map((ingredient, itemIndex) => (
        itemIndex === index
          ? { ...ingredient, [field]: value }
          : ingredient
      )),
    }));
  }

  function removeIngredient(index) {
    setForm((currentForm) => ({
      ...currentForm,
      ingredients: currentForm.ingredients.filter(
        (_, itemIndex) => itemIndex !== index,
      ),
    }));
  }

  function addStep() {
    setForm((currentForm) => ({
      ...currentForm,
      steps: [...currentForm.steps, { text: "" }],
    }));
  }

  function updateStep(index, text) {
    setForm((currentForm) => ({
      ...currentForm,
      steps: currentForm.steps.map((step, stepIndex) => (
        stepIndex === index ? { ...step, text } : step
      )),
    }));
  }

  function removeStep(index) {
    setForm((currentForm) => ({
      ...currentForm,
      steps: currentForm.steps.filter((_, stepIndex) => stepIndex !== index),
    }));
  }

  function moveStep(index, direction) {
    setForm((currentForm) => {
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= currentForm.steps.length) {
        return currentForm;
      }
      const steps = [...currentForm.steps];
      [steps[index], steps[nextIndex]] = [steps[nextIndex], steps[index]];
      return { ...currentForm, steps };
    });
  }

  function addFiles(event) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    setImageError("");
    if (files.length === 0) {
      return;
    }

    const tooLarge = files.find((file) => file.size > MAX_IMAGE_SIZE);
    if (tooLarge) {
      setImageError(`Файл «${tooLarge.name}» превышает размер 5 МБ.`);
      return;
    }

    if (images.length + selectedFiles.length + files.length > MAX_IMAGES) {
      setImageError(`Можно добавить не более ${MAX_IMAGES} фотографий.`);
      return;
    }

    setSelectedFiles((currentFiles) => [...currentFiles, ...files]);
  }

  function removeSelectedFile(index) {
    const remainingFiles = selectedFiles.filter(
      (_, fileIndex) => fileIndex !== index,
    );
    setSelectedFiles(remainingFiles);
    setImageError("");
    if (location.state?.pendingImages || location.state?.uploadError) {
      navigate(location.pathname, {
        replace: true,
        state: remainingFiles.length
          ? { pendingImages: remainingFiles }
          : null,
      });
    }
  }

  function clearPendingImageState() {
    if (location.state?.pendingImages || location.state?.uploadError) {
      navigate(location.pathname, { replace: true, state: null });
    }
  }

  async function removeExistingImage(imageId) {
    setImageError("");
    setDeletingImageId(imageId);
    try {
      await deleteRecipeImage(id, imageId);
      setImages((currentImages) => (
        currentImages.filter((image) => image.id !== imageId)
      ));
    } catch (error) {
      setImageError(`Не удалось удалить фотографию. ${getApiErrorMessage(error)}`);
    } finally {
      setDeletingImageId(null);
    }
  }

  function validateAmounts() {
    const hasInvalidAmount = form.ingredients.some(
      (ingredient) => !ingredient.amount.trim()
        || !AMOUNT_PATTERN.test(ingredient.amount.trim()),
    );
    if (!hasInvalidAmount) {
      return true;
    }
    setFieldErrors((currentErrors) => ({
      ...currentErrors,
      ingredients: [
        "Укажите количество в десятичном формате (не более двух знаков после точки).",
      ],
    }));
    return false;
  }

  async function uploadSelectedFiles(recipeId, files) {
    for (let index = 0; index < files.length; index += 1) {
      try {
        const response = await uploadRecipeImage(recipeId, files[index]);
        setImages((currentImages) => [...currentImages, response.data]);
      } catch (error) {
        return { index, error };
      }
    }
    return null;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFieldErrors({});
    setGeneralErrors([]);
    setSuccessMessage("");
    setImageError("");

    if (!validateAmounts()) {
      return;
    }

    setIsSaving(true);
    const filesToUpload = [...selectedFiles];
    try {
      const payload = recipePayload(form);
      if (isEditing) {
        const updatedRecipe = await updateRecipe(id, payload);
        setForm(formFromRecipe(updatedRecipe));
        setImages(updatedRecipe.images);
        const uploadFailure = await uploadSelectedFiles(id, filesToUpload);
        if (uploadFailure) {
          const failedFile = filesToUpload[uploadFailure.index];
          const pendingImages = filesToUpload.slice(uploadFailure.index);
          const uploadError = (
            `Рецепт сохранён, но фото «${failedFile.name}» не загружено. ${
              getApiErrorMessage(uploadFailure.error)
            }`
          );
          setSelectedFiles(pendingImages);
          setImageError(uploadError);
          navigate(location.pathname, {
            replace: true,
            state: { pendingImages, uploadError },
          });
          return;
        }
        setSelectedFiles([]);
        clearPendingImageState();
        setSuccessMessage("Рецепт сохранён.");
        return;
      }

      const createdRecipe = await createRecipe(payload);
      if (!createdRecipe.id) {
        setGeneralErrors([
          "Сервер создал рецепт, но не вернул его идентификатор.",
        ]);
        return;
      }

      const uploadFailure = await uploadSelectedFiles(
        createdRecipe.id,
        filesToUpload,
      );
      if (uploadFailure) {
        const failedFile = filesToUpload[uploadFailure.index];
        navigate(`/recipes/${createdRecipe.id}/edit`, {
          replace: true,
          state: {
            pendingImages: filesToUpload.slice(uploadFailure.index),
            uploadError: `Рецепт создан, но фото «${failedFile.name}» не загружено. ${
              getApiErrorMessage(uploadFailure.error)
            }`,
          },
        });
        return;
      }

      navigate(`/recipes/${createdRecipe.id}`, { replace: true });
    } catch (error) {
      const errors = getApiErrors(error);
      setFieldErrors(errors.fieldErrors);
      setGeneralErrors(errors.generalErrors);
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return <StatusMessage>Загружаем форму рецепта…</StatusMessage>;
  }
  if (loadError) {
    return (
      <main className="page">
        <StatusMessage variant="error">{loadError}</StatusMessage>
      </main>
    );
  }

  return (
    <main className="page recipe-form-page">
      <section className="recipe-form-card">
        <header className="page-header">
          <p className="eyebrow">
            {isEditing ? "Управление рецептом" : "Новый рецепт"}
          </p>
          <h1>{isEditing ? "Редактировать рецепт" : "Добавить рецепт"}</h1>
        </header>

        {generalErrors.length > 0 && (
          <ErrorMessages id="recipe-general-errors" messages={generalErrors} />
        )}
        {successMessage && (
          <p className="form-notice" role="status">{successMessage}</p>
        )}

        <form className="recipe-form" onSubmit={handleSubmit}>
          <fieldset
            className="recipe-form-fields"
            disabled={isSaving || deletingImageId !== null}
          >
            <legend className="visually-hidden">Поля рецепта</legend>
            <label className="recipe-form-field" htmlFor="recipe-title">
              Название
              <input
                aria-describedby={fieldErrors.title?.length
                  ? "recipe-title-errors"
                  : undefined}
                aria-invalid={Boolean(fieldErrors.title?.length)}
                id="recipe-title"
                maxLength={200}
                name="title"
                onChange={updateField}
                required
                value={form.title}
              />
            </label>
            <ErrorMessages
              id="recipe-title-errors"
              messages={fieldErrors.title}
            />

            <label className="recipe-form-field" htmlFor="recipe-description">
              Описание
              <textarea
                aria-describedby={fieldErrors.description?.length
                  ? "recipe-description-errors"
                  : undefined}
                aria-invalid={Boolean(fieldErrors.description?.length)}
                id="recipe-description"
                name="description"
                onChange={updateField}
                required
                rows={5}
                value={form.description}
              />
            </label>
            <ErrorMessages
              id="recipe-description-errors"
              messages={fieldErrors.description}
            />

            <label className="recipe-form-field" htmlFor="recipe-category">
              Категория
              <select
                aria-describedby={fieldErrors.category?.length
                  ? "recipe-category-errors"
                  : undefined}
                aria-invalid={Boolean(fieldErrors.category?.length)}
                id="recipe-category"
                name="category"
                onChange={updateField}
                required
                value={form.category}
              >
                <option value="">Выберите категорию</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <ErrorMessages
              id="recipe-category-errors"
              messages={fieldErrors.category}
            />

            <fieldset className="recipe-form-section">
              <legend>Теги</legend>
              {tags.length > 0 ? (
                <div className="recipe-form-tag-list">
                  {tags.map((tag) => (
                    <label className="recipe-form-checkbox" key={tag.id}>
                      <input
                        checked={form.tags.includes(String(tag.id))}
                        onChange={() => toggleTag(tag.id)}
                        type="checkbox"
                      />
                      {tag.name}
                    </label>
                  ))}
                </div>
              ) : (
                <p className="recipe-form-hint">Теги пока не созданы.</p>
              )}
              <ErrorMessages
                id="recipe-tags-errors"
                messages={fieldErrors.tags}
              />
            </fieldset>

            <div className="recipe-form-grid">
              <label className="recipe-form-field" htmlFor="recipe-cooking-time">
                Время приготовления, мин.
                <input
                  aria-describedby={fieldErrors.cooking_time?.length
                    ? "recipe-cooking-time-errors"
                    : undefined}
                  aria-invalid={Boolean(fieldErrors.cooking_time?.length)}
                  id="recipe-cooking-time"
                  min="1"
                  name="cooking_time"
                  onChange={updateField}
                  required
                  step="1"
                  type="number"
                  value={form.cooking_time}
                />
              </label>
              <ErrorMessages
                id="recipe-cooking-time-errors"
                messages={fieldErrors.cooking_time}
              />

              <label className="recipe-form-field" htmlFor="recipe-servings">
                Количество порций
                <input
                  aria-describedby={fieldErrors.servings?.length
                    ? "recipe-servings-errors"
                    : undefined}
                  aria-invalid={Boolean(fieldErrors.servings?.length)}
                  id="recipe-servings"
                  min="1"
                  name="servings"
                  onChange={updateField}
                  required
                  step="1"
                  type="number"
                  value={form.servings}
                />
              </label>
              <ErrorMessages
                id="recipe-servings-errors"
                messages={fieldErrors.servings}
              />
            </div>

            <fieldset className="recipe-form-section">
              <legend>Ингредиенты</legend>
              <label className="recipe-form-field" htmlFor="ingredient-search">
                Найти ингредиент
                <input
                  autoComplete="off"
                  id="ingredient-search"
                  onChange={(event) => setIngredientSearch(event.target.value)}
                  placeholder="Введите название"
                  type="search"
                  value={ingredientSearch}
                />
              </label>
              {isSearchingIngredients && (
                <StatusMessage className="recipe-form-hint" compact>
                  Ищем ингредиенты…
                </StatusMessage>
              )}
              {ingredientSearchError && (
                <StatusMessage
                  className="recipe-form-error"
                  compact
                  variant="error"
                >
                  {ingredientSearchError}
                </StatusMessage>
              )}
              {ingredientResults.length > 0 && (
                <ul className="ingredient-search-results">
                  {ingredientResults.map((ingredient) => {
                    const isAdded = form.ingredients.some(
                      (item) => item.id === ingredient.id,
                    );
                    return (
                      <li key={ingredient.id}>
                        <span>{ingredient.name}</span>
                        <button
                          className="secondary-button"
                          disabled={isAdded}
                          onClick={() => addIngredient(ingredient)}
                          type="button"
                        >
                          {isAdded ? "Добавлен" : "Добавить"}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {ingredientError && (
                <p className="recipe-form-error" role="alert">{ingredientError}</p>
              )}
              {form.ingredients.length > 0 && (
                <div className="recipe-ingredient-list">
                  {form.ingredients.map((ingredient, index) => (
                    <div className="recipe-ingredient-row" key={ingredient.id}>
                      <strong>{ingredient.name}</strong>
                      <label className="recipe-form-field">
                        Количество
                        <input
                          inputMode="decimal"
                          onChange={(event) => updateIngredient(
                            index,
                            "amount",
                            event.target.value,
                          )}
                          required
                          type="text"
                          value={ingredient.amount}
                        />
                      </label>
                      <label className="recipe-form-field">
                        Единица измерения
                        <select
                          onChange={(event) => updateIngredient(
                            index,
                            "unit",
                            event.target.value,
                          )}
                          value={ingredient.unit}
                        >
                          {RECIPE_UNITS.map((unit) => (
                            <option key={unit.value} value={unit.value}>
                              {unit.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        className="secondary-button"
                        onClick={() => removeIngredient(index)}
                        type="button"
                      >
                        Удалить
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <ErrorMessages
                id="recipe-ingredients-errors"
                messages={fieldErrors.ingredients}
              />
            </fieldset>

            <fieldset className="recipe-form-section">
              <legend>Шаги приготовления</legend>
              {form.steps.map((step, index) => (
                <div className="recipe-step-row" key={`step-${index + 1}`}>
                  <label className="recipe-form-field">
                    Шаг {index + 1}
                    <textarea
                      onChange={(event) => updateStep(index, event.target.value)}
                      required
                      rows={3}
                      value={step.text}
                    />
                  </label>
                  <div className="recipe-step-actions">
                    <button
                      aria-label={`Переместить шаг ${index + 1} вверх`}
                      className="secondary-button"
                      disabled={index === 0}
                      onClick={() => moveStep(index, -1)}
                      type="button"
                    >
                      Вверх
                    </button>
                    <button
                      aria-label={`Переместить шаг ${index + 1} вниз`}
                      className="secondary-button"
                      disabled={index === form.steps.length - 1}
                      onClick={() => moveStep(index, 1)}
                      type="button"
                    >
                      Вниз
                    </button>
                    <button
                      className="secondary-button"
                      onClick={() => removeStep(index)}
                      type="button"
                    >
                      Удалить шаг
                    </button>
                  </div>
                </div>
              ))}
              <ErrorMessages
                id="recipe-steps-errors"
                messages={fieldErrors.steps}
              />
              <button className="secondary-button" onClick={addStep} type="button">
                Добавить шаг
              </button>
            </fieldset>

            <RecipeImages
              existingImages={images}
              fieldErrors={fieldErrors}
              imageError={imageError}
              isBusy={isSaving || deletingImageId !== null}
              onAddFiles={addFiles}
              onRemoveExisting={removeExistingImage}
              onRemoveSelected={removeSelectedFile}
              selectedFiles={selectedFiles}
            />
          </fieldset>

          <div className="recipe-form-actions">
            <button
              className="primary-button"
              disabled={isSaving || deletingImageId !== null}
              type="submit"
            >
              {isSaving
                ? "Сохраняем…"
                : isEditing
                  ? "Сохранить рецепт"
                  : "Создать рецепт"}
            </button>
            {isEditing && (
              <Link className="detail-back-link" to={`/recipes/${id}`}>
                К рецепту
              </Link>
            )}
          </div>
        </form>
      </section>
    </main>
  );
}
