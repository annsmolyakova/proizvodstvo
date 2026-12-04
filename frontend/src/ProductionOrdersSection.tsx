
import { useCallback, useEffect, useState, type FormEvent } from 'react';

const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:3000')
  .replace(/\/+$/, '')
  .replace(/\/api$/, '');

const API = `${API_BASE}/api`;
const CREATOR_ID = import.meta.env.VITE_DEFAULT_CREATED_BY_USER_ID || '';

type OrderOperation = {
  id: string;
  name: string;
  sequenceNumber: number;
  status: string;
  plannedQuantity: number | string;
  completedQuantity: number | string;
  employee?: { id: string; fullName: string } | null;
  equipment?: {
    id: string;
    name: string;
    inventoryNumber: string;
  } | null;
};

type Inspection = {
  id: string;
  inspectedQuantity: number | string;
  acceptedQuantity: number | string;
  rejectedQuantity: number | string;
  defectDescription?: string | null;
  createdAt: string;
  inspectorEmployee?: { fullName: string } | null;
  productionOperation?: { name: string } | null;
};

type Order = {
  id: string;
  orderNumber: string;
  status: string;
  plannedQuantity: number | string;
  completedQuantity?: number | string;
  startDate?: string | null;
  dueDate: string;
  product?: { id: string; name: string; sku?: string; unit?: string };
  department?: { id: string; name: string };
  createdBy?: { id: string; fullName: string; email?: string };
  operations?: OrderOperation[];
  inspections?: Inspection[];
  _count?: { operations: number; inspections: number };
};

type Product = {
  id: string;
  name: string;
  sku?: string;
  unit?: string;
  isActive?: boolean;
};

type Department = {
  id: string;
  name: string;
  isActive?: boolean;
};

type OrderForm = {
  orderNumber: string;
  productId: string;
  departmentId: string;
  plannedQuantity: string;
  startDate: string;
  dueDate: string;
};

const statusNames: Record<string, string> = {
  DRAFT: 'Черновик',
  PLANNED: 'Запланирован',
  IN_PROGRESS: 'В производстве',
  COMPLETED: 'Завершён',
  CANCELLED: 'Отменён',
};

const operationStatusNames: Record<string, string> = {
  PLANNED: 'Запланирована',
  IN_PROGRESS: 'В работе',
  COMPLETED: 'Завершена',
  PAUSED: 'Приостановлена',
  CANCELLED: 'Отменена',
};

