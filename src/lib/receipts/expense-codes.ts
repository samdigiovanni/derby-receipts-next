export const EXPENSE_CODE_OPTIONS = [
  { code: "102", label: "Airfares" },
  { code: "107", label: "Taxi" },
  { code: "112", label: "Work Meal" },
  { code: "119", label: "Park / Gas / Tolls" },
  { code: "101", label: "Car Rental" },
  { code: "130", label: "Lunch" },
  { code: "138", label: "Craft Service" },
  { code: "180", label: "Prop Rental" },
  { code: "181", label: "Prop Purchase" },
  { code: "183", label: "Props / Dressing" },
  { code: "184", label: "Props / Dressing" },
  { code: "204", label: "Prod. Supplies" },
] as const;

export type ExpenseCode = (typeof EXPENSE_CODE_OPTIONS)[number]["code"];

const expenseLabelByCode = new Map<string, string>(
  EXPENSE_CODE_OPTIONS.map((option) => [option.code, option.label]),
);

export function isValidExpenseCode(code: string): code is ExpenseCode {
  return expenseLabelByCode.has(code);
}

export function getExpenseLabelForCode(code: string) {
  return expenseLabelByCode.get(code) ?? null;
}

export function getExpenseDisplayLabel(code: string) {
  const label = getExpenseLabelForCode(code);
  return label ? `${label} (${code})` : code;
}
