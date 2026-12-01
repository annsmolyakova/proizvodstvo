import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  EquipmentStatus,
  MaintenanceStatus,
  ProductionOperationStatus,
  Prisma,
} from '@prisma/client';
import { validate as isUuid } from 'uuid';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateMaintenanceDto } from './dto/create-maintenance.dto.js';

@Injectable()
export class MaintenanceService {
  constructor(private readonly prisma: PrismaService) {}

  private validateUuid(id: string, fieldName = 'ID'): void {
    if (!isUuid(id)) {
      throw new BadRequestException(`${fieldName} имеет неверный формат`);
    }
  }

  async findAll(equipmentId?: string, status?: string) {
    const where: Prisma.EquipmentMaintenanceWhereInput = {};

    if (equipmentId) {
      this.validateUuid(equipmentId, 'ID оборудования');
      where.equipmentId = equipmentId;
    }

    if (status) {
      if (!Object.values(MaintenanceStatus).includes(status as MaintenanceStatus)) {
        throw new BadRequestException('Некорректный статус обслуживания');
      }

      where.status = status as MaintenanceStatus;
    }

    return this.prisma.equipmentMaintenance.findMany({
      where,
      include: {
        equipment: true,
      },
      orderBy: {
        scheduledAt: 'desc',
      },
    });
  }

  async findOne(id: string) {
    this.validateUuid(id);

    const maintenance = await this.prisma.equipmentMaintenance.findUnique({
      where: { id },
      include: {
        equipment: true,
      },
    });

    if (!maintenance) {
      throw new NotFoundException('Запись обслуживания не найдена');
    }

    return maintenance;
  }

  async findByEquipment(equipmentId: string) {
    this.validateUuid(equipmentId, 'ID оборудования');

    const equipment = await this.prisma.equipment.findUnique({
      where: { id: equipmentId },
    });

    if (!equipment) {
      throw new NotFoundException('Оборудование не найдено');
    }

    return this.prisma.equipmentMaintenance.findMany({
      where: { equipmentId },
      include: {
        equipment: true,
      },
      orderBy: {
        scheduledAt: 'desc',
      },
    });
  }

  async create(dto: CreateMaintenanceDto) {
    this.validateUuid(dto.equipmentId, 'ID оборудования');

    const maintenanceType = dto.maintenanceType.trim();

    if (maintenanceType.length < 2) {
      throw new BadRequestException('Укажите тип обслуживания');
    }

    const scheduledAt = new Date(dto.scheduledAt);

    if (Number.isNaN(scheduledAt.getTime())) {
      throw new BadRequestException('Некорректная дата обслуживания');
    }

    const equipment = await this.prisma.equipment.findUnique({
      where: { id: dto.equipmentId },
    });

    if (!equipment) {
      throw new NotFoundException('Оборудование не найдено');
    }

    if (equipment.status === EquipmentStatus.DECOMMISSIONED) {
      throw new BadRequestException(
        'Нельзя запланировать обслуживание выведенного из эксплуатации оборудования',
      );
    }

    return this.prisma.equipmentMaintenance.create({
      data: {
        equipmentId: dto.equipmentId,
        maintenanceType,
        description: dto.description?.trim() || null,
        scheduledAt,
        status: MaintenanceStatus.SCHEDULED,
      },
      include: {
        equipment: true,
      },
    });
  }

  async start(id: string) {
    this.validateUuid(id);

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const maintenance = await tx.equipmentMaintenance.findUnique({
            where: { id },
            include: { equipment: true },
          });

          if (!maintenance) {
            throw new NotFoundException('Запись обслуживания не найдена');
          }

          if (maintenance.status !== MaintenanceStatus.SCHEDULED) {
            throw new BadRequestException(
              'Начать можно только запланированное обслуживание',
            );
          }

          const equipment = await tx.equipment.findUnique({
            where: { id: maintenance.equipmentId },
          });

          if (!equipment) {
            throw new NotFoundException('Оборудование не найдено');
          }

          if (equipment.status !== EquipmentStatus.AVAILABLE) {
            throw new ConflictException(
              'Оборудование должно быть свободно и доступно для обслуживания',
            );
          }

          const activeOperation = await tx.productionOperation.findFirst({
            where: {
              equipmentId: equipment.id,
              status: ProductionOperationStatus.IN_PROGRESS,
            },
          });

          if (activeOperation) {
            throw new ConflictException(
              'Нельзя начать обслуживание: оборудование используется в производстве',
            );
          }

          const activeMaintenance =
            await tx.equipmentMaintenance.findFirst({
              where: {
                equipmentId: equipment.id,
                status: MaintenanceStatus.IN_PROGRESS,
                NOT: { id },
              },
            });

          if (activeMaintenance) {
            throw new ConflictException(
              'На оборудовании уже выполняется обслуживание',
            );
          }

          await tx.equipment.update({
            where: { id: equipment.id },
            data: { status: EquipmentStatus.MAINTENANCE },
          });

          return tx.equipmentMaintenance.update({
            where: { id },
            data: { status: MaintenanceStatus.IN_PROGRESS },
            include: { equipment: true },
          });
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw new ConflictException(
          'Данные изменились параллельно. Повторите операцию',
        );
      }

      throw error;
    }
  }

  async complete(id: string) {
    this.validateUuid(id);

    return this.prisma.$transaction(async (tx) => {
      const maintenance = await tx.equipmentMaintenance.findUnique({
        where: { id },
      });

      if (!maintenance) {
        throw new NotFoundException('Запись обслуживания не найдена');
      }

      if (maintenance.status !== MaintenanceStatus.IN_PROGRESS) {
        throw new BadRequestException(
          'Завершить можно только начатое обслуживание',
        );
      }

      await tx.equipment.update({
        where: { id: maintenance.equipmentId },
        data: { status: EquipmentStatus.AVAILABLE },
      });

      return tx.equipmentMaintenance.update({
        where: { id },
        data: {
          status: MaintenanceStatus.COMPLETED,
          completedAt: new Date(),
        },
        include: { equipment: true },
      });
    });
  }

  async cancel(id: string) {
    this.validateUuid(id);

    return this.prisma.$transaction(async (tx) => {
      const maintenance = await tx.equipmentMaintenance.findUnique({
        where: { id },
      });

      if (!maintenance) {
        throw new NotFoundException('Запись обслуживания не найдена');
      }

      if (
        maintenance.status !== MaintenanceStatus.SCHEDULED &&
        maintenance.status !== MaintenanceStatus.IN_PROGRESS
      ) {
        throw new BadRequestException(
          'Отменить можно только запланированное или выполняемое обслуживание',
        );
      }

      if (maintenance.status === MaintenanceStatus.IN_PROGRESS) {
        await tx.equipment.update({
          where: { id: maintenance.equipmentId },
          data: { status: EquipmentStatus.AVAILABLE },
        });
      }

      return tx.equipmentMaintenance.update({
        where: { id },
        data: {
          status: MaintenanceStatus.CANCELLED,
        },
        include: { equipment: true },
      });
    });
  }
}