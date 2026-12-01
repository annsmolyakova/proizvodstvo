
import { Module } from '@nestjs/common';
import { ProductionOperationsController } from './production-operations.controller.js';
import { ProductionOperationsService } from './production-operations.service.js';

@Module({
  controllers: [ProductionOperationsController],
  providers: [ProductionOperationsService],
  exports: [ProductionOperationsService],
})
export class ProductionOperationsModule {}
