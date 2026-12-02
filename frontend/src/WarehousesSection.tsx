
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  warehousesApi,
  type Warehouse,
  type WarehousePayload,
} from './api/client';

export default function WarehousesSection() {
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingWarehouse, setEditingWarehouse] =
    useState<Warehouse | null>(null);

  const [name, setName] = useState('');
  const [location, setLocation] = useState('');

  const loadWarehouses = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const data = await warehousesApi.getAll({
        isActive: !showArchived,
      });
      setWarehouses(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось загрузить склады',
      );
    } finally {
      setLoading(false);
    }
  }, [showArchived]);

  useEffect(() => {
    void loadWarehouses();
  }, [loadWarehouses]);

  const filteredWarehouses = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return warehouses;

    return warehouses.filter((warehouse) =>
      [
        warehouse.name,
        warehouse.location ?? '',
        warehouse.id,
      ].some((value) => value.toLowerCase().includes(query)),
    );
  }, [warehouses, search]);

  const openCreateModal = () => {
    setEditingWarehouse(null);
    setName('');
    setLocation('');
    setError('');
    setModalOpen(true);
  };

  const openEditModal = (warehouse: Warehouse) => {
    setEditingWarehouse(warehouse);
    setName(warehouse.name);
    setLocation(warehouse.location ?? '');
    setError('');
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingWarehouse(null);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedName = name.trim();
    const trimmedLocation = location.trim();

    if (trimmedName.length < 2) {
      setError('Название склада должно содержать не менее 2 символов');
      return;
    }

    const payload: WarehousePayload = {
      name: trimmedName,
      location: trimmedLocation || null,
    };

    setSaving(true);
    setError('');

    try {
      if (editingWarehouse) {
        await warehousesApi.update(editingWarehouse.id, payload);
        setNotice('Данные склада успешно обновлены');
      } else {
        await warehousesApi.create(payload);
        setNotice('Склад успешно создан');
      }

      setModalOpen(false);
      setEditingWarehouse(null);
      await loadWarehouses();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось сохранить склад',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async (warehouse: Warehouse) => {
    const confirmed = window.confirm(
      `Переместить склад «${warehouse.name}» в архив?`,
    );

    if (!confirmed) return;

    setError('');
    setNotice('');

    try {
      await warehousesApi.deactivate(warehouse.id);
      setNotice(`Склад «${warehouse.name}» перемещён в архив`);
      await loadWarehouses();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось архивировать склад',
      );
    }
  };

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">УПРАВЛЕНИЕ ПРЕДПРИЯТИЕМ</div>
          <h1>Склады</h1>
          <div className="page-description">
            Управление складскими помещениями и местами хранения
          </div>
        </div>

        {!showArchived && (
          <button
            className="primary-button"
            onClick={openCreateModal}
          >
            <span>+</span>
            Добавить склад
          </button>
        )}
      </div>

      {notice && (
        <div className="notice-message">
          {notice}
          <button onClick={() => setNotice('')}>×</button>
        </div>
      )}

      {error && !modalOpen && (
        <div className="alert-message">
          {error}
          <button onClick={() => setError('')}>×</button>
        </div>
      )}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span>Складов в списке</span>
            <span className="stat-icon blue">▤</span>
          </div>
          <div className="stat-value">{warehouses.length}</div>
          <div className="stat-note">
            {showArchived ? 'Архивные склады' : 'Активные склады'}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Складских остатков</span>
            <span className="stat-icon green">▦</span>
          </div>
          <div className="stat-value">
            {warehouses.reduce(
              (sum, warehouse) => sum + (warehouse._count?.balances ?? 0),
              0,
            )}
          </div>
          <div className="stat-note">Записей складских остатков</div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Складских операций</span>
            <span className="stat-icon gray">⇄</span>
          </div>
          <div className="stat-value">
            {warehouses.reduce(
              (sum, warehouse) =>
                sum + (warehouse._count?.transactions ?? 0),
              0,
            )}
          </div>
          <div className="stat-note">Операций по выбранным складам</div>
        </div>
      </div>

      <div className="content-card">
        <div className="card-heading">
          <div>
            <h2>Список складов</h2>
            <p>
              {showArchived
                ? 'Архивные складские помещения'
                : 'Все действующие складские помещения предприятия'}
            </p>
          </div>
          <div className="record-count">
            Найдено: <strong>{filteredWarehouses.length}</strong>
          </div>
        </div>

        <div className="table-toolbar">
          <div className="search-box">
            <span>⌕</span>
            <input
              type="text"
              placeholder="Поиск по названию, адресу или ID..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <label className="inactive-filter">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(event) => {
                setShowArchived(event.target.checked);
                setSearch('');
                setNotice('');
                setError('');
              }}
            />
            Показать архивные
          </label>
        </div>

        {loading ? (
          <div className="state-message">
            <div className="loader" />
            <h3>Загрузка складов</h3>
            <p>Получаем данные с сервера</p>
          </div>
        ) : error ? (
          <div className="state-message error-state">
            <div className="state-icon">!</div>
            <h3>Не удалось загрузить склады</h3>
            <p>{error}</p>
            <button
              className="secondary-button"
              onClick={() => void loadWarehouses()}
            >
              Повторить
            </button>
          </div>
        ) : filteredWarehouses.length === 0 ? (
          <div className="state-message">
            <div className="state-icon">▤</div>
            <h3>
              {search
                ? 'Ничего не найдено'
                : showArchived
                  ? 'В архиве пока нет складов'
                  : 'Склады ещё не добавлены'}
            </h3>
            <p>
              {search
                ? 'Попробуйте изменить поисковый запрос'
                : showArchived
                  ? 'Архивированные склады появятся здесь'
                  : 'Добавьте первый склад, чтобы начать вести складской учёт'}
            </p>
            {!search && !showArchived && (
              <button
                className="primary-button"
                onClick={openCreateModal}
              >
                <span>+</span>
                Добавить склад
              </button>
            )}
          </div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>СКЛАД</th>
                  <th>РАСПОЛОЖЕНИЕ</th>
                  <th>ОСТАТКИ</th>
                  <th>ОПЕРАЦИИ</th>
                  <th>СТАТУС</th>
                  <th>ДЕЙСТВИЯ</th>
                </tr>
              </thead>
              <tbody>
                {filteredWarehouses.map((warehouse) => (
                  <tr key={warehouse.id}>
                    <td>
                      <div className="department-name">
                        <div className="department-symbol">▤</div>
                        {warehouse.name}
                      </div>
                    </td>
                    <td>
                      {warehouse.location || 'Не указано'}
                    </td>
                    <td>{warehouse._count?.balances ?? 0}</td>
                    <td>{warehouse._count?.transactions ?? 0}</td>
                    <td>
                      <span
                        className={`status-badge ${
                          warehouse.isActive
                            ? 'active-badge'
                            : 'inactive-badge'
                        }`}
                      >
                        <span />
                        {warehouse.isActive ? 'Активен' : 'В архиве'}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        {!showArchived && (
                          <>
                            <button
                              className="table-action edit-action"
                              onClick={() => openEditModal(warehouse)}
                            >
                              Изменить
                            </button>
                            <button
                              className="table-action deactivate-action"
                              onClick={() => void handleDeactivate(warehouse)}
                            >
                              В архив
                            </button>
                          </>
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
            Показано <strong>{filteredWarehouses.length}</strong> из{' '}
            <strong>{warehouses.length}</strong>
          </span>
          <span>
            {showArchived ? 'Архивные склады' : 'Активные склады'}
          </span>
        </div>
      </div>

      {modalOpen && (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <div
            className="department-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="warehouse-modal-title"
          >
            <div className="modal-heading">
              <div>
                <div className="eyebrow">
                  СКЛАДСКОЙ УЧЁТ
                </div>
                <h2 id="warehouse-modal-title">
                  {editingWarehouse ? 'Редактирование склада' : 'Новый склад'}
                </h2>
                <p>
                  {editingWarehouse
                    ? 'Измените информацию о складском помещении'
                    : 'Заполните информацию о новом складском помещении'}
                </p>
              </div>

              <button
                className="modal-close"
                onClick={closeModal}
                disabled={saving}
                aria-label="Закрыть"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="form-field">
                <label htmlFor="warehouse-name">
                  Название склада <span>*</span>
                </label>
                <input
                  id="warehouse-name"
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Например, Основной склад"
                  minLength={2}
                  maxLength={150}
                  required
                  autoFocus
                />
              </div>

              <div className="form-field">
                <label htmlFor="warehouse-location">
                  Расположение
                </label>
                <input
                  id="warehouse-location"
                  type="text"
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                  placeholder="Например, Корпус 1, помещение 105"
                  maxLength={300}
                />
                <div className="field-hint">
                  Необязательное поле
                </div>
              </div>

              {error && (
                <div className="modal-error">{error}</div>
              )}

              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={saving}
                >
                  {saving
                    ? 'Сохранение...'
                    : editingWarehouse
                      ? 'Сохранить изменения'
                      : 'Создать склад'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
