import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateCursoDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  nome?: string;

  @IsOptional()
  @IsString()
  descricao?: string;

  @IsOptional()
  @IsUrl()
  url_foto?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  carga_horaria?: number;

  @IsOptional()
  @IsString()
  categoria?: string;

  @IsOptional()
  @IsString()
  nivel?: string;

  @IsOptional()
  @IsBoolean()
  ambiente_teste?: boolean;

  @IsOptional()
  @IsString()
  certificado_id?: string;

  @IsOptional()
  @IsString()
  publico_alvo?: string;
}
