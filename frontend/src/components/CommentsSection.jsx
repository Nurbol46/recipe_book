import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { parseApiErrors } from "../api/apiErrors.js";
import {
  createRecipeComment,
  deleteComment,
  getRecipeComments,
  updateComment,
} from "../api/interactions.js";
import ErrorMessages from "./ErrorMessages.jsx";
import StatusMessage from "./StatusMessage.jsx";
import { useAuth } from "../context/AuthContext.jsx";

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
      generalErrors: ["У вас нет прав для этого действия."],
    };
  }
  return parseApiErrors(error);
}

function CommentItem({
  comment,
  currentUser,
  onDelete,
  onEdit,
  pending,
}) {
  const canEdit = currentUser?.id === comment.user?.id;
  const canDelete = canEdit || currentUser?.is_staff;
  const [isEditing, setIsEditing] = useState(false);
  const [text, setText] = useState(comment.text);
  const [editErrors, setEditErrors] = useState({
    fieldErrors: {},
    generalErrors: [],
  });

  async function handleSave(event) {
    event.preventDefault();
    const updatedText = text.trim();
    if (!updatedText) {
      setEditErrors({
        fieldErrors: { text: ["Введите текст комментария."] },
        generalErrors: [],
      });
      return;
    }

    try {
      await onEdit(comment.id, updatedText);
      setIsEditing(false);
      setEditErrors({ fieldErrors: {}, generalErrors: [] });
    } catch (error) {
      setEditErrors(getApiErrors(error));
    }
  }

  return (
    <li className="comment-item">
      <header className="comment-header">
        <strong>{comment.user?.username ?? "Пользователь"}</strong>
        <time dateTime={comment.created_at}>
          {new Date(comment.created_at).toLocaleString("ru-RU")}
        </time>
      </header>

      {isEditing ? (
        <form className="comment-edit-form" onSubmit={handleSave}>
          <label className="visually-hidden" htmlFor={`comment-edit-${comment.id}`}>
            Текст комментария
          </label>
          <textarea
            id={`comment-edit-${comment.id}`}
            maxLength={2000}
            onChange={(event) => setText(event.target.value)}
            value={text}
          />
          <ErrorMessages
            id={`comment-edit-${comment.id}-errors`}
            messages={editErrors.fieldErrors.text}
          />
          <ErrorMessages
            id={`comment-edit-${comment.id}-general-errors`}
            messages={editErrors.generalErrors}
          />
          <div className="comment-actions">
            <button
              className="primary-button"
              disabled={pending}
              type="submit"
            >
              Сохранить
            </button>
            <button
              className="secondary-button"
              disabled={pending}
              onClick={() => {
                setIsEditing(false);
                setText(comment.text);
                setEditErrors({ fieldErrors: {}, generalErrors: [] });
              }}
              type="button"
            >
              Отмена
            </button>
          </div>
        </form>
      ) : (
        <p className="comment-text">{comment.text}</p>
      )}

      {(canEdit || canDelete) && !isEditing && (
        <div className="comment-actions">
          {canEdit && (
            <button
              className="secondary-button"
              disabled={pending}
              onClick={() => {
                setText(comment.text);
                setEditErrors({ fieldErrors: {}, generalErrors: [] });
                setIsEditing(true);
              }}
              type="button"
            >
              Редактировать
            </button>
          )}
          {canDelete && (
            <button
              className="secondary-button"
              disabled={pending}
              onClick={() => onDelete(comment.id)}
              type="button"
            >
              Удалить
            </button>
          )}
        </div>
      )}
    </li>
  );
}

