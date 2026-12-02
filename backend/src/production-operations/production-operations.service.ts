
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  ProductionOperationStatus,
  ProductionOrderStatus,
  EquipmentStatus,
  Prisma,
} from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service.js';
import { AssignProductionOperationDto } from './dto/assign-production-operation.dto.js';
import { CompleteProductionOperationDto } from './dto/complete-production-operation.dto.js';

@Injectable()
export class ProductionOperationsService {
  constructor(private readonly prisma: PrismaService) {}

  async findByOrder(orderId: string) {
    this.validateId(orderId, 'заказа');

    const order = await this.prisma.productionOrder.findUnique({
      where: { id: orderId },
    });

    if (!order) {
      throw new NotFoundException('Производственный заказ не найден');
    }

    return this.prisma.productionOperation.findMany({
      where: { productionOrderId: orderId },
      include: {
        employee: {
          select: {
            id: true,
            personnelNumber: true,
            fullName: true,
            position: true,
          },
        },
        equipment: {
          select: {
            id: true,
            inventoryNumber: true,
            name: true,
            status: true,
          },
        },
        productOperation: true,
      },
      orderBy: { sequenceNumber: 'asc' },
    });
  }

  async findOne(id: string) {
    this.validateId(id);

    const operation = await this.prisma.productionOperation.findUnique({
      where: { id },
      include: {
        productionOrder: {
          include: {
            product: true,
            department: true,
          },
        },
        employee: true,
        equipment: true,
        productOperation: true,
      },
    });

    if (!operation) {
      throw new NotFoundException('Производственная операция не найдена');
    }

    return operation;
  }

  async assign(id: string, dto: AssignProductionOperationDto) {
    this.validateId(id);

    return this.prisma.$transaction(async (tx) => {
      const operation = await tx.productionOperation.findUnique({
        where: { id },
        include: { productionOrder: true },
      });

      if (!operation) {
        throw new NotFoundException('Производственная операция не найдена');
      }

      if (operation.status !== ProductionOperationStatus.PLANNED) {
        throw new ConflictException(
          'Назначать ресурсы можно только для запланированной операции',
        );
      }

      if (
        operation.productionOrder.status !== ProductionOrderStatus.PLANNED
      ) {
        throw new ConflictException(
          'Назначение доступно только для заказа в статусе PLANNED',
        );
      }

      await this.ensureDepartmentActive(
        tx,
        operation.productionOrder.departmentId,
      );

      const employee = await tx.employee.findUnique({
        where: { id: dto.employeeId },
      });

      if (!employee || !employee.isActive) {
        throw new BadRequestException('Сотрудник не найден или неактивен');
      }

      if (
        employee.departmentId !== operation.productionOrder.departmentId
      ) {
        throw new BadRequestException(
          'Сотрудник должен относиться к подразделению производственного заказа',
        );
      }

      const equipment = await tx.equipment.findUnique({
        where: { id: dto.equipmentId },
      });

      if (!equipment) {
        throw new BadRequestException('Оборудование не найдено');
      }

      if (
        equipment.departmentId !== operation.productionOrder.departmentId
      ) {
        throw new BadRequestException(
          'Оборудование должно относиться к подразделению производственного заказа',
        );
      }

      if (equipment.status !== EquipmentStatus.AVAILABLE) {
        throw new ConflictException('Оборудование сейчас недоступно');
      }

      return tx.productionOperation.update({
        where: { id },
        data: {
          employeeId: employee.id,
          equipmentId: equipment.id,
        },
        include: {
          employee: true,
          equipment: true,
        },
      });
    });
  }

  async start(id: string) {
    this.validateId(id);

    return this.prisma.$transaction(async (tx) => {
      const operation = await tx.productionOperation.findUnique({
        where: { id },
        include: { productionOrder: true },
      });

      if (!operation) {
        throw new NotFoundException('Производственная операция не найдена');
      }

      if (operation.status !== ProductionOperationStatus.PLANNED) {
        throw new ConflictException(
          'Операцию нельзя запустить в текущем статусе',
        );
      }

      if (
        operation.productionOrder.status !== ProductionOrderStatus.IN_PROGRESS
      ) {
        throw new ConflictException(
          'Сначала переведите производственный заказ в статус IN_PROGRESS',
        );
      }

      if (!operation.employeeId || !operation.equipmentId) {
        throw new BadRequestException(
          'Перед запуском необходимо назначить сотрудника и оборудование',
        );
      }

      await this.ensureDepartmentActive(
        tx,
        operation.productionOrder.departmentId,
      );

      await this.ensureEmployeeValid(
        tx,
        operation.employeeId,
        operation.productionOrder.departmentId,
      );

      await this.ensurePreviousOperationsCompleted(tx, operation);

      await this.ensureResourcesAvailable(
        tx,
        operation.id,
        operation.employeeId,
        operation.equipmentId,
      );

      await this.acquireEquipment(
        tx,
        operation.equipmentId,
        operation.productionOrder.departmentId,
      );

      return tx.productionOperation.update({
        where: { id },
        data: {
          status: ProductionOperationStatus.IN_PROGRESS,
          startedAt: new Date(),
        },
        include: {
          employee: true,
          equipment: true,
        },
      });
    });
  }

