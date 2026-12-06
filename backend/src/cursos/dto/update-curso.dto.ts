import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  IsIn,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

export class UpdateCursoDto {
  @IsOptional() @IsUUID() certificado_id?: string | null;
  @IsOptional() @IsIn(['geral', 'funcionarios']) publico_alvo?: string;
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  nome?: string;

  @IsOptional()
  @IsString()
  descricao?: string;

  @IsOptional()
  @IsUrl()
  @MaxLength(255)
  url_foto?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  carga_horaria?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(36500)
  disponibilidade_dias?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  categoria?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  nivel?: string;

}
