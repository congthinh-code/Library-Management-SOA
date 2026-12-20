// Frontend gọi trực tiếp Auth và Reader Service
export const AUTH_API_URL = 'http://localhost:3001/api/v1';
export const READER_API_URL = 'http://localhost:3003/api/v1';

// Catalog và Reporting sử dụng proxy local
export const CATALOG_API_URL = '/catalog-api';
export const REPORTING_API_URL = '/reporting-api';

// Circulation gọi thông qua API Gateway
export const CIRCULATION_API_URL =
  'http://localhost:3000/api/v1/circulation';