  async pause(id: string) {
    this.validateId(id);

    return this.prisma.$transaction(async (tx) => {
      const operation = await tx.productionOperation.findUnique({
        where: { id },
      });

      if (!operation) {
        throw new NotFoundException('Производственная операция не найдена');
      }

      if (operation.status !== ProductionOperationStatus.IN_PROGRESS) {
        throw new ConflictException(
          'Приостановить можно только выполняемую операцию',
        );
      }

      if (operation.equipmentId) {
        await tx.equipment.updateMany({
          where: {
            id: operation.equipmentId,
            status: EquipmentStatus.IN_USE,
          },
          data: { status: EquipmentStatus.AVAILABLE },
        });
      }

      return tx.productionOperation.update({
        where: { id },
        data: { status: ProductionOperationStatus.PAUSED },
        include: {
          employee: true,
          equipment: true,
        },
      });
    });
  }

  async resume(id: string) {
    this.validateId(id);

    return this.prisma.$transaction(async (tx) => {
      const operation = await tx.productionOperation.findUnique({
        where: { id },
        include: { productionOrder: true },
      });

      if (!operation) {
        throw new NotFoundException('Производственная операция не найдена');
      }

      if (operation.status !== ProductionOperationStatus.PAUSED) {
        throw new ConflictException(
          'Возобновить можно только приостановленную операцию',
        );
      }

      if (
        operation.productionOrder.status !== ProductionOrderStatus.IN_PROGRESS
      ) {
        throw new ConflictException(
          'Производственный заказ не находится в работе',
        );
      }

      if (!operation.employeeId || !operation.equipmentId) {
        throw new BadRequestException('У операции не назначены ресурсы');
      }

      await this.ensureDepartmentActive(
        tx,
        operation.productionOrder.departmentId,
      );

      await this.ensureEmployeeValid(
        tx,
        operation.employeeId,
        operation.productionOrder.departmentId,
      );

      await this.ensureResourcesAvailable(
        tx,
        operation.id,
        operation.employeeId,
        operation.equipmentId,
      );

      await this.acquireEquipment(
        tx,
        operation.equipmentId,
        operation.productionOrder.departmentId,
      );

      return tx.productionOperation.update({
        where: { id },
        data: { status: ProductionOperationStatus.IN_PROGRESS },
        include: {
          employee: true,
          equipment: true,
        },
      });
    });
  }

  async updateProgress(
    id: string,
    dto: CompleteProductionOperationDto,
  ) {
    this.validateId(id);

    return this.prisma.$transaction(async (tx) => {
      const operation = await tx.productionOperation.findUnique({
        where: { id },
        include: {
          productionOrder: true,
        },
      });

      if (!operation) {
        throw new NotFoundException('Производственная операция не найдена');
      }

      if (operation.status !== ProductionOperationStatus.IN_PROGRESS) {
        throw new ConflictException(
          'Количество можно изменять только у выполняемой операции',
        );
      }

      if (
        operation.productionOrder.status !== ProductionOrderStatus.IN_PROGRESS
      ) {
        throw new ConflictException(
          'Нельзя изменять прогресс операции: заказ не находится в работе',
        );
      }

      const newQuantity = new Prisma.Decimal(dto.completedQuantity);
      const plannedQuantity = new Prisma.Decimal(operation.plannedQuantity);

      if (newQuantity.lt(operation.completedQuantity)) {
        throw new BadRequestException(
          'Новое количество не может быть меньше ранее зафиксированного',
        );
      }

      if (newQuantity.gt(plannedQuantity)) {
        throw new BadRequestException(
          'Выполненное количество не может превышать плановое',
        );
      }

      const isCompleted = newQuantity.equals(plannedQuantity);

      const updatedOperation = await tx.productionOperation.update({
        where: { id },
        data: {
          completedQuantity: newQuantity,
          ...(isCompleted
            ? {
                status: ProductionOperationStatus.COMPLETED,
                completedAt: new Date(),
              }
            : {}),
        },
        include: {
          employee: true,
          equipment: true,
        },
      });

      if (isCompleted && operation.equipmentId) {
        await tx.equipment.updateMany({
          where: {
            id: operation.equipmentId,
            status: EquipmentStatus.IN_USE,
          },
          data: { status: EquipmentStatus.AVAILABLE },
        });
      }

      const allOperations = await tx.productionOperation.findMany({
        where: {
          productionOrderId: operation.productionOrderId,
        },
        orderBy: { sequenceNumber: 'asc' },
      });

      const lastOperation = allOperations[allOperations.length - 1];

      if (lastOperation?.id === operation.id) {
        await tx.productionOrder.update({
          where: { id: operation.productionOrderId },
          data: { completedQuantity: newQuantity },
        });
      }

      const allCompleted = allOperations.every(
        (item) => item.status === ProductionOperationStatus.COMPLETED,
      );

      if (allCompleted) {
        await tx.productionOrder.update({
          where: { id: operation.productionOrderId },
          data: {
            status: ProductionOrderStatus.COMPLETED,
            completedQuantity: lastOperation
              ? new Prisma.Decimal(lastOperation.completedQuantity)
              : newQuantity,
        },
        });
      }

      return updatedOperation;
    });
  }

