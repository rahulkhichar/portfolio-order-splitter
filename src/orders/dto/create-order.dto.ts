import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { OrderType } from '../order-type.enum.js';

export class PortfolioStockDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @Matches(/^[A-Z0-9][A-Z0-9.-]{0,9}$/, {
    message: 'symbol must be a valid stock symbol, for example AAPL or BRK.B',
  })
  symbol: string;

  /** Percentage of the portfolio. */
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.0001)
  @Max(100)
  weight: number;

  /** Market price in USD. The default price is used when it is missing. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.01)
  price?: number | null;
}

export class CreateOrderDto {
  @IsEnum(OrderType)
  type: OrderType;

  /** Total amount in USD. */
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(1_000_000_000)
  amount: number;

  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => PortfolioStockDto)
  portfolio: PortfolioStockDto[];
}
