import { useEffect, useState } from "react";
import type {
  FavoritePriority,
  FavoriteWorkStatus,
} from "@workspace/api-client-react";
import {
  favoritePriorities,
  favoriteWorkStatuses,
} from "@/lib/favorite-workflow";

export function FavoriteWorkflowEditor({
  id,
  title,
  favoritePriority,
  favoriteWorkStatus,
  favoriteComment,
  pending,
  onPriorityChange,
  onWorkStatusChange,
  onCommentSave,
}: {
  id: string;
  title: string;
  favoritePriority: FavoritePriority;
  favoriteWorkStatus: FavoriteWorkStatus;
  favoriteComment: string;
  pending: boolean;
  onPriorityChange: (value: FavoritePriority) => void;
  onWorkStatusChange: (value: FavoriteWorkStatus) => void;
  onCommentSave: (value: string) => void;
}) {
  const [commentDraft, setCommentDraft] = useState(favoriteComment);
  useEffect(() => setCommentDraft(favoriteComment), [favoriteComment]);

  const commentIsDirty = commentDraft !== favoriteComment;

  return (
    <div
      className="favorite-workflow-editor"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
      data-testid={`favorite-workflow-${id}`}
    >
      <div className="favorite-workflow-selects">
        <label>
          <span>Приоритет</span>
          <select
            aria-label={`Приоритет закупки: ${title}`}
            value={favoritePriority}
            onChange={(event) =>
              onPriorityChange(event.target.value as FavoritePriority)
            }
            disabled={pending}
            data-testid={`favorite-priority-${id}`}
          >
            {favoritePriorities.map((priority) => (
              <option key={priority} value={priority}>
                {priority}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Статус работы</span>
          <select
            aria-label={`Статус работы: ${title}`}
            value={favoriteWorkStatus}
            onChange={(event) =>
              onWorkStatusChange(event.target.value as FavoriteWorkStatus)
            }
            disabled={pending}
            data-testid={`favorite-work-status-${id}`}
          >
            {favoriteWorkStatuses.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="favorite-comment-editor">
        <textarea
          aria-label={`Комментарий к закупке: ${title}`}
          value={commentDraft}
          onChange={(event) => setCommentDraft(event.target.value)}
          maxLength={2000}
          rows={2}
          placeholder="Добавьте свой комментарий…"
          data-testid={`favorite-comment-${id}`}
        />
        <button
          type="button"
          className="favorite-comment-save"
          onClick={() => onCommentSave(commentDraft)}
          disabled={pending || !commentIsDirty}
          data-testid={`favorite-comment-save-${id}`}
        >
          {commentIsDirty ? "Сохранить" : "Сохранено"}
        </button>
      </div>
    </div>
  );
}
