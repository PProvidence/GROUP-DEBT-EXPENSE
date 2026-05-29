import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateSettlementDto {
  @IsString()
  payerId!: string;

  @IsString()
  receiverId!: string;

  @IsString()
  amount!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
