
import {
  IsDateString,
  IsNumber,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export class UpdateProductionOrderDto {
  @IsOptional()
  @IsUUID('4', {
    message: 'Некорректный ID подразделения',
  })
  departmentId?: string;

  @IsOptional()
  @IsNumber(
    { maxDecimalPlaces: 3 },
    {
      message: 'Количество должно быть числом не более чем с тремя знаками после запятой',
    },
  )
  @Min(0.001, {
    message: 'Плановое количество должно быть больше нуля',
  })
  plannedQuantity?: number;

  @IsOptional()
  @IsDateString()
  startDate?: string | null;

  @IsOptional()
  @IsDateString(
    {},
    {
      message: 'Укажите корректную дату завершения заказа',
    },
  )
  dueDate?: string;
}
