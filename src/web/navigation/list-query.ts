type ListQueryValue = string | number | null | undefined;

export const toListQueryString = (parameters: Readonly<Record<string, ListQueryValue>>): string => {
  const query = Object.entries(parameters)
    .filter(([, value]) => value !== null && value !== undefined && value !== "")
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join("&");
  return query ? `?${query}` : "";
};

export const parseListQueryString = (queryString: string): Record<string, string> => {
  const search = new URLSearchParams(queryString.startsWith("?") ? queryString.slice(1) : queryString);
  return Object.fromEntries(search.entries());
};
