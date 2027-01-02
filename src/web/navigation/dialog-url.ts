export function dialogNameFromSearch(search: string): string | null {
  return new URLSearchParams(search).get("dialog");
}

export function searchWithDialog(search: string, dialogName: string | null): string {
  const parameters = new URLSearchParams(search);
  if (dialogName === null) parameters.delete("dialog");
  else parameters.set("dialog", dialogName);
  const text = parameters.toString();
  return text ? `?${text}` : "";
}
