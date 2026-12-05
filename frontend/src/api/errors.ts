import type { Product } from './types';

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: Array<{
    productId: string;
    productName: string;
    requested: number;
    available: number;
  }>;
  readonly currentProduct?: Product;

  constructor(
    status: number,
    message: string,
    options: {
      code?: string;
      details?: ApiError['details'];
      currentProduct?: Product;
    } = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = options.code;
    this.details = options.details;
    this.currentProduct = options.currentProduct;
  }
}