  private async ensureDepartmentActive(
    tx: Prisma.TransactionClient,
    departmentId: string,
  ): Promise<void> {
    const department = await tx.department.findUnique({
      where: { id: departmentId },
    });

    if (!department || !department.isActive) {
      throw new ConflictException(
        'Подразделение производственного заказа неактивно',
      );
    }
  }

  private async ensureEmployeeValid(
    tx: Prisma.TransactionClient,
    employeeId: string,
    departmentId: string,
  ): Promise<void> {
    const employee = await tx.employee.findUnique({
      where: { id: employeeId },
    });

    if (!employee || !employee.isActive) {
      throw new ConflictException(
        'Назначенный сотрудник не найден или неактивен',
      );
    }

    if (employee.departmentId !== departmentId) {
      throw new ConflictException(
        'Назначенный сотрудник не относится к подразделению заказа',
      );
    }
  }

  private async acquireEquipment(
    tx: Prisma.TransactionClient,
    equipmentId: string,
    departmentId: string,
  ): Promise<void> {
    const result = await tx.equipment.updateMany({
      where: {
        id: equipmentId,
        departmentId,
        status: EquipmentStatus.AVAILABLE,
      },
      data: {
        status: EquipmentStatus.IN_USE,
      },
    });

    if (result.count !== 1) {
      throw new ConflictException(
        'Оборудование недоступно или не относится к подразделению заказа',
      );
    }
  }

  private async ensurePreviousOperationsCompleted(
    tx: Prisma.TransactionClient,
    operation: {
      productionOrderId: string;
      sequenceNumber: number;
    },
  ): Promise<void> {
    const previousOperations = await tx.productionOperation.findMany({
      where: {
        productionOrderId: operation.productionOrderId,
        sequenceNumber: { lt: operation.sequenceNumber },
      },
    });

    const unfinished = previousOperations.find(
      (item) => item.status !== ProductionOperationStatus.COMPLETED,
    );

    if (unfinished) {
      throw new ConflictException(
        'Сначала необходимо завершить предыдущие операции маршрута',
      );
    }
  }

  private async ensureResourcesAvailable(
    tx: Prisma.TransactionClient,
    operationId: string,
    employeeId: string,
    equipmentId: string,
  ): Promise<void> {
    const employeeBusy = await tx.productionOperation.findFirst({
      where: {
        id: { not: operationId },
        employeeId,
        status: ProductionOperationStatus.IN_PROGRESS,
      },
    });

    if (employeeBusy) {
      throw new ConflictException(
        'Сотрудник уже выполняет другую операцию',
      );
    }

    const equipmentBusy = await tx.productionOperation.findFirst({
      where: {
        id: { not: operationId },
        equipmentId,
        status: ProductionOperationStatus.IN_PROGRESS,
      },
    });

    if (equipmentBusy) {
      throw new ConflictException(
        'Оборудование уже используется в другой операции',
      );
    }
  }

  private validateId(id: string, entity = 'операции'): void {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        id,
      )
    ) {
      throw new BadRequestException(
        `Некорректный идентификатор ${entity}`,
      );
    }
  }
}
