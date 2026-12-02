import assert from "node:assert/strict";
import test from "node:test";
import {
  matchesFavoriteWorkflowFilters,
  withFavoriteWorkflowDefaults,
} from "./favorite-workflow.ts";

test("favorite metadata has stable defaults for existing saved purchases", () => {
  assert.deepEqual(withFavoriteWorkflowDefaults(), {
    favoritePriority: "Средний",
    favoriteComment: "",
    favoriteWorkStatus: "Изучаю",
  });
  assert.deepEqual(
    withFavoriteWorkflowDefaults({
      favoritePriority: "Высокий",
      favoriteComment: "Проверить сроки",
      favoriteWorkStatus: "Готовлю заявку",
    }),
    {
      favoritePriority: "Высокий",
      favoriteComment: "Проверить сроки",
      favoriteWorkStatus: "Готовлю заявку",
    },
  );
});

test("favorite filters match priority and work status independently and together", () => {
  const saved = {
    favoritePriority: "Высокий" as const,
    favoriteComment: "Проверить условия",
    favoriteWorkStatus: "Готовлю заявку" as const,
  };

  assert.equal(
    matchesFavoriteWorkflowFilters(saved, { priority: "Высокий", workStatus: "" }),
    true,
  );
  assert.equal(
    matchesFavoriteWorkflowFilters(saved, { priority: "", workStatus: "Готовлю заявку" }),
    true,
  );
  assert.equal(
    matchesFavoriteWorkflowFilters(saved, {
      priority: "Высокий",
      workStatus: "Готовлю заявку",
    }),
    true,
  );
  assert.equal(
    matchesFavoriteWorkflowFilters(saved, {
      priority: "Низкий",
      workStatus: "Готовлю заявку",
    }),
    false,
  );
  assert.equal(
    matchesFavoriteWorkflowFilters(saved, {
      priority: "Высокий",
      workStatus: "Отказались",
    }),
    false,
  );
  assert.equal(
    matchesFavoriteWorkflowFilters({}, { priority: "Средний", workStatus: "Изучаю" }),
    true,
  );
});
