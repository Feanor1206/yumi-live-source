function apiOrigin(): string {
  return (process.env.NEXT_PUBLIC_API_BASE ?? '').replace(/\/+$/, '');
}

export function developmentGateway(): string {
  return apiOrigin() || 'http://127.0.0.1:8080';
}

export function serviceBase(service: string): string {
  return `${apiOrigin()}/api/${service}`;
}
