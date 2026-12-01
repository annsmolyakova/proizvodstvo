import { Type } from 'class-transformer';
import {
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  IsPositive,
} from 'class-validator';

export class CreateQualityInspectionDto {
  @IsUUID()
  productionOrderId!: string;

  @IsOptional()
  @IsUUID()
  productionOperationId?: string;

  @IsUUID()
  inspectorEmployeeId!: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @IsPositive()
  inspectedQuantity!: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  acceptedQuantity!: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  rejectedQuantity!: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  defectDescription?: string;
}