import {
  Body,
  Controller,
  Get,
  Param,
  Post,
} from '@nestjs/common';
import { QualityService } from './quality.service.js';
import { CreateQualityInspectionDto } from './dto/create-quality-inspection.dto.js';

@Controller('quality')
export class QualityController {
  constructor(private readonly qualityService: QualityService) {}

  @Post()
  create(@Body() dto: CreateQualityInspectionDto) {
    return this.qualityService.create(dto);
  }

  @Get('order/:orderId')
  findByOrder(@Param('orderId') orderId: string) {
    return this.qualityService.findByOrder(orderId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.qualityService.findOne(id);
  }
}