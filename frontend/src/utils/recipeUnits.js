export const RECIPE_UNITS = [
  { value: "g", label: "г" },
  { value: "kg", label: "кг" },
  { value: "ml", label: "мл" },
  { value: "l", label: "л" },
  { value: "pcs", label: "шт" },
  { value: "tbsp", label: "ст. л." },
  { value: "tsp", label: "ч. л." },
  { value: "pinch", label: "щепотка" },
  { value: "to_taste", label: "по вкусу" },
];

export const UNIT_LABELS = Object.fromEntries(
  RECIPE_UNITS.map(({ value, label }) => [value, label]),
);

export function formatRecipeAmount(amount) {
  const numericAmount = Number(amount);
  return Number.isFinite(numericAmount)
    ? String(numericAmount)
    : String(amount);
}
