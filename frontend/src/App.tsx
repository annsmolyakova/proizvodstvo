
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  departmentsApi,
  employeesApi,
  type Department,
  type Employee,
} from './api/client';
import './App.css';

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

const menuItems: MenuItem[] = [
  { title: 'Обзор', icon: '◈', section: 'overview' },
  { title: 'Подразделения', icon: '▦', section: 'departments' },
  { title: 'Сотрудники', icon: '♙', section: 'employees' },
  { title: 'Оборудование', icon: '⚙', section: 'equipment' },
  { title: 'Материалы', icon: '▧', section: 'materials' },
  { title: 'Склады', icon: '▤', section: 'warehouses' },
  { title: 'Продукция', icon: '◇', section: 'products' },
  { title: 'Производственные заказы', icon: '▣', section: 'orders' },
  { title: 'Производственные операции', icon: '⇄', section: 'operations' },
  { title: 'Контроль качества', icon: '✓', section: 'quality' },
  { title: 'Обслуживание', icon: '🔧', section: 'maintenance' },
];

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

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function App() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');

  const [activeSection, setActiveSection] = useState('departments');
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);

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

  const currentTitle =
    menuItems.find((item) => item.section === activeSection)?.title ?? 'Обзор';

  const loadDepartments = useCallback(async () => {
    const data = await departmentsApi.getAll();
    setDepartments(data);
  }, []);

  const loadEmployees = useCallback(async () => {
    const data = await employeesApi.getAll();
    setEmployees(data);
  }, []);

  const loadCurrentSection = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      if (activeSection === 'departments') {
        await loadDepartments();
      } else if (activeSection === 'employees') {
        await Promise.all([loadEmployees(), loadDepartments()]);
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Не удалось загрузить данные.'));
    } finally {
      setLoading(false);
    }
  }, [activeSection, loadDepartments, loadEmployees]);

  useEffect(() => {
    void loadCurrentSection();
  }, [loadCurrentSection]);

  const filteredDepartments = useMemo(() => {
    const query = search.trim().toLowerCase();

    return departments.filter((department) => {
      const matchesSearch =
        department.name.toLowerCase().includes(query) ||
        (department.description ?? '').toLowerCase().includes(query);

      return matchesSearch && (showInactive || department.isActive);
    });
  }, [departments, search, showInactive]);

  const filteredEmployees = useMemo(() => {
    const query = search.trim().toLowerCase();

    return employees.filter((employee) => {
      const matchesSearch =
        employee.fullName.toLowerCase().includes(query) ||
        employee.personnelNumber.toLowerCase().includes(query) ||
        employee.position.toLowerCase().includes(query) ||
        (employee.department?.name ?? '').toLowerCase().includes(query);

      return matchesSearch && (showInactive || employee.isActive);
    });
  }, [employees, search, showInactive]);

  const activeDepartmentCount = departments.filter(
    (item) => item.isActive,
  ).length;

  const activeEmployeeCount = employees.filter(
    (item) => item.isActive,
  ).length;

  const closeModal = () => {
    if (saving) return;

    setModalOpen(false);
    setEditingDepartment(null);
    setEditingEmployee(null);
    setDepartmentForm(emptyDepartmentForm);
    setEmployeeForm(emptyEmployeeForm);
    setActionError('');
  };

  // Подразделения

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

  const saveDepartment = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const name = departmentForm.name.trim();
    const description = departmentForm.description.trim();

    if (name.length < 2 || name.length > 120) {
      setActionError('Название должно содержать от 2 до 120 символов.');
      return;
    }

    if (description.length > 1000) {
      setActionError('Описание не должно превышать 1000 символов.');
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
        await departmentsApi.update(editingDepartment.id, payload);
        setNotice('Изменения подразделения сохранены.');
      } else {
        await departmentsApi.create(payload);
        setNotice('Подразделение успешно создано.');
      }

      setModalOpen(false);
      setEditingDepartment(null);
      setDepartmentForm(emptyDepartmentForm);
      await loadDepartments();
    } catch (err) {
      setActionError(getErrorMessage(err, 'Не удалось сохранить подразделение.'));
    } finally {
      setSaving(false);
    }
  };

  const toggleDepartment = async (department: Department) => {
    const action = department.isActive ? 'деактивировать' : 'активировать';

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
        await departmentsApi.update(department.id, { isActive: true });
      }

      setNotice(
        department.isActive
          ? 'Подразделение деактивировано.'
          : 'Подразделение восстановлено.',
      );

      await loadDepartments();
    } catch (err) {
      setActionError(
        getErrorMessage(err, 'Не удалось изменить статус подразделения.'),
      );
    }
  };

  // Сотрудники

  const openCreateEmployee = () => {
    setEditingEmployee(null);
    setEmployeeForm({
      ...emptyEmployeeForm,
      departmentId: departments.find((item) => item.isActive)?.id ?? '',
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

  const saveEmployee = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const personnelNumber = employeeForm.personnelNumber.trim();
    const fullName = employeeForm.fullName.trim();
    const position = employeeForm.position.trim();

    if (!personnelNumber || !fullName || !position) {
      setActionError('Заполните все обязательные поля.');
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
        await employeesApi.update(editingEmployee.id, payload);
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
      setActionError(getErrorMessage(err, 'Не удалось сохранить сотрудника.'));
    } finally {
      setSaving(false);
    }
  };

  const toggleEmployee = async (employee: Employee) => {
    const action = employee.isActive ? 'деактивировать' : 'восстановить';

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
        await employeesApi.update(employee.id, { isActive: true });
      }

      setNotice(
        employee.isActive
          ? 'Сотрудник перемещён в архив.'
          : 'Сотрудник восстановлен.',
      );

      await loadEmployees();
    } catch (err) {
      setActionError(
        getErrorMessage(err, 'Не удалось изменить статус сотрудника.'),
      );
    }
  };

  const refresh = () => {
    setNotice('');
    setActionError('');
    void loadCurrentSection();
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">P</div>
          <div>
            <div className="brand-name">ProdMaster</div>
            <div className="brand-caption">PRODUCTION SYSTEM</div>
          </div>
        </div>

        <div className="sidebar-label">РАБОЧЕЕ ПРОСТРАНСТВО</div>

        <nav className="navigation">
          {menuItems.map((item) => (
            <button
              key={item.section}
              className={`nav-item ${
                activeSection === item.section ? 'active' : ''
              }`}
              onClick={() => {
                setActiveSection(item.section);
                setSearch('');
                setShowInactive(false);
                setNotice('');
                setActionError('');
                setError('');
              }}
              type="button"
            >
              <span className="nav-icon">{item.icon}</span>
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
              <div className="status-title">Система запущена</div>
              <div className="status-caption">ProdMaster API</div>
            </div>
          </div>
          <div className="sidebar-version">Production Management System</div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">
            <span>Рабочее пространство</span>
            <span className="breadcrumb-divider">/</span>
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
          {(activeSection === 'departments' ||
            activeSection === 'employees') && (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">
                    {activeSection === 'departments'
                      ? 'СТРУКТУРА ПРЕДПРИЯТИЯ'
                      : 'УПРАВЛЕНИЕ ПЕРСОНАЛОМ'}
                  </div>
                  <h1>{currentTitle}</h1>
                  <p className="page-description">
                    {activeSection === 'departments'
                      ? 'Управление организационной структурой предприятия.'
                      : 'Учёт сотрудников, их должностей и принадлежности к подразделениям.'}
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
                        : openCreateEmployee
                    }
                  >
                    <span>+</span>{' '}
                    {activeSection === 'departments'
                      ? 'Добавить подразделение'
                      : 'Добавить сотрудника'}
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

              <section className="stats-grid">
                <div className="stat-card">
                  <div className="stat-top">
                    <span>
                      {activeSection === 'departments'
                        ? 'Всего подразделений'
                        : 'Всего сотрудников'}
                    </span>
                    <span className="stat-icon blue">
                      {activeSection === 'departments' ? '▦' : '♙'}
                    </span>
                  </div>
                  <div className="stat-value">
                    {activeSection === 'departments'
                      ? departments.length
                      : employees.length}
                  </div>
                  <div className="stat-note">Записей в базе данных</div>
                </div>

                <div className="stat-card">
                  <div className="stat-top">
                    <span>Активные</span>
                    <span className="stat-icon green">✓</span>
                  </div>
                  <div className="stat-value">
                    {activeSection === 'departments'
                      ? activeDepartmentCount
                      : activeEmployeeCount}
                  </div>
                  <div className="stat-note">Действующие записи</div>
                </div>

                <div className="stat-card">
                  <div className="stat-top">
                    <span>Неактивные</span>
                    <span className="stat-icon gray">—</span>
                  </div>
                  <div className="stat-value">
                    {activeSection === 'departments'
                      ? departments.length - activeDepartmentCount
                      : employees.length - activeEmployeeCount}
                  </div>
                  <div className="stat-note">Архивные записи</div>
                </div>
              </section>

              <section className="content-card">
                <div className="card-heading">
                  <div>
                    <h2>
                      {activeSection === 'departments'
                        ? 'Список подразделений'
                        : 'Список сотрудников'}
                    </h2>
                    <p>
                      Данные загружаются непосредственно из базы данных.
                    </p>
                  </div>
                  <div className="record-count">
                    {activeSection === 'departments'
                      ? filteredDepartments.length
                      : filteredEmployees.length}{' '}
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
                          : 'Поиск по ФИО, табельному номеру, должности...'
                      }
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                  </div>

                  <label className="inactive-filter">
                    <input
                      type="checkbox"
                      checked={showInactive}
                      onChange={(event) =>
                        setShowInactive(event.target.checked)
                      }
                    />
                    Показывать неактивные
                  </label>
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
                          {filteredDepartments.map((department) => (
                            <tr key={department.id}>
                              <td>
                                <div className="department-name">
                                  <span className="department-symbol">▦</span>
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
                                  {department.isActive ? 'Активно' : 'Неактивно'}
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
                                      openEditDepartment(department)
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
                                      void toggleDepartment(department)
                                    }
                                  >
                                    {department.isActive
                                      ? 'Отключить'
                                      : 'Активировать'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                ) : filteredEmployees.length === 0 ? (
                  <div className="state-message">
                    <div className="state-icon">♙</div>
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
                              <strong>{employee.personnelNumber}</strong>
                            </td>
                            <td>
                              <div className="department-name">
                                <span className="department-symbol">♙</span>
                                {employee.fullName}
                              </div>
                            </td>
                            <td>{employee.position}</td>
                            <td>
                              {employee.department?.name ?? 'Не указано'}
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
                                {employee.isActive ? 'Активен' : 'В архиве'}
                              </span>
                            </td>
                            <td>
                              <div className="row-actions">
                                <button
                                  className="table-action edit-action"
                                  type="button"
                                  onClick={() => openEditEmployee(employee)}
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
                                    void toggleEmployee(employee)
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
                        : '/api/employees'}
                    </strong>
                  </span>
                </div>
              </section>
            </>
          )}

          {activeSection !== 'departments' &&
            activeSection !== 'employees' && (
              <section className="placeholder-card">
                <div className="eyebrow">РАЗДЕЛ СИСТЕМЫ</div>
                <h1>{currentTitle}</h1>
                <p>
                  Этот раздел будет подключён на следующем этапе разработки
                  ProdMaster.
                </p>
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => setActiveSection('departments')}
                >
                  Вернуться к подразделениям
                </button>
              </section>
            )}

          <footer className="page-footer">
            <span>ProdMaster © 2026</span>
            <span>Система управления производством</span>
          </footer>
        </div>
      </main>

      {modalOpen && (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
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
                  {editingEmployee || activeSection === 'employees'
                    ? 'УПРАВЛЕНИЕ ПЕРСОНАЛОМ'
                    : 'СТРУКТУРА ПРЕДПРИЯТИЯ'}
                </div>
                <h2 id="modal-title">
                  {activeSection === 'departments'
                    ? editingDepartment
                      ? 'Редактирование подразделения'
                      : 'Новое подразделение'
                    : editingEmployee
                      ? 'Редактирование сотрудника'
                      : 'Новый сотрудник'}
                </h2>
                <p>
                  {activeSection === 'departments'
                    ? 'Заполните основные сведения о подразделении.'
                    : 'Укажите персональные и рабочие данные сотрудника.'}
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
                  <div className="field-hint">От 2 до 120 символов</div>
                </div>

                <div className="form-field">
                  <label htmlFor="department-description">Описание</label>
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
                  <div className="modal-error">{actionError}</div>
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
            ) : (
              <form onSubmit={saveEmployee}>
                <div className="form-field">
                  <label htmlFor="employee-number">
                    Табельный номер <span>*</span>
                  </label>
                  <input
                    id="employee-number"
                    type="text"
                    required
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
                </div>

                <div className="form-field">
                  <label htmlFor="employee-name">
                    ФИО сотрудника <span>*</span>
                  </label>
                  <input
                    id="employee-name"
                    type="text"
                    required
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
                </div>

                <div className="form-field">
                  <label htmlFor="employee-position">
                    Должность <span>*</span>
                  </label>
                  <input
                    id="employee-position"
                    type="text"
                    required
                    maxLength={150}
                    value={employeeForm.position}
                    onChange={(event) =>
                      setEmployeeForm((current) => ({
                        ...current,
                        position: event.target.value,
                      }))
                    }
                    placeholder="Например, Оператор станка"
                  />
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
                    <option value="">Выберите подразделение</option>
                    {departments
                      .filter(
                        (department) =>
                          department.isActive ||
                          department.id === employeeForm.departmentId,
                      )
                      .map((department) => (
                        <option key={department.id} value={department.id}>
                          {department.name}
                          {!department.isActive ? ' (неактивно)' : ''}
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
                  <div className="modal-error">{actionError}</div>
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
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default App;
