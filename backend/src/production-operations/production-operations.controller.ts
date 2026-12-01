
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ProductionOperationsService } from './production-operations.service.js';
import { AssignProductionOperationDto } from './dto/assign-production-operation.dto.js';
import { CompleteProductionOperationDto } from './dto/complete-production-operation.dto.js';

@Controller('production-operations')
export class ProductionOperationsController {
  constructor(
    private readonly productionOperationsService: ProductionOperationsService,
  ) {}

  @Get('order/:orderId')
  findByOrder(@Param('orderId') orderId: string) {
    return this.productionOperationsService.findByOrder(orderId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.productionOperationsService.findOne(id);
  }

  @Patch(':id/assign')
  assign(
    @Param('id') id: string,
    @Body() dto: AssignProductionOperationDto,
  ) {
    return this.productionOperationsService.assign(id, dto);
  }

  @Post(':id/start')
  start(@Param('id') id: string) {
    return this.productionOperationsService.start(id);
  }

  @Post(':id/pause')
  pause(@Param('id') id: string) {
    return this.productionOperationsService.pause(id);
  }

  @Post(':id/resume')
  resume(@Param('id') id: string) {
    return this.productionOperationsService.resume(id);
  }

  @Patch(':id/progress')
  updateProgress(
    @Param('id') id: string,
    @Body() dto: CompleteProductionOperationDto,
  ) {
    return this.productionOperationsService.updateProgress(id, dto);
  }
}
