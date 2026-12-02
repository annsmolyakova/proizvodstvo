
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

// ============================================================
// ПОДРАЗДЕЛЕНИЯ
// ============================================================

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

// ============================================================
// СОТРУДНИКИ
// ============================================================

export interface Employee {
  id: string;
  personnelNumber: string;
  fullName: string;
  position: string;
  departmentId: string;
  userId: string | null;
  isActive: boolean;
  department?: Department;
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
}

export interface EmployeeUpdatePayload {
  personnelNumber?: string;
  fullName?: string;
  position?: string;
  departmentId?: string;
  isActive?: boolean;
  userId?: string | null;
}

// ============================================================
// ОБОРУДОВАНИЕ
// ============================================================

export type EquipmentStatus =
  | 'AVAILABLE'
  | 'IN_USE'
  | 'MAINTENANCE'
  | 'DECOMMISSIONED';

export interface Equipment {
  id: string;
  inventoryNumber: string;
  name: string;
  type: string;
  departmentId: string;
  status: EquipmentStatus;
  commissionedAt: string | null;
  createdAt?: string;
  updatedAt?: string;
  department?: Department;
  _count?: {
    productionOperations: number;
    maintenance: number;
  };
}

export interface EquipmentPayload {
  inventoryNumber: string;
  name: string;
  type: string;
  departmentId: string;
  status?: EquipmentStatus;
  commissionedAt?: string | null;
}

export interface EquipmentUpdatePayload {
  inventoryNumber?: string;
  name?: string;
  type?: string;
  departmentId?: string;
  status?: EquipmentStatus;
  commissionedAt?: string | null;
}

// ============================================================
// МАТЕРИАЛЫ
// ============================================================

export interface Material {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  unit: string;
  minimumStock: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface MaterialPayload {
  sku: string;
  name: string;
  description?: string | null;
  unit: string;
  minimumStock?: number;
  isActive?: boolean;
}

export interface MaterialUpdatePayload {
  sku?: string;
  name?: string;
  description?: string | null;
  unit?: string;
  minimumStock?: number;
  isActive?: boolean;
}

// ============================================================
// СКЛАДЫ
// ============================================================

export interface Warehouse {
  id: string;
  name: string;
  location: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: {
    balances: number;
    transactions: number;
  };
}

export interface WarehousePayload {
  name: string;
  location?: string | null;
}

export interface WarehouseUpdatePayload {
  name?: string;
  location?: string | null;
}

// ============================================================
// ПРОДУКЦИЯ
// ============================================================

export interface ProductOperation {
  id: string;
  productId: string;
  sequenceNumber: number;
  name: string;
  description: string | null;
  durationMinutes: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  unit: string;
  isActive: boolean;
  operations?: ProductOperation[];
  createdAt?: string;
  updatedAt?: string;
  _count?: {
    operations: number;
    productionOrders?: number;
  };
}

export interface ProductPayload {
  sku: string;
  name: string;
  description?: string | null;
  unit: string;
  isActive?: boolean;
}

export interface ProductUpdatePayload {
  sku?: string;
  name?: string;
  description?: string | null;
  unit?: string;
  isActive?: boolean;
}

export interface ProductOperationPayload {
  sequenceNumber: number;
  name: string;
  description?: string | null;
  durationMinutes: number;
}

export interface ProductOperationUpdatePayload {
  sequenceNumber?: number;
  name?: string;
  description?: string | null;
  durationMinutes?: number;
}

// ============================================================
// ОБЩАЯ HTTP-ФУНКЦИЯ
// ============================================================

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
      // Ответ сервера не является JSON.
    }

    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

// ============================================================
// API ПОДРАЗДЕЛЕНИЙ
// ============================================================

