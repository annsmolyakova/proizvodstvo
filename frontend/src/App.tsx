import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';

import {
  departmentsApi,
  employeesApi,
  equipmentApi,
  materialsApi,
  type Department,
  type Employee,
  type Equipment,
  type EquipmentStatus,
  type Material,
  type MaterialPayload,
} from './api/client';

import './App.css';

import ProductsSection from './ProductsSection';
import ProductionOrdersSection from './ProductionOrdersSection';
import ProductionOperationsSection from './ProductionOperationsSection';
import QualitySection from './QualitySection';
import MaintenanceSection from './MaintenanceSection';

// ============================================================
// ТИПЫ ИНТЕРФЕЙСА
// ============================================================

type MenuItem = {
  title: string;
  icon: string;
  section: string;
};

type DepartmentForm = {
  name: string;
  description: string;
  isActive: boolean;
};

type EmployeeForm = {
  personnelNumber: string;
  fullName: string;
  position: string;
  departmentId: string;
  isActive: boolean;
};

type EquipmentForm = {
  inventoryNumber: string;
  name: string;
  type: string;
  departmentId: string;
  status: EquipmentStatus;
  commissionedAt: string;
};

type MaterialForm = {
  sku: string;
  name: string;
  unit: string;
  description: string;
  minimumStock: string;
};

type Warehouse = {
  id: string;
  name: string;
  location: string | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
  _count?: {
    balances: number;
    transactions: number;
  };
};

type WarehousePayload = {
  name: string;
  location: string | null;
};

// ============================================================
// НАВИГАЦИЯ
// ============================================================

const menuItems: MenuItem[] = [
  { title: 'Обзор', icon: '◈', section: 'overview' },
  { title: 'Подразделения', icon: '▦', section: 'departments' },
  { title: 'Сотрудники', icon: '♟', section: 'employees' },
  { title: 'Оборудование', icon: '⚙', section: 'equipment' },
  { title: 'Материалы', icon: '▧', section: 'materials' },
  { title: 'Склады', icon: '▤', section: 'warehouses' },
  { title: 'Продукция', icon: '▣', section: 'products' },
  { title: 'Производственные заказы', icon: '▧', section: 'orders' },
  { title: 'Производственные операции', icon: '⇄', section: 'operations' },
  { title: 'Контроль качества', icon: '✓', section: 'quality' },
  { title: 'Обслуживание', icon: '🔧', section: 'maintenance' },
];

// ============================================================
// ПУСТЫЕ ФОРМЫ
// ============================================================

const emptyDepartmentForm: DepartmentForm = {
  name: '',
  description: '',
  isActive: true,
};

const emptyEmployeeForm: EmployeeForm = {
  personnelNumber: '',
  fullName: '',
  position: '',
  departmentId: '',
  isActive: true,
};

const emptyEquipmentForm: EquipmentForm = {
  inventoryNumber: '',
  name: '',
  type: '',
  departmentId: '',
  status: 'AVAILABLE',
  commissionedAt: '',
};

const emptyMaterialForm: MaterialForm = {
  sku: '',
  name: '',
  unit: '',
  description: '',
  minimumStock: '0',
};

// ============================================================
// СТАТУСЫ ОБОРУДОВАНИЯ
// ============================================================

const equipmentStatuses: {
  value: EquipmentStatus;
  label: string;
}[] = [
  { value: 'AVAILABLE', label: 'Доступно' },
  { value: 'IN_USE', label: 'Используется' },
  { value: 'MAINTENANCE', label: 'На обслуживании' },
  { value: 'DECOMMISSIONED', label: 'Списано' },
];

// ============================================================
// ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// ============================================================

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function getEquipmentStatusLabel(status: EquipmentStatus) {
  return (
    equipmentStatuses.find((item) => item.value === status)?.label ??
    status
  );
}

function getEquipmentStatusClass(status: EquipmentStatus) {
  switch (status) {
    case 'AVAILABLE':
      return 'active-badge';
    case 'IN_USE':
      return 'blue-badge';
    case 'MAINTENANCE':
      return 'warning-badge';
    case 'DECOMMISSIONED':
      return 'inactive-badge';
    default:
      return 'inactive-badge';
  }
}

// ============================================================
// API СКЛАДОВ
// ============================================================

const warehouseApiBase = (() => {
  const configured = (
    import.meta.env.VITE_API_URL as string | undefined
  )?.replace(/\/$/, '');

  if (!configured) {
    return 'http://localhost:3000/api';
  }

  return configured.endsWith('/api')
    ? configured
    : `${configured}/api`;
})();

async function warehouseRequest<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(
    `${warehouseApiBase}/warehouses${path}`,
    {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    },
  );

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const message = Array.isArray(data?.message)
      ? data.message.join(', ')
      : data?.message;

    throw new Error(
      message || `Ошибка запроса (${response.status})`,
    );
  }

  return data as T;
}

// ============================================================
// РАЗДЕЛ: СКЛАДЫ
// ============================================================

