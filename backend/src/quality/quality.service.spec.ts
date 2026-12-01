
import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QualityService } from './quality.service.js';

describe('QualityService', () => {
  const orderId = '75dc122e-0b7b-47bb-805d-6d48cd44312b';
  const operationId = '012fa413-359c-440e-9b2d-fc9ab10e5b85';
  const employeeId = 'dbb487a1-77b1-47aa-a654-eecf0517c1c6';

  const tx = {
    employee: {
      findUnique: vi.fn(),
    },
    productionOrder: {
      findUnique: vi.fn(),
    },
    productionOperation: {
      findUnique: vi.fn(),
    },
    qualityInspection: {
      aggregate: vi.fn(),
      create: vi.fn(),
    },
  };

  const prismaMock = {
    $transaction: vi.fn(),
  };

  let service: QualityService;

  const validDto = {
    productionOrderId: orderId,
    productionOperationId: operationId,
    inspectorEmployeeId: employeeId,
    inspectedQuantity: 10,
    acceptedQuantity: 9,
    rejectedQuantity: 1,
    defectDescription: 'Обнаружен дефект',
  };

  beforeEach(() => {
    vi.clearAllMocks();

    tx.employee.findUnique.mockResolvedValue({
      id: employeeId,
      isActive: true,
    });

    tx.productionOrder.findUnique.mockResolvedValue({
      id: orderId,
      status: 'COMPLETED',
      completedQuantity: new Prisma.Decimal(100),
    });

    tx.productionOperation.findUnique.mockResolvedValue({
      id: operationId,
      productionOrderId: orderId,
      completedQuantity: new Prisma.Decimal(100),
    });

    tx.qualityInspection.aggregate.mockResolvedValue({
      _sum: {
        inspectedQuantity: new Prisma.Decimal(0),
      },
    });

    tx.qualityInspection.create.mockResolvedValue({
      id: 'f9ef5a18-f9bf-4118-b6e8-4e39fa492f46',
      ...validDto,
    });

    prismaMock.$transaction.mockImplementation(
      async (callback: (transaction: typeof tx) => unknown) =>
        callback(tx),
    );

    service = new QualityService(prismaMock as never);
  });

  it('создаёт проверку качества с корректными данными', async () => {
    const result = await service.create(validDto);

    expect(result).toBeDefined();
    expect(tx.qualityInspection.create).toHaveBeenCalledOnce();

    expect(tx.qualityInspection.create).toHaveBeenCalledWith({
      data: {
        productionOrderId: orderId,
        productionOperationId: operationId,
        inspectorEmployeeId: employeeId,
        inspectedQuantity: new Prisma.Decimal(10),
        acceptedQuantity: new Prisma.Decimal(9),
        rejectedQuantity: new Prisma.Decimal(1),
        defectDescription: 'Обнаружен дефект',
      },
    });
  });

  it('отклоняет проверку количества сверх доступного остатка', async () => {
    tx.qualityInspection.aggregate.mockResolvedValue({
      _sum: {
        inspectedQuantity: new Prisma.Decimal(20),
      },
    });

    await expect(
      service.create({
        ...validDto,
        inspectedQuantity: 85,
        acceptedQuantity: 85,
        rejectedQuantity: 0,
      }),
    ).rejects.toThrow(BadRequestException);

    expect(tx.qualityInspection.create).not.toHaveBeenCalled();
  });

  it('отклоняет проверку с неправильной суммой принятой и забракованной продукции', async () => {
    await expect(
      service.create({
        ...validDto,
        inspectedQuantity: 10,
        acceptedQuantity: 8,
        rejectedQuantity: 1,
      }),
    ).rejects.toThrow(BadRequestException);

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('отклоняет проверку неактивным сотрудником', async () => {
    tx.employee.findUnique.mockResolvedValue({
      id: employeeId,
      isActive: false,
    });

    await expect(service.create(validDto)).rejects.toThrow(
      BadRequestException,
    );

    expect(tx.qualityInspection.create).not.toHaveBeenCalled();
  });

  it('не разрешает проверку всего незавершённого заказа', async () => {
    tx.productionOrder.findUnique.mockResolvedValue({
      id: orderId,
      status: 'IN_PROGRESS',
      completedQuantity: new Prisma.Decimal(0),
    });

    const { productionOperationId: _operationId, ...orderDto } =
      validDto;

    await expect(service.create(orderDto)).rejects.toThrow(
      BadRequestException,
    );

    expect(tx.qualityInspection.create).not.toHaveBeenCalled();
  });
});
