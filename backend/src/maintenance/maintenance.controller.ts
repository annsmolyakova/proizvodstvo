import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CreateMaintenanceDto } from './dto/create-maintenance.dto.js';
import { MaintenanceService } from './maintenance.service.js';

@Controller('api/maintenance')
export class MaintenanceController {
  constructor(
    private readonly maintenanceService: MaintenanceService,
  ) {}

  @Get()
  findAll(
    @Query('equipmentId') equipmentId?: string,
    @Query('status') status?: string,
  ) {
    return this.maintenanceService.findAll(equipmentId, status);
  }

  @Get('equipment/:equipmentId')
  findByEquipment(@Param('equipmentId') equipmentId: string) {
    return this.maintenanceService.findByEquipment(equipmentId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.maintenanceService.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateMaintenanceDto) {
    return this.maintenanceService.create(dto);
  }

  @Patch(':id/start')
  start(@Param('id') id: string) {
    return this.maintenanceService.start(id);
  }

  @Patch(':id/complete')
  complete(@Param('id') id: string) {
    return this.maintenanceService.complete(id);
  }

  @Patch(':id/cancel')
  cancel(@Param('id') id: string) {
    return this.maintenanceService.cancel(id);
  }
}