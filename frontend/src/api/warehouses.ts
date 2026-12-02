const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (!response.ok) {
    let message = `Ошибка сервера: ${response.status}`;

    try {
      const data = await response.json();
      if (Array.isArray(data.message)) {
        message = data.message.join(', ');
      } else if (typeof data.message === 'string') {
        message = data.message;
      }
    } catch {
      // Сервер вернул не JSON.
    }

    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export interface Warehouse {
  id: string;
  name: string;
  description: string | null;
  location: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WarehousePayload {
  name: string;
  description?: string | null;
  location?: string | null;
  isActive?: boolean;
}

export const warehousesApi = {
  getAll: () =>
    request<Warehouse[]>('/api/warehouses'),

  getById: (id: string) =>
    request<Warehouse>(`/api/warehouses/${id}`),

  create: (data: WarehousePayload) =>
    request<Warehouse>('/api/warehouses', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: Partial<WarehousePayload>) =>
    request<Warehouse>(`/api/warehouses/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
};