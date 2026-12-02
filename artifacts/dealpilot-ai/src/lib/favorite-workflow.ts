import type {
  FavoritePriority,
  FavoriteWorkStatus,
} from "@workspace/api-client-react";

export const favoritePriorities: FavoritePriority[] = [
  "Высокий",
  "Средний",
  "Низкий",
];

export const favoriteWorkStatuses: FavoriteWorkStatus[] = [
  "Изучаю",
  "Готовлю заявку",
  "Подана заявка",
  "Отказались",
];

export interface FavoriteWorkflowMetadata {
  favoritePriority: FavoritePriority;
  favoriteComment: string;
  favoriteWorkStatus: FavoriteWorkStatus;
}

export interface FavoriteWorkflowFilters {
  priority: FavoritePriority | "";
  workStatus: FavoriteWorkStatus | "";
}

export function withFavoriteWorkflowDefaults(
  value?: Partial<FavoriteWorkflowMetadata> | null,
): FavoriteWorkflowMetadata {
  return {
    favoritePriority: value?.favoritePriority ?? "Средний",
    favoriteComment: value?.favoriteComment ?? "",
    favoriteWorkStatus: value?.favoriteWorkStatus ?? "Изучаю",
  };
}

export function matchesFavoriteWorkflowFilters(
  value: Partial<FavoriteWorkflowMetadata>,
  filters: FavoriteWorkflowFilters,
): boolean {
  return (
    (!filters.priority ||
      (value.favoritePriority ?? "Средний") === filters.priority) &&
    (!filters.workStatus ||
      (value.favoriteWorkStatus ?? "Изучаю") === filters.workStatus)
  );
}
