
import { useCallback, useEffect, useMemo, useState } from 'react';
import './QualitySection.css';

const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:3000')
  .replace(/\/+$/, '')
  .replace(/\/api$/, '');

const API = `${API_BASE}/api`;

type Order = {
  id: string;
  orderNumber: string;
  status?: string;
  plannedQuantity?: number | string;
  completedQuantity?: number | string;
  product?: {
    name?: string;
    sku?: string;
  };
};

type Operation = {
  id: string;
  name: string;
  sequenceNumber?: number;
  status?: string;
  completedQuantity?: number | string;
  plannedQuantity?: number | string;
};

type Employee = {
  id: string;
  fullName: string;
  personnelNumber?: string;
  position?: string;
  isActive?: boolean;
};

type Inspection = {
  id: string;
  productionOrderId: string;
  productionOperationId?: string | null;
  inspectorEmployeeId: string;
  inspectedQuantity: number | string;
  acceptedQuantity: number | string;
  rejectedQuantity: number | string;
  defectDescription?: string | null;
  createdAt: string;

  productionOrder?: {
    id: string;
    orderNumber: string;
  } | null;

  productionOperation?: {
    id: string;
    name: string;
    sequenceNumber?: number;
  } | null;

  inspector?: {
    id: string;
    fullName: string;
    personnelNumber?: string;
  } | null;
};

type FormState = {
  productionOrderId: string;
  productionOperationId: string;
  inspectorEmployeeId: string;
  inspectedQuantity: string;
  acceptedQuantity: string;
  rejectedQuantity: string;
  defectDescription: string;
};

const emptyForm: FormState = {
  productionOrderId: '',
  productionOperationId: '',
  inspectorEmployeeId: '',
  inspectedQuantity: '',
  acceptedQuantity: '',
  rejectedQuantity: '',
  defectDescription: '',
};

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (!response.ok) {
    let message = `Ошибка запроса: ${response.status}`;

    try {
      const data = await response.json();

      if (Array.isArray(data.message)) {
        message = data.message.join('. ');
      } else if (typeof data.message === 'string') {
        message = data.message;
      } else if (typeof data.error === 'string') {
        message = data.error;
      }
    } catch {
      // Если сервер вернул не JSON, оставляем стандартное сообщение.
    }

    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

function toNumber(value: number | string | null | undefined): number {
  const result = Number(value ?? 0);
  return Number.isFinite(result) ? result : 0;
}

function formatQuantity(value: number | string | null | undefined): string {
  return toNumber(value).toLocaleString('ru-RU', {
    maximumFractionDigits: 3,
  });
}

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleString('ru-RU');
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Произошла неизвестная ошибка';
}

