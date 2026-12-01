
import {
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateProductionOrderDto {
  @IsString()
  @MinLength(2, {
    message: 'Номер заказа должен содержать минимум 2 символа',
  })
  @MaxLength(50)
  orderNumber!: string;

  @IsUUID('4', {
    message: 'Некорректный ID продукции',
  })
  productId!: string;

  @IsUUID('4', {
    message: 'Некорректный ID подразделения',
  })
  departmentId!: string;

  @IsNumber(
    { maxDecimalPlaces: 3 },
    {
      message: 'Количество должно быть числом не более чем с тремя знаками после запятой',
    },
  )
  @Min(0.001, {
    message: 'Плановое количество должно быть больше нуля',
  })
  plannedQuantity!: number;

  @IsOptional()
  @IsDateString()
  startDate?: string | null;

  @IsDateString(
    {},
    {
      message: 'Укажите корректную дату завершения заказа',
    },
  )
  dueDate!: string;

  @IsUUID('4', {
    message: 'Некорректный ID пользователя',
  })
  createdByUserId!: string;
}
