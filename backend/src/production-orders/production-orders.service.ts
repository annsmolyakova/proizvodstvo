
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { validate as isValidUUID } from 'uuid';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateProductionOrderDto } from './dto/create-production-order.dto.js';
import { UpdateProductionOrderDto } from './dto/update-production-order.dto.js';

@Injectable()
export class ProductionOrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(status?: string, search?: string) {
    const where: Prisma.ProductionOrderWhereInput = {};

    if (status !== undefined) {
      const allowedStatuses = [
        'DRAFT',
        'PLANNED',
        'IN_PROGRESS',
        'COMPLETED',
        'CANCELLED',
      ];

      if (!allowedStatuses.includes(status)) {
        throw new BadRequestException('Некорректный статус заказа');
      }

      where.status = status as Prisma.EnumProductionOrderStatusFilter;
    }

    if (search?.trim()) {
      const term = search.trim();

      where.OR = [
        {
          orderNumber: {
            contains: term,
            mode: 'insensitive',
          },
        },
        {
          product: {
            name: {
              contains: term,
              mode: 'insensitive',
            },
          },
        },
        {
          product: {
            sku: {
              contains: term,
              mode: 'insensitive',
            },
          },
        },
      ];
    }

    return this.prisma.productionOrder.findMany({
      where,
      include: {
        product: {
          select: {
            id: true,
            sku: true,
            name: true,
            unit: true,
          },
        },
        department: {
          select: {
            id: true,
            name: true,
          },
        },
        createdBy: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        _count: {
          select: {
            operations: true,
            inspections: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findOne(id: string) {
    if (!isValidUUID(id)) {
      throw new BadRequestException('Некорректный ID производственного заказа');
    }

    const order = await this.prisma.productionOrder.findUnique({
      where: { id },
      include: {
        product: true,
        department: true,
        createdBy: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
        operations: {
          include: {
            productOperation: true,
            equipment: true,
            employee: true,
          },
          orderBy: {
            sequenceNumber: 'asc',
          },
        },
        inspections: {
          orderBy: {
            createdAt: 'desc',
          },
        },
        inventoryTransactions: {
          orderBy: {
            createdAt: 'desc',
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException(
        `Производственный заказ с ID ${id} не найден`,
      );
    }

    return order;
  }

  async create(dto: CreateProductionOrderDto) {
    const orderNumber = dto.orderNumber.trim();

    if (orderNumber.length < 2) {
      throw new BadRequestException(
        'Номер заказа должен содержать минимум 2 символа',
      );
    }

    const product = await this.prisma.product.findUnique({
      where: { id: dto.productId },
      include: {
        operations: {
          orderBy: {
            sequenceNumber: 'asc',
          },
        },
      },
    });

    if (!product) {
      throw new NotFoundException('Указанная продукция не найдена');
    }

    if (!product.isActive) {
      throw new ConflictException(
        'Нельзя создать заказ для архивной продукции',
      );
    }

    if (product.operations.length === 0) {
      throw new ConflictException(
        'Нельзя создать заказ: у продукции не настроен технологический маршрут',
      );
    }

    const department = await this.prisma.department.findUnique({
      where: { id: dto.departmentId },
    });

    if (!department) {
      throw new NotFoundException('Указанное подразделение не найдено');
    }

    if (!department.isActive) {
      throw new ConflictException(
        'Нельзя создать заказ для архивного подразделения',
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id: dto.createdByUserId },
    });

    if (!user) {
      throw new NotFoundException('Пользователь, создавший заказ, не найден');
    }

    if (!user.isActive) {
      throw new ConflictException(
        'Нельзя создать заказ от имени неактивного пользователя',
      );
    }

    const dueDate = new Date(dto.dueDate);

    if (Number.isNaN(dueDate.getTime())) {
      throw new BadRequestException('Некорректная дата завершения заказа');
    }

    const startDate = dto.startDate ? new Date(dto.startDate) : null;

    if (startDate && Number.isNaN(startDate.getTime())) {
      throw new BadRequestException('Некорректная дата начала заказа');
    }

    if (startDate && startDate > dueDate) {
      throw new BadRequestException(
        'Дата начала заказа не может быть позже срока выполнения',
      );
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const order = await tx.productionOrder.create({
          data: {
            orderNumber,
            productId: dto.productId,
            departmentId: dto.departmentId,
            plannedQuantity: new Prisma.Decimal(dto.plannedQuantity),
            startDate,
            dueDate,
            createdByUserId: dto.createdByUserId,
            status: 'DRAFT',
          },
        });

        await tx.productionOperation.createMany({
          data: product.operations.map((operation) => ({
            productionOrderId: order.id,
            productOperationId: operation.id,
            name: operation.name,
            sequenceNumber: operation.sequenceNumber,
            plannedQuantity: new Prisma.Decimal(dto.plannedQuantity),
            completedQuantity: new Prisma.Decimal(0),
            status: 'PLANNED',
          })),
        });

        return tx.productionOrder.findUniqueOrThrow({
          where: { id: order.id },
          include: {
            product: {
              select: {
                id: true,
                sku: true,
                name: true,
                unit: true,
              },
            },
            department: {
              select: {
                id: true,
                name: true,
              },
            },
            operations: {
              orderBy: {
                sequenceNumber: 'asc',
              },
            },
          },
        });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Производственный заказ с таким номером уже существует',
        );
      }

      throw error;
    }
  }

  async update(id: string, dto: UpdateProductionOrderDto) {
    const existing = await this.findOne(id);

    if (['COMPLETED', 'CANCELLED'].includes(existing.status)) {
      throw new ConflictException(
        'Нельзя редактировать завершённый или отменённый заказ',
      );
    }

    if (Object.values(dto).every((value) => value === undefined)) {
      throw new BadRequestException(
        'Необходимо передать хотя бы одно поле для изменения',
      );
    }

    const data: Prisma.ProductionOrderUpdateInput = {};

    if (dto.departmentId !== undefined) {
      const department = await this.prisma.department.findUnique({
        where: { id: dto.departmentId },
      });

      if (!department) {
        throw new NotFoundException('Подразделение не найдено');
      }

      if (!department.isActive) {
        throw new ConflictException(
          'Нельзя назначить архивное подразделение',
        );
      }

      const hasAssignedResources = existing.operations.some(
        (operation) => operation.employeeId || operation.equipmentId,
      );

      if (hasAssignedResources) {
        throw new ConflictException(
          'Нельзя менять подразделение заказа после назначения сотрудников или оборудования',
        );
      }

      data.department = {
        connect: { id: dto.departmentId },
      };
    }

    if (dto.plannedQuantity !== undefined) {
      const newQuantity = new Prisma.Decimal(dto.plannedQuantity);

      const operations = existing.operations;

      if (
        operations.some((operation) =>
          new Prisma.Decimal(operation.completedQuantity).greaterThan(
            newQuantity,
          ),
        )
      ) {
        throw new ConflictException(
          'Плановое количество не может быть меньше уже выполненного количества операции',
        );
      }

      data.plannedQuantity = newQuantity;
    }

    if (dto.startDate !== undefined) {
      data.startDate = dto.startDate ? new Date(dto.startDate) : null;
    }

    if (dto.dueDate !== undefined) {
      data.dueDate = new Date(dto.dueDate);
    }

    const newStartDate =
      dto.startDate !== undefined
        ? dto.startDate
          ? new Date(dto.startDate)
          : null
        : existing.startDate;

    const newDueDate =
      dto.dueDate !== undefined
        ? new Date(dto.dueDate)
        : existing.dueDate;

    if (newStartDate && newStartDate > newDueDate) {
      throw new BadRequestException(
        'Дата начала заказа не может быть позже срока выполнения',
      );
    }

    if (
      dto.startDate !== undefined &&
      dto.startDate &&
      Number.isNaN(new Date(dto.startDate).getTime())
    ) {
      throw new BadRequestException('Некорректная дата начала заказа');
    }

    if (
      dto.dueDate !== undefined &&
      Number.isNaN(new Date(dto.dueDate).getTime())
    ) {
      throw new BadRequestException('Некорректная дата завершения заказа');
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const updatedOrder = await tx.productionOrder.update({
          where: { id },
          data,
        });

        if (dto.plannedQuantity !== undefined) {
          await tx.productionOperation.updateMany({
            where: {
              productionOrderId: id,
              status: 'PLANNED',
            },
            data: {
              plannedQuantity: new Prisma.Decimal(dto.plannedQuantity),
            },
          });
        }

        return tx.productionOrder.findUniqueOrThrow({
          where: { id: updatedOrder.id },
          include: {
            product: true,
            department: true,
            operations: {
              orderBy: {
                sequenceNumber: 'asc',
              },
            },
          },
        });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException('Производственный заказ не найден');
      }

      throw error;
    }
  }

  async changeStatus(id: string, status: string) {
    if (!isValidUUID(id)) {
      throw new BadRequestException(
        'Некорректный ID производственного заказа',
      );
    }

    const allowedTransitions: Record<string, string[]> = {
      DRAFT: ['PLANNED', 'CANCELLED'],
      PLANNED: ['IN_PROGRESS', 'CANCELLED'],
      IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
      COMPLETED: [],
      CANCELLED: [],
    };

    if (!Object.prototype.hasOwnProperty.call(allowedTransitions, status)) {
      throw new BadRequestException('Некорректный статус заказа');
    }

    return this.prisma.$transaction(async (tx) => {
      const order = await tx.productionOrder.findUnique({
        where: { id },
        include: {
          operations: {
            orderBy: {
              sequenceNumber: 'asc',
            },
          },
        },
      });

      if (!order) {
        throw new NotFoundException('Производственный заказ не найден');
      }

      if (!allowedTransitions[order.status].includes(status)) {
        throw new ConflictException(
          `Нельзя изменить статус заказа с ${order.status} на ${status}`,
        );
      }

      if (status === 'IN_PROGRESS') {
        const firstOperation = order.operations[0];

        if (!firstOperation) {
          throw new ConflictException(
            'У заказа отсутствуют производственные операции',
          );
        }

        if (
          order.operations.some(
            (operation) => operation.status === 'CANCELLED',
          )
        ) {
          throw new ConflictException(
            'Нельзя начать заказ с отменёнными операциями',
          );
        }

        if (
          firstOperation.status !== 'PLANNED' ||
          !firstOperation.employeeId ||
          !firstOperation.equipmentId
        ) {
          throw new ConflictException(
            'Перед запуском заказа необходимо назначить сотрудника и оборудование на первую операцию',
          );
        }

        const employee = await tx.employee.findUnique({
          where: { id: firstOperation.employeeId },
        });

        if (
          !employee ||
          !employee.isActive ||
          employee.departmentId !== order.departmentId
        ) {
          throw new ConflictException(
            'Назначенный сотрудник неактивен или не относится к подразделению заказа',
          );
        }

        const equipment = await tx.equipment.findUnique({
          where: { id: firstOperation.equipmentId },
        });

        if (
          !equipment ||
          equipment.status !== 'AVAILABLE' ||
          equipment.departmentId !== order.departmentId
        ) {
          throw new ConflictException(
            'Назначенное оборудование недоступно или не относится к подразделению заказа',
          );
        }
      }

      if (status === 'COMPLETED') {
        const allOperationsCompleted = order.operations.every(
          (operation) => operation.status === 'COMPLETED',
        );

        if (!allOperationsCompleted) {
          throw new ConflictException(
            'Нельзя завершить заказ: не все производственные операции выполнены',
          );
        }
      }

      if (status === 'CANCELLED') {
        const equipmentIdsToRelease = order.operations
          .filter(
            (operation) =>
              operation.status === 'IN_PROGRESS' &&
              operation.equipmentId !== null,
          )
          .map((operation) => operation.equipmentId as string);

        if (equipmentIdsToRelease.length > 0) {
          await tx.equipment.updateMany({
            where: {
              id: {
                in: equipmentIdsToRelease,
              },
              status: 'IN_USE',
            },
            data: {
              status: 'AVAILABLE',
            },
          });
        }

        await tx.productionOperation.updateMany({
          where: {
            productionOrderId: id,
            status: {
              in: ['PLANNED', 'IN_PROGRESS', 'PAUSED'],
            },
          },
          data: {
            status: 'CANCELLED',
          },
        });
      }

      return tx.productionOrder.update({
        where: { id },
        data: {
          status: status as Prisma.ProductionOrderUpdateInput['status'],
        },
        include: {
          product: true,
          department: true,
          operations: {
            orderBy: {
              sequenceNumber: 'asc',
            },
          },
        },
      });
    });
  }

  async remove(id: string) {
    const order = await this.findOne(id);

    if (order.status !== 'DRAFT') {
      throw new ConflictException(
        'Удалять можно только заказы в статусе «Черновик»',
      );
    }

    if (
      order.operations.some(
        (operation) =>
          operation.status === 'IN_PROGRESS' ||
          operation.status === 'COMPLETED',
      )
    ) {
      throw new ConflictException(
        'Нельзя удалить заказ с начатыми или завершёнными операциями',
      );
    }

    await this.prisma.productionOrder.delete({
      where: { id },
    });

    return {
      message: 'Производственный заказ успешно удалён',
      id,
    };
  }
}
