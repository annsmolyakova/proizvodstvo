import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  productsApi,
  productOperationsApi,
  type Product,
  type ProductOperation,
  type ProductPayload,
  type ProductUpdatePayload,
  type ProductOperationPayload,
  type ProductOperationUpdatePayload,
} from './api/client';

type ProductForm = {
  sku: string;
  name: string;
  category: string;
  unit: string;
  description: string;
};

type OperationForm = {
  sequenceNumber: string;
  name: string;
  plannedDurationMinutes: string;
  description: string;
};

const emptyProductForm: ProductForm = {
  sku: '',
  name: '',
  category: '',
  unit: 'шт.',
  description: '',
};

const emptyOperationForm: OperationForm = {
  sequenceNumber: '1',
  name: '',
  plannedDurationMinutes: '',
  description: '',
};

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function ProductsSection() {
  const [products, setProducts] = useState<Product[]>([]);
  const [operations, setOperations] = useState<ProductOperation[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [loading, setLoading] = useState(true);
  const [operationsLoading, setOperationsLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [operationModalOpen, setOperationModalOpen] = useState(false);

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editingOperation, setEditingOperation] =
    useState<ProductOperation | null>(null);

  const [productForm, setProductForm] =
    useState<ProductForm>(emptyProductForm);
  const [operationForm, setOperationForm] =
    useState<OperationForm>(emptyOperationForm);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const result = await productsApi.getAll({
        isActive: !showArchived,
      });

      setProducts(result);

      // Сохраняем выбранное изделие, обновляя его данными из каталога.
      // Функция не зависит от selectedProduct, поэтому выбор изделия
      // не запускает повторную загрузку всего каталога.
      setSelectedProduct((currentSelected) => {
        if (!currentSelected) {
          return null;
        }

        const updatedSelected = result.find(
          (item) => item.id === currentSelected.id,
        );

        if (!updatedSelected) {
          setOperations([]);
          return null;
        }

        return updatedSelected;
      });
    } catch (err) {
      setError(
        getErrorMessage(err, 'Не удалось загрузить каталог продукции.'),
      );
    } finally {
      setLoading(false);
    }
  }, [showArchived]);

  const loadOperations = useCallback(async (productId: string) => {
    setOperationsLoading(true);
    setError('');

    try {
      const result = await productOperationsApi.getAll(productId);
      setOperations(result);
    } catch (err) {
      setError(
        getErrorMessage(err, 'Не удалось загрузить технологические операции.'),
      );
      setOperations([]);
    } finally {
      setOperationsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return products;

    return products.filter((item) =>
      [
        item.sku,
        item.name,
        item.category ?? '',
        item.unit,
      ].some((value) => value.toLowerCase().includes(query)),
    );
  }, [products, search]);

  const openCreateProduct = () => {
    setEditingProduct(null);
    setProductForm(emptyProductForm);
    setError('');
    setNotice('');
    setProductModalOpen(true);
  };

  const openEditProduct = (product: Product) => {
    if (!product.isActive) return;

    setEditingProduct(product);
    setProductForm({
      sku: product.sku,
      name: product.name,
      category: product.category ?? '',
      unit: product.unit,
      description: product.description ?? '',
    });
    setError('');
    setNotice('');
    setProductModalOpen(true);
  };

  const closeProductModal = () => {
    if (saving) return;
    setProductModalOpen(false);
    setEditingProduct(null);
    setProductForm(emptyProductForm);
  };

  const saveProduct = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const sku = productForm.sku.trim();
    const name = productForm.name.trim();
    const category = productForm.category.trim();
    const unit = productForm.unit.trim();
    const description = productForm.description.trim();

    if (sku.length < 2 || sku.length > 50) {
      setError('Артикул должен содержать от 2 до 50 символов.');
      return;
    }

    if (name.length < 2 || name.length > 200) {
      setError('Название должно содержать от 2 до 200 символов.');
      return;
    }

    if (!unit || unit.length > 30) {
      setError('Укажите единицу измерения длиной до 30 символов.');
      return;
    }

    if (category.length > 100) {
      setError('Категория не должна превышать 100 символов.');
      return;
    }

    if (description.length > 1000) {
      setError('Описание не должно превышать 1000 символов.');
      return;
    }

    const payload: ProductPayload = {
      sku,
      name,
      category: category || null,
      unit,
      description: description || null,
    };

    setSaving(true);
    setError('');
    setNotice('');

    try {
      if (editingProduct) {
        const updatePayload: ProductUpdatePayload = payload;
        await productsApi.update(editingProduct.id, updatePayload);
        setNotice('Изменения продукции сохранены.');
      } else {
        await productsApi.create(payload);
        setNotice('Продукция добавлена в каталог.');
      }

      setProductModalOpen(false);
      setEditingProduct(null);
      setProductForm(emptyProductForm);
      await loadProducts();
    } catch (err) {
      setError(getErrorMessage(err, 'Не удалось сохранить продукцию.'));
    } finally {
      setSaving(false);
    }
  };

  const selectProduct = async (product: Product) => {
    setSelectedProduct(product);
    setOperations([]);
    setNotice('');
    await loadOperations(product.id);
  };

  const openCreateOperation = () => {
    if (!selectedProduct || !selectedProduct.isActive) return;

    setEditingOperation(null);
    setOperationForm({
      ...emptyOperationForm,
      sequenceNumber: String(operations.length + 1),
    });
    setError('');
    setNotice('');
    setOperationModalOpen(true);
  };

  const openEditOperation = (operation: ProductOperation) => {
    if (!selectedProduct?.isActive) return;

    setEditingOperation(operation);
    setOperationForm({
      sequenceNumber: String(operation.sequenceNumber),
      name: operation.name,
      plannedDurationMinutes:
        operation.plannedDurationMinutes?.toString() ?? '',
      description: operation.description ?? '',
    });
    setError('');
    setNotice('');
    setOperationModalOpen(true);
  };

  const closeOperationModal = () => {
    if (saving) return;
    setOperationModalOpen(false);
    setEditingOperation(null);
    setOperationForm(emptyOperationForm);
  };

  const saveOperation = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selectedProduct) return;

    const sequenceNumber = Number(operationForm.sequenceNumber);
    const name = operationForm.name.trim();
    const durationText = operationForm.plannedDurationMinutes.trim();
    const plannedDurationMinutes =
      durationText === '' ? null : Number(durationText);
    const description = operationForm.description.trim();

    if (!Number.isInteger(sequenceNumber) || sequenceNumber < 1) {
      setError('Номер операции должен быть положительным целым числом.');
      return;
    }

    if (name.length < 2 || name.length > 200) {
      setError('Название операции должно содержать от 2 до 200 символов.');
      return;
    }

    if (
      plannedDurationMinutes !== null &&
      (!Number.isInteger(plannedDurationMinutes) ||
        plannedDurationMinutes < 1)
    ) {
      setError('Длительность должна быть положительным целым числом минут.');
      return;
    }

    if (description.length > 1000) {
      setError('Описание не должно превышать 1000 символов.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');

    try {
      if (editingOperation) {
        const payload: ProductOperationUpdatePayload = {
          sequenceNumber,
          name,
          plannedDurationMinutes,
          description: description || null,
        };

        await productOperationsApi.update(editingOperation.id, payload);
        setNotice('Технологическая операция обновлена.');
      } else {
        const payload: ProductOperationPayload = {
          productId: selectedProduct.id,
          sequenceNumber,
          name,
          plannedDurationMinutes,
          description: description || null,
        };

        await productOperationsApi.create(payload);
        setNotice('Технологическая операция добавлена.');
      }

      setOperationModalOpen(false);
      setEditingOperation(null);
      setOperationForm(emptyOperationForm);
      await loadOperations(selectedProduct.id);
      await loadProducts();
    } catch (err) {
      setError(
        getErrorMessage(err, 'Не удалось сохранить технологическую операцию.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const deleteOperation = async (operation: ProductOperation) => {
    if (!selectedProduct) return;

    if (operation._count?.productionOperations) {
      setError(
        'Нельзя удалить операцию, которая уже используется в производственных операциях.',
      );
      return;
    }

    if (!window.confirm(`Удалить операцию «${operation.name}»?`)) return;

    setError('');
    setNotice('');

    try {
      await productOperationsApi.remove(operation.id);
      setNotice('Технологическая операция удалена.');
      await loadOperations(selectedProduct.id);
      await loadProducts();
    } catch (err) {
      setError(getErrorMessage(err, 'Не удалось удалить операцию.'));
    }
  };

  const archiveProduct = async (product: Product) => {
    const orderCount = product._count?.productionOrders ?? 0;

    if (orderCount > 0) {
      setError(
        'Нельзя архивировать продукцию, связанную с производственными заказами.',
      );
      return;
    }

    if (
      !window.confirm(
        `Переместить продукцию «${product.name}» в архив?`,
      )
    ) {
      return;
    }

    setError('');
    setNotice('');

    try {
      await productsApi.deactivate(product.id);

      if (selectedProduct?.id === product.id) {
        setSelectedProduct(null);
        setOperations([]);
      }

      setNotice('Продукция перемещена в архив.');
      await loadProducts();
    } catch (err) {
      setError(getErrorMessage(err, 'Не удалось архивировать продукцию.'));
    }
  };

  const activeProductsCount = products.filter(
    (item) => item.isActive,
  ).length;

  return (
    <section className="products-section">
      <div className="section-heading">
        <div>
          <div className="eyebrow">НОМЕНКЛАТУРА ПРЕДПРИЯТИЯ</div>
          <h1>Продукция</h1>
          <p>Каталог выпускаемых изделий и их технологических операций.</p>
        </div>

        <button
          className="primary-button"
          type="button"
          onClick={openCreateProduct}
          disabled={showArchived}
        >
          + Добавить продукцию
        </button>
      </div>

      <div className="stats-grid">
        <article className="stat-card">
          <span>Записей в списке</span>
          <strong>{products.length}</strong>
        </article>
        <article className="stat-card">
          <span>Активная продукция</span>
          <strong>{showArchived ? '—' : activeProductsCount}</strong>
        </article>
        <article className="stat-card">
          <span>Найдено</span>
          <strong>{filteredProducts.length}</strong>
        </article>
      </div>

      <div className="content-card">
        <div className="toolbar">
          <input
            className="search-input"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Поиск по артикулу, названию или категории..."
          />

          <button
            className="secondary-button"
            type="button"
            onClick={() => {
              setShowArchived((value) => !value);
              setSelectedProduct(null);
              setOperations([]);
              setSearch('');
              setNotice('');
              setError('');
            }}
          >
            {showArchived ? 'Показать активные' : 'Показать архив'}
          </button>

          <button
            className="secondary-button"
            type="button"
            onClick={() => void loadProducts()}
            disabled={loading}
          >
            Обновить
          </button>
        </div>

        {error && <div className="form-error">{error}</div>}
        {notice && <div className="form-success">{notice}</div>}

        {loading ? (
          <div className="empty-state">Загрузка каталога продукции...</div>
        ) : filteredProducts.length === 0 ? (
          <div className="empty-state">
            <h3>
              {showArchived
                ? 'В архиве пока нет продукции'
                : 'Продукция пока не добавлена'}
            </h3>
            <p>
              {search
                ? 'По заданным параметрам ничего не найдено.'
                : 'Добавьте первую позицию в каталог.'}
            </p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Артикул</th>
                  <th>Наименование</th>
                  <th>Категория</th>
                  <th>Ед. изм.</th>
                  <th>Операции</th>
                  <th>Заказы</th>
                  <th>Действия</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.map((product) => (
                  <tr
                    key={product.id}
                    className={
                      selectedProduct?.id === product.id
                        ? 'selected-row'
                        : ''
                    }
                    onClick={() => void selectProduct(product)}
                  >
                    <td>
                      <strong>{product.sku}</strong>
                    </td>
                    <td>{product.name}</td>
                    <td>{product.category || '—'}</td>
                    <td>{product.unit}</td>
                    <td>{product._count?.operations ?? 0}</td>
                    <td>{product._count?.productionOrders ?? 0}</td>
                    <td>
                      <div className="table-actions">
                        <button
                          className="text-button"
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            void selectProduct(product);
                          }}
                        >
                          Операции
                        </button>
                        {!showArchived && (
                          <>
                            <button
                              className="text-button"
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                openEditProduct(product);
                              }}
                            >
                              Изменить
                            </button>
                            <button
                              className="text-button danger-text"
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                void archiveProduct(product);
                              }}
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
      </div>

      {selectedProduct && (
        <div className="content-card operations-card">
          <div className="section-heading compact-heading">
            <div>
              <div className="eyebrow">ТЕХНОЛОГИЧЕСКИЙ МАРШРУТ</div>
              <h2>{selectedProduct.name}</h2>
              <p>
                Артикул: {selectedProduct.sku} · Единица измерения:{' '}
                {selectedProduct.unit}
              </p>
            </div>

            <button
              className="primary-button"
              type="button"
              onClick={openCreateOperation}
              disabled={!selectedProduct.isActive}
            >
              + Добавить операцию
            </button>
          </div>

          {selectedProduct.description && (
            <p className="product-description">
              {selectedProduct.description}
            </p>
          )}

          {operationsLoading ? (
            <div className="empty-state">Загрузка технологических операций...</div>
          ) : operations.length === 0 ? (
            <div className="empty-state">
              <h3>Технологические операции не заданы</h3>
              <p>Добавьте операции, чтобы сформировать маршрут изготовления изделия.</p>
            </div>
          ) : (
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>№</th>
                    <th>Операция</th>
                    <th>Плановая длительность</th>
                    <th>Описание</th>
                    <th>Использование</th>
                    <th>Действия</th>
                  </tr>
                </thead>
                <tbody>
                  {operations.map((operation) => (
                    <tr key={operation.id}>
                      <td>
                        <strong>{operation.sequenceNumber}</strong>
                      </td>
                      <td>{operation.name}</td>
                      <td>
                        {operation.plannedDurationMinutes != null
                          ? `${operation.plannedDurationMinutes} мин.`
                          : 'Не задана'}
                      </td>
                      <td>{operation.description || '—'}</td>
                      <td>
                        {operation._count?.productionOperations ?? 0}
                      </td>
                      <td>
                        <div className="table-actions">
                          {selectedProduct.isActive && (
                            <>
                              <button
                                className="text-button"
                                type="button"
                                onClick={() => openEditOperation(operation)}
                              >
                                Изменить
                              </button>
                              <button
                                className="text-button danger-text"
                                type="button"
                                onClick={() => void deleteOperation(operation)}
                                disabled={
                                  (operation._count?.productionOperations ?? 0) > 0
                                }
                              >
                                Удалить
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
        </div>
      )}

      {productModalOpen && (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeProductModal();
          }}
        >
          <section
            className="department-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-modal-title"
          >
            <div className="modal-heading">
              <div>
                <div className="eyebrow">КАТАЛОГ ПРОДУКЦИИ</div>
                <h2 id="product-modal-title">
                  {editingProduct ? 'Редактирование продукции' : 'Новая продукция'}
                </h2>
                <p>Заполните основные сведения об изделии.</p>
              </div>
              <button
                className="modal-close"
                type="button"
                onClick={closeProductModal}
                disabled={saving}
                aria-label="Закрыть"
              >
                ×
              </button>
            </div>

            <form onSubmit={(event) => void saveProduct(event)}>
              <div className="form-field">
                <label htmlFor="product-sku">Артикул *</label>
                <input
                  id="product-sku"
                  required
                  minLength={2}
                  maxLength={50}
                  value={productForm.sku}
                  onChange={(event) =>
                    setProductForm((form) => ({
                      ...form,
                      sku: event.target.value,
                    }))
                  }
                />
              </div>

              <div className="form-field">
                <label htmlFor="product-name">Наименование *</label>
                <input
                  id="product-name"
                  required
                  minLength={2}
                  maxLength={200}
                  value={productForm.name}
                  onChange={(event) =>
                    setProductForm((form) => ({
                      ...form,
                      name: event.target.value,
                    }))
                  }
                />
              </div>

              <div className="form-field">
                <label htmlFor="product-category">Категория</label>
                <input
                  id="product-category"
                  maxLength={100}
                  value={productForm.category}
                  onChange={(event) =>
                    setProductForm((form) => ({
                      ...form,
                      category: event.target.value,
                    }))
                  }
                  placeholder="Например, готовые изделия"
                />
              </div>

              <div className="form-field">
                <label htmlFor="product-unit">Единица измерения *</label>
                <input
                  id="product-unit"
                  required
                  maxLength={30}
                  value={productForm.unit}
                  onChange={(event) =>
                    setProductForm((form) => ({
                      ...form,
                      unit: event.target.value,
                    }))
                  }
                  placeholder="шт., кг, т"
                />
              </div>

              <div className="form-field">
                <label htmlFor="product-description">Описание</label>
                <textarea
                  id="product-description"
                  maxLength={1000}
                  rows={3}
                  value={productForm.description}
                  onChange={(event) =>
                    setProductForm((form) => ({
                      ...form,
                      description: event.target.value,
                    }))
                  }
                />
              </div>

              {error && <div className="modal-error">{error}</div>}

              <div className="modal-actions">
                <button
                  className="secondary-button"
                  type="button"
                  onClick={closeProductModal}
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
                    : editingProduct
                      ? 'Сохранить изменения'
                      : 'Создать продукцию'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {operationModalOpen && (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeOperationModal();
          }}
        >
          <section
            className="department-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="operation-modal-title"
          >
            <div className="modal-heading">
              <div>
                <div className="eyebrow">ТЕХНОЛОГИЧЕСКИЙ МАРШРУТ</div>
                <h2 id="operation-modal-title">
                  {editingOperation
                    ? 'Редактирование операции'
                    : 'Новая операция'}
                </h2>
                <p>{selectedProduct?.name}</p>
              </div>
              <button
                className="modal-close"
                type="button"
                onClick={closeOperationModal}
                disabled={saving}
                aria-label="Закрыть"
              >
                ×
              </button>
            </div>

            <form onSubmit={(event) => void saveOperation(event)}>
              <div className="form-field">
                <label htmlFor="operation-sequence">Порядковый номер *</label>
                <input
                  id="operation-sequence"
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={operationForm.sequenceNumber}
                  onChange={(event) =>
                    setOperationForm((form) => ({
                      ...form,
                      sequenceNumber: event.target.value,
                    }))
                  }
                />
              </div>

              <div className="form-field">
                <label htmlFor="operation-name">Название операции *</label>
                <input
                  id="operation-name"
                  required
                  minLength={2}
                  maxLength={200}
                  value={operationForm.name}
                  onChange={(event) =>
                    setOperationForm((form) => ({
                      ...form,
                      name: event.target.value,
                    }))
                  }
                />
              </div>

              <div className="form-field">
                <label htmlFor="operation-duration">
                  Плановая длительность, мин.
                </label>
                <input
                  id="operation-duration"
                  type="number"
                  min={1}
                  step={1}
                  value={operationForm.plannedDurationMinutes}
                  onChange={(event) =>
                    setOperationForm((form) => ({
                      ...form,
                      plannedDurationMinutes: event.target.value,
                    }))
                  }
                  placeholder="Не задана"
                />
              </div>

              <div className="form-field">
                <label htmlFor="operation-description">Описание</label>
                <textarea
                  id="operation-description"
                  maxLength={1000}
                  rows={3}
                  value={operationForm.description}
                  onChange={(event) =>
                    setOperationForm((form) => ({
                      ...form,
                      description: event.target.value,
                    }))
                  }
                />
              </div>

              {error && <div className="modal-error">{error}</div>}

              <div className="modal-actions">
                <button
                  className="secondary-button"
                  type="button"
                  onClick={closeOperationModal}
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
                    : editingOperation
                      ? 'Сохранить изменения'
                      : 'Добавить операцию'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}

export default ProductsSection;