export default function QualitySection() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [operations, setOperations] = useState<Operation[]>([]);
  const [inspections, setInspections] = useState<Inspection[]>([]);

  const [form, setForm] = useState<FormState>(emptyForm);
  const [search, setSearch] = useState('');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Загрузка производственных заказов.
  const loadOrders = useCallback(async (): Promise<Order[]> => {
    const data = await apiRequest<Order[]>('/production-orders');

    const orderList = Array.isArray(data) ? data : [];

    setOrders(orderList);

    return orderList;
  }, []);

  // Загрузка активных сотрудников.
  const loadEmployees = useCallback(async (): Promise<Employee[]> => {
    const data = await apiRequest<Employee[]>('/employees?isActive=true');

    const employeeList = Array.isArray(data)
      ? data.filter((employee) => employee.isActive !== false)
      : [];

    setEmployees(employeeList);

    return employeeList;
  }, []);

  // Загрузка проверок качества для всех заказов.
  const loadInspections = useCallback(async (orderList: Order[]) => {
    if (orderList.length === 0) {
      setInspections([]);
      return;
    }

    const results = await Promise.all(
      orderList.map(async (order) => {
        try {
          return await apiRequest<Inspection[]>(
            `/quality/order/${order.id}`,
          );
        } catch (requestError) {
          console.error(
            `Не удалось загрузить проверки заказа ${order.orderNumber}`,
            requestError,
          );

          return [];
        }
      }),
    );

    const allInspections = results
      .flat()
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() -
          new Date(a.createdAt).getTime(),
      );

    setInspections(allInspections);
  }, []);

  // Общая первоначальная загрузка данных.
  const loadInitialData = useCallback(async () => {
    setIsLoading(true);
    setError('');

    try {
      const [orderList] = await Promise.all([
        loadOrders(),
        loadEmployees(),
      ]);

      await loadInspections(orderList);
    } catch (requestError) {
      setError(
        `Не удалось загрузить данные: ${getErrorMessage(requestError)}`,
      );
    } finally {
      setIsLoading(false);
    }
  }, [loadOrders, loadEmployees, loadInspections]);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  // Загрузка производственных операций выбранного заказа.
  useEffect(() => {
    let cancelled = false;

    const loadOperations = async () => {
      if (!form.productionOrderId) {
        setOperations([]);
        return;
      }

      try {
        const data = await apiRequest<Operation[]>(
          `/production-operations/order/${form.productionOrderId}`,
        );

        if (!cancelled) {
          setOperations(Array.isArray(data) ? data : []);
        }
      } catch (requestError) {
        if (!cancelled) {
          setOperations([]);
          setError(
            `Не удалось загрузить операции: ${getErrorMessage(requestError)}`,
          );
        }
      }
    };

    void loadOperations();

    return () => {
      cancelled = true;
    };
  }, [form.productionOrderId]);

  // Расчёт статистики.
  const statistics = useMemo(() => {
    const inspected = inspections.reduce(
      (sum, item) => sum + toNumber(item.inspectedQuantity),
      0,
    );

    const accepted = inspections.reduce(
      (sum, item) => sum + toNumber(item.acceptedQuantity),
      0,
    );

    const rejected = inspections.reduce(
      (sum, item) => sum + toNumber(item.rejectedQuantity),
      0,
    );

    return {
      total: inspections.length,
      inspected,
      accepted,
      rejected,
      rejectionRate:
        inspected > 0 ? (rejected / inspected) * 100 : 0,
    };
  }, [inspections]);

  // Поиск по журналу проверок.
  const filteredInspections = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) {
      return inspections;
    }

    return inspections.filter((inspection) => {
      const orderNumber =
        inspection.productionOrder?.orderNumber ?? '';

      const operationName =
        inspection.productionOperation?.name ?? '';

      const inspectorName =
        inspection.inspector?.fullName ?? '';

      const description = inspection.defectDescription ?? '';

      return [
        orderNumber,
        operationName,
        inspectorName,
        description,
      ].some((value) => value.toLowerCase().includes(query));
    });
  }, [inspections, search]);

  const selectedOrder = orders.find(
    (order) => order.id === form.productionOrderId,
  );

  const selectedOperation = operations.find(
    (operation) => operation.id === form.productionOperationId,
  );

  const inspected = toNumber(form.inspectedQuantity);
  const accepted = toNumber(form.acceptedQuantity);
  const rejected = toNumber(form.rejectedQuantity);

  const quantityDifference = inspected - accepted - rejected;

  const canSave =
    Boolean(form.productionOrderId) &&
    Boolean(form.inspectorEmployeeId) &&
    Boolean(form.inspectedQuantity) &&
    inspected > 0 &&
    accepted >= 0 &&
    rejected >= 0 &&
    Math.abs(quantityDifference) < 0.000001 &&
    !isSaving;

  const updateForm = <K extends keyof FormState>(
    field: K,
    value: FormState[K],
  ) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const openForm = () => {
    setForm(emptyForm);
    setOperations([]);
    setError('');
    setSuccess('');
    setIsFormOpen(true);
  };

  const closeForm = () => {
    if (isSaving) {
      return;
    }

    setIsFormOpen(false);
    setForm(emptyForm);
    setOperations([]);
  };

  // Автоматическая корректировка количества при изменении проверенного объёма.
  const handleInspectedChange = (value: string) => {
    const nextInspected = toNumber(value);

    if (value === '') {
      setForm((previous) => ({
        ...previous,
        inspectedQuantity: '',
      }));
      return;
    }

    if (nextInspected >= 0) {
      setForm((previous) => {
        const nextAccepted = Math.min(
          toNumber(previous.acceptedQuantity),
          nextInspected,
        );

        const nextRejected = Math.min(
          toNumber(previous.rejectedQuantity),
          Math.max(0, nextInspected - nextAccepted),
        );

        return {
          ...previous,
          inspectedQuantity: value,
          acceptedQuantity:
            previous.acceptedQuantity === ''
              ? ''
              : String(nextAccepted),
          rejectedQuantity:
            previous.rejectedQuantity === ''
              ? ''
              : String(nextRejected),
        };
      });
    } else {
      updateForm('inspectedQuantity', value);
    }
  };

  // Сохранение проверки качества.
  const handleSave = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    setError('');
    setSuccess('');

    if (!form.productionOrderId) {
      setError('Выберите производственный заказ');
      return;
    }

    if (!form.inspectorEmployeeId) {
      setError('Выберите контролёра');
      return;
    }

    if (!form.inspectedQuantity || inspected <= 0) {
      setError('Укажите количество проверенных изделий');
      return;
    }

    if (accepted < 0 || rejected < 0) {
      setError('Количество изделий не может быть отрицательным');
      return;
    }

    if (Math.abs(quantityDifference) >= 0.000001) {
      setError(
        'Сумма годных и бракованных изделий должна равняться проверенному количеству',
      );
      return;
    }

    if (
      form.productionOperationId &&
      !selectedOperation
    ) {
      setError('Выбранная производственная операция не найдена');
      return;
    }

    const payload = {
      productionOrderId: form.productionOrderId,
      productionOperationId:
        form.productionOperationId || undefined,
      inspectorEmployeeId: form.inspectorEmployeeId,
      inspectedQuantity: inspected,
      acceptedQuantity: accepted,
      rejectedQuantity: rejected,
      defectDescription:
        form.defectDescription.trim() || undefined,
    };

    setIsSaving(true);

    try {
      await apiRequest<Inspection>('/quality', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setSuccess('Проверка качества успешно сохранена');
      setIsFormOpen(false);
      setForm(emptyForm);
      setOperations([]);

      await loadInitialData();
    } catch (requestError) {
      setError(
        `Не удалось сохранить проверку: ${getErrorMessage(requestError)}`,
      );
    } finally {
      setIsSaving(false);
    }
  };

  const getResult = (inspection: Inspection) => {
    const rejectedQuantity = toNumber(
      inspection.rejectedQuantity,
    );

    return rejectedQuantity > 0 ? 'Есть брак' : 'Принято';
  };

  return (
    <section className="quality-section">
      <div className="quality-header">
        <div>
          <h1>Контроль качества</h1>
          <p>
            Учёт результатов проверки продукции и производственных
            операций
          </p>
        </div>

        <button
          type="button"
          className="quality-primary-button"
          onClick={openForm}
        >
          + Добавить проверку
        </button>
      </div>

      {error && (
        <div className="quality-alert quality-alert-error">
          {error}
          <button
            type="button"
            onClick={() => setError('')}
            aria-label="Закрыть сообщение"
          >
            ×
          </button>
        </div>
      )}

      {success && (
        <div className="quality-alert quality-alert-success">
          {success}
          <button
            type="button"
            onClick={() => setSuccess('')}
            aria-label="Закрыть сообщение"
          >
            ×
          </button>
        </div>
      )}

      <div className="quality-statistics">
        <div className="quality-stat-card">
          <span>Всего проверок</span>
          <strong>{statistics.total}</strong>
        </div>

        <div className="quality-stat-card">
          <span>Проверено изделий</span>
          <strong>{formatQuantity(statistics.inspected)}</strong>
        </div>

        <div className="quality-stat-card">
          <span>Годных изделий</span>
          <strong>{formatQuantity(statistics.accepted)}</strong>
        </div>

        <div className="quality-stat-card">
          <span>Бракованных изделий</span>
          <strong>{formatQuantity(statistics.rejected)}</strong>
        </div>

        <div className="quality-stat-card">
          <span>Доля брака</span>
          <strong>{statistics.rejectionRate.toFixed(1)}%</strong>
        </div>
      </div>

      {isFormOpen && (
        <div className="quality-form-card">
          <div className="quality-form-heading">
            <div>
              <h2>Новая проверка качества</h2>
              <p>
                Заполните сведения о проверенной партии изделий
              </p>
            </div>

            <button
              type="button"
              className="quality-secondary-button"
              onClick={closeForm}
              disabled={isSaving}
            >
              Отмена
            </button>
          </div>

          <form onSubmit={handleSave}>
            <div className="quality-form-grid">
              <label>
                Производственный заказ *
                <select
                  value={form.productionOrderId}
                  onChange={(event) => {
                    setForm((previous) => ({
                      ...previous,
                      productionOrderId: event.target.value,
                      productionOperationId: '',
                    }));
                    setOperations([]);
                  }}
                  required
                >
                  <option value="">Выберите заказ</option>

                  {orders.map((order) => (
                    <option key={order.id} value={order.id}>
                      {order.orderNumber}
                      {order.product?.name
                        ? ` — ${order.product.name}`
                        : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Производственная операция
                <select
                  value={form.productionOperationId}
                  onChange={(event) =>
                    updateForm(
                      'productionOperationId',
                      event.target.value,
                    )
                  }
                  disabled={!form.productionOrderId}
                >
                  <option value="">
                    {selectedOrder?.status === 'COMPLETED'
                      ? 'Проверка всего заказа'
                      : 'Выберите операцию'}
                  </option>

                  {operations.map((operation) => (
                    <option
                      key={operation.id}
                      value={operation.id}
                    >
                      {operation.sequenceNumber
                        ? `${operation.sequenceNumber}. `
                        : ''}
                      {operation.name} — выполнено{' '}
                      {formatQuantity(operation.completedQuantity)}
                    </option>
                  ))}
                </select>

                <small>
                  Для проверки всей партии выберите пустое значение.
                  Такой контроль доступен после завершения заказа.
                </small>
              </label>

              <label>
                Контролёр *
                <select
                  value={form.inspectorEmployeeId}
                  onChange={(event) =>
                    updateForm(
                      'inspectorEmployeeId',
                      event.target.value,
                    )
                  }
                  required
                >
                  <option value="">Выберите сотрудника</option>

                  {employees.map((employee) => (
                    <option
                      key={employee.id}
                      value={employee.id}
                    >
                      {employee.fullName}
                      {employee.personnelNumber
                        ? ` (${employee.personnelNumber})`
                        : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Проверено изделий *
                <input
                  type="number"
                  min="0.001"
                  step="0.001"
                  value={form.inspectedQuantity}
                  onChange={(event) =>
                    handleInspectedChange(event.target.value)
                  }
                  placeholder="Например, 100"
                  required
                />
              </label>

              <label>
                Годных изделий *
                <input
                  type="number"
                  min="0"
                  step="0.001"
                  value={form.acceptedQuantity}
                  onChange={(event) =>
                    updateForm(
                      'acceptedQuantity',
                      event.target.value,
                    )
                  }
                  placeholder="Например, 95"
                  required
                />
              </label>

              <label>
                Бракованных изделий *
                <input
                  type="number"
                  min="0"
                  step="0.001"
                  value={form.rejectedQuantity}
                  onChange={(event) =>
                    updateForm(
                      'rejectedQuantity',
                      event.target.value,
                    )
                  }
                  placeholder="Например, 5"
                  required
                />
              </label>

              <label className="quality-description-field">
                Описание дефектов
                <textarea
                  rows={4}
                  maxLength={2000}
                  value={form.defectDescription}
                  onChange={(event) =>
                    updateForm(
                      'defectDescription',
                      event.target.value,
                    )
                  }
                  placeholder="Укажите выявленные дефекты, причины и примечания..."
                />
              </label>
            </div>

            <div className="quality-quantity-summary">
              <span>
                Проверено: <strong>{formatQuantity(inspected)}</strong>
              </span>

              <span>
                Годных: <strong>{formatQuantity(accepted)}</strong>
              </span>

              <span>
                Брак: <strong>{formatQuantity(rejected)}</strong>
              </span>

              <span
                className={
                  Math.abs(quantityDifference) < 0.000001 &&
                  inspected > 0
                    ? 'quality-quantity-valid'
                    : 'quality-quantity-invalid'
                }
              >
                Разница: {formatQuantity(quantityDifference)}
              </span>
            </div>

            <div className="quality-form-actions">
              <button
                type="button"
                className="quality-secondary-button"
                onClick={closeForm}
                disabled={isSaving}
              >
                Отмена
              </button>

              <button
                type="submit"
                className="quality-primary-button"
                disabled={!canSave}
              >
                {isSaving ? 'Сохранение...' : 'Сохранить проверку'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="quality-journal">
        <div className="quality-journal-heading">
          <div>
            <h2>Журнал проверок</h2>
            <p>История результатов контроля качества</p>
          </div>

          <input
            type="search"
            className="quality-search"
            placeholder="Поиск по заказу, операции, контролёру..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <div className="quality-table-wrapper">
          <table className="quality-table">
            <thead>
              <tr>
                <th>Дата</th>
                <th>Заказ</th>
                <th>Операция</th>
                <th>Контролёр</th>
                <th>Проверено</th>
                <th>Годных</th>
                <th>Брак</th>
                <th>Результат</th>
                <th>Описание дефектов</th>
              </tr>
            </thead>

            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="quality-empty">
                    Загрузка данных...
                  </td>
                </tr>
              ) : filteredInspections.length === 0 ? (
                <tr>
                  <td colSpan={9} className="quality-empty">
                    {search
                      ? 'По вашему запросу ничего не найдено'
                      : 'Проверки качества пока не проводились'}
                  </td>
                </tr>
              ) : (
                filteredInspections.map((inspection) => (
                  <tr key={inspection.id}>
                    <td>{formatDate(inspection.createdAt)}</td>

                    <td>
                      {inspection.productionOrder?.orderNumber ??
                        orders.find(
                          (order) =>
                            order.id === inspection.productionOrderId,
                        )?.orderNumber ??
                        '—'}
                    </td>

                    <td>
                      {inspection.productionOperation?.name ?? 'Весь заказ'}
                    </td>

                    <td>
                      {inspection.inspector?.fullName ?? '—'}
                    </td>

                    <td>
                      {formatQuantity(inspection.inspectedQuantity)}
                    </td>

                    <td>
                      {formatQuantity(inspection.acceptedQuantity)}
                    </td>

                    <td>
                      {formatQuantity(inspection.rejectedQuantity)}
                    </td>

                    <td>
                      <span
                        className={
                          toNumber(inspection.rejectedQuantity) > 0
                            ? 'quality-result quality-result-warning'
                            : 'quality-result quality-result-success'
                        }
                      >
                        {getResult(inspection)}
                      </span>
                    </td>

                    <td>
                      {inspection.defectDescription || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
