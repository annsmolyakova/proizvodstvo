
import { useCallback, useEffect, useState } from 'react';

const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:3000')
  .replace(/\/+$/, '')
  .replace(/\/api$/, '');

const API = `${API_BASE}/api`;

type Operation = {
  id: string;
  name: string;
  sequenceNumber: number;
  status: string;
  plannedQuantity: number | string;
  completedQuantity: number | string;
  employee?: {
    id: string;
    fullName: string;
  } | null;
  equipment?: {
    id: string;
    name: string;
    inventoryNumber?: string;
  } | null;
  productionOrder?: {
    id: string;
    orderNumber: string;
    status?: string;
  };
};

type Order = {
  id: string;
  orderNumber: string;
  status: string;
};

type Employee = {
  id: string;
  fullName: string;
  isActive: boolean;
};

type Equipment = {
  id: string;
  name: string;
  inventoryNumber?: string;
  status: string;
};

const statusNames: Record<string, string> = {
  DRAFT: 'Черновик',
  PLANNED: 'Запланирована',
  IN_PROGRESS: 'Выполняется',
  PAUSED: 'Приостановлена',
  COMPLETED: 'Завершена',
  CANCELLED: 'Отменена',
};

function formatQuantity(value: number | string): string {
  return Number(value).toLocaleString('ru-RU', {
    maximumFractionDigits: 3,
  });
}

