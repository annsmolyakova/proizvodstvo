import {
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateMaintenanceDto {
  @IsUUID()
  equipmentId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  maintenanceType!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsDateString()
  scheduledAt!: string;
}