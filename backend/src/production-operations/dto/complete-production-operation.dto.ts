
import { IsNumber, IsPositive } from 'class-validator';
import { Type } from 'class-transformer';

export class CompleteProductionOperationDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @IsPositive()
  completedQuantity!: number;
}
