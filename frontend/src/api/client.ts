
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export interface Department {
  id: string;
  name: string;
  description: string | null;
  managerEmployeeId: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DepartmentPayload {
  name: string;
  description?: string | null;
  isActive?: boolean;
}

export interface Employee {
  id: string;
  personnelNumber: string;
  fullName: string;
  position: string;
  departmentId: string;
  userId: string | null;
  isActive: boolean;
  department: Department;
  user?: {
    id: string;
    email: string;
    fullName: string;
    isActive: boolean;
  } | null;
}

export interface EmployeePayload {
  personnelNumber: string;
  fullName: string;
  position: string;
  departmentId: string;
  isActive?: boolean;
}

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
      } else if (typeof data.error === 'string') {
        message = data.error;
      }
    } catch {
      // Сервер вернул ответ не в формате JSON.
    }

    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export const departmentsApi = {
  getAll: () => request<Department[]>('/api/departments'),

  create: (data: DepartmentPayload) =>
    request<Department>('/api/departments', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: Partial<DepartmentPayload>) =>
    request<Department>(`/api/departments/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deactivate: (id: string) =>
    request<Department>(`/api/departments/${id}`, {
      method: 'DELETE',
    }),
};

export const employeesApi = {
  getAll: () => request<Employee[]>('/api/employees'),

  create: (data: EmployeePayload) =>
    request<Employee>('/api/employees', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: Partial<EmployeePayload>) =>
    request<Employee>(`/api/employees/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deactivate: (id: string) =>
    request<Employee>(`/api/employees/${id}`, {
      method: 'DELETE',
    }),
};