async function request<T>(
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
    const body = await response.text();
    let message = `Ошибка сервера: ${response.status}`;

    try {
      const parsed = JSON.parse(body);

      if (Array.isArray(parsed.message)) {
        message = parsed.message.join('\n');
      } else if (typeof parsed.message === 'string') {
        message = parsed.message;
      } else if (typeof parsed.error === 'string') {
        message = parsed.error;
      }
    } catch {
      if (body) message = body;
    }

    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export default function ProductionOperationsSection() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [operations, setOperations] = useState<Operation[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [equipment, setEquipment] = useState<Equipment[]>([]);

  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [assigning, setAssigning] = useState<Operation | null>(null);
  const [employeeId, setEmployeeId] = useState('');
  const [equipmentId, setEquipmentId] = useState('');

  const [progressOperation, setProgressOperation] =
    useState<Operation | null>(null);
  const [completedQuantity, setCompletedQuantity] = useState('');

  const selectedOrder = orders.find(
    (order) => order.id === selectedOrderId,
  );

  const loadInitial = useCallback(async () => {
    setError('');

    try {
      const [orderData, employeeData, equipmentData] = await Promise.all([
        request<Order[]>('/production-orders'),
        request<Employee[]>('/employees'),
        request<Equipment[]>('/equipment'),
      ]);

      setOrders(orderData);
      setEmployees(employeeData.filter((item) => item.isActive));
      setEquipment(equipmentData);

      setSelectedOrderId((current) => {
        if (current && orderData.some((order) => order.id === current)) {
          return current;
        }

        return orderData[0]?.id ?? '';
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось загрузить исходные данные.',
      );
    }
  }, []);

  const loadOperations = useCallback(async () => {
    if (!selectedOrderId) {
      setOperations([]);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const data = await request<Operation[]>(
        `/production-operations/order/${selectedOrderId}`,
      );

      setOperations(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось загрузить производственные операции.',
      );
    } finally {
      setLoading(false);
    }
  }, [selectedOrderId]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    void loadOperations();
  }, [loadOperations]);

  const runAction = async (
    operation: Operation,
    action: 'start' | 'pause' | 'resume',
  ) => {
    setError('');
    setNotice('');
    setSaving(true);

    try {
      await request(
        `/production-operations/${operation.id}/${action}`,
        { method: 'POST' },
      );

      const messages = {
        start: 'Операция запущена.',
        pause: 'Операция приостановлена.',
        resume: 'Выполнение операции возобновлено.',
      };

      setNotice(messages[action]);
      await loadOperations();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось выполнить действие.',
      );
    } finally {
      setSaving(false);
    }
  };

  const saveAssignment = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!assigning || !employeeId || !equipmentId) return;

    setError('');
    setNotice('');
    setSaving(true);

    try {
      await request(
        `/production-operations/${assigning.id}/assign`,
        {
          method: 'PATCH',
          body: JSON.stringify({ employeeId, equipmentId }),
        },
      );

      setAssigning(null);
      setEmployeeId('');
      setEquipmentId('');

      setNotice('Сотрудник и оборудование назначены.');
      await loadOperations();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось назначить ресурсы.',
      );
    } finally {
      setSaving(false);
    }
  };

  const saveProgress = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!progressOperation) return;

    const quantity = Number(completedQuantity);
    const currentQuantity = Number(
      progressOperation.completedQuantity,
    );
    const plannedQuantity = Number(
      progressOperation.plannedQuantity,
    );

    if (!Number.isFinite(quantity) || quantity <= 0) {
      setError('Введите положительное количество.');
      return;
    }

    if (quantity < currentQuantity) {
      setError(
        `Количество не может быть меньше уже выполненного: ${formatQuantity(currentQuantity)}.`,
      );
      return;
    }

    if (quantity > plannedQuantity) {
      setError(
        `Количество не может превышать план: ${formatQuantity(plannedQuantity)}.`,
      );
      return;
    }

    if (Math.round(quantity * 1000) !== quantity * 1000) {
      setError('Допускается не более трёх знаков после запятой.');
      return;
    }

    setError('');
    setNotice('');
    setSaving(true);

    try {
      await request(
        `/production-operations/${progressOperation.id}/progress`,
        {
          method: 'PATCH',
          body: JSON.stringify({ completedQuantity: quantity }),
        },
      );

      setProgressOperation(null);
      setCompletedQuantity('');

      setNotice(
        quantity === plannedQuantity
          ? 'Операция завершена.'
          : 'Прогресс выполнения сохранён.',
      );

      await loadOperations();
      await loadInitial();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось сохранить прогресс.',
      );
    } finally {
      setSaving(false);
    }
  };

  const openAssignment = (operation: Operation) => {
    setError('');
    setAssigning(operation);
    setEmployeeId(operation.employee?.id ?? '');
    setEquipmentId(operation.equipment?.id ?? '');
  };

  const openProgress = (operation: Operation) => {
    setError('');
    setProgressOperation(operation);
    setCompletedQuantity(String(operation.completedQuantity));
  };

  const closeForms = () => {
    setAssigning(null);
    setProgressOperation(null);
    setEmployeeId('');
    setEquipmentId('');
    setCompletedQuantity('');
    setError('');
  };

  const orderIsPlanned = selectedOrder?.status === 'PLANNED';
  const orderIsRunning = selectedOrder?.status === 'IN_PROGRESS';

  const completedOperations = operations.filter(
    (operation) => operation.status === 'COMPLETED',
  ).length;

  const progressPercent =
    operations.length > 0
      ? Math.round((completedOperations / operations.length) * 100)
      : 0;

  return (
    <section className="content-card operations-section">
      <div className="card-heading">
        <div>
          <h2>Производственные операции</h2>
          <p>
            Назначение сотрудников и оборудования, управление выполнением
            операций и контроль фактического количества.
          </p>
        </div>

        <button
          className="secondary-button"
          type="button"
          onClick={() => {
            void loadInitial();
            void loadOperations();
          }}
          disabled={loading || saving}
        >
          Обновить
        </button>
      </div>

      {error && (
        <div className="error-message" role="alert">
          {error}
        </div>
      )}

      {notice && (
        <div className="success-message" role="status">
          {notice}
        </div>
      )}

      <label>
        Производственный заказ
        <select
          value={selectedOrderId}
          onChange={(event) => {
            closeForms();
            setNotice('');
            setSelectedOrderId(event.target.value);
          }}
        >
          <option value="">Выберите заказ</option>
          {orders.map((order) => (
            <option key={order.id} value={order.id}>
              {order.orderNumber} — {statusNames[order.status] ?? order.status}
            </option>
          ))}
        </select>
      </label>

      {selectedOrder && (
        <div className="operation-summary">
          <div>
            <strong>Заказ:</strong> {selectedOrder.orderNumber}
          </div>
          <div>
            <strong>Статус:</strong>{' '}
            {statusNames[selectedOrder.status] ?? selectedOrder.status}
          </div>
          <div>
            <strong>Завершено операций:</strong>{' '}
            {completedOperations} из {operations.length}
          </div>

          <div className="operation-progress">
            <div
              className="operation-progress-fill"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <small>{progressPercent}% операций завершено</small>
        </div>
      )}

      {assigning && (
        <form className="form-grid" onSubmit={saveAssignment}>
          <h3>Назначение ресурсов: {assigning.name}</h3>

          <p>
            Выберите сотрудника и доступное оборудование для выполнения
            операции.
          </p>

          <label>
            Сотрудник
            <select
              value={employeeId}
              onChange={(event) => setEmployeeId(event.target.value)}
              required
            >
              <option value="">Выберите сотрудника</option>
              {employees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.fullName}
                </option>
              ))}
            </select>
          </label>

          <label>
            Оборудование
            <select
              value={equipmentId}
              onChange={(event) => setEquipmentId(event.target.value)}
              required
            >
              <option value="">Выберите оборудование</option>
              {equipment
                .filter(
                  (item) =>
                    item.status === 'AVAILABLE' ||
                    item.id === assigning.equipment?.id,
                )
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                    {item.inventoryNumber
                      ? ` (${item.inventoryNumber})`
                      : ''}
                  </option>
                ))}
            </select>
          </label>

          <div className="form-actions">
            <button
              className="primary-button"
              type="submit"
              disabled={saving || !employeeId || !equipmentId}
            >
              {saving ? 'Сохранение...' : 'Сохранить назначение'}
            </button>

            <button
              className="secondary-button"
              type="button"
              onClick={closeForms}
              disabled={saving}
            >
              Отмена
            </button>
          </div>
        </form>
      )}

      {progressOperation && (
        <form className="form-grid" onSubmit={saveProgress}>
          <h3>Учёт выполнения: {progressOperation.name}</h3>

          <p>
            Плановое количество:{' '}
            <strong>
              {formatQuantity(progressOperation.plannedQuantity)}
            </strong>
          </p>

          <p>
            Уже выполнено:{' '}
            <strong>
              {formatQuantity(progressOperation.completedQuantity)}
            </strong>
          </p>

          <label>
            Фактически выполненное количество
            <input
              type="number"
              min={Number(progressOperation.completedQuantity) || 0.001}
              max={Number(progressOperation.plannedQuantity)}
              step="0.001"
              value={completedQuantity}
              onChange={(event) =>
                setCompletedQuantity(event.target.value)
              }
              required
            />
          </label>

          <div className="form-actions">
            <button
              className="primary-button"
              type="submit"
              disabled={saving}
            >
              {saving ? 'Сохранение...' : 'Сохранить прогресс'}
            </button>

            <button
              className="secondary-button"
              type="button"
              onClick={closeForms}
              disabled={saving}
            >
              Отмена
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p>Загрузка операций...</p>
      ) : !selectedOrderId ? (
        <p>Выберите производственный заказ.</p>
      ) : operations.length === 0 ? (
        <p>Для этого заказа производственные операции не найдены.</p>
      ) : (
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>№</th>
                <th>Операция</th>
                <th>Сотрудник</th>
                <th>Оборудование</th>
                <th>Выполнение</th>
                <th>Статус</th>
                <th>Действия</th>
              </tr>
            </thead>

            <tbody>
              {operations.map((operation) => {
                const operationCompleted =
                  operation.status === 'COMPLETED';

                const canAssign =
                  operation.status === 'PLANNED' && orderIsPlanned;

                const canStart =
                  operation.status === 'PLANNED' &&
                  orderIsRunning &&
                  Boolean(operation.employee?.id) &&
                  Boolean(operation.equipment?.id);

                const canUpdateProgress =
                  operation.status === 'IN_PROGRESS' && orderIsRunning;

                return (
                  <tr key={operation.id}>
                    <td>{operation.sequenceNumber}</td>

                    <td>
                      <strong>{operation.name}</strong>
                    </td>

                    <td>
                      {operation.employee?.fullName ?? 'Не назначен'}
                    </td>

                    <td>
                      {operation.equipment
                        ? `${operation.equipment.name}${
                            operation.equipment.inventoryNumber
                              ? ` (${operation.equipment.inventoryNumber})`
                              : ''
                          }`
                        : 'Не назначено'}
                    </td>

                    <td>
                      {formatQuantity(operation.completedQuantity)} /{' '}
                      {formatQuantity(operation.plannedQuantity)}
                    </td>

                    <td>
                      <span
                        className={`operation-status operation-status-${operation.status.toLowerCase()}`}
                      >
                        {statusNames[operation.status] ?? operation.status}
                      </span>
                    </td>

                    <td>
                      <div className="operation-actions">
                        {canAssign && (
                          <button
                            className="secondary-button"
                            type="button"
                            onClick={() => openAssignment(operation)}
                            disabled={saving}
                          >
                            Назначить
                          </button>
                        )}

                        {canStart && (
                          <button
                            className="primary-button"
                            type="button"
                            onClick={() =>
                              void runAction(operation, 'start')
                            }
                            disabled={saving}
                          >
                            Начать
                          </button>
                        )}

                        {operation.status === 'PLANNED' &&
                          orderIsRunning &&
                          (!operation.employee || !operation.equipment) && (
                            <span className="muted-text">
                              Не назначены ресурсы
                            </span>
                          )}

                        {operation.status === 'PLANNED' &&
                          orderIsPlanned && (
                            <span className="muted-text">
                              Ожидает запуска заказа
                            </span>
                          )}

                        {operation.status === 'IN_PROGRESS' && (
                          <>
                            <button
                              className="secondary-button"
                              type="button"
                              onClick={() =>
                                void runAction(operation, 'pause')
                              }
                              disabled={saving}
                            >
                              Пауза
                            </button>

                            {canUpdateProgress && (
                              <button
                                className="secondary-button"
                                type="button"
                                onClick={() => openProgress(operation)}
                                disabled={saving}
                              >
                                Учесть выпуск
                              </button>
                            )}
                          </>
                        )}

                        {operation.status === 'PAUSED' && (
                          <button
                            className="primary-button"
                            type="button"
                            onClick={() =>
                              void runAction(operation, 'resume')
                            }
                            disabled={saving}
                          >
                            Продолжить
                          </button>
                        )}

                        {operationCompleted && (
                          <span className="muted-text">
                            Выполнение завершено
                          </span>
                        )}

                        {operation.status === 'CANCELLED' && (
                          <span className="muted-text">
                            Операция отменена
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!loading && selectedOrder && !orderIsPlanned && !orderIsRunning && (
        <p className="muted-text">
          Управление выполнением доступно только для заказа в статусе
          «Запланирован» или «В работе».
        </p>
      )}
    </section>
  );
}