const emptyForm: OrderForm = {
  orderNumber: '',
  productId: '',
  departmentId: '',
  plannedQuantity: '',
  startDate: '',
  dueDate: '',
};

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });

  if (!response.ok) {
    const body = await response.text();
    let message = body || `Ошибка ${response.status}`;

    try {
      const parsed = JSON.parse(body);
      message = Array.isArray(parsed.message)
        ? parsed.message.join('\n')
        : parsed.message || message;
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

function dateValue(value?: string | null) {
  if (!value) return '—';

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('ru-RU');
}

function dateInputValue(value?: string | null) {
  if (!value) return '';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '';

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function statusClass(status: string) {
  return `po-status po-status-${status.toLowerCase()}`;
}

export default function ProductionOrdersSection() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState('');

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [form, setForm] = useState<OrderForm>(emptyForm);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const [orderData, productData, departmentData] = await Promise.all([
        request<Order[]>('/production-orders'),
        request<Product[]>('/products'),
        request<Department[]>('/departments'),
      ]);

      setOrders(orderData);
      setProducts(productData.filter((item) => item.isActive !== false));
      setDepartments(
        departmentData.filter((item) => item.isActive !== false),
      );
    } catch (err) {
      setError(errorMessage(err, 'Не удалось загрузить данные'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const resetForm = () => {
    setForm(emptyForm);
    setEditingOrder(null);
    setShowForm(false);
  };

  const openCreateForm = () => {
    setError('');
    setSuccess('');
    setSelectedOrder(null);
    setEditingOrder(null);
    setForm(emptyForm);
    setShowForm(true);
  };

  const openEditForm = (order: Order) => {
    setError('');
    setSuccess('');
    setSelectedOrder(null);
    setEditingOrder(order);

    setForm({
      orderNumber: order.orderNumber,
      productId: order.product?.id ?? '',
      departmentId: order.department?.id ?? '',
      plannedQuantity: String(order.plannedQuantity),
      startDate: dateInputValue(order.startDate),
      dueDate: dateInputValue(order.dueDate),
    });

    setShowForm(true);
  };

  const saveOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setError('');
    setSuccess('');

    const quantity = Number(form.plannedQuantity);

    if (
      !form.orderNumber.trim() ||
      !form.productId ||
      !form.departmentId
    ) {
      setError(
        'Заполните номер заказа, продукт и подразделение.',
      );
      return;
    }

    if (!Number.isFinite(quantity) || quantity <= 0) {
      setError(
        'Плановое количество должно быть больше нуля.',
      );
      return;
    }

    if (!form.dueDate) {
      setError(
        'Укажите плановую дату завершения заказа.',
      );
      return;
    }

    if (form.startDate && form.startDate > form.dueDate) {
      setError(
        'Дата начала не может быть позже даты завершения.',
      );
      return;
    }

    if (!editingOrder && !CREATOR_ID) {
      setError(
        'Не задан ID создателя заказа. Настройте VITE_DEFAULT_CREATED_BY_USER_ID в frontend/.env.local.',
      );
      return;
    }

    setSaving(true);

    try {
      if (editingOrder) {
        const payload = {
          departmentId: form.departmentId,
          plannedQuantity: quantity,
          startDate: form.startDate || null,
          dueDate: form.dueDate,
        };

        await request<Order>(
          `/production-orders/${editingOrder.id}`,
          {
            method: 'PUT',
            body: JSON.stringify(payload),
          },
        );

        setSuccess(
          `Заказ ${editingOrder.orderNumber} обновлён.`,
        );
      } else {
        const payload = {
          orderNumber: form.orderNumber.trim(),
          productId: form.productId,
          departmentId: form.departmentId,
          plannedQuantity: quantity,
          startDate: form.startDate || null,
          dueDate: form.dueDate,
          createdByUserId: CREATOR_ID,
        };

        await request<Order>('/production-orders', {
          method: 'POST',
          body: JSON.stringify(payload),
        });

        setSuccess(
          `Заказ ${form.orderNumber.trim()} создан.`,
        );
      }

      resetForm();
      await loadData();
    } catch (err) {
      setError(
        errorMessage(
          err,
          editingOrder
            ? 'Не удалось обновить заказ'
            : 'Не удалось создать заказ',
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (
    order: Order,
    status: string,
  ) => {
    setError('');
    setSuccess('');
    setBusyOrderId(order.id);

    try {
      if (
        status === 'IN_PROGRESS' ||
        status === 'COMPLETED'
      ) {
        const details = await request<Order>(
          `/production-orders/${order.id}`,
        );

        const operations = details.operations ?? [];

        if (operations.length === 0) {
          throw new Error(
            'Нельзя изменить статус: у заказа нет технологических операций.',
          );
        }

        if (status === 'IN_PROGRESS') {
          const firstOperation = [...operations].sort(
            (a, b) => a.sequenceNumber - b.sequenceNumber,
          )[0];

          if (
            !firstOperation.employee ||
            !firstOperation.equipment
          ) {
            throw new Error(
              'Для запуска заказа сначала назначьте исполнителя и оборудование на первую технологическую операцию.',
            );
          }

          if (firstOperation.status !== 'PLANNED') {
            throw new Error(
              'Первая технологическая операция должна находиться в статусе «Запланирована».',
            );
          }
        }

        if (
          status === 'COMPLETED' &&
          operations.some(
            (operation) => operation.status !== 'COMPLETED',
          )
        ) {
          throw new Error(
            'Нельзя завершить заказ: не все технологические операции завершены.',
          );
        }
      }

      await request<Order>(
        `/production-orders/${order.id}/status`,
        {
          method: 'PUT',
          body: JSON.stringify({ status }),
        },
      );

      setSuccess(
        `Статус заказа ${order.orderNumber}: ${statusNames[status] ?? status}.`,
      );

      if (selectedOrder?.id === order.id) {
        const updatedDetails = await request<Order>(
          `/production-orders/${order.id}`,
        );

        setSelectedOrder(updatedDetails);
      }

      await loadData();
    } catch (err) {
      setError(
        errorMessage(
          err,
          'Не удалось изменить статус заказа',
        ),
      );
    } finally {
      setBusyOrderId('');
    }
  };

  const deleteOrder = async (order: Order) => {
    if (order.status !== 'DRAFT') {
      setError(
        'Удалять можно только заказы в статусе «Черновик».',
      );
      return;
    }

    if (
      !window.confirm(
        `Удалить заказ ${order.orderNumber}? Это действие нельзя отменить.`,
      )
    ) {
      return;
    }

    setError('');
    setSuccess('');
    setBusyOrderId(order.id);

    try {
      await request(
        `/production-orders/${order.id}`,
        {
          method: 'DELETE',
        },
      );

      setSuccess(
        `Заказ ${order.orderNumber} удалён.`,
      );

      if (selectedOrder?.id === order.id) {
        setSelectedOrder(null);
      }

      await loadData();
    } catch (err) {
      setError(
        errorMessage(err, 'Не удалось удалить заказ'),
      );
    } finally {
      setBusyOrderId('');
    }
  };

  const openDetails = async (order: Order) => {
    setError('');
    setSuccess('');

    try {
      const details = await request<Order>(
        `/production-orders/${order.id}`,
      );

      setSelectedOrder(details);
      setShowForm(false);
      setEditingOrder(null);
    } catch (err) {
      setError(
        errorMessage(
          err,
          'Не удалось загрузить подробности заказа',
        ),
      );
    }
  };

  const canEdit = (order: Order) =>
    !['COMPLETED', 'CANCELLED'].includes(order.status);

  const filteredOrders = orders.filter((order) => {
    const query = search.trim().toLowerCase();

    const matchesSearch =
      !query ||
      order.orderNumber.toLowerCase().includes(query) ||
      (order.product?.name ?? '').toLowerCase().includes(query) ||
      (order.department?.name ?? '').toLowerCase().includes(query);

    return (
      matchesSearch &&
      (!statusFilter || order.status === statusFilter)
    );
  });

  return (
    <section className="content-card po-section">
      <style>{`
        .po-section {
          color: #253247;
        }

        .po-section * {
          box-sizing: border-box;
        }

        .po-heading {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 20px;
          flex-wrap: wrap;
        }

        .po-heading h2 {
          margin: 0 0 5px;
          font-size: 20px;
          font-weight: 700;
        }

        .po-heading p {
          margin: 0;
          color: #7b8798;
          font-size: 13px;
        }

        .po-panel {
          margin: 22px 0;
          padding: 22px;
          border: 1px solid #e5eaf1;
          border-radius: 12px;
          background: #fbfcfe;
        }

        .po-panel h3 {
          margin: 0 0 20px;
          font-size: 17px;
        }

        .po-form-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 18px;
        }

        .po-field {
          display: flex;
          flex-direction: column;
          gap: 7px;
          min-width: 0;
          color: #536176;
          font-size: 13px;
          font-weight: 600;
        }

        .po-field input,
        .po-field select,
        .po-toolbar input,
        .po-toolbar select {
          width: 100%;
          min-width: 0;
          min-height: 40px;
          padding: 9px 11px;
          border: 1px solid #dce3ed;
          border-radius: 7px;
          background: #fff;
          color: #263449;
          font: inherit;
          font-weight: 400;
          outline: none;
        }

        .po-field input:focus,
        .po-field select:focus,
        .po-toolbar input:focus,
        .po-toolbar select:focus {
          border-color: #4385e8;
          box-shadow: 0 0 0 3px rgba(59,130,246,.12);
        }

        .po-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }

        .po-form-actions {
          grid-column: 1 / -1;
          display: flex;
          gap: 10px;
          padding-top: 4px;
        }

        .po-toolbar {
          display: grid;
          grid-template-columns: minmax(220px, 1fr) 220px auto;
          gap: 12px;
          align-items: center;
          margin: 22px 0 16px;
        }

        .po-table-wrap {
          width: 100%;
          overflow-x: auto;
          border: 1px solid #e8edf3;
          border-radius: 10px;
        }

        .po-table {
          width: 100%;
          border-collapse: collapse;
          min-width: 850px;
        }

        .po-table th {
          padding: 13px 14px;
          background: #f7f9fc;
          color: #7b8798;
          font-size: 11px;
          font-weight: 700;
          text-align: left;
          text-transform: uppercase;
          letter-spacing: .04em;
          white-space: nowrap;
        }

        .po-table td {
          padding: 14px;
          border-top: 1px solid #edf0f4;
          color: #425168;
          font-size: 13px;
          vertical-align: middle;
        }

        .po-table tbody tr:hover {
          background: #fafcff;
        }

        .po-order-number {
          color: #26364d;
          font-weight: 700;
          white-space: nowrap;
        }

        .po-status {
          display: inline-flex;
          align-items: center;
          padding: 5px 9px;
          border-radius: 20px;
          font-size: 11px;
          font-weight: 700;
          white-space: nowrap;
        }

        .po-status-draft {
          color: #64748b;
          background: #eef1f5;
        }

        .po-status-planned {
          color: #946200;
          background: #fff4d6;
        }

        .po-status-in_progress {
          color: #1d5fbf;
          background: #e8f1ff;
        }

        .po-status-completed {
          color: #16734a;
          background: #e4f6ed;
        }

        .po-status-cancelled {
          color: #a13d42;
          background: #fdebed;
        }

        .po-details {
          margin-top: 24px;
          padding: 22px;
          border: 1px solid #e5eaf1;
          border-radius: 12px;
          background: #fff;
        }

        .po-details h3 {
          margin: 0;
          font-size: 18px;
        }

        .po-details h4 {
          margin: 24px 0 12px;
          font-size: 15px;
        }

        .po-details-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 14px;
          margin-top: 20px;
        }

        .po-detail-item {
          padding: 13px;
          border: 1px solid #edf0f4;
          border-radius: 8px;
          background: #fafbfd;
          min-width: 0;
        }

        .po-detail-item span {
          display: block;
          margin-bottom: 6px;
          color: #8490a1;
          font-size: 11px;
        }

        .po-detail-item strong {
          display: block;
          color: #344258;
          font-size: 13px;
          overflow-wrap: anywhere;
        }

        .po-alert {
          margin: 16px 0;
          padding: 12px 15px;
          border-radius: 8px;
          font-size: 13px;
          white-space: pre-line;
        }

        .po-empty {
          padding: 35px 15px;
          text-align: center;
          color: #8490a1;
        }

        .po-inspection-summary {
          display: flex;
          flex-wrap: wrap;
          gap: 12px;
          margin: 12px 0;
        }

        .po-inspection-summary span {
          padding: 8px 11px;
          border-radius: 7px;
          background: #f3f6fa;
          color: #526176;
          font-size: 12px;
        }

        @media (max-width: 850px) {
          .po-form-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .po-details-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 560px) {
          .po-form-grid,
          .po-details-grid {
            grid-template-columns: 1fr;
          }

          .po-toolbar {
            grid-template-columns: 1fr;
          }

          .po-panel,
          .po-details {
            padding: 15px;
          }

          .po-form-actions {
            flex-wrap: wrap;
          }
        }
      `}</style>

      <div className="card-heading po-heading">
        <div>
          <h2>Производственные заказы</h2>
          <p>
            Создание, планирование и контроль выполнения производственных заказов.
          </p>
        </div>

        <button
          className="primary-button"
          onClick={showForm ? resetForm : openCreateForm}
          disabled={loading}
        >
          {showForm ? 'Закрыть форму' : '+ Новый заказ'}
        </button>
      </div>

      {error && (
        <div className="error-message po-alert" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="success-message po-alert" role="status">
          {success}
        </div>
      )}

      {showForm && (
        <form className="po-panel" onSubmit={saveOrder}>
          <h3>
            {editingOrder
              ? `Редактирование заказа ${editingOrder.orderNumber}`
              : 'Новый производственный заказ'}
          </h3>

          <div className="po-form-grid">
            <label className="po-field">
              Номер заказа
              <input
                value={form.orderNumber}
                onChange={(event) =>
                  setForm({
                    ...form,
                    orderNumber: event.target.value,
                  })
                }
                placeholder="PO-2026-003"
                required
                maxLength={50}
                disabled={Boolean(editingOrder)}
              />
            </label>

            <label className="po-field">
              Продукт
              <select
                value={form.productId}
                onChange={(event) =>
                  setForm({
                    ...form,
                    productId: event.target.value,
                  })
                }
                required
                disabled={Boolean(editingOrder)}
              >
                <option value="">Выберите продукт</option>

                {products.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                    {item.sku ? ` (${item.sku})` : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="po-field">
              Подразделение
              <select
                value={form.departmentId}
                onChange={(event) =>
                  setForm({
                    ...form,
                    departmentId: event.target.value,
                  })
                }
                required
              >
                <option value="">Выберите подразделение</option>

                {departments.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="po-field">
              Плановое количество
              <input
                type="number"
                min="0.001"
                step="0.001"
                value={form.plannedQuantity}
                onChange={(event) =>
                  setForm({
                    ...form,
                    plannedQuantity: event.target.value,
                  })
                }
                required
              />
            </label>

            <label className="po-field">
              Дата начала
              <input
                type="date"
                value={form.startDate}
                onChange={(event) =>
                  setForm({
                    ...form,
                    startDate: event.target.value,
                  })
                }
              />
            </label>

            <label className="po-field">
              Плановая дата завершения
              <input
                type="date"
                value={form.dueDate}
                onChange={(event) =>
                  setForm({
                    ...form,
                    dueDate: event.target.value,
                  })
                }
                required
              />
            </label>

            <div className="po-form-actions">
              <button
                className="primary-button"
                type="submit"
                disabled={saving}
              >
                {saving
                  ? 'Сохранение...'
                  : editingOrder
                    ? 'Сохранить изменения'
                    : 'Создать заказ'}
              </button>

              <button
                className="secondary-button"
                type="button"
                onClick={resetForm}
                disabled={saving}
              >
                Отмена
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="po-toolbar">
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Поиск по номеру, продукту или подразделению"
          aria-label="Поиск производственных заказов"
        />

        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          aria-label="Фильтр по статусу"
        >
          <option value="">Все статусы</option>

          {Object.entries(statusNames).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>

        <button
          className="secondary-button"
          onClick={() => void loadData()}
          disabled={loading}
        >
          Обновить
        </button>
      </div>

      {loading ? (
        <div className="po-empty">
          Загрузка производственных заказов...
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="po-empty">
          Заказы не найдены. Измените параметры поиска или создайте новый заказ.
        </div>
      ) : (
        <div className="po-table-wrap">
          <table className="po-table">
            <thead>
              <tr>
                <th>Номер</th>
                <th>Продукт</th>
                <th>Подразделение</th>
                <th>Выполнено / план</th>
                <th>Начало</th>
                <th>Завершение</th>
                <th>Статус</th>
                <th>Действия</th>
              </tr>
            </thead>

            <tbody>
              {filteredOrders.map((order) => (
                <tr key={order.id}>
                  <td>
                    <span className="po-order-number">
                      {order.orderNumber}
                    </span>
                  </td>

                  <td>{order.product?.name ?? '—'}</td>
                  <td>{order.department?.name ?? '—'}</td>

                  <td>
                    {order.completedQuantity ?? 0} / {order.plannedQuantity}
                    {order.product?.unit
                      ? ` ${order.product.unit}`
                      : ''}
                  </td>

                  <td>{dateValue(order.startDate)}</td>
                  <td>{dateValue(order.dueDate)}</td>

                  <td>
                    <span className={statusClass(order.status)}>
                      {statusNames[order.status] ?? order.status}
                    </span>
                  </td>

                  <td>
                    <div className="po-actions">
                      <button
                        className="secondary-button"
                        onClick={() => void openDetails(order)}
                        disabled={busyOrderId === order.id}
                      >
                        Подробнее
                      </button>

                      {canEdit(order) && (
                        <button
                          className="secondary-button"
                          onClick={() => openEditForm(order)}
                        >
                          Изменить
                        </button>
                      )}

                      {order.status === 'DRAFT' && (
                        <button
                          className="secondary-button"
                          onClick={() =>
                            void changeStatus(order, 'PLANNED')
                          }
                          disabled={busyOrderId === order.id}
                        >
                          Запланировать
                        </button>
                      )}

                      {order.status === 'PLANNED' && (
                        <button
                          className="secondary-button"
                          onClick={() =>
                            void changeStatus(order, 'IN_PROGRESS')
                          }
                          disabled={busyOrderId === order.id}
                        >
                          Запустить
                        </button>
                      )}

                      {order.status === 'IN_PROGRESS' && (
                        <button
                          className="secondary-button"
                          onClick={() =>
                            void changeStatus(order, 'COMPLETED')
                          }
                          disabled={busyOrderId === order.id}
                        >
                          Завершить
                        </button>
                      )}

                      {['DRAFT', 'PLANNED', 'IN_PROGRESS'].includes(
                        order.status,
                      ) && (
                        <button
                          className="danger-button"
                          onClick={() =>
                            void changeStatus(order, 'CANCELLED')
                          }
                          disabled={busyOrderId === order.id}
                        >
                          Отменить
                        </button>
                      )}

                      {order.status === 'DRAFT' && (
                        <button
                          className="danger-button"
                          onClick={() => void deleteOrder(order)}
                          disabled={busyOrderId === order.id}
                        >
                          Удалить
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selectedOrder && (
        <div className="po-details">
          <div className="po-heading">
            <div>
              <h3>Заказ {selectedOrder.orderNumber}</h3>
              <p>
                Подробная информация о производственном заказе.
              </p>
            </div>

            <button
              className="secondary-button"
              onClick={() => setSelectedOrder(null)}
            >
              Закрыть
            </button>
          </div>

          <div className="po-details-grid">
            <div className="po-detail-item">
              <span>Статус</span>
              <strong>
                {statusNames[selectedOrder.status] ?? selectedOrder.status}
              </strong>
            </div>

            <div className="po-detail-item">
              <span>Продукт</span>
              <strong>{selectedOrder.product?.name ?? '—'}</strong>
            </div>

            <div className="po-detail-item">
              <span>Подразделение</span>
              <strong>{selectedOrder.department?.name ?? '—'}</strong>
            </div>

            <div className="po-detail-item">
              <span>Создал</span>
              <strong>{selectedOrder.createdBy?.fullName ?? '—'}</strong>
            </div>

            <div className="po-detail-item">
              <span>Плановое количество</span>
              <strong>
                {selectedOrder.plannedQuantity}{' '}
                {selectedOrder.product?.unit ?? ''}
              </strong>
            </div>

            <div className="po-detail-item">
              <span>Выполненное количество</span>
              <strong>
                {selectedOrder.completedQuantity ?? 0}{' '}
                {selectedOrder.product?.unit ?? ''}
              </strong>
            </div>

            <div className="po-detail-item">
              <span>Дата начала</span>
              <strong>{dateValue(selectedOrder.startDate)}</strong>
            </div>

            <div className="po-detail-item">
              <span>Дата завершения</span>
              <strong>{dateValue(selectedOrder.dueDate)}</strong>
            </div>
          </div>

          <h4>Технологические операции</h4>

          {!selectedOrder.operations?.length ? (
            <div className="po-empty">
              Технологические операции не найдены.
            </div>
          ) : (
            <div className="po-table-wrap">
              <table className="po-table">
                <thead>
                  <tr>
                    <th>№</th>
                    <th>Операция</th>
                    <th>План</th>
                    <th>Выполнено</th>
                    <th>Статус</th>
                    <th>Сотрудник</th>
                    <th>Оборудование</th>
                  </tr>
                </thead>

                <tbody>
                  {selectedOrder.operations.map((operation) => (
                    <tr key={operation.id}>
                      <td>{operation.sequenceNumber}</td>
                      <td>{operation.name}</td>
                      <td>{operation.plannedQuantity}</td>
                      <td>{operation.completedQuantity}</td>

                      <td>
                        {operationStatusNames[operation.status] ??
                          operation.status}
                      </td>

                      <td>
                        {operation.employee?.fullName ?? 'Не назначен'}
                      </td>

                      <td>
                        {operation.equipment
                          ? `${operation.equipment.name} (${operation.equipment.inventoryNumber})`
                          : 'Не назначено'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h4>Контроль качества</h4>

          {!selectedOrder.inspections?.length ? (
            <div className="po-empty">
              Записи контроля качества отсутствуют.
            </div>
          ) : (
            <>
              <div className="po-inspection-summary">
                <span>
                  Проверено:{' '}
                  {selectedOrder.inspections.reduce(
                    (sum, item) =>
                      sum + Number(item.inspectedQuantity),
                    0,
                  )}
                </span>

                <span>
                  Принято:{' '}
                  {selectedOrder.inspections.reduce(
                    (sum, item) =>
                      sum + Number(item.acceptedQuantity),
                    0,
                  )}
                </span>

                <span>
                  Забраковано:{' '}
                  {selectedOrder.inspections.reduce(
                    (sum, item) =>
                      sum + Number(item.rejectedQuantity),
                    0,
                  )}
                </span>
              </div>

              <div className="po-table-wrap">
                <table className="po-table">
                  <thead>
                    <tr>
                      <th>Дата</th>
                      <th>Операция</th>
                      <th>Проверено</th>
                      <th>Принято</th>
                      <th>Брак</th>
                      <th>Описание дефекта</th>
                    </tr>
                  </thead>

                  <tbody>
                    {selectedOrder.inspections.map((inspection) => (
                      <tr key={inspection.id}>
                        <td>{dateValue(inspection.createdAt)}</td>
                        <td>
                          {inspection.productionOperation?.name ?? '—'}
                        </td>
                        <td>{inspection.inspectedQuantity}</td>
                        <td>{inspection.acceptedQuantity}</td>
                        <td>{inspection.rejectedQuantity}</td>
                        <td>
                          {inspection.defectDescription || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
