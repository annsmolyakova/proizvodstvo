
import { IsUUID } from 'class-validator';

export class AssignProductionOperationDto {
  @IsUUID('4')
  employeeId!: string;

  @IsUUID('4')
  equipmentId!: string;
}
