
import { useCallback, useEffect, useState } from 'react';

const API = import.meta.env.VITE_API_URL || 'http://localhost:3000';

type Equipment = {
  id: string;
  name: string;
  inventoryNumber?: string;
  status: string;
};

type Maintenance = {
  id: string;
  equipmentId: string;
  maintenanceType: string;
  description?: string | null;
  scheduledAt: string;
  completedAt?: string | null;
  status: string;
  equipment?: Equipment;
};

const statusNames: Record<string, string> = {
  SCHEDULED: 'Запланировано',
  IN_PROGRESS: 'Выполняется',
  COMPLETED: 'Завершено',
  CANCELLED: 'Отменено',
};

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API}/api${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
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
      // Оставляем исходный текст.
    }
    throw new Error(message);
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export default function MaintenanceSection() {
  const [items, setItems] = useState<Maintenance[]>([]);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);

  const [form, setForm] = useState({
    equipmentId: '',
    maintenanceType: '',
    description: '',
    scheduledAt: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const [maintenanceData, equipmentData] = await Promise.all([
        request<Maintenance[]>('/maintenance'),
        request<Equipment[]>('/equipment'),
      ]);

      setItems(maintenanceData);
      setEquipment(equipmentData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить обслуживание');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const createMaintenance = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    if (!form.equipmentId || form.maintenanceType.trim().length < 2 || !form.scheduledAt) {
      setError('Укажите оборудование, тип и дату обслуживания.');
      return;
    }

    setSaving(true);

    try {
      await request<Maintenance>('/maintenance', {
        method: 'POST',
        body: JSON.stringify({
          equipmentId: form.equipmentId,
          maintenanceType: form.maintenanceType.trim(),
          description: form.description.trim() || null,
          scheduledAt: new Date(form.scheduledAt).toISOString(),
        }),
      });

      setForm({
        equipmentId: '',
        maintenanceType: '',
        description: '',
        scheduledAt: '',
      });
      setShowForm(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать обслуживание');
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (id: string, action: 'start' | 'complete' | 'cancel') => {
    setError('');

    try {
      await request<Maintenance>(`/maintenance/${id}/${action}`, {
        method: 'PATCH',
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось выполнить действие');
    }
  };

  return (
    <section className="content-card">
      <div className="card-heading">
        <div>
          <h2>Обслуживание оборудования</h2>
          <p>Планирование и контроль технического обслуживания.</p>
        </div>
        <button className="primary-button" onClick={() => setShowForm(!showForm)}>
          {showForm ? 'Закрыть форму' : '＋ Запланировать'}
        </button>
      </div>

      {error && <div className="error-message" role="alert">{error}</div>}

      {showForm && (
        <form className="form-grid" onSubmit={createMaintenance}>
          <label>
            Оборудование
            <select
              value={form.equipmentId}
              onChange={(e) => setForm({ ...form, equipmentId: e.target.value })}
              required
            >
              <option value="">Выберите оборудование</option>
              {equipment
                .filter((item) => item.status !== 'DECOMMISSIONED')
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}{item.inventoryNumber ? ` (${item.inventoryNumber})` : ''}
                  </option>
                ))}
            </select>
          </label>

          <label>
            Тип обслуживания
            <input
              value={form.maintenanceType}
              onChange={(e) => setForm({ ...form, maintenanceType: e.target.value })}
              placeholder="Плановое ТО"
              required
              minLength={2}
            />
          </label>

          <label>
            Дата и время
            <input
              type="datetime-local"
              value={form.scheduledAt}
              onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })}
              required
            />
          </label>

          <label>
            Описание
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              rows={3}
            />
          </label>

          <div className="form-actions">
            <button className="primary-button" type="submit" disabled={saving}>
              {saving ? 'Сохранение...' : 'Создать запись'}
            </button>
            <button className="secondary-button" type="button" onClick={() => setShowForm(false)}>
              Отмена
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p>Загрузка...</p>
      ) : items.length === 0 ? (
        <p>Записи обслуживания отсутствуют.</p>
      ) : (
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Оборудование</th>
                <th>Тип</th>
                <th>Дата</th>
                <th>Описание</th>
                <th>Статус</th>
                <th>Действия</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>{item.equipment?.name ?? item.equipmentId}</td>
                  <td>{item.maintenanceType}</td>
                  <td>{new Date(item.scheduledAt).toLocaleString('ru-RU')}</td>
                  <td>{item.description || '—'}</td>
                  <td>{statusNames[item.status] ?? item.status}</td>
                  <td>
                    {item.status === 'SCHEDULED' && (
                      <button className="secondary-button" onClick={() => void runAction(item.id, 'start')}>
                        Начать
                      </button>
                    )}
                    {item.status === 'IN_PROGRESS' && (
                      <button className="secondary-button" onClick={() => void runAction(item.id, 'complete')}>
                        Завершить
                      </button>
                    )}
                    {['SCHEDULED', 'IN_PROGRESS'].includes(item.status) && (
                      <button className="danger-button" onClick={() => void runAction(item.id, 'cancel')}>
                        Отменить
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="table-footer">
        <span>Источник данных: <strong>PostgreSQL</strong></span>
        <span>API: <strong>/api/maintenance</strong></span>
      </div>
    </section>
  );
}
