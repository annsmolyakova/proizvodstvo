
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateQualityInspectionDto } from './dto/create-quality-inspection.dto.js';

@Injectable()
export class QualityService {
  constructor(private readonly prisma: PrismaService) {}

  private validateUUID(id: string): void {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        id,
      )
    ) {
      throw new BadRequestException('Некорректный UUID');
    }
  }

  async create(dto: CreateQualityInspectionDto) {
    this.validateUUID(dto.productionOrderId);
    this.validateUUID(dto.inspectorEmployeeId);

    if (dto.productionOperationId) {
      this.validateUUID(dto.productionOperationId);
    }

    const inspected = new Prisma.Decimal(dto.inspectedQuantity);
    const accepted = new Prisma.Decimal(dto.acceptedQuantity);
    const rejected = new Prisma.Decimal(dto.rejectedQuantity);

    if (!accepted.plus(rejected).equals(inspected)) {
      throw new BadRequestException(
        'Сумма принятого и забракованного количества должна равняться проверенному количеству',
      );
    }

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const employee = await tx.employee.findUnique({
            where: { id: dto.inspectorEmployeeId },
          });

          if (!employee || !employee.isActive) {
            throw new BadRequestException(
              'Контролёр не найден или не является действующим сотрудником',
            );
          }

          const order = await tx.productionOrder.findUnique({
            where: { id: dto.productionOrderId },
          });

          if (!order) {
            throw new NotFoundException(
              'Производственный заказ не найден',
            );
          }

          let availableQuantity: Prisma.Decimal;
          let alreadyInspected: Prisma.Decimal;

          if (dto.productionOperationId) {
            const operation = await tx.productionOperation.findUnique({
              where: { id: dto.productionOperationId },
            });

            if (!operation) {
              throw new NotFoundException(
                'Производственная операция не найдена',
              );
            }

            if (
              operation.productionOrderId !== dto.productionOrderId
            ) {
              throw new BadRequestException(
                'Производственная операция не относится к указанному заказу',
              );
            }

            availableQuantity = new Prisma.Decimal(
              operation.completedQuantity,
            );

            const aggregate = await tx.qualityInspection.aggregate({
              where: {
                productionOrderId: dto.productionOrderId,
                productionOperationId: dto.productionOperationId,
              },
              _sum: {
                inspectedQuantity: true,
              },
            });

            alreadyInspected = new Prisma.Decimal(
              aggregate._sum.inspectedQuantity ?? 0,
            );
          } else {
            if (order.status !== 'COMPLETED') {
              throw new BadRequestException(
                'Контроль качества всего заказа доступен только после его завершения',
              );
            }

            availableQuantity = new Prisma.Decimal(
              order.completedQuantity,
            );

            const aggregate = await tx.qualityInspection.aggregate({
              where: {
                productionOrderId: dto.productionOrderId,
                productionOperationId: null,
              },
              _sum: {
                inspectedQuantity: true,
              },
            });

            alreadyInspected = new Prisma.Decimal(
              aggregate._sum.inspectedQuantity ?? 0,
            );
          }

          const remainingQuantity =
            availableQuantity.minus(alreadyInspected);

          if (inspected.greaterThan(remainingQuantity)) {
            throw new BadRequestException(
              `Недостаточно произведённой продукции для проверки. Доступно: ${remainingQuantity.toString()}`,
            );
          }

          return tx.qualityInspection.create({
            data: {
              productionOrderId: dto.productionOrderId,
              productionOperationId:
                dto.productionOperationId ?? null,
              inspectorEmployeeId: dto.inspectorEmployeeId,
              inspectedQuantity: inspected,
              acceptedQuantity: accepted,
              rejectedQuantity: rejected,
              defectDescription:
                dto.defectDescription?.trim() || null,
            },
            include: {
              productionOrder: {
                select: {
                  id: true,
                  orderNumber: true,
                },
              },
              productionOperation: {
                select: {
                  id: true,
                  name: true,
                  sequenceNumber: true,
                },
              },
              inspector: {
                select: {
                  id: true,
                  fullName: true,
                  personnelNumber: true,
                },
              },
            },
          });
        },
        {
          isolationLevel:
            Prisma.TransactionIsolationLevel.Serializable,
        },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw new ConflictException(
          'Данные изменились одновременно с выполнением проверки. Повторите запрос',
        );
      }

      throw error;
    }
  }

  async findByOrder(orderId: string) {
    this.validateUUID(orderId);

    const order = await this.prisma.productionOrder.findUnique({
      where: { id: orderId },
    });

    if (!order) {
      throw new NotFoundException(
        'Производственный заказ не найден',
      );
    }

    return this.prisma.qualityInspection.findMany({
      where: {
        productionOrderId: orderId,
      },
      include: {
        productionOrder: {
          select: {
            id: true,
            orderNumber: true,
          },
        },
        productionOperation: {
          select: {
            id: true,
            name: true,
            sequenceNumber: true,
          },
        },
        inspector: {
          select: {
            id: true,
            fullName: true,
            personnelNumber: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findOne(id: string) {
    this.validateUUID(id);

    const inspection = await this.prisma.qualityInspection.findUnique({
      where: { id },
      include: {
        productionOrder: {
          select: {
            id: true,
            orderNumber: true,
          },
        },
        productionOperation: {
          select: {
            id: true,
            name: true,
            sequenceNumber: true,
          },
        },
        inspector: {
          select: {
            id: true,
            fullName: true,
            personnelNumber: true,
          },
        },
      },
    });

    if (!inspection) {
      throw new NotFoundException(
        'Запись контроля качества не найдена',
      );
    }

    return inspection;
  }
}
