// Paging helpers for list endpoints: page starts at 1, pageSize defaults to 24, max 100.
export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export function paging(query: { page?: number; pageSize?: number }) {
  const page = query.page ?? 1;
  const pageSize = Math.min(query.pageSize ?? 24, 100);
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}
