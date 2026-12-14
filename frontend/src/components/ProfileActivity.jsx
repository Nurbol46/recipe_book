import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getProfileActivity } from "../api/profile.js";
import { mediaUrlPath } from "../utils/mediaUrl.js";

const TABS = [
  { id: "favorites", label: "Избранное", empty: "В избранном пока пусто." },
  { id: "ratings", label: "Мои оценки", empty: "Вы ещё не оценивали рецепты." },
  { id: "comments", label: "Мои комментарии", empty: "Комментариев пока нет." },
];

function RecipeActivityItem({ item, type }) {
  const recipe = item.recipe;
  const imagePath = mediaUrlPath(recipe.main_image);

  return (
    <article className="profile-activity-recipe">
      {imagePath ? (
        <img src={imagePath} alt="" />
      ) : (
        <div className="profile-activity-image-placeholder" aria-hidden="true">
          Рецепт
        </div>
      )}
      <div>
        <Link to={`/recipes/${recipe.id}`}>{recipe.title}</Link>
        <p>{recipe.cooking_time} мин. · {recipe.servings} порц.</p>
        {type === "ratings" && (
          <p className="profile-activity-rating">Ваша оценка: {item.value}/5</p>
        )}
      </div>
    </article>
  );
}

function CommentActivityItem({ item }) {
  return (
    <article className="profile-activity-comment">
      <div className="profile-activity-comment-heading">
        <Link to={`/recipes/${item.recipe.id}`}>{item.recipe.title}</Link>
        <time dateTime={item.created_at}>
          {new Date(item.created_at).toLocaleDateString("ru-RU")}
        </time>
      </div>
      <p>{item.text}</p>
    </article>
  );
}

export default function ProfileActivity() {
  const [activeTab, setActiveTab] = useState("favorites");
  const [page, setPage] = useState(1);
  const [activity, setActivity] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const activeTabInfo = TABS.find((tab) => tab.id === activeTab);
  const pageSize = 12;
  const totalPages = Math.max(
    1,
    Math.ceil((activity?.count ?? 0) / pageSize),
  );

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setErrorMessage("");

    getProfileActivity(activeTab, page, { signal: controller.signal })
      .then((response) => {
        if (!controller.signal.aborted) {
          setActivity(response);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setActivity(null);
          setErrorMessage("Не удалось загрузить активность.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [activeTab, page]);

  function selectTab(tab) {
    setActiveTab(tab);
    setPage(1);
    setActivity(null);
    setIsLoading(true);
  }

  return (
    <section className="profile-activity" aria-labelledby="profile-activity-title">
      <div className="profile-activity-header">
        <div>
          <p className="eyebrow">История</p>
          <h2 id="profile-activity-title">Моя активность</h2>
        </div>
        {!isLoading && !errorMessage && activity && (
          <p className="profile-activity-count">
            Всего: {activity.count}
          </p>
        )}
      </div>

      <div className="profile-activity-tabs" role="tablist" aria-label="Моя активность">
        {TABS.map((tab) => (
          <button
            aria-controls="profile-activity-panel"
            aria-selected={activeTab === tab.id}
            id={`profile-activity-tab-${tab.id}`}
            key={tab.id}
            onClick={() => selectTab(tab.id)}
            role="tab"
            type="button"
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div
        aria-labelledby={`profile-activity-tab-${activeTab}`}
        className="profile-activity-panel"
        id="profile-activity-panel"
        role="tabpanel"
        tabIndex={0}
      >
        {errorMessage ? (
          <p className="profile-activity-message error-message" role="alert">
            {errorMessage}
          </p>
        ) : isLoading || !activity ? (
          <p className="profile-activity-message" role="status">
            Загружаем…
          </p>
        ) : activity?.results.length === 0 ? (
          <p className="profile-activity-message">{activeTabInfo.empty}</p>
        ) : (
          <div className="profile-activity-list">
            {activity.results.map((item) => (
              activeTab === "comments" ? (
                <CommentActivityItem item={item} key={item.id} />
              ) : (
                <RecipeActivityItem
                  item={item}
                  key={item.id}
                  type={activeTab}
                />
              )
            ))}
          </div>
        )}
      </div>

      {!isLoading && !errorMessage && activity?.count > 0 && (
        <nav className="profile-activity-pagination" aria-label="Страницы активности">
          <button
            disabled={!activity.previous}
            onClick={() => setPage((currentPage) => currentPage - 1)}
            type="button"
          >
            Назад
          </button>
          <span>Страница {page} из {totalPages}</span>
          <button
            disabled={!activity.next}
            onClick={() => setPage((currentPage) => currentPage + 1)}
            type="button"
          >
            Далее
          </button>
        </nav>
      )}
    </section>
  );
}
