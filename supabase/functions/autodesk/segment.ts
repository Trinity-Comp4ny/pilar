export function segment(value: unknown) {
  if (
    typeof value !== "string" ||
    !value ||
    value.length > 1024 ||
    /[/\\?#]/.test(value) ||
    value === "." ||
    value === ".."
  )
    throw new Error("id");
  return encodeURIComponent(value);
}
