---
name: Procurement fit policy
description: The user's distinction between admission and a relevance score.
---

Закупки с критическим несоответствием должны показывать «Не подходит», а не искусственный процент. Регион и известный непересекающийся бюджет — условия отказа, но не доказательства соответствия деятельности компании. Частичное пересечение и неизвестная стоимость требуют проверки, а не автоматического отказа. Конкретное совпадение продукции или услуг обязательно; другая отрасль также не допускается.

**Why:** The user reported unrelated furniture, medical and IT purchases receiving apparent relevance from region or budget alone and explicitly requested a two-stage system to prevent those false positives.

**How to apply:** Any future scoring change must retain rejection independent of weights, explain failed and passed criteria, and distinguish suitable purchases from rejected ones in filtering. Do not restore small numeric scores for rejected purchases.

Диагностика должна использовать фактически сохранённые ограничения профиля. Нельзя расширять регионы, бюджет или ассортимент ради повышения оценок. Русские словоформы должны распознаваться, но это не разрешение автоматически подменять товарные группы синонимами или отбрасывать уточняющие слова в фразах.

**Why:** The user explicitly requested investigation of false furniture rejections without changing company restrictions.

**How to apply:** Separate incorrect text matching from justified hard-constraint failures; demonstrate positive cases with clearly labeled synthetic test fixtures rather than edits to the saved company or demo records.

Бюджетный допуск определяется пересечением диапазонов, а не обязательным полным вхождением закупки в диапазон компании. Полное попадание — «Бюджет подходит»; частичное — «Частичное соответствие — требуется проверка»; отсутствие пересечения — «Бюджет не подходит»; неизвестная стоимость — «Бюджет неизвестен». Точная цена проверяется по обеим границам компании.

**Why:** The user explicitly changed the policy after a furniture procurement with a partially overlapping budget was rejected. They also required that overlap never be presented as proof of a feasible contract price.

**How to apply:** Do not restore full-containment rejection or invent missing prices. Partial and unknown budgets remain unconfirmed and visibly require review; they do not award scoring points or override unrelated product, industry, region or exclusion failures.
