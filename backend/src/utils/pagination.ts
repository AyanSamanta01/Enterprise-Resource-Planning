export interface PaginationParams {
  page: number;
  limit: number;
  skip: number;
  sortBy: string;
  order: 'asc' | 'desc';
}

export function buildPaginationMeta(page: number, limit: number, total: number) {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}