function WarehousesSection() {
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Warehouse | null>(null);

  const [name, setName] = useState('');
  const [location, setLocation] = useState('');

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const result = await warehouseRequest<Warehouse[]>(
        showArchived ? '?isActive=false' : '?isActive=true',
      );

      setWarehouses(result);
    } catch (err) {
      setError(
        getErrorMessage(err, 'Не удалось загрузить склады.'),
      );
    } finally {
      setLoading(false);
    }
  }, [showArchived]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();

    return warehouses.filter(
      (item) =>
        item.name.toLowerCase().includes(query) ||
        (item.location ?? '').toLowerCase().includes(query),
    );
  }, [warehouses, search]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setLocation('');
    setError('');
    setNotice('');
    setModalOpen(true);
  };

  const openEdit = (item: Warehouse) => {
    if (!item.isActive) return;

    setEditing(item);
    setName(item.name);
    setLocation(item.location ?? '');
    setError('');
    setNotice('');
    setModalOpen(true);
  };

  const close = () => {
    if (saving) return;

    setModalOpen(false);
    setEditing(null);
    setName('');
    setLocation('');
    setError('');
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const cleanName = name.trim();
    const cleanLocation = location.trim();

    if (cleanName.length < 2 || cleanName.length > 150) {
      setError(
        'Название склада должно содержать от 2 до 150 символов.',
      );
      return;
    }

    if (cleanLocation.length > 300) {
      setError(
        'Местоположение не должно превышать 300 символов.',
      );
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');

    const payload: WarehousePayload = {
      name: cleanName,
      location: cleanLocation || null,
    };

    try {
      if (editing) {
        await warehouseRequest<Warehouse>(
          `/${editing.id}`,
          {
            method: 'PUT',
            body: JSON.stringify(payload),
          },
        );

        setNotice('Изменения склада сохранены.');
      } else {
        await warehouseRequest<Warehouse>(
          '',
          {
            method: 'POST',
            body: JSON.stringify(payload),
          },
        );

        setNotice('Склад успешно создан.');
      }

      setModalOpen(false);
      setEditing(null);

      await load();
    } catch (err) {
      setError(
        getErrorMessage(err, 'Не удалось сохранить склад.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const archive = async (item: Warehouse) => {
    if (
      !window.confirm(
        `Переместить склад «${item.name}» в архив?`,
      )
    ) {
      return;
    }

    setError('');
    setNotice('');

    try {
      await warehouseRequest<void>(
        `/${item.id}`,
        { method: 'DELETE' },
      );

      setNotice(
        `Склад «${item.name}» перемещён в архив.`,
      );

      await load();
    } catch (err) {
      setError(
        getErrorMessage(err, 'Не удалось архивировать склад.'),
      );
    }
  };

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            УЧЁТ СКЛАДСКОЙ ИНФРАСТРУКТУРЫ
          </div>

          <h1>Склады</h1>

          <p className="page-description">
            Создание и ведение списка складов предприятия.
          </p>
        </div>

        <div className="heading-actions">
          <button
            className="secondary-button"
            type="button"
            onClick={() => void load()}
            disabled={loading}
          >
            ↻ Обновить
          </button>

          {!showArchived && (
            <button
              className="primary-button"
              type="button"
              onClick={openCreate}
            >
              ＋ Новый склад
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="notice-message">{notice}</div>
      )}

      {error && !modalOpen && (
        <div className="alert-message">{error}</div>
      )}

      <section className="content-card">
        <div className="card-heading">
          <div>
            <h2>Список складов</h2>
            <p>Всего записей: {warehouses.length}</p>
          </div>

          <div className="table-toolbar">
            <input
              className="search-input"
              type="search"
              placeholder="Поиск по названию или адресу..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
            />

            <label className="inactive-filter">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(event) =>
                  setShowArchived(event.target.checked)
                }
              />
              Архив
            </label>
          </div>
        </div>

        {loading ? (
          <div className="state-message">
            <p>Загрузка складов...</p>
          </div>
        ) : error ? (
          <div className="state-message">
            <h3>Не удалось получить данные</h3>
            <p>{error}</p>

            <button
              className="secondary-button"
              type="button"
              onClick={() => void load()}
            >
              Повторить
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="state-message">
            <div className="state-icon">▤</div>

            <h3>
              {warehouses.length === 0
                ? showArchived
                  ? 'В архиве пока нет складов'
                  : 'Складов пока нет'
                : 'Ничего не найдено'}
            </h3>

            <p>
              {search
                ? 'Измените поисковый запрос.'
                : showArchived
                  ? 'Архивные склады появятся здесь.'
                  : 'Добавьте первый склад предприятия.'}
            </p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>НАЗВАНИЕ</th>
                  <th>МЕСТОПОЛОЖЕНИЕ</th>
                  <th>ЯЧЕЕК / ОСТАТКОВ</th>
                  <th>ОПЕРАЦИЙ</th>
                  <th>СТАТУС</th>
                  <th>ДЕЙСТВИЯ</th>
                </tr>
              </thead>

              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className="department-name">
                        <span className="department-symbol">
                          ▤
                        </span>
                        <strong>{item.name}</strong>
                      </div>
                    </td>

                    <td>{item.location || '—'}</td>

                    <td>
                      {item._count?.balances ?? '—'}
                    </td>

                    <td>
                      {item._count?.transactions ?? '—'}
                    </td>

                    <td>
                      <span
                        className={`status-badge ${
                          item.isActive
                            ? 'active-badge'
                            : 'inactive-badge'
                        }`}
                      >
                        <span />
                        {item.isActive
                          ? 'Активен'
                          : 'В архиве'}
                      </span>
                    </td>

                    <td>
                      <div className="row-actions">
                        {item.isActive ? (
                          <>
                            <button
                              className="table-action edit-action"
                              type="button"
                              onClick={() => openEdit(item)}
                            >
                              Изменить
                            </button>

                            <button
                              className="table-action deactivate-action"
                              type="button"
                              onClick={() => void archive(item)}
                            >
                              В архив
                            </button>
                          </>
                        ) : (
                          <span className="description-cell">
                            Архив
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="table-footer">
          <span>
            Источник данных: <strong>PostgreSQL</strong>
          </span>

          <span>
            API: <strong>/api/warehouses</strong>
          </span>
        </div>
      </section>

      {modalOpen && (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              close();
            }
          }}
        >
          <section
            className="department-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="warehouse-modal-title"
          >
            <div className="modal-heading">
              <div>
                <div className="eyebrow">
                  СКЛАДСКАЯ ИНФРАСТРУКТУРА
                </div>

                <h2 id="warehouse-modal-title">
                  {editing
                    ? 'Редактирование склада'
                    : 'Новый склад'}
                </h2>

                <p>
                  Укажите название и местоположение склада.
                </p>
              </div>

              <button
                className="modal-close"
                type="button"
                onClick={close}
                disabled={saving}
                aria-label="Закрыть"
              >
                ×
              </button>
            </div>

            <form onSubmit={(event) => void save(event)}>
              <div className="form-field">
                <label htmlFor="warehouse-name">
                  Название склада <span>*</span>
                </label>

                <input
                  id="warehouse-name"
                  required
                  minLength={2}
                  maxLength={150}
                  value={name}
                  onChange={(event) =>
                    setName(event.target.value)
                  }
                  placeholder="Например, Основной склад"
                />
              </div>

              <div className="form-field">
                <label htmlFor="warehouse-location">
                  Местоположение
                </label>

                <input
                  id="warehouse-location"
                  maxLength={300}
                  value={location}
                  onChange={(event) =>
                    setLocation(event.target.value)
                  }
                  placeholder="Например, корпус 1, помещение 205"
                />
              </div>

              {error && (
                <div className="modal-error">{error}</div>
              )}

              <div className="modal-actions">
                <button
                  className="secondary-button"
                  type="button"
                  onClick={close}
                  disabled={saving}
                >
                  Отмена
                </button>

                <button
                  className="primary-button"
                  type="submit"
                  disabled={saving}
                >
                  {saving
                    ? 'Сохранение...'
                    : editing
                      ? 'Сохранить изменения'
                      : 'Создать склад'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

// ============================================================
// ГЛАВНЫЙ КОМПОНЕНТ
// ============================================================

function App() {
  // ----------------------------------------------------------
  // СОСТОЯНИЕ ДАННЫХ
  // ----------------------------------------------------------

  const [departments, setDepartments] = useState<Department[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);

  // ----------------------------------------------------------
  // ОБЩЕЕ СОСТОЯНИЕ
  // ----------------------------------------------------------

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');

  const [activeSection, setActiveSection] = useState('overview');

  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);

  const [equipmentStatusFilter, setEquipmentStatusFilter] =
    useState('');

  const [equipmentDepartmentFilter, setEquipmentDepartmentFilter] =
    useState('');

  // ----------------------------------------------------------
  // СОСТОЯНИЕ МОДАЛЬНОГО ОКНА
  // ----------------------------------------------------------

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [editingDepartment, setEditingDepartment] =
    useState<Department | null>(null);

  const [departmentForm, setDepartmentForm] =
    useState<DepartmentForm>(emptyDepartmentForm);

  const [editingEmployee, setEditingEmployee] =
    useState<Employee | null>(null);

  const [employeeForm, setEmployeeForm] =
    useState<EmployeeForm>(emptyEmployeeForm);

  const [editingEquipment, setEditingEquipment] =
    useState<Equipment | null>(null);

  const [equipmentForm, setEquipmentForm] =
    useState<EquipmentForm>(emptyEquipmentForm);

  const [editingMaterial, setEditingMaterial] =
    useState<Material | null>(null);

  const [materialForm, setMaterialForm] =
    useState<MaterialForm>(emptyMaterialForm);

  const currentTitle =
    menuItems.find(
      (item) => item.section === activeSection,
    )?.title ?? 'Обзор';

  // ==========================================================
  // ЗАГРУЗКА ДАННЫХ
  // ==========================================================

  const loadDepartments = useCallback(async () => {
    const data = await departmentsApi.getAll();
    setDepartments(data);
  }, []);

  const loadEmployees = useCallback(async () => {
    const data = await employeesApi.getAll();
    setEmployees(data);
  }, []);

  const loadEquipment = useCallback(async () => {
    const data = await equipmentApi.getAll();
    setEquipment(data);
  }, []);

  const loadMaterials = useCallback(async () => {
    const data = await materialsApi.getAll();
    setMaterials(data);
  }, []);

  const loadCurrentSection = useCallback(async () => {
    const sectionsToLoad: Record<
      string,
      (() => Promise<void>)[]
    > = {
      overview: [
        loadDepartments,
        loadEmployees,
        loadEquipment,
        loadMaterials,
      ],

      departments: [loadDepartments],

      employees: [
        loadEmployees,
        loadDepartments,
      ],

      equipment: [
        loadEquipment,
        loadDepartments,
      ],

      materials: [loadMaterials],
    };

    const loaders = sectionsToLoad[activeSection] ?? [];

    if (loaders.length === 0) {
      setLoading(false);
      setError('');
      return;
    }

    setLoading(true);
    setError('');

    try {
      await Promise.all(
        loaders.map((loader) => loader()),
      );
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          'Не удалось загрузить данные.',
        ),
      );
    } finally {
      setLoading(false);
    }
  }, [
    activeSection,
    loadDepartments,
    loadEmployees,
    loadEquipment,
    loadMaterials,
  ]);

  useEffect(() => {
    void loadCurrentSection();
  }, [loadCurrentSection]);

  // ==========================================================
  // ФИЛЬТРАЦИЯ
  // ==========================================================

  const filteredDepartments = useMemo(() => {
    const query = search.trim().toLowerCase();

    return departments.filter((department) => {
      const matchesSearch =
        department.name.toLowerCase().includes(query) ||
        (department.description ?? '')
          .toLowerCase()
          .includes(query);

      return (
        matchesSearch &&
        (showInactive || department.isActive)
      );
    });
  }, [departments, search, showInactive]);

  const filteredEmployees = useMemo(() => {
    const query = search.trim().toLowerCase();

    return employees.filter((employee) => {
      const matchesSearch =
        employee.fullName.toLowerCase().includes(query) ||
        employee.personnelNumber.toLowerCase().includes(query) ||
        employee.position.toLowerCase().includes(query) ||
        (employee.department?.name ?? '')
          .toLowerCase()
          .includes(query);

      return (
        matchesSearch &&
        (showInactive || employee.isActive)
      );
    });
  }, [employees, search, showInactive]);

  const filteredEquipment = useMemo(() => {
    const query = search.trim().toLowerCase();

    return equipment.filter((item) => {
      const matchesSearch =
        item.inventoryNumber.toLowerCase().includes(query) ||
        item.name.toLowerCase().includes(query) ||
        item.type.toLowerCase().includes(query) ||
        (item.department?.name ?? '')
          .toLowerCase()
          .includes(query);

      const matchesStatus =
        !equipmentStatusFilter ||
        item.status === equipmentStatusFilter;

      const matchesDepartment =
        !equipmentDepartmentFilter ||
        item.departmentId === equipmentDepartmentFilter;

      const matchesArchived =
        showInactive ||
        item.status !== 'DECOMMISSIONED';

      return (
        matchesSearch &&
        matchesStatus &&
        matchesDepartment &&
        matchesArchived
      );
    });
  }, [
    equipment,
    search,
    equipmentStatusFilter,
    equipmentDepartmentFilter,
    showInactive,
  ]);

  const filteredMaterials = useMemo(() => {
    const query = search.trim().toLowerCase();

    return materials.filter((material) => {
      const matchesSearch =
        material.sku.toLowerCase().includes(query) ||
        material.name.toLowerCase().includes(query) ||
        material.unit.toLowerCase().includes(query) ||
        (material.description ?? '')
          .toLowerCase()
          .includes(query);

      return (
        matchesSearch &&
        (showInactive || material.isActive)
      );
    });
  }, [materials, search, showInactive]);

  // ==========================================================
  // СТАТИСТИКА
  // ==========================================================

  const activeDepartmentCount = departments.filter(
    (item) => item.isActive,
  ).length;

  const activeEmployeeCount = employees.filter(
    (item) => item.isActive,
  ).length;

  const availableEquipmentCount = equipment.filter(
    (item) => item.status === 'AVAILABLE',
  ).length;

  const equipmentInUseCount = equipment.filter(
    (item) => item.status === 'IN_USE',
  ).length;

  const equipmentMaintenanceCount = equipment.filter(
    (item) => item.status === 'MAINTENANCE',
  ).length;

  const decommissionedEquipmentCount = equipment.filter(
    (item) => item.status === 'DECOMMISSIONED',
  ).length;

  const activeMaterialCount = materials.filter(
    (item) => item.isActive,
  ).length;

  const archivedMaterialCount = materials.filter(
    (item) => !item.isActive,
  ).length;

  // ==========================================================
  // ОБЩИЕ ДЕЙСТВИЯ С МОДАЛЬНЫМ ОКНОМ
  // ==========================================================

  const closeModal = () => {
    if (saving) return;

    setModalOpen(false);

    setEditingDepartment(null);
    setEditingEmployee(null);
    setEditingEquipment(null);
    setEditingMaterial(null);

    setDepartmentForm(emptyDepartmentForm);
    setEmployeeForm(emptyEmployeeForm);
    setEquipmentForm(emptyEquipmentForm);
    setMaterialForm(emptyMaterialForm);

    setActionError('');
  };

  // ==========================================================
  // ПОДРАЗДЕЛЕНИЯ
  // ==========================================================

  const openCreateDepartment = () => {
    setEditingDepartment(null);
    setDepartmentForm(emptyDepartmentForm);
    setActionError('');
    setModalOpen(true);
  };

  const openEditDepartment = (department: Department) => {
    setEditingDepartment(department);

    setDepartmentForm({
      name: department.name,
      description: department.description ?? '',
      isActive: department.isActive,
    });

    setActionError('');
    setModalOpen(true);
  };

  const saveDepartment = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    const name = departmentForm.name.trim();
    const description = departmentForm.description.trim();

    if (name.length < 2 || name.length > 120) {
      setActionError(
        'Название должно содержать от 2 до 120 символов.',
      );
      return;
    }

    if (description.length > 1000) {
      setActionError(
        'Описание не должно превышать 1000 символов.',
      );
      return;
    }

    setSaving(true);
    setActionError('');
    setNotice('');

    try {
      const payload = {
        name,
        description: description || null,
        isActive: departmentForm.isActive,
      };

      if (editingDepartment) {
        await departmentsApi.update(
          editingDepartment.id,
          payload,
        );

        setNotice(
          'Изменения подразделения сохранены.',
        );
      } else {
        await departmentsApi.create(payload);
        setNotice('Подразделение успешно создано.');
      }

      setModalOpen(false);
      setEditingDepartment(null);
      setDepartmentForm(emptyDepartmentForm);

      await loadDepartments();
    } catch (err) {
      setActionError(
        getErrorMessage(
          err,
          'Не удалось сохранить подразделение.',
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleDepartment = async (
    department: Department,
  ) => {
    const action = department.isActive
      ? 'деактивировать'
      : 'активировать';

    if (
      !window.confirm(
        `Вы действительно хотите ${action} подразделение «${department.name}»?`,
      )
    ) {
      return;
    }

    setNotice('');
    setActionError('');

    try {
      if (department.isActive) {
        await departmentsApi.deactivate(department.id);
      } else {
        await departmentsApi.update(
          department.id,
          { isActive: true },
        );
      }

      setNotice(
        department.isActive
          ? 'Подразделение деактивировано.'
          : 'Подразделение восстановлено.',
      );

      await loadDepartments();
    } catch (err) {
      setActionError(
        getErrorMessage(
          err,
          'Не удалось изменить статус подразделения.',
        ),
      );
    }
  };

  // ==========================================================
  // СОТРУДНИКИ
  // ==========================================================

  const openCreateEmployee = () => {
    setEditingEmployee(null);

    setEmployeeForm({
      ...emptyEmployeeForm,
      departmentId:
        departments.find((item) => item.isActive)?.id ?? '',
    });

    setActionError('');
    setModalOpen(true);
  };

  const openEditEmployee = (employee: Employee) => {
    setEditingEmployee(employee);

    setEmployeeForm({
      personnelNumber: employee.personnelNumber,
      fullName: employee.fullName,
      position: employee.position,
      departmentId: employee.departmentId,
      isActive: employee.isActive,
    });

    setActionError('');
    setModalOpen(true);
  };

  const saveEmployee = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    const personnelNumber =
      employeeForm.personnelNumber.trim();

    const fullName = employeeForm.fullName.trim();
    const position = employeeForm.position.trim();

    if (
      personnelNumber.length < 2 ||
      personnelNumber.length > 50 ||
      fullName.length < 2 ||
      fullName.length > 200 ||
      position.length < 2 ||
      position.length > 120
    ) {
      setActionError(
        'Табельный номер должен содержать 2–50 символов, ФИО — 2–200, должность — 2–120.',
      );
      return;
    }

    if (!employeeForm.departmentId) {
      setActionError('Выберите подразделение.');
      return;
    }

    setSaving(true);
    setActionError('');
    setNotice('');

    try {
      const payload = {
        personnelNumber,
        fullName,
        position,
        departmentId: employeeForm.departmentId,
        isActive: employeeForm.isActive,
      };

      if (editingEmployee) {
        await employeesApi.update(
          editingEmployee.id,
          payload,
        );

        setNotice('Данные сотрудника обновлены.');
      } else {
        await employeesApi.create(payload);
        setNotice('Сотрудник успешно добавлен.');
      }

      setModalOpen(false);
      setEditingEmployee(null);
      setEmployeeForm(emptyEmployeeForm);

      await loadEmployees();
    } catch (err) {
      setActionError(
        getErrorMessage(
          err,
          'Не удалось сохранить сотрудника.',
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleEmployee = async (employee: Employee) => {
    const action = employee.isActive
      ? 'деактивировать'
      : 'восстановить';

    if (
      !window.confirm(
        `Вы действительно хотите ${action} сотрудника «${employee.fullName}»?`,
      )
    ) {
      return;
    }

    setNotice('');
    setActionError('');

    try {
      if (employee.isActive) {
        await employeesApi.deactivate(employee.id);
      } else {
        await employeesApi.update(
          employee.id,
          { isActive: true },
        );
      }

      setNotice(
        employee.isActive
          ? 'Сотрудник перемещён в архив.'
          : 'Сотрудник восстановлен.',
      );

      await loadEmployees();
    } catch (err) {
      setActionError(
        getErrorMessage(
          err,
          'Не удалось изменить статус сотрудника.',
        ),
      );
    }
  };

  // ==========================================================
  // ОБОРУДОВАНИЕ
  // ==========================================================

  const openCreateEquipment = () => {
    setEditingEquipment(null);

    setEquipmentForm({
      ...emptyEquipmentForm,
      departmentId:
        departments.find((item) => item.isActive)?.id ?? '',
    });

    setActionError('');
    setModalOpen(true);
  };

  const openEditEquipment = (item: Equipment) => {
    setEditingEquipment(item);

    setEquipmentForm({
      inventoryNumber: item.inventoryNumber,
      name: item.name,
      type: item.type,
      departmentId: item.departmentId,
      status: item.status,
      commissionedAt: item.commissionedAt
        ? item.commissionedAt.slice(0, 10)
        : '',
    });

    setActionError('');
    setModalOpen(true);
  };

  const saveEquipment = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    const inventoryNumber =
      equipmentForm.inventoryNumber.trim();

    const name = equipmentForm.name.trim();
    const type = equipmentForm.type.trim();

    if (
      inventoryNumber.length < 2 ||
      inventoryNumber.length > 50 ||
      name.length < 2 ||
      name.length > 200 ||
      type.length < 2 ||
      type.length > 120
    ) {
      setActionError(
        'Инвентарный номер должен содержать 2–50 символов, название — 2–200, тип — 2–120.',
      );
      return;
    }

    if (!equipmentForm.departmentId) {
      setActionError('Выберите подразделение.');
      return;
    }

    if (
      editingEquipment?.status === 'DECOMMISSIONED'
    ) {
      setActionError(
        'Списанное оборудование нельзя редактировать.',
      );
      return;
    }

    setSaving(true);
    setActionError('');
    setNotice('');

    try {
      const payload = {
        inventoryNumber,
        name,
        type,
        departmentId: equipmentForm.departmentId,
        status: equipmentForm.status,
        commissionedAt: equipmentForm.commissionedAt
          ? new Date(
              `${equipmentForm.commissionedAt}T00:00:00.000Z`,
            ).toISOString()
          : null,
      };

      if (editingEquipment) {
        await equipmentApi.update(
          editingEquipment.id,
          payload,
        );

        setNotice('Данные оборудования обновлены.');
      } else {
        await equipmentApi.create(payload);
        setNotice('Оборудование успешно добавлено.');
      }

      setModalOpen(false);
      setEditingEquipment(null);
      setEquipmentForm(emptyEquipmentForm);

      await loadEquipment();
    } catch (err) {
      setActionError(
        getErrorMessage(
          err,
          'Не удалось сохранить оборудование.',
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const decommissionEquipment = async (
    item: Equipment,
  ) => {
    if (item.status === 'DECOMMISSIONED') {
      return;
    }

    if (
      !window.confirm(
        `Списать оборудование «${item.name}» (${item.inventoryNumber})? Это действие нельзя отменить через текущий интерфейс.`,
      )
    ) {
      return;
    }

    setNotice('');
    setActionError('');

    try {
      await equipmentApi.deactivate(item.id);

      setNotice(
        `Оборудование «${item.name}» списано.`,
      );

      await loadEquipment();
    } catch (err) {
      setActionError(
        getErrorMessage(
          err,
          'Не удалось списать оборудование.',
        ),
      );
    }
  };

  // ==========================================================
  // МАТЕРИАЛЫ
  // ==========================================================

  const openCreateMaterial = () => {
    setEditingMaterial(null);
    setMaterialForm(emptyMaterialForm);
    setActionError('');
    setModalOpen(true);
  };

  const openEditMaterial = (material: Material) => {
    if (!material.isActive) {
      setActionError(
        'Архивный материал нельзя редактировать.',
      );
      return;
    }

    setEditingMaterial(material);

    setMaterialForm({
      sku: material.sku,
      name: material.name,
      unit: material.unit,
      description: material.description ?? '',
      minimumStock: String(material.minimumStock ?? 0),
    });

    setActionError('');
    setModalOpen(true);
  };

  const saveMaterial = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    const sku = materialForm.sku.trim();
    const name = materialForm.name.trim();
    const unit = materialForm.unit.trim();
    const description = materialForm.description.trim();

    const minimumStockText =
      materialForm.minimumStock.trim();

    const minimumStock = Number(minimumStockText);

    if (sku.length < 2 || sku.length > 50) {
      setActionError(
        'Артикул должен содержать от 2 до 50 символов.',
      );
      return;
    }

    if (name.length < 2 || name.length > 200) {
      setActionError(
        'Название должно содержать от 2 до 200 символов.',
      );
      return;
    }

    if (unit.length < 1 || unit.length > 30) {
      setActionError(
        'Единица измерения должна содержать от 1 до 30 символов.',
      );
      return;
    }

    if (description.length > 1000) {
      setActionError(
        'Описание не должно превышать 1000 символов.',
      );
      return;
    }

    if (
      minimumStockText === '' ||
      !Number.isFinite(minimumStock) ||
      minimumStock < 0 ||
      !/^\d+(\.\d{1,3})?$/.test(minimumStockText)
    ) {
      setActionError(
        'Минимальный остаток должен быть неотрицательным числом с точностью до трёх знаков после запятой.',
      );
      return;
    }

    if (editingMaterial && !editingMaterial.isActive) {
      setActionError(
        'Архивный материал нельзя редактировать.',
      );
      return;
    }

    setSaving(true);
    setActionError('');
    setNotice('');

    try {
      const payload: MaterialPayload = {
        sku,
        name,
        unit,
        description: description || null,
        minimumStock,
      };

      if (editingMaterial) {
        await materialsApi.update(
          editingMaterial.id,
          payload,
        );

        setNotice('Данные материала обновлены.');
      } else {
        await materialsApi.create(payload);
        setNotice('Материал успешно добавлен.');
      }

      setModalOpen(false);
      setEditingMaterial(null);
      setMaterialForm(emptyMaterialForm);

      await loadMaterials();
    } catch (err) {
      setActionError(
        getErrorMessage(
          err,
          'Не удалось сохранить материал.',
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const archiveMaterial = async (
    material: Material,
  ) => {
    if (!material.isActive) return;

    if (
      !window.confirm(
        `Переместить материал «${material.name}» (${material.sku}) в архив?`,
      )
    ) {
      return;
    }

    setNotice('');
    setActionError('');

    try {
      await materialsApi.deactivate(material.id);

      setNotice(
        `Материал «${material.name}» перемещён в архив.`,
      );

      await loadMaterials();
    } catch (err) {
      setActionError(
        getErrorMessage(
          err,
          'Не удалось архивировать материал.',
        ),
      );
    }
  };

  // ==========================================================
  // ОБЩИЕ ДЕЙСТВИЯ
  // ==========================================================

  const refresh = () => {
    setNotice('');
    setActionError('');
    void loadCurrentSection();
  };

  const changeSection = (section: string) => {
    setActiveSection(section);

    setSearch('');
    setShowInactive(false);

    setEquipmentStatusFilter('');
    setEquipmentDepartmentFilter('');

    setNotice('');
    setActionError('');
    setError('');
  };

  const isDataSection = [
    'departments',
    'employees',
    'equipment',
    'materials',
  ].includes(activeSection);

  const isStandaloneSection = [
    'overview',
    'warehouses',
    'products',
    'orders',
    'operations',
    'quality',
    'maintenance',
  ].includes(activeSection);

  // ==========================================================
  // ОБЗОР
  // ==========================================================

  const renderOverview = () => (
    <section className="overview-section">
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            PRODUCTION MANAGEMENT SYSTEM
          </div>

          <h1>Обзор предприятия</h1>

          <p className="page-description">
            Основные показатели и состояние производственной системы.
          </p>
        </div>

        <button
          className="secondary-button"
          type="button"
          onClick={refresh}
          disabled={loading}
        >
          ↻ Обновить
        </button>
      </div>

      {notice && (
        <div className="notice-message">
          {notice}
        </div>
      )}

      {error ? (
        <div className="state-message error-state">
          <h3>Не удалось загрузить данные</h3>
          <p>{error}</p>

          <button
            className="secondary-button"
            type="button"
            onClick={refresh}
          >
            Повторить запрос
          </button>
        </div>
      ) : loading ? (
        <div className="state-message">
          <div className="loader" />
          <h3>Загрузка показателей</h3>
          <p>Получаем данные предприятия...</p>
        </div>
      ) : (
        <>
          <section className="stats-grid">
            <div className="stat-card">
              <div className="stat-top">
                <span>Подразделения</span>
                <span className="stat-icon blue">▦</span>
              </div>

              <div className="stat-value">
                {activeDepartmentCount}
              </div>

              <div className="stat-note">
                Действующие подразделения
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-top">
                <span>Сотрудники</span>
                <span className="stat-icon green">♟</span>
              </div>

              <div className="stat-value">
                {activeEmployeeCount}
              </div>

              <div className="stat-note">
                Активный персонал
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-top">
                <span>Оборудование</span>
                <span className="stat-icon blue">⚙</span>
              </div>

              <div className="stat-value">
                {equipment.length}
              </div>

              <div className="stat-note">
                {availableEquipmentCount} доступно
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-top">
                <span>Материалы</span>
                <span className="stat-icon gray">▧</span>
              </div>

              <div className="stat-value">
                {activeMaterialCount}
              </div>

              <div className="stat-note">
                Активные позиции
              </div>
            </div>
          </section>

          <section className="content-card">
            <div className="card-heading">
              <div>
                <h2>Состояние оборудования</h2>

                <p>
                  Распределение оборудования по текущему статусу.
                </p>
              </div>
            </div>

            <div className="overview-status-list">
              <div>
                <span>Доступно</span>
                <strong>{availableEquipmentCount}</strong>
              </div>

              <div>
                <span>В эксплуатации</span>
                <strong>{equipmentInUseCount}</strong>
              </div>

              <div>
                <span>На обслуживании</span>
                <strong>{equipmentMaintenanceCount}</strong>
              </div>

              <div>
                <span>Списано</span>
                <strong>{decommissionedEquipmentCount}</strong>
              </div>
            </div>
          </section>

          <section className="content-card">
            <div className="card-heading">
              <div>
                <h2>Быстрый переход</h2>

                <p>
                  Перейдите к основным справочникам системы.
                </p>
              </div>
            </div>

            <div className="overview-shortcuts">
              <button
                type="button"
                className="secondary-button"
                onClick={() => changeSection('departments')}
              >
                Подразделения
              </button>

              <button
                type="button"
                className="secondary-button"
                onClick={() => changeSection('employees')}
              >
                Сотрудники
              </button>

              <button
                type="button"
                className="secondary-button"
                onClick={() => changeSection('equipment')}
              >
                Оборудование
              </button>

              <button
                type="button"
                className="secondary-button"
                onClick={() => changeSection('materials')}
              >
                Материалы
              </button>

              <button
                type="button"
                className="secondary-button"
                onClick={() => changeSection('warehouses')}
              >
                Склады
              </button>

              <button
                type="button"
                className="secondary-button"
                onClick={() => changeSection('products')}
              >
                Продукция
              </button>
            </div>
          </section>
        </>
      )}
    </section>
  );

  // ==========================================================
  // ИНТЕРФЕЙС
  // ==========================================================

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">P</div>

          <div>
            <div className="brand-name">ProdMaster</div>
            <div className="brand-caption">
              PRODUCTION SYSTEM
            </div>
          </div>
        </div>

        <div className="sidebar-label">
          РАБОЧЕЕ ПРОСТРАНСТВО
        </div>

        <nav className="navigation">
          {menuItems.map((item) => (
            <button
              key={item.section}
              className={`nav-item ${
                activeSection === item.section
                  ? 'active'
                  : ''
              }`}
              onClick={() => changeSection(item.section)}
              type="button"
            >
              <span className="nav-icon">
                {item.icon}
              </span>

              <span>{item.title}</span>

              {activeSection === item.section && (
                <span className="nav-indicator" />
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="system-status">
            <span className="status-dot" />

            <div>
              <div className="status-title">
                Система запущена
              </div>

              <div className="status-caption">
                ProdMaster API
              </div>
            </div>
          </div>

          <div className="sidebar-version">
            Production Management System
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <span>Рабочее пространство</span>

            <span className="breadcrumb-divider">
              /
            </span>

            <strong>{currentTitle}</strong>
          </div>

          <div className="topbar-right">
            <div className="environment">
              <span className="status-dot" />
              Локальная среда
            </div>

            <div className="user-avatar">P</div>
          </div>
        </header>

        <div className="page-content">
          {/* ОБЗОР */}

          {activeSection === 'overview' && renderOverview()}

          {/* ==================================================
              ОСНОВНЫЕ СПРАВОЧНИКИ
             ================================================== */}

          {isDataSection && (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">
                    {activeSection === 'departments'
                      ? 'СТРУКТУРА ПРЕДПРИЯТИЯ'
                      : activeSection === 'employees'
                        ? 'УПРАВЛЕНИЕ ПЕРСОНАЛОМ'
                        : activeSection === 'equipment'
                          ? 'УЧЁТ ПРОИЗВОДСТВЕННЫХ АКТИВОВ'
                          : 'УЧЁТ МАТЕРИАЛЬНЫХ РЕСУРСОВ'}
                  </div>

                  <h1>{currentTitle}</h1>

                  <p className="page-description">
                    {activeSection === 'departments'
                      ? 'Управление организационной структурой предприятия.'
                      : activeSection === 'employees'
                        ? 'Учёт сотрудников, их должностей и принадлежности к подразделениям.'
                        : activeSection === 'equipment'
                          ? 'Учёт оборудования, его состояния и принадлежности к подразделениям.'
                          : 'Справочник материалов, единиц измерения и нормативных минимальных остатков.'}
                  </p>
                </div>

                <div className="heading-actions">
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={refresh}
                    disabled={loading}
                  >
                    ↻ Обновить
                  </button>

                  <button
                    className="primary-button"
                    type="button"
                    onClick={
                      activeSection === 'departments'
                        ? openCreateDepartment
                        : activeSection === 'employees'
                          ? openCreateEmployee
                          : activeSection === 'equipment'
                            ? openCreateEquipment
                            : openCreateMaterial
                    }
                  >
                    <span>+</span>{' '}

                    {activeSection === 'departments'
                      ? 'Добавить подразделение'
                      : activeSection === 'employees'
                        ? 'Добавить сотрудника'
                        : activeSection === 'equipment'
                          ? 'Добавить оборудование'
                          : 'Добавить материал'}
                  </button>
                </div>
              </div>

              {notice && (
                <div className="notice-message">
                  <span>✓</span>
                  {notice}

                  <button
                    type="button"
                    onClick={() => setNotice('')}
                    aria-label="Закрыть уведомление"
                  >
                    ×
                  </button>
                </div>
              )}

              {actionError && !modalOpen && (
                <div className="alert-message">
                  <span>{actionError}</span>

                  <button
                    type="button"
                    onClick={() => setActionError('')}
                    aria-label="Закрыть сообщение"
                  >
                    ×
                  </button>
                </div>
              )}

              {/* СТАТИСТИКА ПОДРАЗДЕЛЕНИЙ И СОТРУДНИКОВ */}

              {(activeSection === 'departments' ||
                activeSection === 'employees') && (
                <section className="stats-grid">
                  <div className="stat-card">
                    <div className="stat-top">
                      <span>
                        {activeSection === 'departments'
                          ? 'Всего подразделений'
                          : 'Всего сотрудников'}
                      </span>

                      <span className="stat-icon blue">
                        {activeSection === 'departments'
                          ? '▦'
                          : '♟'}
                      </span>
                    </div>

                    <div className="stat-value">
                      {activeSection === 'departments'
                        ? departments.length
                        : employees.length}
                    </div>

                    <div className="stat-note">
                      Записей в базе данных
                    </div>
                  </div>

                  <div className="stat-card">
                    <div className="stat-top">
                      <span>Активные</span>
                      <span className="stat-icon green">
                        ✓
                      </span>
                    </div>

                    <div className="stat-value">
                      {activeSection === 'departments'
                        ? activeDepartmentCount
                        : activeEmployeeCount}
                    </div>

                    <div className="stat-note">
                      Действующие записи
                    </div>
                  </div>

                  <div className="stat-card">
                    <div className="stat-top">
                      <span>Неактивные</span>
                      <span className="stat-icon gray">
                        —
                      </span>
                    </div>

                    <div className="stat-value">
                      {activeSection === 'departments'
                        ? departments.length -
                          activeDepartmentCount
                        : employees.length -
                          activeEmployeeCount}
                    </div>

                    <div className="stat-note">
                      Архивные записи
                    </div>
                  </div>
                </section>
              )}

              {/* СТАТИСТИКА ОБОРУДОВАНИЯ */}

              {activeSection === 'equipment' && (
                <section className="stats-grid">
                  <div className="stat-card">
                    <div className="stat-top">
                      <span>Всего оборудования</span>
                      <span className="stat-icon blue">
                        ⚙
                      </span>
                    </div>

                    <div className="stat-value">
                      {equipment.length}
                    </div>

                    <div className="stat-note">
                      Записей в базе данных
                    </div>
                  </div>

                  <div className="stat-card">
                    <div className="stat-top">
                      <span>Доступно</span>
                      <span className="stat-icon green">
                        ✓
                      </span>
                    </div>

                    <div className="stat-value">
                      {availableEquipmentCount}
                    </div>

                    <div className="stat-note">
                      Готово к использованию
                    </div>
                  </div>

                  <div className="stat-card">
                    <div className="stat-top">
                      <span>В эксплуатации</span>
                      <span className="stat-icon blue">
                        ↗
                      </span>
                    </div>

                    <div className="stat-value">
                      {equipmentInUseCount}
                    </div>

                    <div className="stat-note">
                      Используется в производстве
                    </div>
                  </div>

                  <div className="stat-card">
                    <div className="stat-top">
                      <span>На обслуживании</span>
                      <span className="stat-icon gray">
                        🔧
                      </span>
                    </div>

                    <div className="stat-value">
                      {equipmentMaintenanceCount}
                    </div>

                    <div className="stat-note">
                      Требует обслуживания
                    </div>
                  </div>
                </section>
              )}

              {/* СТАТИСТИКА МАТЕРИАЛОВ */}

              {activeSection === 'materials' && (
                <section className="stats-grid">
                  <div className="stat-card">
                    <div className="stat-top">
                      <span>Всего материалов</span>
                      <span className="stat-icon blue">
                        ▧
                      </span>
                    </div>

                    <div className="stat-value">
                      {materials.length}
                    </div>

                    <div className="stat-note">
                      Записей в базе данных
                    </div>
                  </div>

                  <div className="stat-card">
                    <div className="stat-top">
                      <span>Активные</span>
                      <span className="stat-icon green">
                        ✓
                      </span>
                    </div>

                    <div className="stat-value">
                      {activeMaterialCount}
                    </div>

                    <div className="stat-note">
                      Действующие материалы
                    </div>
                  </div>

                  <div className="stat-card">
                    <div className="stat-top">
                      <span>В архиве</span>
                      <span className="stat-icon gray">
                        —
                      </span>
                    </div>

                    <div className="stat-value">
                      {archivedMaterialCount}
                    </div>

                    <div className="stat-note">
                      Архивные материалы
                    </div>
                  </div>
                </section>
              )}

              {/* ТАБЛИЦА СПРАВОЧНИКА */}

              <section className="content-card">
                <div className="card-heading">
                  <div>
                    <h2>
                      {activeSection === 'departments'
                        ? 'Список подразделений'
                        : activeSection === 'employees'
                          ? 'Список сотрудников'
                          : activeSection === 'equipment'
                            ? 'Реестр оборудования'
                            : 'Справочник материалов'}
                    </h2>

                    <p>
                      Данные загружаются непосредственно из базы данных.
                    </p>
                  </div>

                  <div className="record-count">
                    {activeSection === 'departments'
                      ? filteredDepartments.length
                      : activeSection === 'employees'
                        ? filteredEmployees.length
                        : activeSection === 'equipment'
                          ? filteredEquipment.length
                          : filteredMaterials.length}{' '}
                    записей
                  </div>
                </div>

                <div className="table-toolbar">
                  <div className="search-box">
                    <span>⌕</span>

                    <input
                      type="search"
                      placeholder={
                        activeSection === 'departments'
                          ? 'Поиск подразделения...'
                          : activeSection === 'employees'
                            ? 'Поиск по ФИО, табельному номеру, должности...'
                            : activeSection === 'equipment'
                              ? 'Поиск по инвентарному номеру, названию, типу...'
                              : 'Поиск по артикулу, названию или единице измерения...'
                      }
                      value={search}
                      onChange={(event) =>
                        setSearch(event.target.value)
                      }
                    />
                  </div>

                  {activeSection === 'equipment' ? (
                    <>
                      <select
                        className="toolbar-select"
                        value={equipmentDepartmentFilter}
                        onChange={(event) =>
                          setEquipmentDepartmentFilter(
                            event.target.value,
                          )
                        }
                      >
                        <option value="">
                          Все подразделения
                        </option>

                        {departments.map((department) => (
                          <option
                            key={department.id}
                            value={department.id}
                          >
                            {department.name}
                          </option>
                        ))}
                      </select>

                      <select
                        className="toolbar-select"
                        value={equipmentStatusFilter}
                        onChange={(event) =>
                          setEquipmentStatusFilter(
                            event.target.value,
                          )
                        }
                      >
                        <option value="">Все статусы</option>

                        {equipmentStatuses.map((status) => (
                          <option
                            key={status.value}
                            value={status.value}
                          >
                            {status.label}
                          </option>
                        ))}
                      </select>

                      <label className="inactive-filter">
                        <input
                          type="checkbox"
                          checked={showInactive}
                          onChange={(event) =>
                            setShowInactive(
                              event.target.checked,
                            )
                          }
                        />
                        Показывать списанное
                      </label>
                    </>
                  ) : (
                    <label className="inactive-filter">
                      <input
                        type="checkbox"
                        checked={showInactive}
                        onChange={(event) =>
                          setShowInactive(
                            event.target.checked,
                          )
                        }
                      />

                      {activeSection === 'materials'
                        ? 'Показывать архивные'
                        : 'Показывать неактивные'}
                    </label>
                  )}
                </div>

                {error ? (
                  <div className="state-message error-state">
                    <div className="state-icon">!</div>

                    <h3>Не удалось загрузить данные</h3>
                    <p>{error}</p>

                    <button
                      className="secondary-button"
                      onClick={refresh}
                      type="button"
                    >
                      Повторить запрос
                    </button>
                  </div>
                ) : loading ? (
                  <div className="state-message">
                    <div className="loader" />
                    <h3>Загрузка данных</h3>
                    <p>Получаем данные с сервера...</p>
                  </div>
                ) : activeSection === 'departments' ? (
                  filteredDepartments.length === 0 ? (
                    <div className="state-message">
                      <div className="state-icon">▦</div>

                      <h3>
                        {departments.length === 0
                          ? 'Подразделений пока нет'
                          : 'Ничего не найдено'}
                      </h3>

                      <p>
                        Измените поисковый запрос или создайте новое подразделение.
                      </p>
                    </div>
                  ) : (
                    <div className="table-wrapper">
                      <table>
                        <thead>
                          <tr>
                            <th>НАИМЕНОВАНИЕ</th>
                            <th>ОПИСАНИЕ</th>
                            <th>РУКОВОДИТЕЛЬ</th>
                            <th>СТАТУС</th>
                            <th>ID</th>
                            <th>ДЕЙСТВИЯ</th>
                          </tr>
                        </thead>

                        <tbody>
                          {filteredDepartments.map(
                            (department) => (
                              <tr key={department.id}>
                                <td>
                                  <div className="department-name">
                                    <span className="department-symbol">
                                      ▦
                                    </span>

                                    {department.name}
                                  </div>
                                </td>

                                <td className="description-cell">
                                  {department.description || '—'}
                                </td>

                                <td>
                                  {department.managerEmployeeId
                                    ? 'Назначен'
                                    : 'Не назначен'}
                                </td>

                                <td>
                                  <span
                                    className={`status-badge ${
                                      department.isActive
                                        ? 'active-badge'
                                        : 'inactive-badge'
                                    }`}
                                  >
                                    <span />

                                    {department.isActive
                                      ? 'Активно'
                                      : 'Неактивно'}
                                  </span>
                                </td>

                                <td>
                                  <span
                                    className="id-cell"
                                    title={department.id}
                                  >
                                    {department.id.slice(0, 8)}...
                                  </span>
                                </td>

                                <td>
                                  <div className="row-actions">
                                    <button
                                      className="table-action edit-action"
                                      type="button"
                                      onClick={() =>
                                        openEditDepartment(
                                          department,
                                        )
                                      }
                                    >
                                      Изменить
                                    </button>

                                    <button
                                      className={`table-action ${
                                        department.isActive
                                          ? 'deactivate-action'
                                          : 'activate-action'
                                      }`}
                                      type="button"
                                      onClick={() =>
                                        void toggleDepartment(
                                          department,
                                        )
                                      }
                                    >
                                      {department.isActive
                                        ? 'Отключить'
                                        : 'Активировать'}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ),
                          )}
                        </tbody>
                      </table>
                    </div>
                  )
                ) : activeSection === 'employees' ? (
                  filteredEmployees.length === 0 ? (
                    <div className="state-message">
                      <div className="state-icon">♟</div>

                      <h3>
                        {employees.length === 0
                          ? 'Сотрудников пока нет'
                          : 'Ничего не найдено'}
                      </h3>

                      <p>
                        Измените поисковый запрос или добавьте нового сотрудника.
                      </p>
                    </div>
                  ) : (
                    <div className="table-wrapper">
                      <table>
                        <thead>
                          <tr>
                            <th>ТАБЕЛЬНЫЙ НОМЕР</th>
                            <th>ФИО</th>
                            <th>ДОЛЖНОСТЬ</th>
                            <th>ПОДРАЗДЕЛЕНИЕ</th>
                            <th>СТАТУС</th>
                            <th>ДЕЙСТВИЯ</th>
                          </tr>
                        </thead>

                        <tbody>
                          {filteredEmployees.map((employee) => (
                            <tr key={employee.id}>
                              <td>
                                <strong>
                                  {employee.personnelNumber}
                                </strong>
                              </td>

                              <td>
                                <div className="department-name">
                                  <span className="department-symbol">
                                    ♟
                                  </span>

                                  {employee.fullName}
                                </div>
                              </td>

                              <td>{employee.position}</td>

                              <td>
                                {employee.department?.name ??
                                  'Не указано'}
                              </td>

                              <td>
                                <span
                                  className={`status-badge ${
                                    employee.isActive
                                      ? 'active-badge'
                                      : 'inactive-badge'
                                  }`}
                                >
                                  <span />

                                  {employee.isActive
                                    ? 'Активен'
                                    : 'В архиве'}
                                </span>
                              </td>

                              <td>
                                <div className="row-actions">
                                  <button
                                    className="table-action edit-action"
                                    type="button"
                                    onClick={() =>
                                      openEditEmployee(employee)
                                    }
                                  >
                                    Изменить
                                  </button>

                                  <button
                                    className={`table-action ${
                                      employee.isActive
                                        ? 'deactivate-action'
                                        : 'activate-action'
                                    }`}
                                    type="button"
                                    onClick={() =>
                                      void toggleEmployee(
                                        employee,
                                      )
                                    }
                                  >
                                    {employee.isActive
                                      ? 'В архив'
                                      : 'Восстановить'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                ) : activeSection === 'equipment' ? (
                  filteredEquipment.length === 0 ? (
                    <div className="state-message">
                      <div className="state-icon">⚙</div>

                      <h3>
                        {equipment.length === 0
                          ? 'Оборудование пока не добавлено'
                          : 'Ничего не найдено'}
                      </h3>

                      <p>
                        Измените параметры поиска или добавьте оборудование в реестр.
                      </p>
                    </div>
                  ) : (
                    <div className="table-wrapper">
                      <table>
                        <thead>
                          <tr>
                            <th>ИНВЕНТАРНЫЙ НОМЕР</th>
                            <th>НАИМЕНОВАНИЕ</th>
                            <th>ТИП</th>
                            <th>ПОДРАЗДЕЛЕНИЕ</th>
                            <th>СТАТУС</th>
                            <th>ВВЕДЕНО В ЭКСПЛУАТАЦИЮ</th>
                            <th>ДЕЙСТВИЯ</th>
                          </tr>
                        </thead>

                        <tbody>
                          {filteredEquipment.map((item) => (
                            <tr key={item.id}>
                              <td>
                                <strong>
                                  {item.inventoryNumber}
                                </strong>
                              </td>

                              <td>
                                <div className="department-name">
                                  <span className="department-symbol">
                                    ⚙
                                  </span>

                                  {item.name}
                                </div>
                              </td>

                              <td>{item.type}</td>

                              <td>
                                {item.department?.name ??
                                  'Не указано'}
                              </td>

                              <td>
                                <span
                                  className={`status-badge ${getEquipmentStatusClass(
                                    item.status,
                                  )}`}
                                >
                                  <span />
                                  {getEquipmentStatusLabel(
                                    item.status,
                                  )}
                                </span>
                              </td>

                              <td>
                                {item.commissionedAt
                                  ? new Date(
                                      item.commissionedAt,
                                    ).toLocaleDateString('ru-RU')
                                  : '—'}
                              </td>

                              <td>
                                <div className="row-actions">
                                  {item.status !==
                                    'DECOMMISSIONED' && (
                                    <>
                                      <button
                                        className="table-action edit-action"
                                        type="button"
                                        onClick={() =>
                                          openEditEquipment(item)
                                        }
                                      >
                                        Изменить
                                      </button>

                                      <button
                                        className="table-action deactivate-action"
                                        type="button"
                                        onClick={() =>
                                          void decommissionEquipment(
                                            item,
                                          )
                                        }
                                      >
                                        Списать
                                      </button>
                                    </>
                                  )}

                                  {item.status ===
                                    'DECOMMISSIONED' && (
                                    <span className="description-cell">
                                      Архив
                                    </span>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                ) : filteredMaterials.length === 0 ? (
                  <div className="state-message">
                    <div className="state-icon">▧</div>

                    <h3>
                      {materials.length === 0
                        ? 'Материалов пока нет'
                        : 'Ничего не найдено'}
                    </h3>

                    <p>
                      Измените поисковый запрос или добавьте новый материал в справочник.
                    </p>
                  </div>
                ) : (
                  <div className="table-wrapper">
                    <table>
                      <thead>
                        <tr>
                          <th>АРТИКУЛ</th>
                          <th>НАИМЕНОВАНИЕ</th>
                          <th>ЕД. ИЗМЕРЕНИЯ</th>
                          <th>МИНИМАЛЬНЫЙ ОСТАТОК</th>
                          <th>ОПИСАНИЕ</th>
                          <th>СТАТУС</th>
                          <th>ДЕЙСТВИЯ</th>
                        </tr>
                      </thead>

                      <tbody>
                        {filteredMaterials.map((material) => (
                          <tr key={material.id}>
                            <td>
                              <strong>{material.sku}</strong>
                            </td>

                            <td>
                              <div className="department-name">
                                <span className="department-symbol">
                                  ▧
                                </span>

                                {material.name}
                              </div>
                            </td>

                            <td>{material.unit}</td>

                            <td>
                              {Number(
                                material.minimumStock,
                              ).toLocaleString('ru-RU', {
                                maximumFractionDigits: 3,
                              })}
                            </td>

                            <td className="description-cell">
                              {material.description || '—'}
                            </td>

                            <td>
                              <span
                                className={`status-badge ${
                                  material.isActive
                                    ? 'active-badge'
                                    : 'inactive-badge'
                                }`}
                              >
                                <span />

                                {material.isActive
                                  ? 'Активен'
                                  : 'В архиве'}
                              </span>
                            </td>

                            <td>
                              <div className="row-actions">
                                {material.isActive && (
                                  <>
                                    <button
                                      className="table-action edit-action"
                                      type="button"
                                      onClick={() =>
                                        openEditMaterial(
                                          material,
                                        )
                                      }
                                    >
                                      Изменить
                                    </button>

                                    <button
                                      className="table-action deactivate-action"
                                      type="button"
                                      onClick={() =>
                                        void archiveMaterial(
                                          material,
                                        )
                                      }
                                    >
                                      В архив
                                    </button>
                                  </>
                                )}

                                {!material.isActive && (
                                  <span className="description-cell">
                                    Архив
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="table-footer">
                  <span>
                    Источник данных: <strong>PostgreSQL</strong>
                  </span>

                  <span>
                    API:{' '}
                    <strong>
                      {activeSection === 'departments'
                        ? '/api/departments'
                        : activeSection === 'employees'
                          ? '/api/employees'
                          : activeSection === 'equipment'
                            ? '/api/equipment'
                            : '/api/materials'}
                    </strong>
                  </span>
                </div>
              </section>

              {activeSection === 'equipment' && (
                <div className="equipment-summary">
                  <span>
                    На обслуживании:{' '}
                    <strong>
                      {equipmentMaintenanceCount}
                    </strong>
                  </span>

                  <span>
                    Списано:{' '}
                    <strong>
                      {decommissionedEquipmentCount}
                    </strong>
                  </span>
                </div>
              )}
            </>
          )}

          {/* ==================================================
              СКЛАДЫ
             ================================================== */}

          {activeSection === 'warehouses' && (
            <WarehousesSection />
          )}

          {/* ==================================================
              ПРОДУКЦИЯ
             ================================================== */}

          {activeSection === 'products' && (
            <ProductsSection />
          )}

          {/* ==================================================
              ПРОИЗВОДСТВЕННЫЕ ЗАКАЗЫ
             ================================================== */}

          {activeSection === 'orders' && (
            <ProductionOrdersSection />
          )}

          {/* ==================================================
              ПРОИЗВОДСТВЕННЫЕ ОПЕРАЦИИ
             ================================================== */}

          {activeSection === 'operations' && (
            <ProductionOperationsSection />
          )}

          {/* ==================================================
              КОНТРОЛЬ КАЧЕСТВА
             ================================================== */}

          {activeSection === 'quality' && (
            <QualitySection />
          )}

          {/* ==================================================
              ОБСЛУЖИВАНИЕ
             ================================================== */}

          {activeSection === 'maintenance' && (
            <MaintenanceSection />
          )}

          {/* ==================================================
              НЕИЗВЕСТНЫЙ РАЗДЕЛ
             ================================================== */}

          {!isDataSection && !isStandaloneSection && (
            <section className="placeholder-card">
              <div className="eyebrow">
                РАЗДЕЛ СИСТЕМЫ
              </div>

              <h1>{currentTitle}</h1>

              <p>
                Неизвестный раздел системы.
              </p>

              <button
                className="secondary-button"
                type="button"
                onClick={() => changeSection('overview')}
              >
                Вернуться к обзору
              </button>
            </section>
          )}

          <footer className="page-footer">
            <span>ProdMaster © 2026</span>
            <span>Система управления производством</span>
          </footer>
        </div>
      </main>

      {/* ========================================================
          ОБЩЕЕ МОДАЛЬНОЕ ОКНО
         ======================================================== */}

      {modalOpen && (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeModal();
            }
          }}
        >
          <section
            className="department-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
          >
            <div className="modal-heading">
              <div>
                <div className="eyebrow">
                  {activeSection === 'departments'
                    ? 'СТРУКТУРА ПРЕДПРИЯТИЯ'
                    : activeSection === 'employees'
                      ? 'УПРАВЛЕНИЕ ПЕРСОНАЛОМ'
                      : activeSection === 'equipment'
                        ? 'УЧЁТ ОБОРУДОВАНИЯ'
                        : 'УЧЁТ МАТЕРИАЛЬНЫХ РЕСУРСОВ'}
                </div>

                <h2 id="modal-title">
                  {activeSection === 'departments'
                    ? editingDepartment
                      ? 'Редактирование подразделения'
                      : 'Новое подразделение'
                    : activeSection === 'employees'
                      ? editingEmployee
                        ? 'Редактирование сотрудника'
                        : 'Новый сотрудник'
                      : activeSection === 'equipment'
                        ? editingEquipment
                          ? 'Редактирование оборудования'
                          : 'Новое оборудование'
                        : editingMaterial
                          ? 'Редактирование материала'
                          : 'Новый материал'}
                </h2>

                <p>
                  {activeSection === 'departments'
                    ? 'Заполните основные сведения о подразделении.'
                    : activeSection === 'employees'
                      ? 'Укажите персональные и рабочие данные сотрудника.'
                      : activeSection === 'equipment'
                        ? 'Заполните сведения об оборудовании и его размещении.'
                        : 'Укажите артикул, название, единицу измерения и нормативный остаток материала.'}
                </p>
              </div>

              <button
                className="modal-close"
                type="button"
                onClick={closeModal}
                disabled={saving}
                aria-label="Закрыть"
              >
                ×
              </button>
            </div>

            {/* ФОРМА ПОДРАЗДЕЛЕНИЯ */}

            {activeSection === 'departments' ? (
              <form onSubmit={saveDepartment}>
                <div className="form-field">
                  <label htmlFor="department-name">
                    Название подразделения <span>*</span>
                  </label>

                  <input
                    id="department-name"
                    type="text"
                    minLength={2}
                    maxLength={120}
                    required
                    autoFocus
                    value={departmentForm.name}
                    onChange={(event) =>
                      setDepartmentForm((current) => ({
                        ...current,
                        name: event.target.value,
                      }))
                    }
                    placeholder="Например, Производственный цех"
                  />

                  <div className="field-hint">
                    От 2 до 120 символов
                  </div>
                </div>

                <div className="form-field">
                  <label htmlFor="department-description">
                    Описание
                  </label>

                  <textarea
                    id="department-description"
                    rows={4}
                    maxLength={1000}
                    value={departmentForm.description}
                    onChange={(event) =>
                      setDepartmentForm((current) => ({
                        ...current,
                        description: event.target.value,
                      }))
                    }
                    placeholder="Краткое описание функций подразделения..."
                  />

                  <div className="field-hint">
                    {departmentForm.description.length} / 1000 символов
                  </div>
                </div>

                <label className="form-checkbox">
                  <input
                    type="checkbox"
                    checked={departmentForm.isActive}
                    onChange={(event) =>
                      setDepartmentForm((current) => ({
                        ...current,
                        isActive: event.target.checked,
                      }))
                    }
                  />

                  Подразделение активно
                </label>

                {actionError && (
                  <div className="modal-error">
                    {actionError}
                  </div>
                )}

                <div className="modal-actions">
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={closeModal}
                    disabled={saving}
                  >
                    Отмена
                  </button>

                  <button
                    className="primary-button"
                    type="submit"
                    disabled={saving}
                  >
                    {saving
                      ? 'Сохранение...'
                      : editingDepartment
                        ? 'Сохранить изменения'
                        : 'Создать подразделение'}
                  </button>
                </div>
              </form>
            ) : activeSection === 'employees' ? (
              /* ФОРМА СОТРУДНИКА */

              <form onSubmit={saveEmployee}>
                <div className="form-field">
                  <label htmlFor="employee-number">
                    Табельный номер <span>*</span>
                  </label>

                  <input
                    id="employee-number"
                    type="text"
                    required
                    minLength={2}
                    maxLength={50}
                    autoFocus
                    value={employeeForm.personnelNumber}
                    onChange={(event) =>
                      setEmployeeForm((current) => ({
                        ...current,
                        personnelNumber: event.target.value,
                      }))
                    }
                    placeholder="Например, EMP-003"
                  />

                  <div className="field-hint">
                    От 2 до 50 символов
                  </div>
                </div>

                <div className="form-field">
                  <label htmlFor="employee-name">
                    ФИО сотрудника <span>*</span>
                  </label>

                  <input
                    id="employee-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={200}
                    value={employeeForm.fullName}
                    onChange={(event) =>
                      setEmployeeForm((current) => ({
                        ...current,
                        fullName: event.target.value,
                      }))
                    }
                    placeholder="Иванов Иван Иванович"
                  />

                  <div className="field-hint">
                    От 2 до 200 символов
                  </div>
                </div>

                <div className="form-field">
                  <label htmlFor="employee-position">
                    Должность <span>*</span>
                  </label>

                  <input
                    id="employee-position"
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={employeeForm.position}
                    onChange={(event) =>
                      setEmployeeForm((current) => ({
                        ...current,
                        position: event.target.value,
                      }))
                    }
                    placeholder="Например, Оператор станка"
                  />

                  <div className="field-hint">
                    От 2 до 120 символов
                  </div>
                </div>

                <div className="form-field">
                  <label htmlFor="employee-department">
                    Подразделение <span>*</span>
                  </label>

                  <select
                    id="employee-department"
                    required
                    value={employeeForm.departmentId}
                    onChange={(event) =>
                      setEmployeeForm((current) => ({
                        ...current,
                        departmentId: event.target.value,
                      }))
                    }
                  >
                    <option value="">
                      Выберите подразделение
                    </option>

                    {departments
                      .filter(
                        (department) =>
                          department.isActive ||
                          department.id ===
                            employeeForm.departmentId,
                      )
                      .map((department) => (
                        <option
                          key={department.id}
                          value={department.id}
                        >
                          {department.name}
                          {!department.isActive
                            ? ' (неактивно)'
                            : ''}
                        </option>
                      ))}
                  </select>

                  <div className="field-hint">
                    В списке отображаются действующие подразделения.
                  </div>
                </div>

                <label className="form-checkbox">
                  <input
                    type="checkbox"
                    checked={employeeForm.isActive}
                    onChange={(event) =>
                      setEmployeeForm((current) => ({
                        ...current,
                        isActive: event.target.checked,
                      }))
                    }
                  />

                  Сотрудник активен
                </label>

                {actionError && (
                  <div className="modal-error">
                    {actionError}
                  </div>
                )}

                <div className="modal-actions">
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={closeModal}
                    disabled={saving}
                  >
                    Отмена
                  </button>

                  <button
                    className="primary-button"
                    type="submit"
                    disabled={saving}
                  >
                    {saving
                      ? 'Сохранение...'
                      : editingEmployee
                        ? 'Сохранить изменения'
                        : 'Добавить сотрудника'}
                  </button>
                </div>
              </form>
            ) : activeSection === 'equipment' ? (
              /* ФОРМА ОБОРУДОВАНИЯ */

              <form onSubmit={saveEquipment}>
                <div className="form-field">
                  <label htmlFor="equipment-inventory">
                    Инвентарный номер <span>*</span>
                  </label>

                  <input
                    id="equipment-inventory"
                    type="text"
                    required
                    minLength={2}
                    maxLength={50}
                    autoFocus
                    value={equipmentForm.inventoryNumber}
                    onChange={(event) =>
                      setEquipmentForm((current) => ({
                        ...current,
                        inventoryNumber: event.target.value,
                      }))
                    }
                    placeholder="Например, EQ-001"
                  />

                  <div className="field-hint">
                    От 2 до 50 символов
                  </div>
                </div>

                <div className="form-field">
                  <label htmlFor="equipment-name">
                    Наименование оборудования <span>*</span>
                  </label>

                  <input
                    id="equipment-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={200}
                    value={equipmentForm.name}
                    onChange={(event) =>
                      setEquipmentForm((current) => ({
                        ...current,
                        name: event.target.value,
                      }))
                    }
                    placeholder="Например, Токарный станок"
                  />

                  <div className="field-hint">
                    От 2 до 200 символов
                  </div>
                </div>

                <div className="form-field">
                  <label htmlFor="equipment-type">
                    Тип оборудования <span>*</span>
                  </label>

                  <input
                    id="equipment-type"
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={equipmentForm.type}
                    onChange={(event) =>
                      setEquipmentForm((current) => ({
                        ...current,
                        type: event.target.value,
                      }))
                    }
                    placeholder="Например, Металлорежущее оборудование"
                  />

                  <div className="field-hint">
                    От 2 до 120 символов
                  </div>
                </div>

                <div className="form-field">
                  <label htmlFor="equipment-department">
                    Подразделение <span>*</span>
                  </label>

                  <select
                    id="equipment-department"
                    required
                    value={equipmentForm.departmentId}
                    onChange={(event) =>
                      setEquipmentForm((current) => ({
                        ...current,
                        departmentId: event.target.value,
                      }))
                    }
                  >
                    <option value="">
                      Выберите подразделение
                    </option>

                    {departments
                      .filter(
                        (department) =>
                          department.isActive ||
                          department.id ===
                            equipmentForm.departmentId,
                      )
                      .map((department) => (
                        <option
                          key={department.id}
                          value={department.id}
                        >
                          {department.name}
                          {!department.isActive
                            ? ' (неактивно)'
                            : ''}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor="equipment-status">
                    Статус
                  </label>

                  <select
                    id="equipment-status"
                    value={equipmentForm.status}
                    onChange={(event) =>
                      setEquipmentForm((current) => ({
                        ...current,
                        status: event.target.value as EquipmentStatus,
                      }))
                    }
                  >
                    {equipmentStatuses
                      .filter(
                        (status) =>
                          status.value !== 'DECOMMISSIONED',
                      )
                      .map((status) => (
                        <option
                          key={status.value}
                          value={status.value}
                        >
                          {status.label}
                        </option>
                      ))}
                  </select>

                  <div className="field-hint">
                    Для списания используется отдельное действие в реестре.
                  </div>
                </div>

                <div className="form-field">
                  <label htmlFor="equipment-date">
                    Дата ввода в эксплуатацию
                  </label>

                  <input
                    id="equipment-date"
                    type="date"
                    value={equipmentForm.commissionedAt}
                    onChange={(event) =>
                      setEquipmentForm((current) => ({
                        ...current,
                        commissionedAt: event.target.value,
                      }))
                    }
                  />

                  <div className="field-hint">
                    Поле необязательное. Оставьте пустым, если дата неизвестна.
                  </div>
                </div>

                {actionError && (
                  <div className="modal-error">
                    {actionError}
                  </div>
                )}

                <div className="modal-actions">
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={closeModal}
                    disabled={saving}
                  >
                    Отмена
                  </button>

                  <button
                    className="primary-button"
                    type="submit"
                    disabled={saving}
                  >
                    {saving
                      ? 'Сохранение...'
                      : editingEquipment
                        ? 'Сохранить изменения'
                        : 'Добавить оборудование'}
                  </button>
                </div>
              </form>
            ) : (
              /* ФОРМА МАТЕРИАЛА */

              <form onSubmit={saveMaterial}>
                <div className="form-field">
                  <label htmlFor="material-sku">
                    Артикул материала <span>*</span>
                  </label>

                  <input
                    id="material-sku"
                    type="text"
                    required
                    minLength={2}
                    maxLength={50}
                    autoFocus
                    value={materialForm.sku}
                    onChange={(event) =>
                      setMaterialForm((current) => ({
                        ...current,
                        sku: event.target.value,
                      }))
                    }
                    placeholder="Например, MAT-001"
                  />

                  <div className="field-hint">
                    От 2 до 50 символов
                  </div>
                </div>

                <div className="form-field">
                  <label htmlFor="material-name">
                    Наименование материала <span>*</span>
                  </label>

                  <input
                    id="material-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={200}
                    value={materialForm.name}
                    onChange={(event) =>
                      setMaterialForm((current) => ({
                        ...current,
                        name: event.target.value,
                      }))
                    }
                    placeholder="Например, Стальной лист"
                  />

                  <div className="field-hint">
                    От 2 до 200 символов
                  </div>
                </div>

                <div className="form-field">
                  <label htmlFor="material-unit">
                    Единица измерения <span>*</span>
                  </label>

                  <input
                    id="material-unit"
                    type="text"
                    required
                    minLength={1}
                    maxLength={30}
                    value={materialForm.unit}
                    onChange={(event) =>
                      setMaterialForm((current) => ({
                        ...current,
                        unit: event.target.value,
                      }))
                    }
                    placeholder="Например, кг, шт., м"
                  />

                  <div className="field-hint">
                    От 1 до 30 символов
                  </div>
                </div>

                <div className="form-field">
                  <label htmlFor="material-minimum-stock">
                    Минимальный остаток <span>*</span>
                  </label>

                  <input
                    id="material-minimum-stock"
                    type="number"
                    required
                    min="0"
                    step="0.001"
                    value={materialForm.minimumStock}
                    onChange={(event) =>
                      setMaterialForm((current) => ({
                        ...current,
                        minimumStock: event.target.value,
                      }))
                    }
                    placeholder="0"
                  />

                  <div className="field-hint">
                    Неотрицательное число, до трёх знаков после запятой.
                  </div>
                </div>

                <div className="form-field">
                  <label htmlFor="material-description">
                    Описание
                  </label>

                  <textarea
                    id="material-description"
                    rows={4}
                    maxLength={1000}
                    value={materialForm.description}
                    onChange={(event) =>
                      setMaterialForm((current) => ({
                        ...current,
                        description: event.target.value,
                      }))
                    }
                    placeholder="Дополнительные сведения о материале..."
                  />

                  <div className="field-hint">
                    {materialForm.description.length} / 1000 символов
                  </div>
                </div>

                {actionError && (
                  <div className="modal-error">
                    {actionError}
                  </div>
                )}

                <div className="modal-actions">
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={closeModal}
                    disabled={saving}
                  >
                    Отмена
                  </button>

                  <button
                    className="primary-button"
                    type="submit"
                    disabled={saving}
                  >
                    {saving
                      ? 'Сохранение...'
                      : editingMaterial
                        ? 'Сохранить изменения'
                        : 'Добавить материал'}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default App;