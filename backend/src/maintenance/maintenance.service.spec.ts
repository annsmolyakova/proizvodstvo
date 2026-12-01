
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  EquipmentStatus,
  MaintenanceStatus,
  ProductionOperationStatus,
} from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MaintenanceService } from './maintenance.service.js';

describe('MaintenanceService', () => {
  const equipmentId = 'eef427d9-4546-46b1-ab21-e118aabf292c';
  const maintenanceId = '8ccb8326-dd14-4706-af23-09f50b2f0fa3';

  const equipment = {
    id: equipmentId,
    inventoryNumber: 'EQ-002',
    name: 'Токарный станок 16К20 №2',
    status: EquipmentStatus.AVAILABLE,
  };

  const maintenance = {
    id: maintenanceId,
    equipmentId,
    maintenanceType: 'Плановое техническое обслуживание',
    description: 'Проверка оборудования',
    scheduledAt: new Date('2026-12-05T09:00:00.000Z'),
    completedAt: null,
    status: MaintenanceStatus.SCHEDULED,
  };

  const tx = {
    equipmentMaintenance: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    equipment: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    productionOperation: {
      findFirst: vi.fn(),
    },
  };

  const prismaMock = {
    equipmentMaintenance: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    equipment: {
      findUnique: vi.fn(),
    },
    $transaction: vi.fn(),
  };

  let service: MaintenanceService;

  const validDto = {
    equipmentId,
    maintenanceType: 'Плановое техническое обслуживание',
    description: 'Проверка оборудования',
    scheduledAt: '2026-12-05T09:00:00.000Z',
  };

  beforeEach(() => {
    vi.clearAllMocks();

    tx.equipmentMaintenance.findUnique.mockResolvedValue({
      ...maintenance,
      equipment,
    });

    tx.equipmentMaintenance.findFirst.mockResolvedValue(null);

    tx.equipmentMaintenance.create.mockResolvedValue({
      ...maintenance,
      equipment,
    });

    tx.equipmentMaintenance.update.mockResolvedValue({
      ...maintenance,
      status: MaintenanceStatus.IN_PROGRESS,
      equipment: {
        ...equipment,
        status: EquipmentStatus.MAINTENANCE,
      },
    });

    tx.equipment.findUnique.mockResolvedValue(equipment);

    tx.equipment.update.mockResolvedValue({
      ...equipment,
      status: EquipmentStatus.MAINTENANCE,
    });

    tx.productionOperation.findFirst.mockResolvedValue(null);

    prismaMock.equipment.findUnique.mockResolvedValue(equipment);

    prismaMock.equipmentMaintenance.create.mockResolvedValue({
      ...maintenance,
      equipment,
    });

    prismaMock.$transaction.mockImplementation(
      async (callback: (transaction: typeof tx) => unknown) =>
        callback(tx),
    );

    service = new MaintenanceService(prismaMock as never);
  });

  it('создаёт запись обслуживания с начальным статусом SCHEDULED', async () => {
    const result = await service.create(validDto);

    expect(result).toBeDefined();
    expect(prismaMock.equipmentMaintenance.create).toHaveBeenCalledWith({
      data: {
        equipmentId,
        maintenanceType: validDto.maintenanceType,
        description: validDto.description,
        scheduledAt: new Date(validDto.scheduledAt),
        status: MaintenanceStatus.SCHEDULED,
      },
      include: {
        equipment: true,
      },
    });
  });

  it('отклоняет создание обслуживания с некорректным UUID оборудования', async () => {
    await expect(
      service.create({
        ...validDto,
        equipmentId: 'invalid-id',
      }),
    ).rejects.toThrow(BadRequestException);

    expect(prismaMock.equipmentMaintenance.create).not.toHaveBeenCalled();
  });

  it('не разрешает создать обслуживание для выведенного из эксплуатации оборудования', async () => {
    prismaMock.equipment.findUnique.mockResolvedValue({
      ...equipment,
      status: EquipmentStatus.DECOMMISSIONED,
    });

    await expect(service.create(validDto)).rejects.toThrow(
      BadRequestException,
    );

    expect(prismaMock.equipmentMaintenance.create).not.toHaveBeenCalled();
  });

  it('не находит оборудование при создании обслуживания', async () => {
    prismaMock.equipment.findUnique.mockResolvedValue(null);

    await expect(service.create(validDto)).rejects.toThrow(
      NotFoundException,
    );

    expect(prismaMock.equipmentMaintenance.create).not.toHaveBeenCalled();
  });

  it('запускает обслуживание и переводит оборудование в MAINTENANCE', async () => {
    const result = await service.start(maintenanceId);

    expect(result).toBeDefined();

    expect(tx.equipment.update).toHaveBeenCalledWith({
      where: { id: equipmentId },
      data: { status: EquipmentStatus.MAINTENANCE },
    });

    expect(tx.equipmentMaintenance.update).toHaveBeenCalledWith({
      where: { id: maintenanceId },
      data: { status: MaintenanceStatus.IN_PROGRESS },
      include: { equipment: true },
    });
  });

  it('не разрешает начать обслуживание, если оборудование занято производственной операцией', async () => {
    tx.productionOperation.findFirst.mockResolvedValue({
      id: 'operation-id',
      status: ProductionOperationStatus.IN_PROGRESS,
    });

    await expect(service.start(maintenanceId)).rejects.toThrow(
      ConflictException,
    );

    expect(tx.equipment.update).not.toHaveBeenCalled();
    expect(tx.equipmentMaintenance.update).not.toHaveBeenCalled();
  });

  it('не разрешает начать обслуживание оборудования, которое не находится в статусе AVAILABLE', async () => {
    tx.equipment.findUnique.mockResolvedValue({
      ...equipment,
      status: EquipmentStatus.MAINTENANCE,
    });

    await expect(service.start(maintenanceId)).rejects.toThrow(
      ConflictException,
    );

    expect(tx.equipmentMaintenance.update).not.toHaveBeenCalled();
  });

  it('не разрешает повторно начать уже выполняющееся обслуживание', async () => {
    tx.equipmentMaintenance.findUnique.mockResolvedValue({
      ...maintenance,
      status: MaintenanceStatus.IN_PROGRESS,
      equipment,
    });

    await expect(service.start(maintenanceId)).rejects.toThrow(
      BadRequestException,
    );

    expect(tx.equipment.update).not.toHaveBeenCalled();
  });

  it('завершает обслуживание и возвращает оборудование в AVAILABLE', async () => {
    tx.equipmentMaintenance.findUnique.mockResolvedValue({
      ...maintenance,
      status: MaintenanceStatus.IN_PROGRESS,
    });

    const result = await service.complete(maintenanceId);

    expect(result).toBeDefined();

    expect(tx.equipment.update).toHaveBeenCalledWith({
      where: { id: equipmentId },
      data: { status: EquipmentStatus.AVAILABLE },
    });

    expect(tx.equipmentMaintenance.update).toHaveBeenCalledWith({
      where: { id: maintenanceId },
      data: {
        status: MaintenanceStatus.COMPLETED,
        completedAt: expect.any(Date),
      },
      include: { equipment: true },
    });
  });

  it('не разрешает завершить обслуживание, которое ещё не началось', async () => {
    await expect(service.complete(maintenanceId)).rejects.toThrow(
      BadRequestException,
    );

    expect(tx.equipment.update).not.toHaveBeenCalled();
    expect(tx.equipmentMaintenance.update).not.toHaveBeenCalled();
  });

  it('отменяет запланированное обслуживание без изменения статуса оборудования', async () => {
    const result = await service.cancel(maintenanceId);

    expect(result).toBeDefined();

    expect(tx.equipment.update).not.toHaveBeenCalled();

    expect(tx.equipmentMaintenance.update).toHaveBeenCalledWith({
      where: { id: maintenanceId },
      data: {
        status: MaintenanceStatus.CANCELLED,
      },
      include: { equipment: true },
    });
  });

  it('отменяет начатое обслуживание и возвращает оборудование в AVAILABLE', async () => {
    tx.equipmentMaintenance.findUnique.mockResolvedValue({
      ...maintenance,
      status: MaintenanceStatus.IN_PROGRESS,
    });

    const result = await service.cancel(maintenanceId);

    expect(result).toBeDefined();

    expect(tx.equipment.update).toHaveBeenCalledWith({
      where: { id: equipmentId },
      data: { status: EquipmentStatus.AVAILABLE },
    });

    expect(tx.equipmentMaintenance.update).toHaveBeenCalledWith({
      where: { id: maintenanceId },
      data: {
        status: MaintenanceStatus.CANCELLED,
      },
      include: { equipment: true },
    });
  });

  it('не разрешает отменить завершённое обслуживание', async () => {
    tx.equipmentMaintenance.findUnique.mockResolvedValue({
      ...maintenance,
      status: MaintenanceStatus.COMPLETED,
    });

    await expect(service.cancel(maintenanceId)).rejects.toThrow(
      BadRequestException,
    );

    expect(tx.equipmentMaintenance.update).not.toHaveBeenCalled();
  });

  it('возвращает NotFoundException для отсутствующей записи обслуживания', async () => {
    tx.equipmentMaintenance.findUnique.mockResolvedValue(null);

    await expect(service.start(maintenanceId)).rejects.toThrow(
      NotFoundException,
    );
  });
});