export default function CommentsSection({ recipeId }) {
  const { user, isLoading: authLoading } = useAuth();
  const [comments, setComments] = useState([]);
  const [count, setCount] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);
  const [page, setPage] = useState(1);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [commentText, setCommentText] = useState("");
  const [formErrors, setFormErrors] = useState({
    fieldErrors: {},
    generalErrors: [],
  });
  const [actionError, setActionError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [pendingCommentId, setPendingCommentId] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setLoadError("");

    async function loadComments() {
      try {
        const data = await getRecipeComments(recipeId, page, {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setComments(data.results);
          setCount(data.count);
          setHasNext(Boolean(data.next));
          setHasPrevious(Boolean(data.previous));
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(getApiErrors(error).generalErrors.join(" "));
          setComments([]);
          setCount(0);
          setHasNext(false);
          setHasPrevious(false);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    loadComments();
    return () => controller.abort();
  }, [recipeId, page, reloadVersion]);

  async function handleCreate(event) {
    event.preventDefault();
    const text = commentText.trim();
    setFormErrors({ fieldErrors: {}, generalErrors: [] });
    if (!text) {
      setFormErrors({
        fieldErrors: { text: ["Введите текст комментария."] },
        generalErrors: [],
      });
      return;
    }

    setSubmitting(true);
    try {
      await createRecipeComment(recipeId, text);
      setCommentText("");
      setPage(1);
      setReloadVersion((version) => version + 1);
    } catch (error) {
      setFormErrors(getApiErrors(error));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEdit(commentId, text) {
    setActionError("");
    setPendingCommentId(commentId);
    try {
      await updateComment(commentId, text);
      setReloadVersion((version) => version + 1);
    } finally {
      setPendingCommentId(null);
    }
  }

  async function handleDelete(commentId) {
    setActionError("");
    setPendingCommentId(commentId);
    try {
      await deleteComment(commentId);
      if (comments.length === 1 && page > 1) {
        setPage((currentPage) => currentPage - 1);
      } else {
        setReloadVersion((version) => version + 1);
      }
    } catch (error) {
      setActionError(getApiErrors(error).generalErrors.join(" "));
    } finally {
      setPendingCommentId(null);
    }
  }

  return (
    <section className="recipe-detail-section comments-section" aria-labelledby="comments-heading">
      <h2 id="comments-heading">Комментарии ({count})</h2>

      {isLoading && (
        <StatusMessage compact>Загружаем комментарии…</StatusMessage>
      )}
      {loadError && (
        <StatusMessage compact variant="error">{loadError}</StatusMessage>
      )}
      {actionError && (
        <StatusMessage compact variant="error">{actionError}</StatusMessage>
      )}

      {!isLoading && !loadError && (
        comments.length > 0 ? (
          <ul className="comments-list">
            {comments.map((comment) => (
              <CommentItem
                comment={comment}
                currentUser={user}
                key={comment.id}
                onDelete={handleDelete}
                onEdit={handleEdit}
                pending={pendingCommentId !== null}
              />
            ))}
          </ul>
        ) : (
          <p className="interaction-hint">Пока нет комментариев.</p>
        )
      )}

      {!isLoading && !loadError && (hasPrevious || hasNext) && (
        <nav className="comment-pagination" aria-label="Страницы комментариев">
          <button
            className="secondary-button"
            disabled={!hasPrevious}
            onClick={() => setPage((currentPage) => currentPage - 1)}
            type="button"
          >
            Назад
          </button>
          <span>Страница {page}</span>
          <button
            className="secondary-button"
            disabled={!hasNext}
            onClick={() => setPage((currentPage) => currentPage + 1)}
            type="button"
          >
            Далее
          </button>
        </nav>
      )}

      {authLoading ? (
        <p className="interaction-hint">Проверяем вход…</p>
      ) : user ? (
        <form className="comment-form" onSubmit={handleCreate}>
          <label htmlFor="new-comment">Оставить комментарий</label>
          <textarea
            id="new-comment"
            maxLength={2000}
            onChange={(event) => setCommentText(event.target.value)}
            value={commentText}
          />
          <ErrorMessages
            id="new-comment-errors"
            messages={formErrors.fieldErrors.text}
          />
          <ErrorMessages
            id="new-comment-general-errors"
            messages={formErrors.generalErrors}
          />
          <button className="primary-button" disabled={submitting} type="submit">
            Отправить
          </button>
        </form>
      ) : (
        <p className="interaction-hint">
          <Link to="/login">Войдите, чтобы оставить комментарий.</Link>
        </p>
      )}
    </section>
  );
}