export const departmentsApi = {
  getAll: () =>
    request<Department[]>('/api/departments'),

  getById: (id: string) =>
    request<Department>(`/api/departments/${id}`),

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

// ============================================================
// API СОТРУДНИКОВ
// ============================================================

export const employeesApi = {
  getAll: (params?: {
    departmentId?: string;
    isActive?: boolean;
  }) => {
    const searchParams = new URLSearchParams();

    if (params?.departmentId) {
      searchParams.set('departmentId', params.departmentId);
    }

    if (params?.isActive !== undefined) {
      searchParams.set('isActive', String(params.isActive));
    }

    const query = searchParams.toString();

    return request<Employee[]>(
      `/api/employees${query ? `?${query}` : ''}`,
    );
  },

  getById: (id: string) =>
    request<Employee>(`/api/employees/${id}`),

  create: (data: EmployeePayload) =>
    request<Employee>('/api/employees', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: EmployeeUpdatePayload) =>
    request<Employee>(`/api/employees/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deactivate: (id: string) =>
    request<Employee>(`/api/employees/${id}`, {
      method: 'DELETE',
    }),

  reactivate: (id: string) =>
    request<Employee>(`/api/employees/${id}`, {
      method: 'PUT',
      body: JSON.stringify({
        isActive: true,
      }),
    }),
};

// ============================================================
// API ОБОРУДОВАНИЯ
// ============================================================

export const equipmentApi = {
  getAll: (params?: {
    departmentId?: string;
    status?: EquipmentStatus;
  }) => {
    const searchParams = new URLSearchParams();

    if (params?.departmentId) {
      searchParams.set('departmentId', params.departmentId);
    }

    if (params?.status) {
      searchParams.set('status', params.status);
    }

    const query = searchParams.toString();

    return request<Equipment[]>(
      `/api/equipment${query ? `?${query}` : ''}`,
    );
  },

  getById: (id: string) =>
    request<Equipment>(`/api/equipment/${id}`),

  create: (data: EquipmentPayload) =>
    request<Equipment>('/api/equipment', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: EquipmentUpdatePayload) =>
    request<Equipment>(`/api/equipment/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deactivate: (id: string) =>
    request<Equipment>(`/api/equipment/${id}`, {
      method: 'DELETE',
    }),
};

// ============================================================
// API МАТЕРИАЛОВ
// ============================================================

export const materialsApi = {
  getAll: () =>
    request<Material[]>('/api/materials'),

  getById: (id: string) =>
    request<Material>(`/api/materials/${id}`),

  create: (data: MaterialPayload) =>
    request<Material>('/api/materials', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: MaterialUpdatePayload) =>
    request<Material>(`/api/materials/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deactivate: (id: string) =>
    request<Material>(`/api/materials/${id}`, {
      method: 'DELETE',
    }),
};

// ============================================================
// API СКЛАДОВ
// ============================================================

export const warehousesApi = {
  getAll: (params?: { isActive?: boolean }) => {
    const searchParams = new URLSearchParams();

    if (params?.isActive !== undefined) {
      searchParams.set('isActive', String(params.isActive));
    }

    const query = searchParams.toString();

    return request<Warehouse[]>(
      `/api/warehouses${query ? `?${query}` : ''}`,
    );
  },

  getById: (id: string) =>
    request<Warehouse>(`/api/warehouses/${id}`),

  create: (data: WarehousePayload) =>
    request<Warehouse>('/api/warehouses', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: WarehouseUpdatePayload) =>
    request<Warehouse>(`/api/warehouses/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deactivate: (id: string) =>
    request<Warehouse>(`/api/warehouses/${id}`, {
      method: 'DELETE',
    }),
};

// ============================================================
// API ПРОДУКЦИИ
// ============================================================

export const productsApi = {
  getAll: () =>
    request<Product[]>('/api/products'),

  getById: (id: string) =>
    request<Product>(`/api/products/${id}`),

  create: (data: ProductPayload) =>
    request<Product>('/api/products', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: ProductUpdatePayload) =>
    request<Product>(`/api/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deactivate: (id: string) =>
    request<Product>(`/api/products/${id}`, {
      method: 'DELETE',
    }),
};

// ============================================================
// API ТЕХНОЛОГИЧЕСКИХ ОПЕРАЦИЙ ПРОДУКЦИИ
// ============================================================

export const productOperationsApi = {
  getAll: (productId: string) =>
    request<ProductOperation[]>(
      `/api/product-operations/product/${productId}`,
    ),

  getById: (id: string) =>
    request<ProductOperation>(`/api/product-operations/${id}`),

  create: (productId: string, data: ProductOperationPayload) =>
    request<ProductOperation>(
      `/api/product-operations/product/${productId}`,
      {
        method: 'POST',
        body: JSON.stringify(data),
      },
    ),

  update: (id: string, data: ProductOperationUpdatePayload) =>
    request<ProductOperation>(`/api/product-operations/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  remove: (id: string) =>
    request<void>(`/api/product-operations/${id}`, {
      method: 'DELETE',
    }),
};